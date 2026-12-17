# WeNote 新应用图标

| 字段 | 内容 |
| --- | --- |
| 任务 ID | `CHORE-20261217-app-icon` |
| 类型与日期 | `chore` · 2026-12-17 |
| 影响端 | web / desktop / Android / iOS 的图标设计稿 |
| 状态 | `DELIVERED` |
| 验收方式 | 任务分支查看设计文件，无需登录 |
| 基线 | `main` · `f76fb3abd80d9f020458c284abefbb43405415f1` |
| 任务分支 | `codex/chore-app-icon-20261217` |
| worktree | `/Users/weifei/.codex/worktrees/app-icon-20261217/we-note` |
| 需要独立服务端 | 否 |

## 用户原始需求

> 给we-not额设计一个新的图标吧。要比较炫酷的，时髦的

## 目标与范围

为 WeNote 设计一枚有辨识度的应用图标。利用纸页折叠形成首字母 W，以明暗和色彩对比突出轮廓，保留与笔记的关联。交付独立图稿和实际尺寸预览。此次仅设计，不覆盖已发布的图标、调整界面或替换各端安装包资源。

## 验收条件

- [x] 有可独立使用的正方形 PNG 母版，边长至少 1024 像素，无样机、外框、说明文字或水印。
- [x] 预览展示系统裁切下的效果，并在浅色和深色背景核对 64、32、16 像素下的轮廓。
- [x] 检查应用和构建配置与基线一致，只交付本轮设计和任务记录。

## 兼容性与交付计划

上一个正式版本为 `v1.11.0`。本次设计稿不进入客户端构建，不改变数据、协议、最低客户端版本或升级提示。直接打开图片验收，无需升级、数据迁移、服务、账号或安装。撤回时移除独立图稿即可，线上资源不受影响。

## 验证计划

先检查目标路径的 PNG 文件和尺寸，再制作图标，检查轮廓、裁切、小尺寸表现和完整差异。使用 `file`、`sips` 和 `git diff --check` 复核。

## 状态记录

- 2026-12-17 `PLANNED`，登记独立图标设计任务，按任务分支验收。
- 2026-12-17 `IN_PROGRESS`，开始检查目标文件和设计图稿。
- 2026-12-17 `DELIVERED`，在 `codex/chore-app-icon-20261217` 交付受测提交 `ab5e31a`，保留工作区等待图稿验收。`git diff --check`、`git diff --cached --check`、`git diff --exit-code main -- apps services scripts` 均退出 0。原图与预览分别通过 `cmp` 比对，退出 0。

## 图稿与预览

[方形原图](../assets/wenote-icon/fold.png) · [深浅背景和裁切预览](../assets/wenote-icon/preview.png)

一张纸连续折成 W，右端翻起的橙色小角也像笔尖。冰青和电蓝区分纸的正反面。母版为不带圆角的 1254 × 1254 RGB PNG，预览中的圆角和圆形由浏览器模拟。打开预览，按原始大小查看两行小图。32 像素下可以同时辨认 W 和橙色尖端，16 像素下以 W 为主，橙色约为一个像素。未做客户端集成或真机测试。

## 验证与自审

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
