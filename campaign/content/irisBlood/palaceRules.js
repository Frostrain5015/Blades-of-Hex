import { presentConversion } from '../../../js/conversionFeedback.js';
import { REGENT_PHASE3_HP_CAP } from './regencyPhaseThree.js';
import { HEX_NEIGHBORS, hexDistance } from '../../../rules/hex.js';
import { getRound, getRoundIndex } from '../../../rules/turns.js';
import { getBaseMorale, lowerBaseMorale } from '../../../rules/morale.js';
import { palaceWalkDistances } from './palaceWalls.js';
import { retirePetraToCrown } from './petraSuccession.js';
import { UNIT_CONFIG } from '../../../rules/units.js';

export const TREASURY_REWARD = 15;
export const REGENT_WHISPER_DAMAGE_RATIO = 0.10;
export const PHASES = Object.freeze([
    null,
    {
        name:'窃座惑众之言', ability:'窃座惑众之言', maxHp:400, guards:[],
        passive:{
            id:'regent-phase-1', name:'窃座惑众之言', emoji:'⚜️',
            desc:`每回合蛊惑至多 3 个敌方单位，使其士气下降，并造成其最大生命值 ${Math.round(REGENT_WHISPER_DAMAGE_RATIO*100)}% 的魔法伤害。`
        }
    },
    {
        name:'紫电镇殿之律', ability:'紫电镇殿之律', maxHp:500,
        guards:[['infantry','garrisonInfantry',2],['archer','fieldGun',2]],
        passive:{
            id:'regent-phase-2', name:'紫电镇殿之律', emoji:'⚡',
            desc:'每回合降下紫电造成范围伤害并禁锢 1 名敌方将领（持续 3 回合）；可由阿德里安的【真王敕令】解除。'
        }
    },
    {
        name:'逆旌夺心之冕', ability:'逆旌夺心之冕', maxHp:600,
        guards:[['cavalry','heavyCavalry',3],['archer','fieldGun',2]],
        passive:{
            id:'regent-phase-3', name:'逆旌夺心之冕', emoji:'🔮',
            desc:'每回合随机策反 1～2 个敌军单位，使其为摄政府作战（持续 3 回合）；可由阿德里安的【真王敕令】唤回。'
        }
    }
]);
export const at = (state,q,r) => state.tileMap.get(q+','+r);
export const alive = (state,camp) => state.tiles.map(t=>t.unit).filter(u=>u?.hp>0 && (!camp || u.camp===camp));
function drawTargets(pool,count,rng) {
    const size=Math.min(count,pool.length);
    for(let i=0;i<size;i++) {
        const j=i+rng.int(pool.length-i);
        [pool[i],pool[j]]=[pool[j],pool[i]];
    }
    return pool.slice(0,size);
}

export function setPhase(boss,number,{refill=true}={}) {
    const phase = PHASES[number];
    boss._regentPhase = number;
    boss.maxHp = phase.maxHp;
    boss._campaignUnitPassive = phase.passive;
    if (number === 3) boss._campaignHpLossCapRatio = REGENT_PHASE3_HP_CAP;
    else delete boss._campaignHpLossCapRatio;
    if (refill) boss.hp = boss.displayHp = boss.maxHp;
}

const PRESSURE = 'regent-pressure';
const isTroop=unit=>unit?.hp>0 && !unit._constructionScaffold && !unit._engineerScaffold;
function canBeTurned(state,unit) {
    return isTroop(unit) && (unit.camp===state.factions.crown || unit.camp===state.factions.petra)
        && unit.id!=='adrian' && unit.id!=='cato';
}

export function edictSplashTiles(state,{q,r}) {
    return HEX_NEIGHBORS.map(([dq,dr])=>at(state,q+dq,r+dr)).filter(Boolean);
}

export function selectTargets(state,boss) {
    const {crown,petra}=state.factions;
    const opponents=alive(state).filter(u=>u.camp===crown || u.camp===petra);
    if (boss._regentPhase === 1) {
        return drawTargets(opponents.filter(isTroop),3,state.rng);
    }
    if (boss._regentPhase === 2) {
        const generals=opponents.filter(u=>['agrius','marcus'].includes(u.id));
        const mobile=generals.filter(u=>!u._irisLock);
        const fresh=mobile.filter(u=>u.id!==boss._irisPreviousLock);
        if(mobile.length) return drawTargets(fresh.length ? fresh : mobile,1,state.rng);
        // Only punish an uncleared pair of chains; do not renew the king's lock.
        if(!generals.length) return [];
        const adrian=opponents.find(u=>u.id==='adrian' && !u._irisLock);
        return adrian ? [adrian] : [];
    }
    if (boss._regentPhase === 3) {
        const pool=opponents.filter(u=>canBeTurned(state,u));
        return drawTargets(pool,pool.length>1 ? 1+state.rng.int(2) : pool.length,state.rng);
    }
    return [];
}

// The smoke marks the victims first. Only the reveal transfers command, not
// the city they stand in: this is a reversible status, not a city capture.
export function markRegentPressure(state,unit) {
    if (!canBeTurned(state,unit) || unit._campaignEffects.some(e=>e.id===PRESSURE)) return;
    unit._campaignEffects.push({id:PRESSURE,name:'逆旌夺心之冕',emoji:'🔮',
        desc:'受塞维鲁的【逆旌夺心之冕】控制，为摄政府作战。阿德里安可在 3 格内以【真王敕令】唤回这支部队。'});
}

export function turnToRegent(state,unit) {
    if (!canBeTurned(state,unit) || !unit._campaignEffects.some(e=>e.id===PRESSURE)) return;
    unit._irisRegencyCamp=unit.camp;
    unit.camp=state.factions.guard;
    presentConversion(unit,unit._irisRegencyCamp,state);
    unit.morale=2;
    unit.moralePenaltyUntil=unit.moraleBoostUntil=0;
    unit.canAct=state.currentCamp===unit.camp && !unit._imprisoned && unit._campaignCanAct!==false;
}

export function clearRegentPressure(unit) {
    unit._campaignEffects=unit._campaignEffects.filter(e=>e.id!==PRESSURE);
    if (unit._irisRegencyCamp) {
        unit.camp=unit._irisRegencyCamp;
        delete unit._irisRegencyCamp;
    }
}

export function applyWhisperHits(state,targets) {
    const affected=[];
    for (const unit of targets) {
        if (!isTroop(unit) || (unit.camp!==state.factions.crown && unit.camp!==state.factions.petra)) continue;
        // A Guard-turn cast precedes two full turns for the affected factions.
        const expiry=getRoundIndex(state)+2+(state.currentCamp===unit.camp ? 0 : 1);
        const morale=lowerBaseMorale(unit,expiry);
        if (morale===1) unit._irisWhisperUntil=unit.moralePenaltyUntil;
        else delete unit._irisWhisperUntil;
        affected.push(unit);
    }
    return affected;
}

// Palace-only consequences before the common faction retirement.
export function absorbPetraAfterCato(state) {
    const {crown,petra}=state.factions;
    if(!petra.active)return false;
    const expiry=getRoundIndex(state)+2+Number(state.currentCamp!==crown);
    for(const unit of alive(state)) {
        const original=unit._irisRegencyCamp||unit.camp;
        // Even a coerced Petra soldier changes to Crown, and later cleansing
        // cannot return that soldier to the defeated faction.
        if(unit._irisRegencyCamp===petra)clearRegentPressure(unit);
        if(original===crown||original===petra)lowerBaseMorale(unit,expiry);
    }
    return retirePetraToCrown(state);
}

export function resetPalaceMorale(unit) {
    // Only reset the underlying demoralization; positional pressure is
    // recomputed from the live units by the caller.
    if (getBaseMorale(unit)<2) unit.morale=2;
    unit.moralePenaltyUntil=0;
    delete unit._irisWhisperUntil;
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
    const spaces = emptyNear(state,throne,3,[[5,1],[6,1],[7,0],[7,1]]);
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
        [0,3,'infantry','garrisonInfantry',2],[1,2,'infantry','assaultInfantry',2]
    ]},
    {key:'stairs',when:({front})=>front>=2,points:[
        [4,1,'infantry','assaultInfantry',2],[5,1,'archer','fieldGun',2]
    ]},
    {key:'chapel',when:({front,round,phase})=>round>=4 && (front>=1 || phase>=2 || round>=6),raid:true,points:[
        [-3,4,'cavalry','lightCavalry',3],[-4,5,'cavalry','heavyCavalry',2]
    ]}
]);

export function springPalaceAmbushes(state,flags,spawn,phase=1,frontier=-Infinity) {
    const front=Math.max(frontier,...alive(state,state.factions.crown).map(u=>u.tile.q));
    const round=getRound(state), issued='ambush:issued:'+round;
    const pending=PALACE_AMBUSHES.filter(wave=>{
        const key='ambush:'+wave.key;
        if(flags.has(key+':done') || (!flags.has(key) && !wave.when({front,flags,round,phase})))return false;
        flags.add(key); // an unlocked pocket remains queued even if the player pulls back
        return true;
    }).sort((a,b)=>Number(!!b.raid)-Number(!!a.raid));
    if(flags.has(issued))return [];
    for(const wave of pending) {
        const key='ambush:'+wave.key;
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
            flags.add(issued);
            if(wave.points.every((_,j)=>flags.has(key+':'+j)))flags.add(key+':done');
            // Exactly one reserve joins per Guard turn, even if several pockets unlocked.
            return [{key:wave.key,units:[unit]}];
        }
    }
    return [];
}

export function reinforceWings(state,spawn) {
    const round=getRound(state),guard=state.factions.guard;
    const north=at(state,8,-3),south=at(state,8,3);
    const sent=[];
    function muster(city,spec,id) {
        const price=UNIT_CONFIG[spec[0]].cost;
        if (city?.camp!==guard || state.playerGold.guard<price) return;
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
        if (cavalry) { cavalry._chapelRaid=true; return sent; }
    }
    // The stronger southern wing pays for one unit at a time; treasury loss
    // spaces further paid musters out without ever making them impossible.
    const supplied=at(state,-1,-4).camp===guard;
    if (round>1 && round%(supplied?2:3)===0) {
        const spec=['infantry','garrisonInfantry',2];
        if(!muster(south,spec,'south'))muster(north,spec,'north');
    }
    return sent;
}
