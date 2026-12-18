// Strict frontmatter parser for the small YAML subset used by generated
// SKILL.md files: `key: value` where value is JSON (quoted string, boolean,
// number) or a plain string. This avoids a YAML dependency and rejects
// surprises instead of guessing.

export function parseFrontmatter(markdown) {
  if (!markdown.startsWith('---\n')) {
    throw new Error('frontmatter must start on the first line with ---');
  }
  const end = markdown.indexOf('\n---\n', 4);
  if (end === -1) {
    throw new Error('frontmatter closing --- was not found');
  }
  const raw = markdown.slice(4, end);
  const data = {};
  for (const line of raw.split('\n')) {
    if (line.trim() === '') continue;
    const match = /^([a-zA-Z0-9_-]+):\s*(.*)$/.exec(line);
    if (!match) {
      throw new Error(`unsupported frontmatter line: ${line}`);
    }
    const [, key, value] = match;
    if (Object.hasOwn(data, key)) {
      throw new Error(`duplicate frontmatter key: ${key}`);
    }
    if (value === '') {
      throw new Error(`empty frontmatter value for: ${key}`);
    }
    if (
      value.startsWith('"') ||
      value.startsWith('[') ||
      value.startsWith('{') ||
      ['true', 'false', 'null'].includes(value) ||
      /^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(value)
    ) {
      try {
        data[key] = JSON.parse(value);
      } catch (error) {
        throw new Error(`frontmatter value for ${key} is not valid JSON: ${error.message}`);
      }
    } else {
      data[key] = value;
    }
  }
  const body = markdown.slice(end + 5);
  return { data, body };
}

export function renderFrontmatter(data) {
  const lines = Object.entries(data).map(([key, value]) => {
    if (typeof value === 'string' && /^[a-zA-Z0-9._/-]+$/.test(value) && !/^(?:true|false|null|-?(?:0|[1-9]\d*)(?:\.\d+)?)$/.test(value)) {
      return `${key}: ${value}`;
    }
    return `${key}: ${JSON.stringify(value)}`;
  });
  return `---\n${lines.join('\n')}\n---\n`;
}
