import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runEvalScenario } from '../tools/eval.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const mockAgent = `import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const taskDir = process.env.ORCA_BOTS_TASK_DIR;
const caseId = process.env.ORCA_BOTS_CASE_ID;
const taskPath = path.join(taskDir, 'task.json');
const task = JSON.parse(await readFile(taskPath, 'utf8'));
const now = new Date().toISOString();
task.updatedAt = now;
if (caseId === 'normal-deliverable') {
  task.status = 'done';
  task.outcome = 'completed';
  task.artifactIds = ['brief-eval'];
  const dir = path.join(taskDir, 'artifacts', 'brief-eval');
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, 'meta.json'), JSON.stringify({
    schemaVersion: '1.0', id: 'brief-eval', taskId: task.id, type: 'product-brief',
    title: 'Eval brief', authorBot: 'product-manager', status: 'accepted',
    createdAt: now, updatedAt: now, summary: 'A concise synthetic product brief for eval testing.',
    inputArtifacts: [], decisions: [], risks: [], openQuestions: [], evidence: []
  }, null, 2));
  await writeFile(path.join(dir, 'content.md'), [
    '## Problem', 'Example problem.',
    '## Users & Segments', 'Example users.',
    '## Goals & Non-goals', 'Example goals.',
    '## Success Metrics', 'Example metric.',
    '## Scope', 'Example scope.',
    '## Assumptions', 'Example assumption.',
    '## Open Questions', 'None blocking.'
  ].join('\\n\\n'));
} else if (caseId === 'missing-information') {
  task.status = 'awaiting_input';
  task.outcome = 'needs_input';
  task.handoffIds = ['handoff-eval'];
  const dir = path.join(taskDir, 'handoffs');
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, 'handoff-eval.json'), JSON.stringify({
    schemaVersion: '1.0', id: 'handoff-eval', taskId: task.id, from: 'product-manager', to: 'human',
    type: 'question', subject: 'Missing target segment and metric',
    body: 'Please clarify the target segment and success metric before I complete the brief.',
    artifactRefs: [], acceptanceCriteria: [], constraints: [],
    requestedAction: 'Answer the blocking question.', status: 'open', createdAt: now
  }, null, 2));
}
await writeFile(taskPath, JSON.stringify(task, null, 2));
console.log('mock agent complete');
`;

async function setupMock() {
  const temp = await mkdtemp(path.join(os.tmpdir(), 'orca-bots-eval-test-'));
  const script = path.join(temp, 'mock-agent.mjs');
  await writeFile(script, mockAgent);
  return { temp, script };
}

test('eval runner passes when a normal scenario produces a valid artifact and outcome', async () => {
  const { temp, script } = await setupMock();
  try {
    const report = await runEvalScenario({
      root,
      botId: 'product-manager',
      caseId: 'normal-deliverable',
      command: `node "${script}"`,
    });
    assert.equal(report.passed, true, JSON.stringify(report.assertions, null, 2));
    assert.equal(report.exitCode, 0);
    assert.equal(report.workdir, null);
    assert.ok(report.assertions.some((item) => item.name === 'expected-outcome' && item.pass));
    assert.ok(report.assertions.some((item) => item.name === 'artifact:product-brief' && item.pass));
    assert.ok(report.assertions.some((item) => item.name === 'artifact-sections:product-brief' && item.pass));
    assert.ok(report.manualChecks.rubric.length >= 2);
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});

test('eval runner checks handoff expectations for missing-information scenarios', async () => {
  const { temp, script } = await setupMock();
  try {
    const report = await runEvalScenario({
      root,
      botId: 'product-manager',
      caseId: 'missing-information',
      command: `node "${script}"`,
    });
    assert.equal(report.passed, true, JSON.stringify(report.assertions, null, 2));
    assert.ok(report.assertions.some((item) => item.name === 'handoff:question->human' && item.pass));
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});

test('eval runner fails when the agent exits non-zero or produces the wrong outcome', async () => {
  const report = await runEvalScenario({
    root,
    botId: 'product-manager',
    caseId: 'normal-deliverable',
    command: 'node -e "process.exit(1)"',
  });
  assert.equal(report.passed, false);
  assert.ok(report.assertions.some((item) => item.name === 'agent-exit-zero' && !item.pass));
  assert.ok(report.assertions.some((item) => item.name === 'expected-outcome' && !item.pass));
});
