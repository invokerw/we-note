# 个人设置中的模板目录选择

2026-12-09 登记，类型 `feature`，基线 `main@56d16a8`。在 `codex/feature-template-directory-picker-20261209` 分支验收，worktree 为 `/Users/weifei/.codex/worktrees/template-directory-picker-20261209/we-note`。Web、桌面、Android 和 iOS 复用同一设置页。

> 模板目录的设置应该在单独的一项，后面的文本框应该变为选择框

## 范围和验收条件

- [x] 「个人设置」有独立的「模板目录」分类。日、月、年默认正文模板在「日历与日记」设置。
- [x] 目录下拉框可选笔记库根目录、已有文件夹及其子目录，显示完整相对路径。空文件夹也可选，目录列表排除文件。旧设置中尚未出现在库里的目录可以回显。
- [x] 选择目录即保存到当前笔记库。刷新后仍然生效，创建文档和日记使用所选目录的模板。两个分类的修改分别保存，保留对方的设置。
- [x] 在宽屏浅色和手机深色界面实际操作选择框，验证选中项和逐层返回。验收环境提供普通账号和预置文件夹。

沿用工作区 `ConfigProvider`、个人设置分类导航、Ant Design `Select` 的共享 `Choice` 封装与 Mantine AppShell 布局。此次范围是共享前端的目录选择和本机保存。

### 12 月 9 日验收反馈：写入三个默认模板

> 日记中的默认正文模版中的 每日记录月度复盘与年度回顾还有没有地方可以修改啊。你看看这个如何解决呢
>
> 修改成这样吧。设置了模板目录之后。可以在日记设置中添加一个按钮。写入默认这三个模版

- [x] 「日历与日记」在默认正文模板旁提供一个「写入默认模板」按钮。无论当前选中日、月或年，一次点击都把 `每日记录.md`、`月度复盘.md`、`年度回顾.md` 写入当前笔记库已选的模板目录，支持根目录和子目录。
- [x] 文件正文使用三个内置样例的 Markdown 源文，保留变量和函数。写入后可在当前设置直接选择文件，也能在普通笔记编辑器修改，用于随后新建的笔记。
- [x] 重复写入只补缺失文件，保留已有文件的正文和版本。提示写入或保留的数量，写入中断后可重试。保留当前日记设置和表单中尚未保存的选择。
- [x] Web 和安装版共用 Ant Design 按钮、模板目录设置和既有的仅新建接口，验证安装版离线写入。

### 12 月 9 日追加反馈：设置同步与右键新建

> 刚才我发现日记的设置在桌面端修改了，但是在手机端apk打开还是默认设置、你也修复一下
>
> 还有桌面端右键新建没有从模版创建的按钮也加上。注意检查所有客户端与网页效果。手机端需要使用ci构建出ipa与apk验证。不能使用手机端网页

- [x] 修复同账号同库在桌面修改、手机重开后显示出厂值的问题。日记目录、各周期命名和模板、模板目录、快捷栏可见性可在各端读取。旧版已修改的设置可迁移，新的空设备优先读取云端，切库和切账号隔离。
- [x] 离线可用缓存、保存修改，恢复连接后继续同步。不同设备修改不同字段可合并。服务端按用户和库鉴权，在原有库升级后验证读写和回滚。
- [x] 网页和桌面文件夹、文件及目录空白处的「右键 → 新建 → 从模板创建」复用创建窗口，以右键位置确定目录。安装版的触控操作菜单使用同一入口。
- [x] 验收桌面网页、桌面客户端和原生手机应用。从同一份代码通过 CI 生成 Android APK 和 iPhone IPA 并核对产物，在 BlueStacks 安装 APK，在可用 iOS 设备或 iPhone 模拟器运行相同提交的原生客户端。分别注明真机、模拟器和 CI 验证范围。
- [x] 在具备 Xcode 模拟器签名的 CI 原生包上复查 iPhone 应用关闭期间的新设置。标准签名的 CI 原件已通过此测试。

### 追加反馈：只选择空白或模板文件

用户要求移除三个内置样例选项，保留「写入默认模板」，并明确授权推送 `.github/workflows/ios-test-packages.yml` 到同一公开验收分支、重跑 iOS CI。

- [x] 「默认正文模板」和「从模板创建」的正文选择框只列出「空白」与当前模板目录及其子目录中实际存在的 Markdown 文件。空目录只有「空白」。切换目录后移除旧目录文件与已删除的文件。
- [x] 写入按钮生成的三个 `.md` 只作为普通模板文件出现。新建笔记读取用户编辑后的文件内容。旧版 `day`、`month`、`year` 在当前目录有对应文件时使用该文件，否则显示空白。保留已选文件丢失时的创建提示。
- [ ] 在原分支重建网页和桌面应用，在同一公开验收提交通过 CI 构建两个 Android APK、iPhone IPA 和修正签名的模拟器应用。用实际原生应用核对选项及 iPhone 冷启动同步。

## 兼容性与升级

对照正式版 `v1.8.0`，沿用按服务器、账号和笔记库分组的本机日记设置键、目录相对路径和 Markdown 文件。升级时替换 Web 或安装版前端，用已有设置验证根目录、旧自定义目录、日记命名和默认模板。回滚可恢复 v1.8.0 客户端读取同一份设置。服务端数据格式、同步协议和版本门槛沿用原部署配置，升级提示由既有版本策略处理。发布说明登记模板目录的新入口。

## 验证与交付计划

从任务 worktree 运行 `./scripts/local.py start --port 18976`。先在 `apps/web/tests/journal-templates.mjs` 的真实页面记录失败，再实现和复测。运行模板、日历、安装版前端回归及 Web 单测，构建网页和安装版前端。验收服务、构建产物和日志保留在本目录。

## 记录

- 2026-12-09 `PLANNED`。从已归档原模板功能的主线登记本轮设置改动，采用任务分支验收。
- 2026-12-09 `IN_PROGRESS`。从设置、创建笔记两个入口增加 Chrome 回归，覆盖历史值、目录筛选、独立保存和根目录选择。
- 红阶段 `WENOTE_TEST_ORIGIN=http://localhost:18976 node apps/web/tests/journal-templates.mjs` 退出 1。基线网页已打开个人设置，在 6 秒内找不到「模板目录」分类按钮。
- 拆分后，模板回归在并行构建时一次等待「主持人」超时。核查了保存后的三个周期和刷新后的目录，单独复跑通过。回归现在等到日记表单显示「已保存」再离开。
- 自审补测本地存储写入失败。相同模板回归退出 1，独立分类仍显示原日历页的错误文案。改为通用保存提示，并验证选中项回退和再次选择。
- Android 返回键用例首次退出 1，测试在选项收起前立即按了返回。改为等列表收起再返回分类，分别断言下拉打开和收起两种状态。

## 复测和自审

下表命令均从任务 worktree 执行，退出状态均为 0。访问本机服务的浏览器脚本设置 `WENOTE_TEST_ORIGIN=http://localhost:18976`。构建与浏览器测试日志位于 `dist/local/`。

| 命令 | 验证结果 |
| --- | --- |
| `node apps/web/tests/journal-templates.mjs` | 验证旧目录回显、父子及空目录、根目录、切库隔离、空库默认值、保存失败与重试。选中目录后重进笔记库，从模板创建只列出该目录范围内的自定义模板。日月年默认模板、正文和手机宽度回归通过。 |
| `node apps/web/tests/journal-calendar.mjs`、`node apps/web/tests/personal-settings.mjs` | 日记目录与命名、旧文件夹设置升级、未保存笔记、设置分类和返回交互通过。 |
| `node apps/web/tests/android-entry.mjs`、`node apps/web/tests/macos-local-test.mjs` | 在任务安装版前端验证 Android 返回回调逐层关闭下拉与设置、从本地库选择文件夹，以及 macOS 测试入口的离线模板、重开和重新登录。两项均使用模拟的原生接口。 |
| `node --test --test-concurrency=1 tests/*.test.mjs`（`apps/web/`） | 78 项通过。 |
| `npm run build --prefix apps/web` | 类型检查、Web 生产构建通过，产物 `apps/web/dist/`。 |
| `npm exec -- tauri build --ci --debug --bundles app --config '{"productName":"WeNote Template Directory","identifier":"com.wenote.desktop.localtest.templatedirectory","plugins":{"wenote-local-test":{"port":18976}}}' -- --locked`（`apps/client/`） | 构建安装版前端 `apps/client/dist/` 和独立 [macOS 验收应用](<../../dist/accepted/FEAT-20261209-template-directory-picker/WeNote Template Directory.app>)。`codesign --verify --deep --strict 'target/debug/bundle/macos/WeNote Template Directory.app'` 通过。 |
| `git diff --exit-code v1.8.0 -- services/api/internal crates/sync-core/src`、`go test -mod=readonly ./internal/httpapi -run 'TestClientVersionGate\|TestNewClientVersionPolicy'`（Go 命令位于 `services/api/`） | 存储与同步实现与发布版一致，服务端最低版本门槛和升级提示策略回归通过。 |

自审检查了 Web 和本地笔记库传入的目录来源、两个页面独立保存的字段、旧设置读取、弹层挂载和失败时的回显。目录枚举复用 `foldersOf`，写入时读取当前库最新的设置，保留另一页已保存的字段。

## 验收入口

1. 登录 [模板目录验收笔记库](http://localhost:18976/?vault=5n7k06f1)。普通账号 `template-directory-review@example.invalid` 已在 Chrome 和 BlueStacks 上用密码登录，密码随交付消息提供。
2. 打开「个人设置 → 模板目录」，可选择 `工作/会议`、`工作/例行`、空文件夹 `收件箱` 或笔记库根目录。选择 `工作/会议` 后，在「新建 → 从模板创建」可选 `工作/会议/例会纪要.md`，预览会显示「议题」输入框。切到根目录后，库内其他文件夹的 Markdown 也可选。
3. 桌面 Chrome 1280 × 800 浅色检查了可点击区域，选中根目录后刷新回显。在 BlueStacks 的 Android Chrome 上用触控完成了嵌套目录选择、模板筛选、深色根目录选择和重开设置。桌面应用提供已签名的本地测试包，Windows 和 iOS 原生运行不在本轮实测范围。[桌面截图](../../dist/accepted/FEAT-20261209-template-directory-picker/evidence/template-directory.png) · [Android 深色截图](../../dist/accepted/FEAT-20261209-template-directory-picker/evidence/template-directory-android-dark.png)

服务由 `./scripts/local.py start --port 18976` 启动。`./scripts/local.py status` 显示 PID `49589`，`curl -fsS http://localhost:18976/healthz` 返回 `{"status":"ok"}`。任务数据在 `services/api/data/`，日志在 `dist/local/server.log`。用户验收期间保留服务和 BlueStacks 端口映射。验收通过后在任务目录执行 `./scripts/local.py stop` 并移除模拟器的 `tcp:18976` 反向映射。

2026-12-09 `DELIVERED`。任务分支受测提交 `9d592b9`，完整差异自审及 `git diff --cached --check` 通过。独立服务、worktree、验收账号和产物已就绪，等待用户验收。

2026-12-09 `CHANGES_REQUESTED`。用户将编辑入口具体定为在日记设置里一次写入三个样例。在原 worktree 延续任务，沿用按库的模板目录、普通 Markdown 文件和版本机制。先在现有模板浏览器回归复现缺少按钮，再实现并复测。

补充反馈要求修复跨端设置和右键菜单。已有页面可重现两项现象，旧版仅访问 localStorage，右键子菜单的创建清单缺少模板项。升级计划为先部署支持账号库设置的服务，再升级网页和客户端，将已有本机设置带到账号库；旧版仍读取已有本机值，服务端回滚保留新增设置记录和原有笔记。

红阶段：`WENOTE_TEST_ORIGIN=http://localhost:18976 node apps/web/tests/journal-settings-sync.mjs` 退出 1，三个独立用例分别等不到第二台设备的目录、写入按钮、右键模板菜单项。`go test -mod=readonly ./internal/httpapi -run '^TestJournalSettingsSync$'` 退出 1，账号库日记设置接口返回 404。

本轮实现使用账号与库的组合键独立保存日记设置。旧设备只补云端缺少的字段，新编辑按字段合并。安装版用绑定服务器的原生命令交换设置，使用同一份本机缓存离线工作。桌面网页的三个新增回归场景全部通过，既有日历、模板、项目菜单和 macOS 离线回归通过。`go test -mod=readonly ./...`、Web 78 项单测、`cargo check --locked -p wenote-desktop --lib` 及 macOS 打包退出 0。服务在原端口重建，PID 64504。

差异自审核对首次迁移、损坏缓存、离线重连、按字段合并、文件仅新建和右键目标目录。自审中修复损坏 JSON 时的旧目录及可见性恢复，将旧客户端测试固定在独立空库，并让双设备回归先等在线设备的保存回执。Android 测试工作流可选择独立安装 ID 以在同一模拟器并排验收。下一步验证 CI 手机产物和原生客户端界面。

## 本轮交付进度

2026-12-09 `IN_PROGRESS`。功能受测提交为 `54a7670`。从原分支运行 `WENOTE_API=dist/local/wenote-api node tests/e2e/desktop.mjs --browser` 退出 0，包含真实服务、全套桌面浏览器回归及安装版前端模拟原生接口的回归。`codesign --verify --deep --strict` 验证最终 macOS 应用通过。使用普通验收账号经网页密码登录，在 `工作/例行` 写入三个模板、分别绑定日月年默认值，再从服务器读回 `跨端日记` 及三个路径。根目录、重名保留和旧设置迁移见聚焦回归。模板编辑与右键窗口已核对。[设置截图](../../dist/accepted/FEAT-20261209-template-directory-picker/evidence/journal-write-settings.png) · [右键截图](../../dist/accepted/FEAT-20261209-template-directory-picker/evidence/journal-context-menu.png)

为 CI 的已安装 Android 应用补充冷启动读取、重复写入模板、保存后从服务端读回断言，`node --check apps/web/tests/android.mjs` 退出 0。实际运行需 `android.yml` 的原生模拟器。手机端正式验收使用 CI APK、iPhoneOS IPA 和同源码 iPhone 模拟器构建。本机当前仅有 iOS 模拟器可用，IPA 工作流产物为未签名 iPhoneOS 包。

CI 尚未运行。自动审批拒绝推送到公开的 `invokerw/we-note`，理由是需要用户明确同意公开本轮尚未发布的文件。CI 快照只包含源代码、构建和测试，排除本地任务文档、账号数据、截图和日志。原生 macOS 窗口验收时 Orca 返回 `screen_locked`，解锁后可继续实点。验收环境保持运行，当前不标记为已交付。

2026-12-09 用户已明确允许推送。已将 26 个源码、构建和测试文件推至 `codex/test-journal-clients-20261209@6fed1b7`。任务文档和测试数据留在本机。GitHub 已启动 [桌面和网页](https://github.com/invokerw/we-note/actions/runs/48241425506)、[桌面安装](https://github.com/invokerw/we-note/actions/runs/48241425622)、[Android 安装回归](https://github.com/invokerw/we-note/actions/runs/48241505616)、[独立 APK](https://github.com/invokerw/we-note/actions/runs/48241503146)、[iPhone IPA](https://github.com/invokerw/we-note/actions/runs/48241505882) 和 [iPhone 模拟器包](https://github.com/invokerw/we-note/actions/runs/48241508192)。已启动本次独立的 iPhone 17 模拟器和 macOS 客户端。

独立 APK 首轮 CI 在两个 ABI 的包名检查退出 1，已完成编译和签名但未上传。将独立安装标记写入本次 runner 的 Gradle 项目属性，让 Tauri 启动的 Gradle 明确读取该值。CI 输出实际包名并继续严格核对与预期名称相等。原有构建默认使用正常包名。

标准 Android 原生回归首轮在登录风格按钮的触控范围断言退出 1。原生 iPhone 首次启动也显示了默认公共服务的可选升级窗口，遮住登录表单。Android 的新登录场景在检查布局前选择本次临时测试服务，保留原有触控断言和服务器选择表单用例。

第二次构建明确输出实际 ID 为 `com.wenote.desktop`。核对锁定的 Tauri CLI schema 和生成器，CLI 会按 `bundle.android.debugApplicationIdSuffix` 重写 Gradle。独立包改用该官方构建选项，恢复原 Gradle 文件。iPhone 原生测试已复现另一项冷启动问题，客户端能从缓存读回桌面设置，但没有存下刷新凭据，后续在线设置无法刷新。将验证关闭程序期间的跨端变更与重新登录凭据恢复。

原生 iPhone XCTest 已验证 Mac 设置的快捷栏关闭、模板目录、月模板和重复写入。冷启动在线复查发现，模拟器无签名构建缺少 WebKit 保存刷新凭据所需的应用身份，系统记录 `Cannot store WebCrypto master key, error -34018`，不影响已保存的本地笔记。用 Xcode 的标准模拟器构建在本机确认会链接 `__TEXT,__entitlements`。仅调整模拟器 CI 为标准签名构建，并在产物中验证此段和签名；真机 IPA 继续使用原有构建。

macOS CI 两次在重复写入前等不到按钮，聚焦回归为读取未保存选项而额外打开下拉并按 Escape，在原生对话框里会受关闭动画时序影响。改为断言触发控件中可见的已选模板文本，保留完整的两次写入与文件版本断言。

为核对三个桌面系统的实际系统 WebView，桌面 CI 在临时目录复制安装版的生产资源，追加一个仅用于此轮测试的操作脚本，按平台启动真正的 Rust/Tauri 程序。通过业务接口创建独立笔记库，检查目录、写入两个计数、快捷栏回传和右键目标目录。验收包和发布包都不包含该脚本。

首轮桌面原生检查发现 macOS 默认构建覆盖选择的服务地址，Windows 绝对盘符路径可能被识别为 URL。临时应用显式使用普通客户端配置及同盘相对资源路径。网页测试相邻验证两次写入后再通过 API 检查三个文件，以便记录同一连续操作阶段。

## 原生安装包与交叉验收

- 受测业务代码 `54a7670`，手机构建来源为公开验收分支提交 `6362b74`。CI 严格核对 Android 独立 ID、ABI、签名和 iPhoneOS 包体。普通 ARM64、x86_64 的独立安装包及 IPA 留在 `dist/local/ci-6362b74/`。
- [Android 双 ABI 构建](https://github.com/invokerw/we-note/actions/runs/48244603122) 成功。[已安装 APK 的冷启动回归](https://github.com/invokerw/we-note/actions/runs/48243423910) 在临时账号 / 笔记库中验证桌面设置、重复写入和手机更改写回，完整 Android 回归成功。将 CI ARM64 原件装入 BlueStacks 后，与设备内 APK 的 SHA-256 同为 `199dbd50837a2c1ef3583af138f7062a987db5565d98a83c86c65f89680f5028`。APK 重开后读到停用期间修改的月记格式、Mac 上关闭的快捷栏、离线在「收件箱」写入三个文件与重复保留、离线改目录联网写回、触控从模板创建到 `工作/会议/未命名.md` 全部通过。[Android 设置截图](../../dist/accepted/FEAT-20261209-template-directory-picker/evidence/journal-android-settings.png) · [Android 菜单](../../dist/accepted/FEAT-20261209-template-directory-picker/evidence/journal-android-menu.png)
- [iPhone IPA](https://github.com/invokerw/we-note/actions/runs/48244602143) 将 `com.wenote.ios` 的 `iPhoneOS` ARM64 包打包成功。本机解包再次核对，SHA-256 为 `4b1bbe82094b3bb2b99aa2672466af9a0727429a0851b122de0676da12dcdb63`。IPA 未签名，本机可用移动设备为模拟器。
- [CI 原生模拟器包](https://github.com/invokerw/we-note/actions/runs/48244602734) 在新建的 iPhone 17 上通过 XCTest 的登录、在线双向设置、三个同名模板保留、菜单目标目录及重启缓存测试。[iPhone 设置](../../dist/accepted/FEAT-20261209-template-directory-picker/evidence/journal-iphone-settings.png) · [iPhone 菜单](../../dist/accepted/FEAT-20261209-template-directory-picker/evidence/journal-iphone-menu.png)。另一个独立 XCTest 专门在 iPhone 应用关闭期间更改月记格式，原 CI 包未通过。系统明确报告 WebKit 钥匙串无授权。候选模拟器工作流改用 Xcode 标准签名，在相同测试设备以同一代码构建的 `dist/local/ios-standard/WeNote.app` 中，XCTest 已验证冷启动会获取新格式，手机开关两次更改都已同步回服务端。公开该额外工作流需要对 `.github/workflows/ios-test-packages.yml` 的明确授权，候选修复提交 `a661893`。
- macOS 原生应用密码登录验收账号后，可见云端月模板 `工作/例行/月度复盘.md`、重复写入保留三个文件。点击快捷栏开关后，Android、iPhone 的实际安装版均读回正确值。[macOS 截图](../../dist/accepted/FEAT-20261209-template-directory-picker/evidence/journal-macos-settings.png)。[桌面安装 CI](https://github.com/invokerw/we-note/actions/runs/48244462532) 在 macOS ARM、Intel 和 Windows 完成安装与重启回归。
- `./scripts/local.py status` 返回 `http://localhost:18976`、PID `64504`。账号 `template-directory-review@example.invalid` 可登录验收库 `5n7k06f1`。本轮开发和验收分支保留至用户确认。

### 桌面与网页实测

- [Windows 原生窗口与网页](https://github.com/invokerw/we-note/actions/runs/48248717655/job/148113512742) 和 [Linux 原生窗口与网页](https://github.com/invokerw/we-note/actions/runs/48248717655/job/148113513063) 在公开验收提交 `d3df1f2` 上完成整套 CI。系统 WebView 均运行了独立账号登录、读取桌面设置、两次点击默认模板、设置回传及右键目标目录检查。
- 在本机用相同的原生验收脚本单独构建临时 macOS 应用，`node --test --test-name-pattern='系统 WebView' dist/local/journal-native-local.mjs` 退出 0，1 项通过，0 项跳过。结果保存在 `dist/local/journal-native-desktop-e2e.log`。本机 `WENOTE_API=dist/local/wenote-api node tests/e2e/desktop.mjs --browser` 退出 0。另以真实鼠标右键点击列表的根目录空白和 `工作/` 空白，目标分别为 `未命名.md` 和 `工作/未命名.md`。
- macOS CI 首次在选文件模板后寻找「主持人」时超时。相同完整用例在本机通过，额外以 4 倍 CPU 降速和 400ms 源文件延迟复查，也能从错误模板切回正确模板、填写「主持人」、创建并读回笔记。已发起同提交的 macOS 单任务重跑。

[macOS 单任务复测](https://github.com/invokerw/we-note/actions/runs/48248717655/job/148120387739) 退出 0。模板切换与输入字段、新旧设置和离线合并、两次写入、右键目录、真实系统 WebView 均已执行且通过。[三平台整套桌面与网页 CI](https://github.com/invokerw/we-note/actions/runs/48248717655) 的最终结果为 `success`，提交 `d3df1f2`。以 Git 核对两次 CI 提交 `6362b74..d3df1f2`，唯一差异为桌面回归测试，客户端与服务端运行代码一致。验收账号经密码登录重新核对，笔记库内已绑定三个可编辑模板，月记格式恢复为 `YYYY-MM`。安卓、iOS 设备验收均使用原生客户端。尚待公开授权的项目仅为在修正签名的 iOS CI 包上重新验证关闭应用期间的变更。

2026-12-09 `CHANGES_REQUESTED`。在原任务继续调整模板来源，沿用现有账号库设置格式。开始选项、旧值与创建内容的红阶段回归。

红阶段在旧网页运行 `node --test --test-name-pattern='两个正文选择框' apps/web/tests/journal-settings-sync.mjs`，退出 1，实际列表多出三个内置项。公开工作流修正提交 `262e7e1` 的 [iOS 模拟器 CI](https://github.com/invokerw/we-note/actions/runs/48255014984) 通过。新装该 CI 原件后 `Run11.xcresult` 的原生冷启动与双向设置 XCTest 通过。在同一原件加入选项检查后，`Run12.xcresult` 准确复现旧程序仍有「每日记录」。

绿阶段两个入口共用目录过滤，旧样例标识只解析为当前目录实际存在的文件。目录外文件不读取，已选文件暂时不可见时保留阅读密码与缺失文件的恢复路径。自审核对文件列表刷新、保存其他设置时的缺失文件引用、根目录、子目录、大小写扩展名以及旧值处理。已删除复制内置样例的旧分支。`journal-settings-sync.mjs` 网页 4 个场景通过，另用 `WENOTE_TEST_NATIVE_DESKTOP=1` 从真实 macOS 窗口验证写入前后的选项与右键目标。`journal-templates.mjs`、78 项 Web 单测、两种生产前端构建和 macOS 包签名检查均通过。`WENOTE_API=dist/local/wenote-api node tests/e2e/desktop.mjs --browser` 在打包完成后顺序执行退出 0。修改生成的 `每日记录.md` 后日记预览读取了修改后的正文。

### 仅列模板文件的验收进度

任务提交 `31bc73b`。验收库的 `工作/例行` 目录下有周报和写入的三个样例。网页设置和右键创建窗口实际打开后，都只有「空白」和四个 Markdown 文件。macOS 系统 WebView 另在独立空库验证了目录为空、写入、重复写入和右键目标目录。[设置下拉](../../dist/accepted/FEAT-20261209-template-directory-picker/evidence/journal-files-web-options.png) · [创建下拉](../../dist/accepted/FEAT-20261209-template-directory-picker/evidence/journal-files-web-create-options.png)

用户授权的模拟器签名工作流已推到公开验收提交 `262e7e1`。在专用 iPhone 17 中新装 [CI 原件](https://github.com/invokerw/we-note/actions/runs/48255014984)，安装后校验可执行文件一致，`Run11.xcresult` 的冷启动和双向设置同步通过。给同一个包增加新选项断言后，`Run12.xcresult` 如预期发现多出「每日记录」。BlueStacks 上已安装的旧 CI APK 也复现三个多余选项，设备内包 SHA-256 与 `6362b74` 的 CI 原件一致。[iPhone 冷启动记录](../../dist/accepted/FEAT-20261209-template-directory-picker/evidence/journal-files-iphone-ci-coldstart.log) · [APK 基线记录](../../dist/accepted/FEAT-20261209-template-directory-picker/evidence/journal-files-android-before.log)

同一提交的 [iPhone 真机 IPA 构建](https://github.com/invokerw/we-note/actions/runs/48257264698) 成功。下载后核对归档完整、应用 ID 为 `com.wenote.ios`、平台 `iPhoneOS`、架构 `arm64`。这是未签名的真机包，SHA-256 为 `a51e7c5f4ac454952abfe226e94a69d622c9a37e9ab4ed3d89c4a17ec2e790a0`。界面和同步实测使用上述专用 iPhone 模拟器。[IPA 文件](../../dist/accepted/FEAT-20261209-template-directory-picker/evidence/ci-262e7e1/iphone/WeNote-iphone-unsigned.ipa)

在本机从 `31bc73b` 单独打出原生 iOS 模拟器应用并校验了签名和设备内可执行文件。覆盖原 CI 模拟器安装时出现旧容器存储位置需重新选择的提示。清除该专用模拟器的测试应用后，`RunLocalFilesFresh.xcresult` 以全新安装通过两处实际选择、重复写入、冷启动和双向设置同步。两份截图显示「空白」和 `工作/例行` 中的四个 `.md`。此次新界面实测的构建来源是本地 Xcode。[原生日记设置](../../dist/accepted/FEAT-20261209-template-directory-picker/evidence/journal-files-iphone-local-settings.png) · [原生创建窗口](../../dist/accepted/FEAT-20261209-template-directory-picker/evidence/journal-files-iphone-local-create.png)

公开验收分支目前停留在 `262e7e1`。自动审批拒绝发布 `apps/web/src/journal/TemplateDialog.tsx` 的新差异，原因是原授权文件清单未包含该创建窗口，追加授权仅涵盖 iOS 工作流。新下拉框的跨平台 CI 验收需先取得该文件的公开授权。源码和验收环境保留在原任务分支。[待公开的单文件差异](../../dist/accepted/FEAT-20261209-template-directory-picker/evidence/journal-create-dialog.patch)

## 用户验收与合并

2026-12-09 `ACCEPTED`。用户确认当前版本验收完毕并要求直接合回本地 `main`。确认的功能提交为 `31bc73b`，验收记录为 `1621b42`。最新下拉框已验证桌面网页、macOS 和本地构建的 iPhone 模拟器应用。对应版本的公开 APK、IPA、Windows 与 Linux CI 沿用上节记录的未验证状态，本次按用户确认完成本地合并。

2026-12-09 16:45（北京时间）`MERGED`。本地 `main` 从 `90aa56b` 快进至 `fd1c20a`。已验证 `31bc73b`、`1621b42` 和 `fd1c20a` 都在 `main` 历史中，程序、测试及工作流与受测功能提交一致。合并前的浏览器回归通过 4 项，`TestJournalSettingsSync` 服务端回归退出 0。

网页、macOS 应用、本地 iPhone 模拟器应用、原 CI 安装包、测试记录和验收数据保存在主工作区的[本地归档](../../dist/accepted/FEAT-20261209-template-directory-picker/)。归档安装包与原件校验值一致，两个 Apple 应用签名和 SQLite 完整性快检通过。18976 端口的服务已停止，Android 验收端口映射已解除，专用 iPhone 模拟器已关闭，本地任务分支与 worktree 已清理。
