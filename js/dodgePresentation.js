import { emit } from './eventBus.js';
import { enqueueResultFloatText } from './floatTexts.js';
import { DODGE_TAIL_MS } from './dodgeMotion.js';

// Only a genuine evasion; shields (including Griffin Gate) never enter this route.
export function presentCombatDodge(state, tile, delayMs = 0, unitId = tile?.unit?.id, durationMs = DODGE_TAIL_MS) {
    if (tile && state) {
        const { x, y, q, r } = tile;
        enqueueResultFloatText({ result: 'dodge', x, y, q, r, delayMs,
            evadeUnitId: unitId, evadeDurationMs: durationMs }, { gs: state });
        emit('fx:dodge', { x, y, unitId, delayMs, durationMs });
    }
    return { dmg: 0, isCrit: false, floatMult: 1, dodged: true };
}
