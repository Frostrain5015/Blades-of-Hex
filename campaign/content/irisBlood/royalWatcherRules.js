import { enqueueResultFloatText } from '../../../js/floatTexts.js';
import { setWatcherMovement, WATCHER_DEFENSE_REDUCTION } from '../../../rules/campaignCombat.js';
import { isFriendly, isHostile } from '../../../rules/diplomacy.js';
import { hexDistance } from '../../../rules/hex.js';
import { isTileVisible, isUnitVisibleToCamp } from '../../../rules/visibility.js';

export const WATCHER_RANGE = 3;

function onBoard(state,unit) {
    const tile=unit?.tile;
    return !!(tile && tile.unit===unit && state.tileMap.get(tile.q+','+tile.r)===tile);
}

export function createRoyalWatcherRules(state,adrian,enabled=()=>true,{stance=false}={}) {
    const crown=adrian.camp;
    let target=null, usedTurn=null, toggledTurn=null, watching=!stance;
    const normalAttack=adrian._campaignCanAttack, normalCounter=adrian._campaignNoCounter;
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
    const actionOpen=()=>validSource() && state.currentCamp===crown && !adrian.isNewRecruit
        && !state._campaignSequence && !state._campaignInputLock && !state.cardTargeting
        && usedTurn!==state.turnCounter && (!stance || adrian.canAct);
    const canAim=()=>watching && actionOpen();
    const canToggle=()=>stance && actionOpen() && toggledTurn!==state.turnCounter;
    const canMark=unit=>canAim() && validTarget(unit) && currentTarget()!==unit;

    function clear() {
        if(target&&!stance) setWatcherMovement(target,false);
        target=null;
    }

    function currentTarget() {
        // Read through live tile/ownership/control. Also drops the stored
        // link when checked, so returning to range does not restore it.
        if (target && (!watching || !validSource() || !validTarget(target))) clear();
        return target;
    }
    return {
        unit:adrian, range:WATCHER_RANGE, currentTarget, canAim, canMark, stance, watching:()=>watching, canToggle,
        noteAttack(){if(stance)usedTurn=state.turnCounter;},
        toggle(){
            if(!canToggle())return false;
            watching=!watching;
            toggledTurn=state.turnCounter;
            adrian._campaignCanAttack=watching?false:normalAttack;
            adrian._campaignNoCounter=watching?true:normalCounter;
            if(!watching)clear();
            return true;
        },
        marked:unit=>!!(unit && target===unit && currentTarget()===unit),
        mark(unit) {
            if(!canMark(unit))return false;
            clear();
            target=unit;
            const oldCap=unit.getEffectiveSpeed?.();
            if(stance) {
                adrian.canAct=false;adrian.remainingMP=0;adrian._specializationAttackSpent=true;
            } else setWatcherMovement(unit,true);
            const {x,y,q,r}=unit.tile;
            const point={x,y,q,r,result:'statReduced'};
            const cap=unit.getEffectiveSpeed?.();
            if (!stance) enqueueResultFloatText({...point,stat:'actionCap',before:oldCap,after:cap},{gs:state});
            enqueueResultFloatText({...point,stat:'defense',before:0,after:-WATCHER_DEFENSE_REDUCTION},{gs:state});
            usedTurn=state.turnCounter;
            return true;
        },
        clear,
        dispose(){
            clear();
            if(stance) {adrian._campaignCanAttack=normalAttack;adrian._campaignNoCounter=normalCounter;}
        }
    };
}
