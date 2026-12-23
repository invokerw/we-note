# FIX-20261223-share-mind 访客打开脑图分享链接失败

## 基本信息

| 字段 | 内容 |
| --- | --- |
| 类型 / 登记日期 | bugfix / 2026-12-23 |
| 影响端 / 状态 | server、web / `MERGED` |
| 基线 | `main` 的 `23ec5c5` |
| 验收方式 / 分支 | 任务分支验收，`codex/bugfix-share-mind-20261223` |
| worktree | `/Users/weifei/code/we-note/.worktrees/FIX-20261223-share-mind` |
| 独立服务端 | 用任务实例和合成数据验收 |

## 用户原始需求

> 看一个线上的bug。别人分享了脑图 链接是 [分享地址已省略] 但是打不开

## 目标与范围

在浏览器打开别人提供的 `/#share=<id>.<token>`，用户报告打不开。预期是有效链接显示只读脑图，受限链接按原规则处理。核对站点、分享会话、文件读取与渲染，复现后限定修复范围。排除改动线上数据、重发链接、部署及修改分享权限。记录中不保留线上令牌和笔记内容。

## 验收条件

- [x] 查明故障发生在哪一步，区分线上实测和本地复现。
- [x] 为确认的原因留下失败用例，修复后有效链接能直接打开并读取脑图。
- [x] 既有分享的权限、失效行为和其他文件预览通过回归。
- [x] 任务 worktree 构建、独立环境验收并自审提交。
- [x] 代理将 Host 改为上游地址或去掉外部端口时，同源浏览器仍可建立会话、下载、保存，真正的跨源提交继续被拒绝，不信任任意转发头。
- [x] 宽、窄屏访客只读预览 .mind.json，不能编辑或自动加载快照外图片，保留下载、保存操作。现有 .xmind 暂不支持预览的提示不变。

## 定位与范围确认

- 2026-12-23，线上首页 GET 返回 200。隔离 Chrome 打开用户链接时，Web 1.12.1 的 POST /s/{id}/session 返回 403、`INVALID_ORIGIN` 及 `cross-origin submission denied`。此分支发生在校验令牌之前。服务端按浏览器 Origin 和上游 Host 的比较结果判断来源，不能识别代理改写 Host 后的同源访问。站点公开配置与访问地址不同，未查阅线上代理内部配置。
- 在同一站点以普通客户端使用原凭据，先请求会话和清单，返回 204、200。分享有效，单文件 .mind.json，快照无附件，允许下载、保存。未调用线上下载、导入或编辑接口。代码中分享页除 Markdown 和 .xmind 外按文本处理，需接入既有只读画布。
- 页面入口为网页分享阅读页，复用 MindCanvas、已有主题与原生缩放控件。无新通用 UI 控件，不改变工作区 ConfigProvider、Mantine AppShell 或安装版入口。

## 兼容性与升级计划

以正式版 v1.12.2（`1006a50`）为基线。数据库、Blob、分享清单、原文件和资源引用、会话格式及接口均未变化。无需迁移，现有链接无需重发。

- 发布时保留旧镜像及配置，更新包含 API 和 Web 的镜像。代理原样传递浏览器的 Sec-Fetch-Site、Origin 和带端口的 Host。旧浏览器缺少 Fetch Metadata 时仍须保留原始 Host。具体排查见 [README](../../README.md)。
- 沿用 `WENOTE_MIN_CLIENT_VERSION`（Compose 默认 1.1.0）。HTTP 426 和 `CLIENT_UPGRADE_REQUIRED` 升级提示不变，服务端版本门槛测试通过。本分支沿用 main 版本标记，未制作新 release。
- 升级后检查 `/healthz`，用有效旧链接复验会话 204、快照和预览 200、导图缩放及保存，再用已撤销的样例确认失效提示。异常时还原前一版镜像和配置并保留数据卷。
- release 说明建议写明代理后的分享访问修复和 .mind.json 只读预览。公开画布支持内嵌 PNG、JPEG、GIF、WebP 和常规样式，不请求外链图片。保留原始下载字节。

## 实现计划

1. 只按访客打开链接的流程检查线上响应，在本机准备独立复现环境。
2. 先写失败测试，再做最小修复，复测分享入口及相关回归。
3. 在任务分支自审、提交、交付，待用户确认后再合入。

## 状态变更记录

- 2026-12-23 `PLANNED`，已从主工作区干净基线建立独立 worktree，保留主工作区的文档改动。
- 2026-12-23 `IN_PROGRESS`，使用 macOS、Chrome、Node 和 Go，计划执行 `npm ci --prefix apps/web`、`npm run build --prefix apps/web`、`./scripts/local.py start --port 19323` 及 Playwright 分享回归，交付本地访客链接。
- 2026-12-23 `DELIVERED`，首轮修复 `39f9478`，集成后受测提交 `582415c`。保留独立工作区等待用户验收，未发布。
- 2026-12-23 `ACCEPTED`，用户回复「验收完毕」。核对交付提交 `7629ba7` 相对受测提交 `582415c` 仅更新账本和任务记录，`git diff --exit-code 582415c HEAD -- . ':(exclude)docs/**'` 和 `git diff --check main..HEAD` 均退出 0。
- 2026-12-23 15:41（北京时间）`MERGED`，本地 `main` 从 `5ab6841` 快进至验收记录提交 `99116aa`，已清理验收环境，未推送或部署。

## TDD 证据

### 失败测试（2026-12-23）

- `npm ci --prefix apps/web --prefer-offline --no-audit --no-fund` 和 `VITE_WENOTE_CLIENT_VERSION=1.12.2 npm run build --prefix apps/web` 退出 0。基线 Web 与正式版源码仅版本号不同。用 `git archive v1.12.2 services/api` 导出到 `dist/baseline`，在导出的 services/api 执行 `go build -mod=readonly -o ../../wenote-api ./cmd/wenote-api`，退出 0。从任务 services/api 运行 `../../dist/baseline/wenote-api -addr 127.0.0.1:19323 -public-url http://127.0.0.1:19323 -web-dir ../../apps/web/dist` 创建独立上一版数据。
- 在 services/api 运行 `go test ./internal/httpapi -run TestShareSubmissionOrigin -count=1` 退出 1。上游 Host 被改写或去端口的同源请求返回 403，未进入令牌或会话校验。无 Origin 的 same-site 请求反而没有被拒绝。
- `WENOTE_TEST_ORIGIN=http://127.0.0.1:19323 node apps/web/tests/phase5.mjs` 退出 1。旧版直连分享成功，390px 访客页落入 pre 原文分支，没有「导图预览」区域。
- `node dist/baseline/check-proxy.mjs --old`（临时脚本，标准输入是本地合成数据）退出 0。旧 API 返回同源浏览器 POST 403，直连只显示 JSON，节点数 0。已停止旧版进程，数据留给升级验证。
- `node --test apps/web/tests/native-editors.test.mjs` 退出 1。原有文档解析保留外部图片和可覆盖页面的样式，公开阅读需要限制渲染字段。

### 首轮通过与自审

- 在 services/api 运行 `go test ./internal/httpapi -run 'Test(ShareSubmissionOrigin|LinkLifetimeScopeAndDownloadLimit|SharedSourceDownload|ResourceReadsRejectOtherBrowserOrigins|ClientVersionGate)' -count=1` 和 `go test ./... -count=1` 均退出 0。Go 标准库按浏览器 Fetch Metadata 校验跨源提交，无该请求头时校验 Origin 与 Host，不读取转发头。分享授权流程不变。
- `node --test apps/web/tests/native-editors.test.mjs apps/web/tests/mind-appearance.test.mjs` 退出 0，10 项通过。apps/web 的 `node --test tests/*.test.mjs` 退出 0，97 项通过，沙箱内 Vite 热更新端口报告 EPERM，将在沙箱外复测。
- `WENOTE_PUBLIC_URL=http://127.0.0.1:19323 ./scripts/local.py start --port 19323` 在上一版数据库上构建并启动成功，退出 0。临时 `node dist/baseline/check-proxy.mjs` 退出 0，v1.12.2 生成的合成旧链接经改写 Host 的代理获得 204，快照、正文、源文件和导入另一账号均为 200。对比下载与创建时文件摘要一致。浏览器实测刷新、双击只读、接收者副本和原账号登录。
- 设置 `WENOTE_TEST_ORIGIN=http://127.0.0.1:19323` 后，`node apps/web/tests/phase5.mjs`、`node apps/web/tests/phase1.mjs`、`node apps/web/tests/entry-menu.mjs` 均退出 0。覆盖脑图、Markdown、密码、图片、下载、保存、撤销及文件菜单。
- 自审截图发现 1280×800 首次打开时，最右分支被画布截断。补充宽屏预览布局断言，要求初次读图能看到完整分支，缩放、编辑入口按原有语义保留。
- 补测 `WENOTE_TEST_ORIGIN=http://127.0.0.1:19323 node apps/web/tests/phase5.mjs` 退出 1，宽分支的节点边界超出画布。原逻辑只在窄于 640px 时缩放。
- 调整分享首屏在主题应用后执行适应画布。重新 `npm run build --prefix apps/web`、`phase5.mjs`、`check-proxy.mjs` 和 `node --test --test-concurrency=1 tests/*.test.mjs` 均退出 0，97 项单测通过且无 Vite 端口错误。
- 以用户原链接的访客凭据读取同站预览，用 Playwright 内存响应在本地页面复验（不保存正文、截图、令牌），1280×800 和 390×844 均绘出 37 个节点，裁切数为 0。首轮探针因额外拦下一个启动请求退出 1，需区分应用启动检查与导图资源。
- 自审补充两点。外部 HTTPS 经代理终止 TLS 且上游为回环地址时，分享 Cookie 要带 Secure。宽屏分享导图应利用可用宽度，保持节点可读，正文和其他类型阅读宽度不变。
- `go test ./internal/httpapi -run TestLinkLifetimeScopeAndDownloadLimit -count=1` 退出 1，模拟代理后 Cookie 缺少 Secure。`WENOTE_TEST_ORIGIN=http://127.0.0.1:19323 node apps/web/tests/phase5.mjs` 退出 1，1280px 窗口仍将画布限制为文章列宽。

### 最终复测与自审结论

- `go test ./internal/httpapi -run 'Test(LinkLifetimeScopeAndDownloadLimit|ShareSubmissionOrigin)' -count=1`、`go test ./... -count=1` 均退出 0。HTTPS 代理到 HTTP 回环地址时仍用 Secure，密码错误、无会话、下载上限、撤销、过期以及跨站请求均被拦截。只修改公开分享路由，未放宽附件访问检查。
- `./scripts/local.py stop`、`WENOTE_PUBLIC_URL=http://127.0.0.1:19323 ./scripts/local.py start --port 19323`、`./scripts/local.py status` 和 `curl -fsS http://127.0.0.1:19323/healthz` 全部退出 0。正式构建的 Vite 体积提示保留，导图组件按需加载。
- 在任务根目录设置 `WENOTE_TEST_ORIGIN=http://127.0.0.1:19323` 后，按 `node apps/web/tests/<名称>.mjs` 跑 phase1、phase5、entry-menu、theme、phase4，全部退出 0。追加普通 JSON 和 .xmind 回归后单跑 phase5 再次通过。宽屏只为导图扩展画布，首屏适配全部分支，仍可放大，损坏文件有提示，未知格式保持原有行为。
- `node dist/baseline/check-proxy.mjs` 最终退出 0。复用 v1.12.2 的真实测试库、合成脑图和分享会话入口，Chrome 通过改写 Host 的代理验证 13 个节点、刷新、下载字节、登录后另存与打开副本。本地归档的 [宽屏浅色](../../dist/acceptance/FIX-20261223-share-mind-582415c/wide.png)、[窄屏深色](../../dist/acceptance/FIX-20261223-share-mind-582415c/narrow.png) 截图均仅含合成数据。
- 临时 Node 与 Playwright 内存复验退出 0。用户链接在原站的客户端会话、清单、预览依次为 204、200、200，以本地修复版的访客页呈现，两个视口均 37 个可见节点、0 个越界节点、0 个页面异常。额外拦下的请求是 Web 启动时的版本检查，脑图没有请求站外资源。未将分享凭据发往其他域名，未将线上正文写入验收库。未实测手机真机、未改动或部署线上环境。
- 复查完整差异，分享路径改用 Go 标准库校验请求来源，下载与导入仍需原授权。预览复用内置只读画布，访客字段过滤不影响原笔记编辑和原始文件。检查 `gofmt -l` 无输出，`git diff --check` 退出 0。

### 任务分支集成与交付

开发期间本地 main 前进到 `5ab6841`。在任务分支执行 `git merge --no-commit 5ab6841` 退出 1，仅开发账本同一位置新增行冲突。分别保留笔记标签和本条修复记录。检查共用样式的自动合并结果，相对 main 只为分享导图增加三行样式。未携带主工作区未提交更改。

- 在同一 worktree 使用上文停止、启动、状态和健康检查命令重建并复验，均退出 0，运行 PID 16258。临时代理回归再次通过，同一份 v1.12.2 样例能够建立会话、加载、下载、保存到接收方。原账号也已重新登录确认。
- services/api 的 `go test ./... -count=1`、apps/web 的 `node --test --test-concurrency=1 tests/*.test.mjs` 均退出 0，Web 共 113 项通过。设置上述 WENOTE_TEST_ORIGIN 后，按 `node apps/web/tests/<名称>.mjs` 运行 phase1、phase5、entry-menu、theme、phase4 和 note-tags，6 组全部退出 0。
- `git diff --cached --check`、`git diff --cached --check 5ab6841`、`git diff --check main..HEAD`、`git merge-base --is-ancestor 5ab6841 HEAD` 均退出 0。交付分支 `codex/bugfix-share-mind-20261223`，受测提交 `582415c`。

## 独立服务与客户端验收（已结束）

| 项目 | 内容 |
| --- | --- |
| 启动与停止 | 在本 worktree 运行 `WENOTE_PUBLIC_URL=http://127.0.0.1:19323 ./scripts/local.py start --port 19323` 和 `./scripts/local.py stop` |
| 地址 / PID | `http://127.0.0.1:19323/`，16258 |
| 日志 / 数据 | `dist/local/server.log`、`services/api/data/` |
| 构建 / 产物 | `npm run build --prefix apps/web`，`apps/web/dist/`、`dist/local/wenote-api` |
| 验收账号 | 普通用户 `share-map@example.invalid` 已在 Chrome 登录并打开「分享验收」库中的「读书会.mind.json」。密码仅随交付消息提供。 |

1. 访客打开交付消息中的本地示例链接，无需登录即可看到中心主题「周末读书会」，尝试拖动、放大、刷新和下载。双击节点不会进入编辑。
2. 登录验收账号，在「分享验收」库中打开示例，可自行生成新链接并在无痕窗口查看。在个人设置的「我的分享」停止新生成的链接后，重新打开应提示失效。

## 合并与清理

- `git merge --ff-only codex/bugfix-share-mind-20261223`、`git merge-base --is-ancestor 582415c main`、`git diff --exit-code 582415c main -- . ':(exclude)docs/**'` 和 `git diff --check 5ab6841..main` 均退出 0。受测代码与合入版本一致。
- 两张合成截图已复制到主工作区的本地归档目录，逐一执行 `cmp` 均退出 0。任务实例执行 `./scripts/local.py stop` 和 `./scripts/local.py status` 均退出 0，确认 PID 16258 已停止，端口 19323 无监听。
- `git worktree remove .worktrees/FIX-20261223-share-mind` 和 `git branch -d codex/bugfix-share-mind-20261223` 均退出 0，已复核任务目录和本地分支均已移除。
