import { hexDistance } from '../../../rules/hex.js';
import { getRound, getRoundIndex } from '../../../rules/turns.js';
import { palaceWalkDistances } from './palaceWalls.js';
import { UNIT_CONFIG } from '../../../rules/units.js';

export const TREASURY_REWARD = 15;
export const PHASES = Object.freeze([
    null,
    {name:'摄政余威',ability:'蛊惑人心',bonus:30,guards:[]},
    {name:'宫门铁律',ability:'王庭禁令',bonus:60,guards:[
        ['infantry','garrisonInfantry',2],['infantry','garrisonInfantry',2],['archer','fieldGun',2]
    ]},
    {name:'孤臣攻心',ability:'紫旌夺心',bonus:90,guards:[
        ['infantry','garrisonInfantry',3],['infantry','garrisonInfantry',3],
        ['cavalry','heavyCavalry',3],['archer','fieldGun',2]
    ]}
]);
export const at = (state,q,r) => state.tileMap.get(q+','+r);
export const alive = (state,camp) => state.tiles.map(t=>t.unit).filter(u=>u?.hp>0 && (!camp || u.camp===camp));
const byProximity = (a,b,tile) => hexDistance(a.tile,tile)-hexDistance(b.tile,tile);
const byRank = (a,b) => (b._rank||0)-(a._rank||0);

export function setPhase(boss,number) {
    const phase = PHASES[number];
    boss._regentPhase = number;
    boss.hp = boss.maxHp = boss.displayHp = Math.round(boss._regentBaseHp*(100+phase.bonus)/100);
    boss._campaignEffects = boss._campaignEffects.filter(e=>e.id!=='regency');
    boss._campaignEffects.push({id:'regency',name:phase.name,emoji:'⚜️',
        desc:'第 '+number+' 阶段 · '+phase.ability+'。生命上限 +'+phase.bonus+'%。'});
}

export function selectTargets(state,boss,{opening=false,previous=null}={}) {
    const crown = alive(state,state.factions.crown);
    const throne = at(state,6,0);
    if (boss._regentPhase === 1) {
        return crown.filter(u=>u.morale>=2).sort((a,b)=>byProximity(a,b,boss.tile)||byRank(a,b)).slice(0,3);
    }
    const ids = ['agrius','marcus','cato'];
    const generals = [...crown,...(state.factions.petra ? alive(state,state.factions.petra) : [])].filter(u=>ids.includes(u.id));
    if (boss._regentPhase === 3) {
        const regular = crown.filter(u=>!u.isCommanderUnit && !u.config?.building && !u._constructionScaffold);
        if (regular.length) return regular.sort((a,b)=>byProximity(a,b,throne)||byRank(a,b)).slice(0,1);
    }
    if (opening && boss._regentPhase === 2) {
        return generals.sort((a,b)=>ids.indexOf(a.id)-ids.indexOf(b.id)).slice(0,1);
    }
    // Never chain the same person twice in succession if a free alternative
    // exists. When everybody is chained, refresh the shortest remaining lock.
    return generals.sort((a,b)=>Number(!!a._irisLock)-Number(!!b._irisLock)
        ||Number(a.id===previous)-Number(b.id===previous)
        ||(a._irisLock||0)-(b._irisLock||0)||byProximity(a,b,throne)).slice(0,1);
}

export function lowerMorale(state,target,value) {
    target.morale = value;
    target.moraleBoostUntil = 0;
    // Penalties expire at the beginning of a round. A cast on the enemy's
    // turn must still affect two future player turns, not just the first.
    target.moralePenaltyUntil = getRoundIndex(state)+2+(state.currentCamp===target.camp ? 0 : 1);
    if (value === 1) target._irisWhisperUntil = target.moralePenaltyUntil;
    if (value === 0) target.canAct = false;
}

export function emptyNear(state,center,maxDistance,preferred=[],exclude=null) {
    const priority = tile => {
        const i = preferred.findIndex(([q,r])=>q===tile.q && r===tile.r);
        return i<0 ? 100 : i;
    };
    const rooms=state._campaignBlockedEdges ? palaceWalkDistances(state.tileMap,state._campaignBlockedEdges,center) : null;
    const distance=t=>rooms ? (rooms.get(t) ?? Infinity) : hexDistance(t,center);
    return state.tiles.filter(t=>!t.unit && t!==exclude && !t.isCity && distance(t)<=maxDistance)
        .sort((a,b)=>priority(a)-priority(b)||distance(a)-distance(b)
            ||a.q-b.q||Math.abs(a.r)-Math.abs(b.r));
}

export function relocate(state,unit,tile) {
    if (unit.tile === tile) return;
    if (tile.unit) {
        // A pre-emptive occupation cannot erase a soldier or veto the
        // prescribed landing. Displace the occupant to the closest free tile.
        const neighbor = emptyNear(state,tile,Infinity)[0];
        if (!neighbor) throw new Error('王座厅周围没有可让行的地块');
        relocate(state,tile.unit,neighbor);
    }
    if (unit.tile.unit === unit) unit.tile.unit=null;
    unit.tile=tile;tile.unit=unit;unit.movePath=null;
}

export function planBodyguard(state,phase) {
    const throne = at(state,6,0);
    const spaces = emptyNear(state,throne,3,[[5,0],[5,1],[6,-1],[7,0]]);
    return PHASES[phase].guards.slice(0,spaces.length).map((spec,i)=>({
        spec,tile:spaces[i],distance:hexDistance(spaces[i],throne)
    }));
}

export function takeTreasury(state,flags) {
    if (flags.has('treasury') || at(state,-1,-4).camp!==state.factions.crown) return false;
    flags.add('treasury');
    state.playerGold.crown+=TREASURY_REWARD;
    state.playerGold.guard=Math.max(0,state.playerGold.guard-TREASURY_REWARD);
    return true;
}

const PALACE_AMBUSHES = Object.freeze([
    {key:'outer',when:({front,flags})=>front>=-3 || flags.has('treasury'),points:[
        [0,-3,'infantry','garrisonInfantry',2],[0,3,'infantry','assaultInfantry',2]
    ]},
    {key:'stairs',when:({front})=>front>=2,points:[
        [4,-1,'infantry','assaultInfantry',2],[4,1,'archer','fieldGun',2]
    ]},
    {key:'chapel',when:({front,round,phase})=>round>=4 && (front>=1 || phase>=2 || round>=6),raid:true,points:[
        [-3,4,'cavalry','lightCavalry',3],[-4,5,'cavalry','heavyCavalry',2]
    ]}
]);

export function springPalaceAmbushes(state,flags,spawn,phase=1,frontier=-Infinity) {
    const front=Math.max(frontier,...alive(state,state.factions.crown).map(u=>u.tile.q));
    const round=getRound(state), fresh=[];
    let mainWaveShown=false;
    for(const wave of PALACE_AMBUSHES) {
        const key='ambush:'+wave.key;
        if(flags.has(key+':done'))continue;
        if(!flags.has(key) && !wave.when({front,flags,round,phase}))continue;
        flags.add(key);
        if(!wave.raid && mainWaveShown)continue; // rushing both lines does not stack two waves at once
        const batch=[];
        for (const [i,[q,r,...spec]] of wave.points.entries()) {
            const marker=key+':'+i;
            if(flags.has(marker))continue;
            const origin=at(state,q,r);
            const tile=origin?.unit || origin?.isCity ? emptyNear(state,origin,2)[0] : origin;
            if(!tile)continue; // a fully blocked pocket retries next guard turn
            const unit=spawn(spec,tile,'ambush-'+wave.key+'-'+i);
            if(!unit)continue;
            flags.add(marker);
            if(wave.raid)unit._chapelRaid=true;
            batch.push(unit);
        }
        if(wave.points.every((_,i)=>flags.has(key+':'+i)))flags.add(key+':done');
        if(batch.length) {
            if(!wave.raid)mainWaveShown=true;
            fresh.push({key:wave.key,units:batch});
        }
    }
    return fresh;
}

export function reinforceWings(state,spawn) {
    const round=getRound(state),guard=state.factions.guard;
    const north=at(state,8,-3),south=at(state,8,3);
    const sent=[];
    function muster(city,spec,id) {
        const price=UNIT_CONFIG[spec[0]].cost;
        if (city.camp!==guard || state.playerGold.guard<price) return;
        const exit = spec[0]==='cavalry' ? at(state,7,3) : null;
        const space = exit && !exit.unit ? exit : !city.unit ? city : emptyNear(state,city,1)[0];
        if (!space) return;
        const unit=spawn(spec,space,id+'-'+round);
        state.playerGold.guard-=price;
        sent.push(unit);
        return unit;
    }
    if (round>=6 && round%3===0) {
        const cavalry=muster(south,['cavalry','lightCavalry',3],'chapel-raid');
        if (cavalry) cavalry._chapelRaid=true;
    }
    if (round%2===0) {
        const spec=['infantry','garrisonInfantry',2];
        // Without treasury supply the surviving wings must split a single
        // muster; the two barracks still check for funds every other round.
        const supplied=at(state,-1,-4).camp===guard;
        const order=round%4===0 ? [south,north] : [north,south];
        for (const city of order) {
            if (muster(city,spec,city===north?'north':'south') && !supplied) break;
        }
    }
    return sent;
}
