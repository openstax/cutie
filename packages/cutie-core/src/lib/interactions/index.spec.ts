import { describe, expect, test } from 'vitest';
import type { InteractionHooks } from './types.js';
import { collectTemplateHides } from './index.js';

describe('collectTemplateHides', () => {
  const hide = (): void => undefined;

  test('collects each interaction\'s handlers by the tag they handle', () => {
    const handlers = collectTemplateHides(new Map<string, InteractionHooks>([
      ['qti-a-interaction', { templateHide: { 'qti-a-choice': hide } }],
      ['qti-b-interaction', {}],
    ]));

    expect([...handlers]).toEqual([['qti-a-choice', hide]]);
  });

  test('throws when two interactions handle one tag', () => {
    expect(() => collectTemplateHides(new Map<string, InteractionHooks>([
      ['qti-a-interaction', { templateHide: { 'qti-shared-choice': hide } }],
      ['qti-b-interaction', { templateHide: { 'qti-shared-choice': hide } }],
    ]))).toThrow('<qti-shared-choice> has template hide handlers from both <qti-a-interaction> and <qti-b-interaction>');
  });
});
