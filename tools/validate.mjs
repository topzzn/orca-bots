#!/usr/bin/env node
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadRepo, validateRepo, checkMarkdownLinks } from './lib/context.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export async function runValidate({ root = repoRoot, links = true } = {}) {
  const ctx = await loadRepo(root);
  const issues = await validateRepo(ctx);
  if (links) issues.push(...(await checkMarkdownLinks(root)));
  return { issues, counts: { bots: ctx.bots.length, workflows: ctx.workflows.length, sources: ctx.ledger.projects.length } };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = await runValidate({});
  if (result.issues.length) {
    console.error(`Validation failed (${result.issues.length}):`);
    for (const item of result.issues) console.error(`- ${item.file}: ${item.message}`);
    process.exit(1);
  }
  console.log(
    `Validation passed: ${result.counts.bots} bots, ${result.counts.workflows} workflows, ${result.counts.sources} sources`,
  );
}
