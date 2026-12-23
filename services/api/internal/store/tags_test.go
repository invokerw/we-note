package store

import (
	"encoding/json"
	"os"
	"slices"
	"testing"
)

func TestNoteTags(t *testing.T) {
	raw, err := os.ReadFile("../../../../testdata/note-tags.json")
	if err != nil {
		t.Fatal(err)
	}
	var cases []struct {
		Source string
		Tags   []string
	}
	if err = json.Unmarshal(raw, &cases); err != nil {
		t.Fatal(err)
	}
	for i, c := range cases {
		if got := metadata([]byte(c.Source)).Tags; !slices.Equal(got, c.Tags) {
			t.Errorf("case %d: %q want %q", i, got, c.Tags)
		}
	}
}
