import { byIdentifier, identifiersOf } from '../../utils/dom.js';
import { choiceCountHooks } from '../interactionHelpers/choiceCounts.js';
import { answerOptions } from '../interactionHelpers/keyAnswers.js';
import { childShuffleGroup } from '../interactionHelpers/shuffleGroups.js';
import type { InteractionHooks } from './types.js';

function choices(interaction: Element): Element[] {
  return Array.from(interaction.getElementsByTagName('qti-simple-choice'));
}

/** qti-choice-interaction */
export const choiceInteraction: InteractionHooks = {
  ...choiceCountHooks('qti-simple-choice'),
  shuffleGroups: (interaction) => [childShuffleGroup(interaction, 'qti-simple-choice')],
  keyHolders: (interaction, value) => ({ holders: byIdentifier(choices(interaction), value) }),
  alternatives: (interaction) => identifiersOf(choices(interaction)),
  keyAnswers: answerOptions,
};
