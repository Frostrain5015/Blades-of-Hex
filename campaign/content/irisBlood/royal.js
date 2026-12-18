import { isFriendly } from '../../../rules/diplomacy.js';
import { hexDistance } from '../../../rules/hex.js';
import { applyIrisSecondAction } from '../../../rules/irisBloodMedals.js';
import { enqueueResultFloatText } from '../../../js/floatTexts.js';
import { presentConversion } from '../../../js/conversionFeedback.js';
import { presentAuraResult } from '../../../js/auraFeedback.js';
import { IRIS_BLOODLINE_EFFECT } from '../../../rules/irisBloodline.js';
import { getRoundIndex } from '../../../rules/turns.js';
import { on, emit } from '../../../js/eventBus.js';
import { playSound } from '../../../js/audio.js';
import { updateUI, logMessage } from '../../../js/state.js';
import { invalidateBoard } from '../../../js/config.js';
import { recalcAllFlankingMorale } from '../../../js/gameLogic.js';
import { COMMANDER_WINDUP_MS, presentCommanderWindup } from '../../../js/commanderImpactFx.js';
import { animate, createSequence } from './sequence.js';
import { clearRegentPressure } from './palaceRules.js';
import { royalLayers } from './royalFx.js';
import { ORDER_DURATION } from './royalOrderFx.js';
import { enableRoyalWatcher } from './royalWatcher.js';
import { quietSky } from './skyFlight.js';

const AURA = IRIS_BLOODLINE_EFFECT.id;
const LOCK = 'palace-edict';
const living = state => state.tiles.map(t => t.unit).filter(u => u?.hp > 0);
const king = state => living(state).find(u => u.id === 'adrian');
const allied = (state, adrian, unit) => isFriendly(state,adrian.camp,unit.camp);
const range = (a,b) => hexDistance(a.tile,b.tile);

export function prepareKing(adrian) {
    adrian._royalBadge = 'king';
    adrian._rankLocked = true;
    adrian._campaignCanAttack = false;
    adrian._campaignNoCounter = true;
    adrian._campaignUnitPassive={
        id:'royal-order', name:'真王敕令', emoji:'⚜️',
        desc:'阿德里安可为 3 格范围内指定友军单位恢复 33% 最大生命值并使其再次行动，可以解除【禁锢】。'
    };
}

export function refreshRoyalAura(state,{present=false,delayMs=0}={}) {
    const adrian = king(state);
    let selectedChanged=false;
    for (const unit of living(state)) {
        const eligible = !!adrian && allied(state,adrian,unit) && range(adrian,unit) <= 2;
        const effects = unit._campaignEffects ||= [];
        const index = effects.findIndex(e => e.id === AURA);
        if (eligible === (index !== -1)) continue;
        // Transfer only the change in allowance. Walking out then in must not
        // refill the whole bar or restore an already spent action.
        const old = unit.getEffectiveSpeed();
        // A passive allowance increase is not a new action after entering a city.
        const cityStop=unit.tile.isCity&&unit.movedThisTurn&&!(unit.remainingMP>0);
        if (eligible) effects.push(IRIS_BLOODLINE_EFFECT);
        else effects.splice(index,1);
        unit.displaySpeed = unit.getEffectiveSpeed();
        if (present) {
            presentAuraResult(state,unit,'irisAp',old,unit.displaySpeed,delayMs);
            presentAuraResult(state,unit,'irisDodge',index!==-1 ? 1 : 0,eligible ? 1 : 0,delayMs);
        }
        unit.remainingMP = Math.min(unit.displaySpeed,Math.max(0,unit.remainingMP + unit.displaySpeed - old));
        if (unit._campaignImprisoned || cityStop) unit.remainingMP=unit.displaySpeed=0;
        selectedChanged ||= unit===state.selectedUnit;
    }
    if(selectedChanged)emit('match:unitActionBudgetChanged');
}

export function canGiveOrder(state,adrian,target) {
    return !!(adrian?._royalBadge === 'king' && adrian.canAct && adrian.hp > 0 && !adrian._imprisoned
        && adrian.morale > 0 && adrian.camp === state.currentCamp && !adrian.isNewRecruit
        && target && target !== adrian && target.hp > 0 && !target._constructionScaffold
        && !target._engineerScaffold && target._campaignCanAct !== false
        && isFriendly(state,adrian.camp,target._irisRegencyCamp || target.camp) && range(adrian,target) <= 3);
}

export function bindGeneral(target, turns) {
    if (!target._irisLock) target._irisMoveBefore = target._campaignCanMove;
    target._campaignCanMove = false;
    target._irisLock = turns;
    updateLock(target);
}

function updateLock(target) {
    const turns = target._irisLock;
    target._campaignEffects = target._campaignEffects.filter(e => e.id !== LOCK);
    if (turns) {
        target._campaignEffects.push({id:LOCK,name:'紫电镇殿之律',emoji:'⚡',turnsLeft:String(turns),
            desc:'受到塞维鲁的【紫电镇殿之律】压制，无法移动'
                + (target.id==='adrian' ? '' : '，可由阿德里安的【真王敕令】解除。')});
    } else {
        target._campaignCanMove = target._irisMoveBefore;
        delete target._irisLock;
        delete target._irisMoveBefore;
    }
}

export function clearPalaceLock(target) {
    if (!target._irisLock && !Object.hasOwn(target,'_irisMoveBefore')) return;
    target._irisLock=0;
    updateLock(target);
}

export function tickPalaceLocks(state, camp) {
    // Decrement only AFTER the restrained side had its playable turn, not
    // when the opponent moves or when generic one-turn prison cards expire.
    for (const target of living(state)) {
        if ((target._irisRegencyCamp || target.camp) !== camp || !target._irisLock) continue;
        target._irisLock--;
        updateLock(target);
    }
}

export function releaseOrder(state,adrian,target) {
    const oldCamp=target.camp;
    const wasImprisoned = !!(target._irisLock || target._imprisoned);
    const secondAction = !target.canAct || target.movedThisTurn || wasImprisoned || !!target._irisRegencyCamp;
    if (target._irisRegencyCamp) {
        clearRegentPressure(target);
        refreshRoyalAura(state,{present:true});
        recalcAllFlankingMorale();
        invalidateBoard();
    }
    clearPalaceLock(target);
    target._imprisoned = false;
    target.heal(Math.round(target.maxHp*.33));
    // An independent scenario lock survives the standard card cleanse.
    target.remainingMP = target.displaySpeed = target._imprisoned ? 0 : target.getEffectiveSpeed();
    target.movedThisTurn = false;
    target.moveDistance = 0;
    target._specializationAttackSpent = false;
    target.isNewRecruit = false;
    target.canAct = target.morale > 0 && !target._imprisoned;
    adrian.canAct = false;
    adrian.remainingMP = 0;
    const { x, y, q, r } = target.tile;
    let oath = false;
    if (secondAction && target.canAct && !target._campaignImprisoned) {
        enqueueResultFloatText({ result:'actAgain', x, y, q, r }, { gs:state });
        oath = applyIrisSecondAction(state,target);
    }
    if (wasImprisoned && !target._irisLock && !target._imprisoned && !target._campaignImprisoned) {
        enqueueResultFloatText({ result:'statusRemoved',status:'imprison', x, y, q, r }, { gs:state });
    }
    presentConversion(target,oldCamp,state);
    return oath;
}

export function enableRoyal(state, sequence = createSequence(state), { watcherWhile, watcherUnit, watcherOptions } = {}) {
    const adrian = king(state);
    if (!adrian) return () => {};
    if (!adrian._royalBadge) prepareKing(adrian);
    const marking = watcherWhile && enableRoyalWatcher(state,watcherUnit||adrian,()=>!sequence.signal.aborted && watcherWhile(),watcherOptions);
    const watcher = marking?.watcher;
    const refresh = ({unit,impactDelayMs}={}) => {
        const moveEnd=unit?.movePathStart ? unit.movePathStart+(unit.movePathDuration || 0) : 0;
        const delayMs=Math.max(0,moveEnd-performance.now(),Number(impactDelayMs)||0);
        refreshRoyalAura(state,{present:true,delayMs});
    };
    const effect = { order:null };
    const lifetime = new AbortController();
    const cleanup = ['turn:started','match:unitRecruited','match:unitMoved','match:auraPositionCommitted','match:unitKilled','match:diplomacyChanged','match:combatResolved']
        .map(event => on(event,refresh));
    cleanup.push(...royalLayers(state,adrian,effect,canGiveOrder));
    refreshRoyalAura(state); // Initialization/load is not a new aura application.
    state._royalOrder = (unit,target) => {
        if (state.gameOver || sequence.signal.aborted || lifetime.signal.aborted || state._campaignInputLock) return false;
        if (!canGiveOrder(state,unit,target)) {
            if (!watcher || watcher.unit!==unit || !watcher.mark(target)) return false;
            updateUI();
            return true;
        }
        // Reserve the whole cast before any synchronous observer (including a
        // heal callback) can submit another order or cross a turn boundary.
        const turn=state.turnCounter, origin=unit.tile, recipient=target.tile;
        sequence.run(async signal => {
            const valid = () => !state.gameOver && !signal.aborted && !lifetime.signal.aborted
                && state.turnCounter===turn && unit.tile===origin && target.tile===recipient
                && origin.unit===unit && recipient.unit===target && canGiveOrder(state,unit,target);
            if(!valid())return;
            presentCommanderWindup('decree',{sourceUnit:unit,sourceId:unit.id,targetId:target.id,
                fromX:origin.x,fromY:origin.y,x:recipient.x,y:recipient.y,q:recipient.q,r:recipient.r,
                still:quietSky(),signal:lifetime.signal});
            // Release on the first presented frame after the charge deadline,
            // rather than allowing a parallel timeout to get ahead of paint.
            await animate(COMMANDER_WINDUP_MS,()=>{},signal);
            if(!valid())return;
            const recalled = !!target._irisRegencyCamp;
            const order = effect.order = {target,elapsed:0,locked:!!target._irisLock};
            try {
                order.oath = releaseOrder(state,unit,target);
                playSound('heal');
                logMessage('【真王敕令】' + (target.commanderName || target.config.name)
                    + (recalled ? '解除【逆旌夺心之冕】，重归'+target.camp.name+'，' : '')
                    + (order.locked ? '解除【紫电镇殿之律】，' : '') + '恢复生命与行动力' + (order.oath ? '，获得鸢尾花的加护' : ''));
                emit('input:commanderSkillUsed',{unit,target,skill:'royal-order',round:getRoundIndex(state)});
                invalidateBoard();
                updateUI();
                await animate(ORDER_DURATION,t=>{order.elapsed=t;},signal);
            } finally { effect.order=null; }
        });
        return true;
    };
    return () => {
        lifetime.abort();
        effect.order = null;
        cleanup.forEach(fn => fn());
        marking?.dispose();
        delete state._royalOrder;
    };
}
