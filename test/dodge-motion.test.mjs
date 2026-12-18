import assert from 'node:assert/strict';
import test from 'node:test';
import {sampleDodgeMotion} from '../js/dodgeMotion.js';
import {presentCombatDodge} from '../js/dodgePresentation.js';
import {enqueueFloatText, withFloatTextImpactTiming,replayFloatTexts,drainPendingFloatTexts,adjustLatestDamageText} from '../js/floatTexts.js';

test('true evasion reacts at contact, never at the staggered float; remote preserves the same pose',()=>{
    const gs={tiles:[]}, t={x:20,y:33,q:4,r:3,unit:{id:0}};
    enqueueFloatText({...t,kind:'damage',value:20},{gs});
    const at=performance.now();
    const impact=presentCombatDodge(gs,t,40,0,380);
    const [,f]=drainPendingFloatTexts(gs);
    assert.equal(f.evadeUnitId,0);assert.equal(f.evadeImpactDelayMs,40);assert.equal(f.kind,'dodge');
    assert(f.delayMs>360&&impact.dodged&&!impact.wardBlocked);
    assert.equal(sampleDodgeMotion(gs,0,at+8),null);
    const mid=sampleDodgeMotion(gs,0,at+140);
    assert(mid.dx>6&&mid.alpha<.45);
    assert.equal(sampleDodgeMotion(gs,10,at+140),null);
    assert.equal(sampleDodgeMotion(gs,0,at+440),null);
    const remote={tiles:[]};replayFloatTexts([JSON.parse(JSON.stringify(f))],{gs:remote,startedAt:at});
    assert.deepEqual(sampleDodgeMotion(remote,0,at+140),mid);
    assert(sampleDodgeMotion(remote,0,at+140,true).dx<3);
    assert.equal(remote.shieldTexts.length,0);
});
test('barrage impact uses shared timing; reset and damage adjustments leave no fake ghost',()=>{
    const gs={tiles:[]},t={x:111,y:222,q:5,r:4,unit:{id:4}},at=performance.now();
    withFloatTextImpactTiming(at,221,()=>presentCombatDodge(gs,t,20,4,620));
    const [f]=drainPendingFloatTexts(gs);
    assert.equal(f.evadeImpactDelayMs,221);assert.equal(f.evadeDurationMs,620);
    assert(sampleDodgeMotion(gs,4,at+700));
    gs.tiles=[];
    assert.equal(sampleDodgeMotion(gs,4,at+700),null);
    presentCombatDodge(gs,t);
    const before=gs.damageTexts.length;
    adjustLatestDamageText(t.x,t.y,0,gs);
    assert.equal(gs.damageTexts.length,before);
});
