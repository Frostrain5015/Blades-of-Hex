import { Unit } from '../../../js/Unit.js';
import { playSound } from '../../../js/audio.js';
import { spawnRecruitEffect } from '../../../js/effects.js';
import { getAttackableTiles, getAttackableTilesFrom, getMovableTiles, recruitUnit } from '../../../js/gameLogic.js';
import { getCommanderRecruitCost } from '../../../js/commanderInterface.js';
import { canRecruitTypeAtSelectedSite } from '../../../js/recruitmentUi.js';
import { logMessage } from '../../../js/state.js';
import { getCityPoolTile, isCityDisabled, isCitySiegeBlocked } from '../../../rules/citySiege.js';
import { getHistoricalRecruitCost } from '../../../rules/cultures.js';
import { HEX_NEIGHBORS, hexDistance } from '../../../rules/hex.js';
import { isMechanicEnabled } from '../../../rules/mechanics.js';
import { canUnitOccupyTile, getUnitMovementDomain, MOVEMENT_DOMAIN, resolveMovementStep } from '../../../rules/movement.js';
import { isLandTravelTile, tileCoordinateKey } from '../../../rules/surfaces.js';
import { getUnitBaseType, UNIT_CONFIG } from '../../../rules/units.js';
import { GRIFFIN_AIRDROP_MIN_ROW, GRIFFIN_FERRY_CELLS, GRIFFIN_RAIDS, GRIFFIN_SALVO_BATTERIES } from './griffinGateMap.js';
const TOWER_ESCORTS=2;
const STATION_RADIUS=2;
const GUARD_TRAVEL_LIMIT=6;
const ferryKeepClear=new Set([...GRIFFIN_FERRY_CELLS.map(tile=>tileCoordinateKey(tile)),'-1,2','4,2']);
const seaUnit=unit=>getUnitMovementDomain(unit)===MOVEMENT_DOMAIN.NAVAL;
const troopOnMap=unit=>unit?.hp>0 && unit.tile?.unit===unit;
const northRaidIds=new Set(GRIFFIN_RAIDS.filter(raid=>raid.target==='outwork').map(raid=>raid.id));
export const isNorthRaider=unit=>northRaidIds.has(unit?.id);

// Naval reinforcement and raids have their own entrances; ordinary land
// reserves drop into whichever defensive position Varro is holding.
const estuary={spawn:{q:7,r:5},fallback:{q:6,r:6}};
const waves=[
    {round:3,id:'griffin-north-relief',type:'infantry',specialization:'assaultInfantry'},
    {round:6,id:'griffin-north-gun',type:'archer',specialization:'fieldGun'},
    {round:6,id:'griffin-estuary-relief',type:'destroyer',...estuary},
    {round:9,id:'griffin-last-relief',type:'infantry',specialization:'garrisonInfantry'},
    ...GRIFFIN_RAIDS.map(raid=>({...raid,type:'cavalry',specialization:'lightCavalry'}))
];

export function createGriffinGarrison(state,stage) {
    const spent=new Set(),raidGoals=new Map(),detachments=new Map();
    const guard=state.factions.guard;
    const at=({q,r})=>state.tileMap.get(q+','+r);
    const canLand=(type,tile)=>tile && !tile.unit && !tile.installation && !tile._campaignStructure
        && !tile.isCity && !tile._minePlanted && canUnitOccupyTile(type,tile,state);
    function reserveLanding(type) {
        const site=stage.outerBroken?stage.sites.barracks:stage.sites.outwork;
        if(site.camp!==guard)return;
        const interior=[], perimeter=[];
        for(const tile of state.tiles) {
            if(tile.r<GRIFFIN_AIRDROP_MIN_ROW || tile.camp!==guard || !isLandTravelTile(tile)
                || !canLand(type,tile) || tile.isPort || tile._campaignBridgeLinks)continue;
            if(getCityPoolTile(tile,state.tileMap)===site)interior.push(tile);
            else if(!tile.isUrban && hexDistance(tile,site)<=3)perimeter.push(tile);
        }
        const legal=interior.length?interior:perimeter;
        return legal.sort((a,b)=>hexDistance(a,site)-hexDistance(b,site)
            || b.r-a.r || a.q-b.q)[0];
    }
    function deploy(round,{onArrival}={}) {
        let arrivals=0;
        const breaches=new Set();
        for(const wave of waves) {
            if(spent.has(wave.id))continue;
            if(isNorthRaider(wave)) {
                // Strike the rear of an advancing army, not one still fighting for the gate.
                if(stage.sites.outwork.camp!==state.factions.crown
                    || round<Math.max(wave.round,stage.outerCapturedRound+2))continue;
            } else if(wave.round!==round)continue;
            spent.add(wave.id);
            if(stage.sites.barracks.camp!==guard || (!isNorthRaider(wave)&&stage.sites[wave.target]?.camp===guard)) continue;
            const fixed=!!wave.spawn;
            const tile=fixed?[wave.spawn,wave.fallback,wave.alternate].filter(Boolean).map(at)
                .filter(t=>!t?.isUrban && canLand(wave.type,t))
                .sort((a,b)=>Number(a.r<GRIFFIN_AIRDROP_MIN_ROW)-Number(b.r<GRIFFIN_AIRDROP_MIN_ROW))[0]
                :reserveLanding(wave.type);
            if(!tile) continue;
            // Regular reserves must wait a turn; the raiders can advance
            // as soon as their arrival presentation has completed.
            const unit=new Unit(wave.type,guard,tile,!wave.target,wave.id);
            if(wave.specialization) {
                unit._rank=wave.rank??2;
                unit.specializationKey=wave.specialization;
                unit._rebuildRankProfile({adjustResources:false});
                unit.hp=unit.displayHp=unit.maxHp;
                unit.remainingMP=unit.displaySpeed=unit.getEffectiveSpeed();
            }
            if(wave.target) {
                raidGoals.set(unit.id,stage.sites[wave.target]);
                breaches.add(wave.target);
            }
            if(onArrival)onArrival(tile,unit,wave);
            else spawnRecruitEffect(tile.x,tile.y);
            arrivals++;
            if(!wave.target)logMessage('近卫军增援：'+unit.config.name+'抵达。');
        }
        for(const _target of breaches)logMessage('近卫骑兵已从侧翼杀入！');
        if(arrivals&&!onArrival)playSound('spawn');
        return arrivals;
    }
    // Scripted turns bypass normal AI production. Muster at the gate itself
    // after its previous recruit has marched out, never in an adjacent hex.
    const reserveCity=()=>stage.sites.outwork.unit===stage.boss&&!stage.varoRetreated
        ?stage.sites.barracks:stage.sites.outwork;
    function reserveType() {
        const city=reserveCity();
        if(state.currentCamp!==guard || !isMechanicEnabled(state,'recruitment')
            || isCityDisabled(city) || city.camp!==guard || city.unit) return;
        const raiders=state.tiles.filter(t=>t.unit?.hp>0 && t.unit.camp!==guard
            && isLandTravelTile(t) && hexDistance(t,city)<=4);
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
            const city=reserveCity();
            state.selectedCityTile=city;
            recruitUnit(type);
            return !!city.unit;
        } finally {state.selectedCityTile=previous;}
    }
    function reinforceFreshSites(changed,{present=true,onArrival,maxArrivals=Infinity}={}) {
        let arrivals=0;
        const absent=changed.filter(tower=>tower.hp>0&&tower.tile&&!state.tiles.some(({unit})=>troopOnMap(unit)
            && unit.camp===guard&&hexDistance(unit.tile,tower.tile)===1));
        const groundBerth=tower=>state.tiles.some(tile=>!tile.unit&&!tile.isUrban
            && towerStation(state,tower.tile,'infantry',tile,guard));
        if(maxArrivals===1)absent.sort((a,b)=>Number(groundBerth(b))-Number(groundBerth(a)));
        for(const tower of absent) {
            // These two rotating slots are not an endless wave. A surviving
            // detachment moves to its new station and keeps all damage.
            if(!detachments.has(tower.id))detachments.set(tower.id,[]);
            const detachment=detachments.get(tower.id);
            const order=isLandTravelTile(tower.tile)?['infantry','destroyer']:['destroyer','infantry'];
            const placed=new Set();
            for(let i=0;i<TOWER_ESCORTS && arrivals<maxArrivals;i++) {
                const old=detachment[i];
                const live=troopOnMap(old);
                const row=[...placed].find(tile=>isLandTravelTile(tile))?.r;
                const northernDrop=({type,tile})=>onArrival&&type==='infantry'&&tile.r<GRIFFIN_AIRDROP_MIN_ROW;
                const sameRow=({type,tile})=>onArrival&&type==='infantry'&&tile.r===row;
                const berths=types=>types.flatMap(type=>state.tiles
                    .filter(tile=>!placed.has(tile) && (!tile.unit || tile.unit===old) && !tile.isUrban
                        && towerStation(state,tower.tile,type,tile,guard))
                    .map(tile=>({type,tile})))
                    .sort((a,b)=>(maxArrivals===1?order.indexOf(a.type)-order.indexOf(b.type):0)
                        || Number(northernDrop(a))-Number(northernDrop(b))
                        || hexDistance(a.tile,tower.tile)-hexDistance(b.tile,tower.tile)
                        || order.indexOf(a.type)-order.indexOf(b.type)||Number(sameRow(b))-Number(sameRow(a)));
                const choice=(live&&berths([old.type])[0])||berths(order)[0];
                if(!choice)continue;
                const {tile,type}=choice;
                if(live&&old.type===type) {
                    if(old.tile===tile) {placed.add(tile);continue;}
                    old.tile.unit=null;
                    old.tile=tile;tile.unit=old;
                    old.movePath=null;old.isEmbarked=false;
                    old.canAct=false;old.remainingMP=old.displaySpeed=0;
                } else {
                    // An inland station may have no berth for the former
                    // ship (or conversely no island for its infantry).
                    // Replace the slot, not the casualties it had suffered.
                    const health=live?old.hp/old.maxHp:1;
                    if(live)old.tile.unit=null;
                    const unit=new Unit(type,guard,tile,true,'tower-escort-'+tower.id+'-'+i);
                    unit.hp=unit.displayHp=Math.max(1,Math.round(unit.maxHp*health));
                    detachment[i]=unit;
                }
                placed.add(tile);
                if(onArrival)onArrival(tile,tile.unit);
                else if(present)spawnRecruitEffect(tile.x,tile.y);
                arrivals++;
            }
        }
        if(arrivals&&(present||onArrival)) {
            if(!onArrival)playSound('spawn');
            logMessage('近卫军换防，抵达供能塔外围。');
        }
        return arrivals;
    }

    function planTowerGuard(fixedIds) {
        const duty=new Map(),used=new Set(raidGoals.keys());
        const roster=state.tiles.map(t=>t.unit).filter(unit=>troopOnMap(unit)
            && unit.camp===guard && unit!==stage.boss);
        const towers=stage.towers.filter(tower=>tower.hp>0&&tower.tile?._campaignStructure===tower);
        for(const tower of towers) {
            const scored=[],aquatic=!isLandTravelTile(tower.tile);
            for(const unit of roster) {
                if(used.has(unit.id))continue;
                const close=hexDistance(unit.tile,tower.tile)===1;
                const fixed=fixedIds.has(unit.id)||!unit.config.speed||unit._campaignCanMove===false;
                if(close && (fixed || towerStation(state,tower.tile,unit,unit.tile,guard))) {
                    scored.push({unit,fixed,rank:fixed?-2:-1});
                } else if(!fixed && unit.canAct && !unit.isNewRecruit
                    && hexDistance(unit.tile,tower.tile)<=GUARD_TRAVEL_LIMIT+STATION_RADIUS) {
                    const route=towerRoute(state,unit,tower);
                    const distance=route.get(unit.tile);
                    if(distance!==undefined&&distance<=GUARD_TRAVEL_LIMIT)
                        scored.push({unit,fixed,rank:distance+Number(aquatic!==seaUnit(unit))});
                }
            }
            scored.sort((a,b)=>a.rank-b.rank);
            for(const {unit,fixed} of scored.slice(0,TOWER_ESCORTS)) {
                used.add(unit.id);
                if(!fixed)duty.set(unit,tower);
            }
        }
        return duty;
    }
    return {deploy,raidGoals,isNorthRaider,reserveType,muster,reinforceFreshSites,planTowerGuard};
}

function towerStation(state,site,unit,tile,camp) {
    return !!tile && tile!==site && hexDistance(tile,site)<=STATION_RADIUS && !tile.isCity && !tile.isPort
        && !tile._minePlanted && !tile._campaignBridgeLinks && !ferryKeepClear.has(tileCoordinateKey(tile))
        && !tile.installation && !isCitySiegeBlocked(tile,camp,state)
        && canUnitOccupyTile(unit,tile,state) && (seaUnit(unit)||isLandTravelTile(tile));
}

function towerRoute(state,unit,tower) {
    const passable=t=>t && (!t.unit || t.unit===unit || t.unit.camp===unit.camp)
        && !isCitySiegeBlocked(t,unit.camp,state)
        && canUnitOccupyTile(unit,t,state) && (seaUnit(unit)||isLandTravelTile(t));
    const positions=state.tiles.filter(t=>(!t.unit||t.unit===unit)
        && towerStation(state,tower.tile,unit,t,unit.camp));
    const close=positions.filter(t=>hexDistance(t,tower.tile)===1);
    if(close.length) {
        const distances=roadDistances(state,unit,close,passable);
        if(distances.has(unit.tile))return distances;
    }
    return roadDistances(state,unit,positions,passable);
}

export function nextTowerEscortStep(state,unit,tower) {
    if(!tower?.hp || tower.tile?._campaignStructure!==tower
        || hexDistance(unit.tile,tower.tile)===1&&towerStation(state,tower.tile,unit,unit.tile,unit.camp))return;
    const route=towerRoute(state,unit,tower);
    const current=route.get(unit.tile);
    if(current===undefined || current===0)return;
    const mobile=getMovableTiles(unit);
    let best=current,choice;
    for(const tile of mobile) {
        if(tile.isCity || tile.isPort || tile._minePlanted || tile._campaignBridgeLinks
            || ferryKeepClear.has(tileCoordinateKey(tile)))continue;
        const distance=route.get(tile);
        if(distance!==undefined&&distance<best) {best=distance;choice=tile;}
    }
    return choice;
}

// Preserve the two short crossings through the open waterway. Verify the
// native path too: an apparently safe landing can approach via deep water.
function griffinCrossing(state,unit,direction) {
    const ferries=new Set(GRIFFIN_FERRY_CELLS.map(({q,r})=>state.tileMap.get(q+','+r)));
    const allows=(from,to)=>{
        const fromLand=isLandTravelTile(from),toLand=isLandTravelTile(to);
        const forward=(to.r-from.r)*direction>0;
        const alongShallows=from.r===to.r&&(to.q-from.q)*direction>0
            && ferries.has(from)&&ferries.has(to);
        return (fromLand&&toLand) || ((forward||alongShallows)
            && (fromLand||ferries.has(from)) && (toLand||ferries.has(to)));
    };
    const passable=t=>t && (ferries.has(t)||isLandTravelTile(t)&&canUnitOccupyTile(unit,t,state));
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

// Cato covers the market and its approaches, not the advance on the gate.
// Only leave his post for a legal shot. Check every step of the native
// path: a dry destination alone would still allow a shortcut by water.
function defendSouthBank(state,unit,market,canHit) {
    const distance=tile=>hexDistance(tile,market);
    const posts=getMovableTiles(unit).filter(tile=>{
        if(distance(tile)>2 || GRIFFIN_SALVO_BATTERIES.some(p=>p.q===tile.q && p.r===tile.r))return false;
        for(let step=tile;step!==unit.tile;step=state.moveParents.get(step)?.parent) {
            if(!step || step.r<market.r || !isLandTravelTile(step))return false;
        }
        return true;
    }).sort((a,b)=>distance(a)-distance(b));
    return posts.find(tile=>getAttackableTilesFrom(unit,tile).some(canHit))
        || posts.find(tile=>distance(tile)<distance(unit.tile));
}

export function nextPetraStep(state,unit,stage,canHit) {
    if(unit.id==='cato')return defendSouthBank(state,unit,stage.sites.market,canHit);
    // The rest of the column takes the shallow passage and disembarks north.
    const objective=stage.outerBroken?stage.sites.barracks:stage.sites.outwork;
    const crossing=griffinCrossing(state,unit,-1);
    const mobile=getMovableTiles(unit).filter(t=>!t.isCity && crossing.follows(t));
    if(!mobile.length) return;
    const enemies=state.tiles.filter(t=>t.unit?.camp===state.factions.guard && t.unit.hp>0);
    const road=t=>crossing.passable(t) && (!crossing.ferries.has(t)||!t.unit||t.unit===unit);
    const distances=roadDistances(state,unit,[objective],road,crossing.allows);
    const rank=tile=>{
        // Boarding is not a fighting position, and the native transport
        // lock prevents a freshly landed unit from firing this turn.
        const targets=unit.isEmbarked||!isLandTravelTile(tile)?[]:
            (tile===unit.tile?getAttackableTiles(unit):getAttackableTilesFrom(unit,tile)).filter(canHit);
        const fire=targets.some(isLandTravelTile)?16:targets.length?9:0;
        const distance=distances.get(tile)??Infinity;
        // Keep the gun behind the screen rather than parking beside enemy
        // cavalry just because both squares offer the same shot.
        const contact=enemies.filter(t=>hexDistance(tile,t)===1).length;
        const guns=enemies.filter(t=>t.unit.type==='shoreBattery' && hexDistance(tile,t)<=t.unit.getEffectiveRange()).length;
        return fire-distance-(unit.type==='archer'?6*contact+2*guns:contact);
    };
    // Leave the boat as soon as the engine offers a reachable landing;
    // the two-hex channel has no reason to stage a turn on the second ford.
    const landings=unit.isEmbarked?mobile.filter(isLandTravelTile):[];
    let best=unit.isEmbarked?-Infinity:rank(unit.tile),destination;
    for(const tile of landings.length?landings:mobile) {
        const score=rank(tile);
        if(score>best) {best=score;destination=tile;}
    }
    return destination;
}

export function createNorthRaidTactics(state,outwork) {
    const crown=state.factions.crown;
    const neighbors=tile=>HEX_NEIGHBORS.map(([dq,dr])=>state.tileMap.get((tile.q+dq)+','+(tile.r+dr))).filter(Boolean);
    const targetable=tile=>isLandTravelTile(tile) && (tile.unit ? troopOnMap(tile.unit)&&tile.unit.camp===crown
        : tile.camp===crown && outwork.hp>0 && getCityPoolTile(tile,state.tileMap)===outwork);
    function priority(tile) {
        const enemy=tile.unit;
        if(!enemy)return tile===outwork?23:18;
        if(getUnitBaseType(enemy)==='archer') {
            const screen=neighbors(tile).filter(t=>troopOnMap(t.unit) && t.unit.camp===crown
                && ['infantry','cavalry'].includes(getUnitBaseType(t.unit))).length;
            return 40-8*screen+(1-enemy.hp/enemy.maxHp);
        }
        return (tile===outwork?16:10)+4*(1-enemy.hp/enemy.maxHp);
    }
    function pick(tiles) {
        return tiles.filter(targetable).sort((a,b)=>priority(b)-priority(a))[0];
    }
    const attack=unit=>pick(getAttackableTiles(unit,{forAiAction:true}));
    function advance(unit,current) {
        const mobile=getMovableTiles(unit).filter(tile=>{
            if(tile.isCity && tile!==outwork)return false;
            for(let step=tile;step!==unit.tile;step=state.moveParents.get(step)?.parent) {
                if(!step || !isLandTravelTile(step))return false;
            }
            return true;
        });
        if(!mobile.length)return;
        const reclaim=outwork.camp===crown&&outwork.hp<=0&&!outwork.unit;
        const targets=state.tiles.filter(targetable);
        const range=unit.getEffectiveRange();
        const remaining=tile=>state.moveParents.get(tile)?.remaining??0;
        const actions=mobile.flatMap(tile=>{
            if(reclaim && tile===outwork)return [{tile,score:27}];
            if(!targets.some(t=>hexDistance(t,tile)<=range))return [];
            const shot=pick(getAttackableTilesFrom(unit,tile));
            return shot?[{tile,score:priority(shot)}]:[];
        }).sort((a,b)=>b.score-a.score||remaining(b.tile)-remaining(a.tile));
        if(actions[0] && (!current || actions[0].score>priority(current)))return actions[0].tile;
        if(current)return;
        const passable=t=>t && (!t.unit || t.unit===unit) && isLandTravelTile(t)
            && canUnitOccupyTile(unit,t,state) && !isCitySiegeBlocked(t,unit.camp,state);
        // Without a shot this turn, close on the nearest promising gun or
        // Crown-held gate. The path must reach a real assault hex.
        let best=-Infinity,destination;
        for(const target of reclaim?[outwork,...targets]:targets) {
            const stands=target===outwork&&reclaim?[outwork]:neighbors(target).filter(t=>
                passable(t) && getAttackableTilesFrom(unit,t).includes(target));
            if(!stands.length)continue;
            const path=roadDistances(state,unit,stands,passable);
            const distance=t=>path.get(t)??Infinity;
            for(const tile of mobile) {
                const n=distance(tile);
                if(n>=distance(unit.tile))continue;
                const score=(target===outwork&&reclaim?27:priority(target))-5*n+remaining(tile)*.1;
                if(score>best) {best=score;destination=tile;}
            }
        }
        return destination;
    }
    return {attack,advance};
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
    const remaining=t=>state.moveParents.get(t)?.remaining??0;
    function approach(objectives,entry) {
        const positions=state.tiles.filter(t=>passable(t) && (!crossing || isLandTravelTile(t)) && (t===entry
            || objectives.some(enemy=>hexDistance(t,enemy)<=range)
                && getAttackableTilesFrom(unit,t).some(target=>objectives.includes(target))));
        const distances=roadDistances(state,unit,positions,passable,crossing?.allows);
        const distance=t=>distances.get(t)??Infinity;
        return mobile.filter(t=>distance(t)<distance(unit.tile))
            .sort((a,b)=>distance(a)-distance(b)||remaining(b)-remaining(a))[0];
    }
    return approach(targets,goal);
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
