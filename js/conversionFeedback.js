import { campToKey } from '../rules/camps.js';
import { enqueueResultFloatText } from './floatTexts.js';

// Only committed changes of command (not a preview, a failed attempt or a
// city's territorial capture) use the conversion result.
export function presentConversion(unit, oldCamp, state, options = {}) {
    if (!unit?.tile || !unit.camp || !oldCamp || campToKey(oldCamp) === campToKey(unit.camp)) return null;
    const {x,y,q,r}=unit.tile;
    const delayMs=Math.max(0, (unit._deferImpactFxUntil || 0)-performance.now());
    return enqueueResultFloatText({
        result:'converted',factionColor:unit.camp.colorId || unit.camp.color,
        delayMs,x,y,q,r
    },{gs:state,...options});
}
