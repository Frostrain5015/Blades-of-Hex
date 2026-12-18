import assert from 'node:assert/strict';
import test from 'node:test';
import {IRIS_BLOODLINE_EFFECT, rollIrisBloodlineDodge} from '../rules/irisBloodline.js';

test('Iris Bloodline rolls once below .16, and only for hostile attacks', () => {
    const player1={id:'player1'}, player2={id:'player2'};
    let next=.159999, calls=0;
    const gs={factions:{player1,player2},rng:{next:()=>{calls++;return next;}}};
    const unit={camp:player1,_campaignEffects:[IRIS_BLOODLINE_EFFECT]};
    const attacker={camp:player2}, melee={source:'melee',attacker};
    assert.equal(rollIrisBloodlineDodge(gs,unit,melee),true);
    next=.16;
    assert.equal(rollIrisBloodlineDodge(gs,unit,melee),false);
    next=0;
    assert.equal(rollIrisBloodlineDodge(gs,unit,{source:'air',sourceCampKey:'player2'}),true);
    for(const excluded of [{source:'true',attacker},{source:'effect',attacker},{source:'ranged',attacker:unit},{source:'ranged'}]) {
        assert.equal(rollIrisBloodlineDodge(gs,unit,excluded),false);
    }
    assert.equal(rollIrisBloodlineDodge(gs,{camp:player1},melee),false);
    assert.equal(calls,3);
    assert.equal(IRIS_BLOODLINE_EFFECT.statMods.spdFlat,2);
});
