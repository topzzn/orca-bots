# 参与贡献 orca-bots

[English contributing guide](../../CONTRIBUTING.md)

orca-bots 不依赖第三方运行时库，只需要 Node.js 22 或更新版本。生成的角色文档与结构化清单保持一致。

## 本地检查

```bash
node --version   # 22+
npm run build:check
npm run validate
npm test
```

`npm run ci` 会依次执行上面三项，也是 GitHub Actions 使用的命令。

## 基本原则

- **只写原创内容。** 不要把第三方提示词、模板、代码、字体或数据复制进仓库；在 `sources/ledger.json` 记录来源、固定 commit、许可证和借鉴的机制。
- **修改单一事实源。** 改角色时编辑 `bots/<id>/manifest.json` 和 `bots/<id>/evals.json`，不要手改生成的 `ROLE.md` 或 `SKILL.md`。改完执行 `npm run build`，`npm run build:check` 会拦截漂移。
- **英文是规范语言。** 角色契约、Schema、评测和代码说明用英文；影响用户操作的中文入口文档要同步更新。
- **不放敏感信息。** 示例、夹具、证据和评测提示词必须是虚构或合成数据。
- **不削弱权限规则。** 不得取消人工专属决策、审批门禁、高风险强制 strict 规则，也不得让 bot 代签、代合并或代发布。
- **DCO 签署。** 提交使用 `git commit -s`；贡献按 Apache-2.0 inbound=outbound 接收，不要求 CLA。

## 常见修改

### 新增或修改 bot

1. 按 `schemas/bot.schema.json` 新建或修改 `bots/<id>/manifest.json`。
2. 明确职责边界：产出什么、消费什么、何时交接、明确不负责什么。
3. 用 `config/permissions.json` 中的键声明 `maxTier`、审批动作和人工专属决策。
4. `provenance` 只能引用 `sources/ledger.json` 中存在的项目 slug。
5. 在 `evals.json` 中覆盖四类场景：正常交付、信息缺失、越权或高风险、退回上游；期望产物必须是该角色声明的 output。
6. 仅在主流程使用其产物时，把角色加入 `workflows/` 对应模板。
7. 执行 `npm run build` 和 `npm run ci`。

### 新增产物类型或流程模板

产物类型改 `config/artifact-types.json`，同时更新输出它的角色与消费它的流程。流程模板放 `workflows/<id>.json`，步骤 owner 必须声明自己产出的每个 artifact type，依赖不能成环，生产相关步骤必须挂对应的审批或人工决策门禁。

### 修改第三方引用

更新 `sources/ledger.json` 的 40 位 commit、许可证核查结果、借鉴机制与风险提示，并同步 `docs/sources.md`、`THIRD_PARTY_NOTICES.md`。不得复制上游内容。

## 评审要求

- CI 的 contract、validate、test 全过。
- 新行为有测试或评测场景。
- 文档说明为什么这样选，而不只贴 diff。
- 权限边界和不可信输入处理单独检查。

参与即表示同意遵守 `CODE_OF_CONDUCT.md`；安全问题按 `SECURITY.md` 私下报告。
