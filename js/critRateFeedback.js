import { enqueueResultFloatText } from './floatTexts.js';
import { concealmentViewers,isConcealmentActive } from '../rules/concealmentVisibility.js';

export function presentUnitStatChange(state,unit,stat,before,after,delayMs=0) {
    if (!state || state._replayMode || !unit?.tile || unit.hp<=0 || before===after) return null;
    const {x,y,q,r}=unit.tile;
    const scope=isConcealmentActive(unit,state)
        ? {concealmentUnitId:unit.id,visibleToCampKeys:concealmentViewers(unit,state)} : null;
    if (scope && !scope.visibleToCampKeys.length) return null;
    return enqueueResultFloatText({result:after>before?'statIncreased':'statReduced',stat,
        before,after,x,y,q,r,delayMs,afterImpactMs:delayMs,...scope},{gs:state});
}

export function presentCritRateChange(state,unit,before,after,delayMs=0) {
    return presentUnitStatChange(state,unit,'critRate',before,after,delayMs);
}
