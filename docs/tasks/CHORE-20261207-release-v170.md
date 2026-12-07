# WeNote v1.7.0 发布

> push 并打一个新的release吧

2026-12-07 从本地 `main@4fee009` 登记 `PLANNED`，按发布请求进入 `IN_PROGRESS`。类型为 `chore`，影响 Web、桌面、Android、iOS 和服务镜像。在 `codex/chore-release-v170-20261207` 分支验收，工作树为 `/Users/weifei/.codex/worktrees/chore-release-v170-20261207/we-note`。

## 发布范围和验收条件

上一正式版为 `v1.6.0`（`4186a4c`）。本地主线和远端 `main@3ab0d88` 从 `281df9d` 分叉。发布提交须包含两边的历史和功能，使用新标签 `v1.7.0`。

- 收录 Markdown 输入 `[[` 选择文件、可视化编辑器的「笔记链接」菜单、Mermaid 预览和五种新增代码块语言。[双链提示](FEAT-20261206-markdown-wikilink-picker.md) · [菜单入口](FEAT-20261207-visual-slash-wikilink-picker.md) · [图表和代码块](FEAT-20261207-markdown-mermaid-visual-editor.md)
- 保留 v1.6.0 的 Markdown 主题、工具栏、图片插入与思维导图外观。通过两边的编辑器回归和 Web、桌面前端构建。
- 对齐 Web、Rust、Tauri、iOS、API 和服务镜像的版本。从 v1.6.0 实际构建服务，使用旧账号、会话和笔记测试升级、低版本门槛、写入与重启。
- 推送受测分支和附注标签，用仓库 Release 工作流构建五平台安装包、两种架构的镜像和桌面更新清单。核对公开发布状态、下载附件、更新签名和镜像。

## 兼容性、升级和回滚

沿用 v1.6.0 的 SQLite、Blob、配置密钥、Markdown 文件和同步协议。双链写作功能使用已有 `[[路径]]`，图表使用标准 Mermaid 代码围栏。服务镜像默认最低客户端为 `1.1.0`，低于门槛或缺少版本时返回 HTTP 426 并提供发布页入口。

自托管站点停写后备份完整数据卷、外部对象存储和部署配置，再替换镜像并检查 `/healthz`、登录、旧笔记读写与重启。回滚时保全升级后写入，以 `v1.6.0` 镜像、原配置和升级前备份副本启动。演练只使用临时独立实例、回环端口和测试数据。
