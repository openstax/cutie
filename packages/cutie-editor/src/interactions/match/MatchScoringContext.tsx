import { createContext, useContext } from 'react';

/**
 * Scoring information for match interaction
 * Stores correct pairings in directedPair format: "sourceId targetId"
 */
export interface MatchScoringInfo {
  /** Set of correct pairings in "sourceId targetId" format */
  correctPairings: Set<string>;
  /** Whether correct response is defined */
  hasCorrectness: boolean;
}

const MatchScoringContext = createContext<MatchScoringInfo>({
  correctPairings: new Set(),
  hasCorrectness: false,
});

export const MatchScoringProvider = MatchScoringContext.Provider;

export function useMatchScoring(): MatchScoringInfo {
  return useContext(MatchScoringContext);
}
