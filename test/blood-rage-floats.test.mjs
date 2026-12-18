import assert from 'node:assert/strict';
import test from 'node:test';
import { engine } from '../core/headless.js';
import berserker from '../commander/berserker.js';
import { drainPendingFloatTexts, enqueueResultFloatText, withFloatTextImpactTiming } from '../js/floatTexts.js';

const s=engine.gameState;
function troop() {
    engine.resetGameState();
    engine.configureSkirmishState({playerCount:2});
    const camp=s.factions.player1,tile=new engine.HexTile(20,20);
    Object.assign(tile,{surface:'land',terrain:'plains',camp});
    s.tiles=[tile];s.tileMap=new Map([['20,20',tile]]);s.currentCamp=camp;
    const unit=new engine.Unit('infantry',camp,tile,false,'rage-sample','berserker');
    unit.hp=unit.maxHp=100;
    drainPendingFloatTexts(s);
    return unit;
}
const labels=()=> (drainPendingFloatTexts(s)||[]).filter(e=>e.kind==='status');
test('real Unit damage only reports defense at a low-base attack rounding boundary', () => {
    const unit=troop();
    unit.applyDamage(1,{source:'true'});
    assert.equal(unit.hp,99);
    assert.deepEqual(labels(),[]);
    unit.applyDamage(1,{source:'true'});
    assert.equal(unit.hp,98);
    assert.equal(berserker.getAttackBonus(unit),0);
    assert.equal(berserker.getDefenseBonus(unit),.01);
    assert.deepEqual(labels().map(f=>f.text),['防御提高']);
    unit.applyDamage(2,{source:'true'});
    assert.equal(berserker.getAttackBonus(unit),1);
    assert.deepEqual(labels().map(f=>f.text),['攻击提高','防御提高']);
});
test('healing and self-inflicted qixue cost get separate realized attack and defense changes', () => {
    const unit=troop();
    unit.applyDamage(10,{source:'true'});
    drainPendingFloatTexts(s);
    unit.heal(8);
    const heal=drainPendingFloatTexts(s);
    assert.deepEqual(heal.map(f=>f.text ?? f.value),[8,'攻击降低','防御降低']);
    assert.ok(heal[0].delayMs<heal[1].delayMs && heal[1].delayMs<heal[2].delayMs);
    unit.hp=100;
    assert.equal(berserker.activeSkill.onActivate(unit,{gameState:s,logMessage(){}}),true);
    assert.equal(unit.hp,70);
    assert.deepEqual(labels().filter(f=>f.tone==='auraGain').map(f=>f.text),
        ['攻击提高','防御提高','暴击率提高']);
});
test('low HP keeps giving stat bonuses past 40%, but lethal damage gives no status labels', () => {
    const unit=troop();
    unit.applyDamage(80,{source:'true'});
    assert.equal(berserker.getAttackBonus(unit),16);
    assert.equal(berserker.getDefenseBonus(unit),.40);
    assert.deepEqual(labels().map(f=>[f.text,f.value]),[['攻击提高',0],['防御提高',0]]);
    unit.applyDamage(17,{source:'true'});
    assert.equal(berserker.getAttackBonus(unit),19);
    assert.equal(berserker.getDefenseBonus(unit),.48);
    assert.deepEqual(labels().map(f=>f.text),['攻击提高','防御提高']);
    unit.applyDamage(2,{source:'true'});
    assert.equal(unit.hp,1);
    assert.equal(berserker.getDefenseBonus(unit),.49);
    labels();
    unit.applyDamage(300,{source:'true'});
    assert.deepEqual(labels(),[]);
});
test('burnout labels are delayed past ranged impact and preserve number presentation', () => {
    const unit=troop();
    const {x,y,q,r}=unit.tile;
    withFloatTextImpactTiming(performance.now(),475,()=>{
        unit.applyDamage(5,{source:'true'});
        enqueueResultFloatText({x,y,q,r,result:'damage',amount:5},{gs:s});
    });
    const sent=drainPendingFloatTexts(s);
    assert.deepEqual(sent.map(f=>Math.round(f.delayMs)),[875,1275,475]);
    assert.deepEqual(sent.map(f=>f.text ?? f.value),['攻击提高','防御提高',5]);
});
