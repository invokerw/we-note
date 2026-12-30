# WeNote v1.17.1 正式发布

> 推送并发布新的版本吧

| 项目 | 内容 |
| --- | --- |
| 任务与日期 | `CHORE-20261230-release-v1171` · `chore` · 2026-12-30 |
| 状态与验收方式 | `DELIVERED` · 任务分支验收 |
| 影响端 | server / web / desktop / Android / iOS |
| 主线基线 | `main@92f4d167e847218c0c3370aabfdd33b7916e4b89` |
| 正式版基线 | `v1.17.0@77a43451a23f9ab6b8ee5ec313890f6be2e45d19` |
| 分支 | `codex/chore-release-v1171-20261230` |
| 工作区 | `/Users/weifei/code/we-note/.worktrees/CHORE-20261230-release-v1171` |
| 独立服务 | 在本任务工作区使用 `127.0.0.1:19171`、`services/api/data/` 和 `dist/local/server.log`。 |

## 范围与验收条件

按[版本规则](../发布与升级.md)发布补丁版。汇总[标签与回收站侧栏](FIX-20261230-sidebar-headers.md)、[Vditor 正文左边缘](FIX-20261230-vditor-inset.md)和 [GitHub 发布加速](CHORE-20261230-release-speed.md)。仅推送已经合入的主线、发布分支及附注标签。排除主工作区未提交的两份设计文档，不接触生产数据、不执行生产部署。本次版本提交按流程在任务分支交付验收。

- [x] 核对上版标签、远端主线、更新公钥与版本占用，推送已验收主线。
- [x] 版本与发布说明一致，完成升级、回滚、低版本提示、侧栏与编辑器回归验证及本机打包。
- [x] 复核差异，推送受测提交和标签，核对 GitHub 构建、两种架构镜像和发布总耗时。
- [x] 复核 Latest、五平台包、签名和更新清单，交付本机与线上入口。

## 兼容性与升级

搜索状态与样式变化不修改持久化设置、草稿、缓存格式、客户端数据、服务端数据库、附件引用、同步协议、插件、导入或深链。构建调度只调整执行器及镜像生成方式。无迁移。最低客户端仍为 `1.1.0`。缺少版本或低于门槛时检查 HTTP 426、`CLIENT_UPGRADE_REQUIRED` 与升级地址。

1. 保存草稿和本机笔记，完成同步。自托管实例停写，将数据库、笔记、附件、`settings.key` 和配置备份到数据卷以外。
2. 升级至 `ghcr.io/invokerw/we-note:v1.17.1` 和配套网页，确认 `/healthz`、原账号、旧笔记、标签、搜索、附件及同步正常，再升级安装版。
3. 如需回滚，停写并另存升级后的增量，在隔离副本上用 `v1.17.0` 和原配置检查数据与备份，核对增量后还原配套版本。必要时将桌面更新指向上一份正常清单。

## 进度与验证

- 2026-12-30 `PLANNED`。`gh release list`、`gh api repos/invokerw/we-note/releases/latest` 和 `git ls-remote origin` 均退出 0。正式最新版 v1.17.0，远端 `main@11cdca3`，无同名分支或标签。`git merge-base --is-ancestor origin/main main`、`git diff --check origin/main..main` 和 `git diff --exit-code 12bce69 main -- . ':(exclude)docs/**'` 均通过。`git worktree add` 退出 0。主工作区两份未提交文档已单独核对哈希。
- 2026-12-30 `IN_PROGRESS`。本机 Apple 芯片 Mac，已安装 Android Studio 和 Xcode 27.3。将在任务工作区执行版本检查、`./scripts/local.py start --port 19171`、前端和 API 测试、兼容性演练、客户端打包及 GitHub 发布验证。

### 主线与版本准备

- `git push origin 92f4d167e847218c0c3370aabfdd33b7916e4b89:refs/heads/main` 和 `git ls-remote origin refs/heads/main` 退出 0。远端主线从 `11cdca3` 快进到 `92f4d16`。[主线桌面更新安装](https://github.com/invokerw/we-note/actions/runs/52697014593)在两种 Mac 和 Windows 上均通过。`gh variable get TAURI_SIGNING_PUBLIC_KEY` 和 `cmp` 退出 0，更新公钥与 v1.17.0 一致。GHCR 只读预检确认上版镜像返回 200，新标签返回 404。
- `python3 dist/release-check/versions.py` 在修改前退出 1，12 项均为 1.17.0。统一各端版本、锁文件中两项本仓库包、README 和[发布说明](../releases/v1.17.1.md)后复跑退出 0。`cargo metadata --locked --offline --no-deps --format-version=1` 和 `git diff --check` 退出 0。
- `npm ci --prefix apps/client --prefer-offline --no-audit --no-fund` 和同参数的 `apps/web` 安装、在客户端执行 `npm exec -- tauri icon src-tauri/icons/icon.png --output ../../dist/release-check/release-icons` 均退出 0。加载 `dist/release-check/env.sh` 后，`./scripts/local.py start --port 19171`、`./scripts/local.py status`、`curl -fsS http://127.0.0.1:19171/healthz` 与 `npm run build:desktop --prefix apps/web` 退出 0。服务 PID `63947`，网页 `apps/web/dist`，API `dist/local/wenote-api`。验收通过后使用 `./scripts/local.py stop`。

### 兼容性和本机验证

- `git archive v1.17.0 services/api` 和在隔离目录运行 `go build -mod=readonly -o ../../wenote-api ./cmd/wenote-api` 退出 0。`bash dist/release-check/compat.sh` 退出 0，包含 `tests/release/client-upgrade.py`、`upgrade-mcp.py`、`upgrade-resources.py`。用上版临时数据核对旧会话、正文、附件字节、标签、搜索索引、分享与下载、MCP 读写权限和日记设置，完成升级、写入、重启、回滚和原备份恢复，SQLite 完整性及外键正常。
- `bash scripts/check-release-web.sh http://127.0.0.1:19171`、`python3 tests/release/check-login.py http://127.0.0.1:19171 1.17.1`、`python3 dist/release-check/policy.py`、`WENOTE_TEST_ORIGIN=http://localhost:19171 node apps/web/tests/client-upgrade.mjs` 均退出 0。缺版本或 1.0.9 得到 426 及升级入口，1.1.0、1.17.0 可用且推荐 1.17.1，1.17.1 和 1.17.2 无升级提示。旧网页可刷新恢复。
- `bash dist/release-check/tests.sh` 退出 0。`go test -count=1 ./...`、121 项前端单测、`python3 tests/release/check-web.py` 8 项、`node --test tests/release/workflows.mjs tests/release/desktop-updater.mjs tests/e2e/api-ready.test.mjs` 11 项、`node apps/web/tests/desktop-updater.mjs` 均通过。`cargo test --locked --offline --workspace --lib` 30 项通过、1 项按原配置忽略。
- `node dist/release-check/accept.mjs --create` 退出 0。Chrome 使用普通账号 `release-v1171@example.invalid` 登录并打开[验收笔记](http://127.0.0.1:19171/?vault=p729mr6m&note=file_5e8396dc66195951482410553aac53c5)，核对标签筛选、笔记搜索与清空返回、回收站顶部、编辑和预览的标题及正文左边距（1512 px 窗口下均为 44 px），以及 390 px 深色手机布局。密码单独交付。无需 GM。
- 在 `apps/client` 执行 `npm exec -- tauri build --ci --debug --bundles app`，配置独立标识 `com.wenote.desktop.localtest.v1171`、端口 19171 和 `--locked`，`codesign --verify --deep --strict` 及 `PlistBuddy` 退出 0。启动命令为 `open 'target/debug/bundle/macos/WeNote 1.17.1 Preview.app'`。
- `CARGO_NET_OFFLINE=true WENOTE_API="$PWD/dist/local/wenote-api" node tests/e2e/desktop.mjs --browser` 首次退出 1，在 `journal-templates.mjs:150` 插入农历变量后立即检查源码未读到变量。`git diff --exit-code v1.17.0 -- apps/web/tests/journal-templates.mjs apps/web/src/journal` 退出 0。`python3 dist/release-check/recheck.py journal-templates` 原用例连续三轮通过，退出 0，未调整产品代码、断言或超时。
- 完整 `node tests/e2e/desktop.mjs --browser` 套件以相同环境串行复跑退出 0，日志 `dist/release-check/browser-serial.log`。覆盖双设备离线同步、标签搜索及筛选、网页和安装版回收站、Vditor 对齐、日记模板、分享和导入导出。系统 WebView 专项按原配置跳过。

### 发布前自审

- 对比 `main@92f4d16`，仅 9 个程序、配置和锁文件更新版本号，另 4 个文件为 README、发布说明、任务记录和账本。无依赖、产品逻辑、签名配置或版本门槛变化。`git diff --cached --check`、`git diff --check v1.17.0` 通过。`python3 dist/release-check/preflight.py` 首次退出 1，辅助脚本将任务记录要求的本地示例账号标识也判为密码。改为检查标识只在任务记录中、密码在所有暂存文件中均不存在后，复跑退出 0。已核对旧版签名公钥与主工作区两份未提交文档的校验值。
- 本机已验收的两项界面修复均有 APK 与 IPA 打包记录。此次版本打包与 GitHub 构建并行，独立检查新版本标识和正式成品。Android 工具首次分片下载超时，停止本次下载进程（143）后按进度续传。

## 正式提交与构建

- `git commit`、`git tag -a v1.17.1`、`git diff --exit-code v1.17.1` 和 `git push --atomic -u origin refs/heads/codex/chore-release-v1171-20261230:refs/heads/codex/chore-release-v1171-20261230 refs/tags/v1.17.1:refs/tags/v1.17.1` 退出 0。`git ls-remote origin` 核对附注标签与分支在推送时均指向 [`f346fdd0d269f3c3da776d2728484430ad55f3ab`](https://github.com/invokerw/we-note/commit/f346fdd0d269f3c3da776d2728484430ad55f3ab)。[发布工作流](https://github.com/invokerw/we-note/actions/runs/52699062006)于 2026-12-30 06:59:06 UTC 创建。
- `python3 dist/release-check/status.py v1.17.1 92f4d16` 退出 0。重叠的[分支验收](https://github.com/invokerw/we-note/actions/runs/52699061831)两秒内取消，保留同提交的[标签验收](https://github.com/invokerw/we-note/actions/runs/52699061996)。正式构建和桌面更新安装独立运行。[主线验收](https://github.com/invokerw/we-note/actions/runs/52697014744)的 Linux、Windows 首轮通过，Mac 未获执行器，`gh api repos/invokerw/we-note/check-runs/163087135959/annotations` 退出 0，GitHub 提示 macOS ARM64 容量不足。
- Linux ARM64 和 AMD64 分别在 `ubuntu-24.04-arm`、`ubuntu-24.04` 上构建，耗时 1 分 57 秒和 2 分 36 秒。[镜像合并与双架构启动、登录检查](https://github.com/invokerw/we-note/actions/runs/52699062006/job/163095003839)于 07:02:28 UTC 完成。`python3 dist/release-check/registry.py` 退出 0，核实 `ghcr.io/invokerw/we-note:v1.17.1` 摘要 `sha256:5b5bb8abda6e4adef51256c4dc77ba310b676ad14da978f73e6578b0089d2d4d`，两种架构的版本、提交号、最低客户端和升级 URL 均正确。

### 本机移动端

- `bash dist/release-check/mobile/rust.sh`、`python3 dist/release-check/mobile/resume.py` 和续传后的 `python3 dist/release-check/mobile/android.py` 退出 0。工作区内校验并安装 Rust 1.100.0 和两个 ARM64 交叉编译目标。命令行工具、Build Tools 37 和 NDK 27.2.12479018 的文件长度与校验值均匹配 Google SDK 清单。
- `bash dist/release-check/mobile/run.sh ios` 退出 0。`npm run ios --prefix apps/client` 生成 `apps/client/src-tauri/gen/apple/build/arm64/WeNote.ipa`。检查 ZIP、`com.wenote.ios`、1.17.1、iPhoneOS、ARM64 和未签名状态通过。已还原 Xcode 自动变更的构建号和引号。未在设备上安装。
- `bash dist/release-check/mobile/run.sh android` 首次退出 1，Gradle 缓存引用已清理工作区的 `android-37.0/android.jar`。`bash dist/release-check/mobile/isolated.sh` 指定本次 SDK，关闭 Gradle 常驻进程、配置缓存及构建缓存，重跑 `npm run android --prefix apps/client -- --debug` 并设置独立后缀 `.v1171`，退出 0。校验 `apps/client/src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk` 的 v2 调试签名、`com.wenote.desktop.v1171`、ARM64、版本 1.17.1 与版本码 1017001 通过。未在设备上安装。已逐项恢复临时 SDK 配置和调试后缀。
- `python3 dist/release-check/local-assets.py`、`shasum -a 256 -c dist/release-check/local-sha256`、`python3 dist/release-check/versions.py` 退出 0。三个本机客户端均含本版本 `index-D-vIZ9gG.js`，示例库与 SQLite 完整性、外键检查通过。排除本任务交付记录后，`git diff --exit-code v1.17.1` 退出 0。

### 线上验证

- [桌面更新安装](https://github.com/invokerw/we-note/actions/runs/52699061700)首轮三项均通过，覆盖 Intel Mac、Apple 芯片 Mac、Windows 升级、重启与离线编辑同步。`python3 dist/release-check/check-origin.py --in-progress` 退出 0，核对 Linux、Windows、Android 安装文件与工作流的关联。Windows 更新签名包含 1.17.1，Android v2、v3 签名和 16 KB 对齐正常，签名证书与 v1.17.0 一致。
- `python3 dist/release-check/check-origin.py --in-progress` 再次退出 0。首轮 `macos-26-intel` 在 10 分 7 秒内生成 iPhone 包，归档与来源提交、标识 `com.wenote.ios` 和构建号 `1.17.1.37` 均匹配。
- 首轮 [macOS 通用包](https://github.com/invokerw/we-note/actions/runs/52699062006/job/163093794118)于 07:14:10 UTC 在排队 15 分 3 秒后被 GitHub 取消，未执行任何构建步骤，首轮发布跳过。`gh api repos/invokerw/we-note/check-runs/163093794118/annotations` 确认 ARM64 执行器容量不足。`gh run rerun 52699062006 --job 163093794118` 退出 0，[第二轮](https://github.com/invokerw/we-note/actions/runs/52699062006/job/163101088555)在 07:14:54 UTC 获得 `macos-26-intel`，另外 7 项结果沿用。主线单独执行 `gh run rerun 52697014744 --job 163087135959` 退出 0。
- [标签浏览器首轮](https://github.com/invokerw/we-note/actions/runs/52699061996/attempts/1) Linux 通过。`python3 dist/release-check/job-log.py 163093800302 163093800568` 退出 0。macOS 在 `assistant-browser.mjs:102` 保存模型设置后等弹窗关闭超时，Windows 在 `desktop-storage.mjs:283` 等重命名按钮超时。这两套脚本及 `assistant-ui.mjs` 与上版相同。`python3 dist/release-check/recheck.py assistant-browser desktop-storage` 退出 0，使用本轮 API 和网页分别连续 3 轮通过。`gh run rerun 52699061996 --failed` 退出 0，仅重跑两个超时作业。
- `python3 dist/release-check/now.py 52699062006 52699061996 52697014744` 退出 0。[Windows 第二轮验收](https://github.com/invokerw/we-note/actions/runs/52699061996/job/163101876599)通过。主线第二轮 Mac 作业 `163101309449` 未获取执行器，`gh api repos/invokerw/we-note/check-runs/163101309449/annotations` 确认 ARM64 容量不足。`gh run rerun 52697014744 --job 163101309449` 退出 0，再次单独重试主线 Mac 验收。
- [标签第二轮 macOS 验收](https://github.com/invokerw/we-note/actions/runs/52699061996/job/163101875920)于 07:45:15 UTC 通过。发布版本的桌面与网页验收最终为 3/3，正式构建为 9/9，更新安装为 3/3。没有修改已发布的代码或测试。主线第三轮 Mac 于 07:42:34 UTC 取得执行器。

### 主线独立检查

- 主线 `92f4d16` 的 Linux、Windows 通过，macOS 第三轮首次取得执行器。[第三轮日志](https://github.com/invokerw/we-note/actions/runs/52697014744/job/163109313821)显示 `workspace-tree.mjs:98` 在撤销批量移动后等待「技术/Linux/源码.md」出现超过 5.5 秒。`gh run rerun 52697014744 --job 163109313821` 退出 0，仅重跑 Mac。[第四轮](https://github.com/invokerw/we-note/actions/runs/52697014744/job/163122641713)在更早的 `library-ui.mjs:310` 超时，1280 px 下重命名后等待「删除 另一个库」按钮出现超过 5 秒，未执行到文件树用例。该重命名用例在第三轮通过。两轮 `python3 dist/release-check/watch-acceptance.py` 随远端结果退出 1，最终主线桌面和网页验收为 2/3。
- `python3 dist/release-check/job-log.py` 分别读取 `163109313821`、`163122641713` 和 `163101875920`，均退出 0。复核[正式版 Mac 日志](https://github.com/invokerw/we-note/actions/runs/52699061996/job/163101875920)，文件树移动与撤销、三种宽度的重命名均执行通过。`git diff --exit-code` 确认主线与发布版的网页、API 除版本常量外一致。两处超时用例与 v1.17.0 相同。
- 在 `dist/release-check/main-92f4d16/` 使用 `git archive 92f4d16` 提取网页、API 和测试。`go build -mod=readonly` 退出 0。首次 `npm run build --prefix apps/web` 退出 1，临时副本缺少笔记助手的 `skills/wenote-notes/SKILL.md`。从相同提交补齐后复跑退出 0。主线与发布版各自启动临时服务，`python3 dist/release-check/recheck.py workspace-tree` 在两套构建上各连续 3 轮通过，退出 0。
- `python3 dist/release-check/recheck.py library-ui` 在主线与发布版各连续运行 3 轮，每轮 24 项，共 144 项通过，退出 0。保留原测试和超时时间。未在本机复现两处超时，无法确定线上超时原因。主线 Mac 检查保留失败状态，发布提交的三平台验收全部通过。

### 成品与耗时

- [WeNote v1.17.1](https://github.com/invokerw/we-note/releases/tag/v1.17.1) 于 2026-12-30 07:38:30 UTC 公开，编号 `503582972`，为 Latest 正式版。发布工作流于 07:38:33 UTC 完成，9 项全部通过。上版编号 `503331368` 保持不变。`python3 dist/release-check/status.py v1.17.1 92f4d16` 复核两个提交的桌面更新安装作业共 6 项，全部通过。
- `bash dist/release-check/final-public.sh` 和 `shasum -a 256 -c` 退出 0。匿名访问 9 个下载地址均返回 HTTP 200，合计 102,247,311 字节。名称、固定标签链接、长度、SHA-256、发布说明和[在线更新清单](https://github.com/invokerw/we-note/releases/latest/download/latest.json)一致。`python3 dist/release-check/check-origin.py` 退出 0，5 个工作流归档的提交和 SHA-256 通过验证，8 个二进制或签名附件与归档逐字节相同。GHCR 双架构摘要与发布前核对值相同。
- macOS 和 Windows 更新包通过仓库更新公钥验签。macOS 通用 DMG 中的应用和更新包内 4 个关键文件逐字节一致，两个架构均为临时签名，Windows 安装文件无 Authenticode 签名。Linux DEB 为 amd64，Android ARM64 的版本码从 1017000 升至 1017001，正式证书与上版相同。iPhone IPA 未签名，安装前需自行签名。五平台图标及资源检查通过。未在实体手机上安装。
- `bash dist/release-check/local-post.sh` 退出 0。发布后复测独立服务、健康检查、旧数据升级及回滚、备份还原、登录和示例库、侧栏和正文对齐、三个本机客户端的哈希与 Mac 签名。11 项 Node 测试、8 项网页检查及 12 项版本检查均通过。

| 从工作流创建起计时 | [v1.17.0](https://github.com/invokerw/we-note/actions/runs/52659407684) | [v1.17.1](https://github.com/invokerw/we-note/actions/runs/52699062006) | 变化 |
| --- | --- | --- | --- |
| 到双架构镜像检查结束 | 10 分 49 秒 | 3 分 22 秒 | 缩短 7 分 27 秒，约 69% |
| 到发布工作流结束，含排队和重试 | 34 分 54 秒 | 39 分 27 秒 | 增加 4 分 33 秒 |

本次最晚完成的是 macOS 通用包。首轮排队 15 分 3 秒后取消，重跑切到 Intel，取得执行器后耗时 22 分 52 秒。iPhone 在首轮完成。镜像与客户端并行，镜像提速没有缩短这次发布的总时间。

## 自审与交付

- 复查 `main@92f4d16` 到 `v1.17.1` 的 13 个文件、上版到本次的完整差异、链接和公开成品。`git diff --check v1.17.0`、`python3 dist/release-check/versions.py`、排除任务记录和账本后的 `git diff --exit-code v1.17.1` 均退出 0。确认主工作区的未提交文档保持原样，验收密码、临时脚本、私钥和本机数据不随提交发布。未发现需要修改发布内容的问题。
- 2026-12-30 `DELIVERED`。交付分支 `codex/chore-release-v1171-20261230`，正式受测提交 `f346fdd0d269f3c3da776d2728484430ad55f3ab`。后续提交只更新本任务的验收记录和账本。保留任务工作区、分支和本机服务，待用户验收再合入 `main`。未部署到生产环境。

### 验收步骤

1. 在本机用上述普通账号登录[验收笔记](http://127.0.0.1:19171/?vault=p729mr6m&note=file_5e8396dc66195951482410553aac53c5)。在「标签」中筛选「项目」，再用上方的「搜索笔记」查找「读书笔记」，清空后应恢复原筛选。进入回收站，侧栏应从库名开始。
2. 在「个人设置 → 编辑与插件」选择 Vditor Markdown，切换「预览」和「所见即所得」，检查标题和正文左边缘保持对齐。也可在本工作区启动 `target/debug/bundle/macos/WeNote 1.17.1 Preview.app`。
3. 从[公开发布页](https://github.com/invokerw/we-note/releases/tag/v1.17.1)或主工作区 `dist/v1.17.1/` 选择对应平台安装包。自托管实例按[发布说明](../releases/v1.17.1.md)备份并升级，若需回滚，先保全增量再切回 v1.17.0。
