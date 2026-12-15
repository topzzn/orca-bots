import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { validate, formatErrors } from './schema.mjs';
import { exists, listDirs, listFiles, readJson } from './fs.mjs';

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export async function checkArtifactContent(content, requiredSections) {
  const missing = [];
  for (const section of requiredSections) {
    const heading = new RegExp(`^#{1,6}\\s+${escapeRegExp(section)}\\s*$`, 'm');
    if (!heading.test(content)) missing.push(section);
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

  if (task.strictTriggers?.length && task.profile !== 'strict') {
    add('task.json', `strictTriggers (${task.strictTriggers.join(', ')}) force profile strict, got ${task.profile}`);
  }

  const artifactIds = new Set();
  for (const [id, record] of artifactMap) {
    artifactIds.add(id);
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
    for (const ref of record.meta.inputArtifacts ?? []) {
      if (!task.artifactIds.includes(ref) && !artifactIds.has(ref)) {
        add(`artifacts/${id}/meta.json`, `inputArtifacts references unknown artifact "${ref}"`);
      }
    }
  }
  for (const id of task.artifactIds) {
    if (!artifactMap.has(id)) add('task.json', `artifactIds references missing artifact folder "${id}"`);
  }

  for (const [id, handoff] of handoffMap) {
    const result = validate(schemas.handoff, handoff);
    if (!result.valid) {
      add(`handoffs/${id}.json`, formatErrors(result.errors));
      continue;
    }
    if (handoff.id !== id) add(`handoffs/${id}.json`, `id "${handoff.id}" should match file name "${id}"`);
    if (handoff.taskId !== task.id) add(`handoffs/${id}.json`, `taskId "${handoff.taskId}" does not match "${task.id}"`);
    for (const ref of handoff.artifactRefs) {
      if (!task.artifactIds.includes(ref)) add(`handoffs/${id}.json`, `artifactRefs references unknown artifact "${ref}"`);
    }
  }
  for (const id of task.handoffIds) {
    if (!handoffMap.has(id)) add('task.json', `handoffIds references missing handoff "${id}"`);
  }

  let pendingApprovals = 0;
  for (const [id, approval] of approvalMap) {
    const result = validate(schemas.approval, approval);
    if (!result.valid) {
      add(`approvals/${id}.json`, formatErrors(result.errors));
      continue;
    }
    if (approval.id !== id) add(`approvals/${id}.json`, `id "${approval.id}" should match file name "${id}"`);
    if (approval.taskId !== task.id) add(`approvals/${id}.json`, `taskId "${approval.taskId}" does not match "${task.id}"`);
    if (!actionTypes.has(approval.actionType)) {
      add(`approvals/${id}.json`, `unknown actionType "${approval.actionType}"`);
    }
    if (approval.status === 'approved' || approval.status === 'rejected') {
      if (!approval.approver) add(`approvals/${id}.json`, `status ${approval.status} requires approver`);
      if (!approval.decidedAt) add(`approvals/${id}.json`, `status ${approval.status} requires decidedAt`);
    }
    if (approval.status === 'pending') pendingApprovals += 1;
  }
  for (const id of task.approvalIds) {
    if (!approvalMap.has(id)) add('task.json', `approvalIds references missing approval "${id}"`);
  }

  if (task.status === 'done') {
    if (pendingApprovals > 0) add('task.json', 'task is done but has pending approvals');
    for (const [id, record] of artifactMap) {
      if (record.meta && !['accepted', 'superseded'].includes(record.meta.status)) {
        add(`artifacts/${id}/meta.json`, `task is done but artifact status is "${record.meta.status}"`);
      }
    }
    if (task.outcome && task.outcome !== 'completed') {
      add('task.json', `task status done conflicts with outcome "${task.outcome}"`);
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
