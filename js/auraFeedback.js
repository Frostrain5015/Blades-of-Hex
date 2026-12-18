import { HEX_NEIGHBORS } from '../rules/hex.js';
import { COMMANDER_CONFIG } from '../rules/commanders.js';
import { isFriendly } from '../rules/diplomacy.js';
import { areCommanderMechanicsSuppressed } from '../rules/movement.js';
import { isMechanicEnabled } from '../rules/mechanics.js';
import { isConcealmentActive, concealmentViewers } from '../rules/concealmentVisibility.js';
import { getCommanderAuraDefenseBonus, getCommanderFieldDefenseBonus, getStallerSnareLayers } from './commanderInterface.js';
import { enqueueResultFloatText } from './floatTexts.js';

const GUARD=1, COURAGE=2, FIELD=4;
const ADJACENT=[[0,0],...HEX_NEIGHBORS];
const FIELD_OFFSETS=(()=>{
    const range=COMMANDER_CONFIG.staller.balance.range, offsets=[];
    for(let q=-range;q<=range;q++)for(let r=-range;r<=range;r++) {
        if(Math.max(Math.abs(q),Math.abs(r),Math.abs(q+r))<=range)offsets.push([q,r]);
    }
    return offsets;
})();
const STATS=['guardDefense','guardSharing','courageDamage','courageMorale','stallerDefense','snare'];
const NO_AURA=Object.freeze({});
const active=(unit,id)=>unit?.hp>0 && unit.commander===id && !areCommanderMechanicsSuppressed(unit);

function collectCandidateMasks(state,{capture=null,before=null}={}) {
    const masks=new Map();
    for (const {unit} of state.tiles || []) {
        if (!(unit?.hp>0) || !unit.tile) continue;
        if (capture) capture.set(unit.id,NO_AURA);
        const previous=before?.get(unit.id);
        // Previously affected survivors may have lost their last covering source.
        if (previous && previous!==NO_AURA && !masks.has(unit)) masks.set(unit,0);
        const mask=unit.commander==='ironGuard' && unit._shield>0 && !areCommanderMechanicsSuppressed(unit) ? GUARD
            : active(unit,'paladin') ? COURAGE : active(unit,'staller') ? FIELD : 0;
        if (!mask) continue;
        const offsets=mask===FIELD ? FIELD_OFFSETS : ADJACENT;
        const {q,r}=unit.tile;
        for (const [dq,dr] of offsets) {
            const target=state.tileMap.get(`${q+dq},${r+dr}`)?.unit;
            if (target?.hp>0 && target.tile) masks.set(target,(masks.get(target)||0)|mask);
        }
    }
    return masks;
}

function auraResults(unit,state,mask,moraleEnabled) {
    if (!mask) return NO_AURA;
    const result={};
    if (mask & COURAGE) {
        let blessed=active(unit,'paladin'), brave=false;
        const {q,r}=unit.tile;
        for (const [dq,dr] of HEX_NEIGHBORS) {
            const other=state.tileMap.get(`${q+dq},${r+dr}`)?.unit;
            if (!active(other,'paladin')) continue;
            blessed ||= other.camp===unit.camp;
            brave ||= moraleEnabled && isFriendly(state,other.camp,unit.camp);
            if (blessed && (brave || !moraleEnabled)) break;
        }
        if (blessed) result.courageDamage=1;
        if (brave) result.courageMorale=1;
    }
    if (mask & GUARD) {
        const defense=getCommanderAuraDefenseBonus(unit);
        if (defense) result.guardDefense=defense;
        if (unit.commander!=='ironGuard' && unit._findAdjacentFriendlyIronGuard?.()) result.guardSharing=1;
    }
    if (mask & FIELD) {
        const defense=getCommanderFieldDefenseBonus(unit.tile,unit.camp,state.tileMap);
        if (defense) result.stallerDefense=defense;
        if (unit._campaignCanMove!==false && !unit._isImmobile) {
            const snare=getStallerSnareLayers(unit.tile,unit.camp,state.tileMap);
            if (snare) result.snare=snare;
        }
    }
    return Object.keys(result).length ? result : NO_AURA;
}

// One occupied-tile pass keeps currently unbuffed identities; only source
// footprints need neighboring cells, even when most of the board is occupied.
export function captureAuraResults(state) {
    if (!state?.tileMap || state._replayMode) return null;
    const snapshot=new Map();
    const masks=collectCandidateMasks(state,{capture:snapshot});
    const moraleEnabled=isMechanicEnabled(state,'morale');
    for (const [unit,mask] of masks) snapshot.set(unit.id,auraResults(unit,state,mask,moraleEnabled));
    return snapshot;
}

function getPresentationPoint(state,unit,delayMs) {
    const {x,y,q,r}=unit.tile;
    if (!isConcealmentActive(unit,state)) return {x,y,q,r,delayMs};
    const visibleToCampKeys=concealmentViewers(unit,state);
    return visibleToCampKeys.length ? {x,y,q,r,delayMs,concealmentUnitId:unit.id,visibleToCampKeys} : null;
}

export function presentAuraResult(state,unit,stat,before,after,delayMs=0) {
    if (!unit?.tile || unit.hp<=0 || state._replayMode || before===after) return;
    const point=getPresentationPoint(state,unit,delayMs);
    if (point) return enqueueResultFloatText({result:'auraChange',stat,before,after,...point},{gs:state});
}

export function presentAuraChanges(state,before,delayForUnit=()=>0) {
    if (!before?.size || !state?.tileMap || state._replayMode) return;
    const masks=collectCandidateMasks(state,{before});
    const moraleEnabled=isMechanicEnabled(state,'morale');
    for (const [unit,mask] of masks) {
        const old=before.get(unit.id);
        if (!old) continue; // Initial placement itself is not an in-match transition.
        const next=auraResults(unit,state,mask,moraleEnabled);
        if (old===NO_AURA && next===NO_AURA) continue;
        let point;
        for (const stat of STATS) {
            const previous=old[stat]||0, following=next[stat]||0;
            // Leaving the aura is the status ending, not a new standalone result.
            if (previous===following || following===0) continue;
            if (point===undefined) point=getPresentationPoint(state,unit,delayForUnit(unit));
            if (!point) break;
            enqueueResultFloatText({result:'auraChange',stat,before:previous,after:following,...point},{gs:state});
        }
    }
}
