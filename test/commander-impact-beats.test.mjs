import assert from 'node:assert/strict';
import { test } from 'node:test';
import { COMMANDER_GATHER_MS, COMMANDER_PURSUIT_GATHER_MS, COMMANDER_READY_HOLD_MS,
    clearCommanderImpact, getCommanderBadgeScale, presentCommanderContact,
    presentCommanderWindup } from '../js/commanderImpactFx.js';

const spec={at:100,fromX:0,fromY:0,x:60,y:0,sourceId:'attacker',targetId:'defender'};

test('skills gather without deforming the piece, hold, then release',()=>{
    for(const kind of ['smite','qixue','pursuit','regent']){
        clearCommanderImpact();
        const mark=presentCommanderWindup(kind,spec);
        assert.equal(mark.gatherMs,kind==='pursuit'?COMMANDER_PURSUIT_GATHER_MS:COMMANDER_GATHER_MS);
        assert.equal(mark.windupMs-mark.gatherMs,COMMANDER_READY_HOLD_MS);
        const ready=mark.at+mark.gatherMs;
        for (const frame of [mark.at, mark.at+80, ready, ready+90]) {
            assert.equal(getCommanderBadgeScale('attacker',frame,false),null);
        }
        if(kind==='regent')continue; // scripted cast already has native impact feedback
        const contact=presentCommanderContact(kind,{...spec,at:ready+130,pursuitReleaseMs:0});
        assert.ok(getCommanderBadgeScale('defender',contact.at,false)?.y < 1, 'contact feedback stays');
        assert.equal(getCommanderBadgeScale('attacker',ready+90,true),null);
        assert.equal(getCommanderBadgeScale('attacker',mark.at+mark.windupMs,false),null);
    }
});

test('legacy timing does not gain an artificial pause in replays',()=>{
    clearCommanderImpact();
    for(const windupMs of [244,432]){
        const mark=presentCommanderWindup('smite',{...spec,windupMs});
        assert.equal(mark.gatherMs,windupMs);
        assert.equal(mark.holdMs,0);
    }
    const newContact=presentCommanderContact('pursuit',{...spec,pursuitReleaseMs:0});
    assert.equal(newContact.holdMs,0,'no second gather after the strike');
    const pursuit=presentCommanderContact('pursuit',{...spec,pursuitReleaseMs:355});
    assert.equal(pursuit.windupMs,355);
    assert.equal(pursuit.holdMs,0);
});
