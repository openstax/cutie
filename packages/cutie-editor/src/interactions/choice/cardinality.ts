/**
 * The response cardinality a choice interaction needs. QTI 3: max-choices
 * 0 or above 1 needs multiple; single holds at most one correct value.
 */
export function choiceCardinality(maxChoices: string, correctCount: number): 'single' | 'multiple' {
  return maxChoices === '1' && correctCount <= 1 ? 'single' : 'multiple';
}
