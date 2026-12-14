import { choiceCountHooks, choiceKeyHooks } from '../interactionHelpers/choiceSet.js';
import { childShuffleGroup } from '../interactionHelpers/shuffleGroups.js';
import type { InteractionHooks } from './types.js';

/** qti-choice-interaction */
export const choiceInteraction: InteractionHooks = {
  ...choiceCountHooks('qti-simple-choice'),
  ...choiceKeyHooks('qti-simple-choice'),
  shuffleGroups: (interaction) => [childShuffleGroup(interaction, 'qti-simple-choice')],
};
