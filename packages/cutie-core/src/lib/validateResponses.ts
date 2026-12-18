import type { ResponseData } from '../types.js';
import { toValueList } from '../utils/typeParser.js';
import { decodeValue, submittedNumberTexts, TypedValueError } from '../utils/typedValue.js';
import { interactionsIn } from './interactions/index.js';
import { getResponseDeclaration } from './responseDeclarations.js';
import type { RuntimeState } from './runtimeState.js';
import { getVariableType } from './variableTypes.js';
import { shownItem } from './visibility.js';

interface ValidationError {
  responseIdentifier: string;
  constraint: string;
  message: string;
}

/**
 * Thrown when a submission doesn't fit the item: a key that names no declared
 * response, a value that doesn't have its declared type, a value
 * that breaks its interaction's constraints, or a key, even a NULL one, for an
 * interaction that isn't shown. It's thrown before any processing, so the
 * attempt state is unchanged.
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
 * Read a response submission, validating it against the item as the learner was
 * shown it: each value against its response declaration (see decodeSubmission), then
 * against the constraints of its interaction (see each interaction's validate).
 * An interaction that isn't shown is held to no constraints, but takes no
 * response (see hiddenResponseViolations).
 * Throws ResponseValidationError if anything is violated.
 *
 * @param priorState - The state the submission is made to, whose template the
 *   learner answered
 * @returns The submitted values in plain form
 */
export function readSubmission(
  submission: ResponseData,
  itemDoc: Document,
  priorState: RuntimeState
): Record<string, unknown> {
  const shownDoc = shownItem(itemDoc, priorState);
  const { responses, errors } = decodeSubmission(submission, itemDoc);
  // The interactions' checks rely on the declared type, so a value that
  // doesn't have it isn't checked any further
  const misfits = new Set(errors.map((error) => error.responseIdentifier));

  for (const { interaction, hooks, responseIdentifier } of interactionsIn(shownDoc)) {
    if (!hooks.validate || misfits.has(responseIdentifier)) continue;

    const response = responses[responseIdentifier];
    const type = getVariableType(itemDoc, responseIdentifier);
    const texts = submittedNumberTexts(submission[responseIdentifier], type)
      ?? toValueList(response).filter((value): value is string => typeof value === 'string');
    for (const violation of hooks.validate(interaction, response, texts)) {
      errors.push({ responseIdentifier, ...violation });
    }
  }

  errors.push(...hiddenResponseViolations(submission, itemDoc, shownDoc));

  if (errors.length > 0) {
    throw new ResponseValidationError(errors);
  }
  return responses;
}

/**
 * The submitted values in plain form (see decodeValue), and what each one that
 * has none breaks: a key has to name a declared response, and its value has to
 * have the response's declared type
 */
function decodeSubmission(
  submission: ResponseData,
  itemDoc: Document
): { responses: Record<string, unknown>; errors: ValidationError[] } {
  const responses: [string, unknown][] = [];
  const errors: ValidationError[] = [];

  for (const [responseIdentifier, value] of Object.entries(submission)) {
    if (!getResponseDeclaration(itemDoc, responseIdentifier)) {
      errors.push({ responseIdentifier, constraint: 'type', message: 'names no declared response' });
      continue;
    }

    try {
      responses.push([responseIdentifier, decodeValue(value, getVariableType(itemDoc, responseIdentifier))]);
    } catch (error) {
      if (!(error instanceof TypedValueError)) throw error;
      errors.push({ responseIdentifier, constraint: 'type', message: error.message });
    }
  }

  return { responses: Object.fromEntries(responses), errors };
}

/**
 * The keys submitted for the response of an interaction that isn't shown: "When
 * an interaction is contained in a hidden feedback element it must also be
 * hidden. The candidate must not be able to set or update the value of the
 * associated response variables" (QTI 3 Information Model §5.49; §5.52 says the
 * same of inline feedback). Interactions hidden any other way are treated the
 * same. The spec doesn't say what a submission may hold for one, so any key is
 * rejected, whatever its value: a client only submits what it was shown.
 *
 * Core doesn't check the response of an interaction it has no hooks for. A
 * hidden end-attempt interaction couldn't be rejected outright anyway: its
 * response is set to false when the attempt ends another way (§2.4.5).
 */
function hiddenResponseViolations(submission: ResponseData, itemDoc: Document, shownDoc: Document): ValidationError[] {
  const shown = new Set(interactionsIn(shownDoc).map(({ responseIdentifier }) => responseIdentifier));
  const hidden = new Set(
    interactionsIn(itemDoc)
      .map(({ responseIdentifier }) => responseIdentifier)
      .filter((identifier) => !shown.has(identifier))
  );

  return Object.keys(submission)
    .filter((identifier) => hidden.has(identifier))
    .map((responseIdentifier) => ({
      responseIdentifier,
      constraint: 'hidden',
      message: 'its interaction is not shown to the learner',
    }));
}
