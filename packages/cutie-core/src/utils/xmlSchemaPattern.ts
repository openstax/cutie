/* spell-checker: ignore xspattern */
import { compile } from 'xspattern';

/**
 * Whether a value matches a QTI regular expression (pattern-mask, and
 * qti-pattern-match's pattern). QTI 3 takes these from XML Schema regular
 * expressions (XML Schema Part 2, Appendix F): a pattern matches the whole
 * value, and `^` and `$` are ordinary characters. Throws on a pattern that
 * isn't a valid XML Schema regular expression.
 */
export function matchesXmlSchemaPattern(pattern: string, value: string): boolean {
  return compile(pattern)(value);
}
