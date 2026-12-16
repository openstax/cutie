import { createContext, useContext } from 'react';

/**
 * Scoring information for gap-match interaction
 */
export interface GapMatchScoringInfo {
  /** Map of gap identifier to correct choice identifier(s) */
  correctPairings: Map<string, string>;
  /** Whether correct response is defined */
  hasCorrectness: boolean;
}

const GapMatchScoringContext = createContext<GapMatchScoringInfo>({
  correctPairings: new Map(),
  hasCorrectness: false,
});

export const GapMatchScoringProvider = GapMatchScoringContext.Provider;

export function useGapMatchScoring(): GapMatchScoringInfo {
  return useContext(GapMatchScoringContext);
}
