import { readdir, readFile, writeFile, mkdir, copyFile, lstat } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { exists } from './fs.mjs';
import { renderOrcaSoul, renderOrcaOfferHint } from './orca-render.mjs';
import { renderSkill } from './render.mjs';

export function defaultOrcaHome() {
  return path.join(os.homedir(), '.orca', 'bots');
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

function installMarker(relativeFiles) {
  return JSON.stringify(
    {
      schemaVersion: '1.0',
      managedBy: 'orca-bots',
      installedAt: new Date().toISOString(),
      files: relativeFiles,
    },
    null,
    2,
  );
}

export async function planOrcaSeed({ bot, artifactTypes, botHome, force = false }) {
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
  const desired = new Map([
    ['SOUL.md', renderOrcaSoul(bot)],
    [`skills/${bot.id}/SKILL.md`, renderSkill(bot, artifactTypes)],
  ]);
  const files = [];
  for (const [relative, content] of desired) {
    const targetPath = path.join(botHome, relative);
    let current = null;
    if (await exists(targetPath)) {
      const info = await lstat(targetPath);
      if (info.isSymbolicLink()) {
        files.push({ relative, action: 'conflict', reason: 'target is a symlink; Orca requires a real skill directory' });
        continue;
      }
      current = await readFile(targetPath, 'utf8');
    }
    if (current === content) {
      files.push({ relative, action: 'unchanged', targetPath });
    } else if (current !== null && !force) {
      files.push({ relative, action: 'conflict', reason: 'file differs; rerun with --force to replace it after backup', targetPath });
    } else {
      files.push({ relative, action: current === null ? 'create' : 'replace', targetPath, content, previous: current });
    }
  }
  const skillsRoot = path.join(botHome, 'skills');
  if (await exists(skillsRoot)) {
    const info = await lstat(skillsRoot);
    if (info.isSymbolicLink() || !info.isDirectory()) {
      files.push({ relative: 'skills', action: 'conflict', reason: 'skills must be a real directory, not a symlink or file' });
    }
  }
  const skillDir = path.join(botHome, 'skills', bot.id);
  if (await exists(skillDir)) {
    const info = await lstat(skillDir);
    if (info.isSymbolicLink() || !info.isDirectory()) {
      files.push({ relative: `skills/${bot.id}`, action: 'conflict', reason: 'skills/<id> exists but is not a real directory' });
    }
  }
  const markerRelative = '.orca-bots-install.json';
  const markerFiles = Object.fromEntries([...desired.keys()].map((relative) => [relative, bot.version]));
  const markerContent = installMarker(markerFiles);
  const markerPath = path.join(botHome, markerRelative);
  const markerCurrent = (await exists(markerPath)) ? await readFile(markerPath, 'utf8') : null;
  if (markerCurrent !== markerContent) {
    // Ignore timestamp differences when planning.
    let same = false;
    if (markerCurrent) {
      try {
        const a = JSON.parse(markerCurrent);
        const b = JSON.parse(markerContent);
        same = a.managedBy === b.managedBy && JSON.stringify(a.files) === JSON.stringify(b.files);
      } catch {
        same = false;
      }
    }
    if (!same) files.push({ relative: markerRelative, action: markerCurrent === null ? 'create' : 'replace', targetPath: markerPath, content: markerContent });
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
  backupRoot = path.join(os.homedir(), '.orca', 'orca-bots-backups'),
}) {
  const plan = await planOrcaSeed({ bot, artifactTypes, botHome, force });
  if (plan.hasConflicts) {
    const conflicts = plan.files.filter((file) => file.action === 'conflict').map((file) => `${file.relative}: ${file.reason ?? 'conflict'}`);
    throw new Error(`Seed conflicts in ${botHome}:\n${conflicts.join('\n')}`);
  }
  if (dryRun) return { ...plan, dryRun: true, backups: [] };
  const backups = [];
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  // target.id comes from Orca's bot.json; sanitize it before using as a path segment.
  const backupBotDir = plan.target.id.replace(/[^A-Za-z0-9._-]+/g, '-');
  for (const file of plan.allFiles) {
    if (file.action === 'conflict' || file.action === 'unchanged') continue;
    if (file.action === 'replace' && file.previous !== undefined) {
      const backupPath = path.join(backupRoot, backupBotDir, timestamp, file.relative);
      await mkdir(path.dirname(backupPath), { recursive: true });
      await copyFile(file.targetPath, backupPath);
      backups.push(backupPath);
    }
    if (file.content !== undefined) {
      await mkdir(path.dirname(file.targetPath), { recursive: true });
      await writeFile(file.targetPath, file.content);
    }
  }
  return { ...plan, dryRun: false, backups };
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
