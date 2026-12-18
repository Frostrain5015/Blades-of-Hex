import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createPrivateFloatFilter} from '../rules/concealmentVisibility.js';
import {captureConcealmentBeforeAction,presentConcealmentTransitions} from '../js/concealmentFeedback.js';
import {drainPendingFloatTexts} from '../js/floatTexts.js';

function fixture() {
    const camps=Object.fromEntries(['player1','player2','player3','neutral'].map(id=>[id,{id}]));
    const start={q:0,r:0,s:0,x:120,y:300};
    const detectorTile={q:1,r:0,s:-1};
    const sub={id:'sub',type:'submarine',_rank:1,hp:80,tile:start,camp:camps.player1,_submarineAttackExposed:true};
    start.unit=sub;
    detectorTile.unit={id:'dd',type:'destroyer',specializationKey:'antiSubDestroyer',_rank:1,hp:60,
        camp:camps.player3,tile:detectorTile};
    const state={tiles:[start,detectorTile],factions:camps,skirmishFog:true,
        turnCounter:0,turnOrder:['player1','player2','player3'],visibleTiles:{
            player1:new Set(['0,0']),player2:new Set(['0,0']),player3:new Set(['0,0'])
        }};
    return {state,sub,detectorTile};
}
function wire(state) {
    return {...state,visibleTiles:Object.fromEntries(Object.entries(state.visibleTiles).map(([k,v])=>[k,[...v]])),
        tiles:state.tiles.map(t=>({...t,unit:t.unit&&{
            id:t.unit.id,type:t.unit.type,hp:t.unit.hp,rank:t.unit._rank,campKey:t.unit.camp.id,
            specializationKey:t.unit.specializationKey,submarineAttackExposed:t.unit._submarineAttackExposed,
            guerrillaHiddenThroughRound:t.unit._guerrillaHiddenThroughRound}}))};
}

test('dive broadcasts only to the owning camp and an observer actually detecting the unit',()=>{
    const {state,sub}=fixture();
    const before=captureConcealmentBeforeAction(state);
    sub._submarineAttackExposed=false;
    presentConcealmentTransitions(state,before);
    const [label]=drainPendingFloatTexts(state);
    assert.deepEqual([label.text,label.concealmentUnitId,label.visibleToCampKeys],
        ['隐匿','sub',['player1','player3']]);
    // Server checks actual visibility even when the cue overclaims its recipients.
    const effects={xp:1,floatTexts:[{value:12},{...label,visibleToCampKeys:['player1','player2','player3']}]};
    const view=createPrivateFloatFilter(effects,wire(state));
    assert.deepEqual(view('player2'),{xp:1,floatTexts:[{value:12}]});
    assert.deepEqual(view(null),{xp:1,floatTexts:[{value:12}]});
    assert.equal(view('player1').floatTexts[1].text,'隐匿');
    assert.equal(view('player3').floatTexts[1].text,'隐匿');
    const noRecord=captureConcealmentBeforeAction(state);
    presentConcealmentTransitions(state,noRecord);
    assert.equal(drainPendingFloatTexts(state),null);
});

test('legacy historical cue also omits its board position for an unauthorized observer',()=>{
    const {state,sub}=fixture();
    sub.type='cpc_guerrilla';
    sub._guerrillaHiddenThroughRound=2;
    const fx={unitId:sub.id,x:120,y:300,q:0,r:0};
    const view=createPrivateFloatFilter(fx,wire(state),'guerrillaConcealment');
    assert.deepEqual(view('player1'),fx);
    assert.equal(view('player2'),null);
    // The opponent with an adjacent observer sees the camouflage cue.
    assert.deepEqual(view('player3'),fx);
});

test('observer-relative concealment is not just lost board vision; no packets without a valid position',()=>{
    const {state,sub,detectorTile}=fixture();
    sub._submarineAttackExposed=false;
    let before=captureConcealmentBeforeAction(state);
    state.visibleTiles.player3.clear();
    presentConcealmentTransitions(state,before);
    assert.equal(drainPendingFloatTexts(state),null);

    state.visibleTiles.player3.add('0,0');
    before=captureConcealmentBeforeAction(state);
    detectorTile.q=6;detectorTile.s=-6;
    presentConcealmentTransitions(state,before);
    const [label]=drainPendingFloatTexts(state);
    assert.deepEqual(label.visibleToCampKeys,['player1']);
    const view=createPrivateFloatFilter({floatTexts:[{...label,q:9}]},wire(state));
    assert.equal(view('player1'),null);
});
