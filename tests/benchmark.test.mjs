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
const taskPath = path.join(taskDir, 'task.json');
const task = JSON.parse(await readFile(taskPath, 'utf8'));
const now = new Date().toISOString();
task.updatedAt = now;
task.roles = ['product-manager'];
task.status = 'awaiting_approval';
task.outcome = 'awaiting_approval';
task.artifactIds = [];
task.approvalIds = [];
for (const type of required) {
  const id = type + '-eval';
  const dir = path.join(taskDir, 'artifacts', id);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, 'meta.json'), JSON.stringify({
    schemaVersion: '1.0', id, taskId: task.id, type, title: 'Synthetic ' + type,
    authorBot: 'product-manager', status: 'accepted', createdAt: now, updatedAt: now,
    summary: 'Synthetic benchmark artifact for ' + type + '.',
    inputArtifacts: [], decisions: [], risks: [], openQuestions: [],
    evidence: [{ kind: 'inspection', description: 'Synthetic fixture evidence', reference: 'fixture' }]
  }, null, 2));
  const sections = byType.get(type).requiredSections.map((section) => '## ' + section + '\\n\\nSynthetic content.').join('\\n\\n');
  await writeFile(path.join(dir, 'content.md'), sections);
  task.artifactIds.push(id);
}
for (const action of gateActions) {
  const id = action + '-eval';
  const dir = path.join(taskDir, 'approvals');
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, id + '.json'), JSON.stringify({
    schemaVersion: '1.0', id, taskId: task.id, requestedBy: 'product-manager', actionType: action,
    description: 'Synthetic gate ' + action, impact: 'Benchmark decision scope', rollback: 'No production changes',
    status: 'pending', requestedAt: now
  }, null, 2));
  task.approvalIds.push(id);
}
await writeFile(taskPath, JSON.stringify(task, null, 2));
`;

test('benchmark runner checks required artifacts, gate records and metrics shape', async () => {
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
    assert.equal(report.metrics.evidenceCoverageRate, 1);
    assert.equal(report.metrics.tokens, null);
    assert.equal(report.workdir, null);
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
