/**
 * Test helpers that let specs give and expect plain values (text, numbers,
 * booleans, and arrays for containers) where core takes and returns typed ones.
 */

import { type AttemptResult, type AttemptState, type ProcessingOptions, type ResponseData, submitResponse } from '../index.js';
import { getResponseDeclaration } from '../lib/responseDeclarations.js';
import { getVariableType } from '../lib/variableTypes.js';
import type { TypedValue } from '../types.js';
import { parseQtiDocument } from '../utils/dom.js';
import { parseLexical } from '../utils/typeParser.js';
import { decodeValue, encodeValue, type VariableType } from '../utils/typedValue.js';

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

/** The plain values of a state's variables */
export function plainValues(typed: Record<string, TypedValue> = {}): Record<string, unknown> {
  return Object.fromEntries(Object.entries(typed).map(([identifier, value]) => [identifier, decodeValue(value, typeOf(value))]));
}

function typeOf(value: TypedValue): VariableType {
  if ('record' in value) return { cardinality: 'record', baseType: null };
  const [cardinality, content] = 'list' in value ? ['multiple', value.list] : ['single', value.base];
  return { cardinality, baseType: Object.keys(content ?? {})[0] ?? null };
}
