# Markdown 模式按钮图标

## 任务信息

| 项目 | 记录 |
| --- | --- |
| 任务 ID / 类型 | `FIX-20261207-markdown-mode-ui` / `bugfix` |
| 状态与影响端 | `MERGED`，Web 和桌面共用的文档标题栏 |
| 基线 | `main@a931664`，原设计见 [Markdown 主题设计](../Markdown主题设计.md) |
| 验收分支 | `codex/bugfix-markdown-mode-ui-20261207` |
| 任务工作区 | `/Users/weifei/.codex/worktrees/fix-markdown-mode-ui-20261207/we-note` |

## 需求与复现

> 可视化编辑/分屏编辑/预览 他们的ui好像都是分屏编辑的ui。你看看补充一下
>
> 我确认下，我只是想修复这个ui问题，你现在是在修复这个吗

2026-12-07，用户用红框标出「预览」文字左侧的图标。打开 Markdown 笔记，通过标题栏「编辑模式」切换，文字随选择更新，左侧却一直显示带竖线的双栏框。`NoteHeading` 为每个选项渲染了同一个 `.mode-icon`。

本轮范围限定为这个按钮的图标。Web 笔记库与桌面客户端共用 `NoteHeading`。沿用现有 `Popup`、Ant Design 主题和 Mantine 工作区布局，编辑器正文、菜单交互和手机原生操作表属于原有功能。

## 验收条件

- [x] 打开 Markdown 笔记时，按钮图标与默认或记忆的模式一致。
- [x] 选择「可视化编辑」显示铅笔，选择「分屏编辑」显示双栏，选择「预览」显示眼睛。图标与文字同步，切回时同样正确。
- [x] 从实际标题栏检查图标在深浅主题和紧凑布局中的显示，运行原有模式切换回归。

## 兼容与交付计划

基线版本为 `v1.7.0`。图标读取现有模式值，笔记、偏好、服务端协议和最低客户端版本沿用现有格式。升级时替换客户端静态资源，回滚时恢复上一版产物。现有客户端继续按原版本策略提示升级。

在已有浏览器模式切换用例中加入按钮图标断言，先复现，再构建任务工作区前端并复测。独立验收实例运行 `./scripts/local.py start --port 18084`，工作区内的 `apps/web/dist/` 提供页面，`services/api/data/` 保存测试数据，日志为 `dist/local/server.log`。验收后用 `./scripts/local.py stop` 停止实例。

## 状态与验证记录

| 日期 | 状态 | 记录 |
| --- | --- | --- |
| 2026-12-07 | `PLANNED` | 从基线分支登记任务。 |
| 2026-12-07 | `IN_PROGRESS` | 根据截图将原先围绕正文布局的范围修订为标题栏模式图标，调整测试与实现。 |
| 2026-12-07 | `DELIVERED` | 受测提交 `8307a65` 已通过自审和浏览器回归，保留原工作区、验收实例与 macOS 验收包，待用户验收。 |
| 2026-12-07 | `ACCEPTED` | 用户回复「验收完毕」，确认模式图标修复 `8307a65` 及其交付记录 `97dfb85`。 |
| 2026-12-07 | `MERGED` | 任务分支整合了 `main@7a48569` 的 Wiki Link 修复，保留开发账本中的两条记录。本地 `main` 已快进至 `bb48496`。 |

`node apps/web/tests/native-editors.mjs` 在修复前以状态 1 退出，首次打开可视化编辑时，按钮文字正确但找不到铅笔图标。在 1440 px 窗口实际切换三个模式，每次都测得同一个 16 × 13 px 的双栏框。

## 复测与自审

| 验证 | 结果 |
| --- | --- |
| `npm run build --prefix apps/web` | 退出 0，Web 类型检查和生产构建通过。 |
| 在 `apps/web` 执行 `node --test --test-concurrency=1 tests/*.test.mjs` | 退出 0，66 项通过。从仓库根目录启动会使两项 Vite SSR 测试找错源码目录，改用前端目录后通过。 |
| `node apps/web/tests/native-editors.mjs` | 退出 0，覆盖默认打开、记忆模式、切换和编辑入口。 |
| `WENOTE_TEST_ORIGIN=http://localhost:18084 node apps/web/tests/phase2.mjs` | 退出 0。图标断言整理进已有的日常 CI 用例，覆盖初次预览、分屏、可视化编辑及切回预览。 |
| 实际标题栏 | 1440 px 浅色和 960 px 深色下，按同一顺序切换得到铅笔、双栏、眼睛。390 px 进入手机「更多操作」后可选三种模式。 |
| macOS 构建与签名 | 从任务工作区运行以下 Tauri 命令和 `codesign --verify --deep --strict`，均退出 0。交互验证使用浏览器中的共享标题栏。 |

自审时比对基线，移除了本轮一度加入的正文布局与编辑器改动。标题栏直接使用既有模式值选择装饰图标，继续由同一按钮处理点击与键盘操作。分屏保留原有 16 px 宽的双栏图形，铅笔和眼睛沿用 Ant Design 图标与按钮文字颜色。

## 本机验收与归档

验收时，普通账号 `icons-cc5051@example.invalid` 在本机 `18084` 端口打开 `模式图标.md`，从标题栏依次切换「可视化编辑」「分屏编辑」「预览」，核对左侧图标。2026-12-07 验收通过后，已停止任务实例 `26755`，移除任务工作区与本地分支。

集成后 Web 生产构建、67 项前端单元测试、`native-editors.mjs` 和 `phase2.mjs` 均通过。快进合入后从 `main` 再次运行 `phase2.mjs` 通过，`git merge-base --is-ancestor 8307a65 main` 确认受测提交已进入主线。

验收时从 `apps/client` 运行下列命令生成 `target/debug/bundle/macos/WeNote Mode Icons.app`，桌面前端资源写入 `apps/client/dist/`。

```sh
npm exec -- tauri build --ci --debug --bundles app --config '{"productName":"WeNote Mode Icons","identifier":"com.wenote.desktop.localtest.modeicons","plugins":{"wenote-local-test":{"port":18084}}}' -- --locked
```
