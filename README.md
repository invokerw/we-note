# WeNote

WeNote 是一款可自托管的跨设备笔记应用。你可以在网页上写 Markdown、画思维导图，把同一个笔记库同步到电脑或 Android 手机，断网时继续编辑，联网后再同步。

## 写下第一篇笔记

1. 在浏览器打开你的 WeNote 服务地址。如果要在自己的电脑上试用，先按[本地启动步骤](#本地启动)运行服务，再打开 `http://localhost:8080`。
2. 用邮箱和密码登录。首次使用时，选择「创建账户」，输入邮箱和至少 8 位的密码，点击「注册并登录」。如果站点启用了邮箱验证或邀请注册，请按邮件提示操作。
3. 点击「创建笔记库」，输入库名，例如「工作笔记」。添加其他库时，打开「个人设置 → 笔记库管理」，点击「新建笔记库」。
4. 点击「新建 → Markdown」，输入 `会议记录.md`，写下正文。点击「保存」，或按 `Ctrl+S`（macOS 用 `⌘S`）。已有笔记可以从同一个新建窗口选择「上传文件」或「上传文件夹」导入。

## 通过 MCP 编辑笔记

在网页、桌面或手机上打开「个人设置 → MCP 连接 → 新建连接」，勾选要授权的库。默认只读，按需打开「可编辑与回收」及「允许创建笔记库」。点击「生成连接配置」，选择「复制 Codex 配置」后填入助手。请在点击「完成」前保存好配置，其中的令牌只显示一次。同一个 `wenote` 连接即可搜索和编辑笔记与导图、创建库、跨库移动和查询进度。

「账号连接」列出每个助手能访问的笔记库、读写权限和建库权限。点击「编辑权限」保存修改后，原地址和令牌继续有效，关闭桌面窗口后仍可连接。要停用某个连接，请打开该行的「⋯ → 撤销连接」，核对名称后确认。

| 工具 | 用法 |
| --- | --- |
| `list_vaults`、`create_vault` | 列出本连接能访问的库 ID 与有效权限。建库返回 `vault_id` 并为连接授权新库。 |
| `list_entries` | 传 `vault_id` 和 `directory` 列出文件、目录与空目录。根目录用空字符串，`recursive: true` 查看所有后代。 |
| `transfer_entries` | 指定 `source_vault_id`、`target_vault_id`、`paths` 和 `operation_id`。`mode: "folder"` 搬文件或整个目录，`mode: "contents"` 搬目录里的内容并留下来源目录。`target_directory` 默认是目标库根目录。 |
| `get_operation` | 用同一连接的 `operation_id` 查询 `target_written`、`target_synced`、`source_trashed` 和 `conflicts`。`target_synced` 表示服务端已提交文件和同步版本，设备随后正常拉取。 |
| `export_entries`、`import_bundle` | 导出所选 `paths` 或整库。将返回的 `bundle` 传给目标库的 `import_bundle`，可指定 `directory`。包内使用库内相对路径，`entries` 的类型是 `file`、`asset` 或 `directory`，文件与附件的 `data` 用 Base64 编码。单文件笔记最多 16 MiB，整包最多 32 MiB。 |
| `import_mindmap` | 指定 `.mind.json` 路径与完整原生 `document`，可附带图片 `bundle`。返回节点和样式数量、被保留的原生字段、已关联图片、外部图片与缺失资源。GitMind 侧先将源图转换为 WeNote 原生树。 |

例如桌面停在 `private` 时，先用 `create_vault` 创建 `Betta`，再向 `transfer_entries` 传入 `Job` 和 `Betta` 的 ID、`paths: ["Betta"]`、`mode: "contents"` 和新的操作 ID。目标同名、来源版本或目录成员发生变化时，回执会记录冲突并保留来源。网络超时后用原参数与原操作 ID 重试。处理完冲突后用新 ID 发起新操作。原生导图按原始字节迁移，导图和附件都核对哈希。Markdown 引用的库内附件链接会指向目标资源，导出时还原为相对链接。

笔记工具按 `vault_id` 读取和修改服务端已同步的 Markdown、TXT 和原生导图。在当前应用内也可把同一令牌交给 `window.weNoteMCP.request(message, token)`。

「本机授权」显示当前库在此客户端已授权的笔记助手和其他本机连接。可在这里查看同步冲突，或打开笔记助手行的「⋯ → 撤销授权」。其他客户端和账号连接不受影响。

仍使用旧版本机端口的助手可以新建账号连接并替换配置。仅在本地使用或服务离线时，打开笔记库后可以授权本机助手编辑离线文件与支持的插件格式。网页可在本机授权行的「⋯」中选择「缓存本库可编辑文件」准备离线内容，联网后会自动同步。支持 WebMCP 的浏览器也可将本机授权交给浏览器助手。

使用支持 Agent Skills 的助手时，将整个 `skills/wenote-notes` 文件夹复制到该助手的技能目录。例如，Codex 可放在当前项目的 `.agents/skills/` 下。用新会话连接已授权的笔记库，然后试试「用 `$wenote-notes` 把 `产品/周报.md` 里的联调日期从周三改为周五」。[查看配套 Skill](skills/wenote-notes/SKILL.md)

## 编辑和整理

| 想做什么 | 怎么操作 |
| --- | --- |
| 写 Markdown | 默认在「可视化编辑」中直接排版。在代码块的语言列表搜索 `mermaid` 并选择 **Mermaid**，即可边改源码边看图。点「隐藏源码」可只看图表。切到「分屏编辑」可在左边写 Markdown、右边看效果。「预览」支持表格、任务列表、KaTeX 公式和 Mermaid 图表。 |
| 绘制 Mermaid 图表 | 在可视化或分屏编辑中点「更多 → Mermaid 图表」，从流程图、时序图、思维导图等 10 种模板中选一种。点图进入全屏，滚轮或双指缩放，拖动平移，点「适应画布」复位。可导出完整 SVG 或 PNG。图表主题记在本机，源码中指定的主题优先。 |
| 插入图片和附件 | 编辑 Markdown 时，把图片粘贴到正文，或把文件拖入编辑器。单个附件最大 256 MiB，大文件上传中断后可重新选择同一文件续传。 |
| 画思维导图 | 选「新建 → 思维导图」，右键点击画布上的主题，从菜单添加「子主题」。导图保存为 `.mind.json` 文件。 |
| 编辑其他文本 | 上传 `.txt`、`.json`、`.csv`、`.log` 或无扩展名的 UTF-8 文本后即可编辑。要为某种格式安装专用编辑器，可在「插件」页面安装并启用文件插件。 |
| 用标签整理笔记 | 在 Markdown 正文输入 `#项目`，或在 YAML 的 `tags` 中列出单层标签。保存后在「标签」中查看关联笔记。网页和桌面端的「搜索笔记」会搜索整个笔记库，「筛选标签」只筛选标签名称。在搜索框输入 `#项目 #待办 预算` 可查找同时带有两个标签且匹配「预算」的笔记。 |
| 快捷搜索 | 在笔记库按 `Ctrl+P`（Mac 用 `⌘P`），或在手机上从文件树顶部或笔记标题栏下拉。输入笔记名、标签或正文，按方向键选择，按回车打开。点击「只搜内容」可排除文件名匹配。 |
| 展开和收起文件夹 | 单击文件夹名称或图标即可展开或收起子项。批量选择时，单击名称或图标只切换选中状态。 |
| 文件树搜索 | 在文件树上方的「搜索笔记」中输入名称、路径或已保存正文里的关键词。常用笔记可以点标题栏的星形按钮，再从侧栏「加星」打开。 |
| 批量整理 | 点文件树上方的「选择」，跨文件夹勾选笔记或目录。点「已选」核对路径，再移动、复制或移入回收站。折叠文件夹后仍会保留选择。 |
| 设置日记快捷入口 | 在「个人设置 → 日历与日记 → 快捷入口」中选「今日」「今月」或「今年」。电脑上从文件树上方打开，手机上点「文件树更多」。同一账号的设置按笔记库同步。 |
| 关联笔记 | 在正文输入 `[[会议记录\|上次会议]]`，或写相对路径链接。保存后打开目标笔记，可在「反向链接」里找到引用它的笔记。 |
| 重命名笔记库 | 笔记库所有者可在「个人设置 → 笔记库管理」中点击目标库旁的「重命名」，输入新名称后保存。其他设备刷新库列表或同步后会显示新名称。本机文件夹路径和已有分享链接保持不变。 |

网页会在这台设备保存 Markdown 和纯文本的未提交草稿。重新打开笔记时，可以核对已保存版本，选择「恢复到编辑器」或放弃草稿。恢复后点击「保存」才会产生新的服务端版本。

## 在电脑和 Android 手机上同步

从项目的 [GitHub Releases](https://github.com/invokerw/we-note/releases) 选择对应平台的安装包。Windows x64 使用 `.exe`，macOS 使用通用 `.dmg`，Linux x64 使用 `.deb`，Android ARM64 使用 `.apk`，iPhone ARM64 使用 `.ipa`（安装前需自行签名）。文件名以 `-unsigned.apk` 结尾的包需要先签名才能安装。

桌面端和移动端首次打开时预选 `https://note.home.ergou.vip:2333/`，可直接使用该服务器的账号登录。使用自建或测试服务器时，在登录页点击「切换服务器」，填写服务地址并选择「添加并使用」。客户端会记住上次成功登录的地址。

**Windows 和 macOS** 首次登录后点击「选择文件夹…」，为该账号选择笔记库存储位置。客户端会同步所有笔记库并打开编辑器，可在侧栏切换库。再次登录会复用原位置；换账号时会载入该账号自己的位置。没有笔记库的账号可以直接创建第一个库。

1. **Linux** 选择笔记库后，在「本地笔记目录」填入已有文件夹的完整路径。**Android** 使用应用私有目录，可在编辑器中通过「导入笔记」选择手机上的文件。
2. 点击「立即同步」，完成后点击「打开本地编辑器」。此后即使断网重启，也可以从这里打开最近同步的笔记、编辑并保存。联网后再点「立即同步」，就能在网页端看到修改。

开启「前台自动同步」后，本地保存成功会安排后台上传。连续保存会合并，离线修改会在联网后同步。编辑器可见时，客户端也会每 15 秒检查其他设备的更新。手机还可以启用「Android 后台同步」，由系统在网络可用时安排运行。如果两台设备离线修改了同一篇笔记，客户端会尝试合并。遇到重叠修改时，原文件保留远端版本，本地修改保存在同一目录下文件名带 `conflict` 的副本中，可打开两份笔记核对。在本地编辑器打开「同步冲突」（手机从「笔记库目录」进入），可查看待处理副本、对照原文并保存合并结果，或选用其中一份。下次同步会发布保存的结果。

## 更换应用图标

在桌面或手机上打开笔记库，点击头像，进入「个人设置 → 外观 → 应用图标」。默认是小彩书，也可以选择红、橙、黄、绿、青、蓝、紫七款单色图标。选择会保存在本机，点击「恢复默认」即可换回小彩书。

手机会更换主屏幕图标，macOS 会更换运行时的程序坞图标，Windows 和 Linux 会更换应用窗口图标。已固定的快捷方式可能保持原样。网页端没有这个设置。

## 分享、恢复和导出

- **分享一篇笔记**。在网页端打开已保存的笔记，点击「分享」，选择 1 天、3 天、7 天或永久，再点「生成链接 → 复制链接」。接收者看到分享时的版本，可以下载源文件，也可以登录后选择「保存到我的笔记」独立编辑。访客可以全屏阅读 Markdown，在脑图右下角点「适应画布」查看全图。要停止分享，点击头像进入「个人设置 → 我的分享」，在对应笔记库下撤销链接。
- **找回改写前的内容**。在网页端打开笔记，选「更多操作 → 历史版本」，点击一个版本预览原文。确认后点「恢复此版本」，这份内容会成为新的当前版本。
- **恢复误删的笔记**。打开网页侧栏的「回收站」，选中笔记预览，点「恢复」。要恢复整个文件夹，在回收站的文件夹菜单中选择「恢复」。
- **清空回收站**。在列表底部点「清空回收站」，确认后永久删除。桌面和手机安装版只清空当前笔记库在本机列出的项目，离线也可操作。库所有者可在网页版清理云端回收站，仍被引用或未解锁的项目会保留。
- **导出笔记库**。点击头像进入「个人设置 → 导出/导入」，选择「仅笔记」或「完整笔记库」，点「创建导出」，完成后点「下载 ZIP」。要在离线时也能看到笔记里的图片，选「完整笔记库」，将「图片链接」设为「离线便携（使用包内图片）」。解压后用本地 Markdown 阅读器打开 `notes/` 中的笔记即可。
- **导入便携包**。切换到目标笔记库，从同一页的「导入」区选择 ZIP。核对笔记数量、资源和目标目录，点「确认导入」。有同名笔记时，整批导入新目录。桌面和 Android 同步后可在本地查看。

## 本地启动

在装有 Python 3.8+、Node.js 24、npm、Go 1.27 和 C 编译器的 macOS 或 Linux 上，从仓库根目录运行：

```sh
./scripts/local.py start
```

脚本会构建网页和 API，在后台启动服务并打印访问地址。默认地址为 `http://localhost:8080`。用 `./scripts/local.py status` 查看运行状态，`./scripts/local.py stop` 停止服务。如需换端口，停止后执行 `./scripts/local.py start --port 8081`。笔记和附件保存在 `services/api/data/`，日志在 `dist/local/server.log`。

## 自托管与开发参考

<details>
<summary>用 Docker Compose 部署</summary>

将 [Compose 示例](docs/examples/compose.yaml) 保存为部署目录中的 `compose.yaml`。镜像已包含网页端和 API，支持 `linux/amd64` 和 `linux/arm64`。

在同一目录创建 `.env`，将 `vX.Y.Z` 换成要部署的实际发布标签。本机试用只需第一行。通过域名提供服务时，取消第二行的注释，填写自己的 HTTPS 地址，并将宿主机上的反向代理指向 `127.0.0.1:8080`。

```dotenv
WENOTE_VERSION=vX.Y.Z
# WENOTE_PUBLIC_URL=https://notes.example.com
```

v1.17.2 镜像默认要求客户端至少为 1.1.0。请先备份数据并升级服务端和配套网页，再更新客户端。从 v1.17.1 升级无需迁移数据。详见[升级与回滚步骤](docs/releases/v1.17.2.md)。沿用旧版 Compose 文件时，在 `.env` 显式设置 `WENOTE_MIN_CLIENT_VERSION=1.1.0`，再运行 `docker compose up -d`。网页用户刷新页面即可更新。低版本和缺少版本号的客户端在登录或同步前收到 HTTP 426、`CLIENT_UPGRADE_REQUIRED` 和下载地址。管理员可在 Compose 示例中通过同一变量调整最低版本，显式设置为空可临时恢复过渡模式。

在部署目录执行以下命令。若镜像为私有，先用具有 `read:packages` 权限的账号登录 `ghcr.io`。

```sh
docker compose up -d
curl -fsS --retry 10 --retry-connrefused http://127.0.0.1:8080/healthz
```

服务就绪后，本机可打开 `http://localhost:8080`，其他设备使用配置的 HTTPS 地址。`docker compose logs -f wenote` 可查看日志，`docker compose down` 可停止服务并保留 `wenote-data` 卷中的数据库、附件和设置密钥。管理员可从 `/gm` 管理注册方式、存储位置和备份。账号邮件和附件链接共用站点公开地址。默认读取部署时的 `WENOTE_PUBLIC_URL`。管理员也可在 GM → 系统设置 → 站点设置中修改「站点公开地址」，保存后立即生效并随数据卷保留。清空此项会恢复部署值。已发送的邮件需要重发，已写入笔记的绝对链接需要旧域名继续转发。

</details>

<details>
<summary>HTTPS、存储与备份恢复</summary>

默认数据库和本地 Blob 保存在 API 进程工作目录的 `data/` 下。跨设备部署时，用 `-public-url` 指定所有设备都能访问的 HTTPS 源站。可在反向代理终止 TLS，也可给 API 传入 `-tls-cert` 和 `-tls-key`。该源站用于生成稳定的 `/assets/YYYY/MM/DD/<sha256>` 地址。资源网关验证账户访问权限。网页端在本地开发时也能预览私有附件。

如果分享页能加载，但建立分享会话时返回 `403 INVALID_ORIGIN`，请检查反向代理是否原样转发浏览器的 `Sec-Fetch-Site` 和 `Origin`。旧浏览器可能不发送 `Sec-Fetch-Site`，此时服务会比对 `Origin` 与 `Host`，代理需要保留原始主机名和非默认端口。不要把 `Sec-Fetch-Site` 固定为 `same-origin`，否则会破坏跨源检查。

指定 `-s3-bucket` 即可使用 S3。`-s3-region` 选择区域，`-s3-prefix` 指定对象前缀。MinIO 等兼容服务可通过 `-s3-endpoint` 配置地址。凭据由 AWS SDK 的默认凭据链提供。应将 SQLite 数据库与对应的 Blob 存储一同备份。

在 GM 的「存储配置 → 存储位置」中，可以添加、命名和编辑多个本地目录、S3 或 WebDAV 位置，再从「用途分配」中分别为在线内容和备份选择位置。两种用途可以共用同一位置。切换备份位置只影响新备份。旧配置会自动出现在列表中。在线内容包括笔记正文、历史版本、附件、历史加密库密文和导出文件。选择本地目录、S3 或 WebDAV 后，确认迁移，服务器会暂停访问、复制并读回校验，成功后启用新位置。数据库和搜索索引继续保存在 SQLite 中。WebDAV 地址应指向已有目录，S3 使用已创建的桶和可选的对象前缀。

在「备份」选择「恢复备份」，核对时间后点击「备份当前数据并恢复」。服务器先生成并校验「恢复前自动备份」，再恢复所选的数据库和文件。恢复期间暂停访问。所有用户需使用备份时的密码重新登录。恢复后保留当前存储配置和备份清单，可从列表中选择恢复前的备份撤回本次操作。

**为整台机器损坏做准备。** 在 `/gm` 的「存储配置」把备份分配到另一台设备上的 WebDAV 或 S3，在「系统设置」开启自动备份。「备份」页显示最近一次远程上传并读回校验成功的时间，也可下载已完成的包另行保管。需要加密时先设置恢复口令，并把口令保存在服务器以外。变更口令只影响后续备份。

**在新机恢复。** 用空数据卷部署具备恢复入口、数据库结构兼容的 WeNote，使用默认本地在线存储。打开 `/gm`，点击「从备份恢复」，输入**新服务器**数据目录内 `setup.token` 的内容，选择从异地取回的包。如已加密，输入创建这份包时的恢复口令。核对时间、账号、笔记库和附件数量，点击「确认恢复站点」。预检有效期一小时。反向代理需要允许上传包的大小和处理时间，数据卷需要容纳解压数据、重建的文件和 SQLite 工作空间。

用备份时的账号密码登录，检查历史版本和附件，重新配置邮件、异机存储与备份计划。恢复不依赖旧服务器的设置密钥。若正文含旧域名的绝对图片链接，请把该域名和 HTTPS 配置切到新机。兼容的未加密 v1 归档也可使用此流程。

</details>

<details>
<summary>从源码构建客户端、运行验收与发布</summary>

**桌面端**需要 Rust 和 Tauri 2 的平台构建依赖，Windows 还需要 WebView2。从仓库根目录执行：

```sh
npm ci --prefix apps/web
npm run build:desktop --prefix apps/web
cargo run --locked -p wenote-desktop --release
```

**macOS 本地测试包**使用独立应用 `WeNote Local.app`（`com.wenote.desktop.localtest`）。可在测试 worktree 根目录运行以下命令。

```sh
npm ci --prefix apps/client
WENOTE_PUBLIC_URL=http://127.0.0.1:18947 ./scripts/local.py start --port 18947
npm run macos:test --prefix apps/client
open 'target/debug/bundle/macos/WeNote Local.app'
```

测试包只连接 `http://127.0.0.1:18947`。服务数据在当前 worktree 的 `services/api/data/`。首次使用全新服务时，在本机网页的 `/gm` 初始化并创建测试账号。测试笔记自动保存到 `~/Library/Application Support/com.wenote.desktop.localtest/notebooks/` 下的账号子目录。同一测试账号可跨构建继续使用。登录令牌仅保存在内存中。退出重开后可继续编辑已同步的笔记，在「个人设置 → 重新登录」恢复同步。

**在本地模拟器测试 CI 构建**。需要测试某个平台且本地有对应的模拟器时，在 GitHub Actions 选择「Android 测试包」或「iOS 模拟器测试包」，点击「Run workflow」并选择分支。构建完成后，在该次运行的 Artifacts 区下载对应工件。

- **Android** 使用 Android Studio 的 Android Emulator。按虚拟设备的架构选择测试包，ARM64 选 `WeNote-android-arm64-v8a-debug`，x86-64 选 `WeNote-android-x86_64-debug`。解压后把 APK 拖入模拟器。已连接 ADB 的设备可运行 `adb shell getprop ro.product.cpu.abi` 查看架构。测试包使用 CI 调试签名。若覆盖安装时提示签名冲突，可在新的模拟器实例中安装以保留原有数据。
- **iOS（Apple Silicon）**：解压 `WeNote-ios-simulator-arm64` 工件，再解压其中的 ZIP，把 `.app` 拖进已启动的 Xcode iPhone 模拟器。

**Android** 准备 JDK、Android SDK Platform 36 和 37.0、Build Tools 37 和 NDK，设置 `JAVA_HOME`、`ANDROID_HOME` 与 `NDK_HOME`。在仓库根目录执行以下命令，构建可安装在 ARM64 手机上的调试版。

```sh
rustup target add aarch64-linux-android
npm ci --prefix apps/web
npm ci --prefix apps/client
npm run android --prefix apps/client -- --debug
```

APK 位于 `apps/client/src-tauri/gen/android/app/build/outputs/apk/`。调试本地服务时，可运行 `adb reverse tcp:8080 tcp:8080`，在模拟器的「切换服务器」中添加 `http://127.0.0.1:8080`。

**运行验收**

先构建网页和桌面前端，再从仓库根目录执行以下命令。浏览器验收使用 Chrome，`CHROME_PATH` 可指定其他 Chrome 安装路径。脚本创建临时数据库，启动回环地址服务并在测试结束时清理。

```sh
(cd services/api && go test -race ./... && go vet ./... && go build -o /tmp/wenote-api ./cmd/wenote-api)
WENOTE_API=/tmp/wenote-api node tests/e2e/desktop.mjs --browser
node --test tests/protocol/*.test.mjs
node tests/protocol/mutation-check.mjs
```

桌面用例在两个目录间验证新增、编辑、移动、恢复和冲突处理，并检查离线编辑、附件缓存和下载。浏览器用例使用两个独立账户验证图片预览、分享时刻的正文、接收方独立编辑及回收站恢复。指定 `WENOTE_TEST_BUCKET`、`WENOTE_TEST_S3` 与测试凭据可在专用 S3 测试桶上运行相同流程。仓库的原生验收工作流分别在 macOS、Windows 与 Linux 上构建并运行上述桌面和网页用例。

在专用 Android 模拟器上安装调试 APK，设置 `ANDROID_SERIAL` 为该模拟器的序列号，然后执行 `WENOTE_API=/tmp/wenote-api node tests/e2e/desktop.mjs --android`。该用例使用临时 API 验证断网重启、保存、后台同步和冲突恢复。

**发布安装包**。推送 `v主版本.次版本.修订号` 格式的 Git 标签会触发发布。Windows 和 macOS 安装包未配置发行者签名或公证。要生成可直接安装并覆盖升级的 Android APK，请在仓库 Actions secrets 中配置 `ANDROID_KEYSTORE_BASE64`、`ANDROID_KEY_ALIAS`、`ANDROID_KEYSTORE_PASSWORD` 和 `ANDROID_KEY_PASSWORD`，后续版本沿用同一密钥。详见[发布工作流](.github/workflows/release.yml)。

</details>

相关文档：[服务端 API](services/api/README.md) · [插件 SDK](apps/web/plugin-sdk/README.md) · [开发工作流](docs/开发工作流.md) · [发布与升级](docs/发布与升级.md) · [开发账本](docs/开发账本.md)
