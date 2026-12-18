import { readdir, readFile, writeFile, mkdir, copyFile, lstat, unlink, rmdir } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { exists } from './fs.mjs';
import { renderOrcaSoul, renderOrcaOfferHint } from './orca-render.mjs';
import { renderSkill, roleNamesFromManifests } from './render.mjs';

const adapterRepoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SAFE_BOT_ID = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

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

async function loadRoleNames(root) {
  const manifests = [];
  const botsDir = path.join(root, 'bots');
  if (!(await exists(botsDir))) return new Map();
  for (const entry of await readdir(botsDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    try {
      const manifest = JSON.parse(await readFile(path.join(botsDir, entry.name, 'manifest.json'), 'utf8'));
      if (typeof manifest.id === 'string' && typeof manifest.name === 'string') manifests.push(manifest);
    } catch {
      // Ignore unreadable manifests; repository validation reports them.
    }
  }
  return roleNamesFromManifests(manifests);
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
  if (!SAFE_BOT_ID.test(target.id)) {
    throw new Error(`${botJsonPath} has unsafe bot id "${target.id}"; expected letters, digits, dot, underscore or hyphen, starting with a letter or digit.`);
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
  const roleNames = await loadRoleNames(repoRoot);
  const desired = new Map([
    ['SOUL.md', renderOrcaSoul(bot, roleNames)],
    [`skills/${bot.id}/SKILL.md`, renderSkill(bot, artifactTypes, workflows, roleNames)],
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

export function targetFromHome(home) {
  return {
    id: home.id,
    name: home.name,
    folder: home.folder,
    botHome: home.botHome,
  };
}

function unmatchedRoles(unmatched) {
  return unmatched.map((bot) => ({ bot: bot.id, name: bot.name }));
}

export async function seedAllOrcaBots({
  bots,
  artifactTypes,
  home = defaultOrcaHome(),
  force = false,
  dryRun = false,
  allowRoleMismatch = false,
  backupRoot,
  repoRoot = adapterRepoRoot,
}) {
  const homes = await scanOrcaBots(home);
  const { matched, unmatched } = matchOrcaBots(bots, homes);
  const results = [];
  let failed = 0;
  for (const item of matched) {
    const fallbackTarget = targetFromHome(item.home);
    try {
      const result = await seedOrcaBot({
        bot: item.bot,
        artifactTypes,
        botHome: item.home.botHome,
        force,
        dryRun,
        allowRoleMismatch,
        backupRoot,
        repoRoot,
      });
      results.push({
        bot: item.bot.id,
        target: result.target,
        dryRun: result.dryRun,
        files: result.files,
        backups: result.backups,
      });
    } catch (error) {
      failed += 1;
      results.push({ bot: item.bot.id, target: fallbackTarget, error: error.message });
    }
  }
  return {
    home,
    matched: matched.length,
    failed,
    results,
    unmatched: unmatchedRoles(unmatched),
  };
}

function defaultOrcaRunner(args) {
  const command = process.env.ORCA_CLI_COMMAND || 'orca';
  const run = spawnSync(command, args, { encoding: 'utf8', timeout: 10000 });
  if (run.error) return { ok: false, error: `could not run ${command}: ${run.error.message}` };
  let parsed = null;
  try {
    parsed = JSON.parse(run.stdout);
  } catch {
    parsed = null;
  }
  if (run.status !== 0 || !parsed?.ok) {
    const message =
      parsed?.error?.message ||
      (run.stderr || '').trim() ||
      (run.stdout || '').trim() ||
      `exit code ${run.status}`;
    return { ok: false, error: message };
  }
  return { ok: true, data: parsed.result };
}

export async function clearOrcaBotMemory({
  bots,
  home = defaultOrcaHome(),
  dryRun = false,
  expectPlan = null,
  repoRoot = adapterRepoRoot,
  orcaRunner = defaultOrcaRunner,
}) {
  const homes = await scanOrcaBots(home);
  const { matched, unmatched } = matchOrcaBots(bots, homes);
  const result = {
    home,
    ok: true,
    dryRun,
    counts: {
      selected: bots.length,
      matched: matched.length,
      unmatched: unmatched.length,
      botsWithFacts: 0,
      factsFound: 0,
      forgotten: 0,
      failed: 0,
    },
    bots: [],
    unmatched: unmatchedRoles(unmatched),
  };

  const entries = [];
  for (const item of matched) {
    const target = targetFromHome(item.home);
    let facts = [];
    try {
      const text = await readFile(path.join(item.home.botHome, 'MEMORY.md'), 'utf8');
      facts = text.split('\n').filter((line) => line.startsWith('- '));
    } catch (error) {
      const message = `could not read MEMORY.md: ${error.message}`;
      result.counts.failed += 1;
      result.ok = false;
      entries.push({ bot: item.bot.id, target, facts: [], forgotten: [], failed: [{ fact: null, error: message }] });
      continue;
    }
    const entry = { bot: item.bot.id, target, facts, forgotten: [], failed: [] };
    result.counts.factsFound += facts.length;
    if (facts.length > 0) result.counts.botsWithFacts += 1;
    entries.push(entry);
  }

  const hashPayload = {
    version: 1,
    bots: entries.map((entry) => ({
      bot: entry.bot,
      id: entry.target.id,
      name: entry.target.name,
      folder: entry.target.folder,
      facts: entry.facts,
      readError: entry.failed.find((item) => item.fact === null)?.error ?? null,
    })),
    unmatched: result.unmatched.map((entry) => entry.bot),
  };
  result.planHash = createHash('sha256').update(JSON.stringify(hashPayload)).digest('hex');

  if (result.counts.unmatched > 0) result.ok = false;
  if (!dryRun) {
    if (!expectPlan) {
      result.ok = false;
      result.planMissing = true;
    } else if (expectPlan !== result.planHash) {
      result.ok = false;
      result.planMismatch = true;
      result.expectedPlan = expectPlan;
    } else if (!result.ok) {
      result.planBlocked = true;
    } else {
      for (const entry of entries) {
        if (entry.failed.some((item) => item.fact === null)) continue;
        for (const fact of entry.facts) {
          const response = orcaRunner(['bot', 'memory', 'forget', '--bot', entry.target.name, '--fact', fact, '--json']);
          if (response.ok && response.data?.forgot === true) {
            entry.forgotten.push(fact);
            result.counts.forgotten += 1;
          } else {
            const message = response.error ?? 'orca bot memory forget did not report forgot: true';
            entry.failed.push({ fact, error: message });
            result.counts.failed += 1;
            result.ok = false;
          }
        }
      }
    }
  }
  result.bots = entries;
  return result;
}

export async function verifyOrcaBots({
  bots,
  artifactTypes,
  home = defaultOrcaHome(),
  live = false,
  allowRoleMismatch = false,
  repoRoot = adapterRepoRoot,
  orcaRunner = defaultOrcaRunner,
}) {
  const homes = await scanOrcaBots(home);
  const { matched, unmatched } = matchOrcaBots(bots, homes);
  const result = {
    home,
    ok: true,
    live: { requested: live, checked: false },
    counts: {
      selected: bots.length,
      matched: matched.length,
      complete: 0,
      incomplete: 0,
      unmatched: unmatched.length,
      warnings: 0,
    },
    bots: [],
    unmatched: unmatchedRoles(unmatched),
  };

  let botList = null;
  if (live) {
    const listed = orcaRunner(['bot', 'list', '--json']);
    result.live = { requested: true, checked: true, available: listed.ok };
    if (!listed.ok) {
      result.live.error = listed.error;
      result.ok = false;
    } else {
      botList = listed.data ?? {};
    }
  }

  for (const item of matched) {
    const bot = item.bot;
    const issues = [];
    const warnings = [];
    let target = targetFromHome(item.home);
    let plan = null;
    try {
      plan = await planOrcaSeed({
        bot,
        artifactTypes,
        botHome: item.home.botHome,
        force: false,
        allowRoleMismatch,
        repoRoot,
      });
      target = { ...plan.target };
      for (const file of plan.files) {
        if (file.action === 'create') {
          issues.push({ code: 'missing-file', relative: file.relative, message: `missing ${file.relative}` });
        } else if (file.action === 'conflict') {
          issues.push({ code: 'conflict', relative: file.relative, message: `${file.relative}: ${file.reason ?? 'conflict'}` });
        } else if (file.action === 'replace') {
          issues.push({ code: 'outdated-file', relative: file.relative, message: `outdated ${file.relative}` });
        }
      }
    } catch (error) {
      issues.push({ code: 'plan-error', message: error.message });
    }

    if (live && botList) {
      const listedBot = (botList.bots ?? []).find((entry) => entry.id === target.id || entry.name === target.name);
      if (!listedBot) {
        issues.push({ code: 'not-registered', message: `${bot.name} is not listed by orca bot list` });
      }
      const unreachable = Array.isArray(botList.unreachable)
        ? botList.unreachable.some((entry) => {
            const text = JSON.stringify(entry ?? null);
            return entry?.id === target.id || entry?.name === target.name || text.includes(target.id) || text.includes(target.name);
          })
        : false;
      if (unreachable) issues.push({ code: 'unreachable', message: `${bot.name} is unreachable` });

      const chats = orcaRunner(['bot', 'chats', '--bot', target.name, '--json']);
      if (!chats.ok) {
        issues.push({ code: 'live-chats-unavailable', message: `orca bot chats failed: ${chats.error}` });
      } else {
        let marker = null;
        try {
          marker = JSON.parse(await readFile(path.join(item.home.botHome, '.orca-bots-install.json'), 'utf8'));
        } catch {
          marker = null;
        }
        const chatList = chats.data?.chats ?? [];
        const homeChats = chatList.filter((chat) => chat.home === true);
        const watchedChats = homeChats.length > 0 ? homeChats : chatList;
        const installedAt = marker?.installedAt ? Date.parse(marker.installedAt) : Number.NaN;
        const latestActivity = watchedChats.reduce((max, chat) => Math.max(max, Number(chat.lastActivityAt) || 0), 0);
        if (Number.isFinite(installedAt) && latestActivity > 0 && latestActivity < installedAt) {
          warnings.push({
            code: 'chat-may-need-new-chat',
            message: `Home Chat was last active before seed; run orca bot new-chat --bot "${target.name}"`,
          });
        }
      }
    }

    const ok = issues.length === 0;
    if (ok) result.counts.complete += 1;
    else result.counts.incomplete += 1;
    result.counts.warnings += warnings.length;
    result.bots.push({
      bot: bot.id,
      ok,
      status: ok ? 'complete' : 'incomplete',
      target,
      issues,
      warnings,
    });
  }

  if (result.counts.unmatched > 0) result.ok = false;
  if (result.counts.incomplete > 0) result.ok = false;
  return result;
}
