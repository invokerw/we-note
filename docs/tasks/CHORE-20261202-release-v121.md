# WeNote v1.2.1 补丁发布

用户要求合并并发布已通过三平台验收的草稿保护修复 `3b2d813`。主线基线 `805bb7b`，上一正式版本 `v1.2.0`。发布清单包括 Windows、macOS、Linux、Android 和 iPhone 客户端，以及双架构服务端镜像。验收检查旧版数据升级、登录门槛和可下载附件。操作步骤见[升级与回滚说明](../releases/v1.2.1.md)。

`python3 tests/release/check-web.py` 六项通过，`cargo metadata --locked --no-deps --format-version 1` 与 `git diff --cached --check` 退出 0。用 v1.2.0 和候选版二进制运行 `tests/release/client-upgrade.py` 退出 0，旧会话和笔记可读，版本门槛拒绝旧版写入，允许的编辑重启后可读。

2026-12-03 按用户要求移除本机 worktree。提交 `607d7ec` 保存在发布标签 `v1.2.1` 和本地任务分支。验收用 API 二进制已备份在 `release-v121/dist/v121-api`。[本机验收备份](../../dist/acceptance-backups/worktrees-20261203.tar.gz)
