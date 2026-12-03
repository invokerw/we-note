package store

import (
	"context"
	"database/sql"
	"encoding/json"
	"strings"
)

func (rules ReadingRules) LockedPaths() []string {
	paths := []string{}
	for _, rule := range rules {
		if !rule.Open && rules.Visible(rule.Path) {
			paths = append(paths, rule.Path)
		}
	}
	return paths
}
func (rules ReadingRules) lockedJSON() string {
	data, _ := json.Marshal(rules.LockedPaths())
	return string(data)
}

const readableIndexedPath = ` NOT EXISTS(SELECT 1 FROM json_each(?) lock WHERE f.path=lock.value OR (substr(lock.value,-1)='/' AND instr(f.path,lock.value)=1)) `

func checkReadingAsset(ctx context.Context, q readingQuery, rules ReadingRules, asset Asset) error {
	if len(rules) == 0 {
		return nil
	}
	rows, err := q.QueryContext(ctx, `SELECT f.path,f.id FROM files f WHERE f.vault_id=? AND f.id IN (SELECT note_id FROM note_image_uploads WHERE asset_id=? UNION SELECT v.file_id FROM version_image_refs ref JOIN file_versions v ON v.id=ref.version_id WHERE ref.asset_id=?)`, asset.Vault, asset.ID, asset.ID)
	if err != nil {
		return err
	}
	defer rows.Close()
	var blocked bool
	for rows.Next() {
		var path, id string
		if err = rows.Scan(&path, &id); err != nil {
			return err
		}
		if rules.FileBlocker(path, id) == nil {
			return nil
		}
		blocked = true
	}
	if err = rows.Err(); err != nil {
		return err
	}
	if blocked {
		return lockedReading()
	}
	return nil
}
func (r *Repository) CheckReadingAsset(ctx context.Context, asset Asset) error {
	rules, err := r.ReadingRules(ctx, asset.Vault)
	if err != nil {
		return err
	}
	return checkReadingAsset(ctx, r.db, rules, asset)
}
func (r *Repository) CheckReadingExport(ctx context.Context, vault string) error {
	s := readingClient(ctx)
	tx, err := r.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	var protected bool
	if err = tx.QueryRowContext(ctx, `SELECT EXISTS(SELECT 1 FROM reading_rules WHERE vault=?)`, vault).Scan(&protected); err != nil {
		return err
	}
	if !protected {
		return nil
	}
	result, err := tx.ExecContext(ctx, `DELETE FROM reading_grants WHERE hash=(SELECT g.hash FROM reading_grants g JOIN sessions s ON s.id=g.session JOIN reading_passwords p ON p.user_id=s.user_id WHERE g.hash IN (SELECT value FROM json_each(?2)) AND s.token_hash=?3 AND g.vault=?1 AND g.rule=-1 AND g.version=p.version AND g.expires>unixepoch() LIMIT 1)`, vault, s.grants, s.loginHash)
	if err != nil {
		return err
	}
	if count, _ := result.RowsAffected(); count != 1 {
		return fileError(423, "READING_EXPORT_REQUIRED", "导出包含受保护内容，请输入阅读密码授权本次导出")
	}
	return tx.Commit()
}
func (r *Repository) ReadingSearch(ctx context.Context, vault, q, tag string) ([]NoteHit, error) {
	rules, err := r.ReadingRules(ctx, vault)
	if err != nil {
		return nil, err
	}
	hits, err := r.Search(ctx, vault, q, tag)
	if err != nil {
		return nil, err
	}
	visible := make([]NoteHit, 0, len(hits))
	for _, hit := range hits {
		if rules.Blocker(hit.Path) == nil {
			visible = append(visible, hit)
		}
	}
	if tag == "" {
		term := strings.ToLower(strings.TrimSpace(q))
		for _, rule := range rules {
			if rule.Deleted || rule.Open || strings.HasSuffix(rule.Path, "/") || !rules.Visible(rule.Path) || !strings.Contains(strings.ToLower(rule.Path), term) {
				continue
			}
			var id string
			if err := r.db.QueryRowContext(ctx, `SELECT file_id FROM reading_rules WHERE id=?`, rule.ID).Scan(&id); err != nil {
				return nil, err
			}
			visible = append(visible, NoteHit{ID: id, Path: rule.Path})
		}
	}
	return visible, nil
}

// Evaluate source and destination before changing any path so the share lookup still sees the published file identity.
func checkReadingMove(ctx context.Context, tx *sql.Tx, rules ReadingRules, vault, src, dst, operation, shares string, confirmExposure bool) error {
	if src == "" || dst == "" || len(rules) == 0 {
		return nil
	}
	var own, inherited, destination bool
	for _, rule := range rules {
		own = own || rule.Path == src
		inherited = inherited || (rule.Path != src && entryContains(rule.Path, src))
		destination = destination || entryContains(rule.Path, dst)
	}
	if operation == "copy" && inherited && !own && !destination && !confirmExposure {
		return fileError(409, "READING_CONFIRM_EXPOSURE", "目标位置的这份内容将可以直接阅读，请确认")
	}
	if operation == "move" && destination && !inherited && !own {
		var n int
		if err := tx.QueryRowContext(ctx, `SELECT count(*) FROM (`+readingLinks+`)`, vault, src).Scan(&n); err != nil {
			return err
		}
		if n > 0 && shares != "keep" && shares != "stop" {
			return fileError(409, "READING_SHARES", "请选择如何处理已有分享")
		}
		if n > 0 && shares == "stop" {
			_, err := tx.ExecContext(ctx, `UPDATE share_links SET revoked=1 WHERE id IN (`+readingLinks+`)`, vault, src)
			return err
		}
	}
	return nil
}
