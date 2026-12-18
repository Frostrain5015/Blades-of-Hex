import assert from 'node:assert/strict';
import test from 'node:test';
import { drainPendingFloatTexts, enqueueResultFloatText, replayFloatTexts } from '../js/floatTexts.js';
import { isMagicDamageFloat, resultDamageType } from '../rules/damageTypes.js';

test('magic result ignores the crit flag, legacy true/poison logs migrate, and physical criticals remain',()=>{
    const state={};
    const input={kind:'damage', result:'damage', x:20, y:30, amount:15, isCrit:true};
    enqueueResultFloatText({...input,damageType:resultDamageType('effect','fireSea')},{gs:state,stagger:false});
    enqueueResultFloatText({...input,damageType:resultDamageType('ranged','orbitalStrike')},{gs:state,stagger:false});
    const floats=drainPendingFloatTexts(state);
    assert.deepEqual(floats.map(f=>[isMagicDamageFloat(f),Boolean(f.isCrit)]),[[true,false],[false,true]]);
    const playback={};
    replayFloatTexts([{kind:'damage',x:20,y:30,value:15,isTrueDmg:true,isCrit:true},
        {kind:'damage',x:20,y:31,value:13,isPoison:true}],{gs:playback,startedAt:10});
    assert.deepEqual(playback.damageTexts.map(f=>[f.damageType,Boolean(f.isCrit)]),[['magic',false],['magic',false]]);
});
