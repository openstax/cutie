import { childShuffleGroup } from '../interactionHelpers/shuffleGroups.js';
import type { InteractionHooks } from './types.js';

/** qti-order-interaction */
export const orderInteraction: InteractionHooks = {
  guessableOptions: (interaction) => interaction.getElementsByTagName('qti-simple-choice').length,
  shuffleGroups: (interaction) => [childShuffleGroup(interaction, 'qti-simple-choice')],
};
