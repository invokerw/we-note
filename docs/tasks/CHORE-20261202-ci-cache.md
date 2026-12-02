# 桌面与 Web 验收构建缓存

用户原话：“关于github ci ，是否可以加速构建速度？比如说缓存什么的”“好，开始进行开工优化吧”。

任务 `CHORE-20261202-ci-cache`，类型 `chore`，影响 desktop / web。基线 `main` 的 `078d913`，任务分支 `codex/chore-ci-cache-20261202`，worktree `/private/tmp/we-note-CHORE-20261202-ci-cache`。在任务分支验收。

## 验收条件

- 三系统使用 Web 锁文件缓存 npm 下载，Cargo 在工作区根目录复用对应平台和工具链的依赖，覆盖 macOS 的模拟器检查。
- 保留原有触发方式、平台、编译与测试步骤。检查工作流 YAML，并核对冷、热运行的缓存命中和完整 job 耗时。
- 浏览器验收失败后，已编译成功的 Rust 依赖也应可供下一轮使用，保留原始失败结果。npm 使用 setup-node 的默认成功保存策略。
- 交付入口为 GitHub Actions 的 Desktop and web acceptance。上个正式版为 v1.1.0。本次只更新 CI，服务端数据、客户端协议、最低版本和部署方式沿用基线，无需迁移或独立服务。回滚时还原本次工作流改动。

## 状态记录

- 2026-12-02 `PLANNED`，按上述范围登记。

- 2026-12-02 `IN_PROGRESS`。`ruby /private/tmp/wenote-ci-cache-20261202-check.rb` 在基线上退出 1，同时报告缺少 npm 和 Rust 缓存。检查脚本解析 YAML，移除缓存配置后与基线完整比对。
- 加入 Web npm 下载缓存和按发版提交固定的 rust-cache v2.9.3。复跑相同 YAML 检查及 `git diff --check` 均退出 0。逐行自审确认锁文件位于仓库根目录下的 `apps/web`，Cargo 工作区位于根目录。线上将以首次 push 和同提交重跑对比缓存恢复、保存及作业总耗时。

- 首轮实测使用与本地任务分支内容相同的公开工作流提交 `09e21b5`。运行 `46758647828` 的 Linux 两次通过，完整耗时 371 秒和 304 秒，Cargo 85 秒和 18 秒。Windows 两轮均在 `phase2.mjs:360` 找不到“子表项”，优化前 `46631855523` 有同一断言。macOS 首次未获得 runner，第二次在 `client-mcp.mjs:195` 缺少 `EDITOR_DIRTY`。这两个平台均跳过了依赖保存，因此补充失败后复用 Rust 依赖的验收项。
- 对失败后保存添加配置断言，先退出 1，启用 upstream 的 `cache-on-failure` 后退出 0。`git diff --check` 退出 0，复核全部步骤和退出条件与 `078d913` 一致。

## GitHub Actions 实测

公开验证分支 `codex/chore-ci-cache-benchmark-20261202` 仅发布工作流。本地实现 `825334a` 与公开提交 `b1a5840` 的 `.github/workflows/phase1.yml` Git blob 均为 `7925f5ed754539581770587c496385137a42ef5e`。

下表对比同一提交两轮成功的完整作业，从 runner 开始到作业结束，包含缓存恢复和保存。Linux 使用首版运行 `46758647828` 的两轮，另两个平台使用最终版运行 `46765185162` 的前两轮。Linux 在最终版首次运行时已预热，耗时 4 分 28 秒。

| 平台 | 首次写入 | 命中缓存 | Cargo 工作区构建 | npm ci |
| --- | --- | --- | --- | --- |
| Linux | 6 分 11 秒 | 5 分 04 秒 | 85 秒 → 18 秒 | 9 秒 → 9 秒 |
| Windows | 10 分 34 秒 | 6 分 57 秒 | 172 秒 → 41 秒 | 32 秒 → 30 秒 |
| macOS | 12 分 37 秒 | 7 分 45 秒 | 98 秒 → 26 秒 | 18 秒 → 16 秒 |

macOS 的 iOS 模拟器检查从 98 秒降到 10 秒。`gh cache list` 显示三个平台均已创建独立的 Rust 和 npm 缓存，热运行 job 日志均确认命中两类缓存。最终版第一轮三平台全部通过，第二轮 Linux 的 `assistant-browser.mjs:236` 等待模型设置按钮超时，GitHub 保留了失败结果并执行了 Rust 缓存后置步骤。上表仅使用完整通过的运行。

验收命令 `gh run view 46765185162 --attempt 1 --json jobs` 与 `gh run view 46765185162 --attempt 2 --json jobs`。Linux 的冷、热对照可用相同命令查看 `46758647828`。验收入口为本仓库 Actions 的 Desktop and web acceptance。本次仅更改 CI 和本地开发记录。

- 2026-12-02 `DELIVERED`。运行 `46765185162` 第三次尝试在 Ubuntu 镜像下载依赖阶段超过 15 分钟后取消，第四次尝试完成编译，在同一处“模型设置”按钮超时。GitHub 最终状态为失败。三平台缓存命中和完整成功作业的冷、热对比已核实。任务分支等待用户验收。

- 2026-12-02 `ACCEPTED`。用户确认完成对 `91786ab` 的验收。

- 2026-12-02 `MERGED`。已在 `923da83` 合入本地 `main`，账本冲突保留两项任务。合入后的工作流与受测提交 `91786ab` 逐字节一致，工作流配置检查与 `git diff --check` 通过。本地任务和测速 worktree、对应分支及远端测速分支已清理。
