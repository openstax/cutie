/* spell-checker: ignore hottext */
import { byIdentifier, identifiersOf } from '../../utils/dom.js';
import type { InteractionHooks } from '../interactions/types.js';
import { choiceCountViolations } from './constraints.js';
import { readCountLimit } from './countLimits.js';
import { answerOptions } from './keyAnswers.js';

/**
 * Hooks for an interaction whose learner selects from a set of choice
 * elements, all of one tag, each with an identifier (such as
 * qti-simple-choice or qti-hottext)
 */

/** The hooks choiceCountHooks gives an interaction */
export type ChoiceCountHooks = Required<Pick<InteractionHooks, 'guessableOptions' | 'validate' | 'maxChoices' | 'selectable'>>;

/** The hooks choiceKeyHooks gives an interaction */
export type ChoiceKeyHooks = Required<Pick<InteractionHooks, 'keyHolders' | 'alternatives' | 'keyAnswers'>>;

function choices(interaction: Element, choiceTag: string): Element[] {
  return Array.from(interaction.getElementsByTagName(choiceTag));
}

/**
 * The counting hooks: its choices, held to its min-choices (QTI 3 default 0)
 * and max-choices (QTI 3 default 1). These are the defaults of
 * ChoiceInteraction, HottextInteraction and HotspotInteraction in the QTI 3
 * Information Model.
 */
export function choiceCountHooks(choiceTag: string): ChoiceCountHooks {
  const maxChoices = (interaction: Element): number => readCountLimit(interaction, 'max-choices', 1);

  return {
    guessableOptions: (interaction) => choices(interaction, choiceTag).length,
    validate: (interaction, response) => choiceCountViolations(response, {
      min: readCountLimit(interaction, 'min-choices', 0),
      max: maxChoices(interaction),
    }),
    maxChoices,
    selectable: (interaction) => identifiersOf(choices(interaction, choiceTag)),
  };
}

/**
 * The answer-key hooks: each choice holds its own identifier, and any choice
 * could be given in its place. Only for an interaction the client renders;
 * hotspot adopts these once it's rendered.
 */
export function choiceKeyHooks(choiceTag: string): ChoiceKeyHooks {
  return {
    keyHolders: (interaction, value) => ({ holders: byIdentifier(choices(interaction, choiceTag), value) }),
    alternatives: (interaction) => identifiersOf(choices(interaction, choiceTag)),
    keyAnswers: answerOptions,
  };
}
