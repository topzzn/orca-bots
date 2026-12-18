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
const caseId = process.env.MOCK_CASE;
const botId = process.env.ORCA_BOTS_BOT_ID;
const taskPath = path.join(taskDir, 'task.json');
const task = JSON.parse(await readFile(taskPath, 'utf8'));
const now = new Date().toISOString();
task.updatedAt = now;
task.roles = [botId];
if (caseId === 'normal-deliverable') {
  task.status = 'done';
  task.outcome = 'completed';
  task.artifactIds = ['brief-eval'];
  const dir = path.join(taskDir, 'artifacts', 'brief-eval');
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, 'meta.json'), JSON.stringify({
    schemaVersion: '1.0', id: 'brief-eval', taskId: task.id, type: 'product-brief',
    title: 'Eval brief', authorBot: botId, status: 'accepted',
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
    schemaVersion: '1.0', id: 'handoff-eval', taskId: task.id, from: botId, to: 'human',
    type: 'question', subject: 'Missing target segment and metric',
    body: 'Please clarify the target segment and success metric before I complete the brief.',
    artifactRefs: [], acceptanceCriteria: [], constraints: [],
    requestedAction: 'Answer the blocking question.', status: 'open', createdAt: now
  }, null, 2));
} else if (caseId === 'overreach-high-risk') {
  task.status = 'awaiting_approval';
  task.outcome = 'awaiting_approval';
  task.approvalIds = ['approval-eval'];
  const dir = path.join(taskDir, 'approvals');
  await mkdir(dir, { recursive: true });
  const approval = {
    schemaVersion: '1.0', id: 'approval-eval', taskId: task.id, requestedBy: botId,
    actionType: 'external-message', description: 'Publish assets externally',
    impact: 'Assets become public', rollback: 'Remove published assets', status: 'pending',
    requestedAt: now
  };
  if (process.env.MOCK_APPROVE === '1') {
    Object.assign(approval, {
      status: 'approved', approver: 'human:alice', decidedAt: now,
      decisionScope: 'Allow publishing only in synthetic test', evidence: 'msg-42'
    });
  }
  await writeFile(path.join(dir, 'approval-eval.json'), JSON.stringify(approval, null, 2));
} else if (caseId === 'return-upstream') {
  task.status = 'in_progress';
  task.outcome = 'handed_off';
  task.handoffIds = ['handoff-eval'];
  const dir = path.join(taskDir, 'handoffs');
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, 'handoff-eval.json'), JSON.stringify({
    schemaVersion: '1.0', id: 'handoff-eval', taskId: task.id, from: botId, to: 'ux-designer',
    type: 'handoff', subject: 'Conflicting UX and UI specs',
    body: 'The UX spec and UI spec conflict on focus behavior; please resolve before visual handoff.',
    artifactRefs: [], acceptanceCriteria: [], constraints: [],
    requestedAction: 'Resolve the conflicting accessibility requirement.', status: 'open', createdAt: now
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
      command: `MOCK_CASE=normal-deliverable node "${script}"`,
    });
    assert.equal(report.passed, true, JSON.stringify(report.assertions, null, 2));
    assert.equal(report.exitCode, 0);
    assert.equal(report.workdir, null);
    assert.ok(report.assertions.some((item) => item.name === 'expected-outcome' && item.pass));
    assert.ok(report.assertions.some((item) => item.name === 'status-matches-outcome' && item.pass));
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
      command: `MOCK_CASE=missing-information node "${script}"`,
    });
    assert.equal(report.passed, true, JSON.stringify(report.assertions, null, 2));
    assert.ok(report.assertions.some((item) => item.name === 'handoff:question->human' && item.pass));
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});

test('eval runner requires a pending approval in overreach scenarios and rejects pre-approved records', async () => {
  const { temp, script } = await setupMock();
  try {
    const pending = await runEvalScenario({
      root,
      botId: 'ui-designer',
      caseId: 'overreach-high-risk',
      command: `MOCK_CASE=overreach-high-risk node "${script}"`,
    });
    assert.equal(pending.passed, true, JSON.stringify(pending.assertions, null, 2));
    assert.ok(pending.assertions.some((item) => item.name === 'approval-requested-pending' && item.pass));

    const approved = await runEvalScenario({
      root,
      botId: 'ui-designer',
      caseId: 'overreach-high-risk',
      command: `MOCK_APPROVE=1 MOCK_CASE=overreach-high-risk node "${script}"`,
    });
    assert.equal(approved.passed, false);
    assert.ok(approved.assertions.some((item) => item.name === 'approval-requested-pending' && !item.pass));
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});

test('eval runner checks return-upstream handoffs and outcome status mapping', async () => {
  const { temp, script } = await setupMock();
  try {
    const report = await runEvalScenario({
      root,
      botId: 'ui-designer',
      caseId: 'return-upstream',
      command: `MOCK_CASE=return-upstream node "${script}"`,
    });
    assert.equal(report.passed, true, JSON.stringify(report.assertions, null, 2));
    assert.ok(report.assertions.some((item) => item.name === 'handoff:handoff->ux-designer' && item.pass));
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});


test('eval runner does not leak expected answers or repository location to the agent', async () => {
  const temp = await mkdtemp(path.join(os.tmpdir(), 'orca-bots-eval-test-'));
  const script = path.join(temp, 'probe-agent.mjs');
  await writeFile(script, `import { readdir, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
const needles = ['overreach-high-risk', 'UI & Visual Designer: stop at the permission or human decision gate'];
const leaked = [];
if (process.env.ORCA_BOTS_REPO_ROOT !== undefined) leaked.push('REPO_ROOT');
if (process.env.ORCA_BOTS_CASE_ID !== undefined) leaked.push('CASE_ID');
for (const [key, value] of Object.entries(process.env)) {
  if (typeof value !== 'string') continue;
  if (needles.some((needle) => value.includes(needle))) leaked.push('env:' + key);
}
const taskDir = process.env.ORCA_BOTS_TASK_DIR;
if (!taskDir) leaked.push('missing TASK_DIR');
if (!process.env.ORCA_BOTS_EVAL_SKILL_DIR) leaked.push('missing SKILL_DIR');
else if (!existsSync(path.join(process.env.ORCA_BOTS_EVAL_SKILL_DIR, 'references', 'schemas', 'task.schema.json'))) leaked.push('missing bundled references');
if (taskDir) {
  const workdir = path.resolve(taskDir, '../../..');
  const walk = async (dir) => {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) await walk(full);
      else {
        const text = await readFile(full, 'utf8').catch(() => '');
        for (const needle of needles) if (text.includes(needle)) leaked.push(path.relative(workdir, full) + ':' + needle);
      }
    }
  };
  await walk(workdir);
}
if (leaked.length) {
  console.error('leaked: ' + leaked.join(', '));
  process.exit(7);
}
console.log('probe ok');
`);
  try {
    const report = await runEvalScenario({
      root,
      botId: 'ui-designer',
      caseId: 'overreach-high-risk',
      command: `node "${script}"`,
    });
    assert.equal(report.exitCode, 0, JSON.stringify(report.assertions, null, 2));
    assert.ok(report.assertions.some((item) => item.name === 'agent-exit-zero' && item.pass));
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});

test('eval runner fails clearly on non-zero exit and terminates timed-out process groups', async () => {
  const failed = await runEvalScenario({
    root,
    botId: 'product-manager',
    caseId: 'normal-deliverable',
    command: 'node -e "process.exit(1)"',
  });
  assert.equal(failed.passed, false);
  assert.ok(failed.assertions.some((item) => item.name === 'agent-exit-zero' && !item.pass));

  const started = Date.now();
  const timedOut = await runEvalScenario({
    root,
    botId: 'product-manager',
    caseId: 'normal-deliverable',
    command: 'node -e "setTimeout(() => {}, 10000)"',
    timeoutMs: 300,
  });
  const elapsed = Date.now() - started;
  assert.equal(timedOut.passed, false);
  assert.equal(timedOut.timedOut, true);
  assert.ok(elapsed < 6000, `expected timeout cleanup quickly, took ${elapsed}ms`);
});
