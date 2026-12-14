/* spell-checker: ignore hottext */
import { choiceCountHooks, choiceKeyHooks } from '../interactionHelpers/choiceSet.js';
import type { InteractionHooks } from './types.js';

/** qti-hottext-interaction */
export const hottextInteraction: InteractionHooks = {
  ...choiceCountHooks('qti-hottext'),
  ...choiceKeyHooks('qti-hottext'),
};
