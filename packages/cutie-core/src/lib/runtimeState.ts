import type { AttemptState, TypedValue } from '../types.js';
import { decodeValue, encodeValue } from '../utils/typedValue.js';
import { getVariableType } from './variableTypes.js';

type VariableFields = 'variables' | 'correctResponses' | 'defaultValues';

type StateHolding<Value> = Omit<AttemptState, VariableFields> & {
  variables: Record<string, Value>;
  correctResponses?: Record<string, Value>;
  defaultValues?: Record<string, Value>;
};

/**
 * An attempt's state as core works on it, with its variables in plain form (see
 * typedValue.ts). Hosts hold an AttemptState, in typed form.
 */
export type RuntimeState = StateHolding<unknown>;

/**
 * The state for a host to hold. Throws when it has a variable the item doesn't
 * declare, or one holding something that can't be a value of its declared type,
 * which a processing rule can set: "floating point values can not be assigned
 * to integer variables", for example (QTI 3 Information Model §6.39.4). It
 * doesn't catch everything: an integer in a float variable passes, as does a
 * value of a type that shares a plain form with the declared one, such as a pair
 * in a directedPair variable.
 */
export function encodeState(itemDoc: Document, state: RuntimeState): AttemptState {
  return convertState(state, (value, identifier): TypedValue => {
    const type = getVariableType(itemDoc, identifier);
    const typed = encodeValue(value, type);
    decodeValue(typed, type);
    return typed;
  });
}

/** The state core works on, from the one a host held. Throws when it doesn't fit the item. */
export function decodeState(itemDoc: Document, state: AttemptState): RuntimeState {
  return convertState(state, (value, identifier) => decodeValue(value, getVariableType(itemDoc, identifier)));
}

function convertState<From, To>(
  state: StateHolding<From>,
  convert: (value: From, identifier: string) => To
): StateHolding<To> {
  const { variables, correctResponses, defaultValues, ...rest } = state;
  return {
    ...rest,
    variables: convertValues(variables, convert),
    ...(correctResponses && { correctResponses: convertValues(correctResponses, convert) }),
    ...(defaultValues && { defaultValues: convertValues(defaultValues, convert) }),
  };
}

/** Converts each variable's value. One with no value yet stays absent: NULL means something else. */
function convertValues<From, To>(
  values: Record<string, From>,
  convert: (value: From, identifier: string) => To
): Record<string, To> {
  const converted: [string, To][] = [];
  for (const [identifier, value] of Object.entries(values)) {
    if (value === undefined) continue;
    try {
      converted.push([identifier, convert(value, identifier)]);
    } catch (error) {
      throw new Error(`Variable "${identifier}": ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  return Object.fromEntries(converted);
}
