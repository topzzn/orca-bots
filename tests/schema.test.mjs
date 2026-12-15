import test from 'node:test';
import assert from 'node:assert/strict';
import { validate, assertValid, formatErrors } from '../tools/lib/schema.mjs';
import { parseFrontmatter, renderFrontmatter } from '../tools/lib/frontmatter.mjs';

const schema = {
  type: 'object',
  additionalProperties: false,
  required: ['id', 'kind', 'createdAt', 'items'],
  properties: {
    id: { type: 'string', pattern: '^[a-z]+$' },
    kind: { enum: ['a', 'b'] },
    count: { type: 'integer', minimum: 0, maximum: 10 },
    createdAt: { type: 'string', format: 'date-time' },
    items: { type: 'array', minItems: 1, uniqueItems: true, items: { $ref: '#/$defs/item' } },
  },
  $defs: {
    item: {
      oneOf: [
        { type: 'object', required: ['text'], additionalProperties: false, properties: { text: { type: 'string', minLength: 2 } } },
        { type: 'object', required: ['n'], additionalProperties: false, properties: { n: { type: 'number' } } },
      ],
    },
  },
};

test('validates a valid nested object with refs and oneOf', () => {
  const result = validate(schema, {
    id: 'abc',
    kind: 'a',
    count: 2,
    createdAt: '2026-12-15T12:00:00Z',
    items: [{ text: 'ok' }, { n: 3 }],
  });
  assert.equal(result.valid, true, formatErrors(result.errors));
});

test('reports required, unknown, enum, pattern and unique violations', () => {
  const result = validate(schema, {
    id: 'Bad-ID',
    kind: 'c',
    count: 11,
    items: [{ text: 'ok' }, { text: 'ok' }],
    extra: true,
  });
  assert.equal(result.valid, false);
  const messages = result.errors.map((error) => `${error.path}: ${error.message}`).join('\n');
  assert.match(messages, /missing required property "createdAt"/);
  assert.match(messages, /unknown property "extra"/);
  assert.match(messages, /must match pattern/);
  assert.match(messages, /must be one of/);
  assert.match(messages, /must be <= 10/);
  assert.match(messages, /must contain unique items/);
});

test('oneOf rejects no match and accepts exactly one', () => {
  const base = { id: 'a', kind: 'b', createdAt: '2026-12-15T12:00:00Z' };
  assert.equal(validate(schema, { ...base, items: [{ text: 'ok' }, { other: 1 }] }).valid, false);
  assert.equal(validate(schema, { ...base, items: [{ text: 'ok' }] }).valid, true);
});

test('date-time and uri format checks work', () => {
  const dateSchema = { type: 'string', format: 'date-time' };
  assert.equal(validate(dateSchema, '2026-12-15T12:00:00Z').valid, true);
  assert.equal(validate(dateSchema, 'not-a-date').valid, false);
  const uriSchema = { type: 'string', format: 'uri' };
  assert.equal(validate(uriSchema, 'https://example.com/x').valid, true);
  assert.equal(validate(uriSchema, 'not a uri').valid, false);
});

test('assertValid throws with path details', () => {
  assert.throws(() => assertValid(schema, { id: 'abc' }, 'test object'), /test object failed schema validation/);
});

test('frontmatter roundtrip preserves typed values', () => {
  const data = { name: 'bot-id', description: 'A description with "quotes" and: colons', count: 3, enabled: true };
  const markdown = `${renderFrontmatter(data)}# Body\n`;
  const parsed = parseFrontmatter(markdown);
  assert.deepEqual(parsed.data, data);
  assert.equal(parsed.body, '# Body\n');
});

test('frontmatter rejects malformed lines and duplicate keys', () => {
  assert.throws(() => parseFrontmatter('---\nnot a key value\n---\n'), /unsupported frontmatter line/);
  assert.throws(() => parseFrontmatter('---\nname: a\nname: b\n---\n'), /duplicate frontmatter key/);
  assert.throws(() => parseFrontmatter('no frontmatter'), /frontmatter must start/);
});
