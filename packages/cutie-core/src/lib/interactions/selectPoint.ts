import { readCountLimit } from '../interactionHelpers/countLimits.js';
import type { InteractionHooks } from './types.js';

/** qti-select-point-interaction */
export const selectPointInteraction: InteractionHooks = {
  maxChoices: (interaction) => readCountLimit(interaction, 'max-choices', 0),
};
