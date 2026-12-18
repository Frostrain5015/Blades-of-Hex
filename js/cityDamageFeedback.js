import { absorbCampaignWard, campaignBlocksAttack, campaignProtected } from '../rules/campaignCombat.js';
import { damageCityPool, getCityPoolTile } from '../rules/citySiege.js';
import { enqueueResultFloatText } from './floatTexts.js';
import { presentCampaignWardBlock } from './wardBlockPresentation.js';

const DISABLED_BEAT_MS = 330;

// Announce the pool transition, not every tile of a city footprint. Damage
// remains in the rule layer and the caller keeps its normal combat floating number.
export function damageCityWithFeedback(tile, amount, state, {delayMs=0, broadcast, onDisabled,
    sourceCampKey=state.currentCamp?.id, air=false, damageResult} = {}) {
    const pool=getCityPoolTile(tile,state.tileMap);
    const before=Number(pool?.hp)||0;
    if(before>0&&amount>0&&(campaignProtected(state,tile)||campaignProtected(state,pool))) {
        if(damageResult)Object.assign(damageResult,{amount:0,wardAbsorbed:amount});
        const hit=campaignBlocksAttack(state,tile)?tile:campaignBlocksAttack(state,pool)?pool:null;
        if(hit)presentCampaignWardBlock(state,hit,delayMs,{air});
        return before;
    }
    const absorbed=before>0 ? absorbCampaignWard(state,tile,null,amount,{delayMs,sourceCampKey,air}) : 0;
    const remaining=Math.max(0,amount-absorbed);
    if(damageResult)Object.assign(damageResult,{amount:remaining,wardAbsorbed:absorbed});
    const after=damageCityPool(tile,remaining,state.tileMap);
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
