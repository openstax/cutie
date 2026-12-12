import { splitDirectedPair, toStringList } from '../../utils/typeParser.js';
import { matchesXmlSchemaPattern } from '../../utils/xmlSchemaPattern.js';
import { type Target, usesOf } from './pairings.js';
import { readCountLimit } from './selection.js';

/**
 * Checks of a submitted response against the constraints its interaction
 * declares (see validateSubmission).
 */

/** A constraint a submitted response breaks, named by the attribute or rule that declares it */
export interface ConstraintViolation {
  constraint: string;
  message: string;
}

/**
 * The interaction's min-choices and max-choices that a response breaks. The
 * caller resolves max-choices, since its default depends on the interaction.
 */
export function choiceCountViolations(interaction: Element, response: unknown, maxChoices: number): ConstraintViolation[] {
  return countViolations(interaction, responseCount(response), 'min-choices', 'max-choices', maxChoices, 'choice');
}

/**
 * The interaction's min-associations and max-associations that a response
 * breaks. The caller resolves max-associations, since its default depends on
 * the interaction.
 */
export function associationCountViolations(
  interaction: Element,
  response: unknown,
  maxAssociations: number
): ConstraintViolation[] {
  return countViolations(
    interaction, responseCount(response), 'min-associations', 'max-associations', maxAssociations, 'association'
  );
}

/** How many values a response holds, leaving out NULL ones (see toStringList) */
function responseCount(response: unknown): number {
  return toStringList(response).length;
}

/**
 * The limits on how many values a response holds that a count breaks: the
 * resolved max (0 for no limit), and the min read from the interaction's min
 * attribute (such as min-choices), which defaults to 0 for every interaction.
 */
function countViolations(
  interaction: Element,
  count: number,
  minAttribute: string,
  maxAttribute: string,
  max: number,
  noun: string
): ConstraintViolation[] {
  const violations: ConstraintViolation[] = [];

  const min = readCountLimit(interaction, minAttribute, 0);
  if (min > 0 && count < min) {
    violations.push({ constraint: minAttribute, message: `Expected at least ${min} ${noun}(s), got ${count}` });
  }

  if (max > 0 && count > max) {
    violations.push({ constraint: maxAttribute, message: `Expected at most ${max} ${noun}(s), got ${count}` });
  }

  return violations;
}

/**
 * The uses that a response of directedPairs "source target" makes past what
 * each source and target allows: a source's match-max ("If match-max is 0
 * there is no restriction", QTI 3 Information Model, SimpleAssociableChoice,
 * GapText and GapImg `match-max`) and what a target holds, such as a gap's one
 * choice. Each is reported as match-max. Duplicate pairs count every time;
 * identifiers that are neither a source nor a target are skipped.
 */
export function pairingUseViolations(sources: Element[], targets: Target[], response: unknown): ConstraintViolation[] {
  const sourceUses = new Map<string, number>();
  const targetUses = new Map<string, number>();
  for (const value of toStringList(response)) {
    const { source, target } = splitDirectedPair(value);
    sourceUses.set(source, (sourceUses.get(source) ?? 0) + 1);
    targetUses.set(target, (targetUses.get(target) ?? 0) + 1);
  }

  const violations: ConstraintViolation[] = [];
  for (const source of sources) {
    const identifier = source.getAttribute('identifier') ?? '';
    const used = sourceUses.get(identifier) ?? 0;
    const allowed = usesOf(source);
    if (used > allowed) {
      violations.push({ constraint: 'match-max', message: `Choice ${identifier} is used ${used} times, at most ${allowed}` });
    }
  }
  for (const { element, holds, noun } of targets) {
    const identifier = element.getAttribute('identifier') ?? '';
    const held = targetUses.get(identifier) ?? 0;
    if (held > holds) {
      violations.push({ constraint: 'match-max', message: `${noun} ${identifier} holds ${held} choices, at most ${holds}` });
    }
  }
  return violations;
}

/** The interaction's pattern-mask, when it has one that a text value doesn't match */
export function patternMaskViolations(interaction: Element, value: string): ConstraintViolation[] {
  const patternMask = interaction.getAttribute('pattern-mask');
  if (!patternMask || matchesXmlSchemaPattern(patternMask, value)) return [];
  return [{ constraint: 'pattern-mask', message: `Value does not match pattern "${patternMask}"` }];
}
