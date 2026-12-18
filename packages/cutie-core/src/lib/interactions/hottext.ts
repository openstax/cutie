/* spell-checker: ignore hottext ssml */
import { unwrapElement } from '../../utils/dom.js';
import { choiceCountHooks, choiceKeyHooks } from '../interactionHelpers/choiceSet.js';
import type { InteractionHooks } from './types.js';

/** qti-hottext-interaction */
export const hottextInteraction: InteractionHooks = {
  ...choiceCountHooks('qti-hottext'),
  ...choiceKeyHooks('qti-hottext'),
  templateHide: {
    // A hidden hottext is still presented as part of the surrounding material;
    // hiding it only makes it unselectable (QTI 3 Information Model §5.65).
    // Its own attributes (lang, dir, data-ssml and the like) don't survive.
    'qti-hottext': (hottext) => unwrapElement(hottext),
  },
};
