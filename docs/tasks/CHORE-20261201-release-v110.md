# WeNote v1.1.0 发布

用户要求「打一个新的release版本吧」。2026-12-01 在 `main@078d913` 创建任务 `CHORE-20261201-release-v110`，分支 `codex/chore-release-v110-20261201`，worktree `/Users/weifei/code/we-note-CHORE-20261201-release-v110`。登记 PLANNED，按发布请求转为 IN_PROGRESS。

## 范围与验收

发布主线已合入的邀请邮件验证、GM 站点公开地址、Windows 路径显示、助手读取公开网页四项变更。沿用 v1.0.0 正式版发布配置和最低登录版本，准备 v1.1.0 的五平台安装包及双架构服务端镜像。在任务分支验收，检查升级演练、Go 测试、发布门槛、Actions 构建和 GitHub Release 附件。

## 升级及回滚

停写备份 v1.0.0 数据卷、部署配置及外置对象，升级镜像复用原数据，检查原会话、既有笔记读写和重启恢复，检查旧版升级提示。退回 v1.0.0 前保存新写入，以旧镜像及升级前备份副本恢复。版本说明见 `docs/releases/v1.1.0.md`。
