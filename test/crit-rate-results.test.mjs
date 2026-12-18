import test from 'node:test';
import assert from 'node:assert/strict';
import {engine} from '../core/headless.js';
import {advanceAutomatedTurn} from '../js/gameLogic.js';
import {COMMANDER_CONFIG} from '../rules/commanders.js';
import {SUN_MOON_CHARGE_THRESHOLD,getSunMoonOathCritBonus} from '../rules/tianheng.js';
import fallenAngel from '../commander/fallenAngel.js';
import magician from '../commander/magician.js';

const state=engine.gameState;
function board() {
    engine.resetGameState();
    engine.configureSkirmishState({playerCount:2});
    const {player1:own,player2:foe}=state.factions;
    Object.assign(state,{gameMode:'selfplay',commanderPhase:'done',currentCamp:own,skirmishFog:false,weather:'clear',
        turnCounter:0,turnOrder:['player1','player2'],playerGold:{player1:99,player2:99,neutral:0}});
    state.tiles=[];state.tileMap=new Map();
    for(let q=0;q<=9;q++)for(let r=0;r<=1;r++) {
        const tile=new engine.HexTile(q,r);
        Object.assign(tile,{surface:'land',terrain:'plains',camp:q<5?own:foe});
        state.tiles.push(tile);state.tileMap.set(q+','+r,tile);
    }
    const add=(q,r=0,cmd,type='infantry')=>{
        const tile=state.tileMap.get(q+','+r);
        const u=new engine.Unit(type,tile.camp,tile,false,'crit-'+q+'-'+r,cmd);
        u.canAct=true;u.isNewRecruit=false;u.remainingMP=u.getEffectiveSpeed();
        return u;
    };
    for(const q of [0,9])Object.assign(state.tileMap.get(q+',0'),{isCity:true,isUrban:true,hp:250,maxHp:250,districtId:'city-'+q});
    return {own,foe,add};
}
const criticalFloats=()=>state._pendingFloatTexts.filter(f=>f.text==='暴击率提高'||f.text==='暴击率降低');
const helpers=()=>({gameState:state,spawnFx(){},spawnExplosion(){},logMessage(){}});

test('Fallen Angel signals black/white critical changes, not repeated morale within the same form',()=>{
    const {add}=board();
    const u=add(2,0,'fallenAngel');
    fallenAngel.onMoraleChange(u,2,1,helpers());
    assert.equal(fallenAngel.getCritRateBonus(u),COMMANDER_CONFIG.fallenAngel.balance.blackCritBonus);
    fallenAngel.onMoraleChange(u,1,1,helpers());
    fallenAngel.onMoraleChange(u,1,2,helpers());
    assert.equal(fallenAngel.getCritRateBonus(u),0);
    assert.deepEqual(criticalFloats().map(f=>f.text),['暴击率提高','暴击率降低']);
    assert.deepEqual(state._pendingFloatTexts.filter(f=>f.text?.startsWith('伤害')).map(f=>f.text),['伤害提高','伤害降低']);
});

test('Magician reports a genuine stack increase and stays silent at cap; the old morph cue still works',()=>{
    const {add}=board();
    const caster=add(2,0,'magician'), target=add(6,0,null,'cavalry'), second=add(7,0,null,'archer');
    const casts=[];
    const hooks={...helpers(),spawnFx(x,y,glyph,name){ casts.push(name); }};
    caster._phantomStacks=5;
    magician.onKill(caster,target,hooks);
    assert.equal(caster._phantomStacks,6);
    magician.onKill(caster,second,hooks);
    assert.equal(caster._phantomStacks,6);
    assert.deepEqual(casts,['幻形','幻形']);
    assert.deepEqual(criticalFloats().map(f=>f.text),['暴击率提高']);
});

test('live veteran promotion applies one crit result; silent preset promotion does not',()=>{
    const {add}=board();
    const a=add(1,0,null,'cavalry'), b=add(3,0,null,'cavalry'), c=add(4,0,null,'cavalry');
    a.addXP(999);
    assert.equal(a._rankCritBonus,0,'locked pending selection suppresses the rank reward');
    assert.equal(a.chooseSpecialization('lightCavalry',true),true);
    b.addXP(9999,{silent:true});
    b.chooseSpecialization('lightCavalry',true,{silent:true});
    c._rank=1;
    c.chooseSpecialization('lightCavalry',true,{silent:true});
    c.addXP(9999);
    assert.equal(a._rank,4);
    assert.equal(a._rankCritBonus,.25);
    assert.equal(b._rankCritBonus,.25);
    assert.deepEqual(criticalFloats().map(f=>[f.q,f.text]),[[1,'暴击率提高'],[4,'暴击率提高']]);
});

test('Tianheng native turn grants crit once, refreshes silently, and leaves expiry silent',async()=>{
    const {add,own,foe}=board();
    const astro=add(1,0,'astrologer'), staller=add(2,0,'staller');
    add(6,0);
    state.factionRuleMode='synergy';
    const charge=()=>{state._sunMoonCharge={player1:SUN_MOON_CHARGE_THRESHOLD-1};astro.remainingMP=6;};
    charge();
    await advanceAutomatedTurn();
    assert.equal(getSunMoonOathCritBonus(astro,state),.30);
    assert.equal(getSunMoonOathCritBonus(staller,state),.30);
    await advanceAutomatedTurn();
    assert.equal(state.currentCamp,own);
    charge();
    await advanceAutomatedTurn(); // Still active; refresh only.
    assert.equal(state.currentCamp,foe);
    for(let i=0;i<4;i++) {
        for(const {unit} of state.tiles)if(unit)unit.remainingMP=0;
        await advanceAutomatedTurn();
    }
    assert.equal(getSunMoonOathCritBonus(astro,state),0);
    assert.deepEqual(criticalFloats().map(f=>f.text),['暴击率提高','暴击率提高']);
});

test('one-hit troop matchup never emits a crit-rate status',()=>{
    const {add}=board();
    const attacker=add(4,0,null,'cavalry'), target=add(5,0,null,'infantry');
    attacker.rollDodge=target.rollDodge=()=>false;
    engine.attackUnit(attacker,target);
    assert.ok(target.hp<target.maxHp,'ordinary attack really resolved');
    assert.equal(criticalFloats().length,0);
});
