use anyhow::{bail, Context, Result};
use fs2::FileExt;
use std::{
    fs::{File, OpenOptions},
    io,
    path::Path,
    thread,
    time::{Duration, Instant},
};

fn open(path: &Path, create: bool) -> io::Result<File> {
    OpenOptions::new()
        .read(true)
        .write(true)
        .create(create)
        .truncate(false)
        .open(path)
}

// Existing clients, migrations and structural edits take `lock` exclusively. New saves
// and syncs share it, then serialize either a whole sync or a local disk transaction.
pub fn begin_sync(dir: &Path) -> Result<(File, File)> {
    let vault = open(&dir.join("lock"), true)?;
    FileExt::try_lock_shared(&vault).context("笔记库正在使用")?;
    let worker = open(&dir.join("sync.lock"), true)?;
    FileExt::try_lock_exclusive(&worker).context("另一个同步任务正在运行")?;
    Ok((vault, worker))
}

pub fn content(dir: &Path) -> Result<File> {
    let file = open(&dir.join("content.lock"), true)?;
    FileExt::lock_exclusive(&file)?;
    Ok(file)
}

pub fn begin_save(dir: &Path) -> Result<(File, File)> {
    let deadline = Instant::now() + Duration::from_secs(5);
    let vault = open(&dir.join("lock"), false).context("无法打开笔记库锁文件")?;
    wait_until(deadline, || FileExt::try_lock_shared(&vault))?;
    let content = open(&dir.join("content.lock"), true)?;
    wait_until(deadline, || FileExt::try_lock_exclusive(&content))?;
    Ok((vault, content))
}

fn wait_until(deadline: Instant, acquire: impl Fn() -> io::Result<()>) -> Result<()> {
    loop {
        match acquire() {
            Ok(()) => return Ok(()),
            Err(e) if e.raw_os_error() == fs2::lock_contended_error().raw_os_error() => (),
            Err(e) => return Err(e).context("无法锁定笔记库以保存修改"),
        }
        let remaining = deadline.saturating_duration_since(Instant::now());
        if remaining.is_zero() {
            bail!("笔记库正在同步，修改尚未保存。请保留当前编辑，等同步结束后再保存。")
        }
        thread::sleep(remaining.min(Duration::from_millis(50)));
    }
}
