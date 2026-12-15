/* spell-checker: ignore multiset */
/**
 * Whether two floats are the same value, counting NaN as the same as NaN (and 0
 * as -0). deepEqual deliberately differs on NaN: malformed authored text is also
 * stored as NaN, so treating NaN as equal there would let a submitted NaN match
 * a broken answer key.
 */
export function sameFloat(a: number, b: number): boolean {
  return a === b || (Number.isNaN(a) && Number.isNaN(b));
}

/**
 * Deep equality check for comparing values
 */
export function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;

  if (a === null || b === null) return a === b;
  if (a === undefined || b === undefined) return a === b;

  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (!deepEqual(a[i], b[i])) return false;
    }
    return true;
  }

  if (typeof a === 'object' && typeof b === 'object') {
    const aKeys = Object.keys(a as object);
    const bKeys = Object.keys(b as object);

    if (aKeys.length !== bKeys.length) return false;

    for (const key of aKeys) {
      if (!deepEqual((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key])) {
        return false;
      }
    }

    return true;
  }

  return false;
}

/**
 * Whether an unordered container has all the given values, counting repeats:
 * each value needs a member of its own
 */
export function multisetContains(container: unknown[], values: unknown[]): boolean {
  if (values.length > container.length) return false;

  const unmatched = [...container];
  for (const value of values) {
    const index = unmatched.findIndex((member) => deepEqual(value, member));
    if (index === -1) return false;
    unmatched.splice(index, 1);
  }
  return true;
}

/**
 * Deep equality check for unordered containers (multiple cardinality)
 * Treats arrays as sets where order doesn't matter
 */
export function deepEqualUnordered(a: unknown, b: unknown): boolean {
  if (a === b) return true;

  if (a === null || b === null) return a === b;
  if (a === undefined || b === undefined) return a === b;

  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && multisetContains(b, a);
  }

  if (typeof a === 'object' && typeof b === 'object') {
    const aKeys = Object.keys(a as object);
    const bKeys = Object.keys(b as object);

    if (aKeys.length !== bKeys.length) return false;

    for (const key of aKeys) {
      if (!deepEqual((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key])) {
        return false;
      }
    }

    return true;
  }

  return false;
}
