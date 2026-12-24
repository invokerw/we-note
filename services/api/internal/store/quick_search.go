package store

import (
	"context"
	"encoding/json"
	"strings"
	"unicode/utf8"
)

// These fields live only in the rebuildable index. The public outline and the
// original full-text search keep their existing representations.
type indexedMetadata struct {
	Metadata
	Text bool     `json:"text"`
	Mind []string `json:"mind,omitempty"`
}

func mindFields(data []byte) []string {
	type node struct {
		Topic, Note string
		Tags        []any
		Children    []node
	}
	type label struct{ Label string }
	var doc struct {
		NodeData          *node
		Summaries, Arrows []label
	}
	if json.Unmarshal(data, &doc) != nil || doc.NodeData == nil {
		return nil
	}
	var fields []string
	add := func(s string) {
		if s != "" {
			fields = append(fields, s)
		}
	}
	var walk func(node)
	walk = func(n node) {
		add(n.Topic)
		add(n.Note)
		for _, tag := range n.Tags {
			switch t := tag.(type) {
			case string:
				add(t)
			case map[string]any:
				text, _ := t["text"].(string)
				add(text)
			}
		}
		for _, child := range n.Children {
			walk(child)
		}
	}
	walk(*doc.NodeData)
	for _, item := range append(doc.Summaries, doc.Arrows...) {
		add(item.Label)
	}
	return fields
}

type QuickHit struct {
	NoteHit
	Version string   `json:"version_id"`
	Tags    []string `json:"tags"`
	Heading string   `json:"heading,omitempty"`
	Body    bool     `json:"body,omitempty"`
	Snippet string   `json:"snippet,omitempty"`
}

func (r *Repository) QuickSearch(ctx context.Context, vault, q string, tags, preview []string) ([]QuickHit, error) {
	hits := []QuickHit{}
	q = strings.ToLower(strings.TrimSpace(q))
	if len(preview) > 20 || len(preview) > 0 && q == "" {
		return nil, fileError(400, "INVALID_PREVIEW", "请按每次最多 20 篇请求正文片段")
	}
	wanted := map[string]bool{}
	for _, tag := range tags {
		if !validTag(tag) {
			return hits, nil
		}
		wanted[tagKey(tag)] = true
	}
	if err := r.refreshSearchIndex(ctx, vault, true); err != nil {
		return nil, err
	}
	rules, err := r.ReadingRules(ctx, vault)
	if err != nil {
		return nil, err
	}
	// Match the saved source in SQLite. Never expose mind-map configuration,
	// identifiers or a match spanning two unrelated fields.
	sql := `SELECT f.id,f.path,f.current_version_id,coalesce(json_extract(i.metadata,'$.tag_labels'),json_extract(i.metadata,'$.tags'),'[]'),
 coalesce(json_extract(i.metadata,'$.headings'),'[]'),
 CASE WHEN ?='' THEN 0 WHEN lower(f.path) LIKE '%.mind.json' THEN EXISTS(SELECT 1 FROM json_each(i.metadata,'$.mind') WHERE instr(value,?)) ELSE instr(i.body,?)>0 END` + indexedNotes + ` AND ` + readableIndexedPath + ` AND json_extract(i.metadata,'$.text')=1 AND NOT (f.path GLOB '*/.wenote-folder.json' AND f.current_content_hash='sha256:62837e3e3cc858e7102d86bce9f026008296ae23e621644486d155744e372496')`
	args := []any{q, q, q, vault, rules.lockedJSON()}
	if q == "" || len(wanted) > 0 {
		sql += ` AND json_array_length(i.metadata,'$.tags')>0`
	}
	if len(preview) > 0 {
		ids, _ := json.Marshal(preview)
		sql += ` AND f.id IN (SELECT value FROM json_each(?))`
		args = append(args, string(ids))
	}
	rows, err := r.db.QueryContext(ctx, sql, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	key := tagKey(q)
	for rows.Next() {
		var h QuickHit
		var names, sections []byte
		if err = rows.Scan(&h.ID, &h.Path, &h.Version, &names, &sections, &h.Body); err != nil {
			return nil, err
		}
		if err = json.Unmarshal(names, &h.Tags); err != nil {
			return nil, err
		}
		n := 0
		exact := false
		for _, name := range h.Tags {
			k := tagKey(name)
			if wanted[k] {
				n++
			}
			exact = exact || k == key
		}
		if n != len(wanted) {
			continue
		}
		if q != "" {
			var headings []Heading
			if err = json.Unmarshal(sections, &headings); err != nil {
				return nil, err
			}
			for _, section := range headings {
				if strings.Contains(strings.ToLower(section.Title), q) {
					h.Heading = section.Title
					break
				}
			}
			if !h.Body && !exact && h.Heading == "" && !(n > 0 && strings.Contains(strings.ToLower(h.Path), q)) {
				continue
			}
		}
		hits = append(hits, h)
	}
	if err = rows.Err(); err != nil || len(preview) == 0 {
		return hits, err
	}
	// Read immutable original bytes only for the visible page, after the cursor
	// has released its connection. Re-check grants and identity first.
	for i := range hits {
		h := &hits[i]
		if !h.Body {
			continue
		}
		if err = r.CheckReadingFile(ctx, vault, h.ID); err != nil {
			return nil, err
		}
		f, err := r.File(ctx, vault, h.ID)
		if err != nil {
			return nil, err
		}
		if f.Path != h.Path || f.CurrentVersionID == nil || *f.CurrentVersionID != h.Version {
			return nil, fileError(409, "FILE_CHANGED", "笔记已变化，请重新选择")
		}
		data, err := r.readNoteBlob(ctx, vault, f.CurrentContentHash, f.CurrentContentSize)
		if err != nil {
			return nil, err
		}
		if strings.HasSuffix(strings.ToLower(f.Path), ".mind.json") {
			for _, field := range mindFields(data) {
				if h.Snippet = quickSnippet(field, q); h.Snippet != "" {
					break
				}
			}
		} else {
			h.Snippet = quickSnippet(string(data), q)
		}
	}
	return hits, nil
}

func quickSnippet(text, q string) string {
	lower := strings.ToLower(text)
	at := strings.Index(lower, q)
	if at < 0 {
		return ""
	}
	// Case folding may change byte length. Go's simple lower-case mapping keeps
	// the rune count, so translate back before slicing the original spelling.
	n := utf8.RuneCountInString(lower[:at])
	start := max(0, n-24)
	end := n + utf8.RuneCountInString(q) + 24
	var out strings.Builder
	if start > 0 {
		out.WriteRune('…')
	}
	i := 0
	for _, r := range text {
		if i == end {
			out.WriteRune('…')
			break
		}
		if i >= start {
			out.WriteRune(r)
		}
		i++
	}
	return out.String()
}
