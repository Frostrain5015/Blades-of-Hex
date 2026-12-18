import assert from 'node:assert/strict';
import test from 'node:test';
import { engine } from '../core/headless.js';
import { setRelation } from '../rules/diplomacy.js';
import { on } from '../js/eventBus.js';
import { drainPendingFloatTexts } from '../js/floatTexts.js';
import { applyIrisOpeningMedals } from '../rules/irisBloodMedals.js';
import { constructionCost } from '../rules/construction.js';
import { estimateAirCommandDamage } from '../js/gameLogic.js';

const state=engine.gameState;
function setup(medals,attackCamp='player1',defendCamp='player2') {
    engine.resetGameState();
    engine.configureSkirmishState({playerCount:3});
    engine.seedMatchRng('medal-impact');
    const {player1,player2,player3}=state.factions;
    Object.assign(state,{campaignMode:true,campaignId:'iris-blood',localPlayerCampKey:'player1',
        gameMode:'selfplay',commanderPhase:'done',currentCamp:state.factions[attackCamp],skirmishFog:false,
        _irisMedals:medals,weather:'clear',turnCounter:0});
    setRelation(state,player1,player3,'ally');
    setRelation(state,player1,player2,'enemy');
    setRelation(state,player3,player2,'enemy');
    const camps=[state.factions[attackCamp],state.factions[defendCamp]];
    const pair=camps.map((camp,q)=>{
        const tile=new engine.HexTile(q,0);
        Object.assign(tile,{surface:'land',terrain:'plains',camp});
        return {camp,tile};
    });
    state.tiles=pair.map(p=>p.tile);
    state.tileMap=new Map(state.tiles.map(t=>[t.q+','+t.r,t]));
    return pair.map(({camp,tile},i)=>{
        const unit=new engine.Unit('infantry',camp,tile,false,i?'target':'attacker');
        unit.hp=unit.displayHp=unit.maxHp=i?240:200;
        unit.canAct=true;
        unit.rollDodge=()=>false;
        unit._calcFloat=()=>1;
        return unit;
    });
}
function fight(camp,defender,withMedal,dodge=false) {
    const [a,b]=setup(withMedal?[10]:[],camp,defender);
    if(dodge){b.rollDodge=()=>true;b._campaignNoCounter=true;}
    const hits=[];
    const stop=on('match:unitHpChanged',e=>{
        if(e.effect==='irisPurpleHeart')hits.push([e.unit.id,e.oldHp-e.newHp]);
    });
    try { engine.attackUnit(a,b); } finally { stop(); }
    const magic=drainPendingFloatTexts(state).filter(x=>x.kind==='damage'&&x.damageType==='magic');
    return {hp:[a.hp,b.hp],hits,magic};
}
for(const side of ['player1','player3']) {
    test('purple heart applies a single magic component on primary hit by '+side,()=>{
        const bare=fight(side,'player2',false),bonus=fight(side,'player2',true);
        assert.deepEqual(bonus.hits,[['target',12]]);
        assert.equal(bare.hp[1]-bonus.hp[1],12);
        assert.deepEqual(bonus.magic.map(f=>f.value),[12]);
    });
    test('purple heart applies to the genuine counter by '+side,()=>{
        const bare=fight('player2',side,false),bonus=fight('player2',side,true);
        assert.deepEqual(bonus.hits,[['attacker',10]]);
        assert.equal(bare.hp[0]-bonus.hp[0],10);
        assert.deepEqual(bonus.magic.map(f=>f.value),[10]);
    });
}
test('missed attack does not apply purple heart',()=>{
    const actual=fight('player1','player2',true,true);
    assert.deepEqual(actual.hits,[]);
    assert.equal(actual.hp[1],240);
});
test('academy grants one march without removing other cards or duplicate authored marches',()=>{
    setup([]);
    delete state._irisMedals;
    state.playerHands.player1=[{id:'forceMarch'},{id:'shield'},{id:'forceMarch'}];
    const hand=state.playerHands.player1;
    applyIrisOpeningMedals(state,[18]);
    assert.equal(state.playerHands.player1,hand);
    delete state._irisMedals;
    state.playerHands.player1=[{id:'shield'}];
    applyIrisOpeningMedals(state,[18]);
    assert.deepEqual(state.playerHands.player1,['forceMarch',{id:'shield'}]);
});
test('airfield cost and damage estimates honor the air force medal',()=>{
    const [a,b]=setup([20]);
    assert.equal(constructionCost('airfield',null,a.tile,state),5);
    assert.equal(constructionCost('airfield',null,b.tile,state),10);
    a.tile.unit=null;
    const bonus=['strafe','bombing','stukaDiveBomb'].map(kind=>estimateAirCommandDamage(kind,a.tile,b,1));
    state._irisMedals=[];
    const bare=['strafe','bombing','stukaDiveBomb'].map(kind=>estimateAirCommandDamage(kind,a.tile,b,1));
    assert.ok(bonus.every((d,i)=>Math.abs(d-bare[i]*1.20)<=1));
});