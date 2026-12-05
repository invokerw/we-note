package httpapi

import (
	"fmt"
	"net/http"
	"slices"
	"strconv"
	"strings"
)

const clientVersionHeader = "X-WeNote-Client-Version"

type ClientVersionPolicy struct {
	server, minimum, upgradeURL string
	floor, latest               [3]uint64
}

func releaseVersion(value string) ([3]uint64, error) {
	var version [3]uint64
	parts := strings.Split(value, ".")
	if len(parts) == len(version) {
		for i, part := range parts {
			n, err := strconv.ParseUint(part, 10, 64)
			if err != nil || strconv.FormatUint(n, 10) != part {
				return version, fmt.Errorf("invalid release version %q", value)
			}
			version[i] = n
		}
		return version, nil
	}
	return version, fmt.Errorf("expected major.minor.patch, got %q", value)
}

func NewClientVersionPolicy(server, minimum, upgradeURL string) (ClientVersionPolicy, error) {
	policy := ClientVersionPolicy{server: server, minimum: minimum, upgradeURL: upgradeURL}
	latest, err := releaseVersion(server)
	if err != nil {
		return policy, err
	}
	policy.latest = latest
	if minimum != "" {
		floor, err := releaseVersion(minimum)
		if err != nil {
			return policy, err
		}
		policy.floor = floor
	}
	return policy, nil
}

func (p ClientVersionPolicy) handler(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		version := r.Header.Get(clientVersionHeader)
		client, err := releaseVersion(version)
		if err == nil && slices.Compare(client[:], p.floor[:]) >= 0 {
			next.ServeHTTP(w, r)
			return
		}
		message := fmt.Sprintf("请升级至 WeNote %s 或更高版本后重连。网页版请刷新页面。", p.minimum)
		details := map[string]string{"code": "CLIENT_UPGRADE_REQUIRED", "client_version": version, "min_client_version": p.minimum, "server_version": p.server}
		if p.upgradeURL != "" {
			details["upgrade_url"] = p.upgradeURL
			message += " 下载地址：" + p.upgradeURL
		}
		details["message"] = message
		w.Header().Set("Cache-Control", "no-store")
		writeJSON(w, http.StatusUpgradeRequired, map[string]any{"error": details})
	})
}
