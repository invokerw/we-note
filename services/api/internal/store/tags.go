package store

import (
	"bytes"
	"context"
	"encoding/json"
	"regexp"
	"sort"
	"strings"
	"unicode"
	"unicode/utf8"

	"github.com/yuin/goldmark/ast"
	"go.yaml.in/yaml/v3"
	"golang.org/x/text/cases"
	"golang.org/x/text/language"
	"golang.org/x/text/unicode/norm"
)

const tagRules = 2

var tagToken = regexp.MustCompile(`#[\pL\pM\pN_/-]+`)
var tagName = regexp.MustCompile(`^[\pL\pN_][\pL\pN\pM_-]*(/[\pL\pN_][\pL\pN\pM_-]*)*$`)
var tagNumber = regexp.MustCompile(`^\pN+$`)

// Goldmark has no math or wiki syntax. Suppress those source ranges before
// considering text nodes. Code, raw HTML blocks and links are skipped by the AST walk.
var tagExclude = regexp.MustCompile(`\[\[[^\[\]\n]*\]\]|\$\$(?s:.*?)\$\$|\$[^$\n]+\$`)

var htmlTag = regexp.MustCompile(`^<(/?)([a-zA-Z][\w-]*)(?:\s[^>]*)?>$`)

func tagKey(name string) string {
	return cases.Lower(language.Und).String(norm.NFC.String(name))
}

func validTag(name string) bool {
	first, _, _ := strings.Cut(name, "/")
	return tagName.MatchString(name) && !tagNumber.MatchString(first)
}

type noteTags struct {
	names  []string
	seen   map[string]int
	labels []string
}

func (tags *noteTags) add(name string) {
	if !validTag(name) {
		return
	}
	key := tagKey(name)
	if i, ok := tags.seen[key]; ok {
		if name < tags.names[i] && (tags.labels == nil || name < tags.labels[i]) {
			if tags.labels == nil {
				tags.labels = append([]string{}, tags.names...)
			}
			tags.labels[i] = name
		}
		return
	}
	tags.seen[key] = len(tags.names)
	tags.names = append(tags.names, name)
	if tags.labels != nil {
		tags.labels = append(tags.labels, name)
	}
}

// Read scalar spellings directly. YAML 1.2 treats unquoted dates as strings,
// whereas Go otherwise converts them to time.Time and loses their spelling.
func (tags *noteTags) declared(doc *yaml.Node) {
	if len(doc.Content) == 0 {
		return
	}
	root := doc.Content[0]
	if root.Kind != yaml.MappingNode {
		return
	}
	for i := 0; i+1 < len(root.Content); i += 2 {
		if root.Content[i].Value != "tags" {
			continue
		}
		node := root.Content[i+1]
		values := []*yaml.Node{node}
		if node.Kind == yaml.SequenceNode {
			values = node.Content
		}
		for _, v := range values {
			if v.Kind != yaml.ScalarNode || (v.ShortTag() != "!!str" && v.ShortTag() != "!!timestamp") {
				continue
			}
			parts := []string{v.Value}
			if node.Kind != yaml.SequenceNode {
				parts = strings.FieldsFunc(v.Value, func(r rune) bool { return r == ',' || unicode.IsSpace(r) })
			}
			for _, s := range parts {
				tags.add(strings.TrimPrefix(s, "#"))
			}
		}
	}
}

// Keep offsets in the original source. Flattening rendered text loses escapes,
// and invents boundaries next to links and code.
func (tags *noteTags) collect(doc ast.Node, data []byte) {
	if !bytes.ContainsRune(data, '#') {
		return
	}
	// Match raw tokens across adjacent text nodes (underscores can split a
	// token). Only a hash in prose can start a tag. Keep code delimiters out
	// of the math and wiki scan, even when they precede a real expression.
	tokens := tagToken.FindAllIndex(data, -1)
	if len(tokens) == 0 {
		return
	}
	var candidates [][]int
	var prose []byte
	if bytes.ContainsRune(data, '$') || bytes.Contains(data, []byte("[[")) {
		prose = make([]byte, len(data))
		for i, c := range data {
			if c == '\n' {
				prose[i] = '\n'
			}
		}
	}
	var html []string
	ast.Walk(doc, func(n ast.Node, enter bool) (ast.WalkStatus, error) {
		if !enter {
			if n.Type() == ast.TypeBlock {
				html = nil
			}
			return ast.WalkContinue, nil
		}
		switch x := n.(type) {
		case *ast.CodeSpan, *ast.CodeBlock, *ast.FencedCodeBlock, *ast.Image, *ast.HTMLBlock, *ast.Link, *ast.AutoLink:
			return ast.WalkSkipChildren, nil
		case *ast.RawHTML:
			raw := string(x.Text(data))
			if m := htmlTag.FindStringSubmatch(raw); m != nil {
				name := strings.ToLower(m[2])
				if m[1] == "/" {
					for i := len(html) - 1; i >= 0; i-- {
						if html[i] == name {
							html = html[:i]
							break
						}
					}
				} else if !strings.HasSuffix(raw, "/>") && !strings.Contains(" area base br col embed hr img input link meta param source track wbr ", " "+name+" ") {
					html = append(html, name)
				}
			}
		case *ast.Text:
			if len(html) > 0 {
				return ast.WalkContinue, nil
			}
			start := x.Segment.Start
			if prose != nil {
				copy(prose[start:], data[start:x.Segment.Stop])
			}
			for len(tokens) > 0 && tokens[0][0] < x.Segment.Stop {
				match := tokens[0]
				tokens = tokens[1:]
				pos := match[0]
				if pos < start {
					continue
				}
				prev, _ := utf8.DecodeLastRune(data[:pos])
				if pos > 0 && !unicode.IsSpace(prev) && !strings.ContainsRune("，。！？、：；(（[【{「『“‘\"'《〈", prev) && !(pos == start && x.PreviousSibling() == nil) {
					continue
				}
				candidates = append(candidates, match)
			}
		}
		return ast.WalkContinue, nil
	})
	excluded := tagExclude.FindAllIndex(prose, -1)
	for _, match := range candidates {
		for len(excluded) > 0 && excluded[0][1] <= match[0] {
			excluded = excluded[1:]
		}
		if len(excluded) == 0 || excluded[0][0] > match[0] {
			tags.add(string(data[match[0]+1 : match[1]]))
		}
	}
}

type TagNode struct {
	Key         string `json:"key"`
	Name        string `json:"name"`
	Count       int    `json:"count"`
	DirectCount int    `json:"directCount"`
}

type TaggedNote struct {
	NoteHit
	Tags []string `json:"tags"`
}

// Only load the small tag column for readable, live Markdown versions.
// Keep the body filter inside SQLite and out of the tag catalog response.
func (r *Repository) eachTagged(ctx context.Context, vault, q string, labels bool, visit func(NoteHit, []string)) error {
	if err := r.refreshIndex(ctx, vault); err != nil {
		return err
	}
	rules, err := r.ReadingRules(ctx, vault)
	if err != nil {
		return err
	}
	column := `json_extract(i.metadata,'$.tags')`
	if labels {
		column = `coalesce(json_extract(i.metadata,'$.tag_labels'),` + column + `)`
	}
	sql := `SELECT f.id,f.path,` + column + indexedNotes + ` AND f.format='md' AND json_array_length(i.metadata,'$.tags')>0 AND ` + readableIndexedPath
	args := []any{vault, rules.lockedJSON()}
	if q = strings.ToLower(strings.TrimSpace(q)); q != "" {
		sql += ` AND (instr(i.body,?) OR instr(lower(f.path),?))`
		args = append(args, q, q)
	}
	rows, err := r.db.QueryContext(ctx, sql+` ORDER BY f.path`, args...)
	if err != nil {
		return err
	}
	defer rows.Close()
	for rows.Next() {
		var hit NoteHit
		var raw []byte
		var names []string
		if err := rows.Scan(&hit.ID, &hit.Path, &raw); err != nil {
			return err
		}
		if err := json.Unmarshal(raw, &names); err != nil {
			return err
		}
		visit(hit, names)
	}
	return rows.Err()
}

func (r *Repository) TagTree(ctx context.Context, vault string) ([]TagNode, error) {
	nodes := map[string]*TagNode{}
	err := r.eachTagged(ctx, vault, "", true, func(_ NoteHit, names []string) {
		seen := map[string]bool{}
		for _, name := range names {
			for end := len(name); end > 0; end = strings.LastIndexByte(name[:end], '/') {
				label := name[:end]
				key := tagKey(label)
				node := nodes[key]
				if node == nil {
					node = &TagNode{Key: key, Name: label}
					nodes[key] = node
				}
				if label < node.Name {
					node.Name = label
				}
				if !seen[key] {
					node.Count++
					seen[key] = true
				}
				if end == len(name) {
					node.DirectCount++
				}
			}
		}
	})
	out := make([]TagNode, 0, len(nodes))
	for _, node := range nodes {
		out = append(out, *node)
	}
	sort.Slice(out, func(i, j int) bool { return out[i].Key < out[j].Key })
	return out, err
}

func (r *Repository) TagSearch(ctx context.Context, vault, q string, tags []string) ([]TaggedNote, error) {
	wanted := map[string]bool{}
	hits := []TaggedNote{}
	for _, t := range tags {
		if !validTag(t) {
			return hits, nil
		}
		wanted[tagKey(t)] = true
	}
	if len(wanted) == 0 {
		return hits, nil
	}
	err := r.eachTagged(ctx, vault, q, false, func(note NoteHit, names []string) {
		found := map[string]bool{}
		var exact, nested []string
		for _, name := range names {
			key := tagKey(name)
			matched := false
			for t := range wanted {
				if key == t || strings.HasPrefix(key, t+"/") {
					found[t] = true
					matched = true
				}
			}
			if wanted[key] {
				exact = append(exact, name)
			} else if matched {
				nested = append(nested, name)
			}
		}
		if len(found) == len(wanted) {
			hits = append(hits, TaggedNote{note, append(exact, nested...)})
		}
	})
	return hits, err
}
