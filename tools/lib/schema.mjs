// Small, dependency-free JSON Schema validator for the closed subset used by
// this repository. It deliberately supports only the keywords listed below;
// unsupported keywords are ignored so schemas stay simple and reviewable.

const TYPE_CHECKS = {
  object: (value) => value !== null && typeof value === 'object' && !Array.isArray(value),
  array: (value) => Array.isArray(value),
  string: (value) => typeof value === 'string',
  integer: (value) => Number.isInteger(value),
  number: (value) => typeof value === 'number' && Number.isFinite(value),
  boolean: (value) => typeof value === 'boolean',
  null: (value) => value === null,
};

function isValidDateTime(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(?:Z|[+-](\d{2}):(\d{2}))$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6]);
  if (month < 1 || month > 12 || hour > 23 || minute > 59 || second > 59) return false;
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const daysInMonth = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (day < 1 || day > daysInMonth[month - 1]) return false;
  if (match[7] !== undefined && (Number(match[7]) > 23 || Number(match[8]) > 59)) return false;
  return !Number.isNaN(Date.parse(value));
}

const FORMAT_CHECKS = {
  'date-time': isValidDateTime,
  uri: (value) => {
    try {
      const url = new URL(value);
      return Boolean(url.protocol);
    } catch {
      return false;
    }
  },
};

function deepEqual(left, right) {
  return JSON.stringify(left) === JSON.stringify(right);
}

function resolvePointer(root, ref) {
  if (!ref.startsWith('#/')) {
    throw new Error(`Only local JSON pointers are supported, got: ${ref}`);
  }
  return ref
    .slice(2)
    .split('/')
    .map((part) => part.replaceAll('~1', '/').replaceAll('~0', '~'))
    .reduce((node, part) => {
      if (node === undefined || node === null) return undefined;
      return node[part];
    }, root);
}

function collectErrors(schema, data, root, path, errors) {
  if (schema === true) return;
  if (schema === false) {
    errors.push({ path, message: 'value is not allowed' });
    return;
  }
  if (typeof schema !== 'object' || schema === null) {
    throw new Error(`Invalid schema at ${path}`);
  }

  if (schema.$ref) {
    const target = resolvePointer(root, schema.$ref);
    if (target === undefined) {
      throw new Error(`Unresolved $ref: ${schema.$ref}`);
    }
    collectErrors(target, data, root, path, errors);
    return;
  }

  if (schema.type !== undefined) {
    const types = Array.isArray(schema.type) ? schema.type : [schema.type];
    const ok = types.some((type) => {
      const check = TYPE_CHECKS[type];
      if (!check) throw new Error(`Unsupported type in schema: ${type}`);
      return check(data);
    });
    if (!ok) {
      errors.push({ path, message: `expected type ${types.join(' or ')}` });
      return;
    }
  }

  if (schema.const !== undefined && !deepEqual(data, schema.const)) {
    errors.push({ path, message: `must equal ${JSON.stringify(schema.const)}` });
  }

  if (schema.enum !== undefined && !schema.enum.some((entry) => deepEqual(data, entry))) {
    errors.push({ path, message: `must be one of ${schema.enum.map((v) => JSON.stringify(v)).join(', ')}` });
  }

  if (typeof data === 'string') {
    if (schema.minLength !== undefined && data.length < schema.minLength) {
      errors.push({ path, message: `must be at least ${schema.minLength} characters` });
    }
    if (schema.maxLength !== undefined && data.length > schema.maxLength) {
      errors.push({ path, message: `must be at most ${schema.maxLength} characters` });
    }
    if (schema.pattern !== undefined && !new RegExp(schema.pattern).test(data)) {
      errors.push({ path, message: `must match pattern ${schema.pattern}` });
    }
    if (schema.format !== undefined) {
      const check = FORMAT_CHECKS[schema.format];
      if (!check) throw new Error(`Unsupported format in schema: ${schema.format}`);
      if (!check(data)) errors.push({ path, message: `must be a valid ${schema.format}` });
    }
  }

  if (typeof data === 'number') {
    if (schema.minimum !== undefined && data < schema.minimum) {
      errors.push({ path, message: `must be >= ${schema.minimum}` });
    }
    if (schema.maximum !== undefined && data > schema.maximum) {
      errors.push({ path, message: `must be <= ${schema.maximum}` });
    }
  }

  if (Array.isArray(data)) {
    if (schema.minItems !== undefined && data.length < schema.minItems) {
      errors.push({ path, message: `must contain at least ${schema.minItems} items` });
    }
    if (schema.maxItems !== undefined && data.length > schema.maxItems) {
      errors.push({ path, message: `must contain at most ${schema.maxItems} items` });
    }
    if (schema.uniqueItems && new Set(data.map((item) => JSON.stringify(item))).size !== data.length) {
      errors.push({ path, message: 'must contain unique items' });
    }
    if (schema.items !== undefined) {
      data.forEach((item, index) => collectErrors(schema.items, item, root, `${path}[${index}]`, errors));
    }
  }

  if (TYPE_CHECKS.object(data)) {
    if (schema.minProperties !== undefined && Object.keys(data).length < schema.minProperties) {
      errors.push({ path, message: `must contain at least ${schema.minProperties} properties` });
    }
    if (schema.required !== undefined) {
      for (const key of schema.required) {
        if (!Object.hasOwn(data, key)) {
          errors.push({ path, message: `missing required property "${key}"` });
        }
      }
    }
    const properties = schema.properties ?? {};
    for (const [key, value] of Object.entries(data)) {
      if (Object.hasOwn(properties, key)) {
        collectErrors(properties[key], value, root, `${path}.${key}`, errors);
      } else if (schema.additionalProperties === false) {
        errors.push({ path, message: `unknown property "${key}"` });
      } else if (typeof schema.additionalProperties === 'object' && schema.additionalProperties !== null) {
        collectErrors(schema.additionalProperties, value, root, `${path}.${key}`, errors);
      }
    }
  }

  if (schema.allOf !== undefined) {
    for (const subSchema of schema.allOf) {
      collectErrors(subSchema, data, root, path, errors);
    }
  }

  if (schema.anyOf !== undefined) {
    const matched = schema.anyOf.some((subSchema) => validateSchema(subSchema, data, root).length === 0);
    if (!matched) errors.push({ path, message: 'must match at least one allowed schema' });
  }

  if (schema.oneOf !== undefined) {
    const matches = schema.oneOf.filter((subSchema) => validateSchema(subSchema, data, root).length === 0).length;
    if (matches !== 1) errors.push({ path, message: `must match exactly one allowed schema (matched ${matches})` });
  }

  if (schema.not !== undefined && validateSchema(schema.not, data, root).length === 0) {
    errors.push({ path, message: 'must not match the disallowed schema' });
  }
}

function validateSchema(schema, data, root) {
  const errors = [];
  collectErrors(schema, data, root, '$', errors);
  return errors;
}

/**
 * Validate data against a schema.
 * @returns {{valid: boolean, errors: Array<{path: string, message: string}>}}
 */
export function validate(schema, data) {
  const errors = validateSchema(schema, data, schema);
  return { valid: errors.length === 0, errors };
}

export function assertValid(schema, data, label = 'value') {
  const result = validate(schema, data);
  if (!result.valid) {
    const details = result.errors.map((error) => `${error.path}: ${error.message}`).join('; ');
    throw new Error(`${label} failed schema validation: ${details}`);
  }
  return data;
}

export function formatErrors(errors) {
  return errors.map((error) => `${error.path}: ${error.message}`).join('\n');
}
