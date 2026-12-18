#!/usr/bin/env node
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runBuild } from '../tools/build.mjs';
import { runValidate } from '../tools/validate.mjs';
import { loadRepo } from '../tools/lib/context.mjs';
import { validateTaskDir } from '../tools/lib/task.mjs';
import { runEvalScenario } from '../tools/eval.mjs';
import { runBenchmark } from '../tools/lib/benchmark.mjs';
import { scanOrcaBots, matchOrcaBots, planOrcaSeed, seedOrcaBot, seedAllOrcaBots, verifyOrcaBots, clearOrcaBotMemory, defaultOrcaHome, unmatchedHints, targetFromHome } from '../tools/lib/orca-install.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function parseFlags(argv) {
  const positional = [];
  const flags = {};
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (token.startsWith('--')) {
      const [key, inline] = token.slice(2).split('=');
      let value;
      if (inline !== undefined) {
        value = inline;
      } else if (index + 1 < argv.length && !argv[index + 1].startsWith('--')) {
        value = argv[index + 1];
        index += 1;
      } else {
        value = true;
      }
      if (key === 'bot' && Object.hasOwn(flags, key)) {
        flags[key] = [...asArray(flags[key]), value];
      } else {
        flags[key] = value;
      }
    } else {
      positional.push(token);
    }
  }
  return { positional, flags };
}

function asArray(value) {
  if (value === undefined) return [];
  return Array.isArray(value) ? value : [value];
}

function selectBotManifests(ctx, selectedIds) {
  if (selectedIds.length === 0) return ctx.bots.map((entry) => entry.manifest);
  return selectedIds.map((id) => {
    const found = ctx.bots.find((entry) => entry.manifest.id === id);
    if (!found) throw new Error(`Unknown bot: ${id}`);
    return found.manifest;
  });
}

const allowedFlagsByCommand = {
  validate: ['no-links'],
  build: ['check'],
  task: [],
  eval: ['bot', 'case', 'command', 'keep', 'report', 'timeout-ms'],
  benchmark: ['id', 'command', 'keep', 'report', 'timeout-ms'],
  orca: ['home', 'bot', 'agent', 'force', 'allow-role-mismatch', 'json', 'bot-home', 'dry-run', 'backup-root', 'all', 'live', 'expect-plan'],
};

function parseTimeoutFlag(value) {
  if (value === undefined) return undefined;
  if (value === true) throw new Error('--timeout-ms requires a positive integer value');
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`--timeout-ms must be a positive integer, got "${value}"`);
  }
  return parsed;
}

const usage = `orca-bots command line

Usage:
  orca-bots validate [--no-links]
  orca-bots build [--check]
  orca-bots task check <task-dir>
  orca-bots eval run --bot <id> --case <case-id> --command "<agent command>" [--keep] [--report <file>] [--timeout-ms <ms>]
  orca-bots benchmark run --id <benchmark-id> --command "<agent command>" [--keep] [--report <file>] [--timeout-ms <ms>]
  orca-bots orca scan [--home <bots-dir>]
  orca-bots orca plan [--home <bots-dir>] [--bot <id>]... [--agent <agent-id>] [--force] [--allow-role-mismatch] [--json]
  orca-bots orca verify [--home <bots-dir>] [--bot <id>]... [--live] [--allow-role-mismatch] [--json]
  orca-bots orca clear-memory (--bot <id>... | --all) [--home <bots-dir>] --dry-run [--json]
  orca-bots orca clear-memory (--bot <id>... | --all) [--home <bots-dir>] --expect-plan <planHash> [--json]
  orca-bots orca seed --bot <id> --bot-home <existing-orca-bot-home> [--force] [--dry-run] [--allow-role-mismatch] [--backup-root <dir>] [--json]
  orca-bots orca seed --all [--home <bots-dir>] [--force] [--dry-run] [--allow-role-mismatch] [--backup-root <dir>] [--json]

Notes:
  Orca native bots are created by the owner inside Orca. 'orca seed' only updates an existing Orca bot home and never edits bot.json, AGENTS.md or CLAUDE.md.
  'orca verify' is read-only; without --live it checks files only. --live checks Orca registration and warns when a Home Chat predates seed.
  'orca clear-memory' never edits MEMORY.md directly; it calls 'orca bot memory forget' for each fact line so Orca's memory history stays consistent. Applying requires --expect-plan <planHash> from a matching --dry-run; a stale hash refuses without deleting anything.
`;

async function main() {
  const { positional, flags } = parseFlags(process.argv.slice(2));
  const [command, subcommand] = positional;
  if (!command || flags.help || command === 'help') {
    console.log(usage);
    return 0;
  }
  if (!Object.hasOwn(allowedFlagsByCommand, command)) {
    console.error(`Unknown command: ${command}`);
    console.error(usage);
    return 2;
  }
  const allowedFlags = new Set([...allowedFlagsByCommand[command], 'help']);
  const unknownFlags = Object.keys(flags).filter((key) => !allowedFlags.has(key));
  if (unknownFlags.length) {
    console.error(`Unknown flag${unknownFlags.length > 1 ? 's' : ''} for ${command}: ${unknownFlags.map((key) => `--${key}`).join(', ')}`);
    console.error(usage);
    return 2;
  }

  if (command === 'validate') {
    const result = await runValidate({ root: repoRoot, links: !flags['no-links'] });
    if (result.issues.length) {
      console.error(`Validation failed (${result.issues.length}):`);
      for (const item of result.issues) console.error(`- ${item.file}: ${item.message}`);
      return 1;
    }
    console.log(`Validation passed: ${result.counts.bots} bots, ${result.counts.workflows} workflows, ${result.counts.sources} sources`);
    return 0;
  }

  if (command === 'build') {
    const check = Boolean(flags.check);
    const result = await runBuild({ root: repoRoot, check });
    if (check) {
      if (result.drift.length) {
        console.error(`Generated files out of date:\n${result.drift.join('\n')}`);
        return 1;
      }
      console.log(`build check passed: ${result.count} generated files match manifests`);
      return 0;
    }
    console.log(result.changes.length ? `wrote ${result.changes.length} files` : `no changes: ${result.count} generated files already current`);
    return 0;
  }

  if (command === 'task' && subcommand === 'check') {
    const taskDir = positional[2];
    if (!taskDir) {
      console.error('Usage: orca-bots task check <task-dir>');
      return 2;
    }
    const ctx = await loadRepo(repoRoot);
    const issues = await validateTaskDir(ctx, path.resolve(taskDir));
    if (issues.length) {
      console.error(`Task check failed (${issues.length}):`);
      for (const item of issues) console.error(`- ${item.file}: ${item.message}`);
      return 1;
    }
    console.log(`Task check passed: ${taskDir}`);
    return 0;
  }

  if (command === 'eval' && subcommand === 'run') {
    if (!flags.bot || !flags.case || !flags.command) {
      console.error('Usage: orca-bots eval run --bot <id> --case <case-id> --command "<agent command>" [--keep] [--report <file>] [--timeout-ms <ms>]');
      return 2;
    }
    let timeoutMs;
    try {
      timeoutMs = parseTimeoutFlag(flags['timeout-ms']);
    } catch (error) {
      console.error(error.message);
      return 2;
    }
    const report = await runEvalScenario({
      root: repoRoot,
      botId: flags.bot,
      caseId: flags.case,
      command: flags.command,
      keep: Boolean(flags.keep),
      timeoutMs,
    });
    if (flags.report) {
      const { writeFile } = await import('node:fs/promises');
      await writeFile(flags.report, `${JSON.stringify(report, null, 2)}\n`);
    }
    console.log(JSON.stringify(report, null, 2));
    return report.passed ? 0 : 1;
  }

  if (command === 'benchmark' && subcommand === 'run') {
    if (!flags.id || !flags.command) {
      console.error('Usage: orca-bots benchmark run --id <benchmark-id> --command "<agent command>" [--keep] [--report <file>] [--timeout-ms <ms>]');
      return 2;
    }
    let timeoutMs;
    try {
      timeoutMs = parseTimeoutFlag(flags['timeout-ms']);
    } catch (error) {
      console.error(error.message);
      return 2;
    }
    const report = await runBenchmark({
      root: repoRoot,
      benchmarkId: flags.id,
      command: flags.command,
      keep: Boolean(flags.keep),
      timeoutMs,
    });
    if (flags.report) {
      const { writeFile } = await import('node:fs/promises');
      await writeFile(flags.report, `${JSON.stringify(report, null, 2)}\n`);
    }
    console.log(JSON.stringify(report, null, 2));
    return report.passed ? 0 : 1;
  }

  if (command === 'orca') {
    const ctx = await loadRepo(repoRoot);
    const home = flags.home ? path.resolve(flags.home) : defaultOrcaHome();
    if (subcommand === 'scan') {
      const homes = await scanOrcaBots(home);
      console.log(JSON.stringify({ home, bots: homes }, null, 2));
      return 0;
    }
    if (subcommand === 'plan') {
      const selectedIds = asArray(flags.bot);
      const bots = selectBotManifests(ctx, selectedIds);
      const homes = await scanOrcaBots(home);
      const { matched, unmatched } = matchOrcaBots(bots, homes);
      const matchedPlans = [];
      for (const item of matched) {
        try {
          matchedPlans.push(
            await planOrcaSeed({
              bot: item.bot,
              artifactTypes: ctx.config.artifactTypes,
              botHome: item.home.botHome,
              force: Boolean(flags.force),
              allowRoleMismatch: Boolean(flags['allow-role-mismatch']),
            }),
          );
        } catch (error) {
          matchedPlans.push({
            bot: item.bot.id,
            target: targetFromHome(item.home),
            files: [],
            hasConflicts: true,
            error: error.message,
          });
        }
      }
      const result = {
        home,
        matched: matchedPlans.map((plan) => ({
          bot: plan.bot,
          target: plan.target,
          files: plan.files,
          hasConflicts: plan.hasConflicts,
          ...(plan.error ? { error: plan.error } : {}),
        })),
        unmatched: unmatchedHints(unmatched, typeof flags.agent === 'string' ? flags.agent : 'opencode'),
      };
      if (flags.json) {
        console.log(JSON.stringify(result, null, 2));
      } else {
        console.log(`Orca bots folder: ${home}`);
        console.log(`Matched existing Orca bots: ${matched.length}; unmatched: ${unmatched.length}`);
        for (const plan of matchedPlans) {
          console.log(`- ${plan.bot} -> ${plan.target.folder} (${plan.target.name})`);
          if (plan.error) {
            console.log(`    error: ${plan.error}`);
            continue;
          }
          for (const file of plan.files) console.log(`    ${file.action}: ${file.relative}${file.reason ? ` (${file.reason})` : ''}`);
          if (plan.hasConflicts) {
            console.log(`    rerun \`orca seed --bot ${plan.bot} --bot-home ${plan.target.botHome} --force\` to replace conflicting files after backup`);
          }
        }
        if (unmatched.length) {
          console.log('\nUnmatched bots: create each bot in Orca first (GUI or offer command from an existing Orca bot chat), then seed its bot home:');
          for (const hint of result.unmatched) {
            console.log(`\n[${hint.bot}] ${hint.name}`);
            console.log(`  offer: ${hint.offerHint}`);
            console.log(`  seed:  node bin/orca-bots.mjs orca seed --bot ${hint.bot} --bot-home <path-to-created-bot-home> --force`);
          }
        }
      }
      return 0;
    }
    if (subcommand === 'verify') {
      const selectedIds = asArray(flags.bot);
      const selectedBots = selectBotManifests(ctx, selectedIds);
      const result = await verifyOrcaBots({
        bots: selectedBots,
        artifactTypes: ctx.config.artifactTypes,
        home,
        live: Boolean(flags.live),
        allowRoleMismatch: Boolean(flags['allow-role-mismatch']),
      });
      if (flags.json) {
        console.log(JSON.stringify(result, null, 2));
      } else {
        console.log(`Orca bots folder: ${home}`);
        console.log(`Verify ${result.ok ? 'passed' : 'failed'}: ${result.counts.complete} complete, ${result.counts.incomplete} incomplete, ${result.counts.unmatched} unmatched, ${result.counts.warnings} warnings`);
        if (result.live?.requested) {
          console.log(result.live.available ? 'Live Orca check: available' : `Live Orca check failed: ${result.live.error}`);
        }
        for (const entry of result.bots) {
          console.log(`- ${entry.bot} -> ${entry.target.folder} (${entry.status})`);
          for (const issue of entry.issues) console.log(`    ${issue.code}: ${issue.message}`);
          for (const warning of entry.warnings) console.log(`    warning ${warning.code}: ${warning.message}`);
        }
        for (const entry of result.unmatched) console.log(`- ${entry.bot} (${entry.name}): not matched to an Orca bot`);
      }
      return result.ok ? 0 : 1;
    }
    if (subcommand === 'clear-memory') {
      const selectedIds = asArray(flags.bot);
      if (!flags.all && selectedIds.length === 0) {
        console.error('orca clear-memory requires --bot <id> (repeatable) or --all');
        return 2;
      }
      if (flags.all && selectedIds.length > 0) {
        console.error('orca clear-memory cannot combine --all with --bot');
        return 2;
      }
      const selectedBots = selectBotManifests(ctx, selectedIds);
      const dryRun = Boolean(flags['dry-run']);
      const expectPlan = typeof flags['expect-plan'] === 'string' ? flags['expect-plan'] : null;
      if (flags['expect-plan'] !== undefined && !expectPlan) {
        console.error('--expect-plan requires the planHash printed by --dry-run');
        return 2;
      }
      if (!dryRun && !expectPlan) {
        console.error('orca clear-memory needs --dry-run to inspect the plan, then --expect-plan <planHash> to apply');
        return 2;
      }
      const result = await clearOrcaBotMemory({
        bots: selectedBots,
        home,
        dryRun,
        expectPlan,
      });
      if (flags.json) {
        console.log(JSON.stringify(result, null, 2));
      } else {
        console.log(`${result.dryRun ? 'Dry run' : result.planMismatch ? 'Plan mismatch' : result.planBlocked ? 'Plan blocked' : 'Cleared'} memory via orca bot memory forget in ${home}`);
        console.log(`Plan hash: ${result.planHash}`);
        console.log(`Matched ${result.counts.matched}; bots with facts ${result.counts.botsWithFacts}; facts found ${result.counts.factsFound}; forgotten ${result.counts.forgotten}; failed ${result.counts.failed}; unmatched ${result.counts.unmatched}`);
        if (result.planMismatch) console.log(`Plan changed since dry-run (expected ${result.expectedPlan}); nothing was forgotten. Re-run --dry-run.`);
        if (result.planBlocked) console.log('Plan contains errors (unmatched roles or unreadable MEMORY.md); nothing was forgotten.');
        for (const entry of result.bots) {
          console.log(`- ${entry.bot} (${entry.target.name}): ${entry.facts.length} fact(s)`);
          if (result.dryRun) for (const fact of entry.facts) console.log(`    would forget: ${fact}`);
          for (const failure of entry.failed) console.log(`    failed: ${failure.error}${failure.fact ? ` (${failure.fact})` : ''}`);
        }
      }
      return result.ok ? 0 : 1;
    }
    if (subcommand === 'seed') {
      const botId = flags.bot;
      const botHome = flags['bot-home'];
      if (flags.all) {
        if (botId || botHome) {
          console.error('orca seed --all cannot be combined with --bot or --bot-home');
          return 2;
        }
        const result = await seedAllOrcaBots({
          bots: ctx.bots.map((entry) => entry.manifest),
          artifactTypes: ctx.config.artifactTypes,
          home,
          force: Boolean(flags.force),
          dryRun: Boolean(flags['dry-run']),
          allowRoleMismatch: Boolean(flags['allow-role-mismatch']),
          backupRoot: flags['backup-root'] ? path.resolve(flags['backup-root']) : undefined,
        });
        if (flags.json) {
          console.log(JSON.stringify(result, null, 2));
        } else {
          console.log(`${flags['dry-run'] ? 'Dry run' : 'Seeded'} ${result.results.length} matched Orca bots (${result.failed} failed, ${result.unmatched.length} unmatched)`);
          for (const item of result.results) {
            if (item.error) {
              console.log(`- ${item.bot}: failed (${item.error})`);
              continue;
            }
            const changed = item.files.filter((file) => ['create', 'replace'].includes(file.action)).length;
            console.log(`- ${item.bot} -> ${item.target.folder}: ${item.files.length} files checked, ${changed} ${flags['dry-run'] ? 'would change' : 'changed'}, ${item.backups.length} backups`);
          }
        }
        return result.failed ? 1 : 0;
      }
      if (!botId || !botHome) {
        console.error('Usage: orca-bots orca seed --bot <id> --bot-home <existing-orca-bot-home> [--force] [--dry-run] [--json]');
        console.error('       orca-bots orca seed --all [--home <bots-dir>] [--force] [--dry-run] [--json]');
        return 2;
      }
      const entry = ctx.bots.find((item) => item.manifest.id === botId);
      if (!entry) throw new Error(`Unknown bot: ${botId}`);
      const result = await seedOrcaBot({
        bot: entry.manifest,
        artifactTypes: ctx.config.artifactTypes,
        botHome: path.resolve(botHome),
        force: Boolean(flags.force),
        dryRun: Boolean(flags['dry-run']),
        allowRoleMismatch: Boolean(flags['allow-role-mismatch']),
        backupRoot: flags['backup-root'] ? path.resolve(flags['backup-root']) : undefined,
      });
      const summary = {
        bot: result.bot,
        target: result.target,
        dryRun: result.dryRun,
        files: result.files,
        backups: result.backups,
      };
      if (flags.json) console.log(JSON.stringify(summary, null, 2));
      else {
        console.log(`${result.dryRun ? 'Dry run' : 'Seeded'} ${botId} into ${result.target.botHome} (${result.target.name}, id ${result.target.id})`);
        for (const file of result.files) {
          console.log(`- ${file.action}: ${file.relative}${file.reason ? ` (${file.reason})` : ''}`);
        }
        if (result.dryRun && result.hasConflicts) {
          console.log('Dry run found conflicts; nothing was written. Rerun `orca seed` with --force to replace conflicting files after backup.');
        }
        if (result.backups.length) console.log(`Backups:\n${result.backups.map((item) => `- ${item}`).join('\n')}`);
        if (!result.dryRun) {
          const targetName = result.target.name.replaceAll('"', '\\"');
          console.log(`Next: if this bot already has a Home Chat, run: orca bot new-chat --bot "${targetName}" (or start a new chat) so the seeded SOUL.md, skills/${botId}/SKILL.md and skills/${botId}/references/ are loaded; existing chats keep their session-start instructions.`);
        }
      }
      return 0;
    }
    console.error(`Unknown orca subcommand: ${subcommand ?? '<none>'}`);
    console.error(usage);
    return 2;
  }

  console.error(`Unknown command: ${command}`);
  console.error(usage);
  return 2;
}

try {
  const code = await main();
  process.exitCode = code;
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
