import { isHostile } from '../../../rules/diplomacy.js';
import { hexDistance } from '../../../rules/hex.js';
import { isTileVisible, isUnitVisibleToCamp } from '../../../rules/visibility.js';

export const WATCHER_RANGE = 3;

function onBoard(state,unit) {
    const tile=unit?.tile;
    return !!(tile && tile.unit===unit && state.tileMap.get(tile.q+','+tile.r)===tile);
}

export function createRoyalWatcherRules(state,adrian,enabled=()=>true) {
    const crown=adrian.camp;
    let watching=false, target=null, usedTurn=null, switchedTurn=null;
    const validSource=()=>enabled() && !state.gameOver && onBoard(state,adrian) && adrian.hp>0
        && adrian.camp===crown && adrian.morale>0 && !adrian._imprisoned && !adrian._irisLock
        && adrian._campaignCanAct!==false && !adrian._campaignHidden && !adrian._irisRegencyCamp;
    const validTarget=unit=>!!(unit && unit.hp>0 && !unit._campaignHidden && unit._campaignTargetable!==false
        && !unit._constructionScaffold && !unit._engineerScaffold && onBoard(state,unit)
        && isHostile(state,crown,unit.camp) && hexDistance(adrian.tile,unit.tile)<=WATCHER_RANGE
        && isTileVisible(unit.tile,crown,state) && isUnitVisibleToCamp(unit,crown,state));
    const canUse=()=>validSource() && state.currentCamp===crown && adrian.canAct && !adrian.isNewRecruit
        && !state._campaignSequence && !state._campaignInputLock && !state.cardTargeting
        && usedTurn!==state.turnCounter;
    const canSwitch=()=>canUse() && switchedTurn!==state.turnCounter;
    const canAim=()=>watching && canUse();
    const canMark=unit=>canAim() && validTarget(unit) && (unit!==target || currentTarget()!==unit);

    function currentTarget() {
        // Read through live tile/ownership/control. Also drops the stored
        // link when checked, so returning to range does not restore it.
        if (target && (!watching || !validSource() || !validTarget(target))) target=null;
        return target;
    }
    return {
        unit:adrian, watching:()=>watching, currentTarget, canSwitch, canAim, canMark,
        marked:unit=>!!(unit && target===unit && currentTarget()===unit),
        allowsOrder:()=>!watching && usedTurn!==state.turnCounter,
        noteOrder:()=>{usedTurn=state.turnCounter;},
        toggle() {
            if(!canSwitch()) return false;
            watching=!watching;
            switchedTurn=state.turnCounter;
            if(!watching) target=null;
            return true;
        },
        mark(unit) {
            if(!canMark(unit))return false;
            target=unit;
            usedTurn=state.turnCounter;
            adrian.canAct=false;
            adrian.remainingMP=0;
            return true;
        },
        clear(){target=null;}
    };
}
