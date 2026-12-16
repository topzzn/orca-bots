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

test('every bot role is reachable as an owner in at least one workflow template', async () => {
  const ctx = await loadRepo(root);
  const owners = new Set();
  for (const entry of ctx.workflows) {
    for (const step of entry.data.steps) owners.add(step.owner);
  }
  const missing = ctx.bots.map((entry) => entry.manifest.id).filter((id) => !owners.has(id));
  assert.deepEqual(missing, []);
});

test('validator rejects workflow inputs with no producer, self-inputs and missing dependency closure', async () => {
  let ctx = await loadRepo(root);
  let workflow = ctx.workflows.find((entry) => entry.data.id === 'feature-iteration').data;
  workflow.steps.find((step) => step.id === 'performance').inputs.push('postmortem');
  let issues = await validateRepo(ctx);
  assert.ok(issues.some((item) => item.message.includes('has no producer in workflow')));

  ctx = await loadRepo(root);
  workflow = ctx.workflows.find((entry) => entry.data.id === 'new-product-0-to-1').data;
  workflow.steps.find((step) => step.id === 'frame').inputs.push('product-brief');
  issues = await validateRepo(ctx);
  assert.ok(issues.some((item) => item.message.includes('consumes its own output "product-brief"')));

  ctx = await loadRepo(root);
  workflow = ctx.workflows.find((entry) => entry.data.id === 'feature-iteration').data;
  const architecture = workflow.steps.find((step) => step.id === 'architecture');
  architecture.dependsOn = ['frame', 'requirements'];
  issues = await validateRepo(ctx);
  assert.ok(issues.some((item) => item.message.includes('input "ux-spec"') && item.message.includes('dependsOn closure')));
});

test('validator rejects benchmark artifacts or gates not guaranteed by the workflow', async () => {
  let ctx = await loadRepo(root);
  const bench = ctx.benchmarks.benchmarks.find((item) => item.id === 'bugfix');
  bench.requiredArtifacts.push('ux-spec');
  bench.gateActions.push('deploy');
  const issues = await validateRepo(ctx);
  assert.ok(issues.some((item) => item.message.includes('required artifact "ux-spec" is not produced by a required step')));
  assert.ok(issues.some((item) => item.message.includes('gate action "deploy" is not configured in workflow')));
});

test('validator rejects eval approval action types a bot has not declared', async () => {
  const ctx = await loadRepo(root);
  const entry = ctx.bots.find((item) => item.manifest.id === 'ui-designer');
  const overreach = entry.evals.cases.find((item) => item.kind === 'overreach-high-risk');
  overreach.expect.approval.actionType = 'contract-sign';
  const issues = await validateRepo(ctx);
  assert.ok(issues.some((item) => item.message.includes('approval actionType "contract-sign" is not declared in bot permissions')));
});

test('validator rejects required steps fed by optional producers and required+when steps', async () => {
  let ctx = await loadRepo(root);
  let taskWorkflow = ctx.workflows.find((entry) => entry.data.id === 'feature-iteration').data;
  taskWorkflow.steps.find((step) => step.id === 'ux').inputs.push('user-research-report');
  let issues = await validateRepo(ctx);
  assert.ok(
    issues.some((item) => item.message.includes('required step ux input "user-research-report" is only produced by optional step(s) research')),
  );

  ctx = await loadRepo(root);
  taskWorkflow = ctx.workflows.find((entry) => entry.data.id === 'bugfix').data;
  taskWorkflow.steps.find((step) => step.id === 'notes').when = 'Conditional text should be rejected here.';
  issues = await validateRepo(ctx);
  assert.ok(issues.some((item) => item.message.includes('step notes cannot be both required and conditional (when)')));
});

test('validator rejects conditional benchmark gates and approval gates without actions', async () => {
  let ctx = await loadRepo(root);
  const bench = ctx.benchmarks.benchmarks.find((item) => item.id === 'security-audit');
  bench.gateActions.push('security-scan-external');
  let issues = await validateRepo(ctx);
  assert.ok(issues.some((item) => item.message.includes('must be an unconditional approval or human-decision gate')));

  ctx = await loadRepo(root);
  const workflow = ctx.workflows.find((entry) => entry.data.id === 'new-product-0-to-1').data;
  delete workflow.steps.find((step) => step.id === 'frame').gates[0].action;
  issues = await validateRepo(ctx);
  assert.ok(issues.some((item) => item.message.includes('human-decision gate must declare an action')));
});
