package store

import (
	"cmp"
	"context"
	"errors"
	"net/url"
	"slices"
	"strconv"
	"strings"
)

// Published as an immutable snapshot. Earlier site origins are used only to
// recognize existing attachment references, never to generate new links.
type publicOrigins struct {
	deployment string
	override   string
	known      []string
}

func (o *publicOrigins) withOverride(value string) *publicOrigins {
	next := *o
	next.override = value
	if value != "" && !slices.Contains(next.known, value) {
		next.known = append(slices.Clone(next.known), value)
	}
	return &next
}

func NormalizePublicOrigin(raw string) (string, error) {
	raw = strings.TrimSpace(raw)
	u, err := url.Parse(raw)
	if err != nil || u.Hostname() == "" || u.User != nil || strings.ContainsAny(raw, "?#") || strings.Trim(u.EscapedPath(), "/") != "" {
		return "", errors.New("invalid public URL")
	}
	if port := u.Port(); port != "" {
		value, err := strconv.ParseUint(port, 10, 16)
		if err != nil || value == 0 {
			return "", errors.New("invalid public URL port")
		}
	}
	local := u.Hostname() == "localhost" || u.Hostname() == "127.0.0.1" || u.Hostname() == "::1"
	if u.Scheme != "https" && !(local && u.Scheme == "http") {
		return "", errors.New("public URL requires HTTPS or a loopback HTTP origin")
	}
	u.Path, u.RawPath = "", ""
	return u.String(), nil
}

// Load the site configuration at startup or after restoring a backup.
func (r *Repository) SetPublicBase(ctx context.Context, raw string) error {
	deployment, err := NormalizePublicOrigin(raw)
	if err != nil {
		return err
	}
	override, err := r.Setting(ctx, "public_url")
	if err != nil && !errors.Is(err, ErrNotFound) {
		return err
	}
	_, err = r.db.ExecContext(ctx, `INSERT OR IGNORE INTO system_settings(key,value,updated_at) VALUES(?,?,CURRENT_TIMESTAMP)`, "public_origin:"+deployment, deployment)
	if err != nil {
		return err
	}
	known, err := stringList(ctx, r.db.DB, `SELECT value FROM system_settings WHERE key GLOB 'public_origin:*'`)
	if err != nil {
		return err
	}
	origins := publicOrigins{deployment: deployment, known: known}
	r.origins.Store(origins.withOverride(override))
	return nil
}

func (r *Repository) PublicBase() string {
	origins := r.origins.Load()
	return cmp.Or(origins.override, origins.deployment)
}

func (r *Repository) assetPath(ref string) (string, bool) {
	for _, origin := range r.origins.Load().known {
		if path, ok := strings.CutPrefix(ref, origin+"/assets/"); ok {
			return path, true
		}
	}
	return "", false
}
