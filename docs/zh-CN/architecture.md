# 架构说明

[English Architecture](../architecture.md)

## 第一性原理与设计目标

Agent 能写代码和文档，但研发交付经常失败在职责、记录和权限边界不明确。orca-bots 从四点出发：

1. **每个结果只有一个负责角色。** 每个 bot 有明确产出，同时写清不负责哪些相邻事项。
2. **文件而非聊天记录是事实来源。** 产物、交接和审批都是可版本化、可校验的文件，能跨会话保留并接受人工或自动检查。
3. **权限边界显式化。** 本地可逆操作、需要审批的共享动作、必须由具名人类做的决定分开定义。
4. **可移植规则配薄适配器。** 角色规则与契约不绑定某个 Agent 宿主；Orca 作为一等运行时，因为其原生 bot、工作区和消息机制与模型匹配。

## 分层结构

```mermaid
flowchart TB
    subgraph Core[可移植核心]
      M[角色清单 bots/*/manifest.json]
      D[生成的角色文档与技能 ROLE.md + SKILL.md]
      C[契约与 Schema config/*.json + schemas/*.json]
      W[流程模板 workflows/*.json]
      V[评测套件 bots/*/evals.json]
      L[来源台账 sources/ledger.json]
    end
    subgraph Tools[仓库工具]
      B[build.mjs 生成与漂移检查]
      VA[validate.mjs Schema 与交叉引用校验]
      CLI[orca-bots CLI task check / eval run / benchmark run / orca seed]
    end
    subgraph Runtime[运行时适配]
      ORCA[Orca 原生 bot home SOUL.md + skills/id/SKILL.md]
      PORT[便携宿主 复制 skills/id/SKILL.md]
    end
    subgraph Workspace[项目任务工作区]
      T[.orca-bots/tasks/task-id/ task.json + artifacts + handoffs + approvals]
    end
    M --> B --> D
    M --> VA
    C --> VA
    W --> VA
    V --> VA
    L --> VA
    D --> ORCA
    D --> PORT
    C --> T
    ORCA --> T
    PORT --> T
    CLI --> T
```

### 可移植核心

`bots/<id>/manifest.json` 是角色的唯一事实源，包含身份、层级、分类、生命周期阶段、触发条件、汇报关系、协作关系、职责、边界、输入、输出、权限、工具、模型画像、工作方法、交接规则、升级条件、质量要求、失败模式和来源说明。`tools/build.mjs` 由此生成 `ROLE.md`、`skills/<id>/SKILL.md` 和角色目录，CI 会拦截漂移。

`config/artifact-types.json` 定义 36 种产物类型及必备 Markdown 章节；产物元数据、交接、审批、任务、流程、评测和来源台账均有对应 JSON Schema。

### 运行时适配

- **便携模式**：任何支持 `SKILL.md` 技能目录的 Agent 宿主都可以加载并使用文件协议。
- **Orca 适配**：为已创建的 Orca bot home 生成可编辑的 `SOUL.md` 与真实目录 `skills/<id>/SKILL.md`。`bot.json`、`AGENTS.md`、`CLAUDE.md`、记忆和会话链接归 Orca 管理，适配器不改动它们，也不改 profile 数据库。详见 [Orca 适配器指南](../orca-adapter.md)。

## 任务数据流

```mermaid
sequenceDiagram
    participant H as 人类
    participant PM as 产品管理
    participant DM as 交付管理
    participant SP as 专业角色
    participant WS as 任务工作区
    H->>PM: task-brief / 目标
    PM->>WS: product-brief
    PM->>DM: 交接 + product-brief
    DM->>WS: delivery-plan
    DM->>SP: 交接 + 验收标准 + 约束
    SP->>WS: 产物 + 证据
    SP-->>DM: 交接或状态
    DM->>WS: status-report、风险与变更
    DM->>H: 审批或决策请求
    H->>WS: approval 记录
    DM-->>PM: 交付结果或缺口
    PM->>H: 验收建议
```

1. 产品管理 bot 把人的请求转为 `product-brief`，写清目标、非目标、成功指标、范围和验收标准。
2. 交付管理 bot 生成 `delivery-plan`，列出里程碑、依赖、风险、门禁和负责人；命中 strict 触发条件时强制 `strict`。
3. 专业角色消费声明的输入并产出声明的输出，每个产物由 `meta.json`（结构化信息与证据）和 `content.md`（必备章节）组成。
4. 交接必须包含请求动作、约束、验收标准和产物引用；缺失输入转为提问或退回上游，不许编造。
5. 共享、外部或难以回退的操作单独记录在 approval JSON 中；人工专属决策始终归具名人类。
6. 任务为 `done` 时，`task check` 要求产物状态为 accepted 或 superseded，且不存在 pending 审批。

## 关键设计决定

- **中心调度 + 可选流程模板**：产品管理负责“做不做、做什么、范围和验收”，交付管理负责“谁来做、何时做完、依赖与风险”，不增加第三层总管 bot；模板是参考组合，不是强制流水线。
- **核心角色 + specialist**：核心库覆盖典型 Web 产品与服务端项目的端到端交付；AI/ML、数据平台、基础设施、性能、无障碍、隐私合规为 specialist 扩展。售前、商业分析、项目管理／交付管理、法务合规是正式角色。
- **一类产物一个负责角色**：产物元数据与正文分离，便于 Schema 校验、证据关联与版本追踪；草稿、评审中、已验收、已替代和阻塞状态防止草稿冒充验收结果。
- **默认 strict、按风险裁剪**：`balanced` 和 `fast` 只能减少可选文档和评审深度，不能删除审批门禁或强制质量检查；高风险触发条件强制 `strict`；模型建议保持厂商中立。
- **来源与许可证纪律**：全部内容原创；来源台账固定 commit、许可证结论、借鉴机制和风险提示；只有三个角色声明可选外部技能依赖，均固定版本并带内置替代方案，不复制第三方正文。

## 扩展方式与限制

新增角色改 `bots/<id>/manifest.json` 和 `evals.json` 后执行 `npm run build` 与 `npm run ci`；新增产物类型改 `config/artifact-types.json` 并同步角色与流程；新增运行时适配放在 `adapters/` 下，不把宿主细节写回角色清单。

已知限制：Orca 原生 bot 只能由 owner 在 Orca 内创建，适配器不能靠拷贝目录注册；实际模型评测需要外部 agent 命令与凭据；法律、安全、隐私和产品取舍仍由人类专家最终负责。
