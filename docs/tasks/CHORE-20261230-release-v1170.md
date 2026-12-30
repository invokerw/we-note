# WeNote v1.17.0 正式发布

> 推动并发布新版本吧

| 项目 | 内容 |
| --- | --- |
| 任务与日期 | `CHORE-20261230-release-v1170` · `chore` · 2026-12-30 |
| 状态与验收方式 | `IN_PROGRESS` · 任务分支验收 |
| 影响端 | server / web / desktop / Android / iOS |
| 主线基线 | `main@11cdca382691d663d6ad9f71f3e242fffcdd6661` |
| 正式版基线 | `v1.16.1@b3a6da9565ff1f0da529706cdd79cc6f5dc9a8c7` |
| 分支 | `codex/chore-release-v1170-20261230` |
| 工作区 | `/Users/weifei/code/we-note/.worktrees/CHORE-20261230-release-v1170` |
| 独立服务 | 需要。任务工作区内使用 `127.0.0.1:19084`、`services/api/data/` 和 `dist/local/server.log`。 |

## 范围及验收条件

本次发布已验收的[笔记库文件树、批量整理与日记快捷入口](FEAT-20261229-workspace-tree.md)和 [Vditor 表格换行修复](FIX-20261229-vditor-table-wrap.md)。根据[发布与升级规范](../发布与升级.md)为向后兼容的新功能与可选设置递增次版本号。范围包括已验收主线推送、发布分支和标签、正式安装包、桌面更新和镜像。排除主工作区未提交的设计文档和生产部署。交付后保留发布工作区，用户验收前不合入本地 `main`。

- [x] 核实远程主线与上一版状态，确认代码来自已验收提交，更新各端版本与发布说明。
- [x] 用 v1.16.1 数据演练升级、日记偏好读写、重启、回滚、恢复和版本提示。验证文件树与表格交互，运行自动化测试和本机打包。
- [x] 验证手机分屏保存失败后重试，慢响应时等保存完成再切换笔记，重新打开核对原文。保留未保存提醒与现有产品行为。
- [ ] 复查完整差异，提交受测版本并推送附注标签，跟进跨平台工作流。
- [ ] 验证正式版、五平台安装文件、桌面更新清单及签名、双架构镜像和本机验收入口，记录结果并交付。

## 兼容性与升级计划

日记设置在原 JSON 中添加可选的 `shortcut`，可取 `day`、`month` 或 `year`，缺省时显示「今日」。旧客户端可继续更新其他设置。文件树沿用已有文件、权限和回收接口，表格换行只影响显示。数据库结构、正文、附件引用、同步协议、插件、导入包和深链格式均不变，无需迁移。镜像最低客户端 `1.1.0`。缺失版本或低于门槛应返回 HTTP 426、`CLIENT_UPGRADE_REQUIRED` 和升级链接。

1. 先保存草稿、完成同步，停写后将数据库、笔记、附件、`settings.key`、部署配置备份到数据卷之外，另存本机笔记。
2. 先将服务端和网页升级到 `ghcr.io/invokerw/we-note:v1.17.0`，检查 `/healthz`、旧库、登录、搜索、附件、日记设置与同步，再升级安装版。旧服务会拒绝对 `shortcut` 的写入。
3. 如需回退，先停写并单独保存增量，先还原客户端再还原服务端与配套网页。在隔离副本上用 `v1.16.1` 和原配置验证当前数据与升级前备份、核对增量后再切换。必要时将桌面更新指回上一份正常清单。

## 进度与验证

- 2026-12-30 `PLANNED`。`gh release list` 与 `git ls-remote origin` 在沙箱中无法联网，授权联网后退出 0。公开最新版 `v1.16.1`，远端主线 `b7cc2f9`，无同名新标签或分支。`git merge-base --is-ancestor origin/main main`、`git diff --check origin/main..main`、`git diff --exit-code 3e3c5ca main -- . ':(exclude)docs/**'` 退出 0。11 个主线提交属于已验收任务。`git worktree add` 退出 0，主工作区两份未提交文档单独记录哈希。
- 2026-12-30 `IN_PROGRESS`。macOS ARM64 已安装 Android Studio 与 Xcode 27.3。计划从任务目录执行 `./scripts/local.py start --port 19084`、Go、Rust、前端与浏览器回归、旧数据演练和三端本机打包，使用 GitHub Actions 发布并逐项核查远端成品。

### 发布前验证

- `git push origin 11cdca382691d663d6ad9f71f3e242fffcdd6661:refs/heads/main` 和 `git ls-remote origin refs/heads/main` 均退出 0。已验收主线从 `b7cc2f9` 快进到 `11cdca3`，触发[主线验收](https://github.com/invokerw/we-note/actions/runs/52656912632)。`gh variable get TAURI_SIGNING_PUBLIC_KEY`、`cmp` 退出 0，桌面更新公钥与 v1.16.1 相同。`gh api repos/invokerw/we-note/releases/latest` 首次因筛选表达式错误退出 1，改用命名字段后退出 0。GHCR 匿名读取旧清单成功，新的镜像标签返回 404。
- `python3 dist/release-check/versions.py` 首次退出 1，12 处均为 1.16.1。统一版本、更新 README 及[发布说明](../releases/v1.17.0.md)后，复跑脚本、`cargo metadata --locked --offline --no-deps --format-version=1`、`git diff --check` 均退出 0，最低版本仍为 1.1.0。
- `npm ci --prefix apps/client --prefer-offline --no-audit --no-fund`、加载 `dist/release-check/env.sh` 后执行 `./scripts/local.py start --port 19084`、`./scripts/local.py status`、`curl -fsS http://127.0.0.1:19084/healthz`、`npm run build:desktop --prefix apps/web` 均退出 0。API `dist/local/wenote-api`，网页 `apps/web/dist`，客户端前端 `apps/client/dist`。服务 PID `91961`，验收后使用 `./scripts/local.py stop`。客户端目录内 `npm exec -- tauri icon src-tauri/icons/icon.png --output ../../dist/release-check/release-icons` 退出 0，供核对正式成品图标。
- `bash dist/release-check/tests.sh` 退出 0。`services/api` 下 `go test -count=1 ./...`、`apps/web` 下 `node --test --test-concurrency=1 tests/*.test.mjs`（121 项）、`python3 tests/release/check-web.py`（8 项）、`node --test tests/release/desktop-updater.mjs tests/e2e/api-ready.test.mjs`（7 项）、`node apps/web/tests/desktop-updater.mjs`、`cargo test --locked --offline --workspace --lib`（30 项通过、1 项按原配置忽略）均退出 0。
- `CARGO_NET_OFFLINE=true WENOTE_API="$PWD/dist/local/wenote-api" node tests/e2e/desktop.mjs --browser` 退出 0。验证双设备同步、离线重开、账号库、加星、日记同步、跨目录批量整理与撤销、筛选后删除、手机导航、Vditor 表格及编辑保存、分享、搜索、标签和导入等。Chrome 套件按原配置跳过系统 WebView 专用日记测试。

### 升级与回滚演练

- `git archive v1.16.1 services/api` 后在隔离副本执行 `go build -mod=readonly -o ../../wenote-api ./cmd/wenote-api`，均退出 0。`bash dist/release-check/compat.sh` 退出 0。`python3 tests/release/client-upgrade.py dist/release-check/v1.16.1/wenote-api dist/local/wenote-api`、`python3 dist/release-check/upgrade-mcp.py` 与 `python3 dist/release-check/upgrade-resources.py` 均退出 0。在上一版创建数据并备份，升级、写入、重启、回滚与恢复后核验原会话、正文、图片字节、标签、原索引、搜索、分享与下载、MCP 权限及新旧笔记。各阶段 SQLite 完整性及外键正常。
- `bash scripts/check-release-web.sh http://127.0.0.1:19084`、`python3 tests/release/check-login.py http://127.0.0.1:19084 1.17.0`、`python3 dist/release-check/policy.py` 和 `WENOTE_TEST_ORIGIN=http://localhost:19084 node apps/web/tests/client-upgrade.mjs` 均退出 0。缺少版本或 1.0.9 收到 426 和升级地址，1.1.0、1.16.1 可用且推荐 1.17.0，1.17.0 与 1.17.1 无提示。旧网页提示刷新并可恢复。
- `python3 dist/release-check/upgrade-journal.py` 退出 0。原日记目录、命名与模板保留，三个合法周期可选，错误值被拒绝。旧客户端局部更新保留新字段，第二个库独立。验证重启、回滚、再升级及原备份，各阶段表结构相同，无外键与完整性错误。
- `python3 dist/release-check/mixed.py` 首轮退出 1，旧版双栏初始隐藏日记入口。按旧界面点击「展开目录」后复测退出 0。核对上版归档网页的 258 个文件，用真实浏览器交替加载新旧网页和服务端。旧版显示三个周期，新版默认「今日」，设置「今月」后在旧网页开关快捷栏，再回滚并重新升级，「今月」保留。新网页连接旧服务修改周期时收到 400 并显示暂未同步，原文件字节与设置保持不变。
- `node dist/release-check/accept.mjs --create` 退出 0，Chrome 普通用户 `release-v1170@example.invalid` 登录并打开[本机示例笔记](http://127.0.0.1:19084/?vault=3mevbjsx&note=file_0c3e3339e1a0739609773cb35cdea5af)。核对跨文件夹选择及折叠、快捷入口保存与刷新、Vditor 长文本和手机底栏。复查 1512、1280、390、320 px 下明暗外观及截图，表格无横向溢出。密码单独交付，无需 GM。未对实际部署或用户数据执行升级。

### 本机打包与主线验收

- 本机 Android Studio、Xcode 27.3。`bash dist/release-check/mobile/rust.sh` 退出 0，工作区内校验并安装 Rust 1.100.0 与 Android、iOS ARM64 目标。大文件分片超时，停止当前任务的 `android.py` 与 `ranges.py`（143）。辅助脚本编译首次受缓存目录权限限制，指定 `PYTHONPYCACHEPREFIX` 后成功。`python3 dist/release-check/mobile/resume.py` 首次解析进程表标题失败，跳过标题后重跑退出 0，保留原下载进度，按 Google SDK 清单核对归档长度与 SHA-1，完成 Build Tools 37、命令行工具与 NDK 27.2 准备。
- `bash dist/release-check/platforms.sh ios` 退出 0，`npm run ios --prefix apps/client` 产物 `apps/client/src-tauri/gen/apple/build/arm64/WeNote.ipa`。`python3 dist/release-check/mobile/verify.py ios` 校验包名 `com.wenote.ios`、1.17.0、iPhoneOS、ARM64 及未签名状态通过。需自行签名，未在设备上安装。已核对并恢复构建生成的临时构建号与 Xcode 项目引号。
- `bash dist/release-check/platforms.sh mac` 退出 0，`apps/client` 下使用 `npm exec -- tauri build --ci --debug --bundles app` 并指定独立应用标识 `com.wenote.desktop.localtest.v1170`、端口 19084 和 `--locked`。`codesign --verify --deep --strict` 与 `PlistBuddy` 退出 0。工作区内可用 `open 'target/debug/bundle/macos/WeNote 1.17.0 Preview.app'` 启动。
- `bash dist/release-check/platforms.sh android` 退出 0。`npm run android --prefix apps/client -- --debug` 产物 `apps/client/src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk`。`python3 dist/release-check/mobile/verify.py android` 退出 0，包名 `com.wenote.desktop`、1.17.0、版本码 `1017000`、调试签名与 ARM64 均通过。只供独立测试设备，未上机。核对并还原本机 Gradle 临时配置与调试后缀。`python3 dist/release-check/local-assets.py` 退出 0，APK、IPA 和 Mac 验收包均含相同的 `index-BSrJkXsm.js`，验收库完整性和外键正常。

### 发布验收补充 · 手机保存重试

- 主线 [Windows 验收](https://github.com/invokerw/we-note/actions/runs/52656912632/job/162955470580) 在 `note-heading.mjs:134` 切到长文件名笔记时超时。`python3 dist/release-check/job-log.py 162955470580` 退出 0，`python3 dist/release-check/recheck.py note-heading` 退出 0，本机原用例连续 3 轮通过。Linux 主线通过。
- 将慢响应下的保存重试纳入本次发布验收。`python3 dist/release-check/probe-heading.py` 退出 1，6 组 Chrome 限速和 API 延时组合中 4 组复现相同超时。事件记录确认长文件名按钮收到点击，页面询问是否放弃尚未保存的编辑。分屏预览已含草稿，测试在保存完成前就返回文件树。只调整测试，必须等保存回执及切回阅读模式，再重新打开确认保存的正文。不得关闭提醒、放宽超时或改动产品代码。
- `python3 dist/release-check/make-heading.py` 生成只延迟重试请求 600 毫秒的临时用例。`python3 dist/release-check/delayed-heading.py` 修改前退出 1，离开时仍显示「完成」和分屏预览，稳定复现标题等待超时。调整 `apps/web/tests/note-heading.mjs`，先等重试 PUT 成功、顶栏切回「编辑」，再验证阅读正文与切换后重新打开的内容。未改产品逻辑、超时或原断言。重新生成临时用例后同一命令退出 0，返回前显示「编辑」且分屏已关闭。`node --check apps/web/tests/note-heading.mjs`、`python3 dist/release-check/probe-heading.py`（6 组）、`python3 dist/release-check/recheck.py note-heading`（3 轮）均退出 0。

### 发布前自审

- 对照 `11cdca3`、`3e3c5ca` 和 `v1.16.1`，复查候选版本、最低客户端、更新公钥、README 入口和日记偏好升级顺序。仅调整版本、说明、账本和保存重试验收。锁文件只更新两个 WeNote 包，无依赖、运行行为或签名配置改动。核对本机调试配置已恢复，凭据和构建文件保留在忽略目录。
