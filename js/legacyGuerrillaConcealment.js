import { campToKey } from '../rules/camps.js';
import { canViewConcealment, concealmentHostiles } from '../rules/concealmentVisibility.js';
import { isStealthGuerrilla, isTileVisible, isUnitVisibleToCamp } from '../rules/visibility.js';

// Old logs explicitly recorded the action that armed the now-retired guerrilla
// ability. Do not synthesize an appearance from a save's raw stealth flag.
export function resolveLegacyGuerrillaConcealment(state, event, viewer) {
    if (!viewer || !event || !Number.isFinite(event.q) || !Number.isFinite(event.r)) return null;
    const tile=state?.tileMap?.get(`${event.q},${event.r}`);
    const unit=tile?.unit;
    if (!isStealthGuerrilla(unit) || unit.tile!==tile || event.unitId==null
        || String(event.unitId)!==String(unit.id) || campToKey(unit.camp)!==event.campKey
        || !canViewConcealment(unit,viewer,state)) return null;
    if (!concealmentHostiles(unit,state).some(camp=>isTileVisible(tile,camp,state) && !isUnitVisibleToCamp(unit,camp,state))) return null;
    return {
        unit,
        needsFloat: !Array.isArray(event.floatTexts)
            || !event.floatTexts.some(entry=>entry?.tone==='concealment')
    };
}
