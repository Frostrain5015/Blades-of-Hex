import { damageCityPool, getCityPoolTile } from '../rules/citySiege.js';
import { enqueueResultFloatText } from './floatTexts.js';

const DISABLED_BEAT_MS = 330;

// Announce the pool transition, not every tile of a city footprint. Damage
// remains in the rule layer and the caller keeps its normal combat floating number.
export function damageCityWithFeedback(tile, amount, state, {delayMs=0, broadcast, onDisabled} = {}) {
    const pool=getCityPoolTile(tile,state.tileMap);
    const before=Number(pool?.hp)||0;
    const after=damageCityPool(tile,amount,state.tileMap);
    if(pool && before>0 && after===0) {
        const {x,y,q,r}=pool;
        const entry=enqueueResultFloatText({
            result:'cityDisabled',before,after,x,y,q,r,
            delayMs:delayMs+DISABLED_BEAT_MS,afterImpactMs:DISABLED_BEAT_MS,offsetY:17
        },{gs:state,broadcast,stagger:false});
        if(entry)onDisabled?.(entry,DISABLED_BEAT_MS);
    }
    return after;
}
