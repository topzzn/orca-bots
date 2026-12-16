import { readdir, readFile, writeFile, mkdir, copyFile, lstat, unlink, rmdir } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { exists } from './fs.mjs';
import { renderOrcaSoul, renderOrcaOfferHint } from './orca-render.mjs';
import { renderSkill } from './render.mjs';

const adapterRepoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

export function defaultOrcaHome() {
  return path.join(os.homedir(), '.orca', 'bots');
}

async function lstatEntry(targetPath) {
  try {
    return await lstat(targetPath);
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

export async function loadSkillReferences(root = adapterRepoRoot) {
  const references = new Map();
  const addFiles = async (dir, prefix, accept) => {
    const names = (await readdir(path.join(root, dir))).sort();
    for (const name of names) {
      if (!accept(name)) continue;
      references.set(`${prefix}/${name}`, await readFile(path.join(root, dir, name), 'utf8'));
    }
  };
  await addFiles('schemas', 'schemas', (name) => name.endsWith('.schema.json'));
  await addFiles('config', 'config', (name) => ['artifact-types.json', 'permissions.json', 'profiles.json'].includes(name));
  await addFiles('workflows', 'workflows', (name) => name.endsWith('.json'));
  references.set('docs/artifacts-and-handoffs.md', await readFile(path.join(root, 'docs/artifacts-and-handoffs.md'), 'utf8'));
  return references;
}

export async function scanOrcaBots(home = defaultOrcaHome()) {
  if (!(await exists(home))) return [];
  const entries = await readdir(home, { withFileTypes: true });
  const found = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const botHome = path.join(home, entry.name);
    const manifestPath = path.join(botHome, 'bot.json');
    if (!(await exists(manifestPath))) continue;
    try {
      const botJson = JSON.parse(await readFile(manifestPath, 'utf8'));
      if (typeof botJson.id !== 'string' || typeof botJson.name !== 'string') continue;
      found.push({
        folder: entry.name,
        botHome,
        id: botJson.id,
        name: botJson.name,
        agent: botJson.agent ?? null,
      });
    } catch {
      // Ignore unreadable bot folders; they are not ours to touch.
    }
  }
  return found.sort((a, b) => a.folder.localeCompare(b.folder));
}

export function matchOrcaBots(bots, homes) {
  const matched = [];
  const unmatched = [];
  const used = new Set();
  for (const bot of bots) {
    const normalizedName = bot.name.toLowerCase();
    const home = homes.find(
      (candidate) =>
        !used.has(candidate.folder) &&
        (candidate.folder === bot.id || candidate.name.toLowerCase() === normalizedName),
    );
    if (home) {
      used.add(home.folder);
      matched.push({ bot, home });
    } else {
      unmatched.push(bot);
    }
  }
  return { matched, unmatched };
}

function installMarker(bot, relativeFiles) {
  return JSON.stringify(
    {
      schemaVersion: '1.0',
      managedBy: 'orca-bots',
      botId: bot.id,
      version: bot.version,
      installedAt: new Date().toISOString(),
      files: relativeFiles,
    },
    null,
    2,
  );
}

export async function planOrcaSeed({ bot, artifactTypes, botHome, force = false, allowRoleMismatch = false, repoRoot = adapterRepoRoot }) {
  const botJsonPath = path.join(botHome, 'bot.json');
  if (!(await exists(botJsonPath))) {
    throw new Error(
      `${botHome} has no bot.json. Native Orca bots must be created by the owner in Orca (GUI or an accepted offer card); this adapter only seeds an existing Orca bot home.`,
    );
  }
  const target = JSON.parse(await readFile(botJsonPath, 'utf8'));
  if (typeof target.id !== 'string' || !target.id || typeof target.name !== 'string' || !target.name) {
    throw new Error(`${botJsonPath} is missing required id or name; refusing to seed an unrecognized folder.`);
  }
  const markerRelative = '.orca-bots-install.json';
  const markerPath = path.join(botHome, markerRelative);
  const markerEntry = await lstatEntry(markerPath);
  const markerSymlink = Boolean(markerEntry?.isSymbolicLink());
  const markerCurrent = markerEntry && markerEntry.isFile() ? await readFile(markerPath, 'utf8') : null;
  let markerBotId = null;
  if (markerCurrent) {
    try {
      markerBotId = JSON.parse(markerCurrent).botId ?? null;
    } catch {
      markerBotId = null;
    }
  }
  const targetNameMatches = target.name.trim().toLowerCase() === bot.name.trim().toLowerCase();
  const alreadyOwned = markerBotId === bot.id;
  if (!targetNameMatches && !alreadyOwned && !allowRoleMismatch) {
    throw new Error(
      `Target bot home "${botHome}" (name "${target.name}") does not match role "${bot.id}" (${bot.name}). Refusing to overwrite another bot's SOUL.md or skills; pass --allow-role-mismatch only if you are certain this bot is dedicated to role ${bot.id}.`,
    );
  }
  const references = await loadSkillReferences(repoRoot);
  const workflows = [...references.entries()]
    .filter(([relative]) => relative.startsWith('workflows/') && relative.endsWith('.json'))
    .map(([, text]) => JSON.parse(text));
  const desired = new Map([
    ['SOUL.md', renderOrcaSoul(bot)],
    [`skills/${bot.id}/SKILL.md`, renderSkill(bot, artifactTypes, workflows)],
  ]);
  for (const [relative, content] of references) {
    desired.set(`skills/${bot.id}/references/${relative}`, content);
  }
  const files = [];
  const conflictPaths = new Set();
  const addConflict = (relative, reason) => {
    if (conflictPaths.has(relative)) return;
    conflictPaths.add(relative);
    files.push({ relative, action: 'conflict', reason });
  };
  const findBadAncestor = async (relative) => {
    const segments = relative.split('/').slice(0, -1);
    let current = '';
    for (const segment of segments) {
      current = current ? `${current}/${segment}` : segment;
      const entry = await lstatEntry(path.join(botHome, current));
      if (!entry) return null;
      if (entry.isSymbolicLink() || !entry.isDirectory()) return current;
    }
    return null;
  };
  for (const [relative, content] of desired) {
    const badAncestor = await findBadAncestor(relative);
    if (badAncestor) {
      addConflict(badAncestor, 'path is a symlink or not a real directory; refusing to write through it');
      continue;
    }
    const targetPath = path.join(botHome, relative);
    const entry = await lstatEntry(targetPath);
    if (entry?.isSymbolicLink()) {
      const reason = relative === 'SOUL.md'
        ? 'target is a symlink; refusing to write through it'
        : 'target is a symlink; Orca requires a real skill directory';
      addConflict(relative, reason);
      continue;
    }
    if (entry && !entry.isFile()) {
      addConflict(relative, 'target exists but is not a regular file');
      continue;
    }
    const current = entry ? await readFile(targetPath, 'utf8') : null;
    if (current === content) {
      files.push({ relative, action: 'unchanged', targetPath });
    } else if (current !== null && !force) {
      files.push({ relative, action: 'conflict', reason: 'file differs; rerun with --force to replace it after backup', targetPath });
    } else {
      files.push({ relative, action: current === null ? 'create' : 'replace', targetPath, content, previous: current });
    }
  }
  if (markerSymlink) addConflict(markerRelative, 'target is a symlink; refusing to write through it');
  else if (markerEntry && !markerEntry.isFile()) addConflict(markerRelative, 'target exists but is not a regular file');
  const markerFiles = Object.fromEntries([...desired.keys()].map((relative) => [relative, bot.version]));
  const markerContent = installMarker(bot, markerFiles);
  if (!markerSymlink && (!markerEntry || markerEntry.isFile()) && markerCurrent !== markerContent) {
    // Ignore timestamp differences when planning.
    let same = false;
    if (markerCurrent) {
      try {
        const a = JSON.parse(markerCurrent);
        const b = JSON.parse(markerContent);
        same =
          a.managedBy === b.managedBy &&
          a.botId === b.botId &&
          a.version === b.version &&
          JSON.stringify(a.files) === JSON.stringify(b.files);
      } catch {
        same = false;
      }
    }
    if (!same) {
      files.push({
        relative: markerRelative,
        action: markerCurrent === null ? 'create' : 'replace',
        targetPath: markerPath,
        content: markerContent,
        previous: markerCurrent ?? undefined,
      });
    }
  }
  return {
    bot: bot.id,
    target: { id: target.id, name: target.name, folder: path.basename(botHome), botHome },
    files: files.map(({ content: _content, previous: _previous, ...rest }) => rest),
    hasConflicts: files.some((file) => file.action === 'conflict'),
    planned: files.filter((file) => file.action !== 'conflict'),
    allFiles: files,
  };
}

export async function seedOrcaBot({
  bot,
  artifactTypes,
  botHome,
  force = false,
  dryRun = false,
  allowRoleMismatch = false,
  backupRoot = path.join(os.homedir(), '.orca', 'orca-bots-backups'),
  repoRoot = adapterRepoRoot,
}) {
  const plan = await planOrcaSeed({ bot, artifactTypes, botHome, force, allowRoleMismatch, repoRoot });
  if (dryRun) return { ...plan, dryRun: true, backups: [] };
  if (plan.hasConflicts) {
    const conflicts = plan.files.filter((file) => file.action === 'conflict').map((file) => `${file.relative}: ${file.reason ?? 'conflict'}`);
    throw new Error(`Seed conflicts in ${botHome}:\n${conflicts.join('\n')}`);
  }
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  // target.id comes from Orca's bot.json; sanitize it before using as a path segment.
  const backupBotDir = plan.target.id.replace(/[^A-Za-z0-9._-]+/g, '-');
  const backupsByTarget = new Map();
  const changed = plan.allFiles.filter((file) => ['create', 'replace'].includes(file.action) && file.content !== undefined);

  // Phase 1: back up every replaced file before changing anything.
  for (const file of changed) {
    if (file.action === 'replace' && file.previous !== undefined) {
      const backupPath = path.join(backupRoot, backupBotDir, timestamp, file.relative);
      await mkdir(path.dirname(backupPath), { recursive: true });
      await copyFile(file.targetPath, backupPath);
      backupsByTarget.set(file.targetPath, backupPath);
    }
  }

  // Phase 2: write managed files; on failure restore backups, remove files
  // created by this run, and remove newly created empty directories.
  const written = [];
  const createdDirs = new Set();
  const ensureDir = async (dir) => {
    const root = path.resolve(botHome);
    let cursor = path.resolve(dir);
    const missing = [];
    while (cursor !== root && cursor.startsWith(`${root}${path.sep}`)) {
      if (await exists(cursor)) break;
      missing.push(cursor);
      cursor = path.dirname(cursor);
    }
    for (const item of missing) createdDirs.add(item);
    await mkdir(dir, { recursive: true });
  };
  try {
    for (const file of changed) {
      await ensureDir(path.dirname(file.targetPath));
      written.push(file);
      await writeFile(file.targetPath, file.content);
    }
  } catch (error) {
    for (const file of written.reverse()) {
      const backupPath = backupsByTarget.get(file.targetPath);
      try {
        if (backupPath) await copyFile(backupPath, file.targetPath);
        else await unlink(file.targetPath);
      } catch {
        // Best-effort rollback; the original error is still reported.
      }
    }
    for (const dir of [...createdDirs].sort((a, b) => b.length - a.length)) {
      try {
        await rmdir(dir);
      } catch {
        // Directory may be missing or not empty; leave it and report the original error.
      }
    }
    throw error;
  }
  return { ...plan, dryRun: false, backups: [...backupsByTarget.values()] };
}

export function unmatchedHints(bots, agent = 'opencode') {
  return bots.map((bot) => ({
    bot: bot.id,
    name: bot.name,
    offerHint: renderOrcaOfferHint(bot, agent),
    steps: [
      `In Orca, create a bot named "${bot.name}" (GUI or accept an offer card from an existing Orca bot chat using the command below).`,
      `After the bot home exists, run: node bin/orca-bots.mjs orca seed --bot ${bot.id} --bot-home <path-to-created-bot-home> --force`,
    ],
  }));
}
