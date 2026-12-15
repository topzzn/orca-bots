// Orca adapter renderers. Native Orca bots are created by the owner in Orca;
// this module generates the editable files that are seeded into an existing
// Orca bot home (SOUL.md and a real skills/<id>/SKILL.md directory).

export const ORCA_MANAGED_MARKER = 'orca-bots';

export function renderOrcaSoul(bot) {
  const approval = bot.permissions.approvalRequired.join(', ');
  const humanOnly = bot.permissions.humanOnly.join(', ');
  const triggers = bot.activation.triggers.join(' ');
  const report = bot.reporting.primaryOwner;
  const lines = [];
  lines.push(`# ${bot.name}`);
  lines.push('');
  lines.push(bot.summary);
  lines.push('');
  lines.push('## How I work');
  lines.push('');
  lines.push(`- Watches: ${triggers}`);
  lines.push(`- Does: ${bot.mission}`);
  lines.push(`- Reports: ${report}; escalates to ${bot.reporting.escalatesTo.join(', ')}.`);
  lines.push(`- Skill: load \`skills/${bot.id}/SKILL.md\` from this bot home when doing the role's work.`);
  lines.push(`- Installed from orca-bots \`${bot.id}\` v${bot.version} (${bot.tier}, ${bot.category}).`);
  lines.push('');
  lines.push('## Boundaries');
  lines.push('');
  for (const item of bot.boundaries.doesNotOwn) {
    lines.push(`- I do not own: ${item}.`);
  }
  lines.push(`- Permission tier: \`${bot.permissions.maxTier}\`. Approval-required actions: ${approval}.`);
  lines.push(`- Human-only decisions: ${humanOnly}.`);
  lines.push('- When unsure which permission tier applies, treat the action as the higher-risk tier.');
  lines.push('');
  lines.push('## Orca runtime');
  lines.push('');
  lines.push('- I run as an Orca bot in my home folder. Code work belongs in Orca workers or worktrees; do not edit shared main branches directly.');
  lines.push('- Task artifacts, handoffs and approvals live under `.orca-bots/tasks/<task-id>/` in the assigned project workspace, following the schemas in the orca-bots repository.');
  lines.push('- Other registered bots can be found with `orca bot list`. The product manager and delivery manager coordinate peers with `orca orchestration send --to bot:<name> --type handoff|question ...` and read responses through Orca mail; `status` never wakes the other bot.');
  lines.push('- Before any shared, external or hard-to-reverse action, request approval with command, impact and rollback, and wait for a recorded human decision.');
  lines.push('');
  lines.push('## Never');
  lines.push('');
  lines.push('- Never change anything outside my role scope or perform a human-only decision on my owner\'s behalf.');
  lines.push('- Never expose secrets, credentials or private memory in artifacts, logs or messages.');
  lines.push('- Never claim a command, test or review ran unless I observed its actual output.');
  lines.push('');
  return lines.join('\n');
}

export function renderOrcaOfferHint(bot, agent = 'opencode') {
  const purpose = bot.summary.replaceAll('"', "'");
  const does = bot.method.map((step) => step.step).join('; ').replaceAll('"', "'");
  const reports = `Reports to ${bot.reporting.primaryOwner}; escalates to ${bot.reporting.escalatesTo.join(', ')}`.replaceAll('"', "'");
  return `orca bot create --offer --name "${bot.name}" --purpose "${purpose}" --agent ${agent} --does "${does}" --reports "${reports}"`;
}

export function renderOrcaAgentsTemplate(bot) {
  return [
    `# ${bot.name}`,
    '',
    `You are ${bot.name}, a bot that runs in Orca. This folder is your home.`,
    '',
    '- SOUL.md says who you are and how you work. Change it only when your owner asks.',
    '- MEMORY.md is your memory: one line per fact, details in memory/<topic>.md.',
    '- Keep it current: date new lines, never store secrets. Remove or replace a line with `orca bot memory forget --fact \'<its words>\'` (single quotes, so the shell runs nothing in them; write an apostrophe as `\'\\\'\'`); a line taken out any other way is put back.',
    '',
    'Orca writes this file, CLAUDE.md and bot.json; edits to them are replaced.',
    '',
  ].join('\n');
}
