import type { TransformContext } from '../../types.js';
import type { KeyGrade, parseDirectedPair } from '../evaluation/index.js';
import type { MatchChoice } from './choices.js';

export type DirectedPair = NonNullable<ReturnType<typeof parseDirectedPair>>;

/**
 * What the shared interaction code needs of either presentation's controller.
 */
export interface MatchView {
  initialize(): void;
  initializeFromDefaults(defaults: string[]): void;
  associationCount(choiceId: string): number;
  getResponse(): string[];
  setEnabled(enabled: boolean): void;
}

/**
 * What a presentation is drawn from: the interaction, the container to draw
 * it into, and its choices.
 */
export interface PresentationInput {
  element: Element;
  container: HTMLElement;
  context: TransformContext;
  responseIdentifier: string;
  maxAssociations: number;
  sources: MatchChoice[];
  targets: MatchChoice[];
}

/**
 * The answer key of a finished attempt, target by target, as both
 * presentations draw it (see readMatchKey)
 */
export interface MatchKey {
  /** How the key grades a pair the learner made (see gradeOf), null when it doesn't */
  grade(source: string, target: string): KeyGrade | null;
  /** The sources to show at a target as missing, given those it holds */
  shownAt(target: string, holding: readonly string[]): string[];
}

/**
 * A drawn presentation of the interaction: its controller, and how to draw
 * the correct-answer key.
 */
export interface MatchPresentation {
  controller: MatchView;
  drawKey(key: MatchKey): void;
  /** Make the controls read-only while the response is final, where the presentation has a read-only state */
  setReadOnly?(readOnly: boolean): void;
}
