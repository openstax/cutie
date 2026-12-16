/**
 * Test helpers that let specs give plain values (text, numbers,
 * booleans, and arrays for containers) where core takes typed ones.
 */

import { type AttemptResult, type AttemptState, type ProcessingOptions, type ResponseData, submitResponse } from '../index.js';
import { getResponseDeclaration } from '../lib/responseDeclarations.js';
import { getVariableType } from '../lib/variableTypes.js';
import { parseQtiDocument } from '../utils/dom.js';
import { parseLexical } from '../utils/typeParser.js';
import { encodeValue } from '../utils/typedValue.js';

/** Plain values as the typed responses a client sends. Text stands for a value of any base type. */
export function typedResponses(itemDoc: Document, values: Record<string, unknown>): ResponseData {
  return Object.fromEntries(Object.entries(values).map(([identifier, value]) => {
    // A value for an undeclared response is sent as the text it is
    if (!getResponseDeclaration(itemDoc, identifier)) return [identifier, encodeValue(String(value), { cardinality: 'single', baseType: 'string' })];
    const type = getVariableType(itemDoc, identifier);
    const parse = (member: unknown) => (typeof member === 'string' && member !== ''
      ? parseLexical(member, type.baseType ?? '') ?? member
      : member);
    return [identifier, encodeValue(Array.isArray(value) ? value.map(parse) : parse(value), type)];
  }));
}

/** submitResponse, with plain values */
export async function submitValues(
  values: Record<string, unknown>,
  state: AttemptState,
  itemXml: string,
  processing?: ProcessingOptions
): Promise<AttemptResult> {
  return submitResponse(typedResponses(parseQtiDocument(itemXml), values), state, itemXml, processing);
}
