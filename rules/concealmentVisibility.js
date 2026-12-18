import { campToKey } from './camps.js';
import { getFactionKeys, isFriendly } from './diplomacy.js';
import { getRoundIndex } from './turns.js';
import { getSpecializationAbilityValue } from './units.js';
import { isStealthGuerrilla, isStealthSubmarine, isTileVisible, isUnitVisibleToCamp } from './visibility.js';

export function isConcealmentActive(unit,state) {
    return isStealthGuerrilla(unit) || (isStealthSubmarine(unit) && unit._submarineAttackExposed!==true
        && !(unit.tile?.isPort && Number(unit._submarinePortRevealUntilRound)>(getRoundIndex(state)||0)));
}

export function canViewConcealment(unit,viewer,state) {
    const key=campToKey(viewer);
    return !!unit?.tile && key!=='neutral' && !!state?.factions?.[key]
        && isUnitVisibleToCamp(unit,key,state)
        && (campToKey(unit.camp)===key || isTileVisible(unit.tile,key,state));
}

export function concealmentViewers(unit,state) {
    return getFactionKeys(state).filter(key=>canViewConcealment(unit,key,state));
}

// Use the same visibility rule on the wire representation. Do not trust an
// effect's audience alone or send coordinates for a missing, moved or detected unit.
function fromWire(snapshot) {
    const tiles=(snapshot.tiles||[]).map(tile=>{
        if(!tile?.unit)return tile;
        const u=tile.unit;
        const coords={...tile,s:-tile.q-tile.r};
        return {...coords,unit:{
            ...u,camp:u.campKey,tile:coords,_submarineAttackExposed:u.submarineAttackExposed,
            _submarinePortRevealUntilRound:u.submarinePortRevealUntilRound,
            _guerrillaHiddenThroughRound:u.guerrillaHiddenThroughRound,
            getSpecializationAbility:key=>getSpecializationAbilityValue(u,key)
        }};
    });
    const sets=(source,scouts=false)=>Object.fromEntries(Object.entries(source||{}).map(([key,values])=>[
        key,new Set(Array.isArray(values) ? (scouts ? values.map(pair=>pair?.[0]) : values) : [])
    ]));
    return {...snapshot,tiles,visibleTiles:sets(snapshot.visibleTiles),scoutReveals:sets(snapshot.scoutReveals,true)};
}

export function createPrivateFloatFilter(effects,snapshot,actionType) {
    const legacy=actionType==='guerrillaConcealment' && effects;
    const entries=Array.isArray(effects?.floatTexts)?effects.floatTexts:[];
    if (!legacy && !entries.some(text=>text?.tone==='concealment'||text?.visibleToCampKeys)) return ()=>effects;
    const state=fromWire(snapshot);
    const units=new Map(state.tiles.flatMap(tile=>tile?.unit?[[String(tile.unit.id),tile.unit]]:[]));
    const approved=new Map(entries.filter(text=>text?.tone==='concealment'||text?.visibleToCampKeys).map(text=>{
        const unit=text.concealmentUnitId==null ? null : units.get(String(text.concealmentUnitId));
        const viewers=unit?.tile.q===text.q && unit?.tile.r===text.r && isConcealmentActive(unit,state)
            && Array.isArray(text.visibleToCampKeys)
            ? new Set(text.visibleToCampKeys.filter(key=>canViewConcealment(unit,key,state))) : new Set();
        return [text,viewers];
    }));
    return key=>{
        if (legacy) {
            const unit=state.tiles.find(tile=>tile?.q===effects.q&&tile?.r===effects.r)?.unit;
            if (!unit || !isStealthGuerrilla(unit)
                || (effects.unitId!=null && String(effects.unitId)!==String(unit.id))
                || !canViewConcealment(unit,key,state)) return null;
        }
        const visible=entries.filter(text=>!approved.has(text)||approved.get(text).has(key));
        const {floatTexts,...rest}=effects;
        return visible.length?{...rest,floatTexts:visible}:Object.keys(rest).length?rest:null;
    };
}

export function concealmentHostiles(unit,state) {
    return getFactionKeys(state).filter(key=>key!=='neutral' && !isFriendly(state,unit.camp,key));
}
