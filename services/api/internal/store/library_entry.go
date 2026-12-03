package store

import (
	"context"
	"database/sql"
	"errors"
	"strings"

	"golang.org/x/text/cases"
	"golang.org/x/text/unicode/norm"
)

// A trailing slash denotes a folder. Expected pins the complete set of notes the user saw.
type EntryChange struct {
	Shares      string            `json:"shares,omitempty"`
	Expose      bool              `json:"confirm_exposure,omitempty"`
	Operation   string            `json:"operation"`
	Source      string            `json:"source"`
	Destination string            `json:"destination"`
	Expected    map[string]string `json:"expected"`
}

func (r *Repository) ChangeEntry(ctx context.Context, user, vault, key string, in EntryChange) error {
	allowed, err := r.UserCanWriteVault(ctx, user, vault)
	if err != nil {
		return err
	}
	if !allowed {
		return ErrNotFound
	}
	src, dst := in.Source, norm.NFC.String(in.Destination)
	folder := strings.HasSuffix(src, "/")
	op := map[string]string{"move": "move_file", "copy": "create_file", "delete": "delete_file"}[in.Operation]
	if key == "" || !PortablePath(strings.TrimSuffix(src, "/")) || op == "" {
		return fileError(400, "INVALID_REQUEST", "无效的目录操作")
	}
	fold := func(s string) string { return cases.Fold().String(norm.NFC.String(s)) }
	sourceKey, destinationKey := fold(src), fold(dst)
	insideSource := folder && strings.HasPrefix(destinationKey, sourceKey)
	if in.Operation != "delete" && (!PortablePath(strings.TrimSuffix(dst, "/")) || strings.HasSuffix(dst, "/") != folder || destinationKey == sourceKey || insideSource) {
		return fileError(400, "INVALID_PATH", "请选择其他目标位置")
	}
	fingerprint, err := FingerprintRequest([]any{user, "entry", in})
	if err != nil {
		return err
	}
	tx, err := r.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	var prior string
	err = tx.QueryRowContext(ctx, `SELECT fingerprint FROM file_requests WHERE vault_id=? AND operation_id=?`, vault, key).Scan(&prior)
	if err == nil {
		if prior != fingerprint {
			return fileError(409, "IDEMPOTENCY_KEY_REUSED", "operation already used")
		}
		return nil
	}
	if !errors.Is(err, sql.ErrNoRows) {
		return err
	}
	rules, err := loadReadingRules(ctx, tx, vault)
	if err != nil {
		return err
	}
	if err = rules.Check(src); err != nil {
		return err
	}
	if in.Operation != "delete" {
		if err = rules.Check(dst); err != nil {
			return err
		}
		if err = checkReadingMove(ctx, tx, rules, vault, src, dst, in.Shares, in.Expose, in.Operation == "move"); err != nil {
			return err
		}
	}
	rows, err := tx.QueryContext(ctx, `SELECT id,path,COALESCE(current_version_id,''),current_content_hash,current_content_size FROM files WHERE vault_id=? AND is_deleted=0 ORDER BY path`, vault)
	if err != nil {
		return err
	}
	defer rows.Close()
	type entry struct {
		id, path, version string
		content           storedContent
	}
	var entries []entry
	conflict := fileError(409, "FILE_VERSION_CONFLICT", "目录内容已更改，请刷新后重试")
	for rows.Next() {
		var f entry
		if err = rows.Scan(&f.id, &f.path, &f.version, &f.content.Hash, &f.content.Size); err != nil {
			return err
		}
		if f.path == src || folder && strings.HasPrefix(f.path, src) {
			if expected, ok := in.Expected[f.path]; !ok || expected != f.version || f.version == "" {
				return conflict
			}
			entries = append(entries, f)
		} else if in.Operation != "delete" && (fold(f.path) == strings.TrimSuffix(destinationKey, "/") || strings.HasPrefix(fold(f.path), strings.TrimSuffix(destinationKey, "/")+"/")) {
			return fileError(409, "PATH_CONFLICT", "目标位置已存在同名项目")
		}
	}
	if err = rows.Err(); err != nil {
		return err
	}
	if err = rows.Close(); err != nil {
		return err
	}
	if len(entries) == 0 || len(entries) != len(in.Expected) {
		return conflict
	}
	for _, f := range entries {
		if err := rules.Check(f.path); err != nil {
			return err
		}
		if in.Operation != "delete" {
			if err := rules.Check(dst + strings.TrimPrefix(f.path, src)); err != nil {
				return err
			}
		}
		changeKey, err := newID("op")
		if err != nil {
			return err
		}
		result, err := r.writeFileTx(ctx, tx, vault, f.id, op, changeKey, FileWrite{BasePath: f.path, BaseVersion: f.version, Device: "web_" + user, Path: dst + strings.TrimPrefix(f.path, src)}, f.content)
		if err != nil {
			return err
		}
		if in.Operation == "copy" {
			if _, err = tx.ExecContext(ctx, `INSERT INTO reading_rules(vault,file_id) SELECT vault,? FROM reading_rules WHERE vault=? AND file_id=?`, result.FileID, vault, f.id); err != nil {
				return err
			}
		}
		if folder && in.Operation == "delete" {
			if _, err = tx.ExecContext(ctx, `INSERT INTO trash_folder_members(vault_id,item,batch,folder) VALUES(?,?,?,?)`, vault, f.id, key, src); err != nil {
				return err
			}
		}
	}
	if folder && in.Operation == "move" {
		_, err = tx.ExecContext(ctx, `UPDATE reading_rules SET folder=?1 || substr(folder,length(?2)+1) WHERE vault=?3 AND instr(folder,?2)=1`, dst, src, vault)
	}
	if folder && in.Operation == "copy" {
		_, err = tx.ExecContext(ctx, `INSERT INTO reading_rules(vault,folder) SELECT vault,?1 || substr(folder,length(?2)+1) FROM reading_rules WHERE vault=?3 AND instr(folder,?2)=1`, dst, src, vault)
	}
	if err != nil {
		return err
	}
	if _, err = tx.ExecContext(ctx, `INSERT INTO file_requests(vault_id,operation_id,fingerprint,response) VALUES(?,?,?,'{}')`, vault, key, fingerprint); err != nil {
		return err
	}
	return tx.Commit()
}
