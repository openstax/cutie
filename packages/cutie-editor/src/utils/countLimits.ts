/**
 * A saved count attribute as a number, or null when it's empty or isn't a
 * whole number ≥ 0 (its own field flags that). Uses Number(), which is close
 * to how the count field's number input reads text, but not the same:
 * Number() also accepts "+3", " 3" and "0x10", which the input rejects.
 */
export function readSavedCount(value: string | undefined): number | null {
  if (value === undefined || value.trim() === '') return null;
  const count = Number(value);
  return Number.isSafeInteger(count) && count >= 0 ? count : null;
}

/**
 * Error text when a min count is above the limit its max count imposes
 * (QTI 3: "min-choices must be less than or equal to the limit imposed by
 * max-choices"; same for min/max-associations and match-min/match-max).
 * A missing or empty max uses maxDefault; 0 is no limit. Unreadable values
 * are skipped.
 */
export function minAboveMaxError(
  { min, max, maxDefault, minLabel, maxLabel }:
  {
    min: string | undefined;
    max: string | undefined;
    maxDefault: number;
    /** Names the min in the message, since a live region doesn't read the field's label */
    minLabel: string;
    maxLabel: string;
  },
): string | undefined {
  const minCount = readSavedCount(min);
  if (minCount === null) return undefined;

  const usesDefault = max === undefined || max === '';
  const limit = usesDefault ? maxDefault : readSavedCount(max);
  if (limit === null || limit === 0 || minCount <= limit) return undefined;

  return usesDefault
    ? `${minLabel} must be no more than ${maxLabel} (${limit}, the default).`
    : `${minLabel} must be no more than ${maxLabel} (${limit}).`;
}
