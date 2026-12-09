import type { InteractionHooks } from './types.js';

/** qti-hotspot-interaction */
export const hotspotInteraction: InteractionHooks = {
  guessableOptions: (interaction) => interaction.getElementsByTagName('qti-hotspot-choice').length,
};
