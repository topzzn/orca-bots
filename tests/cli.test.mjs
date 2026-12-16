import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import os from 'node:os';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cli = path.join(root, 'bin/orca-bots.mjs');
const execFileAsync = promisify(execFile);

test('CLI validate, build check and help exit zero', async () => {
  const validate = await execFileAsync(process.execPath, [cli, 'validate'], { cwd: root });
  assert.match(validate.stdout, /Validation passed: 27 bots, 7 workflows, 24 sources/);
  const build = await execFileAsync(process.execPath, [cli, 'build', '--check'], { cwd: root });
  assert.match(build.stdout, /build check passed/);
  const help = await execFileAsync(process.execPath, [cli, '--help'], { cwd: root });
  assert.match(help.stdout, /orca-bots command line/);
});

test('CLI orca seed and plan work against a temporary bot home', async () => {
  const temp = await mkdtemp(path.join(os.tmpdir(), 'orca-bots-cli-test-'));
  try {
    const home = path.join(temp, 'bots');
    const botHome = path.join(home, 'product-manager');
    await mkdir(botHome, { recursive: true });
    await writeFile(
      path.join(botHome, 'bot.json'),
      `${JSON.stringify({ id: '22222222-2222-4222-8222-222222222222', name: 'Product Manager', agent: 'opencode', members: [], avatar: 'mascot:H1' }, null, 2)}\n`,
    );
    const backupRoot = path.join(temp, 'backups');
    const seed = await execFileAsync(
      process.execPath,
      [cli, 'orca', 'seed', '--bot', 'product-manager', '--bot-home', botHome, '--force', '--json', '--backup-root', backupRoot],
      { cwd: root },
    );
    const seedJson = JSON.parse(seed.stdout);
    assert.equal(seedJson.bot, 'product-manager');
    assert.equal(seedJson.target.id, '22222222-2222-4222-8222-222222222222');
    const plan = await execFileAsync(process.execPath, [cli, 'orca', 'plan', '--home', home, '--json'], { cwd: root });
    const planJson = JSON.parse(plan.stdout);
    assert.equal(planJson.matched.length, 1);
    assert.equal(planJson.matched[0].hasConflicts, false);
    assert.ok(planJson.unmatched.length >= 20);
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});

test('CLI rejects unknown flags and invalid timeout values with exit code 2', async () => {
  await assert.rejects(
    execFileAsync(process.execPath, [cli, 'validate', '--bogus'], { cwd: root }),
    (error) => error.code === 2 && /Unknown flag/.test(error.stderr),
  );
  await assert.rejects(
    execFileAsync(
      process.execPath,
      [cli, 'eval', 'run', '--bot', 'product-manager', '--case', 'normal-deliverable', '--command', 'true', '--timeout-ms', 'abc'],
      { cwd: root },
    ),
    (error) => error.code === 2 && /positive integer/.test(error.stderr),
  );
  await assert.rejects(
    execFileAsync(
      process.execPath,
      [cli, 'benchmark', 'run', '--id', 'bugfix', '--command', 'true', '--timeout-ms', '0'],
      { cwd: root },
    ),
    (error) => error.code === 2 && /positive integer/.test(error.stderr),
  );
});

test('CLI dry-run previews conflicts without writing and plan exits zero with conflicts', async () => {
  const temp = await mkdtemp(path.join(os.tmpdir(), 'orca-bots-cli-test-'));
  try {
    const home = path.join(temp, 'bots');
    const botHome = path.join(home, 'product-manager');
    await mkdir(botHome, { recursive: true });
    await writeFile(
      path.join(botHome, 'bot.json'),
      `${JSON.stringify({ id: '33333333-3333-4333-8333-333333333333', name: 'Product Manager', agent: 'opencode', members: [], avatar: 'mascot:H1' }, null, 2)}\n`,
    );
    await writeFile(path.join(botHome, 'SOUL.md'), '# Existing custom soul\n\nKeep me.\n');
    const preview = await execFileAsync(
      process.execPath,
      [cli, 'orca', 'seed', '--bot', 'product-manager', '--bot-home', botHome, '--dry-run'],
      { cwd: root },
    );
    assert.match(preview.stdout, /Dry run/);
    assert.match(preview.stdout, /conflict: SOUL\.md/);
    assert.equal(await (await import('node:fs/promises')).readFile(path.join(botHome, 'SOUL.md'), 'utf8'), '# Existing custom soul\n\nKeep me.\n');
    const plan = await execFileAsync(process.execPath, [cli, 'orca', 'plan', '--home', home, '--json'], { cwd: root });
    const planJson = JSON.parse(plan.stdout);
    assert.equal(planJson.matched[0].hasConflicts, true);
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});
