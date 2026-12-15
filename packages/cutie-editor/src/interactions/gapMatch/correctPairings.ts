import { splitDirectedPair } from '@openstax/cutie-core';

/**
 * Read gap match correct values ("CHOICE GAP" directedPairs) into a map of
 * gap -> choice. Values that aren't directedPairs are skipped.
 */
export function parseCorrectPairings(values: string[]): Map<string, string> {
  const pairings = new Map<string, string>();
  for (const value of values) {
    const pair = splitDirectedPair(value);
    if (pair) {
      pairings.set(pair.target, pair.source);
    }
  }
  return pairings;
}

/**
 * Convert a map of gap -> choice to directedPair values
 */
export function pairingsToCorrectValues(pairings: Map<string, string>): string[] {
  return Array.from(pairings.entries()).map(([gap, choice]) => `${choice} ${gap}`);
}
