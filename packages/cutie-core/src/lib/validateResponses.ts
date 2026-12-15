import type { ResponseData } from '../types.js';
import { isNullValue, isPlainObject } from '../utils/nullValue.js';
import { isNCName } from '../utils/typeParser.js';
import { interactionsIn } from './interactions/index.js';
import { getResponseCardinality, getResponseDeclaration } from './responseDeclarations.js';

interface ValidationError {
  responseIdentifier: string;
  constraint: string;
  message: string;
}

/**
 * Thrown when a submission doesn't fit the item: a key that names no declared
 * response, a value whose shape doesn't fit its declared cardinality, or a
 * value that breaks its interaction's constraints. It's thrown before any
 * processing, so the attempt state is unchanged.
 *
 * A client should prevent all of these before submitting, so it usually means a
 * client bug, an interaction the client doesn't fully support, an invalid item,
 * a host-built response or a tampered request.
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
    if (!getResponseDeclaration(itemDoc, responseIdentifier)) {
      errors.push({ responseIdentifier, constraint: 'shape', message: 'names no declared response' });
      continue;
    }

    if (isNullValue(value)) continue;

    const cardinality = getResponseCardinality(itemDoc, responseIdentifier);
    if (!fitsCardinality(value, cardinality)) {
      errors.push({ responseIdentifier, constraint: 'shape', message: `Expected a value of ${cardinality} cardinality` });
    }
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
