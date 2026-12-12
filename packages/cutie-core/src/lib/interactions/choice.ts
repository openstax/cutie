import { byIdentifier, identifiersOf } from '../../utils/dom.js';
import { choiceCountViolations } from '../interactionHelpers/constraints.js';
import { answerOptions } from '../interactionHelpers/keyAnswers.js';
import { readCountLimit } from '../interactionHelpers/selection.js';
import { childShuffleGroup } from '../interactionHelpers/shuffleGroups.js';
import type { InteractionHooks } from './types.js';

function choices(interaction: Element): Element[] {
  return Array.from(interaction.getElementsByTagName('qti-simple-choice'));
}

/** max-choices, QTI 3 default 1 */
function maxChoices(interaction: Element): number {
  return readCountLimit(interaction, 'max-choices', 1);
}

/** qti-choice-interaction */
export const choiceInteraction: InteractionHooks = {
  guessableOptions: (interaction) => choices(interaction).length,
  validate: (interaction, response) => choiceCountViolations(interaction, response, maxChoices(interaction)),
  shuffleGroups: (interaction) => [childShuffleGroup(interaction, 'qti-simple-choice')],
  maxChoices,
  selectable: (interaction) => identifiersOf(choices(interaction)),
  keyHolders: (interaction, value) => ({ holders: byIdentifier(choices(interaction), value) }),
  alternatives: (interaction) => identifiersOf(choices(interaction)),
  keyAnswers: answerOptions,
};
