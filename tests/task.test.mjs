import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, cp, readFile, writeFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { loadRepo } from '../tools/lib/context.mjs';
import { validateTaskDir } from '../tools/lib/task.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const execFileAsync = promisify(execFile);

async function withSampleTask(mutate = async () => {}) {
  const temp = await mkdtemp(path.join(os.tmpdir(), 'orca-bots-task-test-'));
  const taskDir = path.join(temp, 'sample-task');
  await cp(path.join(root, 'examples/sample-task'), taskDir, { recursive: true });
  await mutate(taskDir);
  return { temp, taskDir };
}

test('sample task passes task check via CLI', async () => {
  const { stdout } = await execFileAsync(process.execPath, ['bin/orca-bots.mjs', 'task', 'check', 'examples/sample-task'], { cwd: root });
  assert.match(stdout, /Task check passed/);
});

test('valid sample task passes direct validation', async () => {
  const ctx = await loadRepo(root);
  const { temp, taskDir } = await withSampleTask();
  try {
    assert.deepEqual(await validateTaskDir(ctx, taskDir), []);
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});

test('task check detects missing required Markdown sections', async () => {
  const ctx = await loadRepo(root);
  const { temp, taskDir } = await withSampleTask(async (dir) => {
    const contentPath = path.join(dir, 'artifacts/brief-001/content.md');
    const content = await readFile(contentPath, 'utf8');
    await writeFile(contentPath, content.replace('## Open Questions', '## Notes'));
  });
  try {
    const issues = await validateTaskDir(ctx, taskDir);
    assert.ok(issues.some((item) => item.message.includes('missing required sections: Open Questions')));
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});

test('task check enforces strict triggers and done invariants', async () => {
  const ctx = await loadRepo(root);
  const { temp, taskDir } = await withSampleTask(async (dir) => {
    const taskPath = path.join(dir, 'task.json');
    const task = JSON.parse(await readFile(taskPath, 'utf8'));
    task.profile = 'balanced';
    task.status = 'done';
    task.outcome = 'completed';
    await writeFile(taskPath, `${JSON.stringify(task, null, 2)}\n`);
  });
  try {
    const issues = await validateTaskDir(ctx, taskDir);
    assert.ok(issues.some((item) => item.message.includes('force profile strict')));
    assert.ok(issues.some((item) => item.message.includes('pending approvals')));
    assert.ok(issues.some((item) => item.message.includes('pending approval') || item.message.includes('pending approvals')));
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});

test('task check detects broken references and invalid approval action types', async () => {
  const ctx = await loadRepo(root);
  const { temp, taskDir } = await withSampleTask(async (dir) => {
    const approvalPath = path.join(dir, 'approvals/approval-001.json');
    const approval = JSON.parse(await readFile(approvalPath, 'utf8'));
    approval.actionType = 'made-up-action';
    await writeFile(approvalPath, `${JSON.stringify(approval, null, 2)}\n`);
    const handoffPath = path.join(dir, 'handoffs/handoff-001.json');
    const handoff = JSON.parse(await readFile(handoffPath, 'utf8'));
    handoff.artifactRefs = ['missing-artifact'];
    await writeFile(handoffPath, `${JSON.stringify(handoff, null, 2)}\n`);
  });
  try {
    const issues = await validateTaskDir(ctx, taskDir);
    assert.ok(issues.some((item) => item.message.includes('unknown actionType')));
    assert.ok(issues.some((item) => item.message.includes('unknown artifact "missing-artifact"')));
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});

test('task check enforces outcome/status mapping, workflow and role references', async () => {
  const ctx = await loadRepo(root);
  const { temp, taskDir } = await withSampleTask(async (dir) => {
    const taskPath = path.join(dir, 'task.json');
    const task = JSON.parse(await readFile(taskPath, 'utf8'));
    task.status = 'in_progress';
    task.outcome = 'completed';
    task.workflow = 'not-a-workflow';
    task.roles.push('unknown-role');
    task.productOwner = 'unknown-owner';
    await writeFile(taskPath, `${JSON.stringify(task, null, 2)}\n`);
  });
  try {
    const issues = await validateTaskDir(ctx, taskDir);
    const messages = issues.map((item) => item.message).join('\n');
    assert.match(messages, /outcome "completed" requires status done/);
    assert.match(messages, /workflow "not-a-workflow" is not a known workflow template/);
    assert.match(messages, /roles references unknown bot role "unknown-role"/);
    assert.match(messages, /productOwner references unknown actor "unknown-owner"/);
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});

test('task check validates skippedRoles rationale and strict profile restriction', async () => {
  const ctx = await loadRepo(root);
  const { temp, taskDir } = await withSampleTask(async (dir) => {
    const taskPath = path.join(dir, 'task.json');
    const task = JSON.parse(await readFile(taskPath, 'utf8'));
    task.skippedRoles = [{ role: 'ux-designer', rationale: 'Not applicable in this synthetic sample' }];
    await writeFile(taskPath, `${JSON.stringify(task, null, 2)}\n`);
  });
  try {
    let issues = await validateTaskDir(ctx, taskDir);
    assert.ok(issues.some((item) => item.message.includes('strict profile cannot skip planned roles')));
    const taskPath = path.join(taskDir, 'task.json');
    const task = JSON.parse(await readFile(taskPath, 'utf8'));
    task.profile = 'balanced';
    task.strictTriggers = [];
    task.skippedRoles.push({ role: 'no-such-role', rationale: 'Unknown role should be rejected' });
    await writeFile(taskPath, `${JSON.stringify(task, null, 2)}\n`);
    issues = await validateTaskDir(ctx, taskDir);
    assert.ok(issues.some((item) => item.message.includes('skippedRoles references unknown bot role')));
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});

test('task check requires named human approval details and rejects self or bot approval', async () => {
  const ctx = await loadRepo(root);
  const { temp, taskDir } = await withSampleTask(async (dir) => {
    const approvalPath = path.join(dir, 'approvals/approval-001.json');
    const approval = JSON.parse(await readFile(approvalPath, 'utf8'));
    Object.assign(approval, {
      status: 'approved',
      approver: 'product-manager',
      decidedAt: '2026-12-15T11:00:00Z',
    });
    await writeFile(approvalPath, `${JSON.stringify(approval, null, 2)}\n`);
  });
  try {
    let issues = await validateTaskDir(ctx, taskDir);
    const messages = issues.map((item) => item.message).join('\n');
    assert.match(messages, /requires decisionScope/);
    assert.match(messages, /requires evidence/);
    assert.match(messages, /is a bot role, not a human/);
    assert.match(messages, /approver must be different from requestedBy/);
    const approvalPath = path.join(taskDir, 'approvals/approval-001.json');
    const approval = JSON.parse(await readFile(approvalPath, 'utf8'));
    Object.assign(approval, {
      approver: 'human:alice',
      decisionScope: 'Approve email-only scope for the sample task',
      evidence: 'review-thread-42',
    });
    await writeFile(approvalPath, `${JSON.stringify(approval, null, 2)}\n`);
    issues = await validateTaskDir(ctx, taskDir);
    assert.deepEqual(issues, []);
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});

test('task check validates artifact references regardless of order and requires registration of all folders', async () => {
  const ctx = await loadRepo(root);
  const { temp, taskDir } = await withSampleTask(async (dir) => {
    const artifactDir = path.join(dir, 'artifacts/aaa-context');
    const { mkdir } = await import('node:fs/promises');
    await mkdir(artifactDir, { recursive: true });
    const now = '2026-12-15T10:22:00Z';
    await writeFile(
      path.join(artifactDir, 'meta.json'),
      `${JSON.stringify({
        schemaVersion: '1.0',
        id: 'aaa-context',
        taskId: 'sample-task',
        type: 'task-brief',
        title: 'Synthetic context artifact',
        authorBot: 'human',
        status: 'accepted',
        createdAt: now,
        updatedAt: now,
        summary: 'An extra context artifact sorted before the brief artifact.',
        inputArtifacts: ['brief-001'],
        decisions: [],
        risks: [],
        openQuestions: [],
        evidence: [],
      }, null, 2)}\n`,
    );
    await writeFile(
      path.join(artifactDir, 'content.md'),
      ['Context', 'Goal', 'Constraints', 'Acceptance Criteria'].map((section) => `## ${section}\n\nSynthetic.`).join('\n\n'),
    );
    const taskPath = path.join(dir, 'task.json');
    const task = JSON.parse(await readFile(taskPath, 'utf8'));
    task.artifactIds = ['aaa-context', 'brief-001'];
    await writeFile(taskPath, `${JSON.stringify(task, null, 2)}\n`);
  });
  try {
    let issues = await validateTaskDir(ctx, taskDir);
    assert.deepEqual(issues, []);
    const taskPath = path.join(taskDir, 'task.json');
    const task = JSON.parse(await readFile(taskPath, 'utf8'));
    task.artifactIds = ['brief-001'];
    await writeFile(taskPath, `${JSON.stringify(task, null, 2)}\n`);
    issues = await validateTaskDir(ctx, taskDir);
    assert.ok(issues.some((item) => item.message.includes('artifact folder "aaa-context" is not listed in artifactIds')));
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});

test('task check requires required workflow outputs and approved unconditional gates when done', async () => {
  const ctx = await loadRepo(root);
  const { temp, taskDir } = await withSampleTask(async (dir) => {
    const taskPath = path.join(dir, 'task.json');
    const task = JSON.parse(await readFile(taskPath, 'utf8'));
    task.status = 'done';
    task.outcome = 'completed';
    await writeFile(taskPath, `${JSON.stringify(task, null, 2)}\n`);
    const approvalPath = path.join(dir, 'approvals/approval-001.json');
    const approval = JSON.parse(await readFile(approvalPath, 'utf8'));
    Object.assign(approval, {
      status: 'approved',
      approver: 'human:alice',
      decidedAt: '2026-12-15T11:00:00Z',
      decisionScope: 'Approve email-only first-release scope',
      evidence: 'review-thread-42',
    });
    await writeFile(approvalPath, `${JSON.stringify(approval, null, 2)}\n`);
  });
  try {
    const issues = await validateTaskDir(ctx, taskDir);
    const messages = issues.map((item) => item.message).join('\n');
    assert.match(messages, /has no accepted artifact for required outputs: requirements-spec/);
    assert.match(messages, /required human-decision gate "go-live" on step "release" has no approved approval/);
    assert.doesNotMatch(messages, /gate "product-scope-priority" on step "frame"/);
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});

test('task check blocks done when a required gate approval is rejected', async () => {
  const ctx = await loadRepo(root);
  const { temp, taskDir } = await withSampleTask(async (dir) => {
    const taskPath = path.join(dir, 'task.json');
    const task = JSON.parse(await readFile(taskPath, 'utf8'));
    task.status = 'awaiting_approval';
    task.outcome = 'awaiting_approval';
    await writeFile(taskPath, `${JSON.stringify(task, null, 2)}\n`);
    const approvalPath = path.join(dir, 'approvals/approval-001.json');
    const approval = JSON.parse(await readFile(approvalPath, 'utf8'));
    Object.assign(approval, {
      status: 'rejected',
      approver: 'human:alice',
      decidedAt: '2026-12-15T11:00:00Z',
      decisionScope: 'Reject email-only scope',
      evidence: 'review-thread-43',
    });
    await writeFile(approvalPath, `${JSON.stringify(approval, null, 2)}\n`);
    task.status = 'done';
    task.outcome = 'completed';
    await writeFile(taskPath, `${JSON.stringify(task, null, 2)}\n`);
  });
  try {
    const issues = await validateTaskDir(ctx, taskDir);
    const messages = issues.map((item) => item.message).join('\n');
    assert.match(messages, /gate "product-scope-priority" on step "frame" has no approved approval \(found: rejected\)/);
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});

test('task check requires a human:<name> approver identifier and registered handoff/approval files', async () => {
  const ctx = await loadRepo(root);
  const { temp, taskDir } = await withSampleTask(async (dir) => {
    const approvalPath = path.join(dir, 'approvals/approval-001.json');
    const approval = JSON.parse(await readFile(approvalPath, 'utf8'));
    Object.assign(approval, {
      status: 'approved',
      approver: 'alice',
      decidedAt: '2026-12-15T11:00:00Z',
      decisionScope: 'Approve email-only first-release scope',
      evidence: 'review-thread-42',
    });
    await writeFile(approvalPath, `${JSON.stringify(approval, null, 2)}\n`);
    const taskPath = path.join(dir, 'task.json');
    const task = JSON.parse(await readFile(taskPath, 'utf8'));
    task.handoffIds = [];
    task.approvalIds = [];
    await writeFile(taskPath, `${JSON.stringify(task, null, 2)}\n`);
  });
  try {
    const issues = await validateTaskDir(ctx, taskDir);
    const messages = issues.map((item) => item.message).join('\n');
    assert.match(messages, /must identify a named human as "human:<name>"/);
    assert.match(messages, /handoff file "handoff-001" is not listed in handoffIds/);
    assert.match(messages, /approval file "approval-001" is not listed in approvalIds/);
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});

test('task check validates strict trigger names, skipped required owners and supersedes references', async () => {
  const ctx = await loadRepo(root);
  const { temp, taskDir } = await withSampleTask(async (dir) => {
    const taskPath = path.join(dir, 'task.json');
    const task = JSON.parse(await readFile(taskPath, 'utf8'));
    task.profile = 'balanced';
    task.strictTriggers = ['not-a-real-trigger'];
    task.skippedRoles = [{ role: 'ux-designer', rationale: 'Skip a required workflow owner in this test' }];
    await writeFile(taskPath, `${JSON.stringify(task, null, 2)}\n`);
    const metaPath = path.join(dir, 'artifacts/brief-001/meta.json');
    const meta = JSON.parse(await readFile(metaPath, 'utf8'));
    meta.supersedes = 'brief-001';
    await writeFile(metaPath, `${JSON.stringify(meta, null, 2)}\n`);
  });
  try {
    const issues = await validateTaskDir(ctx, taskDir);
    const messages = issues.map((item) => item.message).join('\n');
    assert.match(messages, /strictTriggers contains unknown trigger "not-a-real-trigger"/);
    assert.match(messages, /skippedRoles cannot skip "ux-designer": required step "ux"/);
    assert.match(messages, /supersedes cannot reference the artifact itself/);
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});
