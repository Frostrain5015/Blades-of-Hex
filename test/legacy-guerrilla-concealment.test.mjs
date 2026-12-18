import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveLegacyGuerrillaConcealment } from '../js/legacyGuerrillaConcealment.js';

const player1={id:'player1'};
const player2={id:'player2'};
const player3={id:'player3'};

function fixture({fog=false, includeThird=true}={}) {
    const tile={q:0,r:0,s:0,x:3,y:4};
    const unit={id:42,type:'cpc_guerrilla',camp:player1,hp:100,tile,_guerrillaHiddenThroughRound:3};
    tile.unit=unit;
    const detectorTile={q:1,r:0,s:-1};
    const state={
        tiles:[tile,detectorTile],tileMap:new Map([['0,0',tile],['1,0',detectorTile]]),
        factions:{player1,player2,...(includeThird && {player3})},
        skirmishFog:fog,mechanics:{alliedVision:false},
        diplomacy:{player1:{player2:'enemy',player3:'ally'},player2:{player1:'enemy'},player3:{player1:'ally'}},
        visibleTiles:{player1:new Set(['0,0']),player2:new Set(['0,0']),player3:new Set()}
    };
    const event={unitId:'42',campKey:'player1',q:0,r:0,x:100,y:100};
    return {state,tile,unit,detectorTile,event};
}

test('legacy concealment finds the real occupied unit only and reuses a canonical label',()=>{
    const {state,unit,event}=fixture();
    assert.deepEqual(resolveLegacyGuerrillaConcealment(state,event,player1),{unit,needsFloat:true});
    assert.deepEqual(resolveLegacyGuerrillaConcealment(state,{
        ...event,floatTexts:[{tone:'concealment'}]
    },player1),{unit,needsFloat:false});
    assert.equal(resolveLegacyGuerrillaConcealment(state,{...event,unitId:19},player1),null);
    assert.equal(resolveLegacyGuerrillaConcealment(state,{...event,campKey:'player2'},player1),null);
    assert.equal(resolveLegacyGuerrillaConcealment(state,null,player1),null);
    unit._guerrillaHiddenThroughRound=null;
    assert.equal(resolveLegacyGuerrillaConcealment(state,event,player1),null);
});

test('legacy concealment never signals a hidden unit or mere movement into fog',()=>{
    const {state,event}=fixture({fog:true});
    assert.equal(resolveLegacyGuerrillaConcealment(state,event,player2),null,'enemy sees hex, not unit');
    assert.equal(resolveLegacyGuerrillaConcealment(state,event,player3),null,'friend but no tile vision');
    assert.ok(resolveLegacyGuerrillaConcealment(state,event,player1));
    state.visibleTiles.player3.add('0,0');
    assert.ok(resolveLegacyGuerrillaConcealment(state,event,player3));
    state.visibleTiles.player2.clear();
    assert.equal(resolveLegacyGuerrillaConcealment(state,event,player1),null,'nobody loses sight of the unit on a still-visible tile');
});

test('the old stance cannot announce concealment when every hostile observer detects it',()=>{
    const {state,detectorTile,event}=fixture({includeThird:false});
    detectorTile.unit={id:99,type:'infantry',camp:player2,hp:100,tile:detectorTile};
    assert.equal(resolveLegacyGuerrillaConcealment(state,event,player1),null);
    assert.equal(resolveLegacyGuerrillaConcealment(state,event,player2),null);
});
