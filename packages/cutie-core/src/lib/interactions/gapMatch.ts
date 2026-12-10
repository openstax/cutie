import { byIdentifier } from '../../utils/dom.js';
import { splitDirectedPair } from '../../utils/typeParser.js';
import { associationCountViolations } from '../interactionHelpers/constraints.js';
import { answerTargets } from '../interactionHelpers/keyAnswers.js';
import { countPairings, pairingsAt } from '../interactionHelpers/pairings.js';
import { reorderChildChoices } from '../interactionHelpers/shuffleGroups.js';
import type { InteractionHooks } from './types.js';

/** qti-gap-match-interaction: directedPairs "choice gap" */
export const gapMatchInteraction: InteractionHooks = {
  // Every word or image that may go in every gap
  guessableOptions: (interaction) => countPairings(gapChoices(interaction), gaps(interaction)),
  validate: associationCountViolations,
  // Only the choices are shuffled, not the gaps
  shuffleGroups: (interaction) => [{
    choices: [
      ...Array.from(interaction.getElementsByTagName('qti-gap-text')),
      ...Array.from(interaction.getElementsByTagName('qti-gap-img')),
    ],
    reorder: (order) => reorderChildChoices(interaction, isGapChoice, order),
  }],
  keyHolders: (interaction, value) => ({ holders: byIdentifier(gaps(interaction), splitDirectedPair(value).target) }),
  // Each choice that may go in the value's gap
  alternatives: (interaction, value) => pairingsAt(gapChoices(interaction), gaps(interaction), value),
  // A gap holds one choice
  keyAnswers: (interaction, ...rest) =>
    answerTargets(gapChoices(interaction), gaps(interaction).map((gap) => ({ element: gap, holds: 1 })), ...rest),
};

function isGapChoice(element: Element): boolean {
  return element.tagName === 'qti-gap-text' || element.tagName === 'qti-gap-img';
}

/** The choices, qti-gap-text and qti-gap-img, in document order */
function gapChoices(interaction: Element): Element[] {
  return Array.from(interaction.getElementsByTagName('*')).filter(isGapChoice);
}

/** The gaps, in document order */
function gaps(interaction: Element): Element[] {
  return Array.from(interaction.getElementsByTagName('qti-gap'));
}
