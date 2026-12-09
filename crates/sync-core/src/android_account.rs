use crate::{identifier, synchronize_while, Api, Report};
use anyhow::{ensure, Context, Result};
use serde::{Deserialize, Serialize};
use std::{collections::BTreeMap, fs, path::Path, sync::Mutex};

// The Android scheduler can run in the same process as the foreground WebView.
static ACCOUNT_SYNC: Mutex<()> = Mutex::new(());

#[derive(Deserialize, Serialize)]
pub struct Vault {
    pub id: String,
    pub name: String,
}

#[derive(Serialize)]
pub struct AccountReport {
    pub vaults: Vec<Vault>,
    pub paused: Vec<String>,
    pub reports: BTreeMap<String, Report>,
    pub errors: BTreeMap<String, String>,
}

pub fn sync_account(
    origin: &str,
    token: &str,
    data: &Path,
    active: impl Fn() -> bool,
) -> Result<AccountReport> {
    let _guard = ACCOUNT_SYNC.lock().unwrap_or_else(|e| e.into_inner());
    ensure!(active(), "同步任务已停止");
    let _activity = crate::cleanup::activity(data)?;
    let response = Api::new(origin, token)?.vaults()?;
    if let (Some(id), Some(email)) = (
        response["account"]["id"].as_str(),
        response["account"]["email"].as_str(),
    ) {
        let origin = reqwest::Url::parse(origin)?.origin().ascii_serialization();
        let owner = crate::digest(format!("{origin}\0{id}").as_bytes());
        crate::cleanup::remember_account(data, &owner[7..], email, &origin, &response["vaults"])?;
    }
    let vaults: Vec<Vault> =
        serde_json::from_value(response["vaults"].clone()).context("读取账号笔记库列表")?;
    let mut paused = Vec::new();
    let mut reports = BTreeMap::new();
    let mut errors = BTreeMap::new();
    for vault in &vaults {
        ensure!(active(), "同步任务已停止");
        identifier(&vault.id)?;
        if crate::cleanup::paused(&data.join(&vault.id))? {
            paused.push(vault.id.clone());
            continue;
        }
        let root = data.join("notebooks").join(&vault.id);
        let result = fs::create_dir_all(&root)
            .context("创建本地笔记目录")
            .and_then(|()| {
                synchronize_while(
                    origin,
                    token,
                    &vault.id,
                    &root,
                    &data.join(&vault.id),
                    &active,
                )
            });
        match result {
            Ok(report) => {
                reports.insert(vault.id.clone(), report);
            }
            Err(error) => {
                errors.insert(vault.id.clone(), format!("{error:#}"));
            }
        }
    }
    ensure!(active(), "同步任务已停止");
    Ok(AccountReport {
        vaults,
        paused,
        reports,
        errors,
    })
}
