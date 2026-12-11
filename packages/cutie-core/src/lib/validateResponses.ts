import type { ResponseData } from '../types.js';
import { interactionsIn } from './interactions/index.js';

interface ValidationError {
  responseIdentifier: string;
  constraint: string;
  message: string;
}

/**
 * Thrown when a submission breaks its interactions' constraints. It's a
 * server-side backstop: cutie-client enforces these constraints before submit,
 * so this only fires for a submission the client should have prevented (a
 * client bug, a host-built response, or a tampered request). It's thrown before
 * any processing, so the attempt state is unchanged.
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
 * Validate a response submission against interaction constraints defined in the item
 * (see each interaction's validate).
 * Throws ResponseValidationError if any constraints are violated.
 */
export function validateSubmission(submission: ResponseData, itemDoc: Document): void {
  const errors: ValidationError[] = [];

  for (const { interaction, hooks, responseIdentifier } of interactionsIn(itemDoc)) {
    if (!hooks.validate) continue;

    for (const violation of hooks.validate(interaction, submission[responseIdentifier])) {
      errors.push({ responseIdentifier, ...violation });
    }
  }

  if (errors.length > 0) {
    throw new ResponseValidationError(errors);
  }
}
