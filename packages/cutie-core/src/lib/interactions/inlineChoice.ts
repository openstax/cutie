import { identifiersOf } from '../../utils/dom.js';
import type { ConstraintViolation } from '../interactionHelpers/constraints.js';
import { childShuffleGroup } from '../interactionHelpers/shuffleGroups.js';
import type { InteractionHooks } from './types.js';

/** qti-inline-choice-interaction */
export const inlineChoiceInteraction: InteractionHooks = {
  guessableOptions: (interaction) => interaction.getElementsByTagName('qti-inline-choice').length,
  validate,
  shuffleGroups: (interaction) => [childShuffleGroup(interaction, 'qti-inline-choice')],
  keyHolders: (interaction) => ({ holders: [interaction] }),
  alternatives: (interaction) => identifiersOf(Array.from(interaction.getElementsByTagName('qti-inline-choice'))),
};

/** A selection is needed when the interaction is required or its min-choices is at least 1 */
function validate(interaction: Element, response: unknown): ConstraintViolation[] {
  const required = interaction.getAttribute('required') === 'true';
  const minChoicesAttr = interaction.getAttribute('min-choices');
  const minChoices = minChoicesAttr ? parseInt(minChoicesAttr, 10) : 0;
  const isConstrained = required || (!isNaN(minChoices) && minChoices >= 1);

  if (!isConstrained || (response != null && String(response).trim().length > 0)) return [];
  return [{ constraint: required ? 'required' : 'min-choices', message: 'A selection is required' }];
}
