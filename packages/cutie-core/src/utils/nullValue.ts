/**
 * Whether a value is NULL in the QTI value model.
 *
 * QTI 3 Information Model §2.2.2 (Item Variables): "Empty containers and empty
 * strings are always treated as NULL values." Containers include multiple and
 * ordered (arrays) and records (plain objects).
 */
export function isNullValue(value: unknown): boolean {
  if (value === null || value === undefined || value === '') return true;
  if (Array.isArray(value)) return value.length === 0;
  return typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype
    && Object.keys(value).length === 0;
}
