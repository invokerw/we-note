# WeNote 新应用图标

| 字段 | 内容 |
| --- | --- |
| 任务 ID | `CHORE-20261217-app-icon` |
| 类型与日期 | `feature` · 2026-12-17 |
| 影响端 | desktop / Android / iOS |
| 状态 | `MERGED` |
| 验收方式 | 任务分支验收，使用独立客户端与测试服务 |
| 基线 | `main` · `f76fb3abd80d9f020458c284abefbb43405415f1` |
| 任务分支（已删除） | `codex/chore-app-icon-20261217` |
| 原 worktree（已清理） | `/Users/weifei/.codex/worktrees/app-icon-20261217/we-note` |
| 需要独立服务端 | 无服务端改动，使用独立实例进行客户端验收 |

## 用户原始需求

> 给we-not额设计一个新的图标吧。要比较炫酷的，时髦的

## 需求变更记录

2026-12-17 第二轮反馈

> 额 你参考 notion obsidian 等等图表。不一定非要表现 we。表现note就可以

上一轮用纸带折成 W。本轮参考 Notion、Obsidian 等笔记产品的图标，改用笔记本、纸页或书写动作表达笔记。取消字母造型的限制，保留时髦、有辨识度的目标。首轮图稿归档，供回看。

2026-12-17 第三轮反馈

> 参考小红书的图标，做一个黑色版本的，上面写着小黑书

本轮采用用户点名的中文文字方案。上一轮无文字设计保留作历史参考。

2026-12-17 配色反馈

> 黑白不太好，你觉得是哪种颜色好点

保留黑白母版，继续研究「小黑书」的配色。对比不同底色，给出推荐与理由，等待用户选择。

2026-12-17 七色与炫彩预览反馈

> 你做个七种颜色+一个炫彩颜色。里面分别对应小\*书和小彩书。文字颜色尽量是白色。让我看看效果

按常用的红、橙、黄、绿、青、蓝、紫排列七款单色图标，字标中间一字对应底色，第八款使用「小彩书」和多色渐变。上一轮黑字方案保留为历史稿。

2026-12-17 客户端应用图标选择

> 这个桌面端与移动端是否可以做成选择图标。我希望这个八个都有

本轮把 `b5ddbb0` 的八色预览接入客户端。沿用原 ID、分支与工作区，任务类型转为 feature。

2026-12-17 默认图标补充

> 默认图标小彩书吧

将小彩书设为安装包默认与恢复默认目标，保留七种单色供切换。应用名仍为 WeNote。

## 目标与范围

桌面和移动端从「个人设置 → 外观 → 应用图标」选择八款白字图标。图标是本机设置，不更改应用名、登录身份、同步数据或服务器配置。桌面切换运行时 Dock 或窗口图标，移动端切换主屏幕图标。更新构建时的默认图标，运行时不改写已签名安装包或固定快捷方式。浏览器版保持原状。

## 验收条件

- [x] 新安装、未设置时和恢复默认均显示小彩书。小红书、小橙书、小黄书、小绿书、小青书、小蓝书、小紫书、小彩书均有预览，可切换。
- [x] 系统确认成功才更新当前选项，失败提供提示并保留原选项，处理中阻止重复请求。重开与重启正确反映本机状态。
- [x] 桌面运行时更新图标。iOS 注册七款备选及默认小彩书，Android 连续切换不会关闭当前窗口，切换后保留一个启动入口和原有同步与导出能力。
- [x] 验证桌面、窄屏、浅深色、键盘与错误路径，核对各平台的资源与构建。按实际测试环境标明未验项。

## 兼容性与升级计划

以 `v1.11.0` 为基线。只增加本机图标偏好和打包资源，不触及库文件、服务数据、登录协议或最低版本 1.1.0 及升级提示。安装新包沿用原设置，没有图标偏好时显示小彩书。升级后检查默认项、切换及重开，回滚前恢复默认，换回上一版客户端即可，服务无需变更。发行时确认各端备用资源随包发布。

## 验证计划

先运行图标清单和选择行为测试，再实现原生桥接与打包资源。沿用笔记库 ConfigProvider 下的 Ant Design 控件和 Mantine 外层布局，限客户端入口，检查键盘与手机触控。运行 `npm ci --prefix apps/web`、`npm ci --prefix apps/client`、`npm run build:desktop --prefix apps/web`、Rust 测试与桌面和移动端构建，使用 18984 本地服务及任务独立测试包。复核全部差异后提交。

## 客户端验证记录

- 红阶段 `node --test apps/web/tests/app-icons.test.mjs` 退出 1，旧版 Android 没有八个候选入口，iOS 未配置备选资源。`npm run build:desktop --prefix apps/web` 退出 0，`node apps/web/tests/android-entry.mjs` 退出 1，外观页等待已选「小彩书」超时。

- `cargo test --locked -p wenote-desktop --lib app_icon` 退出 101，图标偏好读取尚未实现。

- Android API 37 实包首测从小彩书切换到小红书后，系统回收了由旧别名启动的主窗口，连续选择到小绿书时 Playwright 断开。`node --test apps/web/tests/app-icons.test.mjs` 增加启动入口隔离回归检查后退出 1，重测时同时核对进程、界面和系统唯一入口。

### 实现与自审

- 八款字标出自同一轮八色图稿，统一按正方形打包，浅色和深色模式都用白字。桌面、设置预览与 Android 共用八张透明圆角 PNG，iOS 使用八张 1024 像素无透明通道的资源。默认安装图标、桌面缺省值与「恢复默认」均为小彩书。移动端直接读取系统当前选择，桌面保存在应用配置目录 `app-icon.json`。
- 检查了界面、原生桥、资源清单、旧资源引用、完整任务差异与各端打包路径。Android 增加独立的无界面启动 Activity，避免切换别名时主窗口被一并关闭。Android 13 起批量切换，旧版先开启新入口，失败回退。修订旧登录页测试中的图标断言，将新图标清单测试接入 `tests/e2e/desktop.mjs`，移除弃用图标。
- 客户端更新机制和服务端未变。`git diff --exit-code main -- services scripts` 退出 0。验收账号只用于本机测试库，登录、同步、重开、主题、编辑草稿与 426 更新提示回归通过。没有迁移线上数据，也未发布版本。

### 本轮验证结果

- `npm ci --prefix apps/web --prefer-offline --no-audit --no-fund`、`npm ci --prefix apps/client --prefer-offline --no-audit --no-fund`、`npm run build --prefix apps/web`、`npm run build:desktop --prefix apps/web` 均退出 0。根目录直接运行 Web 全套单测时，旧图标断言和 Vite 工作目录错误共导致 5 项失败。更新断言并从 `apps/web` 执行 `node --test tests/*.test.mjs` 后 96 项通过，退出 0。
- `node --test apps/web/tests/app-icons.test.mjs`、`node apps/web/tests/android-entry.mjs`、`node apps/web/tests/ios-entry.mjs`、`node apps/web/tests/desktop-updater.mjs`、`node apps/web/tests/macos-local-test.mjs` 均退出 0。在 `WENOTE_TEST_ORIGIN=http://127.0.0.1:18984` 下执行 `node apps/web/tests/theme.mjs` 和 `node apps/web/tests/personal-settings.mjs` 均退出 0。`node dist/icon-qa/desktop.mjs` 验证浅深色、键盘 Enter 与空格、重开及草稿保留，退出 0。手机 360 像素宽界面检查通过，覆盖切换等待、失败提示、重试与恢复默认。
- `cargo test --locked -p wenote-desktop --lib` 退出 0，10 项通过，1 项网络测试按既有设置忽略。`cargo check --locked --target aarch64-apple-ios-sim -p wenote-desktop --lib` 退出 0。测试工具链在任务目录，按需 `source dist/icon-qa/env.sh`。
- macOS 以 `bash dist/icon-qa/final-mac.sh` 打包，`codesign --verify --deep --strict` 和安装图标 `cmp` 均退出 0。AppKit 测试程序跨进程读取并切换八款。直接比 TIFF 时因显示器配置与 sRGB 不同而失败，转到统一色彩空间后 `node dist/icon-qa/verify-variants.cjs` 退出 0，八张透明度逐像素一致，色彩最接近各自的原图。
- Android 以 `bash dist/icon-qa/android-build.sh` 构建 ARM64 debug APK，`apksigner verify` 和安装退出 0。首次覆盖安装后立即附加 WebView 时进程正常退出，重新启动后 `bash dist/icon-qa/installed.sh` 退出 0。API 37 模拟器逐项操作八款，每次以 `adb shell cmd package query-activities` 验证只有对应入口。保持进程、强制停止后从小紫书重启并恢复小彩书均通过。
- iOS 初次 `npm exec -- tauri ios build --ci --target aarch64-sim --debug --no-sign` 退出 1，工具未匹配本机 27.3 SDK 与 27.2 运行时。`bash dist/icon-qa/build-simulator.sh` 通过 Cargo 预编译库和临时 Xcode 工程副本构建，退出 0。检查 Info.plist 中 AppIcon 和七款备选，未更改正式工程的构建脚本。UI 测试按 WebKit 实际控件类型和系统异步确认时机调整。覆盖安装时模拟器的数据容器路径发生变化，出现笔记库重新定位提示，未验证旧库自动重连。专用模拟器全新安装后 `bash dist/icon-qa/ios-test.sh` 退出 0，XCTest 确认默认小彩书、改为小紫书、重启保留、恢复默认、再次重启均正确。
- 未在 Windows、Linux、实体手机、Android 12 及以下版本实机验证。Windows 和 Linux 更新运行中的窗口图标。macOS 更改运行时的程序坞图标，磁盘中的安装包图标保持小彩书。桌面快捷方式与第三方启动器可能保留旧缓存。

### 验收入口（交付时）

验收已结束。下列临时服务和模拟器已停止，留存包及截图见主工作区 `dist/accepted/CHORE-20261217-app-icon/`。

- 任务服务 `http://127.0.0.1:18984`，PID `75227`，日志 `dist/local/server.log`，数据 `services/api/data/`。`./scripts/local.py status`、`curl -fsS http://127.0.0.1:18984/healthz` 与登录、读取「图标验收」库均通过。账号 `icons@example.test`，密码随验收消息交付。验收期间保持运行，确认通过后从任务工作区执行 `./scripts/local.py stop`。
- macOS 在本工作区运行 `open "dist/图标验收/WeNote Icons.app"`。使用独立标识 `com.wenote.desktop.localtest.icons`，预设本地服务。
- Android 可用 `adb -s emulator-5584 install -r dist/图标验收/WeNote-Icons-arm64.apk`。当前专用模拟器已安装 `com.wenote.desktop.appicon`，通过 `adb -s emulator-5584 reverse tcp:18984 tcp:18984` 连接同一服务。
- iOS 模拟器包 `dist/图标验收/WeNote-iOS-Simulator.app`。本机 `WeNote-Icons-18984` 模拟器已安装，可用 `xcrun simctl launch 8F34C5AD-C3A7-487A-8CCA-9C258888E014 com.wenote.ios` 启动。没有生成真机签名包。
- 打开客户端并登录，进入「图标验收」库，点击头像后打开「个人设置 → 外观 → 应用图标」。先检查右下角小彩书的勾选，再点任一单色，核对系统图标和重新打开的选择，最后点击「恢复默认」。截图保留在 `dist/图标验收/`。网页端仅用于验收账号与数据，不提供原生图标切换。

## 状态记录

- 2026-12-17 `PLANNED`，登记独立图标设计任务，按任务分支验收。
- 2026-12-17 `IN_PROGRESS`，开始检查目标文件和设计图稿。
- 2026-12-17 `DELIVERED`，在 `codex/chore-app-icon-20261217` 交付受测提交 `ab5e31a`，保留工作区等待图稿验收。`git diff --check`、`git diff --cached --check`、`git diff --exit-code main -- apps services scripts` 均退出 0。原图与预览分别通过 `cmp` 比对，退出 0。
- 2026-12-17 `CHANGES_REQUESTED`，依据反馈更新图标主题、设计范围和验收条件。
- 2026-12-17 `IN_PROGRESS`，制作三组无字母图形并检查缩小显示。
- 2026-12-17 `DELIVERED`，第二轮受测图稿提交为 `2c9e159`。`git diff --check`、`git diff --cached --check`、`cmp /private/tmp/wenote-icon-20261217/compare.png docs/assets/wenote-icon/compare.png` 均退出 0。保留原任务分支和工作区，等待设计验收。
- 2026-12-17 `CHANGES_REQUESTED`，按照用户反馈将验收对象改为黑底白字的「小黑书」图标。
- 2026-12-17 `IN_PROGRESS`，开始绘制三字字标并检查裁切与缩小显示。
- 2026-12-17 `CHANGES_REQUESTED`，黑白稿受测提交为 `c11dca3`，`git diff --check` 和 `git diff --cached --check` 通过。按新增反馈研究配色。
- 2026-12-17 `IN_PROGRESS`，比较荧光黄绿、薄荷绿和暖黄底。
- 2026-12-17 `DELIVERED`，配色预览受测提交为 `160e023`。本轮 `git diff --check`、`git diff --cached --check` 均退出 0。保留任务分支与工作区，等待用户选色。
- 2026-12-17 `CHANGES_REQUESTED`，根据用户反馈更新为七种单色与一款炫彩白字对照。
- 2026-12-17 `IN_PROGRESS`，制作并核对两行四列的八款白字图标。
- 2026-12-17 `DELIVERED`，八色对照受测提交为 `b5ddbb0`。`git diff --check` 和 `git diff --cached --check` 均退出 0，原分支和工作区保留供验收。
- 2026-12-17 `CHANGES_REQUESTED`，新增客户端图标选择要求，先更新本任务范围和验收条件。
- 2026-12-17 `IN_PROGRESS`，按八色稿实现客户端本机图标选择。
- 2026-12-17 `IN_PROGRESS`，先将默认图标、打包资源与恢复默认验收条件修改为小彩书。
- 2026-12-17 `DELIVERED`，受测功能提交 `5b9137e`。`git diff --check`、`git diff --cached --check` 退出 0。已从原工作区交付 `dist/图标验收/`，保留任务分支、测试服务和模拟器供验收。
- 2026-12-17 14:10 `ACCEPTED`，用户确认「验收完毕」。受测功能提交 `5b9137e`，交付记录 `3a31a24`。复核应用代码、依赖锁和测试与受测版一致，原任务工作区无未交付改动。
- 2026-12-17 14:12:36（北京时间）`MERGED`，本地 `main` 从 `f76fb3a` 快进至 `45da4a8`。`git merge-base --is-ancestor 5b9137e main` 与 `git merge-base --is-ancestor 45da4a8 main` 均退出 0。`git diff --exit-code 5b9137e main -- apps tests Cargo.lock` 无差异。`node --test apps/web/tests/app-icons.test.mjs apps/web/tests/auth-design.test.mjs` 四项通过。
- 主工作区 `dist/accepted/CHORE-20261217-app-icon/` 留存 macOS、Android、iOS 模拟器包、截图、前端构建、验证记录和本地测试数据。已比对包内容和服务数据，检查 macOS 签名与 SQLite 完整性，生成 `SHA256SUMS`。归档仅在本机保存。
- `./scripts/local.py stop` 已停止本轮 18984 服务，已核对无监听。关闭只读 Android 模拟器并保留原 AVD，删除本轮专用的 iPhone 模拟器。本任务 worktree 和本地任务分支已清理。

## 七种单色和一款炫彩预览

[查看八款白字对照图](../assets/wenote-icon/eight-colors.png)。这是一张供选色的合图，沿用上一轮字标风格，未替换应用资源。图中第一行从左到右为小红书、小橙书、小黄书、小绿书，第二行为小青书、小蓝书、小紫书、小彩书。右下角用青蓝、紫、玫红和金橙色渐变。

### 验证与自审

2026-12-17 逐个核对八个名称与颜色，均为白字。缩到约 64、48 像素宽度后蓝底和紫底比较清楚，黄底、青底与白字的明暗对比偏弱。仅在浏览器模拟缩略效果。用户可直接打开上方图片对照，无需服务或账号。

| 命令 | 退出状态 | 结果 |
| --- | --- | --- |
| `file docs/assets/wenote-icon/eight-colors.png && test -f docs/assets/wenote-icon/eight-colors.png` | 1 → 0 | 目标文件起初不存在，保存后为 1774 × 887 RGB PNG。 |
| `node /private/tmp/wenote-icon-20261217/eight.cjs` | 0 | 核对 2∶1 画布、八个不同的背景取样和各自的白色字标区域。Chrome 离线渲染约 128、64、48 像素的单枚预览并目视复查。 |
| `git diff --exit-code c1a1127 -- apps/ services/ scripts/ docs/assets/wenote-icon` | 0 | 暂存新图前核对应用、服务、构建配置及历史图稿均无变更。 |

<details>
<summary>八色预览使用的内置 image_gen 提示词，参考图为黑白版「小黑书」</summary>

```text
Use case: logo-brand. 设计一张横向 2:1 的手机应用图标配色对照稿。参考图只用于字标字形与字重，每枚图标都继承参考图的白色定制超粗体「小」和「书」字，替换正中间的汉字，不能出现黑字。整张图严格为四列、两行共八枚等大的圆角正方形 App 图标，规整对齐。每个图标仅一行白色中文，准确清晰，字标宽度占每个图标的 78%，上下居中，紧凑的字距和粗细一致，‘书’字带参考图右上角的小水滴。画布底色为非常浅的中性灰 #F5F5F7。各图标间距、上下左右外边距统一，约为图标边长的 10%。没有标题、注释、色号或图标之外的文字。每个图标独立，正面平视，平面，利落干净，无阴影无描边。请逐个核对颜色和正中间的字。
第一行从左到右，第一枚正红色底「小红书」，第二枚鲜橙色底「小橙书」，第三枚饱和的金黄色底「小黄书」，第四枚翠绿色底「小绿书」。
第二行从左到右，第一枚青色底「小青书」（饱和青蓝 turquoise cyan），第二枚鲜亮电光蓝底「小蓝书」，第三枚饱和紫罗兰色底「小紫书」，最后一枚炫彩渐变底「小彩书」。最后这枚的背景是惊艳、流畅的多色极光网格渐变，将左上角的青蓝、正中的浓紫和亮玫红与右下角的橙黄金色柔和融合，耀眼绚丽但中间要够深，衬托纯白字。前七枚皆纯色平涂，黄底用偏深的向日葵金黄，保证白字清楚。八个图标内文字精确为第一排 小红书 | 小橙书 | 小黄书 | 小绿书，第二排 小青书 | 小蓝书 | 小紫书 | 小彩书。竖线仅为提示分隔符不要画出来。每个图标都是白字，简体中文，不能错字。All 8 equal-size icons fully visible with matching continuous round corners, 4 columns by 2 rows, one clean polished landscape brand presentation board.
```

</details>

## 「小黑书」配色对照

[查看三色对照](../assets/wenote-icon/xiaoheishu-colors.png) · [黑白母版](../assets/wenote-icon/xiaoheishu.png)

建议用左侧荧光黄绿配墨黑字。字色呼应「小黑书」，底色接近荧光笔，容易联想到划重点。中间的薄荷绿更柔和，右侧暖黄像便签纸。三色图用于选色，实际图标仍待确认。下表为设计建议值，预览中的像素可能略有不同。

| 位置 | 底色 | 字色 | 按建议色值计算的明暗对比度 |
| --- | --- | --- | --- |
| 左 | 荧光黄绿 `#CBFF38` | `#121411` | 15.79∶1 |
| 中 | 薄荷绿 `#65EBC2` | `#121411` | 12.54∶1 |
| 右 | 暖黄 `#FFD047` | `#121411` | 12.67∶1 |

2026-12-17 在原工作区执行 `file docs/assets/wenote-icon/xiaoheishu-colors.png && test -f docs/assets/wenote-icon/xiaoheishu-colors.png`，从退出 1 到退出 0。`node /private/tmp/wenote-icon-20261217/colors.cjs` 退出 0，核对 2172 × 724 PNG 和三组建议颜色的对比度。浏览器离线缩小到每枚约 96、64、48、32 像素，逐字查看，32 像素时「黑」的横画靠得很近。`git diff --exit-code c11dca3 -- apps services scripts docs/assets/wenote-icon` 在加入新图暂存前退出 0，已有图稿和应用均未改动。

<details>
<summary>配色对照使用的内置 image_gen 提示词，参考图为本轮黑白母版</summary>

```text
Use case: precise-object-edit. Make a clean, ultra-wide 3:1 landscape brand color proof for this exact Chinese app wordmark 小黑书. The single reference is the original design. Create ONE perfectly straight horizontal row of three identical equal-sized squircle app icons on a flat, soft pale-gray background. Each app icon is a square with round continuous corners, precisely the same width and height. Narrow margins and even spacing. Straight-on, flat, no shadows. Inside every icon reproduce the reference's three chunky custom Chinese characters exactly in near-black ink #121411, optically centered in one horizontal line. The exact simplified Chinese text inside EACH icon is 小黑书. Match all the reference letterforms precisely, the four dots under 黑, the little droplet on the top right of 书, text size 77% of the icon width, generous top and bottom margin. Preserve this exact same typography, position and scale across all three, like three instances of a single component. Vary only the solid background fill of each icon. LEFT icon vivid highlighter yellow-green chartreuse lime #CBFF38. CENTER icon fresh mint jade #65EBC2. RIGHT icon rich warm sun yellow #FFD047. Only these three app icons, each with the same 小黑书 in near black. No captions or labels, no color swatches, no other words, letters, no labels or numbers, no decorative marks, no borders, no gradient, no 3D, no tilt, no mockup. Intent is a simple wide panoramic strip of the three options, neatly aligned and easy to compare.
```

</details>

## 第三轮图稿与预览

[「小黑书」黑底原图](../assets/wenote-icon/xiaoheishu.png) · [桌面尺寸与圆形裁切预览](../assets/wenote-icon/xiaoheishu-preview.png)

原图为 1254 × 1254 的正方形 PNG。三个字横排居中，保留「书」字右上角的水滴形小点。预览左侧为连续圆角，右侧在浅色和深色背景分别展示 96 像素圆形裁切以及 64、48、32、16 像素圆角图标。在浏览器按原始大小打开预览即可验收，无需登录。

### 第三轮验证与自审

2026-12-17 在原任务工作区逐字核对「小黑书」。64、48 像素能读出三个字，32 像素时「黑」字细节变弱，16 像素时笔画挤在一起，难以逐字辨认。裁切和尺寸由浏览器模拟。未更改客户端名称或图标，未进行真机安装。

| 命令 | 退出状态 | 结果 |
| --- | --- | --- |
| `file docs/assets/wenote-icon/xiaoheishu.png && test -f docs/assets/wenote-icon/xiaoheishu.png && test -f docs/assets/wenote-icon/xiaoheishu-preview.png` | 1 → 0 | 目标文件起初不存在，交付时原图和预览均已保存。 |
| `node /private/tmp/wenote-icon-20261217/xiaoheishu.cjs` | 0 | Chrome 离线渲染。字标宽度占画布约 77.1%，中心向左偏 0.5 像素、向下偏 3 像素。内切圆与字标间至少留出 136 像素。原图「黑」字底部能分辨四个点。 |
| `sips -g pixelWidth -g pixelHeight -g format docs/assets/wenote-icon/xiaoheishu{,-preview}.png` | 0 | PNG 母版 1254 × 1254，预览 960 × 448。 |
| `git diff --exit-code 81c6dea -- apps/ services/ scripts/ docs/assets/wenote-icon/{fold,preview,journal,facet,pages,compare}.png` | 0 | 客户端、服务、脚本和前两轮资产保持原样。 |

<details>
<summary>第三轮内置 image_gen 生成提示词</summary>

```text
Use case: logo-brand. 生成单独一个 1:1 正方形 App 图标成品。参考中国小红书 Xiaohongshu app 图标的中文字标设计和比例，做「小黑书」黑色版。唯一文字逐字准确为“小黑书”，三个简体汉字从左到右依次是 小、黑、书，尤其第二个汉字要清清楚楚地写成「黑」，下面有四个点。画面只有两个颜色，整张图满铺纯黑色 #000000，一行纯白色 #FFFFFF 的定制粗体中文 Logo 在画布正中心，横向排列这三个字。字标总宽度约占画布宽度的 76%，高度约为 24%，上下大面积纯黑留白，左右留白等宽。沿用小红书经典字标的醒目超粗笔画、紧凑的字距、几何直线、灵巧的短斜切角和饱满的圆转折，‘小’字左右两笔粗壮地向外舒展，‘黑’字笔画利落简洁，四点底分明，‘书’字右上角的小点使用小红书风格圆润水滴形。笔画用心做过光学平衡，黑字的内部留白清楚，三个字呈统一的高度和视觉重量。轮廓如专业矢量标志般干净锐利，纯平面。只写「小黑书」，不要出现红字，不要红色，无拼音、无英文、无气泡、无图案、无其他文字、无水印。整幅画布是纯黑色直角正方形，四个角都是黑色，不要圆角外框，不做样机，没有阴影、渐变、纹理或反光。
```

</details>

## 第二轮图稿与预览

[查看三款同尺寸对照](../assets/wenote-icon/compare.png)。上方模拟连续圆角，下方在浅色、深色背景各显示一行。每组依次为 64 像素圆形图标和 64、32、16 像素圆角图标。点击下表中的名称可查看 1254 × 1254 PNG 母版。

| 图稿 | 设计思路 | 缩小后的表现 |
| --- | --- | --- |
| [A 随身手账](../assets/wenote-icon/journal.png) | 黑白硬皮手账，封面留白星号，配一条红书签 | 16 像素时仍容易识别黑色封面，书签变成小红点。 |
| [B 折页笔尖](../assets/wenote-icon/facet.png) | 青绿色纸张上方翻折，下方直接收成钢笔尖 | 32 像素时能看见折角和笔孔，16 像素时尖端细缝变淡。 |
| [C 翻飞书页](../assets/wenote-icon/pages.png) | 橙底与米白书页，利用抬起的一页表现翻动 | 主轮廓清晰，缩小时更容易联想到阅读。 |

优先推荐 B。它把纸页和书写动作合成同一个轮廓。预览使用本机浏览器模拟，未替换客户端图标或在真机安装。图稿验收无需服务或账号。

### 第二轮验证与自审

2026-12-17 在原任务工作区执行，脚本仅用于本轮离线预览。人工检查包括独立母版、相同显示尺寸下的轮廓、圆形裁切和深浅背景缩略图。

| 命令 | 退出状态 | 结果 |
| --- | --- | --- |
| `test -f docs/assets/wenote-icon/journal.png && test -f docs/assets/wenote-icon/facet.png && test -f docs/assets/wenote-icon/pages.png` | 1 → 0 | 改稿前只有 W 方案，改稿后三份独立资产齐全。 |
| `sips -g format -g pixelWidth -g pixelHeight docs/assets/wenote-icon/{journal,facet,pages}.png` | 0 | 均为 1254 × 1254 PNG。目视确认没有文字或字母。 |
| `node /private/tmp/wenote-icon-20261217/compare.cjs` | 0，两次 | 核对浅色和深色各三组实际渲染尺寸。按与背景的最大通道差至少 72 估算，三款主图距母版内切圆边界分别约 54、153、53 像素。统一标题长度后重新检查，图形没有被裁切。 |
| `git diff --exit-code 045b636 -- apps/ services/ scripts/ docs/assets/wenote-icon/fold.png docs/assets/wenote-icon/preview.png` | 0 | 应用、服务、构建脚本和原来的 W 图稿与首轮交付一致。 |

<details>
<summary>第二轮内置 image_gen 生成提示词</summary>

A 随身手账

```text
Use case: logo-brand. One exceptional, iconic app logo for an independent note-taking app. Design a graphic emblem of a CLOSED BLACK POCKET JOURNAL in a bold editorial black-and-white ink style, with one small vermilion red bookmark ribbon peeking out the bottom, cut with a fishtail notch. The front cover is a strong almost square, slightly tall, solid ink-black shape with softly rounded corners and a single generous white slightly irregular asterisk made of six chunky hand-cut rays in the center, a little spark of an idea. Exaggerated three-quarter view with a small jaunty counterclockwise tilt, the top edge slopes up to the right. The bottom edge shows one distinct thick white page block cradled in a curved black outline. Draw this like a witty, punchy two-color screenprinted brand mark by a master graphic designer. Intentionally restrained, with a little human variation to the contours, gorgeous balance of black and white, a memorable silhouette. Entirely flat ink shapes, sharp clean edges. Strong enough to read at 16px. No lighting or shadow, no surface texture. Background is uniform porcelain off-white, filling the entire square. Center the whole journal with breathing space, occupy about 66% of canvas height, include the red ribbon within this. No text or lettering anywhere, no N, no W, no monogram, no cube, no additional props, no outer tile, no rounded corners on the canvas, no layout, no watermark. One final square 1:1 icon artwork, edge to edge.
```

B 折页笔尖

```text
Use case: logo-brand. Make one original, refined, geometric app icon for a premium note-taking app. A single iconic folded paper note that is also a fountain pen nib. Visual idea: a slightly clockwise-leaning rectangular sheet with a BIG triangular dog-ear folded forward at top right. The two bottom corners of the sheet taper to a single strong pen point, with the classic round ink hole and substantial short slit cut out of it in negative space. The nib and the sheet share one continuous outer silhouette. The hole is a single perfect dark circle. A stunning luminous stone-cut origami aesthetic, with only four or five large, cleanly joined geometric planes of luminous sea-glass mint, bright jade, saturated turquoise and very deep petrol blue, giving subtle depth. The front and point are light, crisp and bright, the folded back plane is deep teal. One or two precise satin gradients. It should feel like a designer crystal folded from paper. Strong directional shape that is unmistakable at 24px. Centered, compact, slightly wider proportions, generous breathing room on all sides, the symbol fits inside the middle 66 percent of the square. A pure near-black charcoal background covering the entire square from corner to corner. Straight-on logo artwork, extremely clean, bold, striking, tactile yet very simple. No text, letters, ruled lines, initial, rock, extra pen, extra sheets, sparkles, scattering, shadows, specular lines or ornament. No rounded tile or outside frame, no screenshot. Output one final edge-to-edge square 1:1 app icon.
```

C 翻飞书页

```text
Use case: logo-brand. Design ONE beautifully simple, original app icon for creative note taking. A striking warm orange-vermilion square, the entire background is vivid solid persimmon, edge to edge. Centered in it, a bold optically balanced ivory-white icon of an open paper notebook whose two pages are lifted in the breeze like the wings of a bird taking flight. Capture a single upward, slightly asymmetrical page turn with a strong silhouette, raised right page and curved outer edge. The viewer should see an open book first, then the feeling of wings. Use just three or four broad sculpted paper planes, smooth curves that end in crisp tips, one deep warm vermilion negative space slit between the central pages, subtle apricot shading inside the fold. Beautifully designed compact angular silhouette and genuine sense of movement, quiet Japanese stationery charm, clear and memorable even at 16px. No bird body, beak or feathers. No outlines, no sparkle, no objects around it, no lines on pages, no text, no typography, absolutely no letters or monogram. It should feel like a premium bespoke brand symbol rather than a generic stock book pictogram. Generous clear orange breathing room on ALL sides, the paper is about 69 percent of the width. No outer border, mockup, drop shadow, inset tile or rounded corners. A single finished 1:1 square app icon artwork.
```

</details>

## 第一轮图稿与预览

[方形原图](../assets/wenote-icon/fold.png) · [深浅背景和裁切预览](../assets/wenote-icon/preview.png)

一张纸连续折成 W，右端翻起的橙色小角也像笔尖。冰青和电蓝区分纸的正反面。母版为不带圆角的 1254 × 1254 RGB PNG，预览中的圆角和圆形由浏览器模拟。打开预览，按原始大小查看两行小图。32 像素下可以同时辨认 W 和橙色尖端，16 像素下以 W 为主，橙色约为一个像素。未做客户端集成或真机测试。

## 第一轮验证与自审

2026-12-17 在任务工作区执行。浏览器使用本机 Chrome 离线渲染，临时脚本只用于本轮检查。

| 命令 | 退出状态 | 结果 |
| --- | --- | --- |
| `file docs/assets/wenote-icon/fold.png && test -f docs/assets/wenote-icon/fold.png && sips -g pixelWidth -g pixelHeight -g format docs/assets/wenote-icon/fold.png` | 1 → 0 | 初始路径没有新图。保存调整后的图稿后确认 PNG 为 1254 × 1254。 |
| `node /private/tmp/wenote-icon-20261217/preview.cjs` | 1 → 0 | 初次检查设定了母版橙色像素数大于一万的阈值，实测 9094。该指标无法说明小图是否可辨，改为直接检查右上角缩略像素并目视核对。64、32、16 像素下分别保留 25、6、1 个暖色像素。 |
| `node /private/tmp/wenote-icon-20261217/preview.cjs` | 0 | 调整预览的连续圆角后复测。母版主要亮色像素距内切圆至少约 87 像素，深浅背景均能识别 W。 |

自审时发现首稿的笔尖超出内切圆。收小图形、增加两侧留白后，主图宽度约占画布的 72%。复查方形母版、圆形和圆角预览，笔尖完整。验收时可直接对照上方两张图片，无需账号。

<details>
<summary>内置 image_gen 生成与留白调整提示词</summary>

初稿

```text
Use case: logo-brand. Create ONE finished, exceptional app icon for WeNote, a stylish creative notebook. Square 1:1 edge-to-edge artwork, straight-on. The only motif is a custom sculptural W made of ONE broad, continuous strip of luminous folded paper. Two low rounded creases, a confident central peak and a lively taller upward flick to the right, like turning the page of a notebook. The right tip has a small but unmistakable vivid tangerine-orange folded-over page corner, integrated into the silhouette as the one warm accent. Give the letter a bold, compact, slightly forward-leaning silhouette, generous open notches, and beautifully controlled curves where the strip folds over itself. Make the paper faces transition from almost-white icy mint to electric cyan to saturated ultramarine, with violet-blue shadow on the undersides. Tactile satin finish, exquisite fine rim highlights, soft overlap shadows and very restrained luminous color bounce, minimalist contemporary designer object. A clean deep ink navy ground with a subtle wash of cobalt near the folds fills the entire canvas to all four square corners. Center the standalone W optically, about 71% of canvas width and 55% of height. Must read instantly at 32px. Only a few strong planes, sophisticated and exciting, no outlines, no extra symbols, no sparkle, no pen, no lines of writing, no wordmark, no type except the sculpted W. No rounded square tile, no framing, no app mockup, no extra background outside the icon, no border, no watermark. Deliver the actual full-bleed square icon art.
```

使用初稿调整留白

```text
Use case: precise-object-edit. This is the exact WeNote app icon to finish. Make a single precise layout change. Zoom OUT just enough to add breathing room around the W. Scale the entire existing W uniformly to 83% of its current size, around the center of this square canvas. The final W, including the orange tip, spans about 73% of canvas width, with about 13.5% of the image width as clear dark navy space on BOTH sides. Every bit of the orange point must sit comfortably inside an imaginary centered circular app mask. Keep this master as a full-bleed square, DO NOT draw the circle or a rounded square. Preserve the original W shape and proportions exactly, the sophisticated soft paper creases, sharp orange turned-up paper pen tip, delicate bright edge lighting, the icy mint white to cyan to electric blue and violet gradient, and continue the original midnight ink-blue background seamlessly to all four edges. Keep the same design, no other changes, no extra elements, text or frame. One clean square graphic.
```

</details>
