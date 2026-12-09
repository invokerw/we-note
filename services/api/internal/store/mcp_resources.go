package store

import (
	"bytes"
	"context"
	"crypto/sha256"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"path"
	"strings"
)

type mcpResource struct {
	path  string
	asset Asset
}

func contentDigest(data []byte) string { return fmt.Sprintf("sha256:%x", sha256.Sum256(data)) }
func (r *Repository) mcpFileReferences(p string, data []byte) []string {
	if !strings.HasSuffix(strings.ToLower(p), ".mind.json") {
		return r.assetReferences(data)
	}
	var doc any
	if json.Unmarshal(bytes.TrimPrefix(data, []byte("\ufeff")), &doc) != nil {
		return r.assetReferences(data)
	}
	found := map[string]bool{}
	_ = walkMindValues(doc, func(_ string, value any) error {
		if s, ok := value.(string); ok && strings.Contains(s, "/assets/") {
			for _, ref := range r.assetReferences([]byte(s)) {
				found[ref] = true
			}
		}
		return nil
	})
	return sortedImportKeys(found)
}
func (r *Repository) mcpResources(ctx context.Context, tx *sql.Tx, g MCPConnection, vault string, f mcpFile, data []byte) (map[string]mcpResource, error) {
	references := map[string]mcpResource{}
	type binding struct{ ref, path, id string }
	bindings := []binding{}
	rows, err := tx.QueryContext(ctx, `SELECT reference,path,asset FROM mcp_resource_refs WHERE version=? ORDER BY reference`, f.Version)
	if err != nil {
		return nil, err
	}
	for rows.Next() {
		var b binding
		if err = rows.Scan(&b.ref, &b.path, &b.id); err != nil {
			rows.Close()
			return nil, err
		}
		bindings = append(bindings, b)
	}
	err = rows.Err()
	rows.Close()
	if err != nil {
		return nil, err
	}
	rules, err := loadReadingRules(ctx, tx, vault)
	if err != nil {
		return nil, err
	}
	for _, b := range bindings {
		a, e := r.scanAsset(tx.QueryRowContext(ctx, assetSelect+` WHERE a.id=? AND a.vault_id=? AND a.is_deleted=0 AND u.status='completed'`, b.id, vault))
		if e != nil {
			return nil, e
		}
		references[b.ref] = mcpResource{b.path, a}
	}
	for _, ref := range r.mcpFileReferences(f.Path, data) {
		if _, ok := references[ref]; ok {
			continue
		}
		a, e := r.assetForReference(ctx, tx, g.User, vault, ref)
		if e != nil {
			return nil, fileError(409, "ASSET_NOT_READY", "笔记引用了不在授权来源库中的资源")
		}
		references[ref] = mcpResource{path.Join("assets", strings.TrimPrefix(a.Hash, "sha256:"), path.Base(a.Name)), a}
	}
	for _, res := range references {
		if err = checkReadingAsset(ctx, tx, rules, res.asset); err != nil {
			return nil, err
		}
	}
	return references, nil
}
func (r *Repository) writeMCPBytes(ctx context.Context, tx *sql.Tx, g MCPConnection, vault, p string, data []byte, refs map[string]mcpResource) (FileResult, error) {
	var out FileResult
	if strings.EqualFold(path.Ext(p), ".md") {
		urls := map[string]string{}
		for original, res := range refs {
			if original != res.asset.URL {
				urls[original] = res.asset.URL
			}
		}
		if len(urls) > 0 {
			var buf bytes.Buffer
			_, err := rewriteMarkdownLinks(&buf, data, urls, func(dest, suffix string, auto bool) string {
				if auto {
					return "<" + dest + suffix + ">"
				}
				return dest + suffix
			})
			if err != nil {
				return out, err
			}
			data = buf.Bytes()
		}
	}
	// An inline upload can also refer to an existing same-vault image. Check it before the new version starts pinning it.
	rules, err := loadReadingRules(ctx, tx, vault)
	if err != nil {
		return out, err
	}
	for _, original := range r.mcpFileReferences(p, data) {
		if _, ok := refs[original]; ok {
			continue
		}
		asset, e := r.assetForReference(ctx, tx, g.User, vault, original)
		if e != nil {
			return out, fileError(409, "ASSET_NOT_READY", "笔记引用了不可用的资源")
		}
		if e = checkReadingAsset(ctx, tx, rules, asset); e != nil {
			return out, e
		}
	}
	for _, res := range refs {
		if err = checkReadingAsset(ctx, tx, rules, res.asset); err != nil {
			return out, err
		}
	}
	if len(data) > maxNoteBytes {
		return out, fileError(413, "NOTE_TOO_LARGE", "笔记超过 16 MiB")
	}
	if needsTextContent(p) {
		if err := validateTextContent(data); err != nil {
			return out, err
		}
	}
	ref, err := r.putBytes(ctx, vault, data)
	if err != nil {
		return out, err
	}
	key, err := newID("op")
	if err != nil {
		return out, err
	}
	out, err = r.writeFileTx(ctx, tx, vault, "", "create_file", key, FileWrite{Path: p, Content: data, Device: "web_" + g.User}, ref)
	if err != nil {
		return out, err
	}
	if _, err = r.readNoteBlobAt(ctx, vault, ref.Hash, ref.Size, ref.Key); err != nil {
		return out, err
	}
	for original, res := range refs {
		reference := original
		if strings.EqualFold(path.Ext(p), ".md") {
			reference = res.asset.URL
		}
		if _, err = tx.ExecContext(ctx, `INSERT OR IGNORE INTO mcp_resource_refs(version,reference,path,asset) VALUES(?,?,?,?)`, out.Version, reference, res.path, res.asset.ID); err != nil {
			return out, err
		}
		if _, err = tx.ExecContext(ctx, `INSERT OR IGNORE INTO version_image_refs VALUES(?,?)`, out.Version, res.asset.ID); err != nil {
			return out, err
		}
	}
	return out, r.verifyMCPResources(ctx, tx, g, vault, mcpFile{Version: out.Version})
}
func (r *Repository) verifyMCPResources(ctx context.Context, tx *sql.Tx, g MCPConnection, vault string, f mcpFile) error {
	refs, err := r.mcpResources(ctx, tx, g, vault, f, nil)
	if err != nil {
		return err
	}
	for _, ref := range refs {
		a := ref.asset
		stream, err := r.blobStore.OpenContext(ctx, vault, a.Hash, a.StorageKey)
		if err != nil {
			return err
		}
		h := sha256.New()
		n, err := io.Copy(h, io.LimitReader(stream, a.Size+1))
		stream.Close()
		if err != nil {
			return err
		}
		if n != a.Size || fmt.Sprintf("sha256:%x", h.Sum(nil)) != a.Hash {
			return errors.New("stored resource failed integrity check")
		}
	}
	return nil
}

// A portable import can declare arbitrary display references. Only propagate a URL after
// proving it named this source asset, or an earlier verified copy of that asset.
func (r *Repository) registerCopiedMCPURL(ctx context.Context, tx *sql.Tx, user, original string, source, target Asset) error {
	scoped, ok := r.assetPath(original)
	if !ok || strings.Count(scoped, "/") != 5 {
		return nil
	}
	actual, err := r.assetForReference(ctx, tx, user, source.Vault, original)
	if err != nil && !errors.Is(err, ErrNotFound) {
		return err
	}
	trusted := actual.ID == source.ID
	if !trusted {
		if err = tx.QueryRowContext(ctx, `SELECT EXISTS(SELECT 1 FROM mcp_copied_resource_urls WHERE original_path=? AND asset=?)`, scoped, source.ID).Scan(&trusted); err != nil {
			return err
		}
	}
	if trusted {
		_, err = tx.ExecContext(ctx, `INSERT OR IGNORE INTO mcp_copied_resource_urls(original_path,asset) VALUES(?,?)`, scoped, target.ID)
		return err
	}
	return nil
}

// Keep package-relative aliases through ordinary web edits, desktop sync and restoration.
func (r *Repository) inheritMCPResources(ctx context.Context, tx *sql.Tx, vault, version, hash string, size int64) error {
	const parentRefs = `SELECT ref.reference,ref.path,ref.asset FROM mcp_resource_refs ref JOIN file_versions child ON child.parent_version_id=ref.version WHERE child.id=?`
	var exists bool
	if err := tx.QueryRowContext(ctx, `SELECT EXISTS(`+parentRefs+`)`, version).Scan(&exists); err != nil || !exists {
		return err
	}
	data, err := r.readNoteBlobWithQuery(ctx, tx, vault, hash, size)
	if err != nil {
		return err
	}
	if _, err = tx.ExecContext(ctx, `INSERT INTO mcp_resource_refs SELECT ?,reference,path,asset FROM (`+parentRefs+`) WHERE instr(?,CAST(reference AS BLOB))>0`, version, version, data); err != nil {
		return err
	}
	_, err = tx.ExecContext(ctx, `INSERT OR IGNORE INTO version_image_refs SELECT version,asset FROM mcp_resource_refs WHERE version=?`, version)
	return err
}

// Resolve image URLs in a native file without altering any of its stored bytes.
func (r *Repository) NoteResourceURLs(ctx context.Context, vault, p string) (map[string]string, error) {
	tx, err := r.db.BeginTx(ctx, nil)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()
	var f mcpFile
	err = tx.QueryRowContext(ctx, `SELECT id,path,current_version_id,current_content_hash,current_content_size FROM files WHERE vault_id=? AND path=? AND is_deleted=0`, vault, p).Scan(&f.ID, &f.Path, &f.Version, &f.Hash, &f.Size)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	if err = checkReadingTargets(ctx, tx, vault, f.ID, p); err != nil {
		return nil, err
	}
	data, err := r.readNoteBlobWithQuery(ctx, tx, vault, f.Hash, f.Size)
	if err != nil {
		return nil, err
	}
	refs, err := r.mcpResources(ctx, tx, MCPConnection{}, vault, f, data)
	if err != nil {
		return nil, err
	}
	urls := map[string]string{}
	for ref, res := range refs {
		if PictureType(res.asset.Type) {
			urls[ref] = res.asset.URL
		}
	}
	return urls, nil
}
