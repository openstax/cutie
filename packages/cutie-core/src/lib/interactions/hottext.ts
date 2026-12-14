/* spell-checker: ignore hottext hottexts */
import { byIdentifier, identifiersOf } from '../../utils/dom.js';
import { choiceCountHooks } from '../interactionHelpers/choiceCounts.js';
import { answerOptions } from '../interactionHelpers/keyAnswers.js';
import type { InteractionHooks } from './types.js';

function hottexts(interaction: Element): Element[] {
  return Array.from(interaction.getElementsByTagName('qti-hottext'));
}

/** qti-hottext-interaction */
export const hottextInteraction: InteractionHooks = {
  ...choiceCountHooks('qti-hottext'),
  keyHolders: (interaction, value) => ({ holders: byIdentifier(hottexts(interaction), value) }),
  alternatives: (interaction) => identifiersOf(hottexts(interaction)),
  keyAnswers: answerOptions,
};
