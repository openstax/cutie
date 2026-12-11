/**
 * Whether a value matches a QTI regular expression (pattern-mask, and
 * qti-pattern-match's pattern). QTI 3 takes these from XML Schema regular
 * expressions (XML Schema Part 2, Appendix F), which match the whole value, so
 * the pattern is anchored at both ends.
 */
export function matchesXmlSchemaPattern(pattern: string, value: string): boolean {
  return new RegExp(`^(?:${pattern})$`).test(value);
}
