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
