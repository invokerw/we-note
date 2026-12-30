package httpapi

import (
	"encoding/json"
	"net/http"
)

func journalFields(values map[string]any) (json.RawMessage, bool) {
	if values == nil {
		return json.RawMessage(`{}`), true
	}
	for key, value := range values {
		switch key {
		case "visible":
			if _, ok := value.(bool); !ok {
				return nil, false
			}
		case "shortcut":
			if value != "day" && value != "month" && value != "year" {
				return nil, false
			}
		case "directory", "templateDirectory", "dayFormat", "monthFormat", "yearFormat", "dayTemplate", "monthTemplate", "yearTemplate":
			text, ok := value.(string)
			if !ok || len(text) > 2048 {
				return nil, false
			}
		default:
			return nil, false
		}
	}
	raw, err := json.Marshal(values)
	return raw, err == nil
}

func (a *API) journalSettings(w http.ResponseWriter, r *http.Request) {
	user, ok := a.authenticatedUser(w, r)
	if !ok {
		return
	}
	vault := r.PathValue("vault_id")
	access, err := a.repository.UserCanAccessVault(r.Context(), user.ID, vault)
	if err != nil {
		resourceError(w, err)
		return
	}
	if !access {
		writeError(w, 404, "NOT_FOUND", "Vault not found")
		return
	}
	w.Header().Set("Cache-Control", "private, no-store")
	var seed, changes json.RawMessage
	if r.Method == http.MethodPatch {
		var body struct {
			Seed    map[string]any `json:"seed"`
			Changes map[string]any `json:"changes"`
		}
		if err := decodeJSONLimit(w, r, &body, 64<<10); err != nil {
			writeError(w, 400, "INVALID_REQUEST", "无效的日记设置")
			return
		}
		var seedOK, changesOK bool
		seed, seedOK = journalFields(body.Seed)
		changes, changesOK = journalFields(body.Changes)
		if !seedOK || !changesOK {
			writeError(w, 400, "INVALID_REQUEST", "无效的日记设置")
			return
		}
	}
	result, err := a.repository.JournalSettings(r.Context(), user.ID, vault, seed, changes)
	if err != nil {
		resourceError(w, err)
		return
	}
	writeJSON(w, 200, result)
}
