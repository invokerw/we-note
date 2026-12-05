package store

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"golang.org/x/text/unicode/norm"
	"strings"
	"unicode/utf8"

	"github.com/weifei/we-note/services/api/internal/password"
)

type readingKey struct{}
type readingSession struct{ loginHash, grants string }

// Grants are per window. The login token is resolved to its stable session ID on use.
func WithReadingSession(ctx context.Context, bearer, grants string) context.Context {
	hashes := []string{}
	for _, g := range strings.FieldsFunc(grants, func(c rune) bool { return c == ',' }) {
		if len(g) == len("read_")+64 && strings.HasPrefix(g, "read_") {
			hashes = append(hashes, secretHash(g))
		}
	}
	encoded, _ := json.Marshal(hashes)
	return context.WithValue(ctx, readingKey{}, readingSession{secretHash(bearer), string(encoded)})
}
func readingClient(ctx context.Context) readingSession {
	if s, ok := ctx.Value(readingKey{}).(readingSession); ok {
		return s
	}
	return readingSession{grants: "[]"}
}

type readingQuery interface {
	rowQueryer
	QueryContext(context.Context, string, ...any) (*sql.Rows, error)
}
type ReadingRule struct {
	FileID  string `json:"file_id,omitempty"`
	ID      int64  `json:"id"`
	Path    string `json:"path"`
	Open    bool   `json:"open"`
	Deleted bool   `json:"-"`
}
type ReadingRules []ReadingRule

func entryContains(parent, target string) bool {
	return parent == target || strings.HasSuffix(parent, "/") && strings.HasPrefix(target, parent)
}
func (rules ReadingRules) Blocker(path string) *ReadingRule { return rules.FileBlocker(path, "") }
func (rules ReadingRules) FileBlocker(path, id string) *ReadingRule {
	for i := range rules {
		r := &rules[i]
		if r.FileID != "" && ((id != "" && r.FileID != id) || (id == "" && r.Deleted)) {
			continue
		}
		if !r.Open && entryContains(r.Path, path) {
			return r
		}
	}
	return nil
}
func (rules ReadingRules) Visible(path string) bool {
	b := rules.Blocker(path)
	return b == nil || b.Path == path
}
func (rules ReadingRules) Check(path string) error {
	if rules.Blocker(path) != nil {
		return lockedReading()
	}
	return nil
}
func lockedReading() error {
	return fileError(423, "READING_PASSWORD_REQUIRED", "请输入阅读密码解锁")
}
func loadReadingRules(ctx context.Context, q readingQuery, vault string) (ReadingRules, error) {
	s := readingClient(ctx)
	rows, err := q.QueryContext(ctx, `SELECT r.id,coalesce(r.file_id,''),coalesce(f.path,r.folder),
 EXISTS(SELECT 1 FROM reading_grants g JOIN sessions s ON s.id=g.session JOIN reading_passwords p ON p.user_id=s.user_id
 WHERE g.hash IN (SELECT value FROM json_each(?)) AND s.token_hash=? AND g.vault=r.vault AND g.rule=r.id AND g.version=p.version AND g.expires>unixepoch()),
 CASE WHEN r.folder IS NULL THEN f.is_deleted ELSE NOT EXISTS(SELECT 1 FROM files x WHERE x.vault_id=r.vault AND x.is_deleted=0 AND instr(x.path,r.folder)=1) END
 FROM reading_rules r LEFT JOIN files f ON f.id=r.file_id WHERE r.vault=? ORDER BY length(coalesce(f.path,r.folder)),r.id`, s.grants, s.loginHash, vault)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	rules := ReadingRules{}
	for rows.Next() {
		var rule ReadingRule
		if err := rows.Scan(&rule.ID, &rule.FileID, &rule.Path, &rule.Open, &rule.Deleted); err != nil {
			return nil, err
		}
		rules = append(rules, rule)
	}
	return rules, rows.Err()
}
func (r *Repository) ReadingRules(ctx context.Context, vault string) (ReadingRules, error) {
	return loadReadingRules(ctx, r.db, vault)
}
func (r *Repository) CheckReadingFile(ctx context.Context, vault, id string) error {
	return checkReadingTargets(ctx, r.db, vault, id)
}
func checkReadingTargets(ctx context.Context, q readingQuery, vault, id string, paths ...string) error {
	rules, err := loadReadingRules(ctx, q, vault)
	if err != nil || len(rules) == 0 {
		return err
	}
	if id != "" {
		var path string
		err = q.QueryRowContext(ctx, `SELECT path FROM files WHERE vault_id=? AND id=?`, vault, id).Scan(&path)
		if errors.Is(err, sql.ErrNoRows) {
			return ErrNotFound
		}
		if err != nil {
			return err
		}
		if rules.FileBlocker(path, id) != nil {
			return lockedReading()
		}
	}
	for _, p := range paths {
		if err := rules.Check(p); err != nil {
			return err
		}
	}
	return nil
}

type ReadingState struct {
	TrashRules ReadingRules     `json:"trash_rules,omitempty"`
	Account    string           `json:"account,omitempty"`
	Scopes     map[string]int64 `json:"scopes,omitempty"`
	Configured bool             `json:"configured"`
	Verified   bool             `json:"verified"`
	Email      string           `json:"email"`
	Version    int              `json:"version"`
	Rules      ReadingRules     `json:"rules"`
	Owner      bool             `json:"owner"`
}

func (r *Repository) ReadingState(ctx context.Context, user, vault string) (ReadingState, error) {
	return r.readingState(ctx, user, vault, false)
}
func (r *Repository) NativeReadingState(ctx context.Context, user, vault string) (ReadingState, error) {
	return r.readingState(ctx, user, vault, true)
}
func (r *Repository) readingState(ctx context.Context, user, vault string, native bool) (ReadingState, error) {
	var state ReadingState
	v, err := r.VaultForUser(ctx, user, vault)
	if err != nil {
		return state, err
	}
	state.Owner = v.OwnerUserID == user
	var email string
	err = r.db.QueryRowContext(ctx, `SELECT email,email_verified_at IS NOT NULL,coalesce(p.version,0) FROM users u LEFT JOIN reading_passwords p ON u.id=p.user_id WHERE u.id=?`, v.OwnerUserID).Scan(&email, &state.Verified, &state.Version)
	if err != nil {
		return state, err
	}
	state.Configured = state.Version != 0
	if prefix, domain, ok := strings.Cut(email, "@"); ok && prefix != "" && state.Owner {
		first, _ := utf8.DecodeRuneInString(prefix)
		state.Email = string(first) + "•••@" + domain
	}
	rules, err := r.ReadingRules(ctx, vault)
	if err != nil {
		return state, err
	}
	if native {
		state.Account = v.OwnerUserID
		state.Scopes = make(map[string]int64, len(rules))
		for _, rule := range rules {
			state.Scopes[secretHash(strings.ToLower(norm.NFC.String(rule.Path)))] = rule.ID
		}
	}
	state.Rules = ReadingRules{}
	for _, rule := range rules {
		if rule.Deleted && rules.Visible(rule.Path) {
			state.TrashRules = append(state.TrashRules, rule)
		}
		if !rule.Deleted && rules.Visible(rule.Path) {
			state.Rules = append(state.Rules, rule)
		}
	}
	return state, nil
}

type ReadingInput struct {
	RuleID      int64  `json:"rule_id,omitempty"`
	Action      string `json:"action"`
	Path        string `json:"path"`
	Password    string `json:"password"`
	NewPassword string `json:"new_password"`
	Shares      string `json:"shares"`
}
type ReadingResult struct {
	Version int    `json:"version,omitempty"`
	Grant   string `json:"grant,omitempty"`
	Shares  int    `json:"shares"`
}

func newReadingHash(plain string) (string, error) {
	const minimumLength = 3
	if utf8.RuneCountInString(plain) < minimumLength || len(plain) > 1024 {
		return "", fileError(400, "INVALID_READING_PASSWORD", fmt.Sprintf("阅读密码至少需要 %d 个字符，最长 1024 字节", minimumLength))
	}
	return password.Hash(plain)
}
func (r *Repository) verifyReading(ctx context.Context, user, plain string) (int, error) {
	var hash string
	var version int
	var wait int64
	err := r.db.QueryRowContext(ctx, `SELECT hash,version,retry_after-unixepoch() FROM reading_passwords WHERE user_id=?`, user).Scan(&hash, &version, &wait)
	if errors.Is(err, sql.ErrNoRows) {
		return 0, ErrNotFound
	}
	if err != nil {
		return 0, err
	}
	if wait > 0 {
		return 0, fileError(429, "READING_RETRY_LATER", fmt.Sprintf("请在 %d 秒后重试", wait))
	}
	if len(plain) > 1024 || !password.Compare(hash, plain) {
		_, err = r.db.ExecContext(ctx, `UPDATE reading_passwords SET retry_after=CASE WHEN failures>=4 THEN unixepoch()+60 ELSE 0 END,failures=(failures+1)%5 WHERE user_id=? AND version=?`, user, version)
		if err != nil {
			return 0, err
		}
		return 0, fileError(403, "READING_PASSWORD_INCORRECT", "阅读密码不正确，请重试")
	}
	_, err = r.db.ExecContext(ctx, `UPDATE reading_passwords SET failures=0,retry_after=0 WHERE user_id=? AND version=?`, user, version)
	return version, err
}

const readingLinks = `SELECT l.id FROM share_links l WHERE l.vault=?1 AND ` + activeLink + ` AND EXISTS(SELECT 1 FROM json_each(l.snapshot,'$.files') j JOIN file_versions v ON v.id=json_extract(j.value,'$.version_id') JOIN files f ON f.id=v.file_id WHERE f.vault_id=l.vault AND (f.path=?2 OR (substr(?2,-1)='/' AND instr(f.path,?2)=1)))`

func (r *Repository) ChangeReading(ctx context.Context, user, vault string, in ReadingInput) (ReadingResult, error) {
	var out ReadingResult
	v, err := r.VaultForUser(ctx, user, vault)
	if err != nil {
		return out, err
	}
	if v.OwnerUserID != user {
		return out, ErrNotFound
	}
	if in.Action != "export" && !PortablePath(strings.TrimSuffix(in.Path, "/")) {
		return out, fileError(400, "INVALID_PATH", "请选择文件或文件夹")
	}
	version := 0
	if in.Action == "remove" || in.Action == "unlock" || in.Action == "export" {
		version, err = r.verifyReading(ctx, user, in.Password)
		if err != nil {
			return out, err
		}
	}
	var newHash string
	if in.Action == "protect" && in.NewPassword != "" {
		newHash, err = newReadingHash(in.NewPassword)
		if err != nil {
			return out, err
		}
	}
	tx, err := r.db.BeginTx(ctx, nil)
	if err != nil {
		return out, err
	}
	defer tx.Rollback()
	var current int
	var verified bool
	err = tx.QueryRowContext(ctx, `SELECT coalesce(p.version,0),email_verified_at IS NOT NULL FROM users u LEFT JOIN reading_passwords p ON p.user_id=u.id WHERE u.id=?`, user).Scan(&current, &verified)
	if err != nil {
		return out, err
	}
	if version != 0 && version != current {
		return out, lockedReading()
	}
	rules, err := loadReadingRules(ctx, tx, vault)
	if err != nil {
		return out, err
	}
	var id int64
	for _, rule := range rules {
		if rule.Path == in.Path && (in.RuleID != 0 && rule.ID == in.RuleID || in.RuleID == 0 && !rule.Deleted) {
			id = rule.ID
		} else if rule.Path != in.Path && !rule.Open && entryContains(rule.Path, in.Path) {
			return out, lockedReading()
		}
	}
	var fileID, folder any
	if in.Action != "export" && !(id != 0 && (in.Action == "unlock" || in.Action == "remove")) {
		if strings.HasSuffix(in.Path, "/") {
			var exists bool
			err = tx.QueryRowContext(ctx, `SELECT EXISTS(SELECT 1 FROM files WHERE vault_id=? AND is_deleted=0 AND instr(path,?)=1)`, vault, in.Path).Scan(&exists)
			if err == nil && !exists {
				return out, ErrNotFound
			}
			folder = in.Path
		} else {
			var f string
			err = tx.QueryRowContext(ctx, `SELECT id FROM files WHERE vault_id=? AND path=? AND is_deleted=0`, vault, in.Path).Scan(&f)
			fileID = f
		}
		if errors.Is(err, sql.ErrNoRows) {
			return out, ErrNotFound
		}
		if err != nil {
			return out, err
		}
	}
	switch in.Action {
	case "protect", "inspect":
		if err = tx.QueryRowContext(ctx, `SELECT count(*) FROM (`+readingLinks+`)`, vault, in.Path).Scan(&out.Shares); err != nil {
			return out, err
		}
		if in.Action == "inspect" {
			return out, nil
		}
		if current != 0 && newHash != "" {
			return out, fileError(409, "READING_ALREADY_CONFIGURED", "账号已有阅读密码，请重新确认")
		}
		if id != 0 {
			return out, nil
		}
		if out.Shares > 0 && in.Shares != "keep" && in.Shares != "stop" {
			return out, fileError(409, "READING_SHARES", "请选择如何处理已有分享")
		}
		if current == 0 {
			if !verified {
				return out, fileError(403, "EMAIL_VERIFICATION_REQUIRED", "请先验证账号邮箱")
			}
			if newHash == "" {
				return out, fileError(409, "READING_SETUP_REQUIRED", "请先设置账号阅读密码")
			}
			if _, err = tx.ExecContext(ctx, `INSERT INTO reading_passwords(user_id,hash) VALUES(?,?)`, user, newHash); err != nil {
				return out, err
			}
		}
		if in.Shares == "stop" {
			if _, err = tx.ExecContext(ctx, `UPDATE share_links SET revoked=1 WHERE id IN (`+readingLinks+`)`, vault, in.Path); err != nil {
				return out, err
			}
		}
		_, err = tx.ExecContext(ctx, `INSERT INTO reading_rules(vault,file_id,folder) VALUES(?,?,?)`, vault, fileID, folder)
	case "remove":
		if id == 0 {
			return out, ErrNotFound
		}
		_, err = tx.ExecContext(ctx, `DELETE FROM reading_rules WHERE vault=? AND id=?`, vault, id)
	case "unlock", "export":
		if in.Action == "unlock" && id == 0 {
			return out, ErrNotFound
		}
		if in.Action == "export" {
			id = -1
		}
		token, hash, e := randomToken("read_")
		if e != nil {
			return out, e
		}
		out.Grant = token
		out.Version = current
		if _, err = tx.ExecContext(ctx, `DELETE FROM reading_grants WHERE expires<=unixepoch()`); err != nil {
			return out, err
		}
		var session string
		err = tx.QueryRowContext(ctx, `SELECT id FROM sessions WHERE token_hash=? AND user_id=? AND revoked_at IS NULL`, readingClient(ctx).loginHash, user).Scan(&session)
		if err != nil {
			return out, err
		}
		_, err = tx.ExecContext(ctx, `INSERT INTO reading_grants VALUES(?,?,?,?,?,unixepoch()+CASE WHEN ?4=-1 THEN 300 ELSE 86400 END)`, hash, session, vault, id, current)
	default:
		return out, fileError(400, "INVALID_READING_ACTION", "未知的阅读密码操作")
	}
	if err != nil {
		return out, err
	}
	return out, tx.Commit()
}
