package httpapi

import (
	"crypto/subtle"
	"encoding/base64"
	"errors"
	"net/http"
	"os"
	"path/filepath"

	"github.com/weifei/we-note/services/api/internal/store"
)

const recoveryPrefix = "/api/v1/admin/bootstrap/recovery/"

func validSetupToken(token string) bool {
	secret := os.Getenv("WENOTE_SETUP_TOKEN")
	return secret != "" && subtle.ConstantTimeCompare([]byte(secret), []byte(token)) == 1
}
func (a *API) hostRecovery(w http.ResponseWriter, r *http.Request) {
	if !validSetupToken(r.Header.Get("X-Setup-Token")) {
		writeError(w, 403, "SETUP_TOKEN_REQUIRED", "请输入新服务器的初始化令牌")
		return
	}
	var err error
	ctx := r.Context()
	if r.URL.Path == recoveryPrefix+"preview" {
		var pass []byte
		pass, err = base64.StdEncoding.DecodeString(r.Header.Get("X-Recovery-Passphrase"))
		if err == nil {
			var result *store.HostRecoveryPreview
			result, err = a.repository.PreviewHostRecovery(ctx, http.MaxBytesReader(w, r.Body, 1<<40), string(pass))
			if err == nil {
				writeJSON(w, 200, result)
				return
			}
		}
	} else {
		err = a.repository.ApplyHostRecovery(ctx, r.Header.Get("X-Recovery-ID"))
		if err == nil {
			a.repository.RunExports()
			writeJSON(w, 200, map[string]bool{"restored": true})
			return
		}
	}
	if errors.Is(err, store.ErrConflict) {
		writeError(w, 409, "SITE_NOT_EMPTY", "只能在空站点恢复备份")
		return
	}
	writeError(w, 400, "RECOVERY_FAILED", err.Error())
}
func (a *API) downloadBackup(w http.ResponseWriter, r *http.Request) {
	if r.Method == http.MethodPost {
		r.Body = http.MaxBytesReader(w, r.Body, 4096)
		if err := r.ParseForm(); err != nil {
			writeError(w, 400, "INVALID_REQUEST", "下载请求无效")
			return
		}
		r.Header.Set("Authorization", "Bearer "+r.PostForm.Get("access_token"))
	}
	if _, ok := a.adminUser(w, r); !ok {
		return
	}
	f, err := a.repository.DownloadBackup(r.Context(), r.PathValue("backup_id"))
	if err != nil {
		resourceError(w, err)
		return
	}
	defer f.Close()
	info, err := f.Stat()
	if err != nil {
		resourceError(w, err)
		return
	}
	name := filepath.Base(f.Name())
	w.Header().Set("Content-Disposition", `attachment; filename="`+name+`"`)
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("Content-Type", "application/octet-stream")
	http.ServeContent(w, r, name, info.ModTime(), f)
}
func (a *API) backupPassphrase(w http.ResponseWriter, r *http.Request) {
	admin, ok := a.adminUser(w, r)
	if !ok {
		return
	}
	var input struct {
		Passphrase *string `json:"passphrase"`
	}
	if err := decodeJSON(w, r, &input); err != nil || input.Passphrase == nil {
		writeError(w, 400, "INVALID_REQUEST", "请指定恢复口令")
		return
	}
	if err := a.repository.SetRecoveryPassphrase(r.Context(), admin.ID, *input.Passphrase); err != nil {
		writeError(w, 400, "INVALID_PASSPHRASE", err.Error())
		return
	}
	w.WriteHeader(204)
}
