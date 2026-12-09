package store

import (
	"context"
	"database/sql"
	"errors"
	"strings"
)

type MCPVault struct {
	ID    string `json:"vault_id"`
	Name  string `json:"name,omitempty"`
	Read  bool   `json:"read"`
	Write bool   `json:"write"`
	Trash bool   `json:"trash"`
}
type MCPConnection struct {
	ID        string     `json:"id"`
	Name      string     `json:"name"`
	CanCreate bool       `json:"can_create"`
	Vaults    []MCPVault `json:"vaults"`
	User      string     `json:"-"`
}

func mcpDenied() error {
	return fileError(403, "ACCESS_DENIED", "当前连接没有所需的库权限")
}
func (g MCPConnection) access(vault string, write bool) error {
	for _, v := range g.Vaults {
		if v.ID == vault && (!write || v.Write) {
			return nil
		}
	}
	return mcpDenied()
}
func grantVaults(ctx context.Context, q readingQuery, id string) ([]MCPVault, error) {
	rows, err := q.QueryContext(ctx, `SELECT v.id,v.name,g.writable AND m.role IN ('owner','editor') FROM mcp_vaults g JOIN mcp_connections c ON c.id=g.connection JOIN workspace_members m ON m.user_id=c.user_id AND m.vault_id=g.vault JOIN vaults v ON v.id=g.vault WHERE c.id=? ORDER BY v.created_at,v.id`, id)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []MCPVault{}
	for rows.Next() {
		v := MCPVault{Read: true}
		if err = rows.Scan(&v.ID, &v.Name, &v.Write); err != nil {
			return nil, err
		}
		v.Trash = v.Write
		out = append(out, v)
	}
	return out, rows.Err()
}
func loadMCPConnection(ctx context.Context, q readingQuery, token string) (g MCPConnection, err error) {
	if !strings.HasPrefix(token, "mcp_") {
		return g, ErrUnauthorized
	}
	err = q.QueryRowContext(ctx, `SELECT c.id,c.name,c.can_create,c.user_id FROM mcp_connections c JOIN users u ON u.id=c.user_id WHERE c.token_hash=? AND u.status='active'`, secretHash(token)).Scan(&g.ID, &g.Name, &g.CanCreate, &g.User)
	if errors.Is(err, sql.ErrNoRows) {
		return g, ErrUnauthorized
	}
	if err == nil {
		g.Vaults, err = grantVaults(ctx, q, g.ID)
	}
	return
}
func (r *Repository) MCPConnection(ctx context.Context, token string) (MCPConnection, error) {
	return loadMCPConnection(ctx, r.db, token)
}
func (r *Repository) CreateMCPConnection(ctx context.Context, user string, in MCPConnection) (g MCPConnection, token string, err error) {
	g.Name = strings.TrimSpace(in.Name)
	g.CanCreate = in.CanCreate
	if g.Name == "" || len(g.Name) > 240 || len(in.Vaults) > 512 || len(in.Vaults) == 0 && !g.CanCreate {
		return g, "", fileError(400, "INVALID_ARGUMENTS", "请填写名称并授权至少一个库或建库权限")
	}
	tx, err := r.db.BeginTx(ctx, nil)
	if err != nil {
		return g, "", err
	}
	defer tx.Rollback()
	g.ID, err = newID("connection")
	if err != nil {
		return g, "", err
	}
	token, _, err = sessionSecret()
	if err != nil {
		return g, "", err
	}
	token = "mcp_" + token
	if _, err = tx.ExecContext(ctx, `INSERT INTO mcp_connections(id,user_id,name,token_hash,can_create) VALUES(?,?,?,?,?)`, g.ID, user, g.Name, secretHash(token), g.CanCreate); err != nil {
		return g, "", err
	}
	if err = applyMCPVaultChanges(ctx, tx, user, g.ID, in.Vaults, nil); err != nil {
		return g, "", err
	}
	if g.Vaults, err = grantVaults(ctx, tx, g.ID); err != nil {
		return g, "", err
	}
	return g, token, tx.Commit()
}

type MCPConnectionChanges struct {
	ID           string     `json:"id"`
	Name         *string    `json:"name"`
	CanCreate    *bool      `json:"can_create"`
	Vaults       []MCPVault `json:"vaults"`
	RemoveVaults []string   `json:"remove_vaults"`
}

// Apply only the scopes changed by this settings form. An assistant may have
// created another vault on the same connection since the form was opened.
func applyMCPVaultChanges(ctx context.Context, tx *sql.Tx, user, id string, scopes []MCPVault, removed []string) error {
	seen := make(map[string]bool, len(scopes)+len(removed))
	for _, vault := range removed {
		if seen[vault] || vault == "" {
			return mcpArg("需要有效且唯一的授权库")
		}
		seen[vault] = true
		if _, err := tx.ExecContext(ctx, `DELETE FROM mcp_vaults WHERE connection=? AND vault=?`, id, vault); err != nil {
			return err
		}
	}
	for _, v := range scopes {
		if seen[v.ID] || v.ID == "" {
			return mcpArg("需要有效且唯一的授权库")
		}
		seen[v.ID] = true
		res, err := tx.ExecContext(ctx, `INSERT INTO mcp_vaults(connection,vault,writable)
			SELECT ?,vault_id,? FROM workspace_members WHERE user_id=? AND vault_id=? AND (?=0 OR role IN ('owner','editor'))
			ON CONFLICT(connection,vault) DO UPDATE SET writable=excluded.writable`, id, v.Write, user, v.ID, v.Write)
		if err != nil {
			return err
		}
		n, err := res.RowsAffected()
		if err != nil {
			return err
		}
		if n != 1 {
			return mcpDenied()
		}
	}
	return nil
}

func (r *Repository) UpdateMCPConnection(ctx context.Context, user string, in MCPConnectionChanges) (g MCPConnection, err error) {
	if in.ID == "" || len(in.Vaults)+len(in.RemoveVaults) > 1024 {
		return g, mcpArg("需要有效的连接 ID 和库权限")
	}
	if in.Name != nil {
		name := strings.TrimSpace(*in.Name)
		if name == "" || len(name) > 240 {
			return g, mcpArg("请填写有效的连接名称")
		}
		in.Name = &name
	}
	tx, err := r.db.BeginTx(ctx, nil)
	if err != nil {
		return g, err
	}
	defer tx.Rollback()
	err = tx.QueryRowContext(ctx, `UPDATE mcp_connections SET name=coalesce(?,name),can_create=coalesce(?,can_create)
		WHERE id=? AND user_id=? RETURNING id,name,can_create`, in.Name, in.CanCreate, in.ID, user).Scan(&g.ID, &g.Name, &g.CanCreate)
	if errors.Is(err, sql.ErrNoRows) {
		return g, ErrNotFound
	}
	if err != nil {
		return g, err
	}
	if err = applyMCPVaultChanges(ctx, tx, user, g.ID, in.Vaults, in.RemoveVaults); err != nil {
		return g, err
	}
	if g.Vaults, err = grantVaults(ctx, tx, g.ID); err != nil {
		return g, err
	}
	if len(g.Vaults) == 0 && !g.CanCreate {
		return g, mcpArg("请授权至少一个库或建库权限")
	}
	return g, tx.Commit()
}

func (r *Repository) MCPConnections(ctx context.Context, user string) ([]MCPConnection, error) {
	tx, err := r.db.BeginTx(ctx, nil)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()
	rows, err := tx.QueryContext(ctx, `SELECT id,name,can_create FROM mcp_connections WHERE user_id=? ORDER BY rowid`, user)
	if err != nil {
		return nil, err
	}
	list := []MCPConnection{}
	for rows.Next() {
		var g MCPConnection
		if err = rows.Scan(&g.ID, &g.Name, &g.CanCreate); err != nil {
			rows.Close()
			return nil, err
		}
		list = append(list, g)
	}
	err = rows.Err()
	rows.Close()
	if err != nil {
		return nil, err
	}
	for i := range list {
		if list[i].Vaults, err = grantVaults(ctx, tx, list[i].ID); err != nil {
			return nil, err
		}
	}
	return list, nil
}
func (r *Repository) RevokeMCPConnection(ctx context.Context, user, id string) error {
	_, err := r.db.ExecContext(ctx, `DELETE FROM mcp_connections WHERE id=? AND user_id=?`, id, user)
	return err
}

func (r *Repository) MCPAvailableVaults(ctx context.Context, user string) ([]MCPVault, error) {
	rows, err := r.db.QueryContext(ctx, `SELECT v.id,v.name,m.role IN ('owner','editor') FROM vaults v JOIN workspace_members m ON m.vault_id=v.id WHERE m.user_id=? ORDER BY v.created_at,v.id`, user)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []MCPVault{}
	for rows.Next() {
		v := MCPVault{Read: true}
		if err = rows.Scan(&v.ID, &v.Name, &v.Write); err != nil {
			return nil, err
		}
		v.Trash = v.Write
		out = append(out, v)
	}
	return out, rows.Err()
}
