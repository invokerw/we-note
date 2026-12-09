package httpapi

import (
	_ "embed"
	"encoding/json"
)

// These two nested schemas are shared with the single-vault client's node and text editors.
//
//go:embed mcp_note_schemas.json
var noteSchemaJSON []byte
var noteEditSchemas = func() map[string]map[string]any {
	var schemas map[string]map[string]any
	if err := json.Unmarshal(noteSchemaJSON, &schemas); err != nil {
		panic(err)
	}
	return schemas
}()
