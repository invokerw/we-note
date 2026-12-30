# 加速 GitHub Release

> 能否看加速github build release的速度呢

| 项目 | 内容 |
| --- | --- |
| 任务与日期 | `CHORE-20261230-release-speed` · `chore` · 2026-12-30 |
| 状态与验收 | `MERGED` · 任务分支验收 |
| 基线 | `main@180e5271c8adc7261cdd34788152d326c8ac7299` |
| 分支 | `codex/chore-release-speed-20261230` |
| 工作区 | `/Users/weifei/code/we-note/.worktrees/CHORE-20261230-release-speed` |
| 影响端 | server / web / desktop / iOS 的构建与验收调度。Android 构建步骤保持原样。 |
| 交付 | GitHub Actions 配置与测试，不修改应用、容器内容和服务配置。仅本地验证，不推送分支、打标签、写 GHCR 或发布。 |

## 范围与验收条件

- [x] 核对最近三次正式发布从创建到完成的时间，区分等待执行器、重试和编译。保留后续计时口径。
- [x] 同一提交的发布分支和标签同时推送时减少重复的三平台验收，单独推送、PR 和手动验收保持可用。正式发布不可互相取消。
- [x] macOS 通用包和 iPhone 包分散到两种 Mac 执行器，重跑能改用另一种执行器。保留架构、版本、签名和产物检查。
- [x] Linux AMD64、ARM64 在各自原生执行器并行构建。仅在两个镜像都成功时合并同一版本标签，继续从最终标签逐架构验证网页、API 启动和登录。
- [x] 发布仍只由原版本标签触发，等待全部客户端和镜像检查，沿用原权限和草稿发布流程。验证配置、失败分支并自审。

## 兼容性和回滚

正式版基线 `v1.17.0@77a43451a23f9ab6b8ee5ec313890f6be2e45d19`。不改服务代码、Dockerfile、数据卷、SQLite 表、附件引用、配置、备份恢复路径或客户端协议，无需迁移。最低客户端仍为 `1.1.0`，缺失或低于门槛维持 HTTP 426、`CLIENT_UPGRADE_REQUIRED` 和升级入口。对照上一版发布配置和清单回归。本次不部署。验收合入后在下一枚正式标签复核五平台产物、更新签名和两个镜像架构。如需回滚，在下一次发布前回退本次流程改动，保留已有标签、安装包、镜像和服务器数据。

## 进度

- 2026-12-30 `PLANNED`。从本地 main 建独立工作区，主工作区两份未提交的设计文档不带入。
- 2026-12-30 `IN_PROGRESS`。macOS ARM64、Xcode 27.3。计划运行 `node --test tests/release/workflows.mjs`、`python3 tests/release/check-web.py`、`node --test tests/release/desktop-updater.mjs`、`actionlint` 和本地 Apple 构建校验，任务分支交付。CI 调度不改产品代码，无需独立服务或账号。

## 时间基线

`gh run list --workflow release.yml` 在沙箱内退出 1，允许联网后退出 0。逐个执行 `gh run view <ID> --attempt 1 --json jobs`、`gh run view <ID> --json jobs,createdAt,updatedAt` 和 `gh api repos/invokerw/we-note/check-runs/<作业 ID>/annotations`，均退出 0。三个首轮失败作业都没有执行构建步骤，GitHub 注解均为 macOS ARM64 容量不足。以下按 UTC 时间计算，包含排队、重跑间隔和发布。重跑后的 `startedAt` 只能用于该次尝试。

| 版本及运行 | 总计 | 首次未获执行器的作业 | 成功运行的 macOS / iOS | 镜像任务 |
| --- | --- | --- | --- | --- |
| [v1.17.0](https://github.com/invokerw/we-note/actions/runs/52659407684) | 34:54 | iOS `162963673887` 等待 20:24 | 11:25 / 6:55 | 10:45 |
| [v1.16.1](https://github.com/invokerw/we-note/actions/runs/52255340635) | 40:35 | macOS `161595990294` 等待 23:13 | 11:07 / 6:06 | 13:48 |
| [v1.16.0](https://github.com/invokerw/we-note/actions/runs/52241070636) | 34:50 | macOS `161550434685` 等待 22:18 | 10:51 / 7:25 | 12:14 |

v1.17.0 两次 `Desktop and web acceptance` 对应相同的 `77a4345`，同秒触发。叠加两台桌面更新验收 Mac 和两台发布 Mac，理论上同时需要六台 Mac。`gh run view 52659407684 --attempt 1 --job 162963673842 --log` 退出 0，同一镜像任务内 AMD64 编译耗时 102.6 秒，ARM64 在 QEMU 下耗时 529.3 秒。两个架构与客户端原本已并发，不能把各项节省时间相加。

## 开发与验证

- 准备。`npm ci --prefix apps/web --prefer-offline --no-audit --no-fund` 与同参数的 `apps/client` 安装均退出 0。`go install github.com/rhysd/actionlint/cmd/actionlint@v1.7.12` 和 `bash dist/check/apple/install.sh` 均退出 0。工作区 `dist/check/` 中准备 actionlint 与 Rust 1.100.0 的本机、Intel Mac、iOS ARM64 目标。
- 红。`node --test tests/release/workflows.mjs` 退出 1，4 项分别暴露重复验收、Apple 作业共用 ARM64 池、双架构依赖模拟编译、缺少双摘要合并步骤。日志 `dist/check/red.log`。
- 绿。首次修改后 `node --test tests/release/workflows.mjs` 退出 1，3 项通过。本机 Bash 对单独的 `[[ ... ]]` 没有按 `-e` 预期退出。改为显式拒绝无效或重复的摘要后，4 项通过。缺失、畸形、重复以及完整输入均用替身检查实际 shell 步骤，不向仓库写入镜像。
- `dist/check/bin/actionlint`、`node --test tests/release/workflows.mjs tests/release/desktop-updater.mjs`、`python3 tests/release/check-web.py` 均退出 0。所有工作流语法检查、5 项 Node 测试和 8 项 Python 测试通过。工作流测试接入 Linux 的日常验收。
- `node dist/check/expressions.mjs` 用 `@actions/expressions@0.3.62` 验证实际表达式。首次辅助脚本把键值数组传给变长参数，退出 1。展开参数后退出 0。验证相同 SHA 的重叠 push 归为同组，不同 SHA、PR 和手动验收独立。首轮为 Mac `macos-latest` 与 iOS `macos-26-intel`，重跑为 Mac `macos-26-intel` 与 iOS `macos-15`。分支 iOS 仍为 `macos-15`，Windows、Linux、Android 的执行器保持不变。模拟两种完成顺序，架构对应的非空输出可分别传递。
- `gh api repos/invokerw/we-note/releases/latest`、`git diff --exit-code v1.17.0 -- Dockerfile services/api apps/client/src-tauri/tauri.conf.json scripts/desktop-release.mjs`、`node dist/check/verify-previous.mjs` 均退出 0。正式版 v1.17.0 的 macOS 和 Windows 安装更新签名及 `latest.json` 一致。无应用、数据或版本门槛改动，本轮未重跑数据库迁移和旧客户端提示。
- `dist/check/bin/buildx imagetools inspect --raw ghcr.io/invokerw/we-note:v1.17.0` 与 `bash dist/check/image-dry-run.sh` 均退出 0。使用官方 Buildx v0.39.1 只读提取上一版的两个 Linux 摘要，在工作流的 `imagetools create` 命令中注入 `--dry-run`。结果 `dist/check/merged.json` 中两个目标架构和各自摘要均与原清单一致。未发布任何标签。无本机 Docker 引擎，未实际启动 Linux 容器。

## Apple 打包检查

- 本机为 Apple 芯片 Mac，已安装 Xcode 27.3。`source dist/check/apple/env.sh` 后以 `WENOTE_CLIENT_VERSION=1.17.0` 和 `VITE_WENOTE_CLIENT_VERSION=1.17.0` 执行 `npm run ios --prefix apps/client -- --build-number 38 --config '{"version":"1.17.0"}'` 退出 0。`bash dist/check/apple/ios-check.sh` 复用工作流验证步骤，`apps/client/src-tauri/gen/apple/build/arm64/WeNote.ipa` 的 `com.wenote.ios`、`iPhoneOS`、ARM64、1.17.0、构建号 1.17.0.38、未签名状态和 ZIP 校验均通过。`node apps/web/tests/ios-entry.mjs` 退出 0，Chrome 模拟安装版入口、布局、切库与同步设置通过。未签名包只用于检查，未上机。
- `node dist/check/prepare.mjs` 提取工作流命令，`bash dist/check/apple/mac.sh` 以临时本地测试密钥执行原 `tauri build --ci`、`--target universal-apple-darwin --bundles app,dmg -- --locked`。`com.wenote.desktop`、`scripts/check-macos-universal.sh`、`lipo -archs`、`codesign --verify --deep --strict` 均通过。`hdiutil verify`、`minisign -V` 退出 0，更新签名包含 1.17.0，应用含 `x86_64` 和 `arm64`。仅用于打包验证，未使用正式私钥、未公证、未安装。临时私钥随验证脚本退出清理。
- `python3 dist/check/archive-apple.py` 退出 0。归档 56 个本轮生成的图标、配置和 Mac 文件，DMG、更新包与签名位于 `dist/check/apple/generated/release-assets/`。已核对并还原 Xcode 自动调整的构建号与引号。客户端源码及 Android 构建命令无变更，未重打 APK。

## 自审与验收

对照整份差异复查并发组、事件、矩阵输出和发布顺序。只取消有重叠的同提交 push 验收，较早的一次会显示已取消。正式发布并发组、密钥范围与五平台检查不变。镜像工作只授予原有的代码读取和包写入权限，按架构分别输出摘要，QEMU 仅用于最终镜像运行验证。补测两侧任一摘要缺失、畸形、两侧重复和合并输入映射，复跑 Node 5 项与 actionlint 均退出 0。同步[发布与升级说明](../发布与升级.md#github-构建排队与重试)。

1. 在任务工作区运行 `node --test tests/release/workflows.mjs tests/release/desktop-updater.mjs`、`python3 tests/release/check-web.py` 和 `dist/check/bin/actionlint`。预期 13 项通过，工作流无语法错误。
2. 在下一次正式发布比较 `gh run view <ID> --json attempt,createdAt,updatedAt,jobs`，记录 Apple 首轮是否获取执行器、是否发生重试、镜像完成耗时和全程时间。最近三版的总耗时中位数为 34 分 54 秒。历史上单次成功的 [v1.13.0](https://github.com/invokerw/we-note/actions/runs/51284189793) 为 15 分 56 秒，仅作参考。
3. 线上验收还需核对 Intel 执行器构建、原生 Linux 编译、合并后双架构冒烟、完整五平台包与更新签名。本轮没有发起线上发布，无法用本机结果推算实际节省时长。

## 交付记录

2026-12-30 `DELIVERED`。分支 `codex/chore-release-speed-20261230` 的受测提交为 `12bce696f736e182bbd652d846972ab7c4abc940`。完整差异与新增文件已自审，`git diff --check`、`git diff --cached --check`、工作流与 13 项回归复测均退出 0。验收入口为[发布工作流](../../.github/workflows/release.yml)及上述本地验证命令。未推送，保留工作区等待确认。

## 验收与合并

- 2026-12-30 14:34:26（北京时间）`ACCEPTED`。用户回复“合入main吧”，确认交付提交 `f019f27ce1ee1e995f67ec023a30f46ae6d45bde`。与受测提交 `12bce69` 相比仅更新交付记录。
- 2026-12-30 14:34:56（北京时间）`MERGED`。在主工作区执行 `git merge --ff-only codex/chore-release-speed-20261230`，本地 `main` 从 `180e527` 快进到 `9c0c203`。`git merge-base --is-ancestor` 确认受测提交、交付提交和任务分支均已合入。`git diff --check 180e527..main` 通过，文档以外的文件与 `12bce69` 一致。
- 合入后在同一提交的任务工作区复跑 5 项 Node 测试、8 项 Python 测试、`actionlint`、工作流表达式和 v1.17.0 更新签名与清单检查，均退出 0。未推送或发布，实际耗时留待下一次正式发布核对。
- 主工作区 `dist/accepted/CHORE-20261230-release-speed/` 保留 Apple 测试包、公开验证材料、镜像清单和日志等 18 份文件。`shasum -a 256 -c SHA256SUMS`、`minisign -V` 和 `unzip -tq` 均退出 0。复测日志位于 `check/merged-tests.log`。
- 2026-12-30 14:37:30（北京时间）完成清理。本任务未启动常驻服务。确认任务工作区干净后，`git worktree remove` 已注销工作区，因只读 Go 模块缓存退出 255。核对剩余文件无新增或修改后，仅为本任务只读缓存目录恢复所有者写权限，移除残留目录。`git branch -d codex/chore-release-speed-20261230` 退出 0，已核实工作区与分支均已移除。恢复点为 `9c0c203`。主工作区原有两份设计文档的 SHA-256 值未变。
