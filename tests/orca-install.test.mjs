import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, stat, readdir, rm, symlink } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadRepo } from '../tools/lib/context.mjs';
import {
  scanOrcaBots,
  matchOrcaBots,
  planOrcaSeed,
  seedOrcaBot,
  unmatchedHints,
} from '../tools/lib/orca-install.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

async function makeFakeOrcaBotHome(base, folder, name = 'Product Manager') {
  const botHome = path.join(base, folder);
  await mkdir(path.join(botHome, 'memory'), { recursive: true });
  const botJson = {
    id: '11111111-1111-4111-8111-111111111111',
    name,
    agent: 'opencode',
    avatar: 'mascot:H1',
    avatarColor: '#b3dbf4',
    avatarRevision: 1,
    members: [],
  };
  await writeFile(path.join(botHome, 'bot.json'), `${JSON.stringify(botJson, null, 2)}\n`);
  await writeFile(path.join(botHome, 'AGENTS.md'), 'ORCA OWNED AGENTS\n');
  await writeFile(path.join(botHome, 'CLAUDE.md'), '@AGENTS.md\n');
  await writeFile(path.join(botHome, 'MEMORY.md'), '# Memory\n\ncustom memory\n');
  return botHome;
}

test('scan and match Orca bots by exact role name', async () => {
  const temp = await mkdtemp(path.join(os.tmpdir(), 'orca-bots-install-test-'));
  try {
    const home = path.join(temp, 'bots');
    await makeFakeOrcaBotHome(home, 'product-manager', 'Product Manager');
    await makeFakeOrcaBotHome(home, 'other', 'Something Else');
    const homes = await scanOrcaBots(home);
    assert.equal(homes.length, 2);
    const ctx = await loadRepo(root);
    const bot = ctx.bots.find((entry) => entry.manifest.id === 'product-manager').manifest;
    const { matched, unmatched } = matchOrcaBots([bot], homes);
    assert.equal(matched.length, 1);
    assert.equal(matched[0].home.folder, 'product-manager');
    assert.equal(unmatched.length, 0);
    const hints = unmatchedHints([bot]);
    assert.match(hints[0].offerHint, /orca bot create --offer --name "Product Manager"/);
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});

test('seed writes SOUL and a real skill directory, preserves Orca files and makes backups on force', async () => {
  const temp = await mkdtemp(path.join(os.tmpdir(), 'orca-bots-install-test-'));
  try {
    const home = path.join(temp, 'bots');
    const botHome = await makeFakeOrcaBotHome(home, 'product-manager');
    const backupRoot = path.join(temp, 'backups');
    const ctx = await loadRepo(root);
    const bot = ctx.bots.find((entry) => entry.manifest.id === 'product-manager').manifest;
    const artifactTypes = ctx.config.artifactTypes;

    const plan = await planOrcaSeed({ bot, artifactTypes, botHome, force: false });
    assert.equal(plan.hasConflicts, false);
    assert.deepEqual(plan.files.slice(0, 2).map((file) => [file.relative, file.action]), [
      ['SOUL.md', 'create'],
      ['skills/product-manager/SKILL.md', 'create'],
    ]);
    assert.equal(plan.files.at(-1).relative, '.orca-bots-install.json');
    for (const relative of [
      'skills/product-manager/references/schemas/task.schema.json',
      'skills/product-manager/references/config/artifact-types.json',
      'skills/product-manager/references/workflows/feature-iteration.json',
      'skills/product-manager/references/docs/artifacts-and-handoffs.md',
    ]) {
      assert.ok(plan.files.some((file) => file.relative === relative && file.action === 'create'), `missing planned ${relative}`);
    }
    // Planning never writes.
    await assert.rejects(stat(path.join(botHome, 'SOUL.md')));

    const dry = await seedOrcaBot({ bot, artifactTypes, botHome, force: false, dryRun: true, backupRoot });
    assert.equal(dry.dryRun, true);
    await assert.rejects(stat(path.join(botHome, 'SOUL.md')));

    const first = await seedOrcaBot({ bot, artifactTypes, botHome, force: false, backupRoot });
    assert.deepEqual(first.backups, []);
    const soul = await readFile(path.join(botHome, 'SOUL.md'), 'utf8');
    assert.ok(soul.startsWith('# Product Manager\n\n'));
    const firstParagraph = soul.split('\n').find((line) => line.trim() && !line.startsWith('#'));
    assert.equal(firstParagraph, bot.summary);
    assert.match(soul, /orca orchestration send/);
    const skillPath = path.join(botHome, 'skills/product-manager/SKILL.md');
    const skillInfo = await stat(path.join(botHome, 'skills/product-manager'));
    assert.equal(skillInfo.isDirectory(), true);
    assert.ok(skillInfo.isSymbolicLink() === false);
    const skill = await readFile(skillPath, 'utf8');
    assert.match(skill, /^---\nname: product-manager\n/);
    assert.match(skill, /Workflow templates/);
    assert.match(await readFile(path.join(botHome, 'skills/product-manager/references/docs/artifacts-and-handoffs.md'), 'utf8'), /Workspace layout/);
    assert.equal(
      JSON.parse(await readFile(path.join(botHome, 'skills/product-manager/references/workflows/feature-iteration.json'), 'utf8')).id,
      'feature-iteration',
    );
    assert.equal(await readFile(path.join(botHome, 'AGENTS.md'), 'utf8'), 'ORCA OWNED AGENTS\n');
    assert.equal(await readFile(path.join(botHome, 'CLAUDE.md'), 'utf8'), '@AGENTS.md\n');
    assert.equal(await readFile(path.join(botHome, 'MEMORY.md'), 'utf8'), '# Memory\n\ncustom memory\n');
    const botJsonBefore = await readFile(path.join(botHome, 'bot.json'), 'utf8');
    assert.equal(JSON.parse(botJsonBefore).id, '11111111-1111-4111-8111-111111111111');
    const marker = JSON.parse(await readFile(path.join(botHome, '.orca-bots-install.json'), 'utf8'));
    assert.equal(marker.managedBy, 'orca-bots');
    assert.ok(marker.files['SOUL.md']);

    // Idempotent rerun makes no changes and no new backups.
    const second = await seedOrcaBot({ bot, artifactTypes, botHome, force: false, backupRoot });
    assert.deepEqual(second.backups, []);
    assert.ok(second.files.every((file) => file.action === 'unchanged'));

    // Customized SOUL conflicts without --force and is backed up with --force.
    await writeFile(path.join(botHome, 'SOUL.md'), '# My customized bot\n\nKeep me.\n');
    const preview = await seedOrcaBot({ bot, artifactTypes, botHome, force: false, dryRun: true, backupRoot });
    assert.equal(preview.dryRun, true);
    assert.equal(preview.hasConflicts, true);
    assert.ok(preview.files.some((file) => file.relative === 'SOUL.md' && file.action === 'conflict'));
    assert.equal(await readFile(path.join(botHome, 'SOUL.md'), 'utf8'), '# My customized bot\n\nKeep me.\n');
    await assert.rejects(
      seedOrcaBot({ bot, artifactTypes, botHome, force: false, backupRoot }),
      /Seed conflicts/,
    );
    assert.equal(await readFile(path.join(botHome, 'SOUL.md'), 'utf8'), '# My customized bot\n\nKeep me.\n');
    const forced = await seedOrcaBot({ bot, artifactTypes, botHome, force: true, backupRoot });
    assert.equal(forced.backups.length, 1);
    const backupContent = await readFile(forced.backups[0], 'utf8');
    assert.equal(backupContent, '# My customized bot\n\nKeep me.\n');
    assert.match(await readFile(path.join(botHome, 'SOUL.md'), 'utf8'), /^# Product Manager/);
    assert.equal(await readFile(path.join(botHome, 'AGENTS.md'), 'utf8'), 'ORCA OWNED AGENTS\n');
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});

test('seed refuses folders without bot.json and does not create files', async () => {
  const temp = await mkdtemp(path.join(os.tmpdir(), 'orca-bots-install-test-'));
  try {
    const ctx = await loadRepo(root);
    const bot = ctx.bots.find((entry) => entry.manifest.id === 'architect').manifest;
    await assert.rejects(
      planOrcaSeed({ bot, artifactTypes: ctx.config.artifactTypes, botHome: temp, force: true }),
      /has no bot\.json/,
    );
    assert.deepEqual(await readdir(temp), []);
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});

test('seed refuses a bot home whose name/folder does not match the requested role unless explicitly allowed', async () => {
  const temp = await mkdtemp(path.join(os.tmpdir(), 'orca-bots-install-test-'));
  try {
    const ctx = await loadRepo(root);
    const bot = ctx.bots.find((entry) => entry.manifest.id === 'product-manager').manifest;
    const botHome = await makeFakeOrcaBotHome(path.join(temp, 'bots'), 'bug-investigation', 'Bug Investigation');
    await assert.rejects(
      planOrcaSeed({ bot, artifactTypes: ctx.config.artifactTypes, botHome, force: true }),
      /does not match role "product-manager"/,
    );
    const allowed = await planOrcaSeed({
      bot,
      artifactTypes: ctx.config.artifactTypes,
      botHome,
      force: true,
      allowRoleMismatch: true,
    });
    assert.equal(allowed.hasConflicts, false);
    assert.equal(await readFile(path.join(botHome, 'AGENTS.md'), 'utf8'), 'ORCA OWNED AGENTS\n');

    // A folder named after the role id must not bypass mismatch protection when bot.json names another role.
    const sameFolderHome = await makeFakeOrcaBotHome(path.join(temp, 'other-bots'), 'product-manager', 'Bug Investigation');
    await assert.rejects(
      planOrcaSeed({ bot, artifactTypes: ctx.config.artifactTypes, botHome: sameFolderHome, force: true }),
      /does not match role "product-manager"/,
    );
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});

test('seed refuses dangling symlinks and never writes through them', async () => {
  const temp = await mkdtemp(path.join(os.tmpdir(), 'orca-bots-install-test-'));
  try {
    const ctx = await loadRepo(root);
    const bot = ctx.bots.find((entry) => entry.manifest.id === 'product-manager').manifest;
    const botHome = await makeFakeOrcaBotHome(path.join(temp, 'bots'), 'product-manager');
    const outside = path.join(temp, 'outside-soul.md');
    await symlink(outside, path.join(botHome, 'SOUL.md'));
    const plan = await planOrcaSeed({ bot, artifactTypes: ctx.config.artifactTypes, botHome, force: true });
    assert.equal(plan.hasConflicts, true);
    assert.ok(plan.files.some((file) => file.relative === 'SOUL.md' && file.action === 'conflict'));
    await assert.rejects(
      seedOrcaBot({ bot, artifactTypes: ctx.config.artifactTypes, botHome, force: true, backupRoot: path.join(temp, 'backups') }),
      /Seed conflicts/,
    );
    await assert.rejects(stat(outside));
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});

test('seed rejects symlinked skill directories and backs up the adapter marker on version change', async () => {
  const temp = await mkdtemp(path.join(os.tmpdir(), 'orca-bots-install-test-'));
  try {
    const ctx = await loadRepo(root);
    const bot = ctx.bots.find((entry) => entry.manifest.id === 'product-manager').manifest;
    const botHome = await makeFakeOrcaBotHome(path.join(temp, 'bots'), 'product-manager');
    const backupRoot = path.join(temp, 'backups');
    const realSkill = path.join(temp, 'external-skill');
    await mkdir(realSkill, { recursive: true });
    await writeFile(path.join(realSkill, 'SKILL.md'), '---\nname: product-manager\ndescription: external\n---\n# x\n');
    await mkdir(path.join(botHome, 'skills'), { recursive: true });
    await symlink(realSkill, path.join(botHome, 'skills', 'product-manager'));
    const conflicted = await planOrcaSeed({ bot, artifactTypes: ctx.config.artifactTypes, botHome, force: true });
    assert.equal(conflicted.hasConflicts, true);
    assert.ok(conflicted.files.some((file) => file.relative === 'skills/product-manager' && file.action === 'conflict'));
    await assert.rejects(seedOrcaBot({ bot, artifactTypes: ctx.config.artifactTypes, botHome, force: true, backupRoot }), /Seed conflicts/);

    // Use a clean bot home for marker backup behavior.
    const cleanHome = await makeFakeOrcaBotHome(path.join(temp, 'clean-bots'), 'product-manager');
    await seedOrcaBot({ bot, artifactTypes: ctx.config.artifactTypes, botHome: cleanHome, force: false, backupRoot });
    const updatedBot = { ...bot, version: '1.0.1' };
    const updated = await seedOrcaBot({
      bot: updatedBot,
      artifactTypes: ctx.config.artifactTypes,
      botHome: cleanHome,
      force: true,
      backupRoot,
    });
    assert.ok(updated.backups.some((item) => item.endsWith(`${path.sep}SOUL.md`)));
    assert.ok(updated.backups.some((item) => item.endsWith(`${path.sep}.orca-bots-install.json`)));
    const marker = JSON.parse(await readFile(path.join(cleanHome, '.orca-bots-install.json'), 'utf8'));
    assert.equal(marker.version, '1.0.1');
    assert.equal(marker.botId, 'product-manager');
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});
