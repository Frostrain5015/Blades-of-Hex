// Client-local scenario policy; ordinary matches never install one.
const byMap = new WeakMap();
const actions = new WeakMap();

export const WATCHER_DEFENSE_REDUCTION = 0.30;
export const WATCHER_MOVEMENT_REDUCTION = 3;

export function setWatcherMovement(unit, active) {
    const prior=unit?._irisWatcherMove;
    if (!unit?.getEffectiveSpeed || active===Boolean(prior)) return;
    const raw=unit.remainingMP||0;
    const oldCap=unit.getEffectiveSpeed();
    if(active) unit._irisWatcherMove={debt:0};
    else delete unit._irisWatcherMove;
    const cap=unit.getEffectiveSpeed();
    let current=raw+cap-oldCap;
    if(active) {
        // If the curse cuts more allowance than was left, keep the overspend
        // privately. Clearing the curse must not recreate already-spent MP.
        unit._irisWatcherMove.debt=Math.max(0,-current);
    } else {
        current-=prior.debt;
        if(prior.halted || unit.canAct===false || unit._campaignCanAct===false
            || unit._campaignCanMove===false || unit._isImmobile || unit._imprisoned
            || unit._irisLock || unit._campaignImprisoned || unit.morale===0) current=raw;
    }
    unit.remainingMP=unit.displaySpeed=Math.min(cap,Math.max(0,current));
}

export function hasWatcherMark(state, unit) {
    return state?._royalWatcher?.marked(unit) === true;
}

export function applyWatcherDefense(state, unit, defense) {
    // Subtract percentage points before any native cap or anti-air layer.
    // Negative ordinary defense is valid; shields and interception stay separate.
    return hasWatcherMark(state,unit) ? defense - WATCHER_DEFENSE_REDUCTION : defense;
}

export function installCampaignCombat(state, policy) {
    state._campaignCombat = policy;
    const map=state.tileMap, record={state,policy};
    if (map) byMap.set(map, record);
    return () => {
        if (state._campaignCombat === policy) delete state._campaignCombat;
        if (byMap.get(map) === record) byMap.delete(map);
    };
}

export function campaignProtected(state, tile, unit = null) {
    if (!tile && !unit) return false;
    const scope = actions.get(state);
    const snapshot = scope?.protection;
    if (snapshot) return unit ? snapshot.units.has(unit) : snapshot.tiles.has(tile);
    return !!state?._campaignCombat?.protects?.(tile, unit);
}

// Opt-in infinite group ward: damage, capture and status effects still fail,
// but players can elect to attack and get a shield block at contact.
export function campaignBlocksAttack(state, tile, unit = null) {
    return state?._campaignCombat?.showProtectedAttackBlock === true && campaignProtected(state, tile, unit);
}

// Finite campaign shields consume real, already-resolved attack power.
export function absorbCampaignWard(state,tile,unit,damage,impact={}) {
    if (!(damage>0) || !tile) return 0;
    return state?._campaignCombat?.absorbWard?.(tile,unit,damage,impact) || 0;
}

export function campaignCityProtected(tileMap, tile) {
    const scope=byMap.get(tileMap);
    return !!(scope && scope.state._campaignCombat===scope.policy && campaignProtected(scope.state,tile));
}

export function withCampaignCombatAction(state, action, callback) {
    const policy = state?._campaignCombat;
    if (!policy || actions.has(state)) return callback();
    const scope = {action, protection:null};
    actions.set(state, scope);
    try {
        policy.beginAction?.(action);
        return callback();
    } finally {
        actions.delete(state);
        policy.endAction?.(action);
    }
}

function sourceFor(state, kind, attacker, sourceCampKey) {
    return {kind, attacker, sourceCampKey:sourceCampKey ?? attacker?.camp?.id ?? state.currentCamp?.id,
        action:actions.get(state)?.action ?? null};
}

export function canTargetCampaignStructure(state, tile, attacker, kind='attack', sourceCampKey) {
    const structure = tile?._campaignStructure;
    return !!(structure?.hp > 0 && !campaignProtected(state, tile) &&
        state?._campaignCombat?.canDamageStructure?.(structure, sourceFor(state,kind,attacker,sourceCampKey)));
}

export function damageCampaignStructure(state, tile, damage, {kind='attack',attacker=null,sourceCampKey}={}) {
    const structure=tile?._campaignStructure, policy=state?._campaignCombat;
    if (!(damage>0) || !(structure?.hp>0) || !policy || campaignProtected(state,tile)) return 0;
    const source=sourceFor(state,kind,attacker,sourceCampKey);
    if (!policy.canDamageStructure?.(structure,source)) return 0;
    const scope=actions.get(state);
    if (scope && !scope.protection) {
        const tiles=new Set(),units=new Set();
        for(const at of state.tiles) {
            if(policy.protects?.(at,null))tiles.add(at);
            if(at.unit && policy.protects?.(at,at.unit))units.add(at.unit);
        }
        scope.protection={tiles,units};
    }
    const before=structure.hp;
    policy.damageStructure?.(structure,Math.max(1,Math.round(damage)),source);
    return Math.max(0,before-structure.hp);
}
