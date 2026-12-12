/* spell-checker: ignore hottext hottexts */
import { byIdentifier, identifiersOf } from '../../utils/dom.js';
import { choiceCountViolations } from '../interactionHelpers/constraints.js';
import { readCountLimit } from '../interactionHelpers/countLimits.js';
import { answerOptions } from '../interactionHelpers/keyAnswers.js';
import type { InteractionHooks } from './types.js';

function hottexts(interaction: Element): Element[] {
  return Array.from(interaction.getElementsByTagName('qti-hottext'));
}

/** max-choices, QTI 3 default 1 */
function maxChoices(interaction: Element): number {
  return readCountLimit(interaction, 'max-choices', 1);
}

/** qti-hottext-interaction */
export const hottextInteraction: InteractionHooks = {
  guessableOptions: (interaction) => hottexts(interaction).length,
  validate: (interaction, response) => choiceCountViolations(response, {
    min: readCountLimit(interaction, 'min-choices', 0),
    max: maxChoices(interaction),
  }),
  maxChoices,
  selectable: (interaction) => identifiersOf(hottexts(interaction)),
  keyHolders: (interaction, value) => ({ holders: byIdentifier(hottexts(interaction), value) }),
  alternatives: (interaction) => identifiersOf(hottexts(interaction)),
  keyAnswers: answerOptions,
};
