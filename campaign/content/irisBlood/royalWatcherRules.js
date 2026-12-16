import { setWatcherMovement } from '../../../rules/campaignCombat.js';
import { isFriendly, isHostile } from '../../../rules/diplomacy.js';
import { hexDistance } from '../../../rules/hex.js';
import { isTileVisible, isUnitVisibleToCamp } from '../../../rules/visibility.js';

export const WATCHER_RANGE = 3;

function onBoard(state,unit) {
    const tile=unit?.tile;
    return !!(tile && tile.unit===unit && state.tileMap.get(tile.q+','+tile.r)===tile);
}

export function createRoyalWatcherRules(state,adrian,enabled=()=>true) {
    const crown=adrian.camp;
    let target=null, usedTurn=null;
    const validSource=()=>enabled() && !state.gameOver && onBoard(state,adrian) && adrian.hp>0
        && adrian.camp===crown && adrian.morale>0 && !adrian._imprisoned && !adrian._irisLock
        && adrian._campaignCanAct!==false && !adrian._campaignHidden && !adrian._irisRegencyCamp;
    const validTarget=unit=>!!(unit && unit.hp>0 && !unit._campaignHidden && unit._campaignTargetable!==false
        && !unit._constructionScaffold && !unit._engineerScaffold && onBoard(state,unit)
        && isHostile(state,crown,unit.camp)
        && !(unit._irisRegencyCamp && isFriendly(state,crown,unit._irisRegencyCamp))
        && hexDistance(adrian.tile,unit.tile)<=WATCHER_RANGE
        && isTileVisible(unit.tile,crown,state) && isUnitVisibleToCamp(unit,crown,state));
    // The watch is independent of Edict and movement, but still only a Crown-turn skill.
    const canAim=()=>validSource() && state.currentCamp===crown && !adrian.isNewRecruit
        && !state._campaignSequence && !state._campaignInputLock && !state.cardTargeting
        && usedTurn!==state.turnCounter;
    const canMark=unit=>canAim() && validTarget(unit) && currentTarget()!==unit;

    function clear() {
        if(target) setWatcherMovement(target,false);
        target=null;
    }

    function currentTarget() {
        // Read through live tile/ownership/control. Also drops the stored
        // link when checked, so returning to range does not restore it.
        if (target && (!validSource() || !validTarget(target))) clear();
        return target;
    }
    return {
        unit:adrian, currentTarget, canAim, canMark,
        marked:unit=>!!(unit && target===unit && currentTarget()===unit),
        mark(unit) {
            if(!canMark(unit))return false;
            clear();
            target=unit;
            setWatcherMovement(unit,true);
            usedTurn=state.turnCounter;
            return true;
        },
        clear
    };
}
