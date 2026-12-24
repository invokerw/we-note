package httpapi

import (
	"net/http"
	"strings"
)

func (a *API) knowledge(w http.ResponseWriter, r *http.Request) {
	if !a.canReadFiles(w, r) {
		return
	}
	vault, ctx := r.PathValue("vault_id"), r.Context()
	query := r.URL.Query()
	var data any
	var err error
	switch {
	case strings.HasSuffix(r.URL.Path, "/assets"):
		assets, e := a.repository.ListAssets(ctx, vault)
		if e != nil {
			resourceError(w, e)
			return
		}
		visible := assets[:0]
		for _, asset := range assets {
			if e = a.repository.CheckReadingAsset(ctx, asset); e == nil {
				visible = append(visible, asset)
			} else if !isReadingLock(e) {
				resourceError(w, e)
				return
			}
		}
		data = visible
	case strings.HasSuffix(r.URL.Path, "/resource-urls"):
		w.Header().Set("Cache-Control", "private, no-store")
		data, err = a.repository.NoteResourceURLs(ctx, vault, query.Get("path"))
	case strings.HasSuffix(r.URL.Path, "/search") && query.Get("view") == "quick":
		w.Header().Set("Cache-Control", "private, no-store")
		data, err = a.repository.QuickSearch(ctx, vault, query.Get("q"), query["tag"], query["preview"])
	case strings.HasSuffix(r.URL.Path, "/search") && query.Get("tag_mode") == "exact":
		w.Header().Set("Cache-Control", "private, no-store")
		data, err = a.repository.TagSearch(ctx, vault, query.Get("q"), query["tag"])
	case strings.HasSuffix(r.URL.Path, "/tags") && query.Get("view") == "list":
		w.Header().Set("Cache-Control", "private, no-store")
		data, err = a.repository.TagList(ctx, vault)
	case strings.HasSuffix(r.URL.Path, "/search"):
		data, err = a.repository.ReadingSearch(ctx, vault, query.Get("q"), query.Get("tag"))
	case strings.HasSuffix(r.URL.Path, "/tags"):
		data, err = a.repository.Tags(ctx, vault)
	default:
		if err := a.repository.CheckReadingFile(ctx, vault, query.Get("file_id")); err != nil {
			resourceError(w, err)
			return
		}
		meta, links, e := a.repository.Relations(ctx, vault, query.Get("file_id"))
		err = e
		if strings.HasSuffix(r.URL.Path, "/outline") {
			data = meta
		} else {
			data = links
		}
	}
	if err != nil {
		resourceError(w, err)
		return
	}
	writeJSON(w, 200, data)
}
