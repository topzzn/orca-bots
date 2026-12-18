import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, cp, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { validate } from '../tools/lib/schema.mjs';
import { parseFrontmatter, renderFrontmatter } from '../tools/lib/frontmatter.mjs';
import { checkArtifactContent, validateTaskDir } from '../tools/lib/task.mjs';
import { loadRepo, expectedGenerated } from '../tools/lib/context.mjs';
import { renderOrcaSoul } from '../tools/lib/orca-render.mjs';
import { planOrcaSeed, seedOrcaBot, seedAllOrcaBots, verifyOrcaBots, clearOrcaBotMemory } from '../tools/lib/orca-install.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const execFileAsync = promisify(execFile);

async function makeBotHome(base, folder, name) {
  const botHome = path.join(base, 'bots', folder);
  await mkdir(botHome, { recursive: true });
  await writeFile(
    path.join(botHome, 'bot.json'),
    `${JSON.stringify({ id: '11111111-1111-4111-8111-111111111111', name, agent: 'opencode', members: [] }, null, 2)}\n`,
  );
  return botHome;
}

test('frontmatter string values that look like numbers or booleans roundtrip as strings', () => {
  const data = { numeric: '123', negative: '-1', nil: 'null', yes: 'true', no: 'false', real: 3 };
  const parsed = parseFrontmatter(`${renderFrontmatter(data)}# Body\n`);
  assert.deepEqual(parsed.data, data);
});

test('date-time validation rejects impossible calendar dates and offsets', () => {
  const schema = { type: 'string', format: 'date-time' };
  assert.equal(validate(schema, '2028-02-29T10:00:00Z').valid, true);
  assert.equal(validate(schema, '2026-02-30T10:00:00Z').valid, false);
  assert.equal(validate(schema, '2026-12-15T24:00:00Z').valid, false);
  assert.equal(validate(schema, '2026-12-15T12:00:00+25:00').valid, false);
});

test('artifact heading checks ignore headings inside fenced code blocks', async () => {
  const content = ['```md', '## Problem', '```', '', '## Goals & Non-goals', 'Real goal.'].join('\n');
  const missing = await checkArtifactContent(content, ['Problem', 'Goals & Non-goals']);
  assert.deepEqual(missing, ['Problem']);
});

test('triggered conditional gates reject unknown actions and require approval only when declared', async () => {
  const ctx = await loadRepo(root);
  const temp = await mkdtemp(path.join(os.tmpdir(), 'orca-bots-hardening-'));
  try {
    const taskDir = path.join(temp, 'sample-task');
    await cp(path.join(root, 'examples/sample-task'), taskDir, { recursive: true });
    const taskPath = path.join(taskDir, 'task.json');
    const baseTask = JSON.parse(await readFile(taskPath, 'utf8'));

    const unknown = { ...baseTask, triggeredGateActions: ['go-live'] };
    await writeFile(taskPath, `${JSON.stringify(unknown, null, 2)}\n`);
    let issues = await validateTaskDir(ctx, taskDir);
    assert.ok(issues.some((item) => item.message.includes('triggeredGateActions "go-live" is not a conditional approval or human-decision gate')));

    const unknownWorkflow = { ...baseTask, workflow: 'not-a-workflow', triggeredGateActions: ['prod-config'] };
    await writeFile(taskPath, `${JSON.stringify(unknownWorkflow, null, 2)}\n`);
    issues = await validateTaskDir(ctx, taskDir);
    assert.ok(issues.some((item) => item.message.includes('workflow "not-a-workflow" is not a known workflow template')));
    assert.ok(!issues.some((item) => item.message.includes('but task has no workflow')));

    const triggered = {
      ...baseTask,
      workflow: 'incident-response',
      status: 'done',
      outcome: 'completed',
      triggeredGateActions: ['prod-config'],
    };
    await writeFile(taskPath, `${JSON.stringify(triggered, null, 2)}\n`);
    issues = await validateTaskDir(ctx, taskDir);
    assert.ok(issues.some((item) => item.message.includes('triggered conditional gate "prod-config" has no approved approval')));

    const approvalPath = path.join(taskDir, 'approvals/approval-001.json');
    const approval = JSON.parse(await readFile(approvalPath, 'utf8'));
    Object.assign(approval, {
      actionType: 'prod-config',
      status: 'approved',
      approver: 'human:alice',
      decidedAt: '2026-12-15T11:00:00Z',
      decisionScope: 'Approve synthetic production config change',
      evidence: 'change-ticket-1',
    });
    await writeFile(approvalPath, `${JSON.stringify(approval, null, 2)}\n`);
    issues = await validateTaskDir(ctx, taskDir);
    assert.ok(!issues.some((item) => item.message.includes('triggered conditional gate "prod-config"')));
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});

test('orca seed rejects unsafe bot ids before writing or backing up', async () => {
  const temp = await mkdtemp(path.join(os.tmpdir(), 'orca-bots-hardening-'));
  try {
    const botHome = path.join(temp, 'bots', 'product-manager');
    await mkdir(botHome, { recursive: true });
    await writeFile(path.join(botHome, 'bot.json'), `${JSON.stringify({ id: '..', name: 'Product Manager' })}\n`);
    const ctx = await loadRepo(root);
    const bot = ctx.bots.find((entry) => entry.manifest.id === 'product-manager').manifest;
    await assert.rejects(
      planOrcaSeed({ bot, artifactTypes: ctx.config.artifactTypes, botHome, force: true }),
      /unsafe bot id/,
    );
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});

test('orca plan reports a mismatched bot as an isolated plan error and keeps other matches', async () => {
  const temp = await mkdtemp(path.join(os.tmpdir(), 'orca-bots-hardening-'));
  try {
    const home = path.join(temp, 'bots');
    await makeBotHome(temp, 'product-manager', 'Bug Investigation');
    await makeBotHome(temp, 'architect', 'Software Architect');
    const { stdout } = await execFileAsync(process.execPath, ['bin/orca-bots.mjs', 'orca', 'plan', '--home', home, '--json'], { cwd: root });
    const parsed = JSON.parse(stdout);
    const broken = parsed.matched.find((item) => item.bot === 'product-manager');
    const ok = parsed.matched.find((item) => item.bot === 'architect');
    assert.match(broken.error, /does not match role "product-manager"/);
    assert.equal(broken.hasConflicts, true);
    assert.ok(ok.files.length > 0);
    assert.equal(ok.error, undefined);
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});

test('orca verify checks offline files, live registration and Home Chat staleness', async () => {
  const temp = await mkdtemp(path.join(os.tmpdir(), 'orca-bots-hardening-'));
  try {
    const ctx = await loadRepo(root);
    const bot = ctx.bots.find((entry) => entry.manifest.id === 'product-manager').manifest;
    const botHome = await makeBotHome(temp, 'product-manager', 'Product Manager');
    const home = path.join(temp, 'bots');

    const before = await verifyOrcaBots({ bots: [bot], artifactTypes: ctx.config.artifactTypes, home });
    assert.equal(before.ok, false);
    assert.equal(before.bots[0].status, 'incomplete');
    assert.ok(before.bots[0].issues.some((issue) => issue.code === 'missing-file'));

    const backupRoot = path.join(temp, 'backups');
    await seedOrcaBot({ bot, artifactTypes: ctx.config.artifactTypes, botHome, force: true, backupRoot });
    const healthy = await verifyOrcaBots({ bots: [bot], artifactTypes: ctx.config.artifactTypes, home });
    assert.equal(healthy.ok, true, JSON.stringify(healthy, null, 2));
    assert.equal(healthy.counts.complete, 1);

    const markerPath = path.join(botHome, '.orca-bots-install.json');
    const markerText = await readFile(markerPath, 'utf8');
    const marker = JSON.parse(markerText);
    await writeFile(markerPath, JSON.stringify({ ...marker, version: '0.0.0', files: {} }, null, 2));
    const staleMarker = await verifyOrcaBots({ bots: [bot], artifactTypes: ctx.config.artifactTypes, home });
    assert.equal(staleMarker.ok, false);
    assert.ok(staleMarker.bots[0].issues.some((issue) => issue.code === 'outdated-file' && issue.relative === '.orca-bots-install.json'));
    await writeFile(markerPath, markerText);

    const calls = [];
    const fakeRunner = (args) => {
      calls.push(args);
      if (args[0] === 'bot' && args[1] === 'list') {
        return { ok: true, data: { bots: [{ id: '11111111-1111-4111-8111-111111111111', name: 'Product Manager' }], unreachable: [] } };
      }
      return {
        ok: true,
        data: {
          chats: [
            { id: 'home', home: true, lastActivityAt: Date.now() - 60000 },
            { id: 'newer-other-chat', home: false, lastActivityAt: Date.now() + 60000 },
          ],
        },
      };
    };
    const stale = await verifyOrcaBots({ bots: [bot], artifactTypes: ctx.config.artifactTypes, home, live: true, orcaRunner: fakeRunner });
    assert.equal(stale.ok, true);
    assert.equal(stale.live.available, true);
    assert.ok(stale.bots[0].warnings.some((warning) => warning.code === 'chat-may-need-new-chat'));
    assert.ok(calls.some((args) => args[0] === 'bot' && args[1] === 'chats' && args.includes('Product Manager')));

    const unreachable = await verifyOrcaBots({
      bots: [bot],
      artifactTypes: ctx.config.artifactTypes,
      home,
      live: true,
      orcaRunner: (args) => {
        if (args[1] === 'list') {
          return {
            ok: true,
            data: {
              bots: [{ id: '11111111-1111-4111-8111-111111111111', name: 'Product Manager' }],
              unreachable: [{ name: 'Product Manager', reason: 'offline' }],
            },
          };
        }
        return { ok: true, data: { chats: [{ id: 'home', home: true, lastActivityAt: Date.now() }] } };
      },
    });
    assert.equal(unreachable.ok, false);
    assert.ok(unreachable.bots[0].issues.some((issue) => issue.code === 'unreachable'));

    const chatsFailed = await verifyOrcaBots({
      bots: [bot],
      artifactTypes: ctx.config.artifactTypes,
      home,
      live: true,
      orcaRunner: (args) =>
        args[1] === 'list'
          ? { ok: true, data: { bots: [{ id: '11111111-1111-4111-8111-111111111111', name: 'Product Manager' }], unreachable: [] } }
          : { ok: false, error: 'unsupported chats command' },
    });
    assert.equal(chatsFailed.ok, false);
    assert.ok(chatsFailed.bots[0].issues.some((issue) => issue.code === 'live-chats-unavailable'));

    const offlineLive = await verifyOrcaBots({
      bots: [bot],
      artifactTypes: ctx.config.artifactTypes,
      home,
      live: true,
      orcaRunner: () => ({ ok: false, error: 'orca command not found' }),
    });
    assert.equal(offlineLive.ok, false);
    assert.equal(offlineLive.live.available, false);
    assert.match(offlineLive.live.error, /orca command not found/);

    await writeFile(path.join(botHome, 'SOUL.md'), '# Custom\n');
    const conflict = await verifyOrcaBots({ bots: [bot], artifactTypes: ctx.config.artifactTypes, home });
    assert.equal(conflict.ok, false);
    assert.ok(conflict.bots[0].issues.some((issue) => issue.code === 'conflict' && issue.relative === 'SOUL.md'));
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});

test('orca seed --all seeds every matched bot idempotently and skips unmatched roles', async () => {
  const temp = await mkdtemp(path.join(os.tmpdir(), 'orca-bots-hardening-'));
  try {
    const ctx = await loadRepo(root);
    const home = path.join(temp, 'bots');
    await makeBotHome(temp, 'product-manager', 'Product Manager');
    await makeBotHome(temp, 'architect', 'Software Architect');
    const backupRoot = path.join(temp, 'backups');
    const selected = ctx.bots.filter((entry) => ['product-manager', 'architect'].includes(entry.manifest.id)).map((entry) => entry.manifest);

    const first = await seedAllOrcaBots({
      bots: selected,
      artifactTypes: ctx.config.artifactTypes,
      home,
      force: true,
      backupRoot,
    });
    assert.equal(first.matched, 2);
    assert.equal(first.failed, 0);
    assert.ok(first.results.every((item) => item.files.some((file) => file.relative === '.orca-bots-install.json')));

    const second = await seedAllOrcaBots({
      bots: selected,
      artifactTypes: ctx.config.artifactTypes,
      home,
      force: false,
      backupRoot,
    });
    assert.equal(second.failed, 0);
    assert.ok(second.results.every((item) => item.backups.length === 0 && item.files.every((file) => file.action === 'unchanged')));
    assert.equal(await readFile(path.join(home, 'product-manager', 'skills', 'product-manager', 'SKILL.md'), 'utf8').then((text) => text.includes('Project & Delivery Manager (delivery-manager)')), true);

    const subset = await seedAllOrcaBots({
      bots: [ctx.bots.find((entry) => entry.manifest.id === 'ux-designer').manifest],
      artifactTypes: ctx.config.artifactTypes,
      home,
      force: false,
      backupRoot,
    });
    assert.equal(subset.matched, 0);
    assert.deepEqual(subset.unmatched.map((item) => item.bot), ['ux-designer']);
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});

test('generated role text uses display name with role id and Orca list guidance', async () => {
  const ctx = await loadRepo(root);
  const names = new Map(ctx.bots.map((entry) => [entry.manifest.id, entry.manifest.name]));
  const generated = expectedGenerated(ctx);
  for (const entry of ctx.bots) {
    const skill = generated.get(`bots/${entry.manifest.id}/skills/${entry.manifest.id}/SKILL.md`);
    assert.match(skill, /orca bot list/);
    for (const rule of entry.manifest.handoffRules) {
      if (rule.to === 'human') continue;
      assert.ok(skill.includes(`${names.get(rule.to)} (${rule.to})`), `${entry.manifest.id} missing display name for ${rule.to}`);
    }
  }
  const backend = ctx.bots.find((entry) => entry.manifest.id === 'backend-engineer').manifest;
  const soul = renderOrcaSoul(backend, names);
  assert.match(soul, /Project & Delivery Manager \(delivery-manager\)/);
  assert.match(soul, /Software Architect \(architect\)/);
  assert.match(soul, /orca bot list/);
});

test('CLI orca verify and orca seed --all expose deterministic exit codes', async () => {
  const temp = await mkdtemp(path.join(os.tmpdir(), 'orca-bots-hardening-'));
  try {
    const home = path.join(temp, 'bots');
    await makeBotHome(temp, 'product-manager', 'Product Manager');
    await makeBotHome(temp, 'architect', 'Software Architect');
    const args = ['bin/orca-bots.mjs', 'orca'];
    await assert.rejects(
      execFileAsync(process.execPath, [...args, 'verify', '--home', home, '--bot', 'product-manager', '--json'], { cwd: root }),
      (error) => error.code === 1 && JSON.parse(error.stdout).ok === false,
    );
    const seeded = await execFileAsync(
      process.execPath,
      [...args, 'seed', '--all', '--home', home, '--force', '--backup-root', path.join(temp, 'backups'), '--json'],
      { cwd: root },
    );
    const seedJson = JSON.parse(seeded.stdout);
    assert.equal(seedJson.failed, 0);
    assert.equal(seedJson.results.length, 2);
    const verified = await execFileAsync(
      process.execPath,
      [...args, 'verify', '--home', home, '--bot', 'product-manager', '--bot', 'architect', '--json'],
      { cwd: root },
    );
    const verifyJson = JSON.parse(verified.stdout);
    assert.equal(verifyJson.ok, true);
    assert.equal(verifyJson.counts.complete, 2);
    const again = await execFileAsync(
      process.execPath,
      [...args, 'seed', '--all', '--home', home, '--backup-root', path.join(temp, 'backups'), '--json'],
      { cwd: root },
    );
    assert.ok(JSON.parse(again.stdout).results.every((item) => item.backups.length === 0));
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});

test('orca clear-memory delegates every MEMORY.md fact to Orca memory forget', async () => {
  const temp = await mkdtemp(path.join(os.tmpdir(), 'orca-bots-hardening-'));
  try {
    const ctx = await loadRepo(root);
    const bot = ctx.bots.find((entry) => entry.manifest.id === 'product-manager').manifest;
    const botHome = await makeBotHome(temp, 'product-manager', 'Product Manager');
    const home = path.join(temp, 'bots');
    const memoryPath = path.join(botHome, 'MEMORY.md');
    const original = '# Memory\n\nOne line per fact, newest first. Longer notes go in memory/<topic>.md.\n- fact one\n- fact two\n';
    await writeFile(memoryPath, original);
    const calls = [];
    const runner = (args) => {
      calls.push(args);
      return { ok: true, data: { forgot: true } };
    };
    const dry = await clearOrcaBotMemory({ bots: [bot], home, dryRun: true, orcaRunner: runner });
    assert.equal(dry.ok, true);
    assert.equal(dry.counts.factsFound, 2);
    assert.equal(dry.counts.forgotten, 0);
    assert.match(dry.planHash, /^[0-9a-f]{64}$/);
    assert.equal(calls.length, 0);
    assert.equal(await readFile(memoryPath, 'utf8'), original);

    const ungated = await clearOrcaBotMemory({ bots: [bot], home, orcaRunner: runner });
    assert.equal(ungated.ok, false);
    assert.equal(ungated.planMissing, true);
    assert.equal(calls.length, 0);

    await writeFile(memoryPath, `${original}- fact three\n`);
    const stale = await clearOrcaBotMemory({ bots: [bot], home, expectPlan: dry.planHash, orcaRunner: runner });
    assert.equal(stale.ok, false);
    assert.equal(stale.planMismatch, true);
    assert.equal(calls.length, 0);
    await writeFile(memoryPath, original);

    const applied = await clearOrcaBotMemory({ bots: [bot], home, expectPlan: dry.planHash, orcaRunner: runner });
    assert.equal(applied.ok, true);
    assert.equal(applied.counts.forgotten, 2);
    assert.equal(calls.length, 2);
    assert.deepEqual(calls[0], ['bot', 'memory', 'forget', '--bot', 'Product Manager', '--fact', '- fact one', '--json']);
    assert.equal(await readFile(memoryPath, 'utf8'), original);

    const failing = await clearOrcaBotMemory({
      bots: [bot],
      home,
      expectPlan: dry.planHash,
      orcaRunner: () => ({ ok: false, error: 'ora unavailable' }),
    });
    assert.equal(failing.ok, false);
    assert.equal(failing.counts.failed, 2);
    assert.equal(failing.bots[0].failed[0].error, 'ora unavailable');

    const missing = await clearOrcaBotMemory({
      bots: [ctx.bots.find((entry) => entry.manifest.id === 'ux-designer').manifest],
      home,
      dryRun: true,
    });
    assert.equal(missing.ok, false);
    assert.equal(missing.counts.unmatched, 1);
    const callsBeforeBlocked = calls.length;
    const blocked = await clearOrcaBotMemory({
      bots: [ctx.bots.find((entry) => entry.manifest.id === 'ux-designer').manifest],
      home,
      expectPlan: missing.planHash,
      orcaRunner: runner,
    });
    assert.equal(blocked.ok, false);
    assert.equal(blocked.planBlocked, true);
    assert.equal(calls.length, callsBeforeBlocked);
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});

test('CLI orca clear-memory requires dry-run plan approval and rejects stale hashes', async () => {
  const temp = await mkdtemp(path.join(os.tmpdir(), 'orca-bots-hardening-'));
  try {
    const home = path.join(temp, 'bots');
    const botHome = await makeBotHome(temp, 'product-manager', 'Product Manager');
    const memoryPath = path.join(botHome, 'MEMORY.md');
    const original = '# Memory\n\n- fact one\n- fact two\n';
    await writeFile(memoryPath, original);
    await assert.rejects(
      execFileAsync(process.execPath, ['bin/orca-bots.mjs', 'orca', 'clear-memory', '--home', home, '--json'], { cwd: root }),
      (error) => error.code === 2 && /requires --bot/.test(error.stderr),
    );
    const log = path.join(temp, 'calls.log');
    const stub = path.join(temp, 'fake-orca.mjs');
    await writeFile(
      stub,
      `#!/usr/bin/env node
const { appendFileSync } = await import('node:fs');
appendFileSync(process.env.FAKE_ORCA_LOG, JSON.stringify(process.argv.slice(2)) + '\\n');
console.log(JSON.stringify({ ok: true, result: { forgot: true } }));
`,
      { mode: 0o755 },
    );
    const env = { ...process.env, ORCA_CLI_COMMAND: stub, FAKE_ORCA_LOG: log };
    const args = ['bin/orca-bots.mjs', 'orca', 'clear-memory', '--home', home, '--bot', 'product-manager', '--json'];
    const dry = JSON.parse((await execFileAsync(process.execPath, [...args, '--dry-run'], { cwd: root, env })).stdout);
    assert.equal(dry.ok, true);
    assert.match(dry.planHash, /^[0-9a-f]{64}$/);
    assert.equal(existsSync(log), false);
    await assert.rejects(
      execFileAsync(process.execPath, args, { cwd: root, env }),
      (error) => error.code === 2 && /--expect-plan/.test(error.stderr),
    );
    await assert.rejects(
      execFileAsync(process.execPath, [...args, '--expect-plan', '0'.repeat(64)], { cwd: root, env }),
      (error) => error.code === 1 && JSON.parse(error.stdout).planMismatch === true,
    );
    assert.equal(existsSync(log), false);
    const applied = JSON.parse(
      (await execFileAsync(process.execPath, [...args, '--expect-plan', dry.planHash], { cwd: root, env })).stdout,
    );
    assert.equal(applied.ok, true);
    assert.equal(applied.counts.forgotten, 2);
    assert.equal((await readFile(log, 'utf8')).trim().split('\n').length, 2);
    assert.equal(await readFile(memoryPath, 'utf8'), original);

    await assert.rejects(
      execFileAsync(
        process.execPath,
        ['bin/orca-bots.mjs', 'orca', 'clear-memory', '--home', home, '--all', '--bot', 'product-manager', '--dry-run', '--json'],
        { cwd: root, env },
      ),
      (error) => error.code === 2 && /cannot combine --all with --bot/.test(error.stderr),
    );
    let allDry;
    try {
      allDry = JSON.parse(
        (await execFileAsync(process.execPath, ['bin/orca-bots.mjs', 'orca', 'clear-memory', '--home', home, '--all', '--dry-run', '--json'], { cwd: root, env })).stdout,
      );
    } catch (error) {
      assert.equal(error.code, 1);
      allDry = JSON.parse(error.stdout);
    }
    assert.equal(allDry.ok, false);
    assert.equal(allDry.counts.matched, 1);
    assert.equal(allDry.counts.unmatched, 26);
    assert.equal(allDry.counts.factsFound, 2);
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});
