import { byIdentifier } from '../../utils/dom.js';
import { splitDirectedPair, toStringList, toValueList } from '../../utils/typeParser.js';
import { matchesXmlSchemaPattern } from '../../utils/xmlSchemaPattern.js';
import { allowsPairing, type Target, targetById, usesOf } from './pairings.js';

/**
 * Checks of a submitted response against the constraints its interaction
 * declares (see readSubmission).
 */

/** A constraint a submitted response breaks, named by the attribute or rule that declares it */
export interface ConstraintViolation {
  constraint: string;
  message: string;
}

/**
 * An interaction's limits on how many values a response holds, as resolved
 * from its attributes and their QTI 3 defaults. 0 is no limit.
 */
export interface CountLimits {
  min: number;
  max: number;
}

/** The min-choices and max-choices that a response breaks */
export function choiceCountViolations(response: unknown, limits: CountLimits): ConstraintViolation[] {
  return countViolations(responseCount(response), limits, 'min-choices', 'max-choices', 'choice');
}

/** The min-associations and max-associations that a response breaks */
export function associationCountViolations(response: unknown, limits: CountLimits): ConstraintViolation[] {
  return countViolations(responseCount(response), limits, 'min-associations', 'max-associations', 'association');
}

/** How many values a response holds, leaving out NULL ones (see toStringList) */
function responseCount(response: unknown): number {
  return toStringList(response).length;
}

/**
 * The limits a count breaks, each reported by the attribute that declares it
 * (such as min-choices and max-choices)
 */
function countViolations(
  count: number,
  { min, max }: CountLimits,
  minAttribute: string,
  maxAttribute: string,
  noun: string
): ConstraintViolation[] {
  const violations: ConstraintViolation[] = [];

  if (min > 0 && count < min) {
    violations.push({ constraint: minAttribute, message: `Expected at least ${min} ${noun}(s), got ${count}` });
  }

  if (max > 0 && count > max) {
    violations.push({ constraint: maxAttribute, message: `Expected at most ${max} ${noun}(s), got ${count}` });
  }

  return violations;
}

/** A directedPair of a response, parsed, with the text it was submitted as */
interface ParsedPair {
  source: string;
  target: string;
  text: string;
}

/**
 * What a directedPair "source target" response breaks of what the interaction
 * allows: values that aren't a directedPair (not exactly two identifiers,
 * reported as pairing), then uses past a source's match-max or what a target
 * holds, then pairs it doesn't declare or that a match-group excludes
 */
export function pairViolations(sources: Element[], targets: Target[], response: unknown): ConstraintViolation[] {
  const pairs: ParsedPair[] = [];
  const malformed: ConstraintViolation[] = [];
  for (const text of toStringList(response)) {
    const pair = splitDirectedPair(text);
    if (pair) pairs.push({ ...pair, text });
    else malformed.push(unpairedViolation(text));
  }
  return [
    ...malformed,
    ...pairingUseViolations(sources, targets, pairs),
    ...disallowedPairViolations(sources, targets, pairs),
  ];
}

/** A value that doesn't pair a choice with a target (or other noun) of the interaction */
function unpairedViolation(text: string, noun = 'target'): ConstraintViolation {
  return { constraint: 'pairing', message: `"${text.trim()}" doesn't pair a choice with a ${noun} of the interaction` };
}

/**
 * The uses that a response's directedPairs make past what each source and
 * target allows: a source's match-max ("If match-max is 0 there is no
 * restriction", QTI 3 Information Model, SimpleAssociableChoice, GapText and
 * GapImg `match-max`) and what a target holds, such as a gap's one choice.
 * Each is reported as match-max. Duplicate pairs count every time. It gets only
 * well-formed pairs, because pairViolations reports malformed values;
 * identifiers that are neither a source nor a target are still skipped here
 * and reported by disallowedPairViolations.
 */
function pairingUseViolations(sources: Element[], targets: Target[], pairs: ParsedPair[]): ConstraintViolation[] {
  const sourceUses = new Map<string, number>();
  const targetUses = new Map<string, number>();
  for (const { source, target } of pairs) {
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

/**
 * The pairs of a response's directedPairs that the interaction doesn't allow:
 * a source or target that isn't among the ones it declares, or a pairing a
 * match-group excludes (QTI 3 Information Model, SimpleAssociableChoice, Gap,
 * GapText and GapImg `match-group`). Duplicate pairs are reported every time.
 */
function disallowedPairViolations(sources: Element[], targets: Target[], pairs: ParsedPair[]): ConstraintViolation[] {
  return pairs.flatMap(({ source: sourceId, target: targetId, text }) => {
    const [source] = byIdentifier(sources, sourceId);
    const target = targetById(targets, targetId);
    if (!source || !target) {
      // An unknown target has no noun of its own, so it's called a target
      return [unpairedViolation(text, target?.noun.toLowerCase())];
    }
    return allowsPairing(source, target.element)
      ? []
      : [{ constraint: 'match-group', message: `Choice ${sourceId} can't be paired with ${target.noun} ${targetId}` }];
  });
}

/**
 * The strings of a response that its length constraints are checked on: one
 * empty string for NULL, and none for a number. A number's length isn't
 * checked: the data-max-characters and data-min-characters attributes are
 * Cutie's, and the character count of a number is the learner's formatting.
 */
export function textsToCheck(response: unknown): string[] {
  const values = toValueList(response);
  return values.length > 0 ? values.filter((value): value is string => typeof value === 'string') : [''];
}

/** The interaction's pattern-mask, when it has one that a text value doesn't match */
export function patternMaskViolations(interaction: Element, value: string): ConstraintViolation[] {
  const patternMask = interaction.getAttribute('pattern-mask');
  if (!patternMask || matchesXmlSchemaPattern(patternMask, value)) return [];
  return [{ constraint: 'pattern-mask', message: `Value does not match pattern "${patternMask}"` }];
}

/**
 * The pattern-mask violations of a response's texts, one empty string for NULL.
 * The mask applies to the text of any base type ("the candidate's response must
 * match in order to be considered valid", QTI 3 Information Model §5.162.5,
 * §5.48.4), so a number is checked on the text it was submitted as. A number
 * submitted as a JSON number has no text, so it's checked on its canonical
 * lexical text: a rule that doesn't depend on how a host would have written it.
 */
export function patternMaskViolationsOfTexts(interaction: Element, response: unknown, texts: string[]): ConstraintViolation[] {
  const toCheck = toValueList(response).length > 0 ? texts : [''];
  return toCheck.flatMap((text) => patternMaskViolations(interaction, text));
}
