package store

import (
	"context"
	"database/sql"
	"errors"
	"strings"
)

func (r *Repository) NewReadingReset(ctx context.Context, user string) (string, error) {
	token, hash, err := randomToken("reading_reset_")
	if err != nil {
		return "", err
	}
	result, err := r.db.ExecContext(ctx, `INSERT INTO reading_reset_tokens(user_id,hash,expires) SELECT u.id,?,unixepoch()+3600 FROM users u JOIN reading_passwords p ON p.user_id=u.id WHERE u.id=? AND u.status='active' AND u.email_verified_at IS NOT NULL`, hash, user)
	if err != nil {
		return "", err
	}
	if n, _ := result.RowsAffected(); n != 1 {
		return "", ErrNotFound
	}
	return token, nil
}
func (r *Repository) FinishReadingMail(ctx context.Context, token string, sent bool) error {
	tx, err := r.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	hash := secretHash(token)
	if !sent {
		_, err = tx.ExecContext(ctx, `DELETE FROM reading_reset_tokens WHERE hash=?`, hash)
	} else {
		if _, err = tx.ExecContext(ctx, `DELETE FROM reading_reset_tokens WHERE user_id=(SELECT user_id FROM reading_reset_tokens WHERE hash=?1) AND id<(SELECT id FROM reading_reset_tokens WHERE hash=?1)`, hash); err != nil {
			return err
		}
		_, err = tx.ExecContext(ctx, `UPDATE reading_reset_tokens SET delivered=1 WHERE hash=?`, hash)
	}
	if err != nil {
		return err
	}
	return tx.Commit()
}
func (r *Repository) ResetReading(ctx context.Context, token, plain string) error {
	invalid := fileError(400, "READING_RESET_INVALID", "链接已失效，请返回 WeNote 重新发送")
	if !strings.HasPrefix(token, "reading_reset_") {
		return invalid
	}
	hash := secretHash(token)
	tx, err := r.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	var user string
	err = tx.QueryRowContext(ctx, `SELECT t.user_id FROM reading_reset_tokens t JOIN users u ON u.id=t.user_id WHERE t.hash=? AND t.delivered=1 AND t.expires>unixepoch() AND u.status='active' AND u.email_verified_at IS NOT NULL`, hash).Scan(&user)
	if errors.Is(err, sql.ErrNoRows) {
		return invalid
	}
	if err != nil {
		return err
	}
	encoded, err := newReadingHash(plain)
	if err != nil {
		return err
	}
	if _, err = tx.ExecContext(ctx, `UPDATE reading_passwords SET hash=?,version=version+1,failures=0,retry_after=0 WHERE user_id=?`, encoded, user); err != nil {
		return err
	}
	if _, err = tx.ExecContext(ctx, `DELETE FROM reading_reset_tokens WHERE user_id=?`, user); err != nil {
		return err
	}
	return tx.Commit()
}
