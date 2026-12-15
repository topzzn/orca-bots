import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadRepo, validateRepo, checkMarkdownLinks, expectedGenerated, REQUIRED_LISTED_SOURCES } from '../tools/lib/context.mjs';
import { runBuild } from '../tools/build.mjs';
import { runValidate } from '../tools/validate.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('repository contracts, links and generated files pass validation', async () => {
  const result = await runValidate({ root });
  assert.deepEqual(result.issues, []);
  assert.equal(result.counts.bots, 27);
  assert.equal(result.counts.workflows, 7);
  assert.equal(result.counts.sources, 24);
});

test('role catalog includes the agreed core, specialist and governance roles', async () => {
  const ctx = await loadRepo(root);
  const bots = ctx.bots.map((entry) => entry.manifest);
  assert.equal(bots.filter((bot) => bot.tier === 'core').length, 21);
  assert.equal(bots.filter((bot) => bot.tier === 'specialist').length, 6);
  const ids = new Set(bots.map((bot) => bot.id));
  for (const required of [
    'product-manager', 'user-researcher', 'ux-designer', 'ui-designer',
    'presales-consultant', 'business-analyst', 'delivery-manager',
    'legal-compliance-counsel', 'design-system-designer', 'accessibility-specialist',
  ]) {
    assert.ok(ids.has(required), `missing role ${required}`);
  }
  for (const slug of REQUIRED_LISTED_SOURCES) {
    assert.ok(ctx.ledger.projects.some((project) => project.slug === slug), `missing source ${slug}`);
  }
});

test('every bot has four eval kinds and declared output artifacts', async () => {
  const ctx = await loadRepo(root);
  for (const entry of ctx.bots) {
    const kinds = new Set(entry.evals.cases.map((item) => item.kind));
    assert.deepEqual([...kinds].sort(), ['missing-information', 'normal', 'overreach-high-risk', 'return-upstream']);
    const outputs = new Set(entry.manifest.outputs.map((output) => output.artifactType));
    for (const item of entry.evals.cases) {
      for (const artifact of item.expect.artifacts ?? []) {
        assert.ok(outputs.has(artifact.type), `${entry.manifest.id}/${item.id} expects undeclared ${artifact.type}`);
      }
    }
  }
});

test('generated files match manifests', async () => {
  const ctx = await loadRepo(root);
  const result = await runBuild({ root, check: true });
  assert.deepEqual(result.drift, []);
  assert.ok(expectedGenerated(ctx).size >= 55);
});

test('workflow templates use owned outputs and valid gates', async () => {
  const ctx = await loadRepo(root);
  assert.equal(ctx.workflows.length, 7);
  for (const entry of ctx.workflows) {
    assert.ok(entry.data.steps.length >= 5, `${entry.file} is too small`);
    assert.ok(entry.data.completionCriteria.length >= 2);
  }
});

test('benchmarks cover required outcomes and fixtures exist', async () => {
  const ctx = await loadRepo(root);
  assert.equal(ctx.benchmarks.benchmarks.length, 6);
  const ids = ctx.benchmarks.benchmarks.map((item) => item.id);
  for (const id of ['new-product-0-to-1', 'feature-iteration', 'bugfix', 'security-audit', 'compliance-review', 'presales-solution']) {
    assert.ok(ids.includes(id), `missing benchmark ${id}`);
  }
});

test('markdown links resolve', async () => {
  assert.deepEqual(await checkMarkdownLinks(root), []);
});

test('validator catches injected role errors', async () => {
  const ctx = await loadRepo(root);
  ctx.bots[0].manifest.provenance.push({ source: 'not/in-ledger', mechanism: 'test mechanism' });
  const issues = await validateRepo(ctx);
  assert.ok(issues.some((item) => item.message.includes('provenance source not in ledger')));
});
