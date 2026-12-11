/**
 * Whether a text value matches an interaction's pattern-mask. QTI 3 takes the
 * pattern from XML Schema regular expressions, which match the whole value
 * (XML Schema Part 2, Appendix F), so the pattern is anchored at both ends.
 */
export function matchesPatternMask(patternMask: string, value: string): boolean {
  return new RegExp(`^(?:${patternMask})$`).test(value);
}
