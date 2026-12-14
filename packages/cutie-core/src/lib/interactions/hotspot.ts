import { choiceCountHooks } from '../interactionHelpers/choiceSet.js';
import type { InteractionHooks } from './types.js';

/** qti-hotspot-interaction */
export const hotspotInteraction: InteractionHooks = choiceCountHooks('qti-hotspot-choice');
