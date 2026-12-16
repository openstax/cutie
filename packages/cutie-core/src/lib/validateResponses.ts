import type { AttemptState, ResponseData } from '../types.js';
import { isNullValue, isPlainObject } from '../utils/nullValue.js';
import { readValueContainer } from '../utils/valueContainer.js';
import { interactionsIn } from './interactions/index.js';
import { getResponseCardinality, getResponseDeclaration } from './responseDeclarations.js';
import { shownItem } from './visibility.js';

interface ValidationError {
  responseIdentifier: string;
  constraint: string;
  message: string;
}

/**
 * Thrown when a submission doesn't fit the item: a key that names no declared
 * response, a value whose shape doesn't fit its declared cardinality, a value
 * that breaks its interaction's constraints, or one given for the response of
 * an interaction that isn't shown (or NULL, clearing it). It's thrown before
 * any processing, so the attempt state is unchanged.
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
 * Validate a response submission against the item as the learner was shown it:
 * each value against its response declaration (see declarationViolations), then
 * against the constraints of its interaction (see each interaction's validate).
 * An interaction that isn't shown is held to no constraints, but takes no
 * response (see hiddenResponseViolations).
 * Throws ResponseValidationError if anything is violated.
 *
 * @param priorState - The state the submission is made to, whose template the
 *   learner answered
 */
export function validateSubmission(submission: ResponseData, itemDoc: Document, priorState: AttemptState): void {
  const shownDoc = shownItem(itemDoc, priorState);
  const errors = declarationViolations(submission, itemDoc);
  // The interactions' checks rely on the declared shape, so a value that
  // doesn't fit its declaration isn't checked any further
  const misfits = new Set(errors.map((error) => error.responseIdentifier));

  for (const { interaction, hooks, responseIdentifier } of interactionsIn(shownDoc)) {
    if (!hooks.validate || misfits.has(responseIdentifier)) continue;

    for (const violation of hooks.validate(interaction, submission[responseIdentifier])) {
      errors.push({ responseIdentifier, ...violation });
    }
  }

  errors.push(...hiddenResponseViolations(submission, itemDoc, shownDoc, priorState.variables));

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
 * The submitted values given for the response of an interaction that isn't
 * shown, even the value it holds, or NULL where it holds one: "When an
 * interaction is contained in a hidden feedback element it must also be hidden.
 * The candidate must not be able to set or update the value of the associated
 * response variables" (QTI 3 Information Model §5.49; §5.52 says the same of
 * inline feedback). Interactions hidden any other way are treated the same.
 * NULL is accepted for a response that holds no value (see heldValue).
 *
 * Core doesn't check the response of an interaction it has no hooks for. A
 * hidden end-attempt interaction couldn't be rejected outright anyway: its
 * response is set to false when the attempt ends another way (§2.4.5).
 */
function hiddenResponseViolations(
  submission: ResponseData,
  itemDoc: Document,
  shownDoc: Document,
  variables: Record<string, unknown>
): ValidationError[] {
  const shown = new Set(interactionsIn(shownDoc).map(({ responseIdentifier }) => responseIdentifier));
  const hidden = new Set(
    interactionsIn(itemDoc)
      .map(({ responseIdentifier }) => responseIdentifier)
      .filter((identifier) => !shown.has(identifier))
  );

  return Object.entries(submission)
    .filter(([identifier, value]) =>
      hidden.has(identifier) && !(isNullValue(value) && isNullValue(heldValue(itemDoc, identifier, variables)))
    )
    .map(([responseIdentifier]) => ({
      responseIdentifier,
      constraint: 'hidden',
      message: 'its interaction is not shown to the learner',
    }));
}

/**
 * The value a response holds: the one in the attempt's variables, or its
 * declared default if nothing has set it yet. One set to NULL holds no value.
 */
function heldValue(itemDoc: Document, identifier: string, variables: Record<string, unknown>): unknown {
  const value = variables[identifier];
  if (value !== undefined) return value;

  const declaration = getResponseDeclaration(itemDoc, identifier);
  return declaration ? readValueContainer(declaration, 'qti-default-value') : undefined;
}

/**
 * Whether a value that isn't NULL has the shape of a cardinality: an array of
 * single values for multiple and ordered, a plain object of single values or
 * nulls for a record, otherwise one single value
 */
function fitsCardinality(value: unknown, cardinality: string): boolean {
  switch (cardinality) {
    case 'multiple':
    case 'ordered':
      return Array.isArray(value) && value.every(isSingleValue);
    case 'record':
      return isPlainObject(value)
        && Object.values(value).every((member) => member === null || isSingleValue(member));
    default:
      return isSingleValue(value);
  }
}

/** Whether a value is one a single response can hold: a string, number or boolean */
function isSingleValue(value: unknown): boolean {
  return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean';
}
