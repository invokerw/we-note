package store

import (
	"archive/tar"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"regexp"
	"time"

	"github.com/weifei/we-note/services/api/internal/blob"
	"github.com/weifei/we-note/services/api/internal/sqlite"
)

// Both operations run under the repository's exclusive maintenance lock.
type HostRecoveryPreview struct {
	ID        string    `json:"id"`
	CreatedAt time.Time `json:"created_at"`
	Users     int       `json:"users"`
	Vaults    int       `json:"vaults"`
	Assets    int       `json:"assets"`
	Bytes     int64     `json:"bytes"`
	dir       string
}

func (r *Repository) HostRecoveryAvailable(ctx context.Context) (bool, error) {
	var empty bool
	err := r.db.QueryRowContext(ctx, `SELECT NOT EXISTS(SELECT 1 FROM users)`).Scan(&empty)
	return empty, err
}
func (r *Repository) requireEmptyHost(ctx context.Context) error {
	ok, err := r.HostRecoveryAvailable(ctx)
	if err != nil {
		return err
	}
	if !ok {
		return ErrConflict
	}
	if _, local := unwrap(r.startupStore).(*blob.LocalStore); !local {
		return errors.New("请使用本地存储启动空站点后恢复")
	}
	return nil
}

var archiveObjectName = regexp.MustCompile(`^storage/blobs/[A-Za-z0-9_-]+/[0-9a-f]{2}/[0-9a-f]{64}$`)

const recoveryLimit int64 = 1 << 40

func extractRecovery(ctx context.Context, dir string, input io.Reader, pass string) (backupManifest, int64, error) {
	var manifest backupManifest
	var total int64
	gz, err := archiveReader(input, pass)
	if err != nil {
		return manifest, 0, err
	}
	defer gz.Close()
	free, err := availableRecoveryBytes(dir)
	if err != nil {
		return manifest, 0, err
	}
	budget := &io.LimitedReader{R: gz, N: recoveryLimit + 1}
	tr := tar.NewReader(budget)
	count := 0
	for entries := 0; ; entries++ {
		if err = ctx.Err(); err != nil {
			return manifest, 0, err
		}
		h, err := tr.Next()
		if errors.Is(err, io.EOF) {
			break
		}
		if err != nil {
			return manifest, 0, err
		}
		object := archiveObjectName.MatchString(h.Name)
		if entries >= 1000000 || h.Typeflag != tar.TypeReg || (!object && h.Name != "wenote.db" && h.Name != "manifest.json") || h.Size > budget.N || h.Name == "manifest.json" && h.Size > 65536 {
			return manifest, 0, errors.New("归档条目或大小无效")
		}
		if uint64(h.Size) > free {
			return manifest, 0, errors.New("临时目录可用空间不足")
		}
		free -= uint64(h.Size)
		path := filepath.Join(dir, filepath.FromSlash(h.Name))
		if err = os.MkdirAll(filepath.Dir(path), 0700); err != nil {
			return manifest, 0, err
		}
		out, err := os.OpenFile(path, os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0600)
		if err != nil {
			return manifest, 0, err
		}
		n, err := io.Copy(out, tr)
		closeErr := out.Close()
		if err != nil || closeErr != nil || n != h.Size {
			return manifest, 0, errors.New("归档文件写入不完整，请检查磁盘空间与备份包")
		}
		if object {
			count++
			total += n
		}
	}
	// Read the gzip trailer and, for encrypted packages, the last authenticated age chunk.
	if n, err := io.Copy(io.Discard, budget); err != nil || n != 0 || budget.N <= 0 {
		return manifest, 0, errors.New("归档尾部校验失败")
	}
	raw, err := os.ReadFile(filepath.Join(dir, "manifest.json"))
	if err != nil {
		return manifest, 0, err
	}
	if err = json.Unmarshal(raw, &manifest); err != nil || manifest.Version != 1 || manifest.CreatedAt.IsZero() || manifest.Blobs != count {
		return manifest, 0, errors.New("不支持的备份格式或对象数量不符")
	}
	sum, err := fileChecksum(filepath.Join(dir, "wenote.db"))
	if err != nil {
		return manifest, 0, err
	}
	if manifest.DatabaseHash != "" && sum != manifest.DatabaseHash {
		return manifest, 0, errors.New("数据库摘要校验失败")
	}
	return manifest, total, nil
}
func checkHostSnapshot(ctx context.Context, stage, live *sqlite.Database) error {
	// Only accept the application's own schema before allowing SQL from the snapshot to run.
	schema := `SELECT coalesce(group_concat(def,char(10)), '') FROM (SELECT type||':'||name||':'||coalesce(sql,'') AS def FROM sqlite_schema WHERE name NOT GLOB 'sqlite_*' ORDER BY type,name)`
	var want, got string
	if err := live.QueryRowContext(ctx, schema).Scan(&want); err != nil {
		return err
	}
	if err := stage.QueryRowContext(ctx, schema).Scan(&got); err != nil {
		return err
	}
	if got != want {
		return errors.New("备份数据库结构与目标版本不匹配，请使用来源站点的兼容版本")
	}
	var check string
	var invalid int
	var version, maxVersion int
	if err := live.QueryRowContext(ctx, `SELECT max(version) FROM schema_migrations`).Scan(&maxVersion); err != nil {
		return err
	}
	if err := stage.QueryRowContext(ctx, `SELECT max(version) FROM schema_migrations`).Scan(&version); err != nil || version != maxVersion {
		return errors.New("不支持此数据库版本")
	}
	if err := stage.QueryRowContext(ctx, `PRAGMA integrity_check`).Scan(&check); err != nil || check != "ok" {
		return errors.New("数据库完整性校验失败")
	}
	if err := stage.QueryRowContext(ctx, `SELECT count(*) FROM pragma_foreign_key_check`).Scan(&invalid); err != nil || invalid != 0 {
		return errors.New("数据库引用不完整")
	}
	return nil
}
func (r *Repository) clearRecovery() {
	if r.recoveryTimer != nil {
		r.recoveryTimer.Stop()
		r.recoveryTimer = nil
	}
	if r.recovery != nil {
		os.RemoveAll(r.recovery.dir)
		r.recovery = nil
	}
}
func (r *Repository) PreviewHostRecovery(ctx context.Context, archive io.Reader, pass string) (*HostRecoveryPreview, error) {
	if err := r.requireEmptyHost(ctx); err != nil {
		return nil, err
	}
	r.clearRecovery()
	base := r.db.Filename + ".recovery"
	if err := os.MkdirAll(base, 0700); err != nil {
		return nil, err
	}
	dir := filepath.Join(base, "preview")
	// An abrupt exit may leave a target created before the SQLite commit. Only
	// reclaim our server-generated directory after verifying the site is empty.
	marker, err := os.ReadFile(filepath.Join(dir, "target.name"))
	if err != nil && !os.IsNotExist(err) {
		return nil, err
	}
	if regexp.MustCompile(`^\.wenote-restore-[0-9]+$`).Match(marker) {
		local := unwrap(r.startupStore).(*blob.LocalStore)
		if err = os.RemoveAll(filepath.Join(local.Directory(), string(marker))); err != nil {
			return nil, err
		}
	}
	if err := os.RemoveAll(dir); err != nil {
		return nil, err
	}
	if err := os.Mkdir(dir, 0700); err != nil {
		return nil, err
	}
	defer func() {
		if r.recovery == nil {
			os.RemoveAll(dir)
		}
	}()
	m, total, err := extractRecovery(ctx, dir, archive, pass)
	if err != nil {
		return nil, err
	}
	stage, err := sqlite.Open(ctx, filepath.Join(dir, "wenote.db"))
	if err != nil {
		return nil, err
	}
	defer stage.Close()
	if err = checkHostSnapshot(ctx, stage, r.db); err != nil {
		return nil, err
	}
	p := &HostRecoveryPreview{CreatedAt: m.CreatedAt, Bytes: total, dir: dir}
	var admin bool
	if err = stage.QueryRowContext(ctx, `SELECT (SELECT count(*) FROM users),(SELECT count(*) FROM vaults)+(SELECT count(*) FROM encrypted_vaults),(SELECT count(*) FROM assets),EXISTS(SELECT 1 FROM users WHERE role='system_admin' AND status='active')`).Scan(&p.Users, &p.Vaults, &p.Assets, &admin); err != nil {
		return nil, err
	}
	if !admin {
		return nil, errors.New("备份缺少可登录的管理员")
	}
	src, err := blob.NewLocalStore(filepath.Join(dir, "storage"))
	if err != nil {
		return nil, err
	}
	rows, err := stage.QueryContext(ctx, `SELECT DISTINCT vault_id,content_hash,content_size FROM (`+storedObjects+`)`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	count := 0
	for rows.Next() {
		var vault, hash string
		var size int64
		if err = rows.Scan(&vault, &hash, &size); err != nil {
			return nil, err
		}
		in, err := src.OpenContext(ctx, vault, hash, "")
		if err != nil {
			return nil, fmt.Errorf("缺少备份对象 %s", hash)
		}
		if err = verifyReader(in, hash, size); err != nil {
			return nil, err
		}
		count++
	}
	if err = rows.Err(); err != nil {
		return nil, err
	}
	if count != m.Blobs {
		return nil, errors.New("归档对象与数据库引用数量不符")
	}
	p.ID, err = newID("preview")
	if err != nil {
		return nil, err
	}
	r.recovery = p
	r.recoveryTimer = time.AfterFunc(time.Hour, func() {
		r.Maintenance.Lock()
		defer r.Maintenance.Unlock()
		if r.recovery == p {
			r.clearRecovery()
		}
	})
	return p, nil
}
func (r *Repository) ApplyHostRecovery(ctx context.Context, id string) error {
	if err := r.requireEmptyHost(ctx); err != nil {
		return err
	}
	p := r.recovery
	if p == nil || p.ID != id {
		return errors.New("预检已过期，请重新选择恢复包")
	}
	defer r.clearRecovery()
	filename := filepath.Join(p.dir, "wenote.db")
	stage, err := sqlite.Open(ctx, filename)
	if err != nil {
		return err
	}
	defer stage.Close()
	src, err := blob.NewLocalStore(filepath.Join(p.dir, "storage"))
	if err != nil {
		return err
	}
	// Only the staged database references this new local directory. Failed or
	// interrupted writes never become visible to the running site.
	local := unwrap(r.startupStore).(*blob.LocalStore)
	free, err := availableRecoveryBytes(local.Directory())
	if err != nil {
		return err
	}
	var needed int64
	if err = stage.QueryRowContext(ctx, `SELECT coalesce(sum(content_size),0) FROM (`+storedObjects+`)`).Scan(&needed); err != nil {
		return err
	}
	if uint64(needed) > free {
		return errors.New("目标存储可用空间不足")
	}
	targetDir, err := os.MkdirTemp(local.Directory(), ".wenote-restore-")
	if err != nil {
		return err
	}
	installed := false
	defer func() {
		if !installed {
			os.RemoveAll(targetDir)
		}
	}()
	if err = os.WriteFile(filepath.Join(p.dir, "target.name"), []byte(filepath.Base(targetDir)), 0600); err != nil {
		return err
	}
	target, err := blob.NewLocalStore(targetDir)
	if err != nil {
		return err
	}
	if err = copyObjects(ctx, stage.DB, src, target, true); err != nil {
		return err
	}
	var owner string
	if err = stage.QueryRowContext(ctx, `SELECT id FROM users WHERE role='system_admin' AND status='active' ORDER BY id LIMIT 1`).Scan(&owner); err != nil {
		return err
	}
	if _, err = stage.ExecContext(ctx, `
        UPDATE user_assistant_settings SET key_cipher='' WHERE key_cipher!='';
        DELETE FROM system_settings WHERE key IN ('smtp','public_url','mail_link_origin'); DELETE FROM portable_imports;DELETE FROM retired_object_keys;`); err != nil {
		return err
	}
	dest, err := r.db.Conn(ctx)
	if err != nil {
		return err
	}
	defer dest.Close()
	if err = keepRecoveryCatalog(ctx, dest, filename, owner, owner, id, ""); err != nil {
		return err
	}
	cfg, err := r.encryptedJSON(StorageConfig{Kind: "local", Directory: targetDir})
	if err != nil {
		return err
	}
	if _, err = stage.ExecContext(ctx, `INSERT OR REPLACE INTO system_settings(key,value,updated_at) VALUES('storage_online',?,CURRENT_TIMESTAMP)`, cfg); err != nil {
		return err
	}
	owners, err := readOwners(ctx, stage.DB)
	if err != nil {
		return err
	}
	if err = installSnapshot(ctx, dest, stage); err != nil {
		return err
	}
	installed = true
	r.owners = owners
	r.blobStore = ownedStore{target, owners}
	dest.Close()
	return r.SetPublicBase(ctx, r.origins.Load().deployment)
}
