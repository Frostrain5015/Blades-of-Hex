import { emit } from './eventBus.js';
import { enqueueFloatText } from './floatTexts.js';

// A unit and an empty protected city use identical float text and shimmer.
export function presentCombatDodge(state, tile, delayMs = 0, unitId, shieldImpact = false) {
    if (tile && state) {
        const { x, y } = tile;
        enqueueFloatText({ kind: 'shield', x, y, value: 0, text: '闪避', timeLeft: 950, delayMs, shieldImpact },
            { gs: state, stagger: !shieldImpact });
        emit('fx:dodge', { x, y, ...(unitId != null && { unitId }), delayMs });
    }
    return { dmg: 0, isCrit: false, floatMult: 1, dodged: true };
}
