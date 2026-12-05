package store

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"net/url"
	"strings"
)

type AssistantModel struct {
	API            string `json:"api"`
	BaseURL        string `json:"baseUrl"`
	Model          string `json:"model"`
	UsesAPIKey     bool   `json:"usesApiKey,omitempty"`
	WebSearch      bool   `json:"webSearch,omitempty"`
	WebSearchModel string `json:"webSearchModel,omitempty"`
}

func (m AssistantModel) Valid() bool {
	u, err := url.Parse(m.BaseURL)
	if err != nil || (u.Scheme != "https" && u.Scheme != "http") || u.Hostname() == "" || u.User != nil || strings.ContainsAny(m.BaseURL, "?#\\") {
		return false
	}
	return m.API == "openai-responses" || (m.API == "openai-completions" && !m.WebSearch)
}

type AssistantSettings struct {
	Model AssistantModel `json:"model"`
	Key   string         `json:"key"`
}

func (r *Repository) AssistantSettings(ctx context.Context, user string) (*AssistantSettings, error) {
	var raw, sealed string
	err := r.db.QueryRowContext(ctx, `SELECT model_json,key_cipher FROM user_assistant_settings WHERE user_id=?`, user).Scan(&raw, &sealed)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	var out AssistantSettings
	if err = json.Unmarshal([]byte(raw), &out.Model); err != nil {
		return nil, err
	}
	if sealed != "" {
		out.Key, err = r.decryptSetting(sealed)
		if err != nil {
			return nil, err
		}
	}
	return &out, nil
}

func (r *Repository) SetAssistantSettings(ctx context.Context, user string, settings AssistantSettings) error {
	settings.Model.UsesAPIKey = settings.Key != ""
	raw, err := json.Marshal(settings.Model)
	if err != nil {
		return err
	}
	sealed, err := r.encryptSetting(settings.Key)
	if err != nil {
		return err
	}
	_, err = r.db.ExecContext(ctx, `INSERT INTO user_assistant_settings(user_id, model_json, key_cipher) VALUES(?, ?, ?)
        ON CONFLICT(user_id) DO UPDATE SET model_json=excluded.model_json, key_cipher=excluded.key_cipher`, user, string(raw), sealed)
	return err
}

func (r *Repository) SelectAssistantModel(ctx context.Context, user string, m AssistantModel) error {
	result, err := r.db.ExecContext(ctx, `UPDATE user_assistant_settings SET model_json=json_set(model_json, '$.model', ?)
        WHERE user_id=? AND json_extract(model_json, '$.baseUrl')=? AND json_extract(model_json, '$.api')=?`, m.Model, user, m.BaseURL, m.API)
	if err != nil {
		return err
	}
	count, err := result.RowsAffected()
	if err == nil && count == 0 {
		return ErrConflict
	}
	return err
}
