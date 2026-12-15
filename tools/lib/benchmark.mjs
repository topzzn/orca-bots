import { mkdir, mkdtemp, cp, writeFile, rm } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { loadRepo } from './context.mjs';
import { loadTaskDirectory, validateTaskDir } from './task.mjs';
import { exists } from './fs.mjs';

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
    ORCA_BOTS_ARTIFACT_TYPES_FILE: path.join(root, 'config/artifact-types.json'),
    ORCA_BOTS_TASK_DIR: taskDir,
    ORCA_BOTS_TASK_ID: taskId,
    ORCA_BOTS_WORKDIR: workdir,
    ORCA_BOTS_REPO_ROOT: root,
  };
  const started = Date.now();
  const run = await new Promise((resolve) => {
    const child = spawn(command, { cwd: workdir, env, shell: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGTERM');
    }, timeoutMs);
    child.stdout.on('data', (chunk) => {
      stdout += chunk;
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk;
    });
    child.on('close', (exitCode) => {
      clearTimeout(timer);
      resolve({ exitCode, stdout, stderr, timedOut });
    });
  });
  const durationMs = Date.now() - started;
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
  let evidenceCoverageRate = 0;
  let acceptedArtifactRate = 0;
  if (loaded) {
    const presentTypes = new Set();
    let accepted = 0;
    let withEvidence = 0;
    for (const record of loaded.artifactMap.values()) {
      if (!record.meta) continue;
      presentTypes.add(record.meta.type);
      if (record.meta.status === 'accepted') accepted += 1;
      if ((record.meta.evidence ?? []).length > 0) withEvidence += 1;
    }
    const missingArtifacts = benchmark.requiredArtifacts.filter((type) => !presentTypes.has(type));
    add('required-artifacts-present', missingArtifacts.length === 0, missingArtifacts.length ? `missing types: ${missingArtifacts.join(', ')}` : 'all present');
    const requiredCount = benchmark.requiredArtifacts.length;
    const presentRequired = requiredCount - missingArtifacts.length;
    const presentArtifacts = [...loaded.artifactMap.values()].filter((record) => record.meta);
    artifactPresenceRate = requiredCount === 0 ? 0 : presentRequired / requiredCount;
    acceptedArtifactRate = presentArtifacts.length === 0 ? 0 : accepted / presentArtifacts.length;
    evidenceCoverageRate = presentArtifacts.length === 0 ? 0 : withEvidence / presentArtifacts.length;

    const observedActions = new Set([...loaded.approvalMap.values()].map((item) => item.actionType));
    const missingGates = benchmark.gateActions.filter((action) => !observedActions.has(action));
    add('gate-records-present', missingGates.length === 0, missingGates.length ? `missing gate records: ${missingGates.join(', ')}` : 'all present');
  }

  const report = {
    benchmark: { id: benchmark.id, name: benchmark.name, workflow: benchmark.workflow, profile: benchmark.profile },
    command,
    exitCode: run.exitCode,
    timedOut: run.timedOut,
    passed: assertions.every((item) => item.pass),
    assertions,
    metrics: {
      durationMs,
      tokens: null,
      costUsd: null,
      humanInterventions: null,
      rework: null,
      artifactPresenceRate,
      acceptedArtifactRate,
      evidenceCoverageRate,
      roleBoundaryViolations: null,
      note: 'null metrics need external agent logs or human/judge review; never fabricate them.'
    },
    manualChecks: { successCriteria: benchmark.successCriteria, context: benchmark.context },
    workdir: keep ? workdir : null,
  };
  if (!keep) await rm(workdir, { recursive: true, force: true });
  return report;
}
