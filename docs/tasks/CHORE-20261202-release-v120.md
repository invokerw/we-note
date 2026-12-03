# WeNote v1.2.0 发布

用户要求「push当前代码并打新的release吧」。主线 `ef6826e`，上个正式版 `v1.1.0`，发布分支 `codex/chore-release-v120-20261202`，工作区 `/private/tmp/we-note-CHORE-20261202-release-v120`。

发布设备与同步设置、Android 账号全库同步、客户端升级弹窗和 CI 缓存变更。沿用上版五平台构建和 1.1.0 客户端门槛。升级、验证与回滚步骤见[发布说明](../releases/v1.2.0.md)。验收条件为旧版数据升级演练通过、构建的五个平台附件公开可用、双架构服务端镜像通过启动及登录门槛检查。

`python3 tests/release/check-web.py` 六项通过。以 v1.1.0 工作区的旧服务和本分支新编译的服务运行 `tests/release/client-upgrade.py` 退出 0，原会话可读旧笔记，低版本写入及同步收到 426，支持版本修改的内容在重启后保留。`cargo metadata --locked --no-deps --format-version 1` 和 `git diff --cached --check` 均退出 0。

2026-12-03 清理了临时目录已消失的 worktree 登记。提交 `03b7a2d` 可由发布标签 `v1.2.0` 和本地任务分支取回。
