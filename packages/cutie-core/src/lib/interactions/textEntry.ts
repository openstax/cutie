import { patternMaskViolations, textsToCheck } from '../interactionHelpers/constraints.js';
import type { InteractionHooks } from './types.js';

/** qti-text-entry-interaction */
export const textEntryInteraction: InteractionHooks = {
  // A text or formula entry is no easier to answer for being retried, so it
  // adds no options
  guessableOptions: () => 0,
  validate: (interaction, response) => textsToCheck(response).flatMap((text) => patternMaskViolations(interaction, text)),
  keyHolders: (interaction) => ({ holders: [interaction] }),
  // Anything can be typed
  alternatives: () => null,
};
