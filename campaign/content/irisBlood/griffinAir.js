import { estimateAirCommandDamage,executeAirCommand,executeCampaignBombardment } from '../../../js/gameLogic.js';
import { AIR_COMMAND_IMPACT_DELAY_MS,getAirCommandAvailability,getAirCommandCost } from '../../../rules/airCommands.js';
import { AIRSTRIKE_FLIGHT } from '../../../rules/attackPresentation.js';
import { campaignProtected } from '../../../rules/campaignCombat.js';
import { canAttack } from '../../../rules/diplomacy.js';
import { hexDistance } from '../../../rules/hex.js';
import { getTargetingAreaTiles } from '../../../rules/targeting.js';
import { UNIT_CONFIG } from '../../../rules/units.js';
import { isTileVisible,isUnitVisibleToCamp } from '../../../rules/visibility.js';
import { delay } from './sequence.js';

const viable=(state,tile)=>tile.unit?.hp>0 && tile.unit._campaignTargetable!==false
    && !campaignProtected(state,tile,tile.unit);

function formations(state,targetCamp) {
    const result=[];
    let largest=0;
    for(const center of state.tiles) {
        const area=getTargetingAreaTiles(state,center);
        const count=area.filter(tile=>tile.unit?.camp===targetCamp&&viable(state,tile)).length;
        if(!count||count<largest)continue;
        if(count>largest) {result.length=0;largest=count;}
        result.push({center,front:center.unit?.camp===targetCamp&&viable(state,center)});
    }
    return result;
}

// Both aim points come from the same board. Clusters outrank target
// centering; a pair with different aim points wins otherwise-equal ties.
export function planGriffinReprisal(state) {
    const crown=formations(state,state.factions.crown);
    const petra=formations(state,state.factions.petra);
    let best=-1,choice={crown:null,petra:null};
    for(const a of crown.length?crown:[null])for(const b of petra.length?petra:[null]) {
        const score=(a&&b&&a.center!==b.center?4:0)+Number(!!a?.front)+Number(!!b?.front);
        if(score>best) {best=score;choice={crown:a?.center??null,petra:b?.center??null};}
    }
    return choice;
}

export async function launchGriffinReprisal(state,stage,signal) {
    if(signal?.aborted)return {crown:null,petra:null};
    const targets=planGriffinReprisal(state);
    if(!executeCampaignBombardment(stage.sites.barracks,[targets.crown,targets.petra]))return {crown:null,petra:null};
    await delay(Math.max(AIR_COMMAND_IMPACT_DELAY_MS.bombing,AIRSTRIKE_FLIGHT.durationMs),signal);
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