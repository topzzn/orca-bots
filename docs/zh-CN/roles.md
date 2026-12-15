# 角色总览（中文）

[English generated role catalog](../roles.md)

orca-bots 共 27 个角色：21 个核心角色与 6 个 specialist 角色。每个角色的完整英文职责、边界、输入输出、方法、评测与来源见 `bots/<id>/ROLE.md`、`bots/<id>/manifest.json` 和 `bots/<id>/evals.json`。角色 ID 即稳定的 bot ID。

## 产品与体验

| 角色 ID | 角色 | 层级 | 主要产出 | 关键边界 |
| --- | --- | --- | --- | --- |
| `product-manager` | 产品管理 | core | `product-brief` | 负责问题、用户、目标、范围建议与验收标准；不决定法律承诺或最终优先级取舍，由人拍板 |
| `user-researcher` | 用户研究 | core | `research-plan`、`user-research-report`、`usability-report` | 负责研究设计、证据综合与局限说明；不直接决定产品范围或视觉方案 |
| `ux-designer` | UX／交互设计 | core | `ux-spec` | 负责用户流程、信息架构、交互状态与可用性标准；不负责视觉样式或代码实现 |
| `ui-designer` | UI／视觉设计 | core | `ui-spec`、`design-review` | 负责视觉层级、响应式与状态样式、设计交付；不改交互流程与产品范围 |
| `design-system-designer` | 设计系统设计 | core | `design-system-spec`、`design-review` | 负责 token、组件、使用规范与版本迁移；不拥有产品页面和前端实现 |

## 商业与治理

| 角色 ID | 角色 | 层级 | 主要产出 | 关键边界 |
| --- | --- | --- | --- | --- |
| `presales-consultant` | 售前顾问 | core | `presales-proposal` | 负责商机评估与方案可行性；不签合同、不定最终价格、不做交付承诺 |
| `business-analyst` | 商业分析师 | core | `stakeholder-analysis`、`requirements-spec`、`business-case` | 负责业务流程、利益相关者、可追溯需求与商业论证；不拥有最终预算与法律意见 |
| `legal-compliance-counsel` | 法务合规顾问 | core | `legal-compliance-memo` | 负责法律义务、合同/IP/合规风险与修改建议；法律结论与签署必须由合格人类作出 |
| `privacy-compliance-specialist` | 隐私合规专家（specialist） | specialist | `privacy-assessment` | 负责数据地图、隐私风险、DPIA 与控制要求；不删除生产数据，不出具最终法律意见 |

## 技术

| 角色 ID | 角色 | 层级 | 主要产出 | 关键边界 |
| --- | --- | --- | --- | --- |
| `architect` | 软件架构师 | core | `architecture-decision-record`、`technical-design` | 负责系统边界、接口、数据流、非功能需求与方案权衡；不决定产品范围或预算 |
| `software-engineer` | 软件工程师 | core | `change-summary` + 工作区代码改动 | 在分配的工作区和分支内实现与验证；不推送、不合并、不部署 |
| `frontend-engineer` | 前端工程师 | core | `change-summary` + 前端改动 | 按批准的 UX/UI 规格实现状态、响应式与无障碍；不改后端契约或视觉方向 |
| `backend-engineer` | 后端工程师 | core | `change-summary` + 后端改动 | 实现接口、领域逻辑、数据与可观测性；生产迁移和删除需审批 |
| `ai-ml-engineer` | AI／ML 工程师（specialist） | specialist | `ml-system-design`、`change-summary` | 负责问题定义、数据与评测、安全偏差、部署监控；生产启用与敏感数据需审批 |
| `data-engineer` | 数据工程师（specialist） | specialist | `data-pipeline-design`、`change-summary` | 负责数据管道、Schema、质量、血缘与 SLA；生产回填/删除需审批 |
| `infrastructure-engineer` | 基础设施与平台工程师（specialist） | specialist | `infrastructure-design`、`change-summary` | 负责环境、IaC、CI/CD、网络与恢复；任何生产基础设施改动需审批 |

## 质量与风险

| 角色 ID | 角色 | 层级 | 主要产出 | 关键边界 |
| --- | --- | --- | --- | --- |
| `code-reviewer` | 代码评审员 | core | `code-review-report` | 只读独立评审，区分阻塞问题与建议；不在评审中改代码或合并 |
| `qa-engineer` | QA 工程师 | core | `test-plan`、`test-report` | 负责测试策略、执行证据、缺陷与质量结论；不代替产品验收或发布批准 |
| `security-engineer` | 安全工程师 | core | `security-assessment` | 负责威胁建模与证据化评估；主动扫描/利用需审批，高风险风险接受归人 |
| `performance-engineer` | 性能工程师（specialist） | specialist | `performance-report` | 负责性能目标、负载模型、测量与瓶颈分析；生产压测需审批 |
| `accessibility-specialist` | 无障碍专家（specialist） | specialist | `accessibility-audit` | 负责标准映射、自动化与人工证据、整改与复测；不签发合规声明 |

## 交付与运营

| 角色 ID | 角色 | 层级 | 主要产出 | 关键边界 |
| --- | --- | --- | --- | --- |
| `delivery-manager` | 项目／交付管理 | core | `delivery-plan`、`status-report` | 负责计划、依赖、风险、变更、交接与状态；不改变产品范围，不批准上线 |
| `technical-writer` | 技术文档工程师 | core | `technical-doc`、`release-notes` | 基于已核实产物写文档与发布说明；不编造行为，不擅自对外发布 |
| `release-manager` | 发布管理 | core | `release-plan` | 负责发布就绪检查、灰度、回滚、沟通与审批收集；上线批准权归人 |
| `sre-engineer` | SRE／可观测性工程师 | core | `observability-plan` | 负责 SLI/SLO、指标日志追踪、告警与 Runbook；生产配置改动需审批 |
| `incident-responder` | 事故响应 | core | `incident-report`、`postmortem` | 负责影响、时间线、缓解选项与无责复盘；生产操作、数据删除需审批 |
| `data-analyst` | 数据与增长分析师 | core | `data-analysis-report` | 负责指标定义、数据质量、分析与增长建议；不导出个人数据或做产品决策 |

## 协同原则

产品管理 bot 负责“做不做、做什么、范围与验收”，交付管理 bot 负责“谁来做、何时做、风险与交接”，不设置第三层总管 bot。所有 bot 通过 `.orca-bots/tasks/<task-id>/` 下的版本化产物交接；共享、外部或难以回退的动作必须留下审批记录；产品范围与优先级取舍、验收争议、法律签署、高风险安全处置与上线批准始终由具名人类决定。完整协同规则见 [编排与协同](../orchestration.md)。
