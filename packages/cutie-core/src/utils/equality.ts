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

/** Whether two values are equal */
export type Equals = (a: unknown, b: unknown) => boolean;

/**
 * Whether an unordered container has all the given values, counting repeats:
 * each value needs a member of its own. Each value takes the first free member
 * equal to it, so equals must be an equivalence on the values it meets:
 * otherwise a value could take the only member that another one equals.
 */
export function multisetContains(container: unknown[], values: unknown[], equals: Equals = deepEqual): boolean {
  if (values.length > container.length) return false;

  const unmatched = [...container];
  for (const value of values) {
    const index = unmatched.findIndex((member) => equals(value, member));
    if (index === -1) return false;
    unmatched.splice(index, 1);
  }
  return true;
}

/**
 * Whether two values of a cardinality are equal, with equals comparing single
 * values and the members of containers. Multiple containers are equal whatever
 * their order, counting repeats, and ordered ones only in the same order (QTI 3
 * Information Model §8.16).
 *
 * Two rules are Cutie's own: containers of an unknown cardinality are compared
 * in order, and a container never equals a single value. The spec requires
 * qti-match's operands to have the same cardinality (§2.11.3.28), and
 * operandsCardinality throws for the mismatches it can tell.
 */
export function valuesEqual(
  a: unknown,
  b: unknown,
  cardinality: string | undefined,
  equals: Equals = deepEqual
): boolean {
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    return cardinality === 'multiple'
      ? multisetContains(b, a, equals)
      : a.every((member, index) => equals(member, b[index]));
  }
  if (Array.isArray(a) || Array.isArray(b)) return false;
  return equals(a, b);
}
