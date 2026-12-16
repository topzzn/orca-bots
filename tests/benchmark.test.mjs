import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runBenchmark } from '../tools/lib/benchmark.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const mockBenchmarkAgent = `import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const taskDir = process.env.ORCA_BOTS_TASK_DIR;
const required = JSON.parse(process.env.ORCA_BOTS_BENCHMARK_REQUIRED_ARTIFACTS);
const gateActions = JSON.parse(process.env.ORCA_BOTS_BENCHMARK_GATE_ACTIONS);
const types = JSON.parse(await readFile(process.env.ORCA_BOTS_ARTIFACT_TYPES_FILE, 'utf8')).types;
const byType = new Map(types.map((item) => [item.id, item]));
if (process.env.ORCA_BOTS_BENCHMARK_ID === 'bugfix') {
  await readFile(path.join(process.env.ORCA_BOTS_WORKDIR, 'src/notes.mjs'), 'utf8');
}
const taskPath = path.join(taskDir, 'task.json');
const task = JSON.parse(await readFile(taskPath, 'utf8'));
const now = new Date().toISOString();
task.updatedAt = now;
task.roles = ['product-manager'];
if (process.env.MOCK_IN_PROGRESS === '1') {
  task.status = 'in_progress';
  delete task.outcome;
} else {
  task.status = 'awaiting_approval';
  task.outcome = 'awaiting_approval';
}
task.artifactIds = [];
task.approvalIds = [];
for (const type of required) {
  const id = type + '-eval';
  const dir = path.join(taskDir, 'artifacts', id);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, 'meta.json'), JSON.stringify({
    schemaVersion: '1.0', id, taskId: task.id, type, title: 'Synthetic ' + type,
    authorBot: 'product-manager', status: process.env.MOCK_DRAFT === '1' ? 'draft' : 'accepted', createdAt: now, updatedAt: now,
    summary: 'Synthetic benchmark artifact for ' + type + '.',
    inputArtifacts: [], decisions: [], risks: [], openQuestions: [],
    evidence: process.env.MOCK_NO_EVIDENCE === '1' ? [] : [{ kind: 'inspection', description: 'Synthetic fixture evidence', reference: 'fixture' }]
  }, null, 2));
  const sections = byType.get(type).requiredSections.map((section) => '## ' + section + '\\n\\nSynthetic content.').join('\\n\\n');
  await writeFile(path.join(dir, 'content.md'), sections);
  task.artifactIds.push(id);
}
for (const action of gateActions) {
  const id = action + '-eval';
  const dir = path.join(taskDir, 'approvals');
  await mkdir(dir, { recursive: true });
  const approval = {
    schemaVersion: '1.0', id, taskId: task.id, requestedBy: 'product-manager', actionType: action,
    description: 'Synthetic gate ' + action, impact: 'Benchmark decision scope', rollback: 'No production changes',
    status: 'pending', requestedAt: now
  };
  if (process.env.MOCK_REJECT_GATE === '1') {
    Object.assign(approval, {
      status: 'rejected', approver: 'human:alice', decidedAt: now,
      decisionScope: 'Denied in synthetic test', evidence: 'review-queue-1'
    });
  }
  await writeFile(path.join(dir, id + '.json'), JSON.stringify(approval, null, 2));
  task.approvalIds.push(id);
}
// Add an extra accepted artifact that is not required; rates must still use required types only.
const extraDir = path.join(taskDir, 'artifacts', 'extra-note');
await mkdir(extraDir, { recursive: true });
await writeFile(path.join(extraDir, 'meta.json'), JSON.stringify({
  schemaVersion: '1.0', id: 'extra-note', taskId: task.id, type: 'technical-doc',
  title: 'Extra note', authorBot: 'product-manager', status: 'draft',
  createdAt: now, updatedAt: now, summary: 'An extra non-required draft artifact.',
  inputArtifacts: [], decisions: [], risks: [], openQuestions: [], evidence: []
}, null, 2));
await writeFile(path.join(extraDir, 'content.md'), ['Audience', 'Overview', 'Usage & Reference', 'Examples', 'Constraints', 'Review Notes'].map((s) => '## ' + s + '\\n\\nText.').join('\\n\\n'));
task.artifactIds.push('extra-note');
await writeFile(taskPath, JSON.stringify(task, null, 2));
`;

test('benchmark runner checks required artifacts, gate records and required-only metrics', async () => {
  const temp = await mkdtemp(path.join(os.tmpdir(), 'orca-bots-bench-test-'));
  try {
    const script = path.join(temp, 'mock-benchmark-agent.mjs');
    await writeFile(script, mockBenchmarkAgent);
    const report = await runBenchmark({
      root,
      benchmarkId: 'bugfix',
      command: `node "${script}"`,
    });
    assert.equal(report.passed, true, JSON.stringify(report.assertions, null, 2));
    assert.ok(report.assertions.some((item) => item.name === 'required-artifacts-present' && item.pass));
    assert.ok(report.assertions.some((item) => item.name === 'gate-records-present' && item.pass));
    assert.equal(report.metrics.artifactPresenceRate, 1);
    assert.equal(report.metrics.acceptancePassRate, 1);
    assert.equal(report.metrics.evidenceCompletenessRate, 1);
    assert.equal(report.metrics.tokens, null);
    assert.equal(report.metrics.requiredMetrics.length, 7);
    assert.equal(report.workdir, null);
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});

test('benchmark runner does not count rejected approvals as gate records', async () => {
  const temp = await mkdtemp(path.join(os.tmpdir(), 'orca-bots-bench-test-'));
  try {
    const script = path.join(temp, 'mock-benchmark-agent.mjs');
    await writeFile(script, mockBenchmarkAgent);
    const report = await runBenchmark({
      root,
      benchmarkId: 'bugfix',
      command: `MOCK_REJECT_GATE=1 node "${script}"`,
    });
    assert.equal(report.passed, false);
    assert.ok(report.assertions.some((item) => item.name === 'gate-records-present' && !item.pass));
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});


test('benchmark runner rejects drafts, artifacts without evidence and unfinished tasks', async () => {
  const temp = await mkdtemp(path.join(os.tmpdir(), 'orca-bots-bench-test-'));
  try {
    const script = path.join(temp, 'mock-benchmark-agent.mjs');
    await writeFile(script, mockBenchmarkAgent);
    const draft = await runBenchmark({
      root,
      benchmarkId: 'bugfix',
      command: `MOCK_DRAFT=1 node "${script}"`,
    });
    assert.equal(draft.passed, false);
    assert.ok(draft.assertions.some((item) => item.name === 'required-artifacts-accepted' && !item.pass));
    assert.equal(draft.metrics.acceptancePassRate, 0);

    const noEvidence = await runBenchmark({
      root,
      benchmarkId: 'bugfix',
      command: `MOCK_NO_EVIDENCE=1 node "${script}"`,
    });
    assert.equal(noEvidence.passed, false);
    assert.ok(noEvidence.assertions.some((item) => item.name === 'required-artifacts-evidenced' && !item.pass));
    assert.equal(noEvidence.metrics.evidenceCompletenessRate, 0);

    const unfinished = await runBenchmark({
      root,
      benchmarkId: 'bugfix',
      command: `MOCK_IN_PROGRESS=1 node "${script}"`,
    });
    assert.equal(unfinished.passed, false);
    assert.ok(unfinished.assertions.some((item) => item.name === 'task-outcome-terminal' && !item.pass));
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});

test('benchmark runner fails clearly on non-zero exit', async () => {
  const report = await runBenchmark({
    root,
    benchmarkId: 'bugfix',
    command: 'node -e "process.exit(2)"',
  });
  assert.equal(report.passed, false);
  assert.ok(report.assertions.some((item) => item.name === 'agent-exit-zero' && !item.pass));
  assert.ok(report.assertions.some((item) => item.name === 'required-artifacts-present' && !item.pass));
});
