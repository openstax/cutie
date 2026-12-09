import { readMaxChoices } from '../interactionHelpers/selection.js';
import type { InteractionHooks } from './types.js';

/** qti-select-point-interaction */
export const selectPointInteraction: InteractionHooks = {
  maxChoices: (interaction) => readMaxChoices(interaction, 0),
};
