import assert from 'node:assert/strict';
import test from 'node:test';
import { on } from '../js/eventBus.js';
import { clearCommanderImpact, presentCommanderWindup } from '../js/commanderImpactFx.js';
import {
    drainPendingFloatTexts, enqueueResultFloatText, flushFloatTexts, replayFloatTexts, FLOAT_TEXT_GAP_MS
} from '../js/floatTexts.js';
import { TACTICAL_CARD_CONFIG } from '../rules/cards.js';

const point = { x:12, y:13, q:312, r:321 };
const cast = (at, windupMs, signal) => presentCommanderWindup('pursuit', {
    ...point, fromX:1, fromY:2, at, windupMs, signal
});

test('a running charge parks both locally queued results and replayed impacts without swallowing damage or delaying shield contact', () => {
    clearCommanderImpact();
    const gs = {};
    const at = performance.now();
    const end = at + 275;
    const events = [];
    const stopShield = on('fx:shieldBlock', () => events.push('shield'));
    const stopSound = on('audio:play', ({soundName}) => events.push(soundName));
    try {
        replayFloatTexts([
            { ...point, kind:'shield', value:8, shieldImpact:true, delayMs:60 },
            { ...point, kind:'damage', value:24, delayMs:70 }
        ], { gs, startedAt:at });
        cast(at, end-at);
        flushFloatTexts(at+100,gs);
        assert.deepEqual(events, ['shield','shield']);
        assert.deepEqual(gs.shieldTexts,[]);
        assert.deepEqual(gs.damageTexts,[]);
        enqueueResultFloatText({...point,result:'actAgain'},{gs});
        flushFloatTexts(end+1,gs);
        assert.deepEqual(gs.shieldTexts.map(f=>f.value),[8]);
        assert.deepEqual(gs.damageTexts,[]);
        flushFloatTexts(end+FLOAT_TEXT_GAP_MS+1,gs);
        assert.deepEqual(gs.damageTexts.map(f=>f.value),[24]);
        flushFloatTexts(end+2*FLOAT_TEXT_GAP_MS+1,gs);
        assert.equal(gs.damageTexts.at(-1).tone,'actAgain');
        assert.deepEqual(events, ['shield','shield']);
    } finally {
        clearCommanderImpact();
        stopShield();
        stopSound();
    }
});

test('a charge that was cancelled before the frame does not mute available results', () => {
    clearCommanderImpact();
    const gs={}, signal=new AbortController(), at=performance.now();
    try {
        cast(at,500,signal.signal);
        signal.abort();
        enqueueResultFloatText({x:3,y:4,q:399,r:400,result:'damage',amount:30},{gs,stagger:false});
        assert.deepEqual(gs.damageTexts.map(f=>f.value),[30]);
    } finally { clearCommanderImpact(); }
});

test('force march distinguishes regaining an action from adding points in an unused action', () => {
    for(const [canAct,remainingMP,regainsAction] of [[true,2,false],[false,1,true],[true,0,true]]) {
        const unit={canAct,remainingMP,hp:42};
        const target={unit};
        const result=TACTICAL_CARD_CONFIG.forceMarch.execute(target,{});
        assert.equal(result.regainsAction,regainsAction);
        assert.equal(unit.canAct,true);
        assert.equal(unit.remainingMP,remainingMP+2);
    }
});

test('movement-only retreat has its own result label instead of full reactivation', () => {
    const gs={};
    enqueueResultFloatText({...point,result:'continueMoving'},{gs,stagger:false});
    enqueueResultFloatText({...point,result:'actAgain'},{gs,stagger:false});
    assert.deepEqual(drainPendingFloatTexts(gs).map(f=>[f.tone,f.text]),[
        ['continueMoving','继续行动'],['actAgain','再次行动']
    ]);
});
