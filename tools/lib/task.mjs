import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { validate, formatErrors } from './schema.mjs';
import { exists, listDirs, listFiles, readJson } from './fs.mjs';

export const OUTCOME_STATUS_MAP = {
  completed: ['done'],
  needs_input: ['awaiting_input'],
  awaiting_approval: ['awaiting_approval'],
  escalated: ['awaiting_input', 'blocked'],
  refused: ['blocked'],
  handed_off: ['awaiting_input', 'in_progress'],
};

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function stripFencedCodeBlocks(markdown) {
  const kept = [];
  let openFence = null;
  for (const line of markdown.split('\n')) {
    const match = /^\s*(`{3,}|~{3,})/.exec(line);
    if (match) {
      const marker = match[1];
      if (!openFence) {
        openFence = { char: marker[0], length: marker.length };
        continue;
      }
      if (marker[0] === openFence.char && marker.length >= openFence.length && /^\s*(?:`{3,}|~{3,})\s*$/.test(line)) {
        openFence = null;
        continue;
      }
    }
    if (!openFence) kept.push(line);
  }
  return kept.join('\n');
}

export async function checkArtifactContent(content, requiredSections) {
  const missing = [];
  const visible = stripFencedCodeBlocks(content);
  for (const section of requiredSections) {
    const heading = new RegExp(`^#{1,6}\\s+${escapeRegExp(section)}\\s*$`, 'm');
    if (!heading.test(visible)) missing.push(section);
  }
  return missing;
}

export async function loadTaskDirectory(taskDir) {
  const taskPath = path.join(taskDir, 'task.json');
  if (!(await exists(taskPath))) throw new Error(`task.json not found in ${taskDir}`);
  const task = await readJson(taskPath);
  const artifactMap = new Map();
  const artifactsDir = path.join(taskDir, 'artifacts');
  if (await exists(artifactsDir)) {
    for (const dir of await listDirs(artifactsDir)) {
      const metaPath = path.join(artifactsDir, dir, 'meta.json');
      const contentPath = path.join(artifactsDir, dir, 'content.md');
      const meta = (await exists(metaPath)) ? await readJson(metaPath) : null;
      const content = (await exists(contentPath)) ? await readFile(contentPath, 'utf8') : null;
      artifactMap.set(dir, { dir, meta, content });
    }
  }
  const handoffMap = new Map();
  const handoffsDir = path.join(taskDir, 'handoffs');
  if (await exists(handoffsDir)) {
    for (const name of await listFiles(handoffsDir, '.json')) {
      handoffMap.set(name.replace(/\.json$/, ''), await readJson(path.join(handoffsDir, name)));
    }
  }
  const approvalMap = new Map();
  const approvalsDir = path.join(taskDir, 'approvals');
  if (await exists(approvalsDir)) {
    for (const name of await listFiles(approvalsDir, '.json')) {
      approvalMap.set(name.replace(/\.json$/, ''), await readJson(path.join(approvalsDir, name)));
    }
  }
  return { task, artifactMap, handoffMap, approvalMap };
}

export async function validateTaskDir(ctx, taskDir) {
  const issues = [];
  const add = (file, message) => issues.push({ file, message });
  if (!ctx) throw new Error('ctx is required');
  const { schemas, config } = ctx;
  let loaded;
  try {
    loaded = await loadTaskDirectory(taskDir);
  } catch (error) {
    add('task.json', error.message);
    return issues;
  }
  const { task, artifactMap, handoffMap, approvalMap } = loaded;
  const taskResult = validate(schemas.task, task);
  if (!taskResult.valid) {
    add('task.json', formatErrors(taskResult.errors));
    return issues;
  }
  if (path.basename(path.resolve(taskDir)) !== task.id) {
    add('task.json', `task id "${task.id}" should match folder "${path.basename(path.resolve(taskDir))}"`);
  }
  const artifactTypes = new Map(config.artifactTypes.types.map((entry) => [entry.id, entry]));
  const actionTypes = new Set([
    ...Object.keys(config.permissions.approvalActionTypes),
    ...Object.keys(config.permissions.humanOnlyDecisionTypes),
  ]);
  const botIds = new Set(ctx.bots.map((entry) => entry.manifest.id));
  const actors = new Set([...botIds, 'human']);
  const workflowIds = new Set(ctx.workflows.map((entry) => entry.data.id));
  const workflow = task.workflow ? ctx.workflows.find((entry) => entry.data.id === task.workflow)?.data ?? null : null;
  const conditionalGateActions = new Set();
  if (workflow) {
    for (const step of workflow.steps) {
      for (const gate of step.gates ?? []) {
        if ((gate.type === 'approval' || gate.type === 'human-decision') && gate.action && gate.when) {
          conditionalGateActions.add(gate.action);
        }
      }
    }
  }
  if (task.workflow && !workflowIds.has(task.workflow)) {
    add('task.json', `workflow "${task.workflow}" is not a known workflow template`);
  }
  for (const action of task.triggeredGateActions ?? []) {
    if (!task.workflow) add('task.json', `triggeredGateActions references "${action}" but task has no workflow`);
    else if (workflow && !conditionalGateActions.has(action)) {
      add('task.json', `triggeredGateActions "${action}" is not a conditional approval or human-decision gate of workflow "${task.workflow}"`);
    }
  }
  const checkActor = (file, label, value) => {
    if (!actors.has(value)) add(file, `${label} references unknown actor "${value}"`);
  };

  if (task.strictTriggers?.length) {
    if (task.profile !== 'strict') {
      add('task.json', `strictTriggers (${task.strictTriggers.join(', ')}) force profile strict, got ${task.profile}`);
    }
    const knownTriggers = new Set(config.profiles.strictTriggers ?? []);
    for (const trigger of task.strictTriggers) {
      if (!knownTriggers.has(trigger)) add('task.json', `strictTriggers contains unknown trigger "${trigger}"`);
    }
  }
  for (const role of task.roles) {
    if (!botIds.has(role)) add('task.json', `roles references unknown bot role "${role}"`);
  }
  for (const field of ['productOwner', 'deliveryOwner']) {
    if (task[field] !== undefined) checkActor('task.json', field, task[field]);
  }
  if (task.outcome && !OUTCOME_STATUS_MAP[task.outcome].includes(task.status)) {
    add(
      'task.json',
      `outcome "${task.outcome}" requires status ${OUTCOME_STATUS_MAP[task.outcome].join(' or ')}, got "${task.status}"`,
    );
  }
  if (task.skippedRoles?.length) {
    if (task.profile === 'strict') {
      add('task.json', 'strict profile cannot skip planned roles; record skippedRoles only in balanced or fast with rationale');
    }
    const skipped = new Set();
    for (const item of task.skippedRoles) {
      if (skipped.has(item.role)) add('task.json', `skippedRoles lists "${item.role}" more than once`);
      skipped.add(item.role);
      if (!botIds.has(item.role)) add('task.json', `skippedRoles references unknown bot role "${item.role}"`);
      else if (!task.roles.includes(item.role)) add('task.json', `skippedRoles lists "${item.role}" which is not in task.roles`);
      if (workflow) {
        const requiredStep = workflow.steps.find((step) => step.required && step.owner === item.role);
        if (requiredStep) {
          add('task.json', `skippedRoles cannot skip "${item.role}": required step "${requiredStep.id}" of workflow "${task.workflow}" needs that owner`);
        }
      }
    }
  }

  // Pass 1: validate artifact metadata/content and gather every artifact id.
  const allArtifactIds = new Set(artifactMap.keys());
  const validArtifacts = [];
  for (const [id, record] of artifactMap) {
    if (!record.meta) {
      add(`artifacts/${id}`, 'meta.json is missing');
      continue;
    }
    const result = validate(schemas.artifact, record.meta);
    if (!result.valid) {
      add(`artifacts/${id}/meta.json`, formatErrors(result.errors));
      continue;
    }
    if (record.meta.id !== id) add(`artifacts/${id}/meta.json`, `id "${record.meta.id}" should match folder "${id}"`);
    if (record.meta.taskId !== task.id) add(`artifacts/${id}/meta.json`, `taskId "${record.meta.taskId}" does not match task "${task.id}"`);
    checkActor(`artifacts/${id}/meta.json`, 'authorBot', record.meta.authorBot);
    const type = artifactTypes.get(record.meta.type);
    if (!type) {
      add(`artifacts/${id}/meta.json`, `unknown artifact type "${record.meta.type}"`);
    }
    if (record.content === null) {
      add(`artifacts/${id}/content.md`, 'content.md is missing');
    } else if (type) {
      const missing = await checkArtifactContent(record.content, type.requiredSections);
      if (missing.length) add(`artifacts/${id}/content.md`, `missing required sections: ${missing.join(', ')}`);
      if (!record.content.trim()) add(`artifacts/${id}/content.md`, 'content is empty');
    }
    validArtifacts.push(record);
  }
  for (const id of task.artifactIds) {
    if (!artifactMap.has(id)) add('task.json', `artifactIds references missing artifact folder "${id}"`);
  }
  for (const id of artifactMap.keys()) {
    if (!task.artifactIds.includes(id)) add('task.json', `artifact folder "${id}" is not listed in artifactIds`);
  }
  // Pass 2: validate references now that all artifact ids are known regardless of order.
  for (const record of validArtifacts) {
    for (const ref of record.meta.inputArtifacts ?? []) {
      if (!allArtifactIds.has(ref)) {
        add(`artifacts/${record.dir}/meta.json`, `inputArtifacts references unknown artifact "${ref}"`);
      }
    }
    if (record.meta.supersedes) {
      if (record.meta.supersedes === record.meta.id) {
        add(`artifacts/${record.dir}/meta.json`, 'supersedes cannot reference the artifact itself');
      } else if (!allArtifactIds.has(record.meta.supersedes)) {
        add(`artifacts/${record.dir}/meta.json`, `supersedes references unknown artifact "${record.meta.supersedes}"`);
      } else {
        const replaced = artifactMap.get(record.meta.supersedes);
        if (replaced?.meta && replaced.meta.status !== 'superseded') {
          add(`artifacts/${record.dir}/meta.json`, `supersedes target "${record.meta.supersedes}" must have status "superseded", got "${replaced.meta.status}"`);
        }
      }
    }
  }

  for (const [id, handoff] of handoffMap) {
    const result = validate(schemas.handoff, handoff);
    if (!result.valid) {
      add(`handoffs/${id}.json`, formatErrors(result.errors));
      continue;
    }
    if (handoff.id !== id) add(`handoffs/${id}.json`, `id "${handoff.id}" should match file name "${id}"`);
    if (handoff.taskId !== task.id) add(`handoffs/${id}.json`, `taskId "${handoff.taskId}" does not match "${task.id}"`);
    checkActor(`handoffs/${id}.json`, 'from', handoff.from);
    checkActor(`handoffs/${id}.json`, 'to', handoff.to);
    for (const ref of handoff.artifactRefs) {
      if (!allArtifactIds.has(ref)) add(`handoffs/${id}.json`, `artifactRefs references unknown artifact "${ref}"`);
    }
  }
  for (const id of task.handoffIds) {
    if (!handoffMap.has(id)) add('task.json', `handoffIds references missing handoff "${id}"`);
  }
  for (const id of handoffMap.keys()) {
    if (!task.handoffIds.includes(id)) add('task.json', `handoff file "${id}" is not listed in handoffIds`);
  }

  let pendingApprovals = 0;
  const validApprovals = [];
  for (const [id, approval] of approvalMap) {
    const result = validate(schemas.approval, approval);
    if (!result.valid) {
      add(`approvals/${id}.json`, formatErrors(result.errors));
      continue;
    }
    if (approval.id !== id) add(`approvals/${id}.json`, `id "${approval.id}" should match file name "${id}"`);
    if (approval.taskId !== task.id) add(`approvals/${id}.json`, `taskId "${approval.taskId}" does not match "${task.id}"`);
    checkActor(`approvals/${id}.json`, 'requestedBy', approval.requestedBy);
    if (!actionTypes.has(approval.actionType)) {
      add(`approvals/${id}.json`, `unknown actionType "${approval.actionType}"`);
    }
    if (approval.status === 'approved' || approval.status === 'rejected') {
      if (!approval.approver) add(`approvals/${id}.json`, `status ${approval.status} requires approver`);
      if (!approval.decidedAt) add(`approvals/${id}.json`, `status ${approval.status} requires decidedAt`);
      if (!approval.decisionScope || !approval.decisionScope.trim()) {
        add(`approvals/${id}.json`, `status ${approval.status} requires decisionScope`);
      }
      if (!approval.evidence || !approval.evidence.trim()) {
        add(`approvals/${id}.json`, `status ${approval.status} requires evidence`);
      }
      if (approval.approver) {
        if (approval.approver === 'human') {
          add(`approvals/${id}.json`, 'approver must identify a named human, not the generic "human" actor');
        } else if (botIds.has(approval.approver)) {
          add(`approvals/${id}.json`, `approver "${approval.approver}" is a bot role, not a human`);
        } else if (!/^human:\S.*$/.test(approval.approver)) {
          add(`approvals/${id}.json`, `approver "${approval.approver}" must identify a named human as "human:<name>"`);
        }
        if (approval.approver === approval.requestedBy) {
          add(`approvals/${id}.json`, 'approver must be different from requestedBy; bots and requesters cannot self-approve');
        }
      }
    }
    if (approval.status === 'pending') pendingApprovals += 1;
    validApprovals.push(approval);
  }
  for (const id of task.approvalIds) {
    if (!approvalMap.has(id)) add('task.json', `approvalIds references missing approval "${id}"`);
  }
  for (const id of approvalMap.keys()) {
    if (!task.approvalIds.includes(id)) add('task.json', `approval file "${id}" is not listed in approvalIds`);
  }

  if (task.status === 'done') {
    if (pendingApprovals > 0) add('task.json', 'task is done but has pending approvals');
    for (const [id, record] of artifactMap) {
      if (record.meta && !['accepted', 'superseded'].includes(record.meta.status)) {
        add(`artifacts/${id}/meta.json`, `task is done but artifact status is "${record.meta.status}"`);
      }
    }
    if (workflow) {
      const artifactRecords = [...artifactMap.values()].filter((record) => record.meta);
      const missingRequired = [];
      for (const step of workflow.steps.filter((item) => item.required)) {
        for (const type of step.outputs) {
          const accepted = artifactRecords.some((record) => record.meta.type === type && record.meta.status === 'accepted');
          if (!accepted && !missingRequired.includes(type)) missingRequired.push(type);
        }
      }
      if (missingRequired.length) {
        add('task.json', `task is done but workflow "${task.workflow}" has no accepted artifact for required outputs: ${missingRequired.join(', ')}`);
      }
      for (const step of workflow.steps) {
        const stepActive = step.required || step.outputs.some((type) => artifactRecords.some((record) => record.meta.type === type));
        if (!stepActive) continue;
        for (const gate of step.gates ?? []) {
          const requiresApproval = gate.type === 'approval' || gate.type === 'human-decision';
          if (!requiresApproval || !gate.action || gate.when) continue;
          const records = validApprovals.filter((approval) => approval.actionType === gate.action);
          if (!records.some((approval) => approval.status === 'approved')) {
            const found = [...new Set(records.map((approval) => approval.status))].join(', ');
            add(
              'task.json',
              `task is done but required ${gate.type} gate "${gate.action}" on step "${step.id}" has no approved approval${found ? ` (found: ${found})` : ''}`,
            );
          }
        }
      }
      for (const action of task.triggeredGateActions ?? []) {
        if (!conditionalGateActions.has(action)) continue;
        const records = validApprovals.filter((approval) => approval.actionType === action);
        if (!records.some((approval) => approval.status === 'approved')) {
          const found = [...new Set(records.map((approval) => approval.status))].join(', ');
          add(
            'task.json',
            `task is done but triggered conditional gate "${action}" has no approved approval${found ? ` (found: ${found})` : ''}`,
          );
        }
      }
    }
  }
  return issues;
}

export function taskSummary(loaded) {
  return {
    id: loaded.task.id,
    status: loaded.task.status,
    outcome: loaded.task.outcome ?? null,
    artifacts: [...loaded.artifactMap.keys()],
    handoffs: [...loaded.handoffMap.keys()],
    approvals: [...loaded.approvalMap.keys()],
  };
}
