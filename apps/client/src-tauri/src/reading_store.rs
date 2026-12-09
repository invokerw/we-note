#[cfg(not(windows))]
use anyhow::Context;
use anyhow::Result;
use wenote_sync::reading::VerifierStore;
pub struct SystemStore<'a> {
    #[cfg(target_os = "android")]
    app: &'a tauri::AppHandle,
    #[cfg(any(target_os = "macos", target_os = "ios"))]
    service: String,
    #[cfg(not(target_os = "android"))]
    marker: std::marker::PhantomData<&'a ()>,
}
impl<'a> SystemStore<'a> {
    pub fn new(_app: &'a tauri::AppHandle) -> Self {
        Self {
            #[cfg(target_os = "android")]
            app: _app,
            #[cfg(any(target_os = "macos", target_os = "ios"))]
            service: if crate::storage::is_local_test(_app) {
                format!("{}.reading-password", _app.config().identifier)
            } else {
                SERVICE.into()
            },
            #[cfg(not(target_os = "android"))]
            marker: std::marker::PhantomData,
        }
    }
}
#[cfg(not(target_os = "android"))]
const SERVICE: &str = "com.wenote.reading-password";
#[cfg(any(target_os = "macos", target_os = "ios"))]
impl VerifierStore for SystemStore<'_> {
    fn get(&self, key: &str) -> Result<Vec<u8>> {
        security_framework::passwords::get_generic_password(&self.service, key)
            .context("请联网解锁")
    }
    fn set(&self, key: &str, v: &[u8]) -> Result<()> {
        security_framework::passwords::set_generic_password(&self.service, key, v)
            .context("系统钥匙串不可用")
    }
}
#[cfg(target_os = "android")]
impl VerifierStore for SystemStore<'_> {
    fn get(&self, key: &str) -> Result<Vec<u8>> {
        use base64::{engine::general_purpose::STANDARD, Engine};
        use tauri::{plugin::PluginHandle, Manager, Wry};
        let response: serde_json::Value = self
            .app
            .state::<PluginHandle<Wry>>()
            .run_mobile_plugin("readingVerifier", serde_json::json!({"key":key}))?;
        Ok(STANDARD.decode(response["value"].as_str().context("请联网解锁")?)?)
    }
    fn set(&self, key: &str, v: &[u8]) -> Result<()> {
        use base64::{engine::general_purpose::STANDARD, Engine};
        use tauri::{plugin::PluginHandle, Manager, Wry};
        let _: serde_json::Value = self.app.state::<PluginHandle<Wry>>().run_mobile_plugin(
            "readingVerifier",
            serde_json::json!({"key":key,"value":STANDARD.encode(v)}),
        )?;
        Ok(())
    }
}
#[cfg(windows)]
impl VerifierStore for SystemStore<'_> {
    fn get(&self, key: &str) -> Result<Vec<u8>> {
        use windows_sys::Win32::Security::Credentials::*;
        let target: Vec<_> = format!("{SERVICE}/{key}\0").encode_utf16().collect();
        let mut p = std::ptr::null_mut();
        unsafe {
            if CredReadW(target.as_ptr(), CRED_TYPE_GENERIC, 0, &mut p) == 0 {
                return Err(std::io::Error::last_os_error().into());
            }
            let v =
                std::slice::from_raw_parts((*p).CredentialBlob, (*p).CredentialBlobSize as usize)
                    .to_vec();
            CredFree(p.cast());
            Ok(v)
        }
    }
    fn set(&self, key: &str, v: &[u8]) -> Result<()> {
        use windows_sys::Win32::Security::Credentials::*;
        let mut target: Vec<_> = format!("{SERVICE}/{key}\0").encode_utf16().collect();
        let credential = CREDENTIALW {
            Type: CRED_TYPE_GENERIC,
            TargetName: target.as_mut_ptr(),
            Persist: CRED_PERSIST_LOCAL_MACHINE,
            CredentialBlob: v.as_ptr().cast_mut(),
            CredentialBlobSize: v.len() as u32,
            ..Default::default()
        };
        if unsafe { CredWriteW(&credential, 0) } == 0 {
            return Err(std::io::Error::last_os_error().into());
        }
        Ok(())
    }
}
#[cfg(not(any(target_os = "macos", target_os = "ios", target_os = "android", windows)))]
impl VerifierStore for SystemStore<'_> {
    fn get(&self, key: &str) -> Result<Vec<u8>> {
        use base64::{engine::general_purpose::STANDARD, Engine};
        let out = std::process::Command::new("secret-tool")
            .args(["lookup", "service", SERVICE, "key", key])
            .output()?;
        anyhow::ensure!(out.status.success(), "请联网解锁");
        Ok(STANDARD.decode(std::str::from_utf8(&out.stdout)?.trim())?)
    }
    fn set(&self, key: &str, v: &[u8]) -> Result<()> {
        use base64::{engine::general_purpose::STANDARD, Engine};
        use std::{
            io::Write,
            process::{Command, Stdio},
        };
        let mut c = Command::new("secret-tool")
            .args([
                "store",
                "--label=WeNote 阅读密码",
                "service",
                SERVICE,
                "key",
                key,
            ])
            .stdin(Stdio::piped())
            .spawn()?;
        c.stdin
            .take()
            .context("密钥存储不可用")?
            .write_all(STANDARD.encode(v).as_bytes())?;
        anyhow::ensure!(c.wait()?.success(), "密钥存储不可用");
        Ok(())
    }
}

#[cfg(not(target_os = "android"))]
impl SystemStore<'_> {
    pub fn clear(&self) -> Result<()> {
        #[cfg(any(target_os = "macos", target_os = "ios"))]
        {
            use security_framework::item::{ItemClass, ItemSearchOptions};
            match ItemSearchOptions::new()
                .class(ItemClass::generic_password())
                .service(&self.service)
                .delete()
            {
                Ok(()) => Ok(()),
                Err(e) if e.code() == -25300 => Ok(()),
                Err(e) => Err(e.into()),
            }
        }
        #[cfg(windows)]
        {
            use windows_sys::Win32::Foundation::ERROR_NOT_FOUND;
            use windows_sys::Win32::Security::Credentials::*;
            let filter: Vec<_> = format!("{SERVICE}/*\0").encode_utf16().collect();
            let mut count = 0;
            let mut entries = std::ptr::null_mut();
            unsafe {
                if CredEnumerateW(filter.as_ptr(), 0, &mut count, &mut entries) == 0 {
                    let e = std::io::Error::last_os_error();
                    if e.raw_os_error() == Some(ERROR_NOT_FOUND as i32) {
                        return Ok(());
                    }
                    return Err(e.into());
                }
                let mut result = Ok(());
                for c in std::slice::from_raw_parts(entries, count as usize) {
                    let c = &**c;
                    if CredDeleteW(c.TargetName, c.Type, 0) == 0 {
                        result = Err(std::io::Error::last_os_error().into());
                        break;
                    }
                }
                CredFree(entries.cast());
                result
            }
        }
        #[cfg(not(any(target_os = "macos", target_os = "ios", windows)))]
        {
            match std::process::Command::new("secret-tool")
                .args(["clear", "service", SERVICE])
                .output()
            {
                Ok(r)
                    if r.status.success()
                        || (r.status.code() == Some(1) && r.stderr.is_empty()) =>
                {
                    Ok(())
                }
                Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
                Ok(_) => anyhow::bail!("系统密钥环不可用"),
                Err(e) => Err(e.into()),
            }
        }
    }
}
