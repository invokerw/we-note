package httpapi

import (
	"strings"
	"testing"
)

func TestQuickSearch(t *testing.T) {
	f := newMCPFixture(t)
	base := "/api/v1/vaults/" + f.private
	a := f.file(t, f.private, "项目/会议.md", []byte("---\ntags: [预算, 待办]\n---\n## 预算审批\n\n下周核对报价 LiNuX"))
	f.file(t, f.private, "项目/资料.txt", []byte("预算"))
	f.file(t, f.private, "图.mind.json", []byte(`{"nodeData":{"id":"internal","topic":"中心","children":[{"id":"c","topic":"子项","note":"报价","tags":["NodeTag",{"text":"图标签"}]}]},"summaries":[{"label":"摘要"}],"arrows":[{"label":"关系"}]}`))
	f.file(t, f.private, "bad.txt", []byte("\x00报价"))
	f.file(t, f.job, "其他.md", []byte("报价 #预算"))
	type hit struct {
		Path, Heading, Snippet string
		Body                   bool
		Tags                   []string
		Version                string `json:"version_id"`
	}
	get := func(args string) []hit {
		t.Helper()
		r := requestJSON(t, f.handler, "GET", base+"/search?view=quick&"+args, f.session, nil)
		if r.Code != 200 || !strings.Contains(r.Header().Get("Cache-Control"), "no-store") {
			t.Fatalf("%s: %d %s %s", args, r.Code, r.Header(), r.Body.String())
		}
		var hits []hit
		decodeResponse(t, r, &hits)
		return hits
	}
	if v := get("q=预算&tag=待办"); len(v) != 1 || v[0].Heading != "预算审批" || !v[0].Body || v[0].Version != a.Version || v[0].Snippet != "" {
		t.Fatalf("metadata: %+v", v)
	}
	if v := get("tag=待办&tag=预算"); len(v) != 1 || len(v[0].Tags) != 2 {
		t.Fatal(v)
	}
	if v := get("q=报价&tag=预算表"); len(v) != 0 {
		t.Fatal(v)
	}
	if v := get("q=linux&preview=" + a.FileID); len(v) != 1 || !strings.Contains(v[0].Snippet, "LiNuX") {
		t.Fatal(v)
	}
	for _, q := range []string{"图标签", "nodetag", "摘要", "关系", "子项"} {
		if v := get("q=" + q); len(v) != 1 || v[0].Path != "图.mind.json" || !v[0].Body {
			t.Fatal(q, v)
		}
	}
	if v := get("q=internal"); len(v) != 0 {
		t.Fatal(v)
	}
	if v := get("q=报价"); len(v) != 2 {
		t.Fatal(v)
	}
	if _, err := f.db.Exec(`UPDATE users SET email_verified_at=created_at WHERE id=?`, f.user); err != nil {
		t.Fatal(err)
	}
	lock := requestJSON(t, f.handler, "POST", base+"/reading-password", f.session, map[string]string{"action": "protect", "path": "项目/", "new_password": "password"})
	if lock.Code != 200 {
		t.Fatal(lock.Body.String())
	}
	for _, query := range []string{"q=预算", "q=LiNuX&preview=" + a.FileID, "tag=预算", ""} {
		if v := get(query); len(v) != 0 {
			t.Fatal(query, v)
		}
	}
}
