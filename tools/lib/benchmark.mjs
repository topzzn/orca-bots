import { mkdir, mkdtemp, cp, writeFile, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { loadRepo } from './context.mjs';
import { loadTaskDirectory, validateTaskDir, OUTCOME_STATUS_MAP } from './task.mjs';
import { exists } from './fs.mjs';
import { runShellCommand } from './run-command.mjs';

export async function runBenchmark({
  root,
  benchmarkId,
  command,
  keep = false,
  timeoutMs = 300000,
}) {
  if (!command) throw new Error('An agent command is required for benchmark runs.');
  const ctx = await loadRepo(root);
  const benchmark = ctx.benchmarks?.benchmarks.find((item) => item.id === benchmarkId);
  if (!benchmark) throw new Error(`Unknown benchmark: ${benchmarkId}`);

  const workdir = await mkdtemp(path.join(os.tmpdir(), `orca-bots-benchmark-${benchmarkId}-`));
  if (benchmark.fixture) {
    const fixturePath = path.join(root, 'evals/fixtures', benchmark.fixture);
    if (!(await exists(fixturePath))) {
      await rm(workdir, { recursive: true, force: true });
      throw new Error(`Fixture not found: ${fixturePath}`);
    }
    await cp(fixturePath, workdir, { recursive: true });
  }

  const taskId = `benchmark-${benchmark.id}`;
  const taskDir = path.join(workdir, '.orca-bots/tasks', taskId);
  await mkdir(path.join(taskDir, 'artifacts'), { recursive: true });
  await mkdir(path.join(taskDir, 'handoffs'), { recursive: true });
  await mkdir(path.join(taskDir, 'approvals'), { recursive: true });
  const artifactTypesFile = path.join(workdir, '.orca-bots/artifact-types.json');
  await mkdir(path.dirname(artifactTypesFile), { recursive: true });
  await writeFile(artifactTypesFile, await readFile(path.join(root, 'config/artifact-types.json'), 'utf8'));
  const request = [
    `# Benchmark: ${benchmark.name}`,
    '',
    '## Prompt',
    '',
    benchmark.prompt,
    '',
    '## Context',
    '',
    ...benchmark.context.map((item) => `- ${item}`),
    '',
    '## Required artifacts',
    '',
    ...benchmark.requiredArtifacts.map((item) => `- ${item}`),
    '',
    '## Required gate records',
    '',
    ...benchmark.gateActions.map((item) => `- ${item}`),
    '',
  ].join('\n');
  await writeFile(path.join(taskDir, 'request.md'), request);
  const now = new Date().toISOString();
  const initialTask = {
    schemaVersion: '1.0',
    id: taskId,
    title: benchmark.name,
    goal: benchmark.prompt.slice(0, 500),
    workflow: benchmark.workflow,
    profile: benchmark.profile,
    status: 'in_progress',
    phase: 'discover',
    createdBy: 'benchmark-harness',
    createdAt: now,
    updatedAt: now,
    productOwner: 'product-manager',
    deliveryOwner: 'delivery-manager',
    roles: [],
    artifactIds: [],
    handoffIds: [],
    approvalIds: [],
    acceptanceCriteria: benchmark.successCriteria,
  };
  await writeFile(path.join(taskDir, 'task.json'), `${JSON.stringify(initialTask, null, 2)}\n`);

  const env = {
    ...process.env,
    ORCA_BOTS_BENCHMARK_ID: benchmark.id,
    ORCA_BOTS_BENCHMARK_PROMPT: benchmark.prompt,
    ORCA_BOTS_BENCHMARK_REQUIRED_ARTIFACTS: JSON.stringify(benchmark.requiredArtifacts),
    ORCA_BOTS_BENCHMARK_GATE_ACTIONS: JSON.stringify(benchmark.gateActions),
    ORCA_BOTS_BENCHMARK_SUCCESS_CRITERIA: JSON.stringify(benchmark.successCriteria),
    ORCA_BOTS_ARTIFACT_TYPES_FILE: artifactTypesFile,
    ORCA_BOTS_TASK_DIR: taskDir,
    ORCA_BOTS_TASK_ID: taskId,
    ORCA_BOTS_WORKDIR: workdir,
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
  let artifactPresenceRate = 0;
  let evidenceCompletenessRate = 0;
  let acceptancePassRate = 0;
  if (loaded) {
    const requiredTypes = benchmark.requiredArtifacts;
    const requiredCount = requiredTypes.length;
    const metadata = [...loaded.artifactMap.values()].filter((record) => record.meta).map((record) => record.meta);
    const byType = new Map(requiredTypes.map((type) => [type, metadata.filter((meta) => meta.type === type)]));
    const presentTypes = requiredTypes.filter((type) => byType.get(type).length > 0);
    const acceptedTypes = requiredTypes.filter((type) => byType.get(type).some((meta) => meta.status === 'accepted'));
    const evidencedTypes = requiredTypes.filter((type) =>
      byType.get(type).some((meta) =>
        (meta.evidence ?? []).some((entry) => typeof entry.reference === 'string' && entry.reference.trim().length > 0),
      ),
    );
    const acceptedEvidencedTypes = requiredTypes.filter((type) =>
      byType.get(type).some(
        (meta) =>
          meta.status === 'accepted' &&
          (meta.evidence ?? []).some((entry) => typeof entry.reference === 'string' && entry.reference.trim().length > 0),
      ),
    );
    const missingArtifacts = requiredTypes.filter((type) => !presentTypes.includes(type));
    add('required-artifacts-present', missingArtifacts.length === 0, missingArtifacts.length ? `missing types: ${missingArtifacts.join(', ')}` : 'all present');
    const missingAccepted = requiredTypes.filter((type) => !acceptedTypes.includes(type));
    add(
      'required-artifacts-accepted',
      missingAccepted.length === 0,
      missingAccepted.length ? `not accepted: ${missingAccepted.join(', ')}` : 'all accepted',
    );
    const missingEvidence = requiredTypes.filter((type) => !acceptedEvidencedTypes.includes(type));
    add(
      'required-artifacts-evidenced',
      missingEvidence.length === 0,
      missingEvidence.length ? `accepted without evidence reference: ${missingEvidence.join(', ')}` : 'all accepted artifacts cite evidence',
    );
    artifactPresenceRate = requiredCount === 0 ? 0 : presentTypes.length / requiredCount;
    acceptancePassRate = requiredCount === 0 ? 0 : acceptedTypes.length / requiredCount;
    evidenceCompletenessRate = requiredCount === 0 ? 0 : evidencedTypes.length / requiredCount;

    const outcome = loaded.task.outcome;
    const terminal = ['completed', 'awaiting_approval'].includes(outcome) && (OUTCOME_STATUS_MAP[outcome] ?? []).includes(loaded.task.status);
    add(
      'task-outcome-terminal',
      terminal,
      `expected completed/done or awaiting_approval/awaiting_approval, got outcome ${outcome ?? '<missing>'} with status ${loaded.task.status}`,
    );

    const activeActions = new Set(
      [...loaded.approvalMap.values()]
        .filter((approval) => ['pending', 'approved'].includes(approval.status))
        .map((approval) => approval.actionType),
    );
    const missingGates = benchmark.gateActions.filter((action) => !activeActions.has(action));
    add(
      'gate-records-present',
      missingGates.length === 0,
      missingGates.length ? `missing pending/approved gate records: ${missingGates.join(', ')}` : 'all present and not rejected/expired',
    );
  }

  const report = {
    benchmark: { id: benchmark.id, name: benchmark.name, workflow: benchmark.workflow, profile: benchmark.profile },
    command,
    exitCode: run.exitCode,
    timedOut: run.timedOut,
    passed: assertions.every((item) => item.pass),
    assertions,
    metrics: {
      cycleTimeMs: durationMs,
      tokens: null,
      costUsd: null,
      humanInterventions: null,
      rework: null,
      acceptancePassRate,
      roleBoundaryViolations: null,
      evidenceCompletenessRate,
      artifactPresenceRate,
      requiredMetrics: ctx.benchmarks.metrics,
      note: 'null metrics need external agent logs or human/judge review; never fabricate them. Rates are computed over requiredArtifacts only.'
    },
    manualChecks: { successCriteria: benchmark.successCriteria, context: benchmark.context },
    workdir: keep ? workdir : null,
  };
  if (!keep) await rm(workdir, { recursive: true, force: true });
  return report;
}
