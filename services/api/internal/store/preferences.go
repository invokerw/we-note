package store

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"
)

const maxPluginSettingsSize = 64 << 10

// Legacy values fill missing fields. Explicit edits take precedence. SQLite merges both
// in one statement so simultaneous devices can update different preferences safely.
func (r *Repository) JournalSettings(ctx context.Context, user, vault string, seed, changes json.RawMessage) (json.RawMessage, error) {
	var row *sql.Row
	if seed == nil && changes == nil {
		row = r.db.QueryRowContext(ctx, `SELECT settings_json FROM user_journal_settings WHERE user_id=? AND vault_id=?`, user, vault)
	} else {
		row = r.db.QueryRowContext(ctx, `INSERT INTO user_journal_settings(user_id,vault_id,settings_json) VALUES(?,?,json_patch(?,?))
			ON CONFLICT(user_id,vault_id) DO UPDATE SET settings_json=json_patch(json_patch(?,settings_json),?) RETURNING settings_json`,
			user, vault, string(seed), string(changes), string(seed), string(changes))
	}
	var raw string
	err := row.Scan(&raw)
	if errors.Is(err, sql.ErrNoRows) {
		return json.RawMessage(`{}`), nil
	}
	return json.RawMessage(raw), err
}

func (r *Repository) PluginSettings(ctx context.Context, userID string) (map[string]json.RawMessage, error) {
	rows, err := r.db.QueryContext(ctx, `
		SELECT plugin_id, settings_json
		FROM user_plugin_settings
		WHERE user_id = ?
		ORDER BY plugin_id`, userID)
	if err != nil {
		return nil, fmt.Errorf("load plugin settings: %w", err)
	}
	defer rows.Close()
	settings := map[string]json.RawMessage{}
	for rows.Next() {
		var pluginID, raw string
		if err := rows.Scan(&pluginID, &raw); err != nil {
			return nil, fmt.Errorf("scan plugin settings: %w", err)
		}
		settings[pluginID] = json.RawMessage(raw)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate plugin settings: %w", err)
	}
	return settings, nil
}

func (r *Repository) SetPluginSettings(
	ctx context.Context,
	userID string,
	pluginID string,
	settings json.RawMessage,
) error {
	pluginID = strings.TrimSpace(pluginID)
	if pluginID == "" || len(pluginID) > 128 {
		return fmt.Errorf("plugin id is invalid")
	}
	if len(settings) == 0 || len(settings) > maxPluginSettingsSize || !json.Valid(settings) {
		return fmt.Errorf("plugin settings are invalid")
	}
	var object map[string]json.RawMessage
	if err := json.Unmarshal(settings, &object); err != nil || object == nil {
		return fmt.Errorf("plugin settings must be a JSON object")
	}
	_, err := r.db.ExecContext(ctx, `
		INSERT INTO user_plugin_settings(user_id, plugin_id, settings_json, updated_at)
		VALUES (?, ?, ?, ?)
		ON CONFLICT(user_id, plugin_id) DO UPDATE SET
		settings_json = excluded.settings_json,
		updated_at = excluded.updated_at`,
		userID,
		pluginID,
		string(settings),
		formatTime(time.Now().UTC()),
	)
	if err != nil {
		return fmt.Errorf("save plugin settings: %w", err)
	}
	return nil
}
