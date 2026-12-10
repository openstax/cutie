/* spell-checker: ignore hottext hottexts */
import { byIdentifier, identifiersOf } from '../../utils/dom.js';
import { choiceCountViolations } from '../interactionHelpers/constraints.js';
import { answerOptions } from '../interactionHelpers/keyAnswers.js';
import { readMaxChoices } from '../interactionHelpers/selection.js';
import type { InteractionHooks } from './types.js';

function hottexts(interaction: Element): Element[] {
  return Array.from(interaction.getElementsByTagName('qti-hottext'));
}

/** qti-hottext-interaction */
export const hottextInteraction: InteractionHooks = {
  guessableOptions: (interaction) => hottexts(interaction).length,
  validate: choiceCountViolations,
  maxChoices: (interaction) => readMaxChoices(interaction, 1),
  selectable: (interaction) => identifiersOf(hottexts(interaction)),
  keyHolders: (interaction, value) => ({ holders: byIdentifier(hottexts(interaction), value) }),
  alternatives: (interaction) => identifiersOf(hottexts(interaction)),
  keyAnswers: answerOptions,
};
