import type { ResponseData } from '../types.js';
import { isNullValue, isPlainObject } from '../utils/nullValue.js';
import { isNCName } from '../utils/typeParser.js';
import { interactionsIn } from './interactions/index.js';
import { getResponseDeclaration } from './responseDeclarations.js';

interface ValidationError {
  responseIdentifier: string;
  constraint: string;
  message: string;
}

/**
 * Thrown when a submission doesn't fit the item: a key that names no declared
 * response, a value whose shape doesn't fit its declared cardinality, or a
 * value that breaks its interaction's constraints. cutie-client checks the
 * constraints and submits each response in its declared shape, with three
 * exceptions where a learner can trigger this error:
 *
 * - a text-entry or extended-text interaction bound to a record response, which
 *   the client doesn't support: it submits a string.
 * - an extended-text interaction with `min-strings` of 2 or more: the client has
 *   one field.
 * - an invalid item that lets the learner make a response it can't accept, such
 *   as more than one selection or association while the response is single
 *   (`max-choices` or `max-associations` of 0 or above 1).
 *
 * Otherwise it fires for a client bug, a host-built response or a tampered
 * request. It's thrown before any processing, so the attempt state is unchanged.
 *
 * `errors` (responseIdentifier, constraint, message) are diagnostics for
 * logging, not an API for hosts to interpret or show to learners; the
 * `constraint` labels aren't a stable contract.
 */
export class ResponseValidationError extends Error {
  errors: ValidationError[];

  constructor(errors: ValidationError[]) {
    const messages = errors.map((e) => `${e.responseIdentifier}: ${e.message}`);
    super(`Response validation failed: ${messages.join('; ')}`);
    this.name = 'ResponseValidationError';
    this.errors = errors;
  }
}

/**
 * Validate a response submission against the item: each value against its
 * response declaration (see declarationViolations), then against the
 * constraints of its interaction (see each interaction's validate).
 * Throws ResponseValidationError if anything is violated.
 */
export function validateSubmission(submission: ResponseData, itemDoc: Document): void {
  const errors = declarationViolations(submission, itemDoc);
  // The interactions' checks rely on the declared shape, so a value that
  // doesn't fit its declaration isn't checked any further
  const misfits = new Set(errors.map((error) => error.responseIdentifier));

  for (const { interaction, hooks, responseIdentifier } of interactionsIn(itemDoc)) {
    if (!hooks.validate || misfits.has(responseIdentifier)) continue;

    for (const violation of hooks.validate(interaction, submission[responseIdentifier])) {
      errors.push({ responseIdentifier, ...violation });
    }
  }

  if (errors.length > 0) {
    throw new ResponseValidationError(errors);
  }
}

/**
 * What each submitted value breaks of its response declaration: a key has to
 * name a declared response, and a value that isn't NULL has to have the shape
 * of its declared cardinality
 */
function declarationViolations(submission: ResponseData, itemDoc: Document): ValidationError[] {
  const errors: ValidationError[] = [];

  for (const [responseIdentifier, value] of Object.entries(submission)) {
    const declaration = getResponseDeclaration(itemDoc, responseIdentifier);
    if (!declaration) {
      errors.push({ responseIdentifier, constraint: 'shape', message: 'names no declared response' });
      continue;
    }

    if (isNullValue(value)) continue;

    const cardinality = declaration.getAttribute('cardinality') || 'single';
    if (!fitsCardinality(value, cardinality)) {
      errors.push({ responseIdentifier, constraint: 'shape', message: `Expected a value of ${cardinality} cardinality` });
      continue;
    }
    // From here on the value has its declared shape, so its members can be checked
  }

  return errors;
}

/**
 * Whether a value that isn't NULL has the shape of a cardinality: an array of
 * single values for multiple and ordered, a plain object of single values or
 * nulls keyed by NCName for a record, otherwise one single value
 */
function fitsCardinality(value: unknown, cardinality: string): boolean {
  switch (cardinality) {
    case 'multiple':
    case 'ordered':
      return Array.isArray(value) && value.every(isSingleValue);
    case 'record':
      return isPlainObject(value) && Object.entries(value)
        .every(([field, member]) => isNCName(field) && (member === null || isSingleValue(member)));
    default:
      return isSingleValue(value);
  }
}

/** Whether a value is one a single response can hold: a string, number or boolean */
function isSingleValue(value: unknown): boolean {
  return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean';
}
