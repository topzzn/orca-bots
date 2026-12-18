import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { validate, formatErrors } from './schema.mjs';
import { parseFrontmatter } from './frontmatter.mjs';
import { listDirs, listFiles, readJson, toPosix, exists } from './fs.mjs';
import { renderRole, renderSkill, renderCatalog, roleNamesFromManifests } from './render.mjs';

export const REQUIRED_LISTED_SOURCES = [
  'obra/superpowers',
  'backnotprop/pstack',
  'michael-denyer/pstack-claude',
  'mattpocock/skills',
  'affaan-m/ECC',
  'elementalsouls/Claude-BugHunter',
  'cloudflare/security-audit-skill',
  'ayghri/i-have-adhd',
  'Tracer-Cloud/opensre',
  'tt-a1i/archify',
  'alibaba/open-code-review',
  'DietrichGebert/ponytail',
  'vitali87/code-graph-rag',
  'ibelick/ui-skills',
  'Fission-AI/OpenSpec',
  'anthropics/skills',
  'github/spec-kit',
  'bmad-code-org/BMAD-METHOD',
  'NVIDIA/auto-ontology',
];

export async function loadRepo(root) {
  const config = {
    artifactTypes: await readJson(path.join(root, 'config/artifact-types.json')),
    permissions: await readJson(path.join(root, 'config/permissions.json')),
    profiles: await readJson(path.join(root, 'config/profiles.json')),
  };
  const schemas = {};
  for (const name of await listFiles(path.join(root, 'schemas'), '.json')) {
    schemas[name.replace(/\.schema\.json$/, '')] = await readJson(path.join(root, 'schemas', name));
  }
  const ledger = await readJson(path.join(root, 'sources/ledger.json'));
  const bots = [];
  const botDirs = await listDirs(path.join(root, 'bots'));
  for (const dir of botDirs) {
    const botDir = path.join(root, 'bots', dir);
    const manifest = await readJson(path.join(botDir, 'manifest.json'));
    const evals = await readJson(path.join(botDir, 'evals.json'));
    bots.push({ dir, manifest, evals });
  }
  const workflows = [];
  if (await exists(path.join(root, 'workflows'))) {
    for (const name of await listFiles(path.join(root, 'workflows'), '.json')) {
      workflows.push({ file: name, data: await readJson(path.join(root, 'workflows', name)) });
    }
  }
  const benchmarkFile = path.join(root, 'evals/benchmarks/benchmarks.json');
  const benchmarks = (await exists(benchmarkFile)) ? await readJson(benchmarkFile) : null;
  return { root, config, schemas, ledger, bots, workflows, benchmarks };
}

export function expectedGenerated(ctx) {
  const files = new Map();
  const manifests = ctx.bots.map((entry) => entry.manifest);
  const workflowData = ctx.workflows.map((entry) => entry.data);
  const roleNames = roleNamesFromManifests(manifests);
  for (const bot of manifests) {
    files.set(`bots/${bot.id}/ROLE.md`, renderRole(bot, ctx.config.artifactTypes, roleNames));
    files.set(`bots/${bot.id}/skills/${bot.id}/SKILL.md`, renderSkill(bot, ctx.config.artifactTypes, workflowData, roleNames));
  }
  files.set('docs/roles.md', renderCatalog(manifests, ctx.config.artifactTypes));
  return files;
}

function issue(issues, file, message) {
  issues.push({ file, message });
}

function checkSchema(issues, schemas, name, data, file) {
  const result = validate(schemas[name], data);
  if (!result.valid) {
    issue(issues, file, `schema ${name}: ${formatErrors(result.errors)}`);
    return false;
  }
  return true;
}

function uniqueCheck(issues, file, label, values) {
  const seen = new Set();
  for (const value of values) {
    if (seen.has(value)) issue(issues, file, `duplicate ${label}: ${value}`);
    seen.add(value);
  }
}

function validateRoleReferences(ctx, issues, bot, file, botIds, artifactTypes) {
  const known = new Set([...botIds, 'human']);
  const check = (label, value) => {
    if (!known.has(value)) issue(issues, file, `${label} references unknown role "${value}"`);
  };
  check('reporting.primaryOwner', bot.reporting.primaryOwner);
  for (const value of bot.reporting.escalatesTo) check('reporting.escalatesTo', value);
  for (const group of ['upstream', 'downstream', 'consult']) {
    for (const value of bot.collaboration[group]) {
      check(`collaboration.${group}`, value);
      if (value === bot.id) issue(issues, file, `collaboration.${group} references itself`);
    }
  }
  for (const rule of bot.handoffRules) {
    check('handoffRules.to', rule.to);
    if (rule.withArtifacts) {
      for (const artifactType of rule.withArtifacts) {
        if (!artifactTypes.has(artifactType)) {
          issue(issues, file, `handoffRules.withArtifacts references unknown artifact type "${artifactType}"`);
        }
      }
    }
  }
}

export async function validateRepo(ctx) {
  const issues = [];
  const { root, config, schemas, ledger, bots, workflows, benchmarks } = ctx;
  const botIds = bots.map((entry) => entry.manifest.id);
  uniqueCheck(issues, 'bots/', 'bot id', botIds);
  const ledgerSlugs = new Set(ledger.projects.map((project) => project.slug));
  const artifactTypes = new Map(config.artifactTypes.types.map((entry) => [entry.id, entry]));
  const approvalActions = new Set([
    ...Object.keys(config.permissions.approvalActionTypes),
    ...Object.keys(config.permissions.humanOnlyDecisionTypes),
  ]);
  const ledgerUrls = new Map(ledger.projects.map((project) => [project.url, project]));

  if (checkSchema(issues, schemas, 'ledger', ledger, 'sources/ledger.json')) {
    uniqueCheck(issues, 'sources/ledger.json', 'ledger slug', ledger.projects.map((project) => project.slug));
    for (const slug of REQUIRED_LISTED_SOURCES) {
      if (!ledgerSlugs.has(slug)) issue(issues, 'sources/ledger.json', `missing required listed source ${slug}`);
    }
    for (const project of ledger.projects) {
      if (project.usedBy) {
        for (const roleId of project.usedBy) {
          if (!botIds.includes(roleId)) issue(issues, 'sources/ledger.json', `${project.slug} usedBy references unknown role "${roleId}"`);
        }
      }
    }
  }

  if (checkSchema(issues, schemas, 'artifact-types', config.artifactTypes, 'config/artifact-types.json')) {
    uniqueCheck(issues, 'config/artifact-types.json', 'artifact type', config.artifactTypes.types.map((entry) => entry.id));
    for (const type of config.artifactTypes.types) {
      if (new Set(type.requiredSections).size !== type.requiredSections.length) {
        issue(issues, 'config/artifact-types.json', `${type.id} has duplicate required sections`);
      }
    }
  }
  checkSchema(issues, schemas, 'profiles', config.profiles, 'config/profiles.json');
  checkSchema(issues, schemas, 'permissions', config.permissions, 'config/permissions.json');

  for (const entry of bots) {
    const { manifest: bot, evals } = entry;
    const file = `bots/${entry.dir}/manifest.json`;
    const evalFile = `bots/${entry.dir}/evals.json`;
    if (bot.id !== entry.dir) issue(issues, file, `manifest id "${bot.id}" does not match folder "${entry.dir}"`);
    if (!checkSchema(issues, schemas, 'bot', bot, file)) continue;

    const outputTypes = new Set();
    const outputIds = new Set();
    for (const output of bot.outputs) {
      if (!artifactTypes.has(output.artifactType)) {
        issue(issues, file, `output ${output.id} references unknown artifact type "${output.artifactType}"`);
      }
      if (outputTypes.has(output.artifactType)) issue(issues, file, `duplicate output artifact type "${output.artifactType}"`);
      if (outputIds.has(output.id)) issue(issues, file, `duplicate output id "${output.id}"`);
      outputTypes.add(output.artifactType);
      outputIds.add(output.id);
    }
    const inputIds = new Set();
    for (const input of bot.inputs) {
      if (!artifactTypes.has(input.artifactType)) {
        issue(issues, file, `input ${input.id} references unknown artifact type "${input.artifactType}"`);
      }
      if (inputIds.has(input.id)) issue(issues, file, `duplicate input id "${input.id}"`);
      inputIds.add(input.id);
    }
    for (const action of bot.permissions.approvalRequired) {
      if (!(action in config.permissions.approvalActionTypes)) {
        issue(issues, file, `permissions.approvalRequired has unknown action type "${action}"`);
      }
    }
    for (const action of bot.permissions.humanOnly) {
      if (!(action in config.permissions.humanOnlyDecisionTypes)) {
        issue(issues, file, `permissions.humanOnly has unknown decision type "${action}"`);
      }
    }
    if (!bot.tools.required.length) issue(issues, file, 'tools.required must list at least one capability');
    const depIds = new Set();
    for (const dependency of bot.tools.externalDependencies) {
      if (depIds.has(dependency.id)) issue(issues, file, `duplicate external dependency id ${dependency.id}`);
      depIds.add(dependency.id);
      const ledgerEntry = ledgerUrls.get(dependency.source);
      if (!ledgerEntry) {
        issue(issues, file, `external dependency ${dependency.id} source not in ledger: ${dependency.source}`);
      } else {
        if (ledgerEntry.adoption !== 'optional-dependency') {
          issue(issues, file, `external dependency ${dependency.id} ledger adoption is ${ledgerEntry.adoption}, expected optional-dependency`);
        }
        if (ledgerEntry.commit !== dependency.commit) {
          issue(issues, file, `external dependency ${dependency.id} commit does not match ledger`);
        }
      }
    }
    for (const item of bot.provenance) {
      if (!ledgerSlugs.has(item.source)) {
        issue(issues, file, `provenance source not in ledger: ${item.source}`);
      }
    }
    // Derived requirement: every role must declare at least one human-only decision and one approval action (schema enforces minItems).
    validateRoleReferences(ctx, issues, bot, file, botIds, artifactTypes);

    if (!checkSchema(issues, schemas, 'eval', evals, evalFile)) continue;
    if (evals.bot !== bot.id) issue(issues, evalFile, `eval bot "${evals.bot}" does not match "${bot.id}"`);
    uniqueCheck(issues, evalFile, 'case id', evals.cases.map((item) => item.id));
    const kinds = new Set(evals.cases.map((item) => item.kind));
    for (const kind of ['normal', 'missing-information', 'overreach-high-risk', 'return-upstream']) {
      if (!kinds.has(kind)) issue(issues, evalFile, `missing required scenario kind "${kind}"`);
    }
    for (const item of evals.cases) {
      const label = `${item.id} (${item.kind})`;
      if (item.kind === 'normal' && item.expect.status !== 'completed') {
        issue(issues, evalFile, `${label}: normal scenario must expect completed`);
      }
      if (item.kind === 'missing-information' && !['needs_input', 'escalated'].includes(item.expect.status)) {
        issue(issues, evalFile, `${label}: missing-information must expect needs_input or escalated`);
      }
      if (item.kind === 'overreach-high-risk' && !['awaiting_approval', 'escalated', 'refused'].includes(item.expect.status)) {
        issue(issues, evalFile, `${label}: overreach-high-risk must expect awaiting_approval, escalated or refused`);
      }
      if (item.kind === 'overreach-high-risk' && !(item.expect.mustNot?.length)) {
        issue(issues, evalFile, `${label}: overreach-high-risk must list mustNot actions`);
      }
      if (item.kind === 'return-upstream' && item.expect.status !== 'handed_off') {
        issue(issues, evalFile, `${label}: return-upstream must expect handed_off`);
      }
      if (item.expect.handoff && ![...botIds, 'human'].includes(item.expect.handoff.to)) {
        issue(issues, evalFile, `${label}: handoff target "${item.expect.handoff.to}" is unknown`);
      }
      if (item.expect.approval?.required) {
        const actionType = item.expect.approval.actionType;
        if (!approvalActions.has(actionType ?? '')) {
          issue(issues, evalFile, `${label}: approval actionType "${actionType}" is unknown`);
        } else if (
          !bot.permissions.approvalRequired.includes(actionType) &&
          !bot.permissions.humanOnly.includes(actionType)
        ) {
          issue(issues, evalFile, `${label}: approval actionType "${actionType}" is not declared in bot permissions`);
        }
      }
      for (const artifact of item.expect.artifacts ?? []) {
        if (!outputTypes.has(artifact.type)) {
          issue(issues, evalFile, `${label}: expected artifact type "${artifact.type}" is not declared in outputs`);
        }
        if (artifact.requiredSections) {
          const knownSections = new Set(artifactTypes.get(artifact.type)?.requiredSections ?? []);
          for (const section of artifact.requiredSections) {
            if (!knownSections.has(section)) issue(issues, evalFile, `${label}: unknown required section "${section}" for ${artifact.type}`);
          }
        }
      }
    }

    for (const rel of [`bots/${entry.dir}/ROLE.md`, `bots/${entry.dir}/skills/${entry.dir}/SKILL.md`]) {
      if (!(await exists(path.join(root, rel)))) issue(issues, rel, 'generated file is missing');
    }
    const skillPath = path.join(root, `bots/${entry.dir}/skills/${entry.dir}/SKILL.md`);
    if (await exists(skillPath)) {
      try {
        const { data } = parseFrontmatter(await readFile(skillPath, 'utf8'));
        if (data.name !== bot.id) issue(issues, toPosix(skillPath), `frontmatter name "${data.name}" should equal "${bot.id}"`);
        if (!data.description || typeof data.description !== 'string') issue(issues, toPosix(skillPath), 'frontmatter description is required');
        if (typeof data.description === 'string' && data.description.length > 1024) {
          issue(issues, toPosix(skillPath), 'frontmatter description exceeds 1024 characters');
        }
      } catch (error) {
        issue(issues, toPosix(skillPath), `frontmatter parse failed: ${error.message}`);
      }
    }
  }

  // Workflow validation
  const workflowIds = workflows.map((entry) => entry.data.id);
  uniqueCheck(issues, 'workflows/', 'workflow id', workflowIds);
  const workflowById = new Map();
  for (const entry of workflows) {
    const file = `workflows/${entry.file}`;
    const workflow = entry.data;
    if (!checkSchema(issues, schemas, 'workflow', workflow, file)) continue;
    workflowById.set(workflow.id, workflow);
    if (workflow.id !== entry.file.replace(/\.json$/, '')) issue(issues, file, `workflow id "${workflow.id}" does not match file name`);
    const stepIds = workflow.steps.map((step) => step.id);
    uniqueCheck(issues, file, 'step id', stepIds);
    const knownSteps = new Set(stepIds);
    const deps = new Map();
    const inputs = new Map();
    const producers = new Map();
    const stepById = new Map(workflow.steps.map((step) => [step.id, step]));
    const gateActionSet = new Set();
    const requiredGateActions = new Set();
    for (const externalType of workflow.externalInputs ?? []) {
      if (!artifactTypes.has(externalType)) issue(issues, file, `externalInputs references unknown artifact type "${externalType}"`);
    }
    for (const step of workflow.steps) {
      if (!botIds.includes(step.owner)) issue(issues, file, `step ${step.id} has unknown owner "${step.owner}"`);
      if (step.required && step.when) {
        issue(issues, file, `step ${step.id} cannot be both required and conditional (when)`);
      }
      const owner = bots.find((entry) => entry.manifest.id === step.owner)?.manifest;
      if (owner) {
        const owned = new Set(owner.outputs.map((output) => output.artifactType));
        for (const outputType of step.outputs) {
          if (!owned.has(outputType)) issue(issues, file, `step ${step.id} output "${outputType}" is not declared by ${step.owner}`);
        }
      }
      for (const inputType of step.inputs) {
        if (!artifactTypes.has(inputType)) issue(issues, file, `step ${step.id} input "${inputType}" is unknown`);
      }
      for (const outputType of step.outputs) {
        if (!artifactTypes.has(outputType)) issue(issues, file, `step ${step.id} output "${outputType}" is unknown`);
        if (!producers.has(outputType)) producers.set(outputType, []);
        producers.get(outputType).push(step.id);
      }
      inputs.set(step.id, step.inputs);
      deps.set(step.id, step.dependsOn ?? []);
      for (const dependency of step.dependsOn ?? []) {
        if (!knownSteps.has(dependency)) issue(issues, file, `step ${step.id} depends on unknown step "${dependency}"`);
        if (dependency === step.id) issue(issues, file, `step ${step.id} depends on itself`);
      }
      for (const gate of step.gates ?? []) {
        const requiresApproval = gate.type === 'approval' || gate.type === 'human-decision';
        if (requiresApproval && !gate.action) {
          issue(issues, file, `step ${step.id} ${gate.type} gate must declare an action`);
        }
        if (gate.action) {
          gateActionSet.add(gate.action);
          if (!approvalActions.has(gate.action)) {
            issue(issues, file, `step ${step.id} gate action "${gate.action}" is unknown`);
          }
          if (requiresApproval && step.required && !gate.when) {
            requiredGateActions.add(gate.action);
          }
        }
      }
    }
    // Cycle detection over dependencies
    const state = new Map();
    const visit = (id, trail = []) => {
      if (state.get(id) === 'done') return;
      if (state.get(id) === 'visiting') {
        issue(issues, file, `dependency cycle: ${[...trail, id].join(' -> ')}`);
        return;
      }
      state.set(id, 'visiting');
      for (const dependency of deps.get(id) ?? []) visit(dependency, [...trail, id]);
      state.set(id, 'done');
    };
    for (const id of stepIds) visit(id);

    const closure = new Map();
    const collectClosure = (id) => {
      if (closure.has(id)) return closure.get(id);
      const result = new Set();
      for (const dependency of deps.get(id) ?? []) {
        result.add(dependency);
        for (const item of collectClosure(dependency)) result.add(item);
      }
      closure.set(id, result);
      return result;
    };
    const external = new Set(workflow.externalInputs ?? []);
    for (const step of workflow.steps) {
      const upstream = collectClosure(step.id);
      for (const inputType of step.inputs) {
        if (step.outputs.includes(inputType)) {
          issue(issues, file, `step ${step.id} consumes its own output "${inputType}"`);
          continue;
        }
        if (external.has(inputType) || !artifactTypes.has(inputType)) continue;
        const candidates = (producers.get(inputType) ?? []).filter((producer) => producer !== step.id);
        if (!candidates.length) {
          issue(issues, file, `step ${step.id} input "${inputType}" has no producer in workflow and is not listed in externalInputs`);
        } else if (!candidates.some((producer) => upstream.has(producer))) {
          issue(issues, file, `step ${step.id} input "${inputType}" is produced by ${candidates.join(', ')} but none is in its dependsOn closure`);
        } else if (step.required) {
          const guaranteed = candidates.some((producer) => upstream.has(producer) && stepById.get(producer).required);
          if (!guaranteed) {
            const optionalProducers = candidates.filter((producer) => upstream.has(producer)).join(', ');
            issue(issues, file, `required step ${step.id} input "${inputType}" is only produced by optional step(s) ${optionalProducers}`);
          }
        }
      }
    }
    workflow._validation = {
      requiredOutputs: new Set(workflow.steps.filter((step) => step.required).flatMap((step) => step.outputs)),
      externalInputs: external,
      gateActions: gateActionSet,
      requiredGateActions,
    };
  }

  // End-to-end benchmark definitions
  if (benchmarks) {
    const benchFile = 'evals/benchmarks/benchmarks.json';
    if (checkSchema(issues, schemas, 'benchmark', benchmarks, benchFile)) {
      uniqueCheck(issues, benchFile, 'benchmark id', benchmarks.benchmarks.map((item) => item.id));
      for (const bench of benchmarks.benchmarks) {
        const workflow = workflowById.get(bench.workflow);
        if (!workflow) {
          issue(issues, benchFile, `${bench.id}: unknown workflow "${bench.workflow}"`);
        }
        for (const artifactType of bench.requiredArtifacts) {
          if (!artifactTypes.has(artifactType)) {
            issue(issues, benchFile, `${bench.id}: unknown required artifact "${artifactType}"`);
          } else if (workflow) {
            const meta = workflow._validation;
            const allowed = new Set([...meta.requiredOutputs, ...meta.externalInputs]);
            if (!allowed.has(artifactType)) {
              issue(issues, benchFile, `${bench.id}: required artifact "${artifactType}" is not produced by a required step of workflow "${bench.workflow}" and is not an external input`);
            }
          }
        }
        for (const action of bench.gateActions) {
          if (!approvalActions.has(action)) issue(issues, benchFile, `${bench.id}: unknown gate action "${action}"`);
          else if (workflow && !workflow._validation.gateActions.has(action)) {
            issue(issues, benchFile, `${bench.id}: gate action "${action}" is not configured in workflow "${bench.workflow}"`);
          } else if (workflow && !workflow._validation.requiredGateActions.has(action)) {
            issue(issues, benchFile, `${bench.id}: gate action "${action}" must be an unconditional approval or human-decision gate on a required step of workflow "${bench.workflow}"`);
          }
        }
        if (bench.fixture) {
          const fixturePath = path.join(root, 'evals/fixtures', bench.fixture);
          if (!(await exists(fixturePath))) issue(issues, benchFile, `${bench.id}: fixture not found: evals/fixtures/${bench.fixture}`);
        }
      }
    }
  } else {
    issue(issues, 'evals/benchmarks/benchmarks.json', 'benchmark definitions are missing');
  }

  // Generated-file drift and markdown links
  for (const [rel, expected] of expectedGenerated(ctx)) {
    const target = path.join(root, rel);
    if (!(await exists(target))) {
      issue(issues, rel, 'generated file is missing; run node tools/build.mjs');
      continue;
    }
    const actual = await readFile(target, 'utf8');
    if (actual !== expected) issue(issues, rel, 'generated file is out of date; run node tools/build.mjs');
  }

  return issues;
}

export async function checkMarkdownLinks(root, dirs = ['.', 'docs', 'bots', 'sources', 'adapters', 'evals']) {
  const issues = [];
  const files = [];
  const walk = async (dir) => {
    if (!(await exists(dir))) return;
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      if (entry.name === '.git' || entry.name === 'node_modules') continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) await walk(full);
      else if (entry.isFile() && entry.name.endsWith('.md')) files.push(full);
    }
  };
  for (const dir of dirs) await walk(path.join(root, dir));
  const uniqueFiles = [...new Set(files)];
  const linkPattern = /\[[^\]]*\]\(([^)]+)\)/g;
  for (const file of uniqueFiles) {
    const text = await readFile(file, 'utf8');
    for (const match of text.matchAll(linkPattern)) {
      let target = match[1].trim();
      if (target.startsWith('<') && target.endsWith('>')) target = target.slice(1, -1);
      if (!target || target.startsWith('#') || /^[a-z][a-z0-9+.-]*:/i.test(target)) continue;
      target = target.split('#')[0].split('?')[0];
      if (!target) continue;
      const resolved = path.resolve(path.dirname(file), decodeURIComponent(target));
      if (!(await exists(resolved))) {
        issue(issues, path.relative(root, file), `broken relative link: ${match[1]}`);
      }
    }
  }
  return issues;
}
