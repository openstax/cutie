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
import { countPairings, pairingsAt, type Target, usesOf } from '../interactionHelpers/pairings.js';
import { childShuffleGroup } from '../interactionHelpers/shuffleGroups.js';
import type { InteractionHooks } from './types.js';

/**
 * qti-match-interaction: directedPairs "source target", sources from the
 * first qti-simple-match-set and targets from the second
 */
export const matchInteraction: InteractionHooks = {
  // Every source in the first set that may pair with every target in the second
  guessableOptions: (interaction) => {
    const sets = matchSets(interaction);
    return sets ? countPairings(sets.sources, sets.targets) : null;
  },
  validate: (interaction, response) => {
    const sets = matchSets(interaction);
    const associations = associationCountViolations(response, associationLimits(interaction));
    if (!sets) return associations;
    return [
      ...associations,
      ...pairingUseViolations(sets.sources, targets(sets.targets), response),
      ...disallowedPairViolations(sets.sources, targets(sets.targets), response),
    ];
  },
  // Each match set is shuffled on its own
  shuffleGroups: (interaction) => Array.from(interaction.getElementsByTagName('qti-simple-match-set'))
    .map((set, index) => childShuffleGroup(set, 'qti-simple-associable-choice', index)),
  // A target can hold several pairs, so its stamps list the sources they grade
  keyHolders: (interaction, value) => {
    const { source, target } = splitDirectedPair(value);
    return { holders: byIdentifier(matchSets(interaction)?.targets ?? [], target), listing: source };
  },
  // Each source that may pair with the value's target
  alternatives: (interaction, value) => {
    const sets = matchSets(interaction);
    return sets ? pairingsAt(sets.sources, sets.targets, value) : [];
  },
  keyAnswers: (interaction, ...rest) => {
    const sets = matchSets(interaction);
    if (!sets) return new Map();
    return answerTargets(sets.sources, targets(sets.targets), ...rest);
  },
};

/** The sources and targets, or null when it doesn't have both sets */
function matchSets(interaction: Element): { sources: Element[]; targets: Element[] } | null {
  const [sources, targets] = Array.from(interaction.getElementsByTagName('qti-simple-match-set'))
    .map((set) => Array.from(set.getElementsByTagName('qti-simple-associable-choice')));
  return sources && targets ? { sources, targets } : null;
}

/** The second set's choices as targets, each holding up to its match-max */
function targets(choices: Element[]): Target[] {
  return choices.map((target) => ({ element: target, holds: usesOf(target), noun: 'Target' }));
}

/** min-associations and max-associations, QTI 3 defaults 0 and 1 */
function associationLimits(interaction: Element): CountLimits {
  return {
    min: readCountLimit(interaction, 'min-associations', 0),
    max: readCountLimit(interaction, 'max-associations', 1),
  };
}
