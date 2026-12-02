import { multipart, multipartThreshold } from "./multipart";
import { CLIENT_VERSION, CLIENT_VERSION_HEADER } from "./clientVersion";
export type Vault = { id: string; name: string };
export type Note = {
  file_id: string;
  path: string;
  format: string;
  updated_at?: string;
  current_content_size?: number;
  current_version_id: string;
  current_content_hash?: string;
};
export type Version = {
  version_id: string;
  created_at: string;
  vault_revision: number;
};
type Session = {
  access_token: string;
  refresh_token: string;
  expires_at: string;
};
export function rememberSession(s: Session) {
  sessionStorage.setItem("wenote-session", s.access_token);
  sessionStorage.setItem(
    "wenote-renewal",
    JSON.stringify({
      refresh_token: s.refresh_token,
      expires_at: s.expires_at,
    }),
  );
}
let pending: Promise<string> | undefined;
export async function accessToken(original: string) {
  const info = JSON.parse(sessionStorage.getItem("wenote-renewal") || "null");
  if (!info || Date.parse(info.expires_at) > Date.now() + 60000)
    return sessionStorage.getItem("wenote-session") || original;
  if (!pending)
    pending = (async () => {
      const response = await fetch("/api/v1/auth/refresh", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          [CLIENT_VERSION_HEADER]: CLIENT_VERSION,
        },
        body: JSON.stringify({ refresh_token: info.refresh_token }),
      });
      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        throw requestError(response.status, error, "会话已过期，请重新登录");
      }
      const next = await response.json();
      rememberSession(next);
      return next.access_token as string;
    })().finally(() => {
      pending = undefined;
    });
  return pending;
}
export const upgradeEvent = "wenote-client-upgrade-required";
export type UpgradeNotice = { required?: boolean; version?: string; current?: string; url?: string };

type ErrorResponse = {
  code?: string;
  message?: string;
  error?: {
    code?: string;
    message?: string;
    client_version?: string;
    min_client_version?: string;
    server_version?: string;
    upgrade_url?: string;
  };
};
function requestError(status: number, details: ErrorResponse, fallback?: string) {
  const code = details?.error?.code || details?.code;
  let message =
    code === "FILE_VERSION_CONFLICT"
      ? "文件已有新版本。请保留当前草稿，查看新版本后再保存。"
      : (code !== "CLIENT_UPGRADE_REQUIRED" && fallback) || details?.error?.message || details?.message || `请求失败 (${status})`;
  if (code === "CLIENT_UPGRADE_REQUIRED") {
    const minimum = details?.error?.min_client_version;
    const upgradeURL = details?.error?.upgrade_url;
    if (minimum && !message.includes(minimum)) message += `（最低支持版本：${minimum}）`;
    if (upgradeURL && !message.includes(upgradeURL)) message += ` 下载地址：${upgradeURL}`;
    window.dispatchEvent(new CustomEvent<UpgradeNotice>(upgradeEvent, { detail: { required: true, version: minimum, current: CLIENT_VERSION, url: upgradeURL } }));
  }
  return Object.assign(new Error(message), {
    code,
    status,
    clientVersion: details?.error?.client_version,
    minClientVersion: details?.error?.min_client_version,
    serverVersion: details?.error?.server_version,
    upgradeURL: details?.error?.upgrade_url,
  });
}
export async function request(
  token: string,
  path: string,
  method = "GET",
  body?: unknown,
  extraHeaders: Record<string, string> = {},
  signal?: AbortSignal,
) {
  const headers: Record<string, string> = {
    [CLIENT_VERSION_HEADER]: CLIENT_VERSION,
  };
  if (token) headers.Authorization = "Bearer " + (await accessToken(token));
  const raw = body instanceof Blob;
  if (body !== undefined && !raw) headers["Content-Type"] = "application/json";
  if (method !== "GET") headers["Idempotency-Key"] = crypto.randomUUID();
  const response = await fetch(path, {
    method,
    headers: { ...headers, ...extraHeaders },
    signal,
    body: body === undefined ? undefined : raw ? body : JSON.stringify(body),
  });
  if (!response.ok) {
    const e = await response.json().catch(() => ({}));
    throw requestError(response.status, e);
  }
  return response;
}
export function base64(data: Uint8Array) {
  let s = "";
  for (let i = 0; i < data.length; i += 8192)
    s += String.fromCharCode(...data.subarray(i, i + 8192));
  return btoa(s);
}
export const pictureTypes = "image/png,image/jpeg,image/gif,image/webp";
export function checkPicture(file: File) {
  if (!pictureTypes.split(",").includes(file.type)) throw Error("请选择 PNG、JPEG、GIF 或 WebP 图片");
}
export async function uploadAsset(
  token: string,
  vault: string,
  note: string,
  file: File,
  progress?: (message: string) => void,
) {
  checkPicture(file);
  const path = `/api/v1/vaults/${vault}/assets`;
  if (file.size >= multipartThreshold) {
    const user = await (await request(token, "/api/v1/me")).json();
    return multipart(
      file,
      [location.origin, vault, note, user.id],
      {
        create: async (meta, key) =>
          (
            await request(token, path + "/uploads", "POST", { ...meta, file_id:note }, {
              "Idempotency-Key": key,
            })
          ).json(),
        parts: async (id) =>
          (await request(token, `${path}/${id}/parts`)).json(),
        put: async (id, n, range, hash, data) => {
          await request(
            token,
            `${path}/${id}/parts/${n}`,
            "PUT",
            new Blob([data]),
            { "Content-Range": range, "X-Part-Hash": hash },
          );
        },
        assemble: async (id) => {
          await request(token, `${path}/${id}/assemble`, "POST");
        },
      },
      progress,
    );
  }
  const data = await file.arrayBuffer();
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
  const hash =
    "sha256:" +
    Array.from(digest, (b) => b.toString(16).padStart(2, "0")).join("");
  const asset = await (
    await request(token, path + "/uploads", "POST", {
      file_id: note,
      name: file.name,
      media_type: file.type || "application/octet-stream",
      content_hash: hash,
      content_size: file.size,
    })
  ).json();
  await request(token, path + "/" + asset.asset_id + "/complete", "POST", file);
  return asset.canonical_url as string;
}
