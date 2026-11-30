package store

import (
	"bufio"
	"compress/gzip"
	"context"
	"errors"
	"io"
	"os"
	"strings"

	"filippo.io/age"
)

// Each archive keeps its settings-key-wrapped passphrase in the local catalogue,
// so rotation does not break same-host rollback. New hosts supply it out of band.
const recoveryPassphrase = "backup_passphrase"

func (r *Repository) SetRecoveryPassphrase(ctx context.Context, actor, pass string) error {
	if pass != "" && (len(pass) < 12 || len(pass) > 1024) {
		return errors.New("恢复口令长度应为 12 至 1024 字节")
	}
	value, err := r.encryptSetting(pass)
	if err != nil {
		return err
	}
	return r.SetSetting(ctx, actor, recoveryPassphrase, value)
}
func (r *Repository) backupSecret(ctx context.Context, key string) (string, error) {
	value, err := r.Setting(ctx, key)
	if errors.Is(err, ErrNotFound) || err == nil && value == "" {
		return "", nil
	}
	if err != nil {
		return "", err
	}
	return r.decryptSetting(value)
}
func (r *Repository) backupWriter(ctx context.Context, actor, id string, out io.Writer) (io.WriteCloser, error) {
	pass, err := r.backupSecret(ctx, recoveryPassphrase)
	if err != nil || pass == "" {
		return nil, err
	}
	recipient, err := age.NewScryptRecipient(pass)
	if err != nil {
		return nil, err
	}
	secret, err := r.encryptSetting(pass)
	if err != nil {
		return nil, err
	}
	if err = r.SetSetting(ctx, actor, "backup_unlock_"+id, secret); err != nil {
		return nil, err
	}
	return age.Encrypt(out, recipient)
}
func archiveReader(src io.Reader, pass string) (*gzip.Reader, error) {
	in := bufio.NewReader(src)
	magic, _ := in.Peek(21)
	var payload io.Reader = in
	if strings.HasPrefix(string(magic), "age-encryption.org/") {
		if pass == "" {
			return nil, errors.New("此备份已加密，请输入恢复口令")
		}
		identity, err := age.NewScryptIdentity(pass)
		if err != nil {
			return nil, err
		}
		identity.SetMaxWorkFactor(18)
		payload, err = age.Decrypt(in, identity)
		if err != nil {
			return nil, errors.New("恢复口令不匹配或备份已损坏")
		}
	}
	return gzip.NewReader(payload)
}
func (r *Repository) localArchiveReader(ctx context.Context, id string, file *os.File) (*gzip.Reader, error) {
	pass, err := r.backupSecret(ctx, "backup_unlock_"+id)
	if err != nil {
		return nil, err
	}
	return archiveReader(file, pass)
}
func (r *Repository) DownloadBackup(ctx context.Context, id string) (*os.File, error) {
	path, err := r.archivePath(ctx, id)
	if err != nil {
		return nil, err
	}
	return os.Open(path)
}
