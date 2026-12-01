package httpapi

import (
	"context"
	_ "embed"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/netip"
	"net/url"
	"strings"
	"time"
)

const pageByteLimit = 1_500_000

//go:embed webpage_reserved.txt
var reservedPageNetworks string
var blockedPageNetworks = func() []netip.Prefix {
	var networks []netip.Prefix
	for _, entry := range strings.Fields(reservedPageNetworks) {
		networks = append(networks, netip.MustParsePrefix(entry))
	}
	return networks
}()
var publicPageV6 = netip.MustParsePrefix("2000::/3")
var errPageAddress = errors.New("只允许读取公网 HTTP 或 HTTPS 网页")

func publicPageIP(ip netip.Addr) bool {
	ip = ip.Unmap()
	if ip.Zone() != "" || (!ip.Is4() && !publicPageV6.Contains(ip)) {
		return false
	}
	for _, network := range blockedPageNetworks {
		if network.Contains(ip) {
			return false
		}
	}
	return true
}

func checkPageURL(u *url.URL) error {
	host := strings.ToLower(strings.TrimSuffix(u.Hostname(), "."))
	if u.User != nil || (u.Scheme != "https" && u.Scheme != "http") || host == "" {
		return errPageAddress
	}
	if ip, err := netip.ParseAddr(host); err == nil {
		if !publicPageIP(ip) {
			return errPageAddress
		}
	} else if !strings.Contains(host, ".") || strings.HasSuffix(host, ".localhost") || strings.HasSuffix(host, ".local") {
		return errPageAddress
	}
	return nil
}

// Dial only the checked answers, including on redirects. Keep the hostname in the request for TLS.
func dialPublicPage(ctx context.Context, network, address string) (net.Conn, error) {
	host, port, err := net.SplitHostPort(address)
	if err != nil {
		return nil, err
	}
	ips, err := net.DefaultResolver.LookupNetIP(ctx, "ip", host)
	if err != nil {
		return nil, err
	}
	for _, ip := range ips {
		if !publicPageIP(ip) {
			return nil, errPageAddress
		}
	}
	dialer := net.Dialer{Timeout: 5 * time.Second}
	for _, ip := range ips {
		var conn net.Conn
		conn, err = dialer.DialContext(ctx, network, net.JoinHostPort(ip.String(), port))
		if err == nil {
			return conn, nil
		}
	}
	if err == nil {
		err = errors.New("网页域名没有可连接的地址")
	}
	return nil, err
}

var pageHTTP = &http.Client{
	Transport: &http.Transport{DialContext: dialPublicPage, ForceAttemptHTTP2: true, DisableKeepAlives: true, MaxResponseHeaderBytes: 64 << 10},
	Timeout:   25 * time.Second,
	CheckRedirect: func(req *http.Request, previous []*http.Request) error {
		if len(previous) > 5 {
			return errors.New("网页重定向过多")
		}
		return checkPageURL(req.URL)
	},
}

type publicPage struct {
	Body        []byte `json:"body"`
	ContentType string `json:"contentType"`
	Truncated   bool   `json:"truncated"`
}

func downloadPage(ctx context.Context, client *http.Client, address, accept string) (publicPage, error) {
	var page publicPage
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, address, nil)
	if err != nil || checkPageURL(req.URL) != nil {
		return page, errPageAddress
	}
	switch accept {
	case "application/vnd.github+json", "application/vnd.github.raw+json":
	default:
		accept = "*/*"
	}
	req.Header.Set("Accept", accept)
	req.Header.Set("User-Agent", "WeNote/1.0 (webpage reader)")
	res, err := client.Do(req)
	if err != nil {
		if errors.Is(err, errPageAddress) {
			return page, errPageAddress
		}
		return page, errors.New("网页连接失败或超时")
	}
	defer res.Body.Close()
	if res.StatusCode < 200 || res.StatusCode >= 300 {
		return page, fmt.Errorf("网页返回 HTTP %d", res.StatusCode)
	}
	page.ContentType = res.Header.Get("Content-Type")
	mediaType, _, _ := strings.Cut(strings.ToLower(page.ContentType), ";")
	mediaType = strings.TrimSpace(mediaType)
	switch mediaType {
	case "text/html", "text/plain", "text/markdown", "text/x-markdown", "text/csv", "text/xml", "application/xml", "application/json":
	default:
		if !strings.HasPrefix(mediaType, "application/") || (!strings.HasSuffix(mediaType, "+json") && !strings.HasSuffix(mediaType, "+xml")) {
			return page, errors.New("网页返回的内容类型暂不支持")
		}
	}
	page.Body, err = io.ReadAll(io.LimitReader(res.Body, pageByteLimit+1))
	if err != nil {
		return page, errors.New("网页正文读取中断")
	}
	page.Truncated = len(page.Body) > pageByteLimit
	if page.Truncated {
		page.Body = page.Body[:pageByteLimit]
	}
	return page, nil
}

var pageSlots = make(chan struct{}, 16)

func (a *API) webpage(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	if _, ok := a.authenticatedUser(w, r); !ok {
		return
	}
	var input struct {
		URL    string `json:"url"`
		Accept string `json:"accept"`
	}
	if decodeJSONLimit(w, r, &input, 16<<10) != nil {
		writeError(w, 400, "INVALID_REQUEST", "网页地址无效")
		return
	}
	select {
	case pageSlots <- struct{}{}:
		defer func() { <-pageSlots }()
	default:
		writeError(w, 429, "PAGE_BUSY", "网页读取繁忙，请稍后再试")
		return
	}
	page, err := downloadPage(r.Context(), pageHTTP, input.URL, input.Accept)
	if err != nil {
		status := 502
		if errors.Is(err, errPageAddress) {
			status = 400
		}
		writeError(w, status, "PAGE_UNAVAILABLE", err.Error())
		return
	}
	writeJSON(w, 200, page)
}
