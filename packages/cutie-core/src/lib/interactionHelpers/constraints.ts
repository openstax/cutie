/**
 * Checks of a submitted response against the constraints its interaction
 * declares (see validateSubmission).
 */

/** A constraint a submitted response breaks, named by the attribute that declares it */
export interface ConstraintViolation {
  constraint: string;
  message: string;
}

/** The interaction's min-choices and max-choices that a response breaks */
export function choiceCountViolations(interaction: Element, response: unknown): ConstraintViolation[] {
  return countViolations(interaction, responseCount(response), 'min-choices', 'max-choices', 'choice');
}

/** The interaction's min-associations and max-associations that a response breaks */
export function associationCountViolations(interaction: Element, response: unknown): ConstraintViolation[] {
  return countViolations(interaction, responseCount(response), 'min-associations', 'max-associations', 'association');
}

/** How many values a response holds: none for null, one for a single value */
function responseCount(response: unknown): number {
  if (response == null) return 0;
  if (Array.isArray(response)) return response.length;
  return 1;
}

/**
 * The limits on how many values a response holds, read from the
 * interaction's min and max attributes (such as min-choices and max-choices),
 * that a count breaks. A limit that isn't a positive integer is no limit.
 */
function countViolations(
  interaction: Element,
  count: number,
  minAttribute: string,
  maxAttribute: string,
  noun: string
): ConstraintViolation[] {
  const violations: ConstraintViolation[] = [];

  const min = parseInt(interaction.getAttribute(minAttribute) ?? '', 10);
  if (!isNaN(min) && min > 0 && count < min) {
    violations.push({ constraint: minAttribute, message: `Expected at least ${min} ${noun}(s), got ${count}` });
  }

  const max = parseInt(interaction.getAttribute(maxAttribute) ?? '', 10);
  if (!isNaN(max) && max > 0 && count > max) {
    violations.push({ constraint: maxAttribute, message: `Expected at most ${max} ${noun}(s), got ${count}` });
  }

  return violations;
}

/**
 * The interaction's pattern-mask, when it has one that a text value doesn't
 * match. QTI 3 takes the pattern from XML Schema regular expressions, which
 * match the whole value (XML Schema Part 2, Appendix F), so the pattern is
 * anchored at both ends.
 */
export function patternMaskViolations(interaction: Element, value: string): ConstraintViolation[] {
  const patternMask = interaction.getAttribute('pattern-mask');
  if (!patternMask || new RegExp(`^(?:${patternMask})$`).test(value)) return [];
  return [{ constraint: 'pattern-mask', message: `Value does not match pattern "${patternMask}"` }];
}
