package store

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"os"
)

// The scope subqueries are SQL constants. Both account purge and vault deletion
// release references to shared versions before removing files or their parent vault.
func deleteVaultShares(ctx context.Context, tx *sql.Tx, shares, links, vaults, id string) error {
	for _, stmt := range []string{
		`DELETE FROM share_copy_versions WHERE share_id IN (` + shares + `)`,
		`DELETE FROM share_publications WHERE share_id IN (` + shares + `)`,
		`DELETE FROM share_asset_copies WHERE share_id IN (` + shares + `)`,
		`DELETE FROM shares WHERE id IN (` + shares + `)`,
		`DELETE FROM share_link_sessions WHERE link IN (` + links + `)`,
		`DELETE FROM share_link_imports WHERE target IN (` + vaults + `) OR link IN (` + links + `)`,
		`DELETE FROM share_links WHERE id IN (` + links + `)`,
	} {
		if _, err := tx.ExecContext(ctx, stmt, id); err != nil {
			return err
		}
	}
	return nil
}

func (r *Repository) DeleteVault(ctx context.Context, user, vault string) error {
	tx, err := r.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	reserved, err := tx.ExecContext(ctx, `INSERT INTO deleted_vault_storage(vault_id,owner,staged)
 SELECT id,owner_user_id,(SELECT json_group_array(staged) FROM portable_imports WHERE vault=?1 AND staged<>'')
 FROM vaults WHERE id=?1 AND owner_user_id=?2`, vault, user)
	if err != nil {
		return err
	}
	n, err := reserved.RowsAffected()
	if err != nil {
		return err
	}
	if n == 0 {
		return ErrNotFound
	}
	if _, err = tx.ExecContext(ctx, `INSERT INTO vault_deletions(vault_id,user_id)
 SELECT ?1,user_id FROM workspace_members WHERE vault_id=?1 UNION SELECT ?1,?2`, vault, user); err != nil {
		return err
	}
	if err = deleteVaultShares(ctx, tx, `SELECT id FROM shares WHERE vault_id=?1 OR target_vault=?1`, `SELECT id FROM share_links WHERE vault=?1`, `SELECT ?1`, vault); err != nil {
		return err
	}
	for _, stmt := range []string{
		`DELETE FROM export_jobs WHERE vault_id=?`,
		`DELETE FROM assets WHERE vault_id=?`,
		`DELETE FROM file_requests WHERE vault_id=?`,
		`DELETE FROM changes WHERE vault_id=?`,
		`DELETE FROM vaults WHERE id=?`,
	} {
		if _, err = tx.ExecContext(ctx, stmt, vault); err != nil {
			return err
		}
	}
	if err = tx.Commit(); err != nil {
		return err
	}
	r.owners.Delete(vault)
	return nil
}

// Run under the maintenance lock after outstanding readers and writers finish.
func (r *Repository) cleanDeletedVaults(ctx context.Context) error {
	ids, err := stringList(ctx, r.db.DB, `SELECT vault_id FROM deleted_vault_storage`)
	if err != nil {
		return err
	}
	var failures []error
	for _, id := range ids {
		if err = r.cleanDeletedVault(ctx, id); err != nil {
			failures = append(failures, err)
		}
	}
	return errors.Join(failures...)
}

func (r *Repository) cleanDeletedVault(ctx context.Context, id string) error {
	var owner, raw string
	if err := r.db.QueryRowContext(ctx, `SELECT owner,staged FROM deleted_vault_storage WHERE vault_id=?`, id).Scan(&owner, &raw); err != nil {
		return err
	}
	if r.blobStore != nil {
		if err := r.removeObjects(ctx, owner, id, ""); err != nil {
			return err
		}
	}
	var names []string
	if err := json.Unmarshal([]byte(raw), &names); err != nil {
		return err
	}
	for _, name := range names {
		path, err := stagedImportPath(name)
		if err != nil {
			return err
		}
		if err = os.Remove(path); err != nil && !errors.Is(err, os.ErrNotExist) {
			return err
		}
	}
	_, err := r.db.ExecContext(ctx, `DELETE FROM deleted_vault_storage WHERE vault_id=?`, id)
	return err
}

func (r *Repository) DeletedVaults(ctx context.Context, user string) ([]string, error) {
	ids, err := stringList(ctx, r.db.DB, `SELECT vault_id FROM vault_deletions WHERE user_id=? ORDER BY vault_id`, user)
	if ids == nil {
		ids = []string{}
	}
	return ids, err
}
