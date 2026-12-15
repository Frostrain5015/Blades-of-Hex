import { Unit } from '../../../js/Unit.js';
import { playSound } from '../../../js/audio.js';
import { spawnRecruitEffect } from '../../../js/effects.js';
import { getAttackableTiles, getAttackableTilesFrom, getMovableTiles, recruitUnit } from '../../../js/gameLogic.js';
import { getCommanderRecruitCost } from '../../../js/commanderInterface.js';
import { canRecruitTypeAtSelectedSite } from '../../../js/recruitmentUi.js';
import { logMessage } from '../../../js/state.js';
import { isCityDisabled, isCitySiegeBlocked } from '../../../rules/citySiege.js';
import { getHistoricalRecruitCost } from '../../../rules/cultures.js';
import { HEX_NEIGHBORS, hexDistance } from '../../../rules/hex.js';
import { isMechanicEnabled } from '../../../rules/mechanics.js';
import { canUnitOccupyTile, resolveMovementStep } from '../../../rules/movement.js';
import { isLandTile } from '../../../rules/surfaces.js';
import { UNIT_CONFIG } from '../../../rules/units.js';
import { GRIFFIN_FERRY_CELLS, GRIFFIN_RAIDS } from './griffinGateMap.js';

// These are entrances, not rally points. Never search farther inland when
// the player has blocked both cells; a cancelled slot does not carry over.
const north={spawn:{q:2,r:-6},fallback:{q:3,r:-6}};
const east={spawn:{q:8,r:0},fallback:{q:9,r:0}};
const estuary={spawn:{q:7,r:5},fallback:{q:6,r:6}};
const waves=[
    {round:3,id:'griffin-north-relief',type:'infantry',specialization:'assaultInfantry',...north},
    {round:3,id:'griffin-east-relief',type:'cavalry',specialization:'heavyCavalry',...east},
    {round:6,id:'griffin-north-gun',type:'archer',specialization:'fieldGun',...north},
    {round:6,id:'griffin-estuary-relief',type:'destroyer',...estuary},
    {round:9,id:'griffin-last-relief',type:'infantry',specialization:'garrisonInfantry',...north},
    ...GRIFFIN_RAIDS.map(raid=>({...raid,type:'cavalry',specialization:'lightCavalry'}))
];

export function createGriffinGarrison(state,stage) {
    const spent=new Set(),raidGoals=new Map();
    const guard=state.factions.guard;
    const at=({q,r})=>state.tileMap.get(q+','+r);
    function deploy(round) {
        let arrivals=0;
        for(const wave of waves) {
            if(wave.round!==round || spent.has(wave.id)) continue;
            spent.add(wave.id);
            if(stage.sites.barracks.camp!==guard || stage.sites[wave.target]?.camp===guard) continue;
            const tile=[wave.spawn,wave.fallback].map(at).find(t=>t && !t.unit && !t.installation
                && !t.isCity && !t.isUrban && !t._minePlanted
                && canUnitOccupyTile(wave.type,t,state));
            if(!tile) continue;
            // Regular reserves arrive visibly before they can engage. Only
            // the two flank detachments already on the march act at once.
            const unit=new Unit(wave.type,guard,tile,!wave.target,wave.id);
            if(wave.specialization) {
                unit._rank=2;
                unit.specializationKey=wave.specialization;
                unit._rebuildRankProfile({adjustResources:false});
                unit.hp=unit.displayHp=unit.maxHp;
                unit.remainingMP=unit.displaySpeed=unit.getEffectiveSpeed();
            }
            if(wave.target) raidGoals.set(unit.id,stage.sites[wave.target]);
            spawnRecruitEffect(tile.x,tile.y);
            arrivals++;
            if(wave.target) logMessage('近卫骑兵已从侧翼杀入！');
            else logMessage('近卫军增援：'+unit.config.name+'抵达。');
        }
        if(arrivals) playSound('spawn');
        return arrivals;
    }
    // Scripted turns bypass normal AI production. Muster at the gate itself
    // after its previous recruit has marched out, never in an adjacent hex.
    function reserveType() {
        const city=stage.sites.outwork;
        if(state.currentCamp!==guard || !isMechanicEnabled(state,'recruitment')
            || isCityDisabled(city) || city.camp!==guard || city.unit) return;
        const raiders=state.tiles.filter(t=>t.unit?.hp>0 && t.unit.camp!==guard
            && isLandTile(t) && hexDistance(t,city)<=4);
        const preferred=raiders.some(t=>t.unit.type==='archer')?'cavalry':
            raiders.some(t=>t.unit.type==='cavalry')?'archer':'infantry';
        return [preferred,'infantry'].find(type=>canRecruitTypeAtSelectedSite(type,city,state,guard)
            && state.playerGold[guard.id]>=getCommanderRecruitCost(
                getHistoricalRecruitCost(UNIT_CONFIG[type].cost,state,guard,type),state,guard));
    }
    function muster() {
        const type=reserveType();
        if(!type)return false;
        const previous=state.selectedCityTile;
        try {
            state.selectedCityTile=stage.sites.outwork;
            recruitUnit(type);
            return !!stage.sites.outwork.unit;
        } finally {state.selectedCityTile=previous;}
    }
    return {deploy,raidGoals,reserveType,muster};
}

// Preserve the two short crossings through the open waterway. Verify the
// native path too: an apparently safe landing can approach via deep water.
function griffinCrossing(state,unit,direction) {
    const ferries=new Set(GRIFFIN_FERRY_CELLS.map(({q,r})=>state.tileMap.get(q+','+r)));
    const allows=(from,to)=>isLandTile(from)&&isLandTile(to)
        || (ferries.has(to)&&isLandTile(from)||ferries.has(from)&&isLandTile(to))
            && (to.r-from.r)*direction>0;
    const passable=t=>t && (ferries.has(t)||isLandTile(t)&&canUnitOccupyTile(unit,t,state));
    const follows=destination=>{
        if(!passable(destination))return false;
        for(let to=destination;to!==unit.tile;) {
            const from=state.moveParents.get(to)?.parent;
            if(!from || !allows(from,to))return false;
            to=from;
        }
        return true;
    };
    return {ferries,allows,passable,follows};
}

// Board from the south, then disembark north on the next Petra turn.
export function nextPetraStep(state,unit,objective,canHit) {
    const crossing=griffinCrossing(state,unit,-1);
    const mobile=getMovableTiles(unit).filter(t=>!t.isCity && crossing.follows(t));
    if(!mobile.length) return;
    const enemies=state.tiles.filter(t=>t.unit?.camp===state.factions.guard && t.unit.hp>0);
    const road=t=>crossing.passable(t) && (!crossing.ferries.has(t)||!t.unit||t.unit===unit);
    const distances=roadDistances(state,unit,[objective],road,crossing.allows);
    const rank=tile=>{
        // Boarding is not a fighting position, and the native transport
        // lock prevents a freshly landed unit from firing this turn.
        const targets=unit.isEmbarked||!isLandTile(tile)?[]:
            (tile===unit.tile?getAttackableTiles(unit):getAttackableTilesFrom(unit,tile)).filter(canHit);
        const fire=targets.some(isLandTile)?16:targets.length?9:0;
        const distance=distances.get(tile)??Infinity;
        // Keep the gun behind the screen rather than parking beside enemy
        // cavalry just because both squares offer the same shot.
        const contact=enemies.filter(t=>hexDistance(tile,t)===1).length;
        const guns=enemies.filter(t=>t.unit.type==='shoreBattery' && hexDistance(tile,t)<=t.unit.getEffectiveRange()).length;
        return fire-distance-(unit.type==='archer'?6*contact+2*guns:contact);
    };
    // Do not sit in a transport to trade shots if a legal landing is open.
    let best=unit.isEmbarked?-Infinity:rank(unit.tile),destination;
    for(const tile of mobile) {
        const score=rank(tile);
        if(score>best) {best=score;destination=tile;}
    }
    return destination;
}

// Find real firing positions, not a route to the enemy-occupied cell. In
// particular, a cruiser can shell the bank but cannot sail onto it. The
// reverse flood ignores MP; the actual order still uses native movement,
// including terrain costs, rivers, occupied hexes and zones of control.
export function nextGuardStep(state,unit,goal,anchor,{crossSouth=false}={}) {
    // Only the flank raid against Petra should plan an amphibious march.
    const crossing=crossSouth?griffinCrossing(state,unit,1):null;
    const mobile=getMovableTiles(unit).filter(t=>(!anchor || hexDistance(t,anchor)<=4)
        && (!crossing || crossing.follows(t)));
    if(!mobile.length) return;
    const range=unit.getEffectiveRange();
    const targets=goal?[goal]:state.tiles.filter(t=>t.unit?.hp>0
        && (t.unit.camp===state.factions.crown || t.unit.camp===state.factions.petra));
    const passable=t=>t && (!t.unit || t.unit===unit)
        && (crossing?crossing.passable(t):canUnitOccupyTile(unit,t,state))
        && !isCitySiegeBlocked(t,unit.camp,state);
    const positions=state.tiles.filter(t=>passable(t) && (!crossing || isLandTile(t)) && (t===goal
        || targets.some(enemy=>hexDistance(t,enemy)<=range)
            && getAttackableTilesFrom(unit,t).some(target=>targets.includes(target))));
    const distances=roadDistances(state,unit,positions,passable,crossing?.allows);
    const distance=t=>distances.get(t)??Infinity;
    const remaining=t=>state.moveParents.get(t)?.remaining??0;
    return mobile.filter(t=>distance(t)<distance(unit.tile))
        .sort((a,b)=>distance(a)-distance(b)||remaining(b)-remaining(a))[0];
}

function roadDistances(state,unit,queue,passable,allowEdge=()=>true) {
    const distances=new Map(queue.map(t=>[t,0]));
    for(let i=0;i<queue.length;i++) {
        const to=queue[i];
        if(to===unit.tile && unit.camp===state.factions.guard) break;
        for(const [dq,dr] of HEX_NEIGHBORS) {
            const from=state.tileMap.get((to.q+dq)+','+(to.r+dr));
            if(distances.has(from) || !passable(from) || !allowEdge(from,to) || !resolveMovementStep(unit,from,to,state).allowed) continue;
            distances.set(from,distances.get(to)+1);
            queue.push(from);
        }
    }
    return distances;
}
