import { concealmentHostiles, concealmentViewers, isConcealmentActive } from '../rules/concealmentVisibility.js';
import { isTileVisible,isUnitVisibleToCamp } from '../rules/visibility.js';
import { enqueueResultFloatText } from './floatTexts.js';

export function presentUnitConcealment(state,unit,{delayMs=0,broadcast=true}={}) {
    if (!unit?.tile || !isConcealmentActive(unit,state)) return null;
    const visibleToCampKeys=concealmentViewers(unit,state);
    if (!visibleToCampKeys.length) return null;
    const {x,y,q,r}=unit.tile;
    return enqueueResultFloatText({result:'concealment',x,y,q,r,delayMs,
        concealmentUnitId:unit.id,visibleToCampKeys},{gs:state,broadcast});
}

export function captureConcealmentBeforeAction(state) {
    const units=new Map();
    if (!state || state._replayMode) return units;
    for (const tile of state.tiles || []) {
        const unit=tile.unit;
        if (!unit || unit.hp<=0 || (unit.type!=='submarine' && unit.type!=='cpc_guerrilla')) continue;
        units.set(unit.id,{active:isConcealmentActive(unit,state),
            detectable:new Set(concealmentHostiles(unit,state).filter(key=>isUnitVisibleToCamp(unit,key,state)))});
    }
    return units;
}

export function presentConcealmentTransitions(state,before,delayForUnit=()=>0) {
    if (!before?.size || state._replayMode) return;
    for (const tile of state.tiles || []) {
        const unit=tile.unit, old=before.get(unit?.id);
        if(!old || unit.hp<=0 || !isConcealmentActive(unit,state))continue;
        const hidden=concealmentHostiles(unit,state).filter(key=>!isUnitVisibleToCamp(unit,key,state));
        // No popup for a tile merely falling out of enemy vision. An existing
        // stealth unit may slip back into concealment when a detector leaves.
        if(hidden.length && (!old.active || hidden.some(key=>old.detectable.has(key)&&isTileVisible(tile,key,state)))) {
            presentUnitConcealment(state,unit,{delayMs:delayForUnit(unit)});
        }
    }
}
