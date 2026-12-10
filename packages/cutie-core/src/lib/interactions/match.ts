import { byIdentifier } from '../../utils/dom.js';
import { splitDirectedPair } from '../../utils/typeParser.js';
import { associationCountViolations } from '../interactionHelpers/constraints.js';
import { answerTargets } from '../interactionHelpers/keyAnswers.js';
import { countPairings, pairingsAt, usesOf } from '../interactionHelpers/pairings.js';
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
  validate: associationCountViolations,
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
  // A target holds up to its match-max
  keyAnswers: (interaction, ...rest) => {
    const sets = matchSets(interaction);
    if (!sets) return new Map();
    return answerTargets(sets.sources, sets.targets.map((target) => ({ element: target, holds: usesOf(target) })), ...rest);
  },
};

/** The sources and targets, or null when it doesn't have both sets */
function matchSets(interaction: Element): { sources: Element[]; targets: Element[] } | null {
  const [sources, targets] = Array.from(interaction.getElementsByTagName('qti-simple-match-set'))
    .map((set) => Array.from(set.getElementsByTagName('qti-simple-associable-choice')));
  return sources && targets ? { sources, targets } : null;
}
