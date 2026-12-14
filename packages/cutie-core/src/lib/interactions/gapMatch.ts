import { byIdentifier } from '../../utils/dom.js';
import { splitDirectedPair } from '../../utils/typeParser.js';
import {
  associationCountViolations,
  type CountLimits,
  disallowedPairViolations,
  pairingUseViolations,
} from '../interactionHelpers/constraints.js';
import { readCountLimit } from '../interactionHelpers/countLimits.js';
import { answerTargets } from '../interactionHelpers/keyAnswers.js';
import { countPairings, pairingsAt, type Target } from '../interactionHelpers/pairings.js';
import { reorderChildChoices } from '../interactionHelpers/shuffleGroups.js';
import type { InteractionHooks } from './types.js';

/** qti-gap-match-interaction: directedPairs "choice gap" */
export const gapMatchInteraction: InteractionHooks = {
  // Every word or image that may go in every gap
  guessableOptions: (interaction) => countPairings(gapChoices(interaction), gaps(interaction)),
  validate: (interaction, response) => [
    ...associationCountViolations(response, associationLimits(interaction)),
    ...pairingUseViolations(gapChoices(interaction), targets(interaction), response),
    ...disallowedPairViolations(gapChoices(interaction), targets(interaction), response),
  ],
  // Only the choices are shuffled, not the gaps. QTI 3 doesn't declare `fixed` on
  // gap text or gap img, but `shuffle` refers to "the fixed attribute of each choice",
  // so a fixed choice keeps its document position.
  shuffleGroups: (interaction) => [{
    choices: gapChoices(interaction),
    reorder: (order) => reorderChildChoices(interaction, isGapChoice, order),
  }],
  keyHolders: (interaction, value) => ({ holders: byIdentifier(gaps(interaction), splitDirectedPair(value).target) }),
  // Each choice that may go in the value's gap
  alternatives: (interaction, value) => pairingsAt(gapChoices(interaction), gaps(interaction), value),
  keyAnswers: (interaction, ...rest) => answerTargets(gapChoices(interaction), targets(interaction), ...rest),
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

/**
 * The gaps as targets: "Each gap can have at most one choice associated with
 * it" (QTI 3 Information Model, GapMatchInteraction)
 */
function targets(interaction: Element): Target[] {
  return gaps(interaction).map((gap) => ({ element: gap, holds: 1, noun: 'Gap' }));
}

/** min-associations and max-associations, QTI 3 defaults 0 and 1 */
function associationLimits(interaction: Element): CountLimits {
  return {
    min: readCountLimit(interaction, 'min-associations', 0),
    max: readCountLimit(interaction, 'max-associations', 1),
  };
}
