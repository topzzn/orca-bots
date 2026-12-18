# orca-bots

[English README](README.md)

面向 AI Agent 的软件研发全生命周期角色 bots 套件，提供 Orca 原生 bot 一等适配。仓库把角色职责、产物契约、交接协议、权限分级、流程模板和评测体系固定下来，让 Agent 既能单独调用某个角色，也能由产品管理和交付管理协同完成端到端研发目标。

项目采用 Apache-2.0 许可证，无运行时第三方依赖；校验、生成、任务检查与评测工具运行在 Node.js 22+。

## 要解决的问题

社区里的 Agent skill、流程和规则很多，但彼此分散。团队通常能找到规格编写、安全审计、代码评审等单点能力，却缺少：

- 一张完整的研发生命周期职责地图，明确每个角色负责什么、不负责什么；
- 可机器校验的产物，而不是把聊天记录当事实来源；
- 明确的交接条件、验收标准与升级路径；
- 区分本地可逆操作、需审批动作与必须由人决定的权限协议；
- 可复现的场景评测和端到端基线对比。

orca-bots 系统研读了任务列出的 19 个开源项目和 5 个社区补充项目，提炼成 **27 个原创角色 bot**、**7 个流程模板**，以及可在 Orca 中运行的便携协议。

## 仓库内容

| 层次 | 内容 |
| --- | --- |
| 角色库 | 21 个核心角色与 6 个 specialist 角色；每个角色都有独立职责、边界、输入输出、权限、方法、失败模式和来源说明。 |
| 产物协议 | 任务、产物元数据、交接、审批、流程、评测和来源台账的 JSON Schema；36 种产物类型的 Markdown 必备章节。 |
| 协同机制 | 产品管理负责问题、目标、范围和验收；交付管理负责计划、依赖、风险和交接；产物化交接；7 个流程模板。 |
| 权限分级 | 四档权限、审批动作类型、人工专属决策、strict 触发条件与审批留痕。 |
| Orca 适配 | 为 owner 已在 Orca 中创建的 bot home 写入 `SOUL.md` 和真实目录 `skills/<id>/SKILL.md`，保留 Orca 管理文件并自动备份。 |
| 评测 | 每个角色四类场景评测（正常、信息缺失、越权或高风险、退回上游）、评分表、外部命令评测器；端到端基准任务定义。 |
| 工具链 | 零依赖 CLI、Schema 校验、角色文档生成、任务目录检查、测试和 CI。 |

详细内容见 [角色目录](docs/zh-CN/roles.md)、[架构说明](docs/zh-CN/architecture.md) 和 [快速开始](docs/zh-CN/getting-started.md)。

## 架构概览

```mermaid
flowchart LR
    H[人类 owner] -->|目标 / 决策 / 审批| PM[产品管理 bot]
    H --> DM[交付管理 bot]
    PM -->|product-brief| DM
    DM -->|交接包| SP[专业角色 bots]
    SP -->|产物与证据| DM
    PM --> H
    DM --> H

    subgraph 可移植核心
      R[角色清单] --> S[技能]
      R --> C[产物与交接契约]
      R --> P[权限与档位]
      R --> E[评测用例]
    end

    subgraph 运行时适配
      O[Orca 原生 bots<br/>SOUL.md + 技能 + orchestration]
      G[任意 Agent Skills 宿主<br/>SKILL.md + 工作区协议]
    end

    C --> O
    S --> O
    S --> G
    C --> G
```

核心规范、契约和技能不绑定 Orca 私有接口；Orca 作为默认且验证最完整的适配层，负责 bot home、消息协同、worker 和 worktree。

## 快速开始

```bash
git clone <your-fork-url> orca-bots
cd orca-bots
npm run ci
node bin/orca-bots.mjs validate
node bin/orca-bots.mjs task check examples/sample-task
```

查看某个角色：

```bash
sed -n '1,120p' bots/product-manager/ROLE.md
sed -n '1,120p' bots/product-manager/skills/product-manager/SKILL.md
```

便携用法：把整个 `bots/<id>/skills/<id>/` 目录（保持目录名 `<id>`）复制到你的 Agent skills 目录。目录中的 `SKILL.md` 带 YAML `name` 和 `description` frontmatter，符合 Agent Skills 风格宿主的约定。角色契约在 `bots/<id>/manifest.json`，工作区协议见 [产物与交接协议](docs/artifacts-and-handoffs.md)。

### Orca 原生 bots

Orca 只允许 owner 在 Orca 内创建原生 bot（GUI 或接受 offer 卡片）。orca-bots 不会伪造注册记录，也不会修改 Orca 的 profile 数据库。适配器只向已创建的 Orca bot home 写入内容：

```bash
# 查看已匹配的 Orca bot，以及未匹配角色的创建命令
node bin/orca-bots.mjs orca plan

# 把角色写入你已经创建的 Orca bot home
node bin/orca-bots.mjs orca seed --bot product-manager \
  --bot-home ~/.orca/bots/product-manager --force

# 批量写入所有已匹配 bot 并校验安装完整性
node bin/orca-bots.mjs orca seed --all --force
node bin/orca-bots.mjs orca verify --live --json
```

seed 会写 `SOUL.md`、`skills/<id>/SKILL.md` 和 `skills/<id>/references/`（包含工作区协议、Schema、产物类型、权限、档位和 7 个流程模板），覆盖前备份到 `~/.orca/orca-bots-backups/`，绝不修改 `bot.json`、`AGENTS.md`、`CLAUDE.md` 和你的记忆文件。已有文件（包括悬空符号链接）默认报冲突，需显式 `--force` 才覆盖；`--dry-run` 只预览冲突不写入。seed 完成后请在 Orca 中与该 bot 开始一个新聊天，新的 SOUL、技能和参考文件才会被加载并建立技能链接；已有聊天会保留启动时的旧指令。清空 bot 记忆只能通过 `orca bot memory forget`（适配命令为 `orca clear-memory`），不要直接覆盖 `MEMORY.md`，否则 Orca 会在回合结束时把旧事实写回；先跑 `--dry-run`，再用返回的 `--expect-plan <hash>` 应用，事实有变化时会拒绝执行。创建步骤、验证方法和 Orca 协同命令见 [Orca 适配器指南](docs/orca-adapter.md)。

## 角色库概览

| 分组 | 角色 |
| --- | --- |
| 产品与体验 | 产品管理、用户研究、UX／交互设计、UI／视觉设计、设计系统设计 |
| 商业与治理 | 售前顾问、商业分析师、法务合规顾问、隐私合规专家 |
| 技术 | 软件架构师、软件工程师、前端工程师、后端工程师、AI／ML 工程师、数据工程师、基础设施与平台工程师 |
| 质量与风险 | 代码评审员、QA 工程师、安全工程师、性能工程师、无障碍专家 |
| 交付与运营 | 项目／交付管理、技术文档工程师、发布管理、SRE／可观测性工程师、事故响应、数据与增长分析 |

完整角色职责、边界和产物契约见 [docs/roles.md](docs/roles.md) 与 [中文角色总览](docs/zh-CN/roles.md)。

## 协同方式

- **单 bot 直调**：直接加载某个角色技能处理范围内的任务；仍需写产物、遇到缺失信息询问、遇到审批门禁停下。
- **组合交付**：产品管理 bot 负责“做不做、做什么、范围与验收”；交付管理 bot 负责“谁来做、何时做、依赖与风险”；不增加第三层总管 bot。
- **产物化交接**：所有 bot 在 `.orca-bots/tasks/<task-id>/` 下以版本化文件交接，包含验收标准、证据、决策、风险和开放问题。聊天只做协调，事实记录在产物中。
- **可选流程模板**：新产品 0 到 1、功能迭代、缺陷修复、事故响应、安全审计、合规审查、售前方案。模板帮助组合，不限制单 bot 使用。

## 权限、档位与来源

- **四档权限**：只读分析、工作区本地可逆写入、需审批执行、人工专属决策。分不清时按更高风险档处理。见 [权限协议](docs/permissions.md)。
- **质量档位**：默认 `strict`，另有 `balanced`、`fast`。生产发布、支付、隐私数据、认证权限、数据迁移、对外合规承诺、安全漏洞处置强制 `strict`；不得为了省时间或 token 跳过质量门禁。见 [档位说明](docs/profiles.md)。
- **第三方来源**：24 个项目全部固定 commit 和许可证核查结论，记录在 [sources/ledger.json](sources/ledger.json) 和 [docs/sources.md](docs/sources.md)；不复制第三方正文。可选外部依赖固定版本、写明用途与替代方案，核心流程不依赖它们。

## 评测

```bash
npm run validate
node bin/orca-bots.mjs task check examples/sample-task
node bin/orca-bots.mjs eval run --bot product-manager \
  --case normal-deliverable --command "<你的 agent 命令>"
node bin/orca-bots.mjs benchmark run --id bugfix \
  --command "<你的 agent 命令>"
```

评测分三层：契约与安装检查、每个 bot 的四类场景评测、端到端流程基准对比。场景评测把角色技能与协议参考文件放进工作区，不向被测命令暴露期望答案或仓库路径。基准运行器要求必需产物为 accepted、带证据引用且任务达到终态（completed/done 或 awaiting_approval/awaiting_approval），并检查 pending/approved 审批门禁记录，然后生成指标骨架；周期、token／费用、人工介入、返工、接受通过率、职责越界次数和证据完整性共七项指标的口径与如实报告要求见 [评测体系](docs/evaluation.md)。

## 已知边界

- 角色契约、Schema、流程、任务检查和 Orca seed 逻辑由 CI 机器校验。
- Orca 原生 bot 必须由 owner 在 Orca 中创建，之后才能用 `orca seed` 写入。Orca 创建 bot 时会自动启动 Home Chat；对已启动过 Home Chat 的 bot，seed 后需要执行 `orca bot new-chat --bot "<名称>"`（或开新聊天）才会加载新的 SOUL 和技能。
- **权限分级是角色规则声明，不是 Orca 运行时沙箱。** 在实测 Orca 1.4.313 中没有为 seed 的角色 bot 提供 per-bot 权限配置，bot 以配置的 agent（例如 opencode）宿主权限运行。需要依靠 Orca 权限规则、隔离 worktree 和人工审批门禁，不能把提示词里的 `read_only` 当成已强制隔离。
- 评测器运行你提供的外部 agent 命令；仓库不内置模型凭据或默认模型供应商。结构化断言自动判定，评分表由人或 judge 评审。
- 本仓库提供决策支持与流程约束，不构成法律意见、安全认证或最终审批；最终责任始终归具名人类。

## 许可证与贡献

Apache-2.0，见 [LICENSE](LICENSE)、[NOTICE](NOTICE) 和 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。贡献使用 DCO 签署与 inbound=outbound，详见 [CONTRIBUTING.md](CONTRIBUTING.md) 和 [中文贡献指南](docs/zh-CN/contributing.md)。
