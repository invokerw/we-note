package store

import (
	"bytes"
	"encoding/json"
	"net/url"
	"path"
	"slices"
	"strings"
)

type mapNodeInfo struct {
	node, parent map[string]any
	ancestors    []string
	position     int
}
type mcpMindMap struct {
	doc   map[string]any
	order []string
	tree  map[string]mapNodeInfo
}

func mindInvalid() error {
	return fileError(400, "INVALID_MINDMAP", "原生导图节点、链接或关系无效")
}
func walkMindValues(v any, visit func(string, any) error) error {
	switch n := v.(type) {
	case map[string]any:
		for k, x := range n {
			if err := visit(k, x); err != nil {
				return err
			}
			if err := walkMindValues(x, visit); err != nil {
				return err
			}
		}
	case []any:
		for _, x := range n {
			if err := walkMindValues(x, visit); err != nil {
				return err
			}
		}
	}
	return nil
}
func parseMCPMap(data []byte) (m mcpMindMap, err error) {
	if len(data) > maxNoteBytes {
		return m, fileError(413, "NOTE_TOO_LARGE", "导图超过 16 MiB")
	}
	if json.Unmarshal(bytes.TrimPrefix(data, []byte("\xef\xbb\xbf")), &m.doc) != nil {
		return m, mindInvalid()
	}
	if err = walkMindValues(m.doc, func(k string, v any) error {
		if k == "dangerouslySetInnerHTML" || k == "__proto__" {
			return mindInvalid()
		}
		if k == "parent" {
			if _, ok := v.(string); !ok {
				return mindInvalid()
			}
		}
		if k == "hyperLink" {
			s, ok := v.(string)
			if !ok {
				return mindInvalid()
			}
			s = strings.ToLower(s)
			if s != "" && !strings.HasPrefix(s, "https://") && !strings.HasPrefix(s, "http://") && !strings.HasPrefix(s, "mailto:") && !strings.HasPrefix(s, "#") {
				return mindInvalid()
			}
		}
		return nil
	}); err != nil {
		return m, err
	}
	m.tree = map[string]mapNodeInfo{}
	var index func(any, map[string]any, []string, int) error
	index = func(value any, parent map[string]any, ancestors []string, pos int) error {
		node, ok := value.(map[string]any)
		if !ok {
			return mindInvalid()
		}
		id, _ := node["id"].(string)
		if _, ok = node["topic"].(string); !ok || id == "" || m.tree[id].node != nil || len(ancestors) > 128 || len(m.tree) >= 10000 {
			return mindInvalid()
		}
		m.tree[id] = mapNodeInfo{node, parent, ancestors, pos}
		m.order = append(m.order, id)
		if raw, exists := node["children"]; exists {
			children, ok := raw.([]any)
			if !ok {
				return mindInvalid()
			}
			anc := append(slices.Clone(ancestors), id)
			for i, c := range children {
				if e := index(c, node, anc, i); e != nil {
					return e
				}
			}
		}
		return nil
	}
	if err = index(m.doc["nodeData"], nil, nil, 0); err != nil {
		return m, err
	}
	if raw, ok := m.doc["arrows"]; ok {
		arrows, ok := raw.([]any)
		if !ok {
			return m, mindInvalid()
		}
		for _, v := range arrows {
			arrow, _ := v.(map[string]any)
			from, _ := arrow["from"].(string)
			to, _ := arrow["to"].(string)
			if m.tree[from].node == nil || m.tree[to].node == nil {
				return m, mindInvalid()
			}
		}
	}
	_, err = mapSummaries(m)
	return m, err
}
func inspectMCPMap(raw []byte) (map[string]any, error) {
	m, err := parseMCPMap(raw)
	if err != nil {
		return nil, err
	}
	preserved := []string{"nodeData"}
	for _, k := range []string{"theme", "direction", "layout", "arrows", "summaries", "meta", "linkData"} {
		if _, ok := m.doc[k]; ok {
			preserved = append(preserved, k)
		}
	}
	styles := 0
	for _, item := range m.tree {
		if _, ok := item.node["style"]; ok {
			styles++
		}
	}
	return map[string]any{"node_count": len(m.tree), "styled_nodes": styles, "preserved_fields": preserved, "warnings": []string{}}, nil
}

// Resolve relative package paths without fetching any external resource.
func mindResources(data []byte, p string, assets map[string]mcpResource) (map[string]mcpResource, map[string]any) {
	refs := map[string]mcpResource{}
	external, missing := map[string]bool{}, map[string]bool{}
	embedded := 0
	var doc any
	_ = json.Unmarshal(bytes.TrimPrefix(data, []byte("\ufeff")), &doc)
	_ = walkMindValues(doc, func(k string, v any) error {
		if !slices.Contains([]string{"url", "src", "image", "hyperLink"}, k) {
			return nil
		}
		raw, ok := v.(string)
		if !ok || raw == "" {
			return nil
		}
		u, e := url.Parse(raw)
		if e != nil {
			return nil
		}
		switch {
		case u.Scheme == "data":
			embedded++
		case !u.IsAbs() && u.Host == "" && !strings.HasPrefix(u.Path, "/") && u.Path != "":
			if a, ok := assets[path.Join(path.Dir(p), u.Path)]; ok {
				refs[raw] = a
			} else if k != "hyperLink" {
				missing[raw] = true
			}
		case k != "hyperLink" && (u.Scheme == "https" || u.Scheme == "http" || u.Host != ""):
			external[raw] = true
		}
		return nil
	})
	warnings := []string{}
	if len(missing) > 0 {
		warnings = append(warnings, "部分相对图片未随包提供，已保留原引用")
	}
	if len(external) > 0 {
		warnings = append(warnings, "外部图片保留原地址，导入时未下载")
	}
	return refs, map[string]any{"linked_package_resources": len(refs), "embedded_images": embedded, "external_images": sortedImportKeys(external), "missing_images": sortedImportKeys(missing), "warnings": warnings}
}

type mcpMapEdit struct {
	Op      string    `json:"op"`
	ID      string    `json:"node_id,omitempty"`
	Parent  string    `json:"parent_id,omitempty"`
	Before  string    `json:"before_id,omitempty"`
	Ref     string    `json:"ref,omitempty"`
	Topic   *string   `json:"topic,omitempty"`
	Note    *string   `json:"note,omitempty"`
	Tags    *[]string `json:"tags,omitempty"`
	Subtree bool      `json:"subtree,omitempty"`
}
type mapSummary struct {
	value   map[string]any
	members []string
}

func mapSummaries(m mcpMindMap) ([]mapSummary, error) {
	out := []mapSummary{}
	raw, exists := m.doc["summaries"]
	if !exists {
		return out, nil
	}
	list, ok := raw.([]any)
	if !ok {
		return nil, mindInvalid()
	}
	for _, s := range list {
		v, _ := s.(map[string]any)
		parent, _ := v["parent"].(string)
		children, _ := m.tree[parent].node["children"].([]any)
		start, ok1 := v["start"].(float64)
		end, ok2 := v["end"].(float64)
		if !ok1 || !ok2 || start < 0 || end < start || end >= float64(len(children)) || start != float64(int(start)) || end != float64(int(end)) {
			return nil, mindInvalid()
		}
		group := mapSummary{value: v}
		for _, c := range children[int(start) : int(end)+1] {
			group.members = append(group.members, c.(map[string]any)["id"].(string))
		}
		out = append(out, group)
	}
	return out, nil
}
func removeMindChild(parent map[string]any, id string) {
	children := parent["children"].([]any)
	parent["children"] = slices.DeleteFunc(children, func(c any) bool { return c.(map[string]any)["id"] == id })
}
func editMCPMap(raw []byte, ops []mcpMapEdit) ([]byte, map[string]any, error) {
	if len(ops) < 1 || len(ops) > 500 {
		return nil, nil, mcpArg("需要 1 到 500 项节点编辑")
	}
	m, err := parseMCPMap(raw)
	if err != nil {
		return nil, nil, err
	}
	aliases := map[string]string{}
	created := []string{}
	removedNodes, removedArrows, removedSummaries := 0, 0, 0
	for _, op := range ops {
		resolve := func(id string) string {
			if real, ok := aliases[id]; ok {
				return real
			}
			return id
		}
		id, parentID, before := resolve(op.ID), resolve(op.Parent), resolve(op.Before)
		node := m.tree[id]
		parent := m.tree[parentID]
		if op.Op != "add_node" && node.node == nil {
			return nil, nil, fileError(404, "NODE_NOT_FOUND", "找不到目标节点")
		}
		if op.Op == "update_node" {
			if op.Topic == nil && op.Note == nil && op.Tags == nil {
				return nil, nil, mcpArg("没有节点修改")
			}
			if op.Topic != nil {
				node.node["topic"] = *op.Topic
			}
			if op.Note != nil {
				node.node["note"] = *op.Note
			}
			if op.Tags != nil {
				tags := make([]any, len(*op.Tags))
				for i, t := range *op.Tags {
					tags[i] = t
				}
				node.node["tags"] = tags
			}
			continue
		}
		groups, err := mapSummaries(m)
		if err != nil {
			return nil, nil, err
		}
		switch op.Op {
		case "delete_node":
			if node.parent == nil {
				return nil, nil, fileError(400, "ROOT_NODE", "根节点不能删除")
			}
			children, _ := node.node["children"].([]any)
			if len(children) > 0 && !op.Subtree {
				return nil, nil, fileError(409, "HAS_CHILDREN", "删除子树需要 subtree")
			}
			removed := map[string]bool{}
			for key, n := range m.tree {
				if key == id || slices.Contains(n.ancestors, id) {
					removed[key] = true
				}
			}
			removeMindChild(node.parent, id)
			removedNodes += len(removed)
			if arrows, ok := m.doc["arrows"].([]any); ok {
				left := slices.DeleteFunc(arrows, func(v any) bool {
					arrow := v.(map[string]any)
					return removed[arrow["from"].(string)] || removed[arrow["to"].(string)]
				})
				removedArrows += len(arrows) - len(left)
				m.doc["arrows"] = left
			}
			meta, _ := m.doc["meta"].(map[string]any)
			look, _ := meta["wenoteAppearance"].(map[string]any)
			byNode, _ := look["byNode"].(map[string]any)
			for key := range removed {
				delete(byNode, key)
			}
		case "move_node", "add_node":
			if parent.node == nil {
				return nil, nil, fileError(404, "NODE_NOT_FOUND", "找不到父节点")
			}
			if before != "" && (m.tree[before].parent == nil || m.tree[before].parent["id"] != parentID) {
				return nil, nil, fileError(409, "INVALID_POSITION", "定位节点不在父节点下")
			}
			var moved map[string]any
			if op.Op == "add_node" {
				if op.Topic == nil || *op.Topic == "" {
					return nil, nil, mcpArg("新增节点需要标题")
				}
				id, err = newID("node")
				if err != nil {
					return nil, nil, err
				}
				if op.Ref != "" {
					if !strings.HasPrefix(op.Ref, "$") || aliases[op.Ref] != "" || m.tree[op.Ref].node != nil {
						return nil, nil, fileError(400, "INVALID_REF", "节点别名无效或重复")
					}
					aliases[op.Ref] = id
				}
				moved = map[string]any{"id": id, "topic": *op.Topic}
				created = append(created, id)
			} else {
				if node.parent == nil || parentID == id || before == id || slices.Contains(parent.ancestors, id) {
					return nil, nil, fileError(409, "INVALID_POSITION", "不能移动到此位置")
				}
				removeMindChild(node.parent, id)
				moved = node.node
			}
			children, _ := parent.node["children"].([]any)
			idx := len(children)
			if before != "" {
				idx = slices.IndexFunc(children, func(v any) bool { return v.(map[string]any)["id"] == before })
			}
			parent.node["children"] = slices.Insert(children, idx, any(moved))
		default:
			return nil, nil, mcpArg("未知的导图编辑操作")
		}
		// Reindex the modified tree before recalculating summary ranges.
		if _, has := m.doc["summaries"]; has {
			m.doc["summaries"] = []any{}
		}
		raw, err = json.Marshal(m.doc)
		if err != nil {
			return nil, nil, err
		}
		m, err = parseMCPMap(raw)
		if err != nil {
			return nil, nil, err
		}
		if _, has := m.doc["summaries"]; has {
			summaries := []any{}
			for _, group := range groups {
				var parent any
				positions := []int{}
				for _, member := range group.members {
					n := m.tree[member]
					if n.node == nil {
						continue
					}
					if n.parent == nil || parent != nil && n.parent["id"] != parent {
						return nil, nil, fileError(409, "SUMMARY_RANGE_CONFLICT", "操作会拆散摘要")
					}
					parent = n.parent["id"]
					positions = append(positions, n.position)
				}
				original, _ := group.value["parent"].(string)
				if m.tree[original].node == nil || len(positions) == 0 {
					removedSummaries++
					continue
				}
				slices.Sort(positions)
				if positions[len(positions)-1]-positions[0]+1 != len(positions) {
					return nil, nil, fileError(409, "SUMMARY_RANGE_CONFLICT", "操作会拆散摘要")
				}
				group.value["parent"] = parent
				group.value["start"] = float64(positions[0])
				group.value["end"] = float64(positions[len(positions)-1])
				summaries = append(summaries, group.value)
			}
			m.doc["summaries"] = summaries
		}
	}
	raw, err = json.Marshal(m.doc)
	return raw, map[string]any{"refs": aliases, "created_node_ids": created, "removed_nodes": removedNodes, "removed_arrows": removedArrows, "removed_summaries": removedSummaries}, err
}
