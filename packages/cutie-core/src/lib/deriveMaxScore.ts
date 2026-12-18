import { elementPath } from '../utils/elementPath.js';
import { finiteNumber, parseFloatLexical, requireFinite } from '../utils/typeParser.js';
import { readValueContainer } from '../utils/valueContainer.js';
import { findInteraction } from './interactions/index.js';
import {
  getAreaMapping,
  getBestAreaMappedValue,
  getBestMappedValue,
  getMaxChoiceMappedValue,
  getMaxSelectedAreasMappedValue,
  getOutcomeDeclaration,
  getResponseCardinality,
  getResponseMapping,
} from './responseDeclarations.js';
import { standardTemplate } from './standardTemplates.js';
import { getVariableType } from './variableTypes.js';

/**
 * The item's maximum score: its MAXSCORE, else the `normal-maximum` of its
 * SCORE declaration, else what its standard response processing template can
 * score (see templateMaxScore). Inline response processing is never read for
 * it, so an item with neither a declaration nor a template has no known maximum.
 *
 * @param itemDoc The QTI assessment item document
 * @param variables The current variable state, which holds MAXSCORE
 * @returns The maximum score, or null when it isn't known
 * @throws When MAXSCORE isn't a finite number, or `normal-maximum` isn't valid
 *   (see checkDeclaredMaximum)
 */
export function deriveMaxScore(
  itemDoc: Document,
  variables: Record<string, unknown>
): number | null {
  const maxScore = variables['MAXSCORE'];
  if (typeof maxScore === 'number') {
    return requireFinite(maxScore, 'MAXSCORE');
  }

  return readNormalMaximum(getOutcomeDeclaration(itemDoc, 'SCORE')) ?? templateMaxScore(itemDoc);
}

/**
 * The most an item's standard response processing template can score (see
 * standardTemplate): 1 for match_correct, the most RESPONSE's qti-mapping can
 * award for map_response, and the most its qti-area-mapping can award for
 * map_response_point. Null without a template, whatever the item's inline
 * rules, and when that most isn't known.
 */
function templateMaxScore(itemDoc: Document): number | null {
  switch (standardTemplate(itemDoc)) {
    case 'match_correct':
      return 1;
    case 'map_response':
      return inferResponseMaxScore(itemDoc, 'RESPONSE', 'mapping');
    case 'map_response_point':
      return inferResponseMaxScore(itemDoc, 'RESPONSE', 'areaMapping');
    default:
      return null;
  }
}

/**
 * Checks the maximum an item declares, so an invalid one throws as the attempt
 * begins: a `normal-maximum` on any outcome must be a positive number (QTI 3
 * Information Model §4.5.7), and MAXSCORE must be a single number ("MAXSCORE
 * MUST be a float", §2.2.2.3; an integer is accepted) whose default, if it has
 * one, is finite. An item that declares neither is fine.
 */
export function checkDeclaredMaximum(itemDoc: Document): void {
  for (const declaration of Array.from(itemDoc.getElementsByTagName('qti-outcome-declaration'))) {
    readNormalMaximum(declaration);
  }

  const maxScore = getOutcomeDeclaration(itemDoc, 'MAXSCORE');
  if (!maxScore) return;
  const { cardinality, baseType } = getVariableType(itemDoc, 'MAXSCORE');
  if (cardinality !== 'single' || (baseType !== 'float' && baseType !== 'integer')) {
    throw new Error(`MAXSCORE must be a single float or integer, but is declared ${cardinality} ${baseType} (${elementPath(maxScore)})`);
  }
  const value = readValueContainer(maxScore, 'qti-default-value');
  if (typeof value === 'number') requireFinite(value, 'MAXSCORE');
}

/**
 * An outcome declaration's `normal-maximum`, or null when it has none
 *
 * @throws When it is present but isn't a positive finite number: QTI 3 types it
 *   NonNegativeDouble, which allows 0, but describes it as "a positive value"
 *   (Information Model §4.5.7), and no maximum that isn't finite is used
 */
function readNormalMaximum(declaration: Element | null): number | null {
  if (!declaration?.hasAttribute('normal-maximum')) return null;
  const text = declaration.getAttribute('normal-maximum') ?? '';
  const value = parseFloatLexical(text);
  if (value === null || !Number.isFinite(value) || value <= 0) {
    throw new Error(`normal-maximum must be a positive number, got "${text}" (${elementPath(declaration)} ${declaration.getAttribute('identifier')})`);
  }
  return value;
}

/**
 * The most one response's mapping (qti-mapping or qti-area-mapping) can award,
 * which isn't the item's maximum score (see deriveMaxScore). Single cardinality
 * takes the best entry. Multiple and ordered responses are only inferred where
 * the interaction limits how many values count, by its max-choices (its
 * maxChoices hook): a selection of that many of its identifiers (its selectable
 * hook), or of that many points. For other interactions how mapped values
 * combine depends on the interaction (gaps, match-max, ...), so the result is
 * null. So is one that isn't finite, from a mapped value that is INF or isn't a
 * number.
 *
 * Identifier attributes are read as written; pass a document from
 * `parseQtiDocument` (as core's entry points do).
 *
 * @param itemDoc The QTI assessment item document
 * @param identifier The response identifier
 * @param kind Read only this kind of mapping; without it, the qti-mapping,
 *   else the qti-area-mapping
 * @returns The inferred maximum, or null if it cannot be determined
 */
export function inferResponseMaxScore(
  itemDoc: Document,
  identifier: string,
  kind?: 'mapping' | 'areaMapping'
): number | null {
  const isSingle = getResponseCardinality(itemDoc, identifier) === 'single';

  const mapping = kind === 'areaMapping' ? null : getResponseMapping(itemDoc, identifier);
  if (mapping) {
    if (mapping.entries.length === 0) return null;
    if (isSingle) return finiteNumber(getBestMappedValue(mapping));

    // A response selecting up to max-choices of a fixed set of identifiers
    const bound = findInteraction(itemDoc, identifier);
    const selectable = bound?.hooks.selectable;
    const maxChoices = bound?.hooks.maxChoices;
    if (!bound || !selectable || !maxChoices) return null;
    return finiteNumber(getMaxChoiceMappedValue(mapping, selectable(bound.interaction), maxChoices(bound.interaction)));
  }

  const areaMapping = kind === 'mapping' ? null : getAreaMapping(itemDoc, identifier);
  if (areaMapping) {
    if (areaMapping.entries.length === 0) return null;
    if (isSingle) return finiteNumber(getBestAreaMappedValue(areaMapping));

    // A response selecting up to max-choices points
    const bound = findInteraction(itemDoc, identifier);
    const maxChoices = bound?.hooks.maxChoices;
    return bound && maxChoices ? finiteNumber(getMaxSelectedAreasMappedValue(areaMapping, maxChoices(bound.interaction))) : null;
  }

  return null;
}
