use anyhow::{ensure, Context, Result};
use reqwest::Method;
use serde_json::{json, Value};
use std::fs;
use uuid::Uuid;
use wenote_sync::{notebook::Notebook, synchronize, Api};

#[test]
#[ignore = "requires a disposable WENOTE_TEST_ORIGIN"]
fn desktop_keeps_private_open_during_mcp_transfer() -> Result<()> {
    let origin = std::env::var("WENOTE_TEST_ORIGIN")?;
    let email = format!("{}@example.invalid", Uuid::new_v4());
    let password = Uuid::new_v4().to_string();
    Api::new(&origin, "")?.json(
        Method::POST,
        "/api/v1/auth/register",
        Some(json!({"email":email,"password":password})),
        None,
    )?;
    let session = Api::login(&origin, &email, &password)?;
    let api = Api::new(&origin, &session)?;
    let create = |name: &str| -> Result<String> {
        Ok(api.json(
            Method::POST,
            "/api/v1/vaults",
            Some(json!({"name":name})),
            None,
        )?["id"]
            .as_str()
            .context("vault id")?
            .to_owned())
    };
    let private = create("private")?;
    let job = create("Job")?;
    let tmp = tempfile::tempdir()?;
    let state = tmp.path().join("state");
    let sync = |vault: &str| {
        let root = tmp.path().join(vault);
        fs::create_dir_all(&root)?;
        synchronize(&origin, &session, vault, &root, &state.join(vault))
    };
    sync(&private)?;
    let open_notebook = Notebook::open(&state, &private)?;
    let name = "机器人profile.mind.json";
    let native = br#"{ "nodeData":{"id":"root","topic":"robot"}, "direction":2, "arrows":[] }"#;
    let source = tmp.path().join(&job).join("Betta");
    fs::create_dir_all(&source)?;
    fs::write(source.join(name), native)?;
    sync(&job)?;
    let grant = api.profile(
        "createMcpConnection",
        Some(json!({"name":"native QA","vaults":[{"vault_id":job}]})),
    )?;
    let mcp = Api::new(&origin, grant["token"].as_str().context("MCP token")?)?;
    api.profile("updateMcpConnection", Some(json!({"id":grant["connection"]["id"],"can_create":true,"vaults":[{"vault_id":job,"write":true}]})))?;
    let tools = mcp.profile(
        "mcpRequest",
        Some(json!({"jsonrpc":"2.0","id":1,"method":"tools/list"})),
    )?;
    assert_eq!(
        tools["result"]["tools"].as_array().context("tools")?.len(),
        16
    );
    assert!(mcp
        .profile(
            "mcpRequest",
            Some(json!({"jsonrpc":"2.0", "method":"notifications/initialized"}))
        )?
        .is_null());
    let call = |name: &str, args: Value| -> Result<Value> {
        let rpc = mcp.json(Method::POST, "/mcp", Some(json!({"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":name,"arguments":args}})), None)?;
        ensure!(rpc["result"]["isError"] == false, "tool error {rpc}");
        Ok(rpc["result"]["structuredContent"].clone())
    };
    assert_eq!(
        call("list_vaults", json!({}))?["vaults"][0]["vault_id"],
        job
    );
    let created = call("create_vault", json!({"name":"Betta","operation_id":"new"}))?;
    let target = created["vault_id"].as_str().context("created vault")?;
    let args = json!({"source_vault_id":job,"target_vault_id":target,"paths":["Betta"],"mode":"contents","operation_id":"move"});
    call("transfer_entries", args)?;
    let receipt = call("get_operation", json!({"operation_id":"move"}))?;
    assert_eq!(receipt["target_synced"], true);
    assert_eq!(receipt["source_trashed"], true);
    sync(target)?;
    sync(&job)?;
    assert_eq!(fs::read(tmp.path().join(target).join(name))?, native);
    assert!(!source.join(name).exists());
    assert!(open_notebook.files()?.is_empty());
    api.profile(
        "revokeMcpConnection",
        Some(json!({"id":grant["connection"]["id"]})),
    )?;
    Ok(())
}
