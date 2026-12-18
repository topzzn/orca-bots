import { renderFrontmatter } from './frontmatter.mjs';

const GENERATED_NOTICE =
  '<!-- GENERATED FILE: edit manifest.json (and evals.json for scenarios), then run `node tools/build.mjs`. -->';

function bulletList(items, indent = '') {
  return items.map((item) => `${indent}- ${item}`).join('\n');
}

function titleCase(value) {
  return value
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function roleNamesFromManifests(manifests) {
  return new Map(manifests.map((bot) => [bot.id, bot.name]));
}

export function artifactTypeMap(artifactTypes) {
  return new Map(artifactTypes.types.map((entry) => [entry.id, entry]));
}

export function roleLabel(roleId, roleNames = new Map()) {
  const displayName = roleNames.get(roleId);
  return displayName ? `${displayName} (${roleId})` : roleId;
}

export function renderRole(bot, artifactTypes, roleNames = new Map()) {
  const types = artifactTypeMap(artifactTypes);
  const lines = [];
  lines.push(GENERATED_NOTICE);
  lines.push('');
  lines.push(`# ${bot.name}`);
  lines.push('');
  lines.push(`> ${titleCase(bot.tier)} · ${titleCase(bot.category)} · bot id \`${bot.id}\``);
  lines.push('');
  lines.push('## Summary');
  lines.push('');
  lines.push(bot.summary);
  lines.push('');
  lines.push('## Mission');
  lines.push('');
  lines.push(bot.mission);
  lines.push('');
  lines.push('## Activation');
  lines.push('');
  lines.push('Use this role when:');
  lines.push(bulletList(bot.activation.triggers));
  lines.push('');
  lines.push('Do not use it for:');
  lines.push(bulletList(bot.activation.notFor));
  lines.push('');
  lines.push('## Responsibilities');
  lines.push('');
  for (const item of bot.responsibilities) {
    lines.push(`- **${item.outcome}** Produces: ${item.output}`);
  }
  lines.push('');
  lines.push('## Authority and boundaries');
  lines.push('');
  lines.push(`- **Owns:** ${bot.boundaries.owns.join('; ')}`);
  lines.push(`- **Does not own:** ${bot.boundaries.doesNotOwn.join('; ')}`);
  lines.push(`- **Decides:** ${bot.boundaries.decides.join('; ')}`);
  lines.push(`- **Recommends:** ${bot.boundaries.recommends.join('; ')}`);
  lines.push(`- **Escalates:** ${bot.boundaries.escalates.join('; ')}`);
  lines.push('');
  lines.push('## Inputs');
  lines.push('');
  lines.push('| Id | Artifact type | Required | How to use it |');
  lines.push('| --- | --- | --- | --- |');
  for (const input of bot.inputs) {
    lines.push(`| \`${input.id}\` | \`${input.artifactType}\` | ${input.required ? 'Yes' : 'No'} | ${input.description} |`);
  }
  lines.push('');
  lines.push('## Outputs and artifact contracts');
  lines.push('');
  for (const output of bot.outputs) {
    const type = types.get(output.artifactType);
    lines.push(`### \`${output.artifactType}\``);
    lines.push('');
    lines.push(output.purpose);
    lines.push('');
    lines.push(`Required sections: ${type.requiredSections.map((section) => `**${section}**`).join(', ')}.`);
    lines.push('');
    lines.push('Acceptance checks:');
    lines.push(bulletList(output.acceptance));
    lines.push('');
  }
  lines.push('Store each artifact under `.orca-bots/tasks/<task-id>/artifacts/<artifact-id>/` as `meta.json` plus `content.md` using the schemas in `schemas/`.');
  lines.push('');
  lines.push('## Reporting and collaboration');
  lines.push('');
  lines.push(`- **Primary owner:** ${roleLabel(bot.reporting.primaryOwner, roleNames)}`);
  lines.push(`- **Escalates to:** ${bot.reporting.escalatesTo.map((id) => roleLabel(id, roleNames)).join(', ')}`);
  lines.push(`- **Upstream:** ${bot.collaboration.upstream.join(', ')}`);
  lines.push(`- **Downstream:** ${bot.collaboration.downstream.join(', ')}`);
  lines.push(`- **Consults:** ${bot.collaboration.consult.join(', ')}`);
  lines.push('');
  lines.push('### Handoff rules');
  lines.push('');
  for (const rule of bot.handoffRules) {
    const artifacts = rule.withArtifacts?.length ? ` Attach: ${rule.withArtifacts.join(', ')}.` : '';
    lines.push(`- **When:** ${rule.when} **To:** ${roleLabel(rule.to, roleNames)}. **Send:** ${rule.send}${artifacts}`);
  }
  lines.push('');
  lines.push('## Permissions');
  lines.push('');
  lines.push(`- **Maximum tier:** \`${bot.permissions.maxTier}\``);
  lines.push(`- **Requires approval:** ${bot.permissions.approvalRequired.join(', ')}`);
  lines.push(`- **Human-only decisions:** ${bot.permissions.humanOnly.join(', ')}`);
  lines.push('');
  lines.push('Read-only and local-write permissions never override the shared permission protocol: shared, external and hard-to-reverse actions always need recorded approval, and listed human-only decisions always stay with a named human.');
  lines.push('');
  lines.push('## Tools and external dependencies');
  lines.push('');
  lines.push(`- **Required:** ${bot.tools.required.join(', ')}`);
  lines.push(`- **Optional:** ${bot.tools.optional.length ? bot.tools.optional.join(', ') : 'none'}`);
  if (bot.tools.externalDependencies.length) {
    lines.push('- **Optional external dependencies:**');
    for (const dependency of bot.tools.externalDependencies) {
      lines.push(
        `  - \`${dependency.id}\`: ${dependency.useFor} Source ${dependency.source} at commit \`${dependency.commit}\` (${dependency.license}). Install: \`${dependency.install}\`. Fallback: ${dependency.fallback}`,
      );
    }
  } else {
    lines.push('- **Optional external dependencies:** none');
  }
  lines.push('');
  lines.push('## Model profile');
  lines.push('');
  lines.push(`- **Reasoning:** ${bot.modelProfile.reasoning}`);
  lines.push(`- **Context:** ${bot.modelProfile.context}`);
  lines.push(`- **Notes:** ${bot.modelProfile.notes}`);
  lines.push('');
  lines.push('## Quality bar');
  lines.push('');
  lines.push(bulletList(bot.qualityBar));
  lines.push('');
  lines.push('## Failure modes and guardrails');
  lines.push('');
  for (const mode of bot.failureModes) {
    lines.push(`- **Failure:** ${mode.failure} **Guardrail:** ${mode.guardrail}`);
  }
  lines.push('');
  lines.push('## Escalate when');
  lines.push('');
  lines.push(bulletList(bot.escalateWhen));
  lines.push('');
  lines.push('## Provenance');
  lines.push('');
  for (const item of bot.provenance) {
    lines.push(`- **${item.source}:** ${item.mechanism}`);
  }
  lines.push('');
  return lines.join('\n');
}

export function renderSkill(bot, artifactTypes, workflows = [], roleNames = new Map()) {
  const types = artifactTypeMap(artifactTypes);
  const triggers = bot.activation.triggers.map((item) => item.replace(/[.\s]+$/u, '')).join('; ');
  const description = `${bot.summary.replace(/[.\s]+$/u, '')}. Use when: ${triggers}.`;
  const frontmatter = renderFrontmatter({
    name: bot.id,
    description,
    license: 'Apache-2.0',
    compatibility: 'Agent Skills compatible; Orca adapter included',
  });
  const lines = [];
  lines.push(frontmatter.trimEnd());
  lines.push(GENERATED_NOTICE);
  lines.push('');
  lines.push(`# ${bot.name}`);
  lines.push('');
  lines.push(bot.summary);
  lines.push('');
  lines.push('## Use this skill when');
  lines.push(bulletList(bot.activation.triggers));
  lines.push('');
  lines.push('## Do not use it for');
  lines.push(bulletList(bot.activation.notFor));
  lines.push('');
  lines.push('## Operating contract');
  lines.push('');
  lines.push('- Work inside the assigned task workspace and write only your role artifacts plus explicitly approved local changes.');
  lines.push(`- Your maximum permission tier is \`${bot.permissions.maxTier}\`. Approval-required actions: ${bot.permissions.approvalRequired.join(', ')}. Human-only decisions: ${bot.permissions.humanOnly.join(', ')}.`);
  lines.push('- Record task state, artifacts, handoffs and approvals under `.orca-bots/tasks/<task-id>/` with `task.json`, `artifacts/<artifact-id>/{meta.json,content.md}`, `handoffs/<handoff-id>.json` and `approvals/<approval-id>.json`.');
  lines.push('- The full protocol is bundled with an Orca-seeded skill under `references/`: `references/docs/artifacts-and-handoffs.md`, `references/schemas/`, `references/config/artifact-types.json`, `references/config/permissions.json`, `references/config/profiles.json` and `references/workflows/`. In the source repository the same files live at `docs/artifacts-and-handoffs.md`, `schemas/`, `config/` and `workflows/`.');
  lines.push('- If required input is missing, do not invent it. Ask a focused question or return the task upstream with the evidence of what is missing.');
  lines.push('- Shared or irreversible actions always need a recorded approval with command, impact and rollback, and decided approvals must use a named human identifier `human:<name>`. When unsure, treat the action as the higher-risk tier.');
  lines.push('');
  if (workflows.length) {
    lines.push('## Workflow templates');
    lines.push('');
    lines.push('Set `task.json#workflow` to one of these templates when composing multiple roles; the full JSON definition is in `references/workflows/<id>.json` (or `workflows/<id>.json` in the repository).');
    lines.push('');
    lines.push('| Workflow | Default profile | Use when | Required steps (owner) | Gates |');
    lines.push('| --- | --- | --- | --- | --- |');
    for (const workflow of workflows) {
      const requiredSteps = workflow.steps
        .filter((step) => step.required)
        .map((step) => `${step.id} (${step.owner})`)
        .join(', ');
      const gates = workflow.steps
        .flatMap((step) => (step.gates ?? []).filter((gate) => gate.action).map((gate) => `${gate.type}:${gate.action}${gate.when || !step.required ? ' (conditional)' : ''}`))
        .join(', ') || 'none';
      lines.push(`| \`${workflow.id}\` | ${workflow.defaultProfile} | ${workflow.whenToUse.join(' ')} | ${requiredSteps} | ${gates} |`);
    }
    lines.push('');
  }
  lines.push('## Workflow');
  lines.push('');
  bot.method.forEach((step, index) => {
    lines.push(`${index + 1}. **${step.step}**`);
    for (const action of step.actions) {
      lines.push(`   - ${action}`);
    }
    lines.push(`   - Done when: ${step.doneWhen}`);
  });
  lines.push('');
  lines.push('## Inputs to collect');
  lines.push('');
  for (const input of bot.inputs) {
    lines.push(`- ${input.required ? 'Required' : 'Optional'} \`${input.artifactType}\`: ${input.description}`);
  }
  lines.push('');
  lines.push('## Outputs and artifact contract');
  lines.push('');
  for (const output of bot.outputs) {
    const type = types.get(output.artifactType);
    lines.push(`### \`${output.artifactType}\``);
    lines.push('');
    lines.push(output.purpose);
    lines.push('');
    lines.push(`Required headings in \`content.md\`: ${type.requiredSections.join(', ')}.`);
    lines.push('');
    lines.push('Acceptance checks:');
    lines.push(bulletList(output.acceptance));
    lines.push('');
  }
  lines.push('## Handoff and escalation');
  lines.push('');
  lines.push('In Orca, confirm the recipient display name with `orca bot list` and send with `--to bot:"<display name>"`; the parenthesized role id is the manifest id.');
  lines.push('');
  for (const rule of bot.handoffRules) {
    const artifacts = rule.withArtifacts?.length ? ` Include artifacts: ${rule.withArtifacts.join(', ')}.` : '';
    lines.push(`- When ${rule.when}, hand off to **${roleLabel(rule.to, roleNames)}**: ${rule.send}${artifacts}`);
  }
  lines.push('');
  lines.push('Escalate to a human when:');
  lines.push(bulletList(bot.escalateWhen));
  lines.push('');
  if (bot.tools.externalDependencies.length) {
    lines.push('## Optional external tools');
    lines.push('');
    lines.push('These are optional, pinned and not required for core execution. Check before use, ask the user before installing or fetching anything, and fall back to the built-in workflow if unavailable.');
    lines.push('');
    for (const dependency of bot.tools.externalDependencies) {
      lines.push(`- **${dependency.id}** (${dependency.license}, ${dependency.source} at \`${dependency.commit}\`): ${dependency.useFor} Install only with user approval: ${dependency.install} Fallback: ${dependency.fallback}`);
    }
    lines.push('');
  }
  lines.push('## Self-check before returning');
  lines.push('');
  lines.push(bulletList(bot.qualityBar));
  lines.push('');
  lines.push('Avoid these failure modes:');
  for (const mode of bot.failureModes) {
    lines.push(`- **${mode.failure}** ${mode.guardrail}`);
  }
  lines.push('');
  return lines.join('\n');
}

export function renderCatalog(bots, artifactTypes) {
  const types = artifactTypeMap(artifactTypes);
  const core = bots.filter((bot) => bot.tier === 'core');
  const specialist = bots.filter((bot) => bot.tier === 'specialist');
  const categories = [
    ['product-experience', 'Product & Experience'],
    ['business-governance', 'Business & Governance'],
    ['technology', 'Technology'],
    ['quality-risk', 'Quality & Risk'],
    ['delivery-operations', 'Delivery & Operations'],
  ];
  const lines = [];
  lines.push(GENERATED_NOTICE);
  lines.push('');
  lines.push('# Role Catalog');
  lines.push('');
  lines.push(
    `The library contains **${bots.length} roles**: ${core.length} core roles and ${specialist.length} specialist roles. All role IDs are stable bot IDs; invoke a role directly or let the product manager and delivery manager compose it into a workflow.`,
  );
  lines.push('');
  lines.push('| Bot ID | Role | Tier | Category | Primary outputs |');
  lines.push('| --- | --- | --- | --- | --- |');
  for (const bot of bots) {
    lines.push(
      `| [\`${bot.id}\`](../bots/${bot.id}/ROLE.md) | ${bot.name} | ${bot.tier} | ${bot.category} | ${bot.outputs.map((output) => `\`${output.artifactType}\``).join(', ')} |`,
    );
  }
  lines.push('');
  for (const [category, label] of categories) {
    const group = bots.filter((bot) => bot.category === category);
    if (!group.length) continue;
    lines.push(`## ${label}`);
    lines.push('');
    for (const bot of group) {
      lines.push(`### ${bot.name} (\`${bot.id}\`)`);
      lines.push('');
      lines.push(`**Tier:** ${bot.tier} · **Lifecycle phases:** ${bot.lifecyclePhases.join(', ')}`);
      lines.push('');
      lines.push(bot.summary);
      lines.push('');
      lines.push(`**Primary owner:** ${bot.reporting.primaryOwner} · **Outputs:** ${bot.outputs.map((output) => `\`${output.artifactType}\``).join(', ')}`);
      lines.push('');
      lines.push(`**Use when:** ${bot.activation.triggers.join('; ')}.`);
      lines.push('');
      lines.push(`**Does not own:** ${bot.boundaries.doesNotOwn.join('; ')}.`);
      lines.push('');
    }
  }
  lines.push('## Contract lookup');
  lines.push('');
  lines.push('Artifact types declare the required Markdown headings validated by `node bin/orca-bots.mjs validate` and `task check`:');
  lines.push('');
  lines.push('| Artifact type | Required sections |');
  lines.push('| --- | --- |');
  for (const type of artifactTypes.types) {
    lines.push(`| \`${type.id}\` | ${type.requiredSections.join(', ')} |`);
  }
  lines.push('');
  return lines.join('\n');
}
