package store

import (
	"context"
	"database/sql"
	"encoding/json"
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
	return r.changeEntry(ctx, user, vault, key, in, false, &EntryResult{})
}

type BatchItem struct {
	Shares      string            `json:"shares,omitempty"`
	Expose      bool              `json:"confirm_exposure,omitempty"`
	Key         string            `json:"key"`
	Source      string            `json:"source"`
	Destination string            `json:"destination"`
	Expected    map[string]string `json:"expected"`
}
type EntryResult struct {
	Key         string            `json:"key"`
	Source      string            `json:"source"`
	Destination string            `json:"destination"`
	Versions    map[string]string `json:"versions"`
	Error       string            `json:"error,omitempty"`
}

func (r *Repository) ChangeEntries(ctx context.Context, user, vault, operation string, items []BatchItem) ([]EntryResult, error) {
	allowed, err := r.UserCanWriteVault(ctx, user, vault)
	if err != nil {
		return nil, err
	}
	if !allowed {
		return nil, ErrNotFound
	}
	if len(items) == 0 || len(items) > 200 || (operation != "move" && operation != "copy" && operation != "delete" && operation != "mkdir") {
		return nil, fileError(400, "INVALID_REQUEST", "无效的批量操作")
	}
	results := make([]EntryResult, 0, len(items))
	for _, item := range items {
		result := EntryResult{Key: item.Key, Source: item.Source, Destination: norm.NFC.String(item.Destination), Versions: map[string]string{}}
		if item.Key == "" || len(item.Key) > 128 {
			return nil, fileError(400, "INVALID_REQUEST", "缺少项目操作 ID")
		}
		err = r.changeEntry(ctx, user, vault, "batch:"+item.Key, EntryChange{Shares: item.Shares, Expose: item.Expose, Operation: operation, Source: item.Source, Destination: item.Destination, Expected: item.Expected}, true, &result)
		if err != nil {
			var conflict *SyncError
			if !errors.As(err, &conflict) {
				return nil, err
			}
			result.Error = conflict.Message
			result.Versions = nil
		}
		results = append(results, result)
	}
	return results, nil
}

const folderMarker = ".wenote-folder.json"

func parentDirectory(p string) string {
	p = strings.TrimSuffix(p, "/")
	return p[:strings.LastIndex(p, "/")+1]
}
func (r *Repository) markDirectory(ctx context.Context, tx *sql.Tx, user, vault, dir string) (FileResult, error) {
	bytes := []byte(`{"wenote":"directory","version":1}`)
	ref, err := r.putBytes(ctx, vault, bytes)
	if err != nil {
		return FileResult{}, err
	}
	key, err := newID("op")
	if err != nil {
		return FileResult{}, err
	}
	return r.writeFileTx(ctx, tx, vault, "", "create_file", key, FileWrite{Path: dir + folderMarker, Device: "web_" + user, Content: bytes}, ref)
}
func (r *Repository) changeEntry(ctx context.Context, user, vault, key string, in EntryChange, batch bool, result *EntryResult) error {
	src, dst := in.Source, norm.NFC.String(in.Destination)
	folder := strings.HasSuffix(src, "/")
	op := map[string]string{"move": "move_file", "copy": "create_file", "delete": "delete_file"}[in.Operation]
	mkdir := batch && in.Operation == "mkdir"
	if mkdir {
		dst = src
		op = "create_file"
	}
	if key == "" || !PortablePath(strings.TrimSuffix(src, "/")) || op == "" {
		return fileError(400, "INVALID_REQUEST", "无效的目录操作")
	}
	fold := func(s string) string { return cases.Fold().String(norm.NFC.String(s)) }
	sourceKey, destinationKey := fold(src), fold(dst)
	insideSource := folder && strings.HasPrefix(destinationKey, sourceKey)
	if !mkdir && in.Operation != "delete" && (!PortablePath(strings.TrimSuffix(dst, "/")) || strings.HasSuffix(dst, "/") != folder || destinationKey == sourceKey || insideSource) {
		return fileError(400, "INVALID_PATH", "请选择其他目标位置")
	}
	if mkdir && (!folder || len(in.Expected) != 0) {
		return fileError(400, "INVALID_PATH", "请选择新文件夹名称")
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
	}
	var prior, encoded string
	err = tx.QueryRowContext(ctx, `SELECT fingerprint,response FROM file_requests WHERE vault_id=? AND operation_id=?`, vault, key).Scan(&prior, &encoded)
	if err == nil {
		if prior != fingerprint {
			return fileError(409, "IDEMPOTENCY_KEY_REUSED", "operation already used")
		}
		if batch {
			if err := json.Unmarshal([]byte(encoded), result); err != nil {
				return err
			}
			for path := range result.Versions {
				if err := rules.Check(path); err != nil {
					return err
				}
			}
		}
		return nil
	}
	if !errors.Is(err, sql.ErrNoRows) {
		return err
	}
	if in.Operation != "delete" {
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
	parent := parentDirectory(dst)
	parentExists := parent == ""
	result.Versions = map[string]string{}
	conflict := fileError(409, "FILE_VERSION_CONFLICT", "目录内容已更改，请刷新后重试")
	for rows.Next() {
		var f entry
		if err = rows.Scan(&f.id, &f.path, &f.version, &f.content.Hash, &f.content.Size); err != nil {
			return err
		}
		if strings.HasPrefix(f.path, parent) {
			parentExists = true
		}
		if !mkdir && (f.path == src || folder && strings.HasPrefix(f.path, src)) {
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
	if batch && in.Operation != "delete" && !parentExists {
		return fileError(409, "PATH_CONFLICT", "目标父目录已不存在")
	}
	if mkdir {
		marker, err := r.markDirectory(ctx, tx, user, vault, src)
		if err != nil {
			return err
		}
		result.Versions[marker.Path] = marker.Version
	} else if len(entries) == 0 || len(entries) != len(in.Expected) {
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
		receipt, err := r.writeFileTx(ctx, tx, vault, f.id, op, changeKey, FileWrite{BasePath: f.path, BaseVersion: f.version, Device: "web_" + user, Path: dst + strings.TrimPrefix(f.path, src)}, f.content)
		if err != nil {
			return err
		}
		if in.Operation != "delete" {
			result.Versions[receipt.Path] = receipt.Version
		}
		if in.Operation == "copy" {
			if _, err = tx.ExecContext(ctx, `INSERT INTO reading_rules(vault,file_id) SELECT vault,? FROM reading_rules WHERE vault=? AND file_id=?`, receipt.FileID, vault, f.id); err != nil {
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
	if dir := parentDirectory(src); batch && dir != "" && (in.Operation == "move" || in.Operation == "delete") {
		var exists bool
		if err := tx.QueryRowContext(ctx, `SELECT EXISTS(SELECT 1 FROM files WHERE vault_id=? AND is_deleted=0 AND instr(path,?)=1)`, vault, dir).Scan(&exists); err != nil {
			return err
		}
		if !exists {
			if _, err = r.markDirectory(ctx, tx, user, vault, dir); err != nil {
				return err
			}
		}
	}
	encoded = "{}"
	if batch {
		data, err := json.Marshal(result)
		if err != nil {
			return err
		}
		encoded = string(data)
	}
	if _, err = tx.ExecContext(ctx, `INSERT INTO file_requests(vault_id,operation_id,fingerprint,response) VALUES(?,?,?,?)`, vault, key, fingerprint, encoded); err != nil {
		return err
	}
	return tx.Commit()
}
