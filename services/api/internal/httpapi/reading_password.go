package httpapi

import (
	"context"
	"errors"
	"github.com/weifei/we-note/services/api/internal/store"
	"net/http"
)

func (a *API) readingRoutes(m *http.ServeMux) {
	for _, method := range []string{"GET", "POST"} {
		m.HandleFunc(method+" /api/v1/vaults/{vault_id}/reading-password", a.readingPassword)
	}
	m.HandleFunc("POST /api/v1/me/reading-password/reset-mail", a.readingResetMail)
	m.HandleFunc("POST /api/v1/auth/reading-password/reset", a.readingReset)
}
func (a *API) readingPassword(w http.ResponseWriter, r *http.Request) {
	u, ok := a.authenticatedUser(w, r)
	if !ok {
		return
	}
	vault := r.PathValue("vault_id")
	w.Header().Set("Cache-Control", "private, no-store")
	if r.Method == "GET" {
		if id := r.URL.Query().Get("note"); id != "" {
			if _, err := a.repository.VaultForUser(r.Context(), u.ID, vault); err != nil {
				resourceError(w, err)
				return
			}
			file, err := a.repository.File(r.Context(), vault, id)
			if err != nil {
				resourceError(w, err)
				return
			}
			rules, err := a.repository.ReadingRules(r.Context(), vault)
			if err != nil {
				resourceError(w, err)
				return
			}
			if b := rules.Blocker(file.Path); b != nil {
				writeJSON(w, 200, map[string]string{"locked": b.Path})
				return
			}
			writeJSON(w, 200, map[string]string{"path": file.Path})
			return
		}
		load := a.repository.ReadingState
		if r.Header.Get("X-WeNote-Reading-Sync") == "1" {
			load = a.repository.NativeReadingState
		}
		state, err := load(r.Context(), u.ID, vault)
		if err != nil {
			resourceError(w, err)
			return
		}
		writeJSON(w, 200, state)
		return
	}
	var in store.ReadingInput
	if err := decodeJSON(w, r, &in); err != nil {
		writeError(w, 400, "INVALID_REQUEST", "阅读密码请求格式错误")
		return
	}
	result, err := a.repository.ChangeReading(r.Context(), u.ID, vault, in)
	if err != nil {
		resourceError(w, err)
		return
	}
	writeJSON(w, 200, result)
}
func (a *API) readingResetMail(w http.ResponseWriter, r *http.Request) {
	u, ok := a.authenticatedUser(w, r)
	if !ok {
		return
	}
	if u.EmailVerifiedAt == nil {
		writeError(w, 403, "EMAIL_VERIFICATION_REQUIRED", "请先验证账号邮箱")
		return
	}
	t, err := a.repository.NewReadingReset(r.Context(), u.ID)
	if err != nil {
		resourceError(w, err)
		return
	}
	status := a.deliverEmail(r.Context(), "reading_password_reset", u.Email, "重置 WeNote 笔记阅读密码", "请打开以下链接重置笔记阅读密码，链接在 1 小时内有效。\n\n", "/#reading-reset="+t)
	if err = a.repository.FinishReadingMail(context.WithoutCancel(r.Context()), t, status == "sent"); err != nil {
		resourceError(w, err)
		return
	}
	if status != "sent" {
		message := "邮件发送失败，请重试或联系站点管理员"
		if status == "not_configured" {
			message = "站点尚未配置发信服务，请联系管理员"
		}
		writeError(w, 502, "MAIL_FAILED", message)
		return
	}
	w.WriteHeader(204)
}
func (a *API) readingReset(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Token       string `json:"token"`
		NewPassword string `json:"new_password"`
	}
	if decodeJSON(w, r, &in) != nil {
		writeError(w, 400, "INVALID_REQUEST", "请填写新的阅读密码")
		return
	}
	if err := a.repository.ResetReading(r.Context(), in.Token, in.NewPassword); err != nil {
		resourceError(w, err)
		return
	}
	w.WriteHeader(204)
}

func isReadingLock(err error) bool {
	var specific *store.SyncError
	return errors.As(err, &specific) && specific.Code == "READING_PASSWORD_REQUIRED"
}
