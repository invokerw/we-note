# FEAT-20261222-note-tags · 笔记标签

| 字段 | 内容 |
| --- | --- |
| 类型与日期 | feature · 2026-12-22 |
| 影响端 | server / web / desktop / Android / iOS |
| 状态 | `DELIVERED` |
| 验收方式 | 任务分支验收，保留独立服务 |
| 基线 | main · `23ec5c5be3267331a2899dd620d7b02e8a236829` |
| 任务分支 | `codex/feature-note-tags-20261222` |
| worktree | `.worktrees/FEAT-20261222-note-tags` |

## 用户原始需求

> 设计一下标签相关的功能，参考 obsidian。 可以使用 #tag 在文章中使用标签。可以搜索标签查看标签。你看看只能实现合适。细化一下设计文档。只写文档不改代码
>
> review一下看看哪里有问题
>
> 多标签搜索存在兼容性风险 不用考虑旧的服务端
>
> 开始做吧

## 范围、变更与验收条件

2026-12-22 从设计讨论转入实现。以原工作区《笔记标签设计》草案（`f41ba5aba1c9c9856c9dc786c8b8c528e1a34ce6`）为准。Web 直接使用新版接口，安装版在窗口内按可读文件建立索引。仅覆盖普通库 Markdown，排除跨库搜索、批量改名与合并、别名、配色、独立属性编辑器和分享页来源库导航。

- [x] 前后端共用样例，支持层级、中文标点、YAML、NFC 和大小写归并，排除代码、公式、转义、链接、HTML、纯数字及非法路径。保存格式化保护原文。
- [x] Markdown 和 Vditor 编辑、分屏、预览及笔记信息支持相应的补全与点击。普通编辑和撤销不受影响，草稿和已保存数据分开。
- [x] 加星下进入标签树，支持展开、排序、过滤、返回和按不同笔记计数。四篇样例中 `#项目` 得 A/B/C，`#项目/官网 #待办` 正反顺序均仅 C，`#项目 #待办 预算` 仅 A。目录、加星、转义和未完成条件正确。
- [x] 服务端生命周期与阅读权限过滤、安装版变更增量读取、查询历史过滤、失败重试和移动返回均已测试。
- [ ] 在原生安装环境进一步验证跨端同步、弱网下切库和重新上锁时的迟到响应。
- [x] 验证旧索引重建、现有精确搜索与双链回归，提供独立服务和客户端验收入口。

## 兼容性与升级计划

| 项目 | 方案 |
| --- | --- |
| 上一个正式发布版本 | v1.12.2，当前 main 含 v1.12.1 |
| 数据与客户端 | 保留现有文件、历史、同步协议和最低客户端策略及升级提示。保留原有单标签接口。Web 组合查询只支持配套新版服务端。 |
| 升级 | 先部署服务端再更新 Web。通过 note_index.metadata 中的解析版本按需重建可读 Markdown 的派生索引，无需改写笔记。 |
| 完成标志 | 服务端测试覆盖旧元数据同版本重建，查询及跨端样例一致。 |
| 回滚 | 升级前备份数据目录，停服回退匹配的程序和网页。可清空 note_index 后重建，必要时恢复备份。 |
| release 说明 | 支持笔记标签、层级和交集查询。旧数字标签可用文字搜索。 |

## 实现计划

1. 先用共享样例、接口及前端测试复现缺失行为。
2. 实现解析、索引和查询，再接入共享列表、编辑器及离线数据源。
3. 自审完整差异、复测、构建，交付任务分支并等待用户验收。

## 状态变更记录

| 时间 | 状态 | 依据 |
| --- | --- | --- |
| 2026-12-22 | `PLANNED` | 在独立 worktree 登记需求和验收条件 |
| 2026-12-22 | `IN_PROGRESS` | 用户确认开始，进入失败测试 |
| 2026-12-22 | `DELIVERED` | 受测提交 `a9d8cbc`，独立服务与 macOS 包就绪，等待用户验收 |

## TDD 证据

测试在任务 worktree 运行，Go 从 services/api，前端从 apps/web 执行。使用项目锁文件安装依赖（两端 `npm ci --prefer-offline --no-audit --no-fund` 均退出 0）。计划构建独立 Web 和安装版，使用 18982 端口验收。

| 阶段 | 命令 | 退出状态与观察 |
| --- | --- | --- |
| 红 | `node --test tests/note-tags.test.mjs` | 1，10 项中 9 项失败。遗漏句号后的标签、混入链接和公式、未保护格式及缺少组合查询 |
| 红 | `go test ./internal/store ./internal/httpapi -run 'TestNoteTags\|TestTagSearch'` | 1，允许读取编译缓存后，7 组提取不符合预期，混有 txt 的库访问 /tags 返回 500 |
| 绿 | 同一组 Go 测试（`GOCACHE=/private/tmp/wenote-tags-go-build`），`node --test tests/note-tags.test.mjs` | 均为 0。修正 Goldmark 拆分下划线后两个包通过，前端 10 项通过 |
| 红 | `WENOTE_TEST_ORIGIN=http://127.0.0.1:18982 node tests/note-tags.mjs` | 1，基线页面没有「标签」按钮 |
| 构建准备 | `cd apps/client/src-tauri && cargo build --locked --lib --offline` | 101，缺少客户端 dist。改由 Tauri 依次构建前端和本机包 |
| 交互 | `WENOTE_TEST_ORIGIN=http://127.0.0.1:18982 node tests/note-tags.mjs` | 初次 1，1280 宽度将笔记信息收纳到更多操作。改用宽屏后定位到补全缺失。接入后退出 0 |
| 红绿 | 扩充 `node tests/note-tags.mjs`，按接口读回保存原文 | 先退出 1，同段编辑把转义变成了真标签。修复 Crepe 转义，两个编辑器的编辑、分屏和预览复跑退出 0 |
| 回归 | `go test ./...`，`node --test --test-concurrency=1 tests/*.test.mjs` | Go 沙箱禁用临时监听后重跑为 0，前端 106 项通过。library-search、phase2、vditor、markdown-toolbar、note-find、native-editors 浏览器脚本均为 0 |
| 离线 | `npm run build:desktop`，`node tests/android-entry.mjs` | 构建 0，Android 模拟最初 1，Worker 的字符实体依赖误用 document。修正打包入口后 Android、ios-entry、macos-local-test 均为 0 |
| 自审红绿 | `go test -count=1 ./internal/store ./internal/httpapi -run 'TestNoteTags\|TestTagSearch'`，`node --test tests/note-tags.test.mjs` | 新增嵌套 HTML、代码内公式分隔符、下划线、同篇不同拼写后均先为 1，修复后均为 0，前端 15 项通过。覆盖移动、删除、还原和版本恢复 |

## 实现与自审

- 正文按 Markdown 语法和原文位置识别，保存格式化共用解析器。笔记信息按首次出现显示，树按可读范围内的最小拼写显示。保留现有双链和笔记内查找。
- `GET /api/v1/vaults/{vault_id}/tags?view=tree` 返回 `key、name、count、directCount` 的数组。`GET /api/v1/vaults/{vault_id}/search?tag_mode=tree&tag=项目&tag=待办&q=预算` 返回含 `file_id、path、tags` 的命中数组。只读取可读、当前、未删除的 Markdown。索引规则版本为 2，文件和历史无需迁移。
- 左栏沿用库导航按钮和图标，中栏用 Ant Design 的 Input、Tree 和 Button，复用列表选择、目录和加星范围。预览标记只在渲染时生成。Crepe 使用独立撤销事务，源码使用 CodeMirror 或 Vditor 的输入操作。安装版按路径和哈希分批读取，在 Worker 里提取，只在当前窗口和可读范围内缓存。
- 已自审完整变更。修复非 Markdown 的空标签导致旧接口报错、下划线被语法拆开、转义丢失、嵌套 HTML 和公式误判、同篇大小写选取及后台线程误用 DOM。去掉保存格式化中重复的解析器。列表按数据源身份和查询条件丢弃旧响应，权限变动重置标签导航，连接检查失败隐藏结果，保留查询供重试。只对已保存版本更新索引。

## 最终验证

全部命令在本任务工作区运行，2026-12-22。除单列的 APK 构建外，以下检查退出状态均为 0。

| 范围 | 命令与结果 |
| --- | --- |
| 服务端 | `cd services/api && GOCACHE=/private/tmp/wenote-tags-go-build go test -count=1 ./...` 全通过。覆盖旧索引重建、读锁过滤、父级去重、交集顺序、路径限制、生命周期和原精确接口 |
| 单元测试 | `cd apps/web && node --test --test-concurrency=1 tests/*.test.mjs`，111 项通过。Go 和 TS 使用同一份 `testdata/note-tags.json` |
| 浏览器回归 | 在 apps/web 设置 `WENOTE_TEST_ORIGIN=http://127.0.0.1:18982`，依次运行 `node tests/<名称>.mjs`。note-tags、android-entry、ios-entry、macos-local-test、starred-notes、library-search、phase2、vditor、markdown-toolbar、note-find、native-editors 共 11 个脚本通过 |
| Web 验收 | 1380 × 810 浅色下实看树、预览、命中路径和笔记信息。1560 × 920 检验筛选返回、组合检索、范围、网络错误重试、本文标签、草稿与保存、补全撤销、Vditor 和 Markdown。编辑器回归另含深色和窄屏 |
| Android 16 | BlueStacks Desktop，540 × 960，Chrome 视口 360 × 560。实际 ADB 地址 `127.0.0.1:6610`，`adb -s 127.0.0.1:6610 reverse tcp:18982 tcp:18982`。Chrome 打开 `http://127.0.0.1:18982/`，登录后从目录进入标签，项目 3 篇、官网与待办交集 1 篇，打开「上线」读到周五发布，返回保留查询，再返回标签树。临时 Chrome 调试转发已移除 |
| 安装版前端 | android-entry 通过实际打包的共享界面和 Worker，模拟原生文件接口、权限和 Android 返回，断网读四篇，交集后只对两条路径搜预算，更新一篇只补读一次。ios-entry 验证模拟入口。未做原生手机安装、实机输入法、跨设备同步及深色标签树专项验收 |
| 构建限制 | apps/client 执行 `npm exec -- tauri android build --ci --apk --debug --target aarch64 --config '{"bundle":{"android":{"debugApplicationIdSuffix":".notetags"}}}'` 退出 1。本机没有 Android NDK，未生成 APK。未构建 IPA |
| 交付检查 | `git diff --check`、`./scripts/local.py status`、`curl -fsS http://127.0.0.1:18982/healthz` 和 `codesign --verify --deep --strict 'target/debug/bundle/macos/WeNote Tags.app'` 均通过。Vite 构建保留上游模块指令和大分包提示 |

## 独立服务和客户端交付

| 项目 | 内容 |
| --- | --- |
| 启动与停止 | `GOCACHE=/private/tmp/wenote-tags-go-build ./scripts/local.py start --port 18982`，停止用 `./scripts/local.py stop` |
| 实例 | `http://localhost:18982/`，PID `17570`，状态 healthy，数据 `services/api/data`，日志 `dist/local/server.log` |
| 普通账号 | `tags-preview@example.invalid` 已在本机 Chrome 和 BlueStacks Chrome 登录，密码仅随交付消息提供。验收库「标签体验」内保留四篇样例，无 GM 操作 |
| Web | `npm run build --prefix apps/web`，产物 `apps/web/dist`，由上述服务提供。登录后可直接打开[工作中的周会](http://localhost:18982/?vault=5gmyacsq&note=file_716948f5db80f92122db04ccaf90aa77) |
| 本机包 | 在 apps/client 执行 `npm exec -- tauri build --ci --debug --bundles app --config '{"productName":"WeNote Tags","identifier":"com.wenote.desktop.localtest.tags","plugins":{"wenote-local-test":{"port":18982}}}' -- --locked`，包含 `build:desktop`。共享前端产物 `apps/client/dist` |
| 打开 | 根目录 `open 'target/debug/bundle/macos/WeNote Tags.app'`，使用 `http://127.0.0.1:18982`。macOS 临时签名调试包，未公证，未在原生 macOS 窗口逐项手测 |

## 建议验收

1. 登录后打开「标签」，展开「项目」，核对总数 3，官网和 WeNote 各 2，待办 2。筛选官网、点开并返回，确认筛选词还在。
2. 输入 `#项目/官网 #待办`，仅有「工作/上线」。换序结果相同。输入 `#项目 #待办 预算`，仅有「工作/周会」。输入 `\#项目` 可看到文件名和代码命中。
3. 在周会正文输入 ` #we`，方向键后确认或点击补全。输入新标签，从「笔记信息」查看、返回并保存。预览点击标签核对列表更新。可在验收库另建笔记验证，保留四篇样例便于对照。
4. 移动端从笔记列表右上的目录进入标签。系统返回的离线测试见 android-entry，原生 APK 与 iOS 真机仍需设备复验。

## 本轮交付与验收

| 轮次 | 受测分支与提交 | 结果与后续 |
| --- | --- | --- |
| 首次交付 | `codex/feature-note-tags-20261222` · `a9d8cbc84897b27942d24a877fa4150e65f14b03` | 自审后复测通过，工作区和服务保留。原生移动端限制见上表。用户待验收，尚未合并或清理 |
