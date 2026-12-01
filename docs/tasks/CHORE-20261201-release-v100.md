# WeNote v1.0.0 全平台发布

用户要求“发布 release 1.0.0 设置最小登录版本为1.0.0，打全平台包”。

2026-12-01 从本地 `main@8c84131` 建立 `codex/chore-release-v100-20261201`，worktree 为 `/Users/weifei/.codex/worktrees/release-v100/we-note`。已登记 PLANNED，按发布要求进入 IN_PROGRESS，在任务分支验收。

## 验收条件

- GitHub Release 标签 v1.0.0 提供 Windows x64、macOS Universal、Linux x64、Android ARM64、iPhone ARM64 五个与标签同版本的客户端。iPhone 沿用未签名分发方式。
- 服务端镜像含 Web，支持 linux/amd64、linux/arm64。默认最低客户端版本固定为 1.0.0。无版本与旧版本登录收到 426、升级入口，1.0.0 正常登录。
- 使用 v0.1.8 写入的 SQLite 和 Blob 演练原会话读取、拒绝写入、合法修改及重启恢复。在任务实例验证网页登录提示，在 CI 对正式镜像验证门槛。

## 升级及回滚

自 v0.1.8 起包含新建文件夹、移动端系统栏主题、账号助手配置加密存储与版本门禁。服务端启动时初始化新增表，复用已有数据库和 Blob。升级前停写，备份整个数据卷（含 SQLite、Blob、settings.key）和外部对象存储。先获取新版客户端，部署 v1.0.0 镜像，检查健康、登录、已有笔记和一次读写。回退前单独保留升级后的数据，再用 v0.1.8 镜像挂载升级前的备份副本。

## 候选版验证

- 红阶段 `python3 tests/release/check-web.py ReleaseWebTest.test_release_login_floor_and_iphone_package` 断言失败，基线镜像缺少默认门槛。修改后 `python3 tests/release/check-web.py` 六项通过。
- `go test ./...`（services/api）、`cargo metadata --locked --no-deps --format-version 1` 及工作流和 Compose YAML 解析均退出 0。
- 用 `git archive v0.1.8 services/api` 编译旧 API，再以 `python3 tests/release/client-upgrade.py dist/previous-api dist/local/wenote-api` 验证历史账号登录、会话、笔记与重启后读取，退出 0。
- `VITE_WENOTE_CLIENT_VERSION=1.0.0 WENOTE_SERVER_VERSION=1.0.0 WENOTE_MIN_CLIENT_VERSION=1.0.0 WENOTE_UPGRADE_URL=https://github.com/invokerw/we-note/releases/tag/v1.0.0 ./scripts/local.py start --port 18190` 通过。独立实例 http://localhost:18190，PID 21358。数据与初始管理令牌在 `services/api/data/`，日志 `dist/local/server.log`，停止命令 `./scripts/local.py stop`。
- `python3 tests/release/check-login.py http://127.0.0.1:18190 1.0.0` 与 `WENOTE_TEST_ORIGIN=http://localhost:18190 node apps/web/tests/client-upgrade.mjs` 退出 0，验证无版本、旧版本和新版的边界，Chrome 升级提示、下载入口与刷新恢复。
- 自审发现 main 上独立 iOS 工作流仅上传 Actions 工件，调整为 Release 调用该工作流，检查包内版本并随其他客户端发布。Compose 示例保留显式覆盖，默认门槛与发布镜像一致。发布说明见 `docs/releases/v1.0.0.md`。

## 发布交付

2026-12-01 15:18（上海时间）公开发布 `v1.0.0`，发布及受测提交 `52cce25`，状态 DELIVERED，待任务分支验收。

- [GitHub Release](https://github.com/invokerw/we-note/releases/tag/v1.0.0) 已公开五个安装包。`gh release download v1.0.0` 下载到任务 worktree 的 `dist/v1.0.0/`，逐件核对字节数与 GitHub 登记的 SHA-256，全部一致。Android APK 已签名，iPhone IPA 未签名，包内版本为 1.0.0。
- [发布工作流](https://github.com/invokerw/we-note/actions/runs/46595385093) 七项成功。`ghcr.io/invokerw/we-note:v1.0.0` 的索引摘要为 `sha256:3702c731c9f3e3e240ed0506f1606914bb62612f753922c03775a4fb01ee825f`。已复核公开索引含 linux/amd64 和 linux/arm64，CI 在两个架构启动正式镜像并通过首页、健康端点与最低版本检查。
- [桌面与 Web 验收](https://github.com/invokerw/we-note/actions/runs/46595384930) 在 Windows、macOS、Ubuntu 均通过。本地可在 http://localhost:18190 验收，原任务 worktree 保留至确认。
