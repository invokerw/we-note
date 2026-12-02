# FEAT-20261202-desktop-updater · 桌面自动更新

2026-12-02 从 `main` 的 `e4cb4a6` 登记为 PLANNED。用户确认「好，按照设计开工吧」，进入 IN_PROGRESS。受验分支 `codex/feature-desktop-updater-20261202`，worktree `/private/tmp/we-note-FEAT-20261202-desktop-updater`。原始需求「关于mac与windows端的自动更新功能。你设计一下如何做」。已确认[设计文档](../桌面客户端自动更新设计.md)来自 `e4cb4a6`。

## 范围与验收

- macOS 通用版和 Windows x64 内置 Tauri 更新器、稳定源和公钥。每次启动和每六小时检查，设备级自动下载设置、手动入口、进度和同版本延后在登录页和工作区一致。
- 复用站点推荐与 426 门槛，验证候选版本、切换站点过期应答、官方包不足、离线和人工入口。网页和移动端继续走各自既有流程。
- 验证签名、缓存复用、撤回、错误恢复与重启确认。保存正文、插件编辑及进行中的写入和同步受保护，更新后保留本地账号、笔记和未同步修改。
- 使用现有布局和 Ant Design 的 Button、Modal、Switch、Progress、Alert，经统一外观入口检查深浅主题。测试未登录、设置页、工作区和强制升级入口。
- 两端发布产物组成同一份清单，使用隔离测试密钥做 A→B 演练，正式包由受保护的签名任务生成。验证缺包、版本、签名、重复发布和完整手动安装入口。

## 兼容与交付计划

正式基线 `v1.2.1`。账号绑定和笔记目录、附件、同步数据库、服务端 SQLite 和 API 均沿用既有格式。先手动覆盖安装含更新器的首版，再由应用内更新到下一版。两端新版可取得后再按需提高站点最低版本。发布异常可撤回稳定入口并以更高修订号修复，无法打开应用时手动安装，迁移按该版本的备份恢复计划处理。

按失败测试、最小实现、回归和自审推进。计划运行 Rust 单测、发布清单校验、前端构建、Chrome 原生桥接回归及独立安装包演练。服务端无代码变更，使用本任务专用端口和数据目录验收。交付任务分支受测提交、独立客户端、登录入口和实际运行记录。

## 开发与验证记录

- 红阶段 `node --test tests/release/desktop-updater.mjs` 退出 1，缺少发布清单生成器。`node apps/web/tests/desktop-updater.mjs` 对基线构建退出 1，登录页缺少检查入口。`cargo test -p wenote-desktop --lib updater::tests` 退出 101，缺少原生版本门槛判断。
- 实现后 `cargo test --locked --workspace`、`npm run build:desktop --prefix apps/web`、签名清单测试及 Chrome 桌面更新用例均退出 0。Chrome 另跑 `desktop-storage.mjs`、`native-upgrade.mjs`、`android-entry.mjs`、`ios-entry.mjs` 和连接独立服务的 `client-upgrade.mjs`，全部通过。
- 自审时发现官方清单失效后界面仍保留安装按钮，新增回归先失败，再改由原生错误明确标记候选包已作废。原生安装前重新核对清单，复验同一份字节的签名和目标版本，再检查安装位置。编辑器在等待同步完成后重新核对正文及插件状态。
- Apple Silicon 上使用真实签名包完成 1.3.0 到 1.3.1 原位升级。损坏包下载失败、有效包撤回后拒装、重新下载后关闭更新源仍能安装。新进程确认账号目录、离线修改、附件和刷新凭据，再把离线修改同步回隔离服务。
- 在此 Mac 以 `python3 tests/release/desktop-update-install.py --output dist/updater-migration` 重建正式 `v1.2.1` 标签的原生程序，手动覆盖到 1.3.0，再断网自动升级到 1.3.1。运行返回 0。`codesign --verify --deep --strict dist/updater-manual/WeNoteUpdateTest.app` 返回 0。
- `Desktop updater installation` 在 Apple Silicon、Intel Mac 和 Windows x64 上使用 `v1.2.1` 标签源码和隔离界面建库，再执行手动覆盖和应用内更新。Windows 作业同时生成完整 UI 的验收安装包及测试源。正式密钥由发布维护者配置。

## 验收期间的本地入口

Mac 通用验收镜像为 `dist/updater-universal/WeNote-macOS-universal-test.dmg`，也可直接打开本 worktree 的 `dist/updater-universal/WeNoteUpdateTest.app`，初始版本 `1.3.0`，使用独立的应用标识。更新源为 `http://127.0.0.1:18638/latest.json`，已提供 `1.3.1`。示例笔记服务为 `http://localhost:18637`。账号为 `updater-demo@example.invalid`，密码在本地交付消息中提供。

1. 打开测试应用，在登录页点击「检查更新」。也可先切换服务器到上述笔记服务，登录后将笔记库绑定至一个空目录，打开「升级前的笔记.md」。
2. 在正文加一行，在「个人设置 → 客户端更新」点「重启并更新」，选择「保存并更新」。新版本应读回这行文字和原笔记库，设置显示 `1.3.1`。
3. 解压 Windows 原生构建的 `dist/updater-native-windows/WeNote-Windows-x64-updater-test.zip`。在解压目录执行 `python -m http.server 18638 --bind 127.0.0.1 --directory feed`，双击 `install-A.exe`，从登录页走同一更新流程。笔记服务器请填写该设备能访问的测试地址。

验收期间的独立笔记服务使用端口 `18637`，本机测试更新源使用端口 `18638`。安装包和测试源的归档位置见文末。

## 最终自审与交付

- `498a2a5` 包含原生更新器、客户端交互、发布和跨平台演练工作流。最终自审时用延迟保存复现点击更新后需要再次操作的问题。`desktop-updater.mjs` 对旧实现退出 1，改为在当前保存结束后重新取编辑器状态，复测退出 0。同组浏览器测试覆盖切站迟到响应、426 返回本地、取消安装、等待同步、冲突保留正文和思维导图未保存备注。运行 `WENOTE_API=./dist/local/wenote-api node tests/e2e/desktop.mjs --browser` 退出 0，独立服务的普通账号另以 Chrome 实际登录并读到示例笔记。
- 在 macOS 实际构建两个通用客户端时发现 `lipo -verify_arch x86_64 arm64 <文件>` 对本机工具会失败。发布工作流已分别验证两个架构。两版通用程序通过签名验证，DMG 通过 `hdiutil verify`，只读挂载后核对其中的实际二进制和安装位置。测试源已实际返回两种 Mac 架构对应的同一份已验签文件。DMG SHA-256 为 `2fc43acccdf7912f999a3d9c4e257c0368103277631cc0256dc7c63c85ee2d06`。
- `x86_64-pc-windows-gnu` 和 `x86_64-apple-darwin` 的 `cargo check --locked`（使用 `-Zbuild-std=std,panic_abort`）通过。用 MinGW 与 NSIS 从当前实现交叉构建了两版 Windows 安装包，确认程序为 PE32+ x86-64，`minisign -V` 验证更新包签名及版本 `1.3.1`，`unzip -t` 验证验收包。Windows ZIP SHA-256 为 `ff9fc76d8085ddb2ffc1a14e0ce9b5513ae97d231aad0acd3bea9bb40889b102`。
- 交付状态 `DELIVERED`。验收包使用临时测试密钥，正式更新密钥尚待配置。

## 原生验收补测

2026-12-02 用户授权将任务分支推送到 `invokerw/we-note`，以便在 Windows x64 和 Intel Mac 上补做原生演练。首轮受测提交为 `b8e44cf`。验收条件为在真实系统完成 `1.2.1 → 1.3.0 → 1.3.1`，检查重启后的账号、离线笔记及附件，并在服务端读回上传的编辑内容。

首轮运行中两种 Mac 均完成了三版演练。Windows x64 已生成三个 NSIS 安装包，旧版进程启动后等待首个测试事件超过 120 秒。保留这条失败用例，补查窗口与 WebView2 日志，在 Windows 上复测从旧版正常退出到新版同步的完整过程。

Windows 第二轮日志确认旧版已创建 WeNote 窗口，但 WebView2 实际打开了 `file:///C:/…/ui/`。验收构建给 Tauri 的绝对盘符路径被当成页面 URL。自动演练与完整 UI 安装包都须使用相对于 `src-tauri` 的资源目录并内嵌页面。另以 Chromium 复现验收页面向隔离端口回报失败，限定至该测试端口后返回 HTTP 200。

Windows 第三轮 `c67d7fd` 已成功加载内嵌界面；在旧版生成本地笔记数据时，原子替换临时文件报 Windows 错误 3。新增验收条件：在超过 260 个字符的账号附件缓存目录中创建、替换并读回文件。用正式旧版支持的旧库附件迁移路径准备已有数据，在新版托管库中再写入附件，随后覆盖升级、重启并校验。

`a90cbae` 修复 Windows 在深层目录原子写入时对路径长度的依赖。新增回归在超过 260 字符的目录中验证首次写入及替换，覆盖新版在旧库迁移后再次写入图片缓存。使用原版 `v1.2.1` 代码生成既存账号和附件，在覆盖安装之前留下尚未同步的正文编辑。

- [原生安装验收](https://github.com/invokerw/we-note/actions/runs/46854851775) 的三个作业全部通过。运行器分别为 Apple Silicon macOS 26.7.2、Intel macOS 26.6.1、Windows Server 2025 x64。每台机器均完成 `1.2.1 → 1.3.0 → 1.3.1`，拒绝损坏和撤回的包，关闭更新源后安装已验签的包。在重启后的进程中读回笔记、附件并刷新登录凭据，最终在服务端读回离线修改。
- [桌面与网页回归](https://github.com/invokerw/we-note/actions/runs/46854851861) 在 Windows、macOS 和 Ubuntu 上全部通过，覆盖共享库、桌面端和浏览器用例。本机通过 `cargo test --locked --workspace --lib` 及包含旧缓存迁移的完整原生演练。
- [Windows x64 原生验收包](https://github.com/invokerw/we-note/actions/runs/46854851775/artifacts/15591731131) 已下载至上述本地验收路径。ZIP 的 SHA-256 为 `0303ab57275e67e6f847c43c6ee7c3e5d3760d7c6cb87c22071dfc5db065e28b`，与 Actions 给出的摘要一致。已检查压缩包、两个安装程序和指向 `1.3.1` 的 `windows-x86_64` 清单。

## 用户验收与合并

2026-12-02 用户确认“验收完毕”，状态登记为 `ACCEPTED`。验收对应的实现为 `a90cbae`，三平台原生安装及桌面回归的交付记录为 `0c8e8d1`。

在任务分支集成本地 `main` 的 `b91416f`。唯一冲突在开发账本同一处新增的三行，已逐项保留。比对 Git 文件内容后，更新功能的 26 个实现、构建及测试文件均与 `a90cbae` 一致，主分支其余 24 个变更文件均与 `b91416f` 一致。

集成后重新构建桌面前端，Rust 库测试 14 项通过，1 项依赖公网的网页读取测试按原配置跳过。更新清单及助手模型目录的 5 项 Node 测试通过。Chrome 的桌面更新、桌面存储、Android 与 iOS 设置入口 4 组回归通过。Apple Silicon 实机再次运行 `tests/release/desktop-update-install.py`，从 `1.2.1` 手动覆盖到 `1.3.0`，断开更新源后由应用安装已验签的 `1.3.1`。损坏包和撤回包均被拒绝，重启后读回账号、笔记和附件，并在隔离服务端读回离线编辑。

本地 `main` 从 `b91416f` 快进至 `c8f4875`，包含验收提交 `d74da29`。笔记服务和更新源均已停止，已确认端口 `18637`、`18638` 释放。原任务工作树和本地任务分支已删除，最终状态为 `MERGED`。

主工作区 `dist/acceptance/FEAT-20261202-desktop-updater/` 已归档以下验收材料。

- `WeNote-macOS-universal-test.dmg` 和 `WeNote-Windows-x64-updater-test.zip` 的 SHA-256 与交付记录一致，Windows ZIP 通过完整性检查。
- `macos-feed/` 保留测试清单和已验签的 `1.3.1` 更新包。若需重放 Mac 更新，可在归档目录执行 `python3 -m http.server 18638 --bind 127.0.0.1 --directory macos-feed`。Windows 测试源随 ZIP 提供。
- `note-service-data/` 保留停服后的示例笔记和服务数据，7 个文件逐一比对通过，SQLite 完整性检查结果为 `ok`。
