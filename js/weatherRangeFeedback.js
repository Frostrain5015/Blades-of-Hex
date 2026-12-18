import { enqueueResultFloatText } from './floatTexts.js';

// Report only a newly applied range modifier. Clearing the old weather is
// silent, including fog recovery on ships when the next weather is wind.
export function setWeatherWithRangeFeedback(state, next) {
    const previous=state.weather;
    state.weather=next;
    if (previous===next || state._replayMode || (next!=='wind' && next!=='fog')) return;
    const raises=next==='wind';
    for (const tile of state.tiles || []) {
        const unit=tile.unit;
        if (!unit || unit.hp<=0 || unit.isEmbarked || unit._campaignHidden || !unit.getEffectiveRange) continue;
        const after=unit.getEffectiveRange({state});
        const normal=unit.getEffectiveRange({state,weather:'clear'});
        if (!(raises ? after>normal : after<normal)) continue;
        const before=unit.getEffectiveRange({state,weather:previous});
        const {x,y,q,r}=tile;
        enqueueResultFloatText({result:raises?'statIncreased':'statReduced',stat:'range',
            before,after,x,y,q,r,subjectUnitId:unit.id},{gs:state});
    }
}
