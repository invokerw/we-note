# FIX-20261218-macos-dock-size macOS 程序坞图标尺寸

| 字段 | 内容 |
| --- | --- |
| 日期、类型、状态 | 2026-12-18，`bugfix`，`MERGED` |
| 影响端 | desktop 仅 macOS，无服务端改动，使用独立本地服务验收 |
| 基线 | `main@608f3f1` |
| 分支、验收方式 | `codex/bugfix-macos-dock-size-20261218`，任务分支验收 |
| worktree | `/Users/weifei/.codex/worktrees/macos-dock-size-20261218/we-note` |

## 用户原始需求

> 我发现在mac dock栏上 设置了图标之后的图标要大一点你看看是什么原因
>
> 修复吧

## 复现与范围

v1.12.1 在「头像 → 个人设置 → 外观 → 应用图标」选择小黄书，观察程序坞，退出并重新启动。用户截图中程序坞相邻图标主体约为 36×36，小黄书为 44×44。以同一临时包调用 NSWorkspace，44 像素画布中默认图标宽 36，直接设置原 PNG 后宽 44，移除自定义图标后恢复 36。256 像素画布的默认主体宽 206，每边留白 25。

仅调整 macOS 运行时和持久化图标，沿用原生 AppKit 和现有图稿。外观页沿用 Ant Design Button、ConfigProvider 与外围 Mantine 布局，不改预览、安装资源、其他平台和系统全局设置。

## 验收条件

- [x] 八款运行时图标居中，按本机默认图标比例留白，在 44 像素画布可见约 36 像素。切换颜色不改变尺寸。
- [x] 七种非默认选择退出后仍保持正常尺寸及所选颜色。恢复默认清除自定义图标，显示小彩书。
- [x] 旧版本已有满幅图标和偏好时，首次启动自动修正，正常重启不反复写入。保留升级后图标丢失恢复、失败重试以及对用户自定义图标的保护。
- [x] 从任务分支构建独立 macOS 验收包，验证登录、切换、重启及回归测试。

## 兼容性与升级计划

上一正式版为 `v1.12.1@59bec31`。服务器数据、笔记、附件引用、接口和客户端 `app-icon.json` 格式不变，无需迁移。最低版本保持 1.1.0，低版本提示沿用原逻辑。升级时替换应用并启动，核对旧版选择、退出和重开。失败时保留原偏好并可重试。回滚时先恢复默认再换回 v1.12.1，无需恢复服务数据。发布清单需列明本次 macOS 图标修复。

## 状态及验证记录

- 2026-12-18 `PLANNED`。已登记独立任务，验收使用 Apple 芯片 Mac。
- 2026-12-18 `IN_PROGRESS`。用户要求修复。先以 `cargo test --locked --offline -p wenote-desktop --lib app_icon` 复现留白缺失及旧图标未修复，再用同一用例、Rust 工作区库测试和 `node --test apps/web/tests/app-icons.test.mjs` 回归。使用 `./scripts/local.py start --port 18988` 及独立标识的 Tauri 应用包验证切换、默认和退出后尺寸，另行核对验收账号及 Web 登录。

### 失败测试

- `npm ci --prefix apps/client --prefer-offline --no-audit --no-fund`、`npm run build:desktop --prefix apps/web`、`./scripts/local.py start --port 18988`、`./scripts/local.py status` 和 `curl -fsS http://127.0.0.1:18988/healthz` 退出 0。`node --test apps/web/tests/app-icons.test.mjs`、`node apps/web/tests/desktop-updater.mjs`、`node apps/web/tests/macos-local-test.mjs` 退出 0，原测试未检查图标可见尺寸。
- `cargo test --locked --offline -p wenote-desktop --lib app_icon` 退出 101。Dock 第一列不透明，另有两个测试同时调用 NSWorkspace 设置图标时其中一个失败。`cargo test --locked --offline -p wenote-desktop --lib app_icon -- --test-threads=1` 退出 101，两个新断言都准确复现了第一列不透明（运行时 256 像素、旧图标由系统返回 1024 像素），其余五项通过。把同一系统资源的写入场景合到一个生命周期测试，避免并发写入干扰结果。
- 合并系统写入用例后，原 `cargo test --locked --offline -p wenote-desktop --lib app_icon` 退出 101。两个用例均在 `x=0` 检测到不透明像素，其他四项通过。用 AppKit 在临时包按八款原图分别设置图标，画到相同的 256 像素画布后比较，八款及本机旧版小黄书与各自原图的最大像素差为 0。

### 首轮实现与自审

- `cargo test --locked --offline -p wenote-desktop --lib app_icon` 退出 0，6 项通过。`cargo test --locked --offline --workspace --lib` 退出 0，29 项通过，已有 1 个依赖公网的用例按原设置忽略。`cargo clippy --locked --offline -p wenote-desktop --lib --tests --no-deps` 退出 0，已有 `updater.rs:259` 冗余单元表达式提示。`git diff --check` 及 `git diff --exit-code v1.12.1 -- services crates` 退出 0。
- 增加用户截图实际尺寸断言后，`cargo test --locked --offline -p wenote-desktop --lib app_icon` 退出 101，单一 256 像素图像缩到 44 像素时，边缘第 5 列透明度约 0.37，半透明阈值下主体只有 34 像素。用临时包分别测量多种画布尺寸，增加 128 像素表示后，44、88、128 和 256 像素下运行时与文件图标分别为 36、72、104、206。保留两种表示，新增四组断言。正常启动发现透明边缘即跳过旧图匹配，避免重复编码。

### 修复后复测与交付检查

| 命令 | 退出状态 | 结果 |
| --- | --- | --- |
| `cargo test --locked --offline -p wenote-desktop --lib app_icon` | 0 | 6 项通过，八款图标四种尺寸的水平、垂直透明边界均与预期一致。验证旧图标修复、保护不匹配图标、重开不重写、更新替换应用后重新生成、换色和重置。 |
| `cargo test --locked --offline --workspace --lib` | 0 | 桌面 14 项及同步库 15 项通过。保留原有公网用例忽略设置。 |
| `cargo fmt --all -- --check` | 1 | 仅报告既有 `apps/client/src-tauri/src/lib.rs`、`crates/sync-core` 中两个源文件和两个集成测试文件格式差异，不予改动。 |
| `rustfmt --edition 2021 --check --config skip_children=true apps/client/src-tauri/src/app_icon.rs apps/client/src-tauri/src/app_icon/macos.rs`、`cargo clippy --locked --offline -p wenote-desktop --lib --tests --no-deps` | 0 | 本次文件格式检查通过，无新增告警。仍有原有 `updater.rs:259` 提示。 |
| `node --test apps/web/tests/app-icons.test.mjs`、`node apps/web/tests/desktop-updater.mjs`、`node apps/web/tests/macos-local-test.mjs` | 0 | 3 项资源单测和两组 Chrome 回归通过。覆盖 1100 像素浅色、690 像素深色外观页选择、重试及恢复默认，本地登录隔离。 |
| `bash dist/dock-check/build.sh qa`、`swiftc -module-cache-path /private/tmp/wenote-check-dock-swift-cache dist/dock-check/measure.swift -o dist/dock-check/measure`、`python3 -u dist/dock-check/verify.py` | 0 | 由环境变量 `DOCK_TEST_PASSWORD` 提供验收密码。独立 QA 包使用桌面前端副本附加页面操作脚本，在实际 WebView 登录并读取《图标验收.md》，用真实外观按钮切换八款。首轮连续切换，再分别退出、重开每一款，用独立 AppKit 进程测量 NSRunningApplication 和 NSWorkspace 的图标并采样核对颜色。启动前旧版小黄书在 44 像素画布上占满 44 像素，修复后运行、退出和重开均为 36，八款均通过。再次启动未重写，签名内容逐文件一致，恢复默认后严格签名通过。 |
| `bash dist/dock-check/build.sh acceptance`、`ditto 'target/debug/bundle/macos/WeNote Dock Size.app' 'dist/程序坞图标验收/WeNote Dock Size.app'`、`codesign --verify --deep --strict --verbose=2 'dist/程序坞图标验收/WeNote Dock Size.app'` | 0 | 独立标识、原桌面前端、Apple 芯片 Mac 本地临时签名，未公证。交付包与构建结果的 Contents 一致。 |
| `swift -module-cache-path /private/tmp/wenote-check-dock-swift-cache dist/dock-check/package.swift` | 初次 133，改正测试脚本后 0 | 首次脚本比较目录 URL 时未匹配上临时副本，已按应用标识及完整路径关闭该进程。改用标准化路径后复测交付包副本，预设小黄书的运行中与退出后尺寸均为 36、72、104、206，交付包仍通过严格签名校验，未遗留测试进程。 |
| `python3 dist/dock-check/login.py`、`node dist/dock-check/login-ui.mjs`、`./scripts/local.py status`、`curl -fsS http://127.0.0.1:18988/healthz` | 0 | 测试登录脚本也使用 `DOCK_TEST_PASSWORD`。测试账号在 API 和网页登录成功并可读示例笔记，健康检查返回 `ok`。 |
| `git diff --check`、`git diff --exit-code v1.12.1 -- services crates` | 0 | 服务与同步库源代码和上一版一致。无需迁移，未对生产数据或低版本提示做变更。 |

自审复核了全部原生修改、测试迁移和账号隔离。沿用现有 AppKit 依赖，只为 macOS 启用绘图接口。进程和访达使用同一份绘制逻辑。将当前图标和旧原图渲染到相同尺寸后再比较，仅旧版匹配时替换。未识别的访达图标保持原样，用户主动换色仍可覆盖。测试脚本及日志保存在任务目录的 `dist/dock-check/`，未进入最终包。没有改动本机正式安装、全局程序坞选项或固定项。测量基于本机 macOS 27.0 的系统接口，未对实际固定栏截屏，也未验证 Intel 和其他 macOS 版本。

## 验收环境和步骤

- 在本机执行 `open 'dist/程序坞图标验收/WeNote Dock Size.app'`。验收标识 `com.wenote.desktop.localtest.docksize20261218` 的独立偏好已预选小黄书，可直接观察程序坞大小。安装包主程序 SHA-256 为 `8b263b41057df7eb8ce7b7352d1e091191b6cd8035030954d4b7ace3eb74544f`。
- 测试版预连 `http://127.0.0.1:18988/`，普通账号 `dock-size@example.invalid` 已在此服务和独立 QA 客户端验证登录，密码随交付消息提供。不涉及 GM。服务 PID `65472`，日志 `dist/local/server.log`，数据 `services/api/data/`，验收通过后在任务工作区执行 `./scripts/local.py stop`。
- 登录后打开「头像 → 个人设置 → 外观 → 应用图标」，选小紫书，再选小黄书。观察相邻图标、访达图标和退出重开后的尺寸。点击「恢复默认」确认小彩书仍保持相同大小。程序坞可能稍后刷新。

## 首次交付

2026-12-18 `DELIVERED`。提交 `codex/bugfix-macos-dock-size-20261218@02857ed`。`git diff --cached --check`、`git diff --check main..HEAD` 退出 0，提交后 `cargo test --locked --offline -p wenote-desktop --lib app_icon` 再次通过 6 项。原工作区、验收包及 18988 验收服务保留，等待用户确认。未合入 `main` 或发布。

## 验收与合并

2026-12-18 15:57（北京时间）`ACCEPTED`。用户确认“验收完毕”。已核对受测提交 `02857ed` 与交付提交 `a62253d`，`git diff --exit-code 02857ed HEAD -- . ':!docs'`、`git diff --check main..HEAD` 均退出 0。`cargo test --locked --offline -p wenote-desktop --lib app_icon` 的 6 项及 `node --test apps/web/tests/app-icons.test.mjs` 的 3 项全部通过。验收包主程序 SHA-256 与交付记录一致，`codesign --verify --deep --strict --verbose=2` 退出 0。

2026-12-18 15:58（北京时间）`MERGED`。执行 `git merge --ff-only codex/bugfix-macos-dock-size-20261218`，本地 `main` 从 `608f3f1` 快进至 `2272981`。`git merge-base --is-ancestor 02857ed main`、`git merge-base --is-ancestor 2272981 main`、`git diff --exit-code 02857ed main -- . ':!docs'` 和 `git diff --check 608f3f1..main` 均退出 0。合并后 `node --test apps/web/tests/app-icons.test.mjs` 的 3 项全部通过。

`./scripts/local.py stop`、`./scripts/local.py status` 退出 0，已确认端口 18988 释放。验收包、QA 包、桌面和网页前端、检查脚本、日志、服务程序与停服后的验收数据已归档至主工作区 `dist/accepted/FIX-20261218-macos-dock-size/`。`diff -qr` 和 `shasum -a 256 --quiet -c SHA256SUMS` 退出 0，共 827 个文件。两个 Mac 包均通过 `codesign --verify --deep --strict`。原库和归档库的 SQLite 完整性与外键检查通过。

15:58 执行 `git worktree remove` 与 `git branch -d`，均退出 0。已核实本任务工作区与本地分支移除。未推送或发布。
