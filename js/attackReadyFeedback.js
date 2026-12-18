import { enqueueResultFloatText } from './floatTexts.js';
import { COMMANDER_CONFIG } from '../rules/commanders.js';
import { presentCritRateChange } from './critRateFeedback.js';
import { getAttackReadyEffects } from '../rules/attackReadyEffects.js';
import { concealmentViewers,isConcealmentActive } from '../rules/concealmentVisibility.js';

export function presentNewAttackReadyEffects(state,unit,previous) {
    if (!unit?.tile || !state || state._replayMode) return;
    const existing=new Set(previous.map(effect=>effect.statusId));
    const added=getAttackReadyEffects(unit).filter(effect=>!existing.has(effect.statusId));
    if (added.length===0) return;
    const {q,r,x,y}=unit.tile;
    const scoped=isConcealmentActive(unit,state)
        ? {concealmentUnitId:unit.id,visibleToCampKeys:concealmentViewers(unit,state)} : {};
    if (scoped.visibleToCampKeys?.length===0) return;
    for (const {statusId} of added) {
        enqueueResultFloatText({result:'statusApplied',status:statusId,before:0,after:1,q,r,x,y,...scoped},{gs:state});
    }
    if (added.some(effect=>effect.statusId==='damageBoost')) {
        presentCritRateChange(state,unit,0,COMMANDER_CONFIG.berserker.balance.qixueCritBonus);
    }
}
