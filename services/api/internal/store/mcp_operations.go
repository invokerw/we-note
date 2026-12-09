package store

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"path"
	"strings"
	"time"
)

type mcpOperation struct {
	source, target, fingerprint string
	plan                        movePlan
	result                      map[string]any
}

func findMCPOperation(ctx context.Context, tx *sql.Tx, connection, id string) (op mcpOperation, err error) {
	var p, b []byte
	err = tx.QueryRowContext(ctx, `SELECT source,target,fingerprint,plan,result FROM mcp_operations WHERE connection=? AND id=?`, connection, id).Scan(&op.source, &op.target, &op.fingerprint, &p, &b)
	if err == nil {
		err = json.Unmarshal(p, &op.plan)
	}
	if err == nil {
		err = json.Unmarshal(b, &op.result)
	}
	return
}
func (op mcpOperation) save(ctx context.Context, tx *sql.Tx, connection, id string) error {
	p, err := json.Marshal(op.plan)
	if err != nil {
		return err
	}
	b, err := json.Marshal(op.result)
	if err != nil {
		return err
	}
	_, err = tx.ExecContext(ctx, `INSERT INTO mcp_operations(connection,id,fingerprint,source,target,plan,result) VALUES(?,?,?,?,?,?,?) ON CONFLICT(connection,id) DO UPDATE SET plan=excluded.plan,result=excluded.result`, connection, id, op.fingerprint, op.source, op.target, p, b)
	return err
}
func (op mcpOperation) allowed(ctx context.Context, tx *sql.Tx, g MCPConnection, write bool) error {
	for _, side := range []string{op.source, op.target} {
		if side == "" {
			continue
		}
		if err := g.access(side, write); err != nil {
			return err
		}
		rules, err := loadReadingRules(ctx, tx, side)
		if err != nil {
			return err
		}
		if len(rules) == 0 {
			continue
		}
		check := func(id, p string) error {
			if rules.FileBlocker(p, id) != nil {
				return lockedReading()
			}
			if id == "" {
				return nil
			}
			var live string
			err := tx.QueryRowContext(ctx, `SELECT path FROM files WHERE vault_id=? AND id=?`, side, id).Scan(&live)
			if errors.Is(err, sql.ErrNoRows) {
				return nil
			}
			if err != nil {
				return err
			}
			if rules.FileBlocker(live, id) != nil {
				return lockedReading()
			}
			return nil
		}
		for _, item := range op.plan.Items {
			if side == op.source {
				err = check(item.Source.ID, item.Source.Path)
			} else if !item.Keep {
				err = check(item.Written.FileID, item.Target)
			}
			if err != nil {
				return err
			}
		}
		if side == op.target {
			for _, f := range op.plan.Receipts {
				if err = check(f.ID, f.Path); err != nil {
					return err
				}
			}
		}
	}
	return nil
}

// Each step commits the operation receipt together with the sync changes it describes.
// If cancellation occurs between steps, the same connection and operation ID resume it.
func (r *Repository) RunMCP(ctx context.Context, token, tool string, a MCPArgs) (map[string]any, error) {
	fingerprint, err := FingerprintRequest([]any{tool, a})
	if err != nil {
		return nil, err
	}
	for {
		out, again, err := r.mcpStep(ctx, token, tool, a, fingerprint)
		if err != nil || !again {
			return out, err
		}
	}
}
func (r *Repository) mcpStep(ctx context.Context, token, tool string, a MCPArgs, fingerprint string) (map[string]any, bool, error) {
	tx, err := r.db.BeginTx(ctx, nil)
	if err != nil {
		return nil, false, err
	}
	defer tx.Rollback()
	g, err := loadMCPConnection(ctx, tx, token)
	if err != nil {
		return nil, false, err
	}
	switch tool {
	case "search_notes", "read_note", "read_mindmap_nodes":
		out, e := r.readMCPNotes(ctx, tx, g, tool, a)
		return out, false, e
	case "list_vaults":
		return map[string]any{"vaults": g.Vaults, "can_create": g.CanCreate}, false, nil
	case "list_entries", "export_entries":
		if err = g.access(a.Vault, false); err != nil {
			return nil, false, err
		}
		var out map[string]any
		if tool == "list_entries" {
			out, err = listMCPEntries(ctx, tx, a)
		} else {
			out, err = r.exportMCP(ctx, tx, g, a)
		}
		return out, false, err
	}
	if strings.TrimSpace(a.Operation) == "" || len(a.Operation) > 256 {
		return nil, false, mcpArg("需要有效的 operation_id")
	}
	op, err := findMCPOperation(ctx, tx, g.ID, a.Operation)
	exists := err == nil
	if err != nil && !errors.Is(err, sql.ErrNoRows) {
		return nil, false, err
	}
	if tool == "get_operation" {
		if !exists {
			return nil, false, ErrNotFound
		}
		if err = op.allowed(ctx, tx, g, false); err != nil {
			return nil, false, err
		}
		return op.result, false, nil
	}
	if tool == "create_vault" && !g.CanCreate {
		return nil, false, mcpDenied()
	}
	if exists {
		if op.fingerprint != fingerprint {
			return nil, false, fileError(409, "IDEMPOTENCY_KEY_REUSED", "该操作 ID 对应其他参数")
		}
		if err = op.allowed(ctx, tx, g, true); err != nil {
			return nil, false, err
		}
		if op.result["status"] == "completed" || op.result["status"] == "conflict" {
			return op.result, false, nil
		}
	} else {
		op.fingerprint = fingerprint
		op.target = a.Vault
		op.result = map[string]any{"operation_id": a.Operation, "tool": tool, "status": "planned", "target_written": false, "target_synced": false, "source_trashed": false, "conflicts": []string{}}
		if tool == "transfer_entries" {
			op.source, op.target = a.Source, a.Target
			if a.Source == "" || a.Target == "" || a.Source == a.Target {
				return nil, false, mcpArg("请选择不同的来源库和目标库")
			}
		}
		if tool != "create_vault" {
			if op.target == "" {
				return nil, false, mcpArg("缺少目标库 ID")
			}
			if err = op.allowed(ctx, tx, g, true); err != nil {
				return nil, false, err
			}
		}
	}
	if _, err = tx.ExecContext(ctx, "SAVEPOINT mcp_action"); err != nil {
		return nil, false, err
	}
	newVault := ""
	switch tool {
	case "create_vault":
		name := strings.TrimSpace(a.Name)
		if name == "" || len(name) > 512 {
			return nil, false, mcpArg("请填写库名（最多 512 字节）")
		}
		newVault, err = insertVault(ctx, tx, g.User, name, time.Now().UTC())
		if err == nil {
			_, err = tx.ExecContext(ctx, `INSERT INTO mcp_vaults VALUES(?,?,1)`, g.ID, newVault)
		}
		op.target = newVault
		op.result["vault_id"] = newVault
		op.result["name"] = name
	case "import_bundle", "import_mindmap", "create_note", "move_note", "delete_note", "edit_note", "edit_mindmap":
		var detail map[string]any
		if tool == "import_bundle" || tool == "import_mindmap" {
			detail, err = r.importMCP(ctx, tx, g, a, tool)
		} else {
			detail, err = r.writeMCPNote(ctx, tx, g, tool, a)
		}
		if err == nil {
			if files, ok := detail["files"].([]FileResult); ok {
				for _, f := range files {
					op.plan.Receipts = append(op.plan.Receipts, receiptFile{f.FileID, f.Path})
				}
			}
			if id, ok := detail["file_id"].(string); ok {
				p, _ := detail["path"].(string)
				op.plan.Receipts = append(op.plan.Receipts, receiptFile{id, p})
			}
			for k, v := range detail {
				op.result[k] = v
			}
		}
	case "transfer_entries":
		switch {
		case !exists:
			op.plan, err = makeMovePlan(ctx, tx, a.Source, a.Paths, a.Mode, a.Destination)
			if err == nil {
				err = checkMoveDestination(ctx, tx, a.Target, op.plan)
			}
		case op.result["status"] == "planned":
			err = r.copyMCPPlan(ctx, tx, g, &op)
			if err == nil {
				op.result["status"] = "target_synced"
				op.result["target_written"] = true
				op.result["target_synced"] = true
			}
		case op.result["status"] == "target_synced":
			err = r.trashMCPPlan(ctx, tx, g, &op)
			if err == nil {
				op.result["status"] = "completed"
				op.result["source_trashed"] = op.result["source_revision"] != nil
			}
		default:
			return nil, false, errors.New("invalid transfer phase")
		}
	default:
		return nil, false, mcpArg("未知工具")
	}
	if err != nil {
		var conflict *SyncError
		if tool != "transfer_entries" || !errors.As(err, &conflict) || conflict.Status != 409 {
			return nil, false, err
		}
		if _, err = tx.ExecContext(ctx, "ROLLBACK TO mcp_action"); err != nil {
			return nil, false, err
		}
		op.result["status"] = "conflict"
		op.result["code"] = conflict.Code
		op.result["conflicts"] = []string{conflict.Message}
	} else if tool != "transfer_entries" {
		op.result["status"] = "completed"
		op.result["target_written"] = true
		op.result["target_synced"] = true
	}
	if op.source != "" {
		op.result["source_vault_id"] = op.source
	}
	if op.target != "" {
		op.result["target_vault_id"] = op.target
	}
	if err = op.save(ctx, tx, g.ID, a.Operation); err != nil {
		return nil, false, err
	}
	if newVault != "" {
		r.owners.Store(newVault, g.User)
	}
	if err = tx.Commit(); err != nil {
		if newVault != "" {
			r.owners.Delete(newVault)
		}
		return nil, false, err
	}
	return op.result, op.result["status"] == "planned" || op.result["status"] == "target_synced", nil
}
func (r *Repository) copyMCPPlan(ctx context.Context, tx *sql.Tx, g MCPConnection, op *mcpOperation) error {
	if err := checkSourceSnapshot(ctx, tx, op.source, op.plan); err != nil {
		return err
	}
	if err := checkMoveDestination(ctx, tx, op.target, op.plan); err != nil {
		return err
	}
	var n int
	var revision int64
	for i := range op.plan.Items {
		item := &op.plan.Items[i]
		if item.Keep {
			continue
		}
		data, err := r.readNoteBlobWithQuery(ctx, tx, op.source, item.Source.Hash, item.Source.Size)
		if err != nil {
			return err
		}
		refs, err := r.mcpResources(ctx, tx, g, op.source, item.Source, data)
		if err != nil {
			return err
		}
		resources := map[string]mcpResource{}
		for original, res := range refs {
			url, e := r.copyAsset(ctx, tx, op.target, res.asset)
			if e != nil {
				return e
			}
			copied, e := r.assetForReference(ctx, tx, g.User, op.target, url)
			if e != nil {
				return e
			}
			if e = r.registerCopiedMCPURL(ctx, tx, g.User, original, res.asset, copied); e != nil {
				return e
			}
			resources[original] = mcpResource{res.path, copied}
		}
		item.Written, err = r.writeMCPBytes(ctx, tx, g, op.target, item.Target, data, resources)
		if err != nil {
			return err
		}
		n++
		revision = item.Written.Revision
	}
	op.result["entries_written"] = n
	op.result["target_revision"] = revision
	return nil
}
func (r *Repository) trashMCPPlan(ctx context.Context, tx *sql.Tx, g MCPConnection, op *mcpOperation) error {
	if err := checkSourceSnapshot(ctx, tx, op.source, op.plan); err != nil {
		return err
	}
	target, err := mcpFiles(ctx, tx, op.target)
	if err != nil {
		return err
	}
	byID := map[string]mcpFile{}
	for _, f := range target {
		byID[f.ID] = f
	}
	for _, item := range op.plan.Items {
		if item.Keep {
			continue
		}
		f := byID[item.Written.FileID]
		if f.Path != item.Target || f.Version != item.Written.Version || f.Hash != item.Written.Hash {
			return fileError(409, "TARGET_CHANGED", "目标文件已改变："+item.Target)
		}
		if _, err = r.readNoteBlobWithQuery(ctx, tx, op.target, f.Hash, f.Size); err != nil {
			return err
		}
		if err = r.verifyMCPResources(ctx, tx, g, op.target, f); err != nil {
			return err
		}
	}
	groups := map[string]string{}
	for _, item := range op.plan.Items {
		if item.Keep {
			continue
		}
		f := item.Source
		key, e := newID("op")
		if e != nil {
			return e
		}
		result, e := r.writeFileTx(ctx, tx, op.source, f.ID, "delete_file", key, FileWrite{BasePath: f.Path, BaseVersion: f.Version, Device: "web_" + g.User}, storedContent{})
		if e != nil {
			return e
		}
		op.result["source_revision"] = result.Revision
		// Use the standard trash batch so a moved folder can be restored in one action.
		for _, root := range op.plan.Paths {
			if !within(f.Path, root) || f.Path == root {
				continue
			}
			folder := root
			if op.plan.Mode == "contents" {
				child, _, nested := strings.Cut(subpath(f.Path, root), "/")
				if !nested {
					break
				}
				folder = path.Join(root, child)
			}
			if groups[folder] == "" {
				groups[folder] = key
			}
			if _, e = tx.ExecContext(ctx, `INSERT INTO trash_folder_members(vault_id,item,batch,folder) VALUES(?,?,?,?)`, op.source, f.ID, groups[folder], folder+"/"); e != nil {
				return e
			}
			break
		}
	}
	for _, p := range op.plan.Paths {
		keep := p
		if op.plan.Mode == "folder" {
			keep = path.Dir(p)
		}
		if keep == "." || keep == "" {
			continue
		}
		var exists bool
		if err = tx.QueryRowContext(ctx, `SELECT EXISTS(SELECT 1 FROM files WHERE vault_id=? AND is_deleted=0 AND instr(path,?)=1)`, op.source, keep+"/").Scan(&exists); err != nil {
			return err
		}
		if !exists {
			marker, e := r.markDirectory(ctx, tx, g.User, op.source, keep+"/")
			if e != nil {
				return e
			}
			op.result["source_revision"] = marker.Revision
		}
	}
	return nil
}
