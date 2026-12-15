#!/usr/bin/env node
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { exists, lineDiff } from './lib/fs.mjs';
import { loadRepo, expectedGenerated } from './lib/context.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export async function runBuild({ root = repoRoot, check = false } = {}) {
  const ctx = await loadRepo(root);
  const generated = expectedGenerated(ctx);
  const changes = [];
  const drift = [];
  for (const [rel, content] of generated) {
    const target = path.join(root, rel);
    const current = (await exists(target)) ? await readFile(target, 'utf8') : null;
    if (current === content) continue;
    if (check) {
      drift.push(`${rel}: ${current === null ? 'missing' : lineDiff(content, current)}`);
    } else {
      await mkdir(path.dirname(target), { recursive: true });
      await writeFile(target, content);
      changes.push(rel);
    }
  }
  return { changes, drift, count: generated.size };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const check = process.argv.includes('--check');
  const result = await runBuild({ check });
  if (check) {
    if (result.drift.length) {
      console.error(`Generated files out of date (${result.drift.length}):\n${result.drift.join('\n')}`);
      process.exit(1);
    }
    console.log(`build check passed: ${result.count} generated files match manifests`);
  } else {
    console.log(result.changes.length ? `wrote ${result.changes.length} files:\n${result.changes.join('\n')}` : `no changes: ${result.count} generated files already current`);
  }
}
