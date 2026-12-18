import assert from 'node:assert/strict';
import test from 'node:test';
import martyr from '../commander/martyr.js';
import paladin from '../commander/paladin.js';
import magician from '../commander/magician.js';
import { UNIT_CONFIG } from '../rules/units.js';
import { drainPendingFloatTexts, enqueueResultFloatText, replayFloatTexts, flushFloatTexts } from '../js/floatTexts.js';

const tile={x:120,y:24,q:9,r:93};
function hooks(gameState, unit) {
    const fx=[], logs=[], beams=[];
    return { gameState, fx,logs,beams, campKey:'player1', findCommanderUnit:()=>unit,
        spawnFx:(...e)=>fx.push(e), logMessage:e=>logs.push(e),
        spawnExplosion:()=>{},spawnOrbitBeams:(...e)=>beams.push(e) };
}

test('Elegy shows one result for each resolved damage gain, not a skill or overflow stack', () => {
    const unit={tile,hp:100}, gs={_friendlyDeathCount:{player1:3}};
    const h=hooks(gs,unit);
    martyr.onTurnStart(gs,{},h);
    martyr.onTurnStart(gs,{},h);
    assert.deepEqual([unit._elegyBonus,unit._elegyProcessed,h.fx.length],[15,3,0]);
    assert.deepEqual(drainPendingFloatTexts(gs).map(t=>t.text),['伤害提高']);
    gs._friendlyDeathCount.player1=9; martyr.onTurnStart(gs,{},h);
    gs._friendlyDeathCount.player1=10; martyr.onTurnStart(gs,{},h);
    assert.equal(unit._elegyBonus,40);
    assert.deepEqual(drainPendingFloatTexts(gs).map(t=>t.text),['伤害提高']);
});

test('Oath defense gain supplies the same result on a kill and on taking damage; no repeat or max-cap label',()=>{
    const gs={turnCounter:0}, unit={tile,id:'test-1',hp:100,_faith:1};
    const h=hooks(gs,unit);
    paladin.onKill(unit,{},h);
    paladin.onAllyDamage(unit,15,unit,h);
    assert.equal(paladin.getDefenseBonus(unit),.10);
    gs.turnCounter=3;
    paladin.onAllyDamage(unit,15,unit,h);
    assert.ok(Math.abs(paladin.getDefenseBonus(unit)-.15)<1e-8);
    gs.turnCounter=6;
    paladin.onAllyDamage(unit,15,unit,h);
    paladin.onKill(unit,{},h);
    assert.equal(unit._faith,3);
    assert.equal(h.beams.length,2);
    assert.equal(h.fx.length,0);
    assert.deepEqual(drainPendingFloatTexts(gs).map(t=>t.text),['防御提高','防御提高']);
});

test('Phantom Flesh only announces a real host-type swap, not naval override stacks or same-type kills',()=>{
    const sea={...tile,isSea:true,surface:'deepWater'};
    const unit={type:'destroyer',config:UNIT_CONFIG.destroyer,hp:110,maxHp:160,tile:sea,_rank:1};
    const h=hooks({},unit);
    assert.equal(magician.onKill(unit,{type:'destroyer'},h),null);
    assert.equal(magician.onKill(unit,{type:'cavalry'},h).transformed,false);
    assert.equal(unit._phantomStacks,1);
    assert.equal(h.fx.length,0);
    assert.equal(magician.onKill(unit,{type:'warship'},h).transformed,true);
    assert.equal(unit.type,'warship');
    assert.equal(unit._phantomStacks,2);
    assert.deepEqual(h.fx.map(e=>e[3]),['幻形']);
});

test('stack-free results are sent with normal float packets, and unmodified values stay silent',()=>{
    const gs={};
    for(const [stat,before,after] of [['damage',5,5],['defense',5,10]]) {
        enqueueResultFloatText({...tile,result:'statIncreased',stat,before,after},{gs,stagger:false});
    }
    const sent=drainPendingFloatTexts(gs),peer={};
    assert.equal(sent.length,1);
    replayFloatTexts(sent,{gs:peer,startedAt:100});
    flushFloatTexts(101,peer);
    assert.deepEqual(peer.damageTexts.map(e=>[e.text,e.value]),[['防御提高',0]]);
});
