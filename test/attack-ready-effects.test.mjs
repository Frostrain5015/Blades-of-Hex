import test from 'node:test';
import assert from 'node:assert/strict';
import { engine } from '../core/headless.js';
import { attackCityTile, executeCultureStrike, recordAuxiliaryAction } from '../js/gameLogic.js';
import { withMatchAction, startMatchRecording, getCurrentMatchLog } from '../js/matchRecorder.js';
import { buildUnitEffectItems } from '../js/effectItems.js';
import { getUnitStatusIcons } from '../js/unitStatusIcons.js';
import { COMMANDER_WINDUP_MS } from '../js/commanderImpactFx.js';
import { COMMANDER_CONFIG } from '../rules/commanders.js';
import { createPrivateFloatFilter } from '../rules/concealmentVisibility.js';
import berserker from '../commander/berserker.js';
import paladin from '../commander/paladin.js';

const QIXUE=['伤害提高','攻击范围扩大'];
const SMITE=['附带魔法伤害'];
const state=engine.gameState;
function fixture(commander) {
    engine.resetGameState();
    engine.configureSkirmishState({playerCount:2});
    engine.seedMatchRng('prepared-result');
    const {player1:friend,player2:enemy}=state.factions;
    Object.assign(state,{gameMode:'selfplay',commanderPhase:'done',currentCamp:friend,skirmishFog:false,weather:'clear',
        turnCounter:0,turnOrder:['player1','player2','neutral'],playerGold:{player1:90,player2:90,neutral:0}});
    state.tiles=[];
    state.tileMap=new Map();
    for(let q=-1;q<=4;q++)for(let r=-1;r<=1;r++) {
        const tile=new engine.HexTile(q,r);
        Object.assign(tile,{surface:'land',terrain:'plains',camp:q<1?friend:enemy});
        state.tiles.push(tile);state.tileMap.set(q+','+r,tile);
    }
    const at=(q,r=0)=>state.tileMap.get(q+','+r);
    const troop=(q,r,commander,type='infantry')=> {
        const tile=at(q,r),u=new engine.Unit(type,tile.camp,tile,false,'troop'+q+','+r,commander);
        u.canAct=true;u.isNewRecruit=false;u.rollDodge=()=>false;u._calcFloat=()=>1;
        return u;
    };
    Object.assign(at(-1,0),{isCity:true,isUrban:true,hp:250,maxHp:250,districtId:'left'});
    Object.assign(at(4,0),{isCity:true,isUrban:true,hp:250,maxHp:250,districtId:'right'});
    const source=troop(0,0,commander);
    const recorded=(commander,unit)=>withMatchAction('activateSkill',()=>{
        const result=commander.activeSkill.onActivate(unit,{gameState:state,logMessage:()=>{}});
        if(result!==false)recordAuxiliaryAction('activateSkill',{unitId:unit.id},unit.camp);
        return result;
    });
    startMatchRecording(state);
    return {source,troop,recorded,at};
}
const floats=()=>state._pendingFloatTexts.filter(f=>f.tone==='attackReady').map(f=>f.text);
const effects=(unit,names)=>buildUnitEffectItems(unit,state).filter(f=>names.includes(f.label));
const actions=()=>getCurrentMatchLog().timeline.filter(a=>a.actionType==='activateSkill');
const settle=()=>new Promise(resolve=>setTimeout(resolve,COMMANDER_WINDUP_MS+55));

test('Qixue means genuine damage and footprint readiness once, with two persistent matching effects until attack',()=>{
    const {source,troop,recorded}=fixture('berserker');
    const target=troop(1,0),splash=troop(2,0);
    assert.deepEqual(effects(source,QIXUE),[]);
    assert.equal(recorded(berserker,source),true);
    assert.deepEqual(floats(),QIXUE);
    assert.deepEqual(actions().at(-1).outcome.floatTexts.filter(f=>f.tone==='attackReady').map(f=>f.text),QIXUE);
    assert.deepEqual(effects(source,QIXUE).map(f=>f.label),QIXUE);
    assert.equal(state._pendingFloatTexts.filter(f=>f.text==='暴击率提高').length,1);
    assert.match(effects(source,QIXUE)[1].desc,/不增加主目标的瞄准距离/);
    assert.ok(getUnitStatusIcons(source,state,1).some(f=>f.glyph==='💥'));
    const hp=source.hp;
    berserker.activeSkill.onActivate(source,{gameState:state,isReplay:true});
    assert.equal(source.hp,hp);
    assert.deepEqual(floats(),QIXUE);
    engine.attackUnit(source,target);
    assert.equal(source._berserkerQixue,false);
    assert.ok(splash.hp<splash.maxHp,'the actual AoE still hits behind the target');
    assert.equal(state._pendingFloatTexts.filter(f=>f.text==='暴击率降低').length,0,'spending readiness does not float the expired stat');
    assert.deepEqual(effects(source,QIXUE),[]);
    assert.deepEqual(floats(),QIXUE);
});

test('Smite queues one result on first prepare, updates strength silently upon upgrade, and is spent on dodged unit attack',async()=>{
    const {source,troop,recorded}=fixture('paladin');
    const target=troop(1,0),distant=troop(3,0);
    target.rollDodge=()=>true;
    source._faith=0;
    assert.equal(recorded(paladin,source),false,'no faith means no status or float');
    source._faith=2;
    assert.equal(recorded(paladin,source),true);
    assert.deepEqual(floats(),SMITE);
    const b=COMMANDER_CONFIG.paladin.balance;
    assert.ok(effects(source,SMITE)[0].desc.includes(`${b.normalSmiteMin}～${b.normalSmiteMax}`));
    assert.equal(recorded(paladin,source),true);
    assert.ok(effects(source,SMITE)[0].desc.includes(`${b.chargedSmiteMin}～${b.chargedSmiteMax}`));
    assert.deepEqual(floats(),SMITE);
    assert.equal(getUnitStatusIcons(source,state,1).filter(f=>f.glyph==='🗡️').length,1);
    engine.attackUnit(source,distant);
    assert.equal(source._smiteReady,true,'rejecting an out-of-range target does not spend Smite');
    engine.attackUnit(source,target);
    await settle();
    assert.equal(source._smiteReady,false);
    assert.equal(source._smiteCharged,false);
    assert.equal(source.activeSkillCD,1);
    assert.equal(target.hp,target.maxHp);
    assert.deepEqual(effects(source,SMITE),[]);
    assert.deepEqual(floats(),SMITE);
});

test('Smite remains ready on an empty-city siege, which does not invoke its unit-hit rules',()=>{
    const {source,at,recorded}=fixture('paladin');
    source._faith=1;
    recorded(paladin,source);
    const city=Object.assign(at(1,0),{isCity:true,isUrban:true,hp:250,maxHp:250,districtId:'target'});
    assert.equal(attackCityTile(source,city),true);
    assert.ok(city.hp<250);
    assert.equal(source._smiteReady,true);
    assert.deepEqual(floats(),SMITE);
});


test('committed historical aimed strike consumes the Qixue modifier already used by its native targeting',()=>{
    const {source,troop,recorded}=fixture('berserker');
    source.tile.unit=null;
    const guerrilla=troop(0,0,'berserker','cpc_guerrilla');
    const target=troop(2,0);
    guerrilla.remainingMP=4;
    recorded(berserker,guerrilla);
    assert.equal(guerrilla._berserkerQixue,true);
    assert.equal(executeCultureStrike(guerrilla,target.tile),true);
    assert.equal(guerrilla._berserkerQixue,false);
    assert.deepEqual(effects(guerrilla,QIXUE),[]);
    assert.ok(target.hp<target.maxHp);
});


test('preparing Smite on a submerged submarine cannot broadcast the occupied hex to enemies',()=>{
    const {source,troop,recorded,at}=fixture('paladin');
    source.tile.unit=null;
    at(0,0).surface='deepWater';
    const sub=troop(0,0,'paladin','submarine');
    sub._rank=1;
    sub._faith=1;
    assert.equal(recorded(paladin,sub),true);
    const floatTexts=state._pendingFloatTexts.filter(f=>f.tone==='attackReady');
    assert.deepEqual(floatTexts.map(f=>[f.text,f.visibleToCampKeys]),[['附带魔法伤害',['player1']]]);
    const filter=createPrivateFloatFilter({floatTexts},engine.serializeState(),'activateSkill');
    assert.equal(filter('player2'),null);
    assert.equal(filter('player1').floatTexts.length,1);
});


test('committed attack into infinite ward spends Smite without magic damage through the ward',async()=>{
    const {source,troop,recorded}=fixture('paladin');
    const target=troop(1,0);
    source._faith=1;
    state._campaignCombat={showProtectedAttackBlock:true,protects:(tile,unit)=>unit===target};
    assert.equal(recorded(paladin,source),true);
    engine.attackUnit(source,target);
    await settle();
    assert.equal(source._smiteReady,false);
    assert.equal(target.hp,target.maxHp);
    assert.ok(state._pendingFloatTexts.some(f=>f.wardBlock&&f.text==='格挡'));
    assert.ok(!state._pendingFloatTexts.some(f=>f.damageType==='magic'));
});
