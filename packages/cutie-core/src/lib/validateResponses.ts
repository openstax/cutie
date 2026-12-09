import type { ResponseData } from '../types.js';
import { interactionsIn } from './interactions/index.js';

interface ValidationError {
  responseIdentifier: string;
  constraint: string;
  message: string;
}

/**
 * Error thrown when submitted responses violate interaction constraints.
 * Contains structured error details for each violated constraint.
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
