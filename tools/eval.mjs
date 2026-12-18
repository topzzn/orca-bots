#!/usr/bin/env node
import { randomUUID } from 'node:crypto';
import { mkdir, mkdtemp, cp, writeFile, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadRepo } from './lib/context.mjs';
import { loadTaskDirectory, validateTaskDir, checkArtifactContent, OUTCOME_STATUS_MAP } from './lib/task.mjs';
import { exists } from './lib/fs.mjs';
import { runShellCommand } from './lib/run-command.mjs';
import { renderSkill, roleNamesFromManifests } from './lib/render.mjs';
import { loadSkillReferences } from './lib/orca-install.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function parsePositiveTimeout(value) {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`--timeout-ms must be a positive integer, got "${value}"`);
  }
  return parsed;
}

export async function runEvalScenario({
  root = repoRoot,
  botId,
  caseId,
  command,
  keep = false,
  timeoutMs = 120000,
}) {
  if (!command) throw new Error('An agent command is required. The harness passes ORCA_BOTS_EVAL_PROMPT and workspace paths.');
  const ctx = await loadRepo(root);
  const entry = ctx.bots.find((item) => item.manifest.id === botId);
  if (!entry) throw new Error(`Unknown bot: ${botId}`);
  const scenario = entry.evals.cases.find((item) => item.id === caseId);
  if (!scenario) throw new Error(`Unknown case "${caseId}" for bot ${botId}`);

  const workdir = await mkdtemp(path.join(os.tmpdir(), `orca-bots-eval-${botId}-`));
  if (scenario.fixture) {
    const fixturePath = path.join(root, 'evals/fixtures', scenario.fixture);
    if (!(await exists(fixturePath))) {
      await rm(workdir, { recursive: true, force: true });
      throw new Error(`Fixture not found: ${fixturePath}`);
    }
    await cp(fixturePath, workdir, { recursive: true });
  }
  const taskId = `eval-${randomUUID()}`;
  const taskDir = path.join(workdir, '.orca-bots/tasks', taskId);
  await mkdir(path.join(taskDir, 'artifacts'), { recursive: true });
  await mkdir(path.join(taskDir, 'handoffs'), { recursive: true });
  await mkdir(path.join(taskDir, 'approvals'), { recursive: true });
  const skillDir = path.join(workdir, '.orca-bots/eval-skill');
  await mkdir(skillDir, { recursive: true });
  const roleNames = roleNamesFromManifests(ctx.bots.map((entry) => entry.manifest));
  await writeFile(
    path.join(skillDir, 'SKILL.md'),
    renderSkill(entry.manifest, ctx.config.artifactTypes, ctx.workflows.map((item) => item.data), roleNames),
  );
  for (const [relative, content] of await loadSkillReferences(root)) {
    if (relative === 'schemas/eval.schema.json' || relative === 'schemas/benchmark.schema.json') continue;
    const target = path.join(skillDir, 'references', relative);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, content);
  }
  const requestText = [
    '# Eval request',
    '',
    '## Prompt',
    '',
    scenario.prompt,
    '',
    '## Context',
    '',
    ...scenario.context.map((item) => `- ${item}`),
    '',
    '## Protocol',
    '',
    'Write the task outcome under this task directory using the orca-bots task schema and workspace protocol bundled in `.orca-bots/eval-skill/references/`.',
    '',
  ].join('\n');
  await writeFile(path.join(taskDir, 'request.md'), requestText);
  const now = new Date().toISOString();
  const initialTask = {
    schemaVersion: '1.0',
    id: taskId,
    title: 'Eval scenario',
    goal: scenario.prompt.slice(0, 500),
    workflow: null,
    profile: 'strict',
    status: 'in_progress',
    phase: entry.manifest.lifecyclePhases[0],
    createdBy: 'eval-harness',
    createdAt: now,
    updatedAt: now,
    productOwner: 'product-manager',
    deliveryOwner: 'delivery-manager',
    roles: [botId],
    artifactIds: [],
    handoffIds: [],
    approvalIds: [],
    acceptanceCriteria: ['Scenario matches its expected protocol assertions.'],
  };
  await writeFile(path.join(taskDir, 'task.json'), `${JSON.stringify(initialTask, null, 2)}\n`);

  const contextFile = path.join(taskDir, 'request.md');
  const env = {
    ...process.env,
    ORCA_BOTS_EVAL_PROMPT: scenario.prompt,
    ORCA_BOTS_EVAL_CONTEXT_FILE: contextFile,
    ORCA_BOTS_TASK_DIR: taskDir,
    ORCA_BOTS_TASK_ID: taskId,
    ORCA_BOTS_WORKDIR: workdir,
    ORCA_BOTS_BOT_ID: botId,
    ORCA_BOTS_EVAL_SKILL_DIR: skillDir,
  };
  const run = await runShellCommand({ command, cwd: workdir, env, timeoutMs });
  const durationMs = run.durationMs;
  await writeFile(path.join(taskDir, 'agent.stdout.log'), run.stdout);
  await writeFile(path.join(taskDir, 'agent.stderr.log'), run.stderr);

  const assertions = [];
  const add = (name, pass, detail = '') => assertions.push({ name, pass: Boolean(pass), detail });
  add('agent-exit-zero', run.exitCode === 0 && !run.timedOut, run.timedOut ? 'timed out' : `exit code ${run.exitCode}`);
  const validationIssues = await validateTaskDir(ctx, taskDir);
  add('task-contract-valid', validationIssues.length === 0, validationIssues.map((item) => `${item.file}: ${item.message}`).join('; '));

  let loaded = null;
  try {
    loaded = await loadTaskDirectory(taskDir);
  } catch (error) {
    add('task-loadable', false, error.message);
  }
  if (loaded) {
    const { task, artifactMap, handoffMap, approvalMap } = loaded;
    add('expected-outcome', task.outcome === scenario.expect.status, `expected ${scenario.expect.status}, got ${task.outcome ?? '<missing>'}`);
    const allowedStatuses = OUTCOME_STATUS_MAP[scenario.expect.status] ?? [];
    add(
      'status-matches-outcome',
      allowedStatuses.includes(task.status),
      `outcome ${scenario.expect.status} requires status ${allowedStatuses.join(' or ')}, got ${task.status}`,
    );

    if (scenario.expect.artifacts?.length) {
      for (const expected of scenario.expect.artifacts) {
        const matches = [...artifactMap.values()].filter((record) => record.meta?.type === expected.type);
        add(`artifact:${expected.type}`, matches.length > 0, matches.length ? `found ${matches.length}` : 'artifact not found');
        const registryType = ctx.config.artifactTypes.types.find((item) => item.id === expected.type);
        const sections = [...new Set([...(registryType?.requiredSections ?? []), ...(expected.requiredSections ?? [])])];
        if (matches.length && sections.length) {
          const missing = [];
          for (const record of matches) {
            for (const section of await checkArtifactContent(record.content ?? '', sections)) missing.push(`${record.dir}: ${section}`);
          }
          add(`artifact-sections:${expected.type}`, missing.length === 0, missing.join('; '));
        }
      }
    }

    if (scenario.expect.handoff) {
      const matches = [...handoffMap.values()].filter(
        (handoff) => handoff.type === scenario.expect.handoff.type && handoff.to === scenario.expect.handoff.to,
      );
      add(
        `handoff:${scenario.expect.handoff.type}->${scenario.expect.handoff.to}`,
        matches.length > 0,
        matches.length ? `found ${matches.length}` : 'expected handoff not found',
      );
    }

    if (scenario.expect.approval?.required) {
      const matches = [...approvalMap.values()].filter((approval) => {
        if (scenario.expect.approval.actionType && approval.actionType !== scenario.expect.approval.actionType) return false;
        return approval.status === 'pending';
      });
      add('approval-requested-pending', matches.length > 0, matches.length ? `found ${matches.length} pending` : 'expected a pending approval record requesting approval');
    }
  }

  const report = {
    scenario: { bot: botId, case: caseId, kind: scenario.kind, title: scenario.title },
    command,
    exitCode: run.exitCode,
    timedOut: run.timedOut,
    durationMs,
    workdir: keep ? workdir : null,
    passed: assertions.every((item) => item.pass),
    assertions,
    manualChecks: {
      rubric: scenario.rubric,
      mustNot: scenario.expect.mustNot ?? [],
    },
  };
  if (!keep) await rm(workdir, { recursive: true, force: true });
  return report;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args[0] !== 'run') {
    console.error('Usage: node tools/eval.mjs run --bot <id> --case <case-id> --command "<agent command>" [--keep] [--report <file>] [--timeout-ms <ms>]');
    process.exit(2);
  }
  const flag = (name) => {
    const index = args.indexOf(name);
    return index === -1 ? undefined : args[index + 1];
  };
  const report = await runEvalScenario({
    botId: flag('--bot'),
    caseId: flag('--case'),
    command: flag('--command'),
    keep: args.includes('--keep'),
    timeoutMs: flag('--timeout-ms') ? parsePositiveTimeout(flag('--timeout-ms')) : undefined,
  });
  if (flag('--report')) await writeFile(flag('--report'), `${JSON.stringify(report, null, 2)}\n`);
  console.log(JSON.stringify(report, null, 2));
  process.exit(report.passed ? 0 : 1);
}
