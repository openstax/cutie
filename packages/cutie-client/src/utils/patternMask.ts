/* spell-checker: ignore xspattern */
import { compile } from 'xspattern';

/**
 * Whether a text value matches an interaction's pattern-mask. QTI 3 takes the
 * pattern from XML Schema regular expressions (XML Schema Part 2, Appendix F):
 * a pattern matches the whole value, and `^` and `$` are ordinary characters.
 * Throws on a pattern that isn't a valid XML Schema regular expression.
 */
export function matchesPatternMask(patternMask: string, value: string): boolean {
  return compile(patternMask)(value);
}
