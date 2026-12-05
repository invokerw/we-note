package httpapi

import (
	"errors"
	"net/http"
	"strings"

	"github.com/weifei/we-note/services/api/internal/store"
)

func (a *API) assistantSettings(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	user, ok := a.authenticatedUser(w, r)
	if !ok {
		return
	}
	ctx := r.Context()
	var err error
	switch r.Method {
	case http.MethodGet:
		var value *store.AssistantSettings
		value, err = a.repository.AssistantSettings(ctx, user.ID)
		if err == nil {
			writeJSON(w, 200, value)
			return
		}
	case http.MethodPut:
		var settings store.AssistantSettings
		if decodeJSONLimit(w, r, &settings, 64<<10) != nil || !settings.Model.Valid() {
			writeError(w, 400, "INVALID_REQUEST", "无效的助手配置")
			return
		}
		err = a.repository.SetAssistantSettings(ctx, user.ID, settings)
	case http.MethodPatch:
		var model store.AssistantModel
		if decodeJSONLimit(w, r, &model, 64<<10) != nil || !model.Valid() || strings.TrimSpace(model.Model) == "" {
			writeError(w, 400, "INVALID_REQUEST", "无效的助手模型")
			return
		}
		err = a.repository.SelectAssistantModel(ctx, user.ID, model)
		if errors.Is(err, store.ErrConflict) {
			writeError(w, 409, "SETTINGS_CHANGED", "请重新打开助手，确认模型服务设置")
			return
		}
	}
	if err != nil {
		writeError(w, 500, "INTERNAL_ERROR", "无法读写助手配置")
		return
	}
	w.WriteHeader(204)
}
