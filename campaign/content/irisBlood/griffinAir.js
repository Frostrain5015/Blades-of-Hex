import { estimateAirCommandDamage,executeAirCommand,executeCampaignBombardment } from '../../../js/gameLogic.js';
import { AIR_COMMAND_IMPACT_DELAY_MS,getAirCommandAvailability,getAirCommandCost } from '../../../rules/airCommands.js';
import { AIRSTRIKE_FLIGHT,createBombardmentWedge } from '../../../rules/attackPresentation.js';
import { getBoardCamera } from '../../../js/boardCamera.js';
import { quietSky } from './skyFlight.js';
import { campaignProtected } from '../../../rules/campaignCombat.js';
import { canAttack } from '../../../rules/diplomacy.js';
import { hexDistance } from '../../../rules/hex.js';
import { getTargetingAreaTiles } from '../../../rules/targeting.js';
import { UNIT_CONFIG } from '../../../rules/units.js';
import { isTileVisible,isUnitVisibleToCamp } from '../../../rules/visibility.js';
import { animate,delay } from './sequence.js';
import { planGriffinReprisal } from './griffinReprisal.js';

const viable=(state,tile)=>tile.unit?.hp>0 && tile.unit._campaignTargetable!==false
    && !campaignProtected(state,tile,tile.unit);

export { planGriffinReprisal } from './griffinReprisal.js';

export async function launchGriffinReprisal(state,stage,signal) {
    if(signal?.aborted)return [];
    const targets=planGriffinReprisal(state);
    const camera=getBoardCamera(state),bounds=camera?.bounds;
    const impact=AIR_COMMAND_IMPACT_DELAY_MS.bombing,duration=AIRSTRIKE_FLIGHT.durationMs;
    const bomberWedge=bounds&&createBombardmentWedge(targets,bounds,impact);
    if(!executeCampaignBombardment(stage.sites.barracks,targets,{bomberWedge}))return [];
    if(!bomberWedge||quietSky()) {
        await delay(duration,signal);
    } else {
        const from={...camera.view};
        const wide={x:(bounds.left+bounds.right)/2,y:(bounds.top+bounds.bottom)/2,zoom:camera.home.zoom,dx:0,dy:0};
        const shot=new AbortController();
        animate(duration,t=>{
            if(t<420)camera.pan(from,wide,t/420);
            else if(t<1670)camera.pan(wide,wide,1);
            else camera.pan(wide,from,(t-1670)/(duration-1670));
        },shot.signal);
        try { await delay(duration,signal); }
        finally {
            shot.abort();
            if(!signal?.aborted)camera.pan(from,from,1);
        }
    }
    return targets;
}

// Ground recruitment comes first. Spend on at most one worthwhile sortie,
// not a chain of strikes on one target or a no-op against an active ward.
export function planGriffinGuardAir(state,stage) {
    const guard=state.factions.guard;
    if(state.currentCamp!==guard)return null;
    let best=null;
    for(const launcher of [stage.sites.outwork,stage.sites.barracks]) {
        if(launcher.camp!==guard)continue;
        for(const kind of ['bombing','strafe']) {
            const availability=getAirCommandAvailability(kind,launcher,state);
            const cost=getAirCommandCost(kind,launcher,state);
            if(!availability.available || state.playerGold[guard.id]-cost<UNIT_CONFIG.infantry.cost)continue;
            for(const tile of state.tiles) {
                if(hexDistance(launcher,tile)>availability.range || !isTileVisible(tile,guard,state))continue;
                const area=getTargetingAreaTiles(state,tile);
                const hits=(kind==='bombing'?area:area.slice(0,1))
                    .filter(t=>viable(state,t)&&canAttack(state,guard,t.unit.camp)&&isUnitVisibleToCamp(t.unit,guard,state));
                if(hits.length<(kind==='bombing'?2:1))continue;
                let damage=0,lethal=0;
                for(const target of hits) {
                    const hit=estimateAirCommandDamage(kind,launcher,target.unit,target===tile?1:.5,state.tileMap);
                    const health=target.unit.hp+Math.max(0,target.unit._shield||0);
                    damage+=Math.min(hit,health);
                    if(hit>=health)lethal++;
                }
                if(damage<(kind==='bombing'?32:24)&&!lethal)continue;
                const score=damage+lethal*14-cost*2;
                if(!best||score>best.score)best={kind,launcher,tile,score};
            }
        }
    }
    return best;
}

export function executeGriffinGuardAir(plan) {
    return executeAirCommand(plan.kind,plan.launcher,plan.tile,{aiPhase:'griffinGuard'});
}