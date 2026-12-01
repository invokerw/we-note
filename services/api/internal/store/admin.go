package store

import (
	"context"
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"crypto/sha256"
	"database/sql"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"strings"
	"time"

	"github.com/weifei/we-note/services/api/internal/model"
)

type AdminOverview struct {
	Users          int64 `json:"users"`
	ActiveUsers    int64 `json:"active_users"`
	PendingInvites int64 `json:"pending_invites"`
	Vaults         int64 `json:"vaults"`
	Files          int64 `json:"files"`
	Assets         int64 `json:"assets"`
	StorageBytes   int64 `json:"storage_bytes"`
}

type AdminUser struct {
	TrashBytes   int64  `json:"trash_bytes"`
	PendingBytes int64  `json:"pending_bytes"`
	CleanupError string `json:"cleanup_error,omitempty"`
	model.User
	LastLoginAt    string `json:"last_login_at,omitempty"`
	DisabledAt     string `json:"disabled_at,omitempty"`
	DisabledReason string `json:"disabled_reason,omitempty"`
	DeletedAt      string `json:"deleted_at,omitempty"`
	Vaults         int64  `json:"vaults"`
	Files          int64  `json:"files"`
	Assets         int64  `json:"assets"`
	StorageBytes   int64  `json:"storage_bytes"`
}

type Invitation struct {
	ID        string     `json:"id"`
	Email     string     `json:"email"`
	Token     string     `json:"-"`
	ExpiresAt time.Time  `json:"expires_at"`
	UsedAt    *time.Time `json:"used_at,omitempty"`
	RevokedAt *time.Time `json:"revoked_at,omitempty"`
	CreatedAt time.Time  `json:"created_at"`
}

type SMTPConfig struct {
	Host     string `json:"host"`
	Port     int    `json:"port"`
	Security string `json:"security"`
	Username string `json:"username"`
	Password string `json:"-"`
	FromName string `json:"from_name"`
	From     string `json:"from"`
	ReplyTo  string `json:"reply_to"`
}

type storedSMTPConfig struct {
	Host               string `json:"host"`
	Port               int    `json:"port"`
	Security           string `json:"security"`
	Username           string `json:"username"`
	PasswordCiphertext string `json:"password_ciphertext,omitempty"`
	FromName           string `json:"from_name"`
	From               string `json:"from"`
	ReplyTo            string `json:"reply_to"`
}

type PublicSMTPConfig struct {
	Host        string `json:"host"`
	Port        int    `json:"port"`
	Security    string `json:"security"`
	Username    string `json:"username"`
	FromName    string `json:"from_name"`
	From        string `json:"from"`
	ReplyTo     string `json:"reply_to"`
	HasPassword bool   `json:"has_password"`
}

type AdminSettings struct {
	PublicURL                string           `json:"public_url"`
	DefaultPublicURL         string           `json:"default_public_url"`
	BackupEncrypted          bool             `json:"backup_encrypted"`
	TrashDays                int              `json:"trash_retention_days"`
	RegistrationMode         string           `json:"registration_mode"`
	RequireEmailVerification bool             `json:"require_email_verification"`
	BackupSchedule           string           `json:"backup_schedule"`
	BackupRoot               string           `json:"backup_root"`
	SMTP                     PublicSMTPConfig `json:"smtp"`
}

type BackupJob struct {
	Destination string     `json:"destination,omitempty"`
	Purpose     string     `json:"purpose,omitempty"`
	ID          string     `json:"id"`
	Status      string     `json:"status"`
	Path        string     `json:"path,omitempty"`
	Size        int64      `json:"size"`
	Checksum    string     `json:"checksum,omitempty"`
	Error       string     `json:"error,omitempty"`
	CreatedAt   time.Time  `json:"created_at"`
	CompletedAt *time.Time `json:"completed_at,omitempty"`
}

type AdminAuditEvent struct {
	ID        int64     `json:"id"`
	Actor     string    `json:"actor_user_id"`
	Action    string    `json:"action"`
	Object    string    `json:"object_id"`
	Type      string    `json:"object_type"`
	Detail    string    `json:"detail,omitempty"`
	CreatedAt time.Time `json:"created_at"`
}

func (r *Repository) HasAdmin(ctx context.Context) (bool, error) {
	var exists bool
	err := r.db.QueryRowContext(ctx, `SELECT EXISTS(SELECT 1 FROM users WHERE role='system_admin')`).Scan(&exists)
	return exists, err
}

func (r *Repository) BootstrapAdmin(ctx context.Context, email, passwordHash string) (model.User, error) {
	tx, err := r.db.BeginTx(ctx, nil)
	if err != nil {
		return model.User{}, err
	}
	defer tx.Rollback()
	var exists bool
	if err := tx.QueryRowContext(ctx, `SELECT EXISTS(SELECT 1 FROM users WHERE role='system_admin')`).Scan(&exists); err != nil {
		return model.User{}, err
	}
	if exists {
		return model.User{}, ErrConflict
	}
	normalized := strings.ToLower(strings.TrimSpace(email))
	if normalized == "" || passwordHash == "" {
		return model.User{}, errors.New("email and password are required")
	}
	var id, created string
	rowErr := tx.QueryRowContext(ctx, `SELECT id,created_at FROM users WHERE email=?`, normalized).Scan(&id, &created)
	now := time.Now().UTC()
	if errors.Is(rowErr, sql.ErrNoRows) {
		created = formatTime(now)
		id, err = insertWithShortID(ctx, tx, `INSERT INTO users(id,email,password_hash,created_at,role,status,email_verified_at,password_changed_at) VALUES(?,?,?,?,'system_admin','active',?,?)`, normalized, passwordHash, created, formatTime(now), formatTime(now))
	} else if rowErr == nil {
		return model.User{}, fileError(409, "EMAIL_IN_USE", "请选择独立的管理员邮箱")
	} else {
		return model.User{}, rowErr
	}
	if err != nil {
		return model.User{}, err
	}
	if err := tx.Commit(); err != nil {
		return model.User{}, err
	}
	createdAt, err := parseTime(created)
	if err != nil {
		return model.User{}, err
	}
	return model.User{ID: id, Email: normalized, Role: "system_admin", Status: "active", EmailVerifiedAt: &now, CreatedAt: createdAt}, nil
}

func (r *Repository) Setting(ctx context.Context, key string) (string, error) {
	var value string
	err := r.db.QueryRowContext(ctx, `SELECT value FROM system_settings WHERE key=?`, key).Scan(&value)
	if errors.Is(err, sql.ErrNoRows) {
		return "", ErrNotFound
	}
	return value, err
}

func (r *Repository) SetSetting(ctx context.Context, actor, key, value string) error {
	_, err := r.db.ExecContext(ctx, `INSERT INTO system_settings(key,value,updated_by,updated_at) VALUES(?,?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_by=excluded.updated_by,updated_at=excluded.updated_at`, key, value, actor, formatTime(time.Now().UTC()))
	return err
}

type RegistrationPolicy struct {
	RegistrationMode         string `json:"registration_mode"`
	RequireEmailVerification bool   `json:"require_email_verification"`
}

func (r *Repository) RegistrationPolicy(ctx context.Context) (RegistrationPolicy, error) {
	var p RegistrationPolicy
	err := r.db.QueryRowContext(ctx, `SELECT (SELECT value FROM system_settings WHERE key='registration_mode'),(SELECT value='true' FROM system_settings WHERE key='require_email_verification')`).Scan(&p.RegistrationMode, &p.RequireEmailVerification)
	return p, err
}

func (r *Repository) AdminSettings(ctx context.Context) (AdminSettings, error) {
	policy, err := r.RegistrationPolicy(ctx)
	if err != nil {
		return AdminSettings{}, err
	}
	backupRoot, err := r.Setting(ctx, "backup_root")
	if errors.Is(err, ErrNotFound) {
		backupRoot = "./data/backups"
	} else if err != nil {
		return AdminSettings{}, err
	}
	schedule, err := r.Setting(ctx, "backup_schedule")
	if err != nil {
		return AdminSettings{}, err
	}
	smtp, err := r.SMTPConfig(ctx)
	if err != nil {
		return AdminSettings{}, err
	}
	var days int
	if err = r.db.QueryRowContext(ctx, `SELECT `+retentionDays).Scan(&days); err != nil {
		return AdminSettings{}, err
	}
	cipher, err := r.Setting(ctx, recoveryPassphrase)
	if err != nil && !errors.Is(err, ErrNotFound) {
		return AdminSettings{}, err
	}
	origins := r.origins.Load()
	return AdminSettings{PublicURL: origins.override, DefaultPublicURL: origins.deployment,
		BackupEncrypted: cipher != "", TrashDays: days,
		RegistrationMode:         policy.RegistrationMode,
		RequireEmailVerification: policy.RequireEmailVerification,
		BackupRoot:               backupRoot, BackupSchedule: schedule,
		SMTP: PublicSMTPConfig{Host: smtp.Host, Port: smtp.Port, Security: smtp.Security, Username: smtp.Username, FromName: smtp.FromName, From: smtp.From, ReplyTo: smtp.ReplyTo, HasPassword: smtp.Password != ""},
	}, nil
}

func (r *Repository) SMTPConfig(ctx context.Context) (SMTPConfig, error) {
	raw, err := r.Setting(ctx, "smtp")
	if errors.Is(err, ErrNotFound) {
		return SMTPConfig{}, nil
	}
	if err != nil {
		return SMTPConfig{}, err
	}
	var stored storedSMTPConfig
	if err := json.Unmarshal([]byte(raw), &stored); err != nil {
		return SMTPConfig{}, err
	}
	out := SMTPConfig{Host: stored.Host, Port: stored.Port, Security: stored.Security, Username: stored.Username, FromName: stored.FromName, From: stored.From, ReplyTo: stored.ReplyTo}
	if stored.PasswordCiphertext != "" {
		password, err := r.decryptSetting(stored.PasswordCiphertext)
		if err != nil {
			return SMTPConfig{}, err
		}
		out.Password = password
	}
	return out, nil
}

func (r *Repository) SaveAdminSettings(ctx context.Context, actor string, values map[string]string, config SMTPConfig) error {
	password, err := r.encryptSetting(config.Password)
	if err != nil {
		return err
	}
	data, err := json.Marshal(storedSMTPConfig{Host: config.Host, Port: config.Port, Security: config.Security, Username: config.Username, PasswordCiphertext: password, FromName: config.FromName, From: config.From, ReplyTo: config.ReplyTo})
	if err != nil {
		return err
	}
	values["smtp"] = string(data)
	var nextOrigins *publicOrigins
	if value, ok := values["public_url"]; ok {
		// Keep commit and publication ordered across concurrent settings saves.
		r.publicURLMu.Lock()
		defer r.publicURLMu.Unlock()
		previous := r.PublicBase()
		nextOrigins = r.origins.Load().withOverride(value)
		values["public_origin:"+previous] = previous
		if value != "" {
			values["public_origin:"+value] = value
		}
	}
	tx, err := r.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if err = r.legacyBackupDirectory(ctx, tx, values); err != nil {
		return err
	}
	now := formatTime(time.Now().UTC())
	for key, value := range values {
		if _, err = tx.ExecContext(ctx, `INSERT INTO system_settings(key,value,updated_by,updated_at) VALUES(?,?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_by=excluded.updated_by,updated_at=excluded.updated_at`, key, value, actor, now); err != nil {
			return err
		}
	}
	if _, err = tx.ExecContext(ctx, `INSERT INTO admin_audit_events(actor_user_id,action,object_type,object_id,created_at) VALUES(?,'settings.update','system','settings',?)`, actor, now); err != nil {
		return err
	}
	if err := tx.Commit(); err != nil {
		return err
	}
	if nextOrigins != nil {
		r.origins.Store(nextOrigins)
	}
	return nil
}

func (r *Repository) encryptSetting(value string) (string, error) {
	if value == "" {
		return "", nil
	}
	block, err := aes.NewCipher(r.settingsKey)
	if err != nil {
		return "", err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return "", err
	}
	nonce := make([]byte, gcm.NonceSize())
	if _, err := rand.Read(nonce); err != nil {
		return "", err
	}
	ciphertext := gcm.Seal(nil, nonce, []byte(value), nil)
	return base64.RawStdEncoding.EncodeToString(append(nonce, ciphertext...)), nil
}

func (r *Repository) decryptSetting(value string) (string, error) {
	data, err := base64.RawStdEncoding.DecodeString(value)
	if err != nil {
		return "", err
	}
	block, err := aes.NewCipher(r.settingsKey)
	if err != nil {
		return "", err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return "", err
	}
	if len(data) < gcm.NonceSize() {
		return "", errors.New("encrypted setting is truncated")
	}
	plaintext, err := gcm.Open(nil, data[:gcm.NonceSize()], data[gcm.NonceSize():], nil)
	if err != nil {
		return "", err
	}
	return string(plaintext), nil
}

func (r *Repository) AdminOverview(ctx context.Context) (AdminOverview, error) {
	var out AdminOverview
	queries := []struct {
		dest  *int64
		query string
	}{
		{&out.Users, `SELECT count(*) FROM users WHERE status!='deleted'`},
		{&out.ActiveUsers, `SELECT count(*) FROM users WHERE status='active'`},
		{&out.PendingInvites, `SELECT count(*) FROM invitations WHERE used_at IS NULL AND revoked_at IS NULL AND expires_at>?`},
		{&out.Vaults, `SELECT count(*) FROM vaults`},
		{&out.Files, `SELECT count(*) FROM files WHERE is_deleted=0`},
		{&out.Assets, `SELECT count(*) FROM assets WHERE is_deleted=0`},
		{&out.StorageBytes, `SELECT coalesce(sum(` + accountTotal + `),0) FROM users u`},
	}
	for i, item := range queries {
		if i == 2 {
			if err := r.db.QueryRowContext(ctx, item.query, formatTime(time.Now().UTC())).Scan(item.dest); err != nil {
				return out, err
			}
			continue
		}
		if err := r.db.QueryRowContext(ctx, item.query).Scan(item.dest); err != nil {
			return out, err
		}
	}
	return out, nil
}

func (r *Repository) ListAdminUsers(ctx context.Context) ([]AdminUser, error) {
	rows, err := r.db.QueryContext(ctx, `
SELECT u.id,u.email,u.created_at,u.role,u.status,u.email_verified_at,COALESCE(u.last_login_at,''),COALESCE(u.disabled_at,''),COALESCE(u.disabled_reason,''),COALESCE(u.deleted_at,''),
       (SELECT count(*) FROM (`+vaultOwners+`) WHERE owner=u.id),
 (SELECT count(*) FROM files f JOIN vaults v ON v.id=f.vault_id WHERE v.owner_user_id=u.id AND f.is_deleted=0),
 (SELECT count(*) FROM assets a JOIN vaults v ON v.id=a.vault_id WHERE v.owner_user_id=u.id AND a.is_deleted=0),
 `+accountTotal+`,
 (SELECT coalesce(sum(size),0) FROM (SELECT f.current_content_size AS size, f.vault_id FROM files f WHERE f.is_deleted=1 UNION ALL SELECT us.content_size,a.vault_id FROM assets a JOIN upload_sessions us ON us.id=a.upload_id WHERE a.is_deleted=1 AND us.status='completed') t JOIN vaults v ON v.id=t.vault_id WHERE v.owner_user_id=u.id),
 coalesce(j.bytes,`+accountGarbage+`),coalesce(j.error,'')
 FROM users u LEFT JOIN account_cleanup j ON j.user_id=u.id ORDER BY u.created_at DESC,u.id DESC`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []AdminUser{}
	for rows.Next() {
		var item AdminUser
		var created string
		var verified sql.NullString
		if err := rows.Scan(&item.ID, &item.Email, &created, &item.Role, &item.Status, &verified, &item.LastLoginAt, &item.DisabledAt, &item.DisabledReason, &item.DeletedAt, &item.Vaults, &item.Files, &item.Assets, &item.StorageBytes, &item.TrashBytes, &item.PendingBytes, &item.CleanupError); err != nil {
			return nil, err
		}
		item.CreatedAt, err = parseTime(created)
		if err != nil {
			return nil, err
		}
		if verified.Valid {
			parsed, parseErr := parseTime(verified.String)
			if parseErr != nil {
				return nil, parseErr
			}
			item.EmailVerifiedAt = &parsed
		}
		out = append(out, item)
	}
	return out, rows.Err()
}

// ChangeUserStatus commits the state change, credential revocation and audit together.
func (r *Repository) ChangeUserStatus(ctx context.Context, actor, id, action, reason, confirmEmail string) error {
	tx, err := r.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	var role, status, email string
	if err = tx.QueryRowContext(ctx, `SELECT role,status,email FROM users WHERE id=?`, id).Scan(&role, &status, &email); errors.Is(err, sql.ErrNoRows) {
		return ErrNotFound
	} else if err != nil {
		return err
	}
	if role == "system_admin" || actor == id {
		return fileError(403, "PROTECTED_ACCOUNT", "管理员账户受保护")
	}
	now := formatTime(time.Now().UTC())
	invalidState := fileError(409, "ACCOUNT_STATE_CONFLICT", "账户状态已变化，请刷新用户列表")
	switch action {
	case "purge":
		if !strings.EqualFold(strings.TrimSpace(confirmEmail), email) {
			return fileError(400, "EMAIL_MISMATCH", "请填写该账户的完整邮箱")
		}
		_, err = tx.ExecContext(ctx, `INSERT INTO account_cleanup(user_id,bytes) SELECT id,`+accountTotal+` FROM users u WHERE u.id=? ON CONFLICT(user_id) DO UPDATE SET error=''`, id)
		if err != nil {
			return err
		}
		_, err = tx.ExecContext(ctx, `UPDATE users SET status='purging' WHERE id=?`, id)
	case "disable":
		if status != "active" {
			return invalidState
		}
		_, err = tx.ExecContext(ctx, `UPDATE users SET status='disabled',disabled_at=?,disabled_reason=? WHERE id=?`, now, reason, id)
	case "enable":
		if status != "disabled" {
			return invalidState
		}
		_, err = tx.ExecContext(ctx, `UPDATE users SET status='active',disabled_at=NULL,disabled_reason=NULL WHERE id=?`, id)
	case "delete":
		if !strings.EqualFold(strings.TrimSpace(confirmEmail), email) {
			return fileError(400, "EMAIL_MISMATCH", "请填写该账户的完整邮箱")
		}
		if status == "deleted" || status == "purging" {
			return invalidState
		}
		_, err = tx.ExecContext(ctx, `UPDATE users SET status='deleted',deleted_at=? WHERE id=?`, now, id)
	case "restore":
		if status != "deleted" {
			return invalidState
		}
		_, err = tx.ExecContext(ctx, `UPDATE users SET status=CASE WHEN disabled_at IS NULL THEN 'active' ELSE 'disabled' END,deleted_at=NULL WHERE id=?`, id)
	default:
		return fileError(400, "INVALID_REQUEST", "未知账户操作")
	}
	if err != nil {
		return err
	}
	if action == "disable" || action == "delete" || action == "purge" {
		if _, err = tx.ExecContext(ctx, `UPDATE sessions SET revoked_at=? WHERE user_id=? AND revoked_at IS NULL`, now, id); err != nil {
			return err
		}
		if _, err = tx.ExecContext(ctx, `UPDATE password_reset_tokens SET used_at=? WHERE user_id=? AND used_at IS NULL`, now, id); err != nil {
			return err
		}
	}
	if _, err = tx.ExecContext(ctx, `INSERT INTO admin_audit_events(actor_user_id,action,object_type,object_id,detail,created_at) VALUES(?,?,'user',?,?,?)`, actor, "user."+action, id, reason, now); err != nil {
		return err
	}
	return tx.Commit()
}

func (r *Repository) RevokeUserSessions(ctx context.Context, userID string) error {
	_, err := r.db.ExecContext(ctx, `UPDATE sessions SET revoked_at=? WHERE user_id=? AND revoked_at IS NULL`, formatTime(time.Now().UTC()), userID)
	return err
}

func (r *Repository) PasswordHashByID(ctx context.Context, userID string) (string, error) {
	var hash string
	err := r.db.QueryRowContext(ctx, `SELECT password_hash FROM users WHERE id=?`, userID).Scan(&hash)
	if errors.Is(err, sql.ErrNoRows) {
		return "", ErrNotFound
	}
	return hash, err
}

func (r *Repository) SetPassword(ctx context.Context, userID, oldHash, newHash string) error {
	tx, err := r.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	now := formatTime(time.Now().UTC())
	res, err := tx.ExecContext(ctx, `UPDATE users SET password_hash=?,password_changed_at=? WHERE id=? AND status='active' AND password_hash=?`, newHash, now, userID, oldHash)
	if err != nil {
		return err
	}
	n, err := res.RowsAffected()
	if err != nil {
		return err
	}
	if n == 0 {
		return ErrUnauthorized
	}
	if _, err = tx.ExecContext(ctx, `UPDATE sessions SET revoked_at=? WHERE user_id=? AND revoked_at IS NULL`, now, userID); err != nil {
		return err
	}
	if _, err = tx.ExecContext(ctx, `UPDATE password_reset_tokens SET used_at=? WHERE user_id=? AND used_at IS NULL`, now, userID); err != nil {
		return err
	}
	return tx.Commit()
}

// Legacy invitation secrets were also returned by the admin API. Only the new
// mail-only format proves access to the invited mailbox. The hash covers the prefix.
const emailInvitationPrefix = "invite_"

func randomToken(prefix string) (string, string, error) {
	raw := make([]byte, 32)
	if _, err := rand.Read(raw); err != nil {
		return "", "", err
	}
	token := prefix + hex.EncodeToString(raw)
	hash := sha256.Sum256([]byte(token))
	return token, hex.EncodeToString(hash[:]), nil
}

func (r *Repository) CreateInvitation(ctx context.Context, email, actor string, lifetime time.Duration) (Invitation, error) {
	email = strings.ToLower(strings.TrimSpace(email))
	if email == "" || !strings.Contains(email, "@") {
		return Invitation{}, errors.New("valid email is required")
	}
	if lifetime <= 0 {
		lifetime = 72 * time.Hour
	}
	token, tokenHash, err := randomToken(emailInvitationPrefix)
	if err != nil {
		return Invitation{}, err
	}
	id, err := newID("invite")
	if err != nil {
		return Invitation{}, err
	}
	now := time.Now().UTC()
	item := Invitation{ID: id, Email: email, Token: token, ExpiresAt: now.Add(lifetime), CreatedAt: now}
	_, err = r.db.ExecContext(ctx, `INSERT INTO invitations(id,email,token_hash,invited_by,expires_at,created_at) VALUES(?,?,?,?,?,?)`, id, email, tokenHash, actor, formatTime(item.ExpiresAt), formatTime(now))
	return item, err
}

func (r *Repository) ListInvitations(ctx context.Context) ([]Invitation, error) {
	rows, err := r.db.QueryContext(ctx, `SELECT id,email,expires_at,COALESCE(used_at,''),COALESCE(revoked_at,''),created_at FROM invitations ORDER BY created_at DESC`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []Invitation{}
	for rows.Next() {
		var item Invitation
		var expires, used, revoked, created string
		if err := rows.Scan(&item.ID, &item.Email, &expires, &used, &revoked, &created); err != nil {
			return nil, err
		}
		if item.ExpiresAt, err = parseTime(expires); err != nil {
			return nil, err
		}
		if item.CreatedAt, err = parseTime(created); err != nil {
			return nil, err
		}
		if used != "" {
			parsed, parseErr := parseTime(used)
			if parseErr != nil {
				return nil, parseErr
			}
			item.UsedAt = &parsed
		}
		if revoked != "" {
			parsed, parseErr := parseTime(revoked)
			if parseErr != nil {
				return nil, parseErr
			}
			item.RevokedAt = &parsed
		}
		out = append(out, item)
	}
	return out, rows.Err()
}

func (r *Repository) RenewInvitation(ctx context.Context, id string) (Invitation, error) {
	token, hash, err := randomToken(emailInvitationPrefix)
	if err != nil {
		return Invitation{}, err
	}
	expires := time.Now().UTC().Add(72 * time.Hour)
	item := Invitation{ID: id, Token: token, ExpiresAt: expires}
	var created string
	err = r.db.QueryRowContext(ctx, `UPDATE invitations SET token_hash=?,expires_at=? WHERE id=? AND used_at IS NULL AND revoked_at IS NULL RETURNING email,created_at`, hash, formatTime(expires), id).Scan(&item.Email, &created)
	if errors.Is(err, sql.ErrNoRows) {
		return Invitation{}, ErrNotFound
	}
	if err != nil {
		return Invitation{}, err
	}
	item.CreatedAt, err = parseTime(created)
	return item, err
}

func (r *Repository) RevokeInvitation(ctx context.Context, id string) error {
	res, err := r.db.ExecContext(ctx, `UPDATE invitations SET revoked_at=? WHERE id=? AND used_at IS NULL AND revoked_at IS NULL`, formatTime(time.Now().UTC()), id)
	if err != nil {
		return err
	}
	n, err := res.RowsAffected()
	if err == nil && n == 0 {
		return ErrNotFound
	}
	return err
}

func (r *Repository) RegisterInvitation(ctx context.Context, token, passwordHash string) (model.User, error) {
	_, tokenHash, err := hashToken(token)
	if err != nil {
		return model.User{}, err
	}
	tx, err := r.db.BeginTx(ctx, nil)
	if err != nil {
		return model.User{}, err
	}
	defer tx.Rollback()
	var invitationID, email, expires string
	if err := tx.QueryRowContext(ctx, `SELECT id,email,expires_at FROM invitations WHERE token_hash=? AND used_at IS NULL AND revoked_at IS NULL`, tokenHash).Scan(&invitationID, &email, &expires); err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return model.User{}, ErrNotFound
		}
		return model.User{}, err
	}
	expiresAt, err := parseTime(expires)
	if err != nil || time.Now().UTC().After(expiresAt) {
		return model.User{}, ErrConflict
	}
	var existing string
	if err := tx.QueryRowContext(ctx, `SELECT id FROM users WHERE email=?`, email).Scan(&existing); err == nil {
		return model.User{}, ErrConflict
	} else if !errors.Is(err, sql.ErrNoRows) {
		return model.User{}, err
	}
	now := time.Now().UTC()
	var verifiedAt *time.Time
	if strings.HasPrefix(token, emailInvitationPrefix) {
		verifiedAt = &now
	}
	id, err := insertWithShortID(ctx, tx, `INSERT INTO users(id,email,password_hash,created_at,role,status,password_changed_at,email_verified_at) VALUES(?,?,?,?,'user','active',?,?)`, email, passwordHash, formatTime(now), formatTime(now), nullableTime(verifiedAt))
	if err != nil {
		return model.User{}, err
	}
	if _, err := tx.ExecContext(ctx, `UPDATE invitations SET used_at=? WHERE id=?`, formatTime(now), invitationID); err != nil {
		return model.User{}, err
	}
	if err := tx.Commit(); err != nil {
		return model.User{}, err
	}
	return model.User{ID: id, Email: email, Role: "user", Status: "active", CreatedAt: now, EmailVerifiedAt: verifiedAt}, nil
}

func hashToken(token string) (string, string, error) {
	if strings.TrimSpace(token) == "" {
		return "", "", errors.New("token is required")
	}
	digest := sha256.Sum256([]byte(token))
	return token, hex.EncodeToString(digest[:]), nil
}

func (r *Repository) CreateEmailVerificationToken(ctx context.Context, userID string, lifetime time.Duration) (string, error) {
	token, tokenHash, err := randomToken("")
	if err != nil {
		return "", err
	}
	id, err := newID("verify")
	if err != nil {
		return "", err
	}
	now := time.Now().UTC()
	_, err = r.db.ExecContext(ctx, `INSERT INTO email_verification_tokens(id,user_id,token_hash,expires_at,created_at) VALUES(?,?,?,?,?)`, id, userID, tokenHash, formatTime(now.Add(lifetime)), formatTime(now))
	return token, err
}

func (r *Repository) VerifyEmail(ctx context.Context, token string) error {
	_, tokenHash, err := hashToken(token)
	if err != nil {
		return err
	}
	tx, err := r.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	var id, userID, expires string
	if err := tx.QueryRowContext(ctx, `SELECT id,user_id,expires_at FROM email_verification_tokens WHERE token_hash=? AND used_at IS NULL`, tokenHash).Scan(&id, &userID, &expires); err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return ErrNotFound
		}
		return err
	}
	until, err := parseTime(expires)
	if err != nil || time.Now().UTC().After(until) {
		return ErrConflict
	}
	now := time.Now().UTC()
	if _, err := tx.ExecContext(ctx, `UPDATE users SET email_verified_at=? WHERE id=?`, formatTime(now), userID); err != nil {
		return err
	}
	if _, err := tx.ExecContext(ctx, `UPDATE email_verification_tokens SET used_at=? WHERE id=?`, formatTime(now), id); err != nil {
		return err
	}
	return tx.Commit()
}

func (r *Repository) CreatePasswordResetToken(ctx context.Context, userID string, lifetime time.Duration) (string, error) {
	token, tokenHash, err := randomToken("")
	if err != nil {
		return "", err
	}
	id, err := newID("reset")
	if err != nil {
		return "", err
	}
	now := time.Now().UTC()
	res, err := r.db.ExecContext(ctx, `INSERT INTO password_reset_tokens(id,user_id,token_hash,expires_at,created_at) SELECT ?,id,?,?,? FROM users WHERE id=? AND status='active'`, id, tokenHash, formatTime(now.Add(lifetime)), formatTime(now), userID)
	if err != nil {
		return "", err
	}
	n, err := res.RowsAffected()
	if err == nil && n == 0 {
		return "", fileError(409, "ACCOUNT_INACTIVE", "请先恢复并启用该账户")
	}
	return token, err
}

func (r *Repository) ConsumePasswordReset(ctx context.Context, token, passwordHash string) error {
	_, tokenHash, err := hashToken(token)
	if err != nil {
		return err
	}
	tx, err := r.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	var id, userID, expires string
	if err := tx.QueryRowContext(ctx, `SELECT id,user_id,expires_at FROM password_reset_tokens WHERE token_hash=? AND used_at IS NULL`, tokenHash).Scan(&id, &userID, &expires); err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return ErrNotFound
		}
		return err
	}
	until, err := parseTime(expires)
	if err != nil || time.Now().UTC().After(until) {
		return ErrConflict
	}
	now := time.Now().UTC()
	if _, err := tx.ExecContext(ctx, `UPDATE users SET password_hash=?,password_changed_at=? WHERE id=?`, passwordHash, formatTime(now), userID); err != nil {
		return err
	}
	if _, err := tx.ExecContext(ctx, `UPDATE sessions SET revoked_at=? WHERE user_id=? AND revoked_at IS NULL`, formatTime(now), userID); err != nil {
		return err
	}
	if _, err := tx.ExecContext(ctx, `UPDATE password_reset_tokens SET used_at=? WHERE user_id=? AND used_at IS NULL`, formatTime(now), userID); err != nil {
		return err
	}
	return tx.Commit()
}

func (r *Repository) RecordAdminAudit(ctx context.Context, actor, action, objectType, objectID, detail string) error {
	_, err := r.db.ExecContext(ctx, `INSERT INTO admin_audit_events(actor_user_id,action,object_type,object_id,detail,created_at) VALUES(?,?,?,?,?,?)`, actor, action, objectType, objectID, detail, formatTime(time.Now().UTC()))
	return err
}

func (r *Repository) AdminAudit(ctx context.Context) ([]AdminAuditEvent, error) {
	rows, err := r.db.QueryContext(ctx, `SELECT id,actor_user_id,action,object_type,object_id,detail,created_at FROM admin_audit_events ORDER BY id DESC LIMIT 200`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []AdminAuditEvent{}
	for rows.Next() {
		var item AdminAuditEvent
		var created string
		if err := rows.Scan(&item.ID, &item.Actor, &item.Action, &item.Type, &item.Object, &item.Detail, &created); err != nil {
			return nil, err
		}
		item.CreatedAt, err = parseTime(created)
		if err != nil {
			return nil, err
		}
		out = append(out, item)
	}
	return out, rows.Err()
}

func (r *Repository) SaveBackupJob(ctx context.Context, job BackupJob, actor string) error {
	_, err := r.db.ExecContext(ctx, `INSERT INTO backup_jobs(id,created_by,status,path,size,checksum,error,created_at,completed_at) VALUES(?,?,?,?,?,?,?,?,?)`, job.ID, actor, job.Status, job.Path, job.Size, job.Checksum, job.Error, formatTime(job.CreatedAt), nullableTime(job.CompletedAt))
	return err
}

func (r *Repository) ListBackupJobs(ctx context.Context) ([]BackupJob, error) {
	rows, err := r.db.QueryContext(ctx, `SELECT j.id,status,path,size,checksum,error,created_at,COALESCE(completed_at,''),COALESCE(l.kind,'local'),COALESCE(l.purpose,'') FROM backup_jobs j LEFT JOIN backup_locations l ON l.backup_id=j.id ORDER BY created_at DESC`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []BackupJob{}
	for rows.Next() {
		var item BackupJob
		var created, completed string
		if err := rows.Scan(&item.ID, &item.Status, &item.Path, &item.Size, &item.Checksum, &item.Error, &created, &completed, &item.Destination, &item.Purpose); err != nil {
			return nil, err
		}
		if item.CreatedAt, err = parseTime(created); err != nil {
			return nil, err
		}
		if completed != "" {
			parsed, parseErr := parseTime(completed)
			if parseErr != nil {
				return nil, parseErr
			}
			item.CompletedAt = &parsed
		}
		out = append(out, item)
	}
	return out, rows.Err()
}

func nullableTime(value *time.Time) any {
	if value == nil {
		return nil
	}
	return formatTime(*value)
}

func (r *Repository) MarkLogin(ctx context.Context, userID string) error {
	_, err := r.db.ExecContext(ctx, `UPDATE users SET last_login_at=? WHERE id=?`, formatTime(time.Now().UTC()), userID)
	return err
}

func (r *Repository) RecordEmailDelivery(ctx context.Context, kind, recipient, status, detail string) error {
	id, err := newID("mail")
	if err != nil {
		return err
	}
	var sentAt any
	if status == "sent" {
		sentAt = formatTime(time.Now().UTC())
	}
	_, err = r.db.ExecContext(ctx, `INSERT INTO email_deliveries(id,kind,recipient,status,error,created_at,sent_at) VALUES(?,?,?,?,?,?,?)`, id, kind, recipient, status, detail, formatTime(time.Now().UTC()), sentAt)
	return err
}

type AdminAsset struct {
	ID        string    `json:"asset_id"`
	VaultID   string    `json:"vault_id"`
	VaultName string    `json:"vault_name"`
	OwnerID   string    `json:"owner_id"`
	Owner     string    `json:"owner_email"`
	Name      string    `json:"name"`
	Type      string    `json:"media_type"`
	Status    string    `json:"status"`
	Hash      string    `json:"content_hash"`
	Size      int64     `json:"content_size"`
	Deleted   bool      `json:"deleted"`
	CreatedAt time.Time `json:"created_at"`
}

type AdminStorage struct {
	PendingCleanup     int64 `json:"pending_cleanup_bytes"`
	BackupBytes        int64 `json:"backup_bytes"`
	BlobBytes          int64 `json:"blob_bytes"`
	CurrentFileBytes   int64 `json:"current_file_bytes"`
	AssetBytes         int64 `json:"asset_bytes"`
	PendingUploadBytes int64 `json:"pending_upload_bytes"`
	HistoricalBytes    int64 `json:"historical_bytes"`
	ReclaimableBytes   int64 `json:"reclaimable_bytes"`
}

func (r *Repository) AdminStorage(ctx context.Context) (AdminStorage, error) {
	var out AdminStorage
	queries := []struct {
		dest  *int64
		query string
	}{
		{&out.BlobBytes, `SELECT coalesce(sum(content_size),0) FROM (` + backedUpObjects + `)`},
		{&out.PendingCleanup, `SELECT coalesce((SELECT sum(bytes) FROM account_cleanup),0)+coalesce((SELECT sum(g.bytes) FROM garbage_objects g JOIN (` + vaultOwners + `) v ON g.vault_id=v.id WHERE NOT EXISTS(SELECT 1 FROM account_cleanup j WHERE j.user_id=v.owner)),0)`},
		{&out.BackupBytes, `SELECT coalesce(sum(size),0) FROM backup_jobs WHERE status='completed'`},
		{&out.CurrentFileBytes, `SELECT COALESCE(sum(current_content_size),0) FROM files WHERE is_deleted=0`},
		{&out.AssetBytes, `SELECT COALESCE(sum(u.content_size),0) FROM assets a JOIN upload_sessions u ON u.id=a.upload_id WHERE a.is_deleted=0 AND u.status='completed'`},
		{&out.PendingUploadBytes, `SELECT COALESCE(sum(content_size),0) FROM upload_sessions WHERE status='pending'`},
		{&out.HistoricalBytes, `SELECT COALESCE(sum(content_size),0) FROM file_versions v WHERE NOT EXISTS(SELECT 1 FROM files f WHERE f.current_version_id=v.id AND f.is_deleted=0)`},
		{&out.ReclaimableBytes, `SELECT COALESCE(sum(u.content_size),0) FROM assets a JOIN upload_sessions u ON u.id=a.upload_id WHERE a.is_deleted=1 AND u.status='completed'`},
	}
	for _, item := range queries {
		if err := r.db.QueryRowContext(ctx, item.query).Scan(item.dest); err != nil {
			return out, err
		}
	}
	return out, nil
}

func (r *Repository) ListAdminAssets(ctx context.Context) ([]AdminAsset, error) {
	rows, err := r.db.QueryContext(ctx, `
SELECT a.id,a.vault_id,v.name,u2.id,u2.email,a.name,a.media_type,us.status,us.content_hash,us.content_size,a.is_deleted,a.created_at
FROM assets a
JOIN vaults v ON v.id=a.vault_id
JOIN users u2 ON u2.id=v.owner_user_id
JOIN upload_sessions us ON us.id=a.upload_id
WHERE a.is_deleted=0 AND NOT EXISTS(SELECT 1 FROM image_lifetimes WHERE asset_id=a.id)
ORDER BY a.created_at DESC,a.id DESC`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []AdminAsset{}
	for rows.Next() {
		var item AdminAsset
		var deleted int
		var created string
		if err := rows.Scan(&item.ID, &item.VaultID, &item.VaultName, &item.OwnerID, &item.Owner, &item.Name, &item.Type, &item.Status, &item.Hash, &item.Size, &deleted, &created); err != nil {
			return nil, err
		}
		item.Deleted = deleted != 0
		item.CreatedAt, err = parseTime(created)
		if err != nil {
			return nil, err
		}
		out = append(out, item)
	}
	return out, rows.Err()
}

// A batch is one transaction, including the per-attachment audit events.
func (r *Repository) ChangeAdminAssets(ctx context.Context, actor, operation string, ids []string, requireChange bool) error {
	if operation != "delete" && operation != "restore" {
		return fileError(400, "INVALID_OPERATION", "请选择移入回收站或恢复")
	}
	if len(ids) == 0 || len(ids) > 200 {
		return fileError(400, "INVALID_SELECTION", "每次请选择 1 至 200 个附件")
	}
	tx, err := r.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	seen := make(map[string]bool, len(ids))
	now := formatTime(time.Now().UTC())
	deleted := operation == "delete"
	for _, id := range ids {
		if id == "" || seen[id] {
			return fileError(400, "INVALID_SELECTION", "附件标识重复或为空")
		}
		seen[id] = true
		var current bool
		if err = tx.QueryRowContext(ctx, `SELECT is_deleted FROM assets WHERE id=? AND NOT EXISTS(SELECT 1 FROM image_lifetimes WHERE asset_id=assets.id)`, id).Scan(&current); errors.Is(err, sql.ErrNoRows) {
			return ErrNotFound
		} else if err != nil {
			return err
		}
		if current == deleted {
			if requireChange {
				return fileError(409, "ASSET_STATE_CONFLICT", "附件状态已变化，请刷新清单后重试")
			}
			continue
		}
		if _, err = tx.ExecContext(ctx, `UPDATE assets SET is_deleted=? WHERE id=?`, deleted, id); err != nil {
			return err
		}
		if _, err = tx.ExecContext(ctx, `INSERT INTO admin_audit_events(actor_user_id,action,object_type,object_id,created_at) VALUES(?,?,'asset',?,?)`, actor, "asset."+operation, id, now); err != nil {
			return err
		}
	}
	return tx.Commit()
}

type EmailDelivery struct {
	ID        string `json:"id"`
	Kind      string `json:"kind"`
	Recipient string `json:"recipient"`
	Status    string `json:"status"`
	Error     string `json:"error"`
	Created   string `json:"created_at"`
}

func (r *Repository) EmailDeliveries(ctx context.Context) ([]EmailDelivery, error) {
	rows, err := r.db.QueryContext(ctx, `SELECT id,kind,recipient,status,error,created_at FROM email_deliveries ORDER BY created_at DESC LIMIT 200`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []EmailDelivery{}
	for rows.Next() {
		var d EmailDelivery
		if err = rows.Scan(&d.ID, &d.Kind, &d.Recipient, &d.Status, &d.Error, &d.Created); err != nil {
			return nil, err
		}
		out = append(out, d)
	}
	return out, rows.Err()
}
