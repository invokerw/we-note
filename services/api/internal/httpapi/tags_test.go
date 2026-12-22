package httpapi

import (
	"context"
	"strings"
	"testing"

	"github.com/weifei/we-note/services/api/internal/blob"
	"github.com/weifei/we-note/services/api/internal/sqlite"
	"github.com/weifei/we-note/services/api/internal/store"
)

func TestTagSearch(t *testing.T) {
	ctx := context.Background()
	db, err := sqlite.Open(ctx, ":memory:")
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if err = db.Migrate(ctx); err != nil {
		t.Fatal(err)
	}
	blobs, err := blob.NewLocalStore(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	repo := store.NewRepository(db, blobs)
	mux := NewMux(repo)
	u := registerUser(t, mux, "tags@example.org", "long password")
	token := loginUser(t, mux, u.Email, "long password")
	v, err := repo.CreateVault(ctx, u.ID, "Notes")
	if err != nil {
		t.Fatal(err)
	}
	base := "/api/v1/vaults/" + v.ID
	for path, body := range map[string]string{
		"工作/A.md":   "下周确认预算。#项目 #WeNote #待办\n#待办",
		"日记/B.md":   "预算已批。#项目 #wenote #官网",
		"工作/C.md":   "---\ntags: [项目, 官网, 待办, 内部, 隐藏/排期]\n---\n周五发布",
		"资料/#项目.md": "#项目组 `#项目` #项目/官网",
		"D.txt":     "#项目 #待办",
	} {
		if _, err = repo.WriteFile(ctx, u.ID, v.ID, "", "create_file", "", store.FileWrite{Path: path, Content: []byte(body)}); err != nil {
			t.Fatal(err)
		}
	}
	get := func(path string, out any) {
		t.Helper()
		res := requestJSON(t, mux, "GET", base+path, token, nil)
		if res.Code != 200 {
			t.Fatalf("%s: %s", path, res.Body.String())
		}
		decodeResponse(t, res, out)
	}
	// Both unversioned and hierarchical indices must be rebuilt without editing files.
	var old map[string]int
	get("/tags", &old)
	var list []store.TagNode
	for _, stale := range []string{`{"tags":["stale"]}`, `{"tag_rules":2,"tags":["stale","项目/官网"]}`} {
		if _, err = db.Exec(`UPDATE note_index SET metadata=? WHERE format='md'`, stale); err != nil {
			t.Fatal(err)
		}
		get("/tags?view=list", &list)
		byKey := map[string]store.TagNode{}
		for _, n := range list {
			byKey[n.Key] = n
		}
		if len(list) != 6 || byKey["项目"].Count != 3 || byKey["官网"].Count != 2 ||
			byKey["wenote"].Name != "WeNote" || byKey["内部"].Count != 1 || byKey["待办"].Count != 2 {
			t.Fatalf("after rebuilding %s: %v", stale, list)
		}
	}
	check := func(query, want string) {
		t.Helper()
		var hits []struct {
			Path string
			Tags []string
		}
		get("/search?tag_mode=exact&"+query, &hits)
		var paths []string
		for _, h := range hits {
			if len(h.Tags) == 0 {
				t.Error("missing actual tags")
			}
			paths = append(paths, h.Path)
		}
		if strings.Join(paths, ",") != want {
			t.Errorf("%q got %v want %q", query, hits, want)
		}
	}
	check("tag=项目", "工作/A.md,工作/C.md,日记/B.md")
	check("tag=待办&tag=官网", "工作/C.md")
	check("tag=官网&tag=待办", "工作/C.md")
	check("tag=项目&tag=待办&q=预算", "工作/A.md")
	check("tag=WENOTE&tag=wenote&q=日记", "日记/B.md")
	check("tag=项目&q=资料", "")
	check("tag=项目/官网", "")
	var exact []store.NoteHit
	get("/search?tag=项目", &exact)
	if len(exact) != 3 {
		t.Fatal(exact)
	}
	extra, err := repo.WriteFile(ctx, u.ID, v.ID, "", "create_file", "", store.FileWrite{Path: "新建.md", Content: []byte("#travel #Travel #TRAVEL")})
	if err != nil {
		t.Fatal(err)
	}
	get("/tags?view=list", &list)
	for _, n := range list {
		if n.Key == "travel" && (n.Name != "TRAVEL" || n.Count != 1) {
			t.Error("display spelling", n)
		}
	}
	check("tag=travel", "新建.md")
	originalVersion := extra.Version
	write := func(op string, in store.FileWrite) {
		t.Helper()
		in.BaseVersion = extra.Version
		extra, err = repo.WriteFile(ctx, u.ID, v.ID, extra.FileID, op, "", in)
		if err != nil {
			t.Fatal(err)
		}
	}
	write("move_file", store.FileWrite{Path: "旅行.md"})
	check("tag=travel", "旅行.md")
	write("delete_file", store.FileWrite{})
	check("tag=travel", "")
	write("restore_file", store.FileWrite{})
	check("tag=travel", "旅行.md")
	write("update_file_content", store.FileWrite{Content: []byte("#探索")})
	check("tag=travel", "")
	write("update_file_content", store.FileWrite{SourceVersion: originalVersion})
	check("tag=travel", "旅行.md")
	write("delete_file", store.FileWrite{})
	if _, err = db.Exec(`UPDATE users SET email_verified_at=created_at WHERE id=?`, u.ID); err != nil {
		t.Fatal(err)
	}
	lock := requestJSON(t, mux, "POST", base+"/reading-password", token, map[string]string{"action": "protect", "path": "工作/", "new_password": "tags password"})
	if lock.Code != 200 {
		t.Fatal(lock.Body.String())
	}
	check("tag=项目", "日记/B.md")
	get("/tags?view=list", &list)
	for _, n := range list {
		if n.Count != 1 || strings.HasPrefix(n.Key, "内部") || n.Key == "待办" || strings.Contains(n.Name, "WeNote") {
			t.Fatal(list)
		}
	}
}
