use crate::model::Requests;
use base64::{engine::general_purpose::STANDARD, Engine};
use ipnet::IpNet;
use reqwest::{header, redirect::Policy, Client, Url};
use serde::Serialize;
use std::{net::IpAddr, sync::LazyLock, time::Duration};
use tauri::State;

const LIMIT: usize = 1_500_000;
const BLOCKED: &str = "只允许读取公网 HTTP 或 HTTPS 网页";
static RESERVED: LazyLock<Vec<IpNet>> = LazyLock::new(|| {
    include_str!("../../../../services/api/internal/httpapi/webpage_reserved.txt")
        .split_whitespace()
        .map(|line| line.parse().expect("valid reserved prefix"))
        .collect()
});
fn public_ip(ip: IpAddr) -> bool {
    let ip = ip.to_canonical();
    if let IpAddr::V6(v6) = ip {
        if v6.segments()[0] >> 13 != 1 {
            return false;
        }
    }
    !RESERVED.iter().any(|prefix| prefix.contains(&ip))
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Page {
    content_type: String,
    body: String,
    truncated: bool,
}

async fn download(address: String, accept: String) -> Result<Page, String> {
    let mut url = Url::parse(&address).map_err(|_| BLOCKED)?;
    let accept = match accept.as_str() {
        "application/vnd.github+json" | "application/vnd.github.raw+json" => accept.as_str(),
        _ => "*/*",
    };
    for _ in 0..=5 {
        let host = url.host_str().ok_or(BLOCKED)?.trim_matches(['[', ']']);
        let name = host.trim_end_matches('.');
        if !matches!(url.scheme(), "http" | "https")
            || !url.username().is_empty()
            || url.password().is_some()
            || name.ends_with(".localhost")
            || name.ends_with(".local")
            || (!name.contains('.') && name.parse::<IpAddr>().is_err())
        {
            return Err(BLOCKED.into());
        }
        let port = url.port_or_known_default().ok_or(BLOCKED)?;
        let ips: Vec<_> = tokio::net::lookup_host((host, port))
            .await
            .map_err(|_| "网页域名解析失败")?
            .collect();
        if ips.is_empty() || ips.iter().any(|addr| !public_ip(addr.ip())) {
            return Err(BLOCKED.into());
        }
        // Pin this hop's verified DNS answers while preserving its hostname for TLS.
        let client = Client::builder()
            .no_proxy()
            .redirect(Policy::none())
            .resolve_to_addrs(host, &ips)
            .connect_timeout(Duration::from_secs(8))
            .build()
            .map_err(|_| "网页连接初始化失败")?;
        let mut res = client
            .get(url.clone())
            .header(header::ACCEPT, accept)
            .header(header::USER_AGENT, "WeNote/1.0 (webpage reader)")
            .send()
            .await
            .map_err(|_| "网页连接失败")?;
        if res.status().is_redirection() {
            let location = res
                .headers()
                .get(header::LOCATION)
                .and_then(|v| v.to_str().ok())
                .ok_or("网页重定向无效")?;
            url = url.join(location).map_err(|_| "网页重定向无效")?;
            continue;
        }
        if !res.status().is_success() {
            return Err(format!("网页返回 HTTP {}", res.status().as_u16()));
        }
        let content_type = res
            .headers()
            .get(header::CONTENT_TYPE)
            .and_then(|v| v.to_str().ok())
            .unwrap_or("")
            .to_owned();
        let mut bytes = Vec::new();
        let mut truncated = false;
        while let Some(chunk) = res.chunk().await.map_err(|_| "网页正文读取中断")? {
            let left = LIMIT - bytes.len();
            bytes.extend_from_slice(&chunk[..left.min(chunk.len())]);
            if chunk.len() > left {
                truncated = true;
                break;
            }
        }
        return Ok(Page {
            body: STANDARD.encode(bytes),
            content_type,
            truncated,
        });
    }
    Err("网页重定向过多".into())
}
#[tauri::command]
pub async fn read_webpage(
    id: String,
    url: String,
    accept: String,
    requests: State<'_, Requests>,
) -> Result<Page, String> {
    requests
        .run(id, async {
            tokio::time::timeout(Duration::from_secs(25), download(url, accept))
                .await
                .map_err(|_| "网页读取超时")?
        })
        .await
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn only_public_addresses() {
        for address in [
            "127.0.0.1",
            "::ffff:127.0.0.1",
            "169.254.169.254",
            "2001:db8::1",
            "fc00::1",
        ] {
            assert!(!public_ip(address.parse().unwrap()));
        }
        for address in ["93.184.215.14", "2606:4700::1111"] {
            assert!(public_ip(address.parse().unwrap()));
        }
    }
    #[tokio::test]
    async fn native_reader_rejects_nonpublic_destinations() {
        for address in [
            "file:///tmp/example",
            "http://127.0.0.1/test",
            "http://[::1]/",
            "https://a:b@example.org/",
        ] {
            assert!(
                matches!(download(address.into(),String::new()).await,Err(ref e) if e==BLOCKED)
            );
        }
    }
    #[tokio::test]
    #[ignore = "requires internet connectivity"]
    async fn read_real_public_document() {
        let page = download(
            "https://www.rfc-editor.org/rfc/rfc9110.txt".into(),
            "*/*".into(),
        )
        .await
        .unwrap();
        let body = STANDARD.decode(page.body).unwrap();
        assert!(String::from_utf8_lossy(&body).contains("HTTP Semantics"));
    }
}
