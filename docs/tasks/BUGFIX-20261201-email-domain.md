# Compose 部署账号邮件的域名

- 用户报告「发送邮件中的域名还是local host，这个是个bug」，补充部署方式为 Docker Compose。
- 任务 `BUGFIX-20261201-email-domain`，类型 `bugfix`，影响端 server。基线 `main` / `8c84131`，分支 `codex/bugfix-email-domain-20261201`，worktree `/Users/weifei/code/we-note-BUGFIX-20261201-email-domain`，在任务分支验收。
- 复现方式：按旧 README 只填写镜像版本，Compose 会传入 `-public-url http://localhost:8080`，账号邮件链接指向收件人自己的设备。
- 初始方案（已由下方 GM 需求取代）：示例配置对缺失或空站点地址给出部署错误；显式指定 HTTPS 站点后，验证、邀请和重置密码邮件使用该源站；本机试用可以显式填写回环地址。
- 以正式版本 v1.0.0 为兼容性基线，保留其 `-public-url` 参数、数据卷及已有客户端版本策略。升级只需设定 `.env` 并重新创建服务；回滚可还原旧 Compose 文件和镜像版本，保留同一数据卷。此配置变更无需迁移 SQLite 或附件。
- 2026-12-01 登记为 `PLANNED`，同日转 `IN_PROGRESS`。计划先对 Compose 配置运行失败测试，随后验证实际账号邮件，在任务 worktree 提供独立验收实例。

## 2026-12-01 需求修订

用户补充「这个能否加到gm中呢。gm可以修改」。当前验收改为 GM → 系统设置 → 邮件链接地址，复用现有 Ant Design 表单和主题。仅管理员可修改，保存后对所有新账号邮件即时生效并持久化，清空恢复部署默认值。部署地址可选，原计划要求 Compose 必填会阻碍在 GM 里完成设置，撤回该要求。无效输入应提示且保留原值。旧客户端不传新字段时保留已有配置，已有实例直接使用原来的默认值。配置保存在既有设置表中，升级无需迁移，回滚后旧版继续使用启动参数。影响端扩展为 server / web。

## 回归与自审

- 红阶段：`go test ./internal/httpapi -run '^TestAdminMailLinkOrigin$'` 退出 1，旧设置接口缺少邮件地址及默认值。`node apps/web/tests/gm.mjs` 退出 1，设置页找不到「邮件链接地址」。
- 绿阶段：在 `services/api` 运行 `go test ./...` 退出 0。覆盖无配置的旧库、保存、规范化、旧表单省略字段、拒绝无效地址及清空。设置与其他 GM 字段在同一 SQLite 事务提交。
- 在 worktree 运行 `npm ci --prefix apps/web`、`npm run build --prefix apps/web`、`node apps/web/tests/gm.mjs` 均退出 0。浏览器从 GM 设置保存自定义 HTTPS 源站，在本机测试 SMTP 中验证真实邀请（含重发）、验证及重置邮件，随后使用其令牌完成账号操作。测试在本机 API 和 Chrome 上运行，线上 Compose 容器及公网邮件投递待部署验证。
- 独立实例保存设置，运行 `./scripts/local.py stop`、`./scripts/local.py start --port 19281` 后再次登录读回同一地址，再清空并验证部署默认值。由 GM 的 `AdminUI.tsx` 主题提供 `Form.Item`、`Input`，390 / 1280 像素下分别模拟浅色和深色，字段可聚焦、页面无横向溢出。此变更只涉及 GM 网页。
- 自审检查七处发信入口共用发送时的配置，异机恢复与 SMTP 一起清除旧主机的邮件链接配置。补充端口范围、凭据、查询参数和路径的拒绝用例。`git diff --check` 及复测通过。
- 使用 v1.0.0 构建的旧二进制执行 `python3 tests/release/client-upgrade.py dist/local/previous/wenote-v1.0.0 dist/local/wenote-api` 退出 0，旧笔记、会话、版本门禁和重启后的读写通过。发布时更新含 Web 与 API 的镜像并复用原数据卷，管理员登录 GM 填写站点地址，重发邀请确认。可切回旧镜像及既有启动参数。最低客户端版本及升级提示沿用实例现有配置。

## 任务分支交付

2026-12-01 状态 `DELIVERED`，等待用户验收。验收实例由 `./scripts/local.py start --port 19281` 启动，当前 PID 33056。地址 `http://127.0.0.1:19281/gm`，账号及临时密码在 worktree 的 `dist/local/gm-login.json`。进入「系统设置 → 邮件服务」修改并保存「邮件链接地址」，切换到其他页面再回来可核对持久化值。再发邀请可验证邮件正文，需要配置自己的 SMTP 时同时保存发信设置。

服务日志 `dist/local/server.log`，数据 `services/api/data/`，网页 `apps/web/dist/`。在任务 worktree 运行 `./scripts/local.py status` 查看状态，验收结束后以 `./scripts/local.py stop` 停止。

本轮受测实现提交 `8cf9ed3`，验收分支 `codex/bugfix-email-domain-20261201`。

## 2026-12-01 第二轮验收反馈（CHANGES_REQUESTED）

用户指出应设置 `WENOTE_PUBLIC_URL` 的值，邮件读取该配置。原 worktree 基于已同步的 main 继续返工。GM 的站点设置管理公开地址，以部署值为默认，覆盖值随服务端数据持久化，清空恢复部署值。新发账号邮件、公开配置接口和新生成的附件地址使用同一有效值。验证管理员修改、刷新和重启后的效果、旧设置表单和已存笔记中的附件引用。Compose 宿主机 `.env` 仍由部署方管理。

### 第二轮验证与交付

- 红阶段 `go test ./internal/httpapi -run TestAdminPublicURL` 退出 1，旧 GM 接口只返回邮件专用字段。
- 本轮将 GM 输入移至「系统设置 → 站点设置 → 站点公开地址」。显示部署默认值，设置覆盖值保存在既有 `system_settings` 表。发信、客户端公开配置和附件共用有效源站，兼容接收旧 `-mail-url` 命令行参数。正式版 v1.0.0 可沿用其 `-public-url` 和数据卷；从此前验收分支升级时，以前专用于邮件的覆盖值不自动扩大为全站配置。回滚到旧镜像前应将期望地址填入 Compose `.env`。
- 自审复查了并发保存、重启、备份恢复与原笔记的附件依赖。使用事务提交设置后发布只读快照，保留历史站点识别旧附件引用。客户端旧表单省略此字段时保留原设置。补充重启、历史站点和外站链接回归。
- `go test ./...`、`go vet ./...`、`go test -race ./internal/store ./internal/httpapi`、`npm run build --prefix apps/web`、`node apps/web/tests/gm.mjs` 和 `git diff --check` 均退出 0。浏览器在 GM 中保存 HTTPS 域名，验证真实 SMTP 中的邀请、验证与重置链接以及 `/api/v1/config` 和新附件的 URL。390 和 1280 像素下检查浅深色设置表单均通过。
- `python3 tests/release/client-upgrade.py dist/local/previous/wenote-v1.0.0 dist/local/wenote-api` 退出 0，旧笔记和会话在升级与重启后可用。独立实例保存地址、重启读回，再清空，确认 `/api/v1/config` 恢复部署值。本轮使用本机 API 与浏览器，未更新生产 Compose 实例。
- 状态 `DELIVERED`。本轮 GM 在 `http://127.0.0.1:19281/gm`，PID 38470。账号在 `dist/local/gm-login.json`，数据、日志及启停命令同上。在「站点设置」保存后打开 `/api/v1/config` 核对生效值。

第二轮受测实现提交 `4b94304`，验收分支 `codex/bugfix-email-domain-20261201`。

## 用户验收与合并

2026-12-01 用户确认「验收完毕」，第二轮受测实现 `4b94304` 进入 `ACCEPTED`。交付分支在该提交后仅补充了验收记录。

2026-12-01 17:08（上海时间）状态 `MERGED`。本地 `main` 快进至 `775a24a`，`git merge-base --is-ancestor 4b94304 main` 验证通过。端口 19281 的验收服务已停止，任务 worktree 和本地分支已删除。
