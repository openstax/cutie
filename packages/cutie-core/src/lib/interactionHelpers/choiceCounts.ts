/* spell-checker: ignore hottext */
import { identifiersOf } from '../../utils/dom.js';
import type { InteractionHooks } from '../interactions/types.js';
import { choiceCountViolations } from './constraints.js';
import { readCountLimit } from './countLimits.js';

/** The hooks choiceCountHooks gives an interaction */
export type ChoiceCountHooks = Required<Pick<InteractionHooks, 'guessableOptions' | 'validate' | 'maxChoices' | 'selectable'>>;

/**
 * The hooks of an interaction whose learner selects from its choices, held
 * to its min-choices (QTI 3 default 0) and max-choices (QTI 3 default 1).
 * These are the defaults of ChoiceInteraction, HottextInteraction and
 * HotspotInteraction in the QTI 3 Information Model.
 */
export function choiceCountHooks(choiceTag: string): ChoiceCountHooks {
  const choices = (interaction: Element): Element[] => Array.from(interaction.getElementsByTagName(choiceTag));
  const maxChoices = (interaction: Element): number => readCountLimit(interaction, 'max-choices', 1);

  return {
    guessableOptions: (interaction) => choices(interaction).length,
    validate: (interaction, response) => choiceCountViolations(response, {
      min: readCountLimit(interaction, 'min-choices', 0),
      max: maxChoices(interaction),
    }),
    maxChoices,
    selectable: (interaction) => identifiersOf(choices(interaction)),
  };
}
