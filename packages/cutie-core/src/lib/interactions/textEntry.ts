import { patternMaskViolations } from '../interactionHelpers/constraints.js';
import type { InteractionHooks } from './types.js';

/** qti-text-entry-interaction */
export const textEntryInteraction: InteractionHooks = {
  // A text or formula entry is no easier to answer for being retried, so it
  // adds no options
  guessableOptions: () => 0,
  // A number has lost the text the learner typed, which is what a
  // pattern-mask describes, so only the client can check it
  validate: (interaction, response) =>
    (typeof response === 'number' ? [] : patternMaskViolations(interaction, String(response ?? ''))),
  keyHolders: (interaction) => ({ holders: [interaction] }),
  // Anything can be typed
  alternatives: () => null,
};
