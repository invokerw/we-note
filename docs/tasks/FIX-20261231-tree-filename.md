# FIX-20261231-tree-filename · 文件树完整显示短文件名

## 登记与复现

| 字段 | 内容 |
| --- | --- |
| 日期、类型、状态 | 2026-12-31 · `bugfix` · `MERGED` |
| 影响端 | Web / desktop / Android / iOS 共用文件树 |
| 基线 | `main` · `fc19f298c5057dceff865f6e16a83af43843c7b1` |
| 分支、验收方式 | `codex/bugfix-tree-filename-20261231` · 任务分支验收 |
| worktree | `/Users/weifei/code/we-note/.worktrees/FIX-20261231-tree-filename` |
| 服务端 | 无服务端改动。验收实例已停止，产物和数据已归档。 |

> 为啥这个书.md显示的是 书....
>
> 修复这个bug吧

进入「笔记」，在 `weifei/` 下打开 `书.md`。文件树中同级 `记录.md` 能完整显示，`书.md` 在右侧仍有空白时显示为 `书.…`。文件名应完整可读。

## 范围与验收条件

- [x] 空间足够时完整显示 `书.md` 和其他短文件名，覆盖当前笔记、未打开、加星与批量选择。深层目录和带版本号的短名称也按行内实际空间判断。
- [x] 长文件名只在空间不足时省略，保留普通扩展名，完整路径与加星图标可用，行不横向溢出。
- [x] 复核宽屏、窄屏、浅色和深色，验证原有笔记可打开且路径和内容不变。

入口为 `LibraryPanes` 的 `TreeName`。沿用文件树的原生按钮、`@ant-design/icons` 图标、`WorkspaceTheme` 的 Ant Design `ConfigProvider` 和 Mantine `AppShell`，不迁移布局。仅处理显示和回归测试，排除重命名、存储、同步、搜索逻辑与编辑器改动。

## 兼容性与升级计划

上版 `v1.17.2`（`d169bc7`）与基线仅文档不同。服务端读写、路径、文件引用、备份和恢复沿用旧版，保留部署的最低版本（镜像默认 `1.1.0`）和 426 升级提示。按常规保留备份，无需迁移。更新 Web 静态资源或安装新客户端后，在旧版样例库核对文件 ID、路径、正文和树上显示。失败时换回 v1.17.2 网页或安装包，沿用原数据。下次发布说明记录短文件名显示修复。

## 计划与状态记录

- 2026-12-31 `PLANNED`。从本地 main 创建独立工作区，未带入主工作区未提交文档。
- 2026-12-31 `IN_PROGRESS`。用户要求修复。在 macOS、Chrome、Node 26 下用 `./scripts/local.py start --port 19186` 启动旧版样例库。先运行 `WENOTE_TEST_ORIGIN=http://127.0.0.1:19186 node apps/web/tests/workspace-tree.mjs` 复现，再调整共享样式并复跑。回归文件树、批量选择、搜索和 Web 单测，构建 Web、macOS、Android 和 iOS，交付独立登录入口和客户端产物。

## 实现与测试记录

- 2026-12-31 在任务工作区运行 `npm ci --prefix apps/client --offline --no-audit --no-fund` 与 `./scripts/local.py start --port 19186`（含 Web 依赖安装和构建），均退出 0。`git diff --stat v1.17.2..HEAD` 仅有两份文档。通过 `cp -cR` 将本机已有的第三方工具链缓存复制到任务 `dist/check/tools/`，`source dist/check/tools.sh && rustup target list --installed` 退出 0，已具备 macOS、Android、iOS 的 ARM64 目标。
- 红阶段运行 `WENOTE_TEST_ORIGIN=http://127.0.0.1:19186 node apps/web/tests/workspace-tree.mjs`，退出 1。Chrome 在 1512×900 的实际文件树中触发 `书.md should fit without clipping the extension`。文字内容完整，但扩展名容器宽度小于文字实际占用宽度。该用例随 `node tests/e2e/desktop.mjs --browser` 运行。
- `node dist/check/preview.mjs --seed` 退出 0。在基线通过登录表单验证账号和 9 个样例，1200×800 浅色当前项 `.md` 需要 24 px，但只分到 18 px。原图见 `dist/check/before-light-1200.png`。
- 首次调整使名称占满行内剩余空间。`npm run build --prefix apps/web`、`bash dist/check/browser.sh workspace-tree`、`cd apps/web && node --test --test-concurrency=1 tests/*.test.mjs`（121 项）、`node dist/check/preview.mjs` 和 `bash dist/check/browser.sh batch-library library-search starred-notes library-ui note-heading entry-menu` 均退出 0。
- 自审增加深目录实测。`node dist/check/depth.mjs` 退出 1。七层缩进并开启多选时 `书.md` 总宽约 37 px，剩余 44 px，旧的 48% 上限仍把后缀限制为 21 px。五层目录下 `书-v2.md` 也出现了同样问题。将该场景纳入同一缺陷的验收条件和自动回归。
- 新增深层多选用例之后，`WENOTE_TEST_ORIGIN=http://127.0.0.1:19186 node apps/web/tests/workspace-tree.mjs` 退出 1，命中 `归档/资料/中文/阅读/清单/书-v2.md` 的后缀被截断。临时页面按内容分配两列，`node dist/check/depth.mjs` 传入候选样式检查 24 种组合，退出 0。随后将文件名和后缀设为两列，分别按实际宽度分配空间，去除百分比上限。

## 最终验证与自审

- `npm run build --prefix apps/web`、`cd apps/web && node --test --test-concurrency=1 tests/*.test.mjs` 均退出 0，121 项通过。`bash dist/check/browser.sh workspace-tree batch-library library-search starred-notes library-ui note-heading entry-menu` 退出 0，包含 24 项笔记库界面用例。脚本逐项执行 `WENOTE_TEST_ORIGIN=http://127.0.0.1:19186 node apps/web/tests/<名称>.mjs`。
- `node dist/check/depth.mjs`、`node dist/check/preview.mjs` 均退出 0。现场数据覆盖 4 种深度和 6 种名称，桌面 1200×800、1024×768 浅色和 1512×900 深色，手机浏览器模拟 390×844 浅色、320×730 深色。检查打开前后、加星、勾选、超长文件名、路径提示及横向溢出。1200×800 时选中的后缀实际获得 24 px。修复后截图为 `dist/check/filename-preview.png` 和 `dist/check/after-*.png`。
- 基线样例库的 9 项路径、文件 ID、正文哈希逐项一致。`git diff --exit-code v1.17.2 -- services/api crates Dockerfile`、`cd services/api && go test -mod=readonly ./internal/httpapi -run 'Test(ClientVersion|NewClientVersion|ConfigRecommends)' -count=1` 均退出 0。`bash dist/check/browser.sh macos-local-test desktop-storage native-upgrade android-entry ios-entry` 退出 0，覆盖打包前端的本机入口、存储、可选与强制升级提示及移动端入口。
- 自审了整份差异。仅主名和后缀分开渲染的文件使用两列，较短的一列让出剩余空间，两段都太长时均可省略。目录、搜索高亮和无后缀名称继续使用原有文本布局。回归测试同时检查文本和非零可见宽度，避免隐藏元素通过断言。将相关样式合在文件树区域，移除多余的固定后缀限制。`node --check apps/web/tests/workspace-tree.mjs`、`bash dist/check/browser.sh workspace-tree`、`node dist/check/preview.mjs`、`node dist/check/depth.mjs` 复测均退出 0。
- 核对并撤回工具自动写入的 Android 调试包后缀、Xcode 产品名引号和构建号。`git diff --exit-code -- apps/client services/api crates Dockerfile` 和 `git diff --check` 退出 0。主工作区的两份未提交设计文档没有带入本任务。

## 客户端与验收环境

- 本机 macOS ARM64 已安装 Android Studio、Xcode 27.3。使用任务内的 Rust 1.100.0、Android SDK 37、NDK 27.2.12479018。首次及最终样式下 `bash dist/check/build.sh mac`、`bash dist/check/build.sh ios`、`bash dist/check/build.sh android` 均退出 0，均包含 `build:desktop`。最终产物运行 `bash dist/check/verify.sh` 和 `shasum -a 256 -c dist/check/packages.sha256` 退出 0。
- macOS 在 `apps/client` 执行 `npm exec -- tauri build --ci --debug --bundles app --config '{"productName":"WeNote Filename Preview","identifier":"com.wenote.desktop.localtest.treefilename","plugins":{"wenote-local-test":{"port":19186}}}' -- --locked`。从任务根目录运行 `open "target/debug/bundle/macos/WeNote Filename Preview.app"`。`codesign --verify --deep --strict`、标识和 ARM64 检查通过，本地签名未公证。`source dist/check/tools.sh && WENOTE_TEST_ORIGIN=http://127.0.0.1:19186 WENOTE_TEST_NATIVE_DESKTOP=1 node --test dist/check/native-names.mjs` 退出 0，用单独的临时应用在系统 WebView 中核实登录同步、打开短名、长名、加星和深层多选。临时脚本未打入预览版。
- Android 运行 `npm run android --prefix apps/client -- --debug --config '{"bundle":{"android":{"debugApplicationIdSuffix":".treefilename"}}}'`。`apps/client/src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk` 通过 `apksigner verify --verbose`、`aapt dump badging` 和 `unzip -Z1` 校验，v2 签名，`com.wenote.desktop.treefilename`，仅 `arm64-v8a`。可用 `adb install -r` 加上述路径安装。
- iOS 运行 `npm run ios --prefix apps/client`。`apps/client/src-tauri/gen/apple/build/arm64/WeNote.ipa` 通过 `unzip -tq`、`plutil` 和 `lipo -verify_arch arm64`，`com.wenote.ios`、`iPhoneOS`、ARM64。未签名，安装前需要签名。Android 和 iOS 均完成浏览器入口测试和本地打包校验，未在模拟器或真机运行。
- 服务地址 `http://127.0.0.1:19186`，PID `67413`，网页 `apps/web/dist`，数据 `services/api/data`，日志 `dist/local/server.log`。`./scripts/local.py status`、`curl --noproxy '*' -fsS http://127.0.0.1:19186/healthz` 和首页与 `apps/web/dist/index.html` 的 `cmp` 均退出 0。验收通过后在任务根目录执行 `./scripts/local.py stop`。

## 手工验收（历史记录，实例已停止）

1. 登录文件名验收库 `http://127.0.0.1:19186/?vault=19gsrggs&note=file_2f48f452ccd7a3921e4209815b32d950`，专用普通账号 `filename-check@example.invalid` 已用登录表单验证。密码随交付消息提供。
2. `weifei/书.md` 已打开。选择 `记录.md`，再点 `书.md`，两种状态都应看到完整的 `.md`。确认 `a.md` 和 `书-v2.md` 可读，长文件名中间省略，结尾显示 `-v2.md`。
3. 给 `书.md` 加星，进入「选择」并勾选该行，确认星标、文件名和勾选框不互相遮挡。

## 交付记录

2026-12-31 `DELIVERED`。验收分支 `codex/bugfix-tree-filename-20261231`，受测提交 `0368ffa29fe49cd598a80711aaa2d9755b97b9fe`。`git diff --cached --check`、`git diff --check HEAD^ HEAD`、`git diff --check main...HEAD` 均退出 0。提交后运行 `bash dist/check/browser.sh workspace-tree`、`./scripts/local.py status`、健康检查及网页首页比对，均退出 0。保留工作区、分支、验收服务和客户端产物，等待用户确认。未合入 main，未推送或发布。

## 用户验收

2026-12-31 11:47（北京时间）`ACCEPTED`。用户回复「验收完毕」，确认 `书.md` 显示修复通过。受测提交 `0368ffa29fe49cd598a80711aaa2d9755b97b9fe`，交付记录 `e25122d`。`git diff --exit-code 0368ffa HEAD -- . ':(exclude)docs/**'` 和 `git diff --check main...HEAD` 均退出 0。确认受测代码未变，允许快进合入本地 main。

## 合并与清理

2026-12-31 `MERGED`。以下时间均为北京时间。

- 11:47 在本地 `main` 执行 `git merge --ff-only codex/bugfix-tree-filename-20261231`，从 `fc19f29` 快进至验收记录 `d956973`。用 `git merge-base --is-ancestor` 核实受测提交 `0368ffa` 和任务分支末次提交都已合入。`git diff --exit-code 0368ffa main -- . ':(exclude)docs/**'` 和 `git diff --check fc19f29..main` 均退出 0。
- 在对应工作区重跑 `WENOTE_TEST_ORIGIN=http://127.0.0.1:19186 node apps/web/tests/workspace-tree.mjs` 和 `cd apps/web && node --test --test-concurrency=1 tests/*.test.mjs`，均退出 0，文件树浏览器回归与 121 项单测通过。
- 归档至本机 `dist/accepted/FIX-20261231-tree-filename/`，包含网页与安装版前端、macOS 预览版、Android 调试 APK、未签名 iOS IPA、API 程序、截图和测试记录。`codesign --verify --deep --strict`、`unzip -tq` 与 `shasum -a 256 -c SHA256SUMS` 均退出 0，68 份文件校验通过。
- 11:48:26 执行 `./scripts/local.py stop` 和 `./scripts/local.py status`，均退出 0，PID `67413` 已退出，端口 `19186` 已释放。数据与日志单独存放在本机私有目录 `dist/acceptance-data/FIX-20261231-tree-filename/`。681 份文件与原件逐一比对通过，SQLite 完整性及外键检查通过。
- 11:49:13 确认工作区干净后执行 `git worktree remove .worktrees/FIX-20261231-tree-filename` 和 `git branch -d codex/bugfix-tree-filename-20261231`，均退出 0。以 `d956973` 留存恢复点。主工作区原有两份未提交设计文档的 SHA-256 未变。仅合入本地，未推送或发布。
