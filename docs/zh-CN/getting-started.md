# 快速开始

[English Getting Started](../getting-started.md)

## 环境要求

- Node.js 22 或更新版本；不需要安装第三方依赖。
- Git。
- 可选：Orca 1.4.x，用于原生 bot seed 和 bot 间协同。

## 1. 校验仓库

```bash
node --version
npm run ci
node bin/orca-bots.mjs validate
node bin/orca-bots.mjs task check examples/sample-task
```

正常输出包含：

```text
build check passed: 55 generated files match manifests
Validation passed: 27 bots, 7 workflows, 24 sources
Task check passed: examples/sample-task
```

`npm run ci` 会检查生成文件是否漂移、执行 Schema 与交叉引用校验、检查文档链接并运行测试。

## 2. 直接使用单个 bot（便携核心）

每个角色都有可加载技能：

```text
bots/product-manager/skills/product-manager/SKILL.md
```

把 `product-manager` 目录复制到支持 Agent Skills 的技能目录，或让 Agent 直接读取该文件；需要完整角色契约时再读 `ROLE.md`。

技能要求 bot：读取任务简报与输入；缺失必需信息时只问一个聚焦问题或退回上游；在 `.orca-bots/tasks/<task-id>/` 下写产物；遇到审批和人工门禁必须停下；给下一角色生成交接包。完整文件协议见 [产物与交接协议](../artifacts-and-handoffs.md)。

## 3. 建立任务工作区

最小任务目录结构：

```text
<project>/
  .orca-bots/tasks/<task-id>/
    task.json
    artifacts/<artifact-id>/
      meta.json
      content.md
    handoffs/<handoff-id>.json
    approvals/<approval-id>.json
```

可以从 `examples/sample-task/` 复制，或按 `schemas/` 中的 Schema 由 Agent 生成。校验命令：

```bash
node bin/orca-bots.mjs task check .orca-bots/tasks/<task-id>
```

检查项包括 ID、Schema、Markdown 必备章节、产物引用、审批一致性和 strict 触发规则。

## 4. 按需选择流程模板

`workflows/` 提供 7 个模板：新产品 0 到 1、功能迭代、缺陷修复、事故响应、安全审计、合规审查、售前方案。模板列出负责角色、依赖、产物和门禁；产品管理和交付管理根据实际情况裁剪，不强迫不适用角色，也不影响直接调用单个 bot。

## 5. 接入 Orca 原生 bots

Orca 原生 bot 必须由 owner 先在 Orca 中创建。orca-bots 只向已创建的 bot home 写入内容：

```bash
# 查看匹配结果与未匹配角色的 offer 创建命令
node bin/orca-bots.mjs orca plan

# 在 Orca 中创建对应 bot 后执行 seed
node bin/orca-bots.mjs orca seed --bot product-manager \
  --bot-home ~/.orca/bots/product-manager --force

# 验证已注册 bot、描述与安装完整性
orca bot list
node bin/orca-bots.mjs orca seed --all --force
node bin/orca-bots.mjs orca verify --live --json
```

`orca verify` 默认只读离线检查文件完整性与冲突，`--live` 额外检查 Orca 注册与可达并提示 Home Chat 可能早于 seed；`orca seed --all` 跳过未匹配角色，任一批量写入失败则非零退出。

seed 会写入 `SOUL.md`、`skills/<id>/SKILL.md` 和 `skills/<id>/references/` 协议参考包（Schema、工作区协议、配置与流程模板）；`--dry-run` 只预览冲突不写入。写入内容、备份机制、限制以及 Orca 协同命令见 [Orca 适配器指南](../orca-adapter.md)。

## 6. 运行场景评测

评测器执行你提供的外部 Agent 命令，并检查其留下的任务协议：

```bash
node bin/orca-bots.mjs eval run --bot product-manager \
  --case normal-deliverable \
  --command 'node /path/to/your-agent-runner.mjs'
```

评测器会把角色技能与协议参考文件放进临时工作区，并设置 `ORCA_BOTS_EVAL_PROMPT`、`ORCA_BOTS_EVAL_CONTEXT_FILE`、`ORCA_BOTS_TASK_DIR`、`ORCA_BOTS_EVAL_SKILL_DIR` 等环境变量；不向被测命令暴露期望答案或仓库路径。检查项包括期望结果状态、产物章节、交接与审批记录，并输出带评分表的 JSON 报告。端到端基准可运行：

```bash
node bin/orca-bots.mjs benchmark run --id bugfix \
  --command 'node /path/to/your-agent-runner.mjs'
```

基准运行器要求必需产物为 accepted、带证据引用且任务达到终态（completed/done 或 awaiting_approval/awaiting_approval），并检查 pending/approved 审批门禁记录，然后输出七项指标骨架；口径与如实报告要求见 [评测体系](../evaluation.md)。

## 下一步

- 查看 [中文角色总览](roles.md) 和英文生成的 [角色目录](../roles.md)。
- 了解协同机制：[编排与协同](../orchestration.md)。
- 了解权限：[权限协议](../permissions.md)；档位：[质量档位](../profiles.md)。
- 来源与许可证：[来源说明](../sources.md)。
