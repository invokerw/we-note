# 窄屏笔记标题栏

| 字段 | 内容 |
| --- | --- |
| 任务 ID / 类型 / 日期 | `FIX-20261216-editor-header` / `bugfix` / 2026-12-16 |
| 影响端 / 状态 | web、desktop、Android、iOS 共用界面 / `MERGED` |
| 验收方式 | 任务分支验收，使用独立的本地 Web 环境和客户端构建 |
| 基线 | `main` / `bce7861` |
| 分支 | `codex/bugfix-editor-header-20261216` |
| worktree | `/Users/weifei/.codex/worktrees/editor-header-20261216/we-note` |

## 用户原始需求

> 手机上的这个界面(和竖屏)会比较拥挤。显示不出来标题甚至，你觉得应该怎么修复
>
> 可以，按照设计进行修复吧

## 复现与目标

打开 `mermaid测试.md`，在窄窗口、手机竖屏或多栏分屏里查看标题。操作项与文件名争抢同一行，标题可能完全不可见。按确认的设计先收起操作，最后才截断标题，保留单行和原有操作。

- [x] 按顶栏实际可用宽度收纳。768px 及以上保留完整操作，480–767px 保留模式、收藏和更多，360–479px 显示简写模式和更多，更窄时模式按钮仅显示图标。保持手机返回和保存能力。
- [x] 标题占据剩余空间，长标题中间省略、保留扩展名，可点击查看全名。列表、助手和正文之间无重叠。
- [x] 窄屏不常驻已保存字样，未保存稿可主动保存，失败有提示并可重试。收起的操作在更多内可用，不重复，切换宽度不丢草稿。
- [x] 校验 Web 和安装版共享入口、手机触控与宽屏、浅色与深色。保留特殊文件操作，不改正文编辑器、文件格式、服务端或同步协议。

## 兼容与交付计划

兼容基线为 `v1.9.1`。仅变更标题栏交互，原服务器数据、文件路径、版本、引用、草稿和缓存无需迁移。最低版本及低版本升级提示沿用现有策略。下次发布按原流程备份并替换 Web 静态资源或更新客户端，旧库打开、编辑和保存正常即完成。回滚只需恢复前版静态资源或客户端，不改库。无新服务端依赖。

## 状态与验证

- 2026-12-16 `PLANNED`。主工作区干净，从本地 main 建立独立工作区，按用户确认方案登记。
- 2026-12-16 `IN_PROGRESS`。用 `./scripts/local.py start --port 18976` 启动基线，先写真实页面失败断言。计划执行 `npm run build --prefix apps/web`、`node apps/web/tests/note-heading.mjs`（指定 WENOTE_TEST_ORIGIN）、相关现有回归、桌面前端及 Tauri 构建，保留任务分支与本地验收入口。

## 回归证据

- 2026-12-16 `./scripts/local.py start --port 18976`、`./scripts/local.py status`、`curl --noproxy '*' -fsS http://localhost:18976/healthz`、`npm ci --prefix apps/client --prefer-offline --no-audit --no-fund` 均退出 0。基线登录页及 API 可用。
- 红阶段 `WENOTE_TEST_ORIGIN=http://localhost:18976 node apps/web/tests/note-heading.mjs` 两次退出 1。首次 `h1` 已挂载却不可见。改为等待挂载后直接读取几何，在 320 × 844 下测出 `mermaid测试.md` 标题宽 0、顶栏高 55px。断言纳入 `node tests/e2e/desktop.mjs --browser`。
- 绿阶段和复测使用同一聚焦命令。首次切换宽度后读到旧几何，等待浏览器完成布局和 `ResizeObserver` 更新再断言。增加逐段 `scrollWidth` 检查后，320px 编辑时曾有 13px 被截断，测试退出 1。调整极窄栏的左右留白和字号后退出 0。标题可用宽度从 0 变为 176px，出现「完成」仍有 128px。检查了 320、359、360、390、479、480、560、720px 及桌面正文列宽 767 和 768px。
- 增加开着「更多」旋转手机的用例，首次转回竖屏后操作面板重新出现，退出 1。切换到桌面布局时清理面板状态，同一用例退出 0。注入一次 HTTP 500 后草稿保留，提示保存失败，点重试成功返回预览。长文件名保留 `-v3.md`，点标题可看完整路径。
- 首轮原有测试中，`phase1`、`note-find`、`recovery`、`phase2`、`phase4`、`starred-notes`、`theme`、`assistant-browser`、`native-editors`、`android-entry` 等仍在原位置找已移动的操作，退出 1。对要求完整操作栏的桌面用例明确使用 1360px 视口，其余按真实入口点击，增加菜单去重、触控尺寸和特殊文件单行断言。窄栏边界另有独立覆盖。

### 2026-12-16 最终验证

| 命令或环境 | 结果 |
| --- | --- |
| `npm run build --prefix apps/web`、`npm run build:desktop --prefix apps/web` | 退出 0。保留依赖打包和较大资源提示。 |
| `cd apps/web && node --test --test-concurrency=1 tests/*.test.mjs` | 退出 0，86 项通过，无跳过。 |
| `WENOTE_API="$PWD/dist/local/wenote-api" node tests/e2e/desktop.mjs --browser` | 退出 0。8 项 Rust 集成检查、24 个浏览器脚本覆盖同步、登录、编辑、历史、查找、分享、助手、特殊文件和布局。默认跳过的系统 WebView 日记用例另跑。 |
| `WENOTE_TEST_ORIGIN=http://localhost:18976 node apps/web/tests/<名称>.mjs` | `note-heading`、`starred-notes`、`theme`、`native-editors`、`ios-entry`、`markdown-toolbar`、`personal-settings`、`desktop-updater` 逐一退出 0。安装版入口用浏览器模拟系统接口，包含旧版本 426 提示、草稿和保存失败。 |
| `node --check` 分别检查 `android.mjs`、`native-android.mjs` 和 `assistant-design.mjs` | 退出 0。Android 入口和助手交互另由浏览器套件执行。未运行 Android 真机脚本。 |
| `cd apps/client/src-tauri && cargo build --locked --lib`、下方 macOS 构建和 `codesign --verify --deep --strict` | 均退出 0。压缩包通过 `unzip -tq`。 |
| iPhone 17e 模拟器，iOS 27.2 | 用临时 WKWebView 宿主在安全区加载任务 Web 构建，打开示例并切换到可视化编辑。390px 宽，顶栏高 55px，标题宽 201px，文字无截断，横向无溢出。原始记录在 `dist/local/headers/ios-metrics.json`。未安装完整 iOS 客户端，未做真机测试。 |
| `git diff --check`、`git diff --exit-code v1.9.1 -- services/api apps/web/src/preferences.ts` | 退出 0。没有服务端或偏好结构变动。已覆盖新建测试库、已有草稿恢复、历史版本、旧本地库和离线重开，未接入生产数据。 |

## 自审

复查新增及修改的产品代码和各测试。手机和桌面共用一套动作和标题内容，按实际栏宽切换。紧凑时助手入口移至菜单，同时移除占位。回到列表或展开侧栏时仍能找到助手。保留原生分享与笔记链接分享的区别，避免重复展示。特殊文件保留原来的插件保存挂载点。沿用现有 `PhoneSheet`、`Popup`、主题组件和编辑器存储流程。对照实际截图检查宽窄边界、版本后缀和异常提示。

## 任务环境

- 任务服务由 `./scripts/local.py start --port 18976` 启动，地址 `http://localhost:18976`，PID `5674`，数据在 `services/api/data`，日志在 `dist/local/server.log`。验收期间保留，验收通过后用 `./scripts/local.py stop` 停止。
- Web 构建位于 `apps/web/dist`。macOS 在 `apps/client` 内执行 `npm exec -- tauri build --ci --debug --bundles app --config '{"productName":"WeNote Editor Header","identifier":"com.wenote.desktop.localtest.editorheader","plugins":{"wenote-local-test":{"port":18976}}}' -- --locked`。从任务根目录执行 `open 'target/debug/bundle/macos/WeNote Editor Header.app'` 可启动测试包，绑定 `http://127.0.0.1:18976`。不覆盖正式客户端。

### 系统 WebView 补测

2026-12-16，单独开启 `WENOTE_TEST_NATIVE_DESKTOP=1`。初次直接启动未打包的 macOS 二进制时，WebKit 登录页恢复出与指定主机名不同的服务地址，退出 1。切换回环地址或临时用户目录后仍有回报超时。随后用一次性本地启动脚本把每次编译的测试程序放进独立 `.app`，沿用用例生成的唯一标识并本机签名，未修改原有测试及其断言。

- `WENOTE_TEST_NATIVE_DESKTOP=1 WENOTE_TEST_ORIGIN=http://127.0.0.1:18976 node --import ./dist/local/qa-bundle.mjs --test --test-name-pattern='系统 WebView' apps/web/tests/journal-settings-sync.mjs` 退出 0。系统窗口内成功登录、同步笔记、检查模板选项和右键目标目录。
- 使用同一启动方式运行临时的 `dist/local/native-heading.mjs`，保留上述用例并补充打开 `mermaid测试.md`、逐段无截断、单行无溢出、模式可用、分享折叠及从更多找到笔记信息的断言，退出 0。正式回归保留在 `apps/web/tests/note-heading.mjs`。

## 首次交付

2026-12-16 `DELIVERED`。在 `codex/bugfix-editor-header-20261216` 交付受测提交 `f19ab96d0e9d7f92a5d529bf27a495cd8969a869`，保留任务工作区和独立服务，待用户验收。提交前暂存区空白检查通过。提交后 `git diff --check bce7861..HEAD`、聚焦回归、macOS 签名校验、状态和健康检查均退出 0。再次用普通账号从登录页打开示例，并验证长标题弹层。以下验收信息仅涉及本机测试库。

| 角色 | 登录地址 | 账号 | 验证结果 |
| --- | --- | --- | --- |
| 普通用户 | [打开示例笔记](http://localhost:18976/?vault=shpx7ehx&note=file_f680ecbbda79ad088c6975e352e7a924) | `header@example.invalid` | 通过网页表单登录，自动进入 `mermaid测试.md`。密码随交付消息提供。 |

1. 在运行本地服务的电脑打开上面的链接并登录，将窗口宽度调至 390px 和 320px。在「编辑模式」中选择「可视化编辑」，确认文件名完整、返回可用、更多内可加星、分享、查找、看笔记信息及打开助手。
2. 修改文字，点「完成」保存，检查可返回预览。打开[长标题笔记](http://localhost:18976/?vault=shpx7ehx&note=file_315e68d416fd175815f957dddb3e6903)，确认末尾 `-v3.md` 可辨识，点标题查看全名。
3. 拉宽窗口并开合助手，确认正文列宽增减时原地调整操作数量，草稿仍在。桌面独立测试包可用同一账号和服务登录。

## Android 补充验收

2026-12-16 `CHANGES_REQUESTED`。用户补充「安卓也测试下吧，我按照了安卓studio」。沿用任务分支、修复提交 `f19ab96` 和端口 `18976`，在 Android Studio 已安装的 Android 17 API 37 ARM64 系统镜像上使用隔离的模拟器。先验证应用安装、登录和打开笔记，再检查以下结果。

- [x] 手机竖屏和窄屏显示示例标题，长标题可以查看全名，打开菜单后能找到移入的功能。
- [x] 编辑后仍可保存，系统返回只关闭当前面板，旋转屏幕或改变可用宽度后草稿仍可用。
- [x] 记录设备、构建方式、验收结果、截图及实际覆盖边界。使用任务专用环境，保留用户原有虚拟手机和数据。
- [x] 390px 的「更多操作」中，「笔记信息」与「加星」左边缘对齐。
- [x] Android 安装版在软键盘弹出时，可点中插件文档顶栏的「保存」，重新打开后读到修改。

### 设备与复现

按用户提供的 Android Studio 环境创建专用 AVD `Header18976`，序列号 `emulator-5582`。Android 17（API 37），Google Play ARM64，1080 × 2400、420 dpi，系统 WebView `145.0.7632.218`。尺寸单位为 WebView 的 CSS 像素。原有虚拟机未启动或清空。本轮仅覆盖该镜像，未覆盖实体机、其他 Android 版本、x86 或 BlueStacks。平板场景为调整模拟显示尺寸后的应用内多栏布局。

- 对照包来自已验收的 `FIX-20261215-mind-canvas`。`git diff --exit-code 111149f bce7861 -- apps` 退出 0。用同一镜像和内容分别打开 `mermaid测试.md`，切到可视化编辑。旧包的标题在 411px 下约 58px，在 320px 下宽 0。对旧包运行标题可见性断言，按预期退出 1。
- 在 `apps/web/tests/android.mjs` 增加安装版编辑时标题文本、实际宽度、裁切与操作区重叠检查。首次执行完整 Android 回归退出 1，连续两次选笔记时前一篇尚未打开。改为等到指定标题可见，再发下一次操作。
- 第二次退出 1。插件文件顶栏显示「保存」，WebView 点击中心却被外层 `span` 截获。保留原挂载点，使保存按钮使用行内网格，原 48px 点击区不变。补测点保存、切到另一文档再打开，逐字检查修改。
- 390px 设备截图另发现「笔记信息」文字偏左。补充 `note-heading.mjs` 断言后退出 1，两项起点为 27.8px 和 17px。将图标按钮尺寸和内边距限定在顶栏直接子项，菜单沿用列表样式。新 APK 实测两项均为 27.56px。
- 第三次 Android 回归通过插件保存及重开，在冲突副本检查退出 1。WebView 直接填充可编辑区域后仍有旧文本「第一版」。改用编辑器的全选和键盘输入，并在输入及切换文档后检查全文相等。服务器上的原笔记和冲突副本仍分别精确匹配。

### 构建和复测

从本任务工作区加载 `dist/local/android/env.sh`，使用 Android Studio 的 JBR、工作区内 NDK `27.2.12479018` 与 `aarch64-linux-android` 工具链。在 `apps/client` 依次执行下列命令。第一份包专供用户验收，第二份使用仓库测试要求的包名，仅装到任务虚拟机。构建、`apksigner verify`、`adb -s emulator-5582 install -r` 及安装后文件 SHA-256 比对均退出 0。

```sh
npm exec -- tauri android build --ci --apk --debug --target aarch64 --config '{"bundle":{"android":{"debugApplicationIdSuffix":".editorheader"}}}'
npm exec -- tauri android build --ci --apk --debug --target aarch64
```

| 验证命令或项目 | 结果 |
| --- | --- |
| `WENOTE_API="$PWD/dist/local/wenote-api" ANDROID_SERIAL=emulator-5582 node tests/e2e/desktop.mjs --android` | 第四次退出 0。8 项 Rust 集成测试及 APK 登录、切库、双链、编辑、离线、MCP、系统文件选择器、打印与分享面板、插件保存、后台同步、冲突恢复、图片分片和 ZIP 下载通过。未发出分享。 |
| `ANDROID_SERIAL=emulator-5582 node apps/web/tests/native-editors.mjs --android` | 退出 0。思维导图长按备注、笔记信息布局、保存、Markdown 可视化编辑、离线重启及服务端同步通过。 |
| 安装版专项脚本 `bash "$WORK/qa-focus.sh" final reset-fixture` | 退出 0。320、359、360、390、411、479、480、560px 竖屏，914px 横屏，1074px 多栏下正文宽 642px。常用触控区至少 48px，短标题完整且不与按钮重叠。已验证菜单、系统返回、加星、笔记信息、助手、软键盘、旋转草稿、保存、冷启动与 API 回读。长标题保留 `-v3.md`，点按可看全名。 |
| `npm run build --prefix apps/web`、`WENOTE_TEST_ORIGIN=http://127.0.0.1:18976 node apps/web/tests/note-heading.mjs`、`python3 apps/web/tests/android-assistant-header.test.py` | 全部退出 0。两次 Android 构建也分别成功执行 `build:desktop`。 |
| `WENOTE_API="$PWD/dist/local/wenote-api" node tests/e2e/desktop.mjs --browser`、`cd apps/web && node --test --test-concurrency=1 tests/*.test.mjs` | 均退出 0。浏览器套件按默认配置跳过独立 macOS 系统 WebView 日记用例，该用例已在首次交付单跑。86 项单元测试全过。 |
| 使用同一测试地址运行 `desktop-updater.mjs`、`starred-notes.mjs`、`theme.mjs`、`ios-entry.mjs` | 各退出 0。旧版本 426 升级提示由桌面入口测试覆盖，未改变最低客户端版本。 |

自审覆盖本轮产品、回归代码及任务记录。仅调整顶栏内插件保存按钮和笔记信息图标的样式范围。浏览器、实际 WebView 和服务端回读的结果一致。420 dpi 竖屏中，标题可用宽度在 411px 下约 224px，在 320px 下为 176px，显示「完成」时仍有 128px。截图与测量记录在 `dist/local/android/{before,final,acceptance}`。`git diff --check`、`git diff --exit-code v1.9.1 -- services/api apps/web/src/preferences.ts` 均退出 0。未更改发布配置或数据结构，沿用前述升级、回滚计划。

### Android 交付

2026-12-16 `DELIVERED`。受测提交 `f64033379b0f260429d5f46d3b94130a7230108c`，沿用本记录开头的分支、工作区和本地服务。提交后标题栏聚焦回归、健康检查与安装包比对通过。验收包 `dist/local/android/packaged/isolated.apk` 的 SHA-256 为 `24d0e7cba482c8c2d7aa7a23be74992829db879d51a3e2b888fd2759bbcd0fe5`。标准包 `dist/local/android/packaged/standard.apk` 的 SHA-256 为 `8a2b00a98fb0da92eb9de26e3d9bb7af8628c8e22aeeb7dc03cb284c1b389839`。验收包另存为 `WeNote-Header-arm64-debug.apk`，与模拟器中安装的文件一致。仅保留独立包名的验收应用供用户操作。

```sh
source dist/local/android/env.sh
adb -s emulator-5582 install -r dist/local/android/packaged/isolated.apk
adb -s emulator-5582 reverse tcp:18976 tcp:18976
adb -s emulator-5582 shell am start -W -n com.wenote.desktop.editorheader/com.wenote.desktop.MainActivity
```

已在带窗口的任务模拟器中用 `header@example.invalid` 登录 `http://127.0.0.1:18976`，打开 `mermaid测试.md` 的可视化编辑界面。密码随交付消息提供，电脑可用[同一示例](http://localhost:18976/?vault=shpx7ehx&note=file_f680ecbbda79ad088c6975e352e7a924)。在模拟器里点标题看全名，点「更多操作」查看收纳项，输入正文后检查「完成」和标题能同时显示。端口转发只对该模拟器生效。保留环境待验收，未合入主分支。

## 验收与合入

2026-12-16 16:37（北京时间）`ACCEPTED`。用户确认「验收完毕」。本次验收包括窄屏笔记标题栏及安卓补测修复，最终受测提交为 `f64033379b0f260429d5f46d3b94130a7230108c`，交付记录为 `c9d737a`。主工作区和任务工作区均干净。`git merge-base --is-ancestor main HEAD`、`git diff --exit-code f640333 HEAD -- . ':(exclude)docs'`、`git diff --check bce7861..HEAD` 均退出 0。合入前用 `WENOTE_TEST_ORIGIN=http://localhost:18976 node apps/web/tests/note-heading.mjs` 复测，退出 0，标题布局、触控菜单、保存重试、加星、助手和分屏均通过。

2026-12-16 16:39（北京时间）`MERGED`。主工作区执行 `git merge --ff-only codex/bugfix-editor-header-20261216` 退出 0，本地 `main` 从 `bce7861` 快进至 `c6d2aed`。`git merge-base --is-ancestor` 已确认受测提交 `f640333`、交付记录 `c9d737a` 和任务分支均已合入。`git diff --exit-code f640333 main -- . ':(exclude)docs'`、`git diff --check bce7861..main` 均退出 0。未推送远端。

[本机验收归档](../../dist/accepted/FIX-20261216-editor-header/) 保留了独立验收 APK、标准 APK、首轮 macOS 测试包、网页与客户端资源、移动端截图、测量记录、回归日志、服务程序及停服后的隔离验收数据。两份 APK 与受测哈希一致。文件比对、`shasum -a 256 -c SHA256SUMS`、`unzip -tq`、`codesign --verify --deep --strict` 和 SQLite `PRAGMA quick_check` 均通过。归档仅保留在本机受限目录中，未纳入 Git。

按模拟器名称、端口和任务目录核对后，移除 `emulator-5582` 的端口转发并关闭专用 `Header18976`。原有 Android Studio 虚拟机保持原状。任务工作区执行 `./scripts/local.py stop` 退出 0，确认 `18976` 端口已释放。停止工作区专用 Gradle 守护进程并复查 Git 状态后，`git worktree remove`、`git branch -d` 均退出 0。任务工作区与分支已移除，以上临时验收地址已停用。
