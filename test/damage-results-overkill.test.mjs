import test from 'node:test';
import assert from 'node:assert/strict';
import { engine } from '../core/headless.js';
import { advanceAutomatedTurn, attackCityTile, BURN_MS, executeAirCommand, resolvePoisonAtTurnStart } from '../js/gameLogic.js';
import { getCurrentMatchLog,recordCommittedAction,startMatchRecording } from '../js/matchRecorder.js';
import { enqueueResultFloatText, flushFloatTexts } from '../js/floatTexts.js';
import { refreshDroneSignal } from '../commander/tianyan.js';
import { on } from '../js/eventBus.js';
import { buildUnitEffectItems } from '../js/effectItems.js';
import { changeUnitCamp } from '../js/commanderInterface.js';
import { damageCityWithFeedback } from '../js/cityDamageFeedback.js';
import { applyMovedTransportState } from '../js/transportFeedback.js';
import { setWeatherWithRangeFeedback } from '../js/weatherRangeFeedback.js';
import { buildAirCommandDamageTexts } from '../rules/airCommands.js';
import { COMMANDER_WINDUP_MS } from '../js/commanderImpactFx.js';

const s=engine.gameState;
function board() {
    engine.resetGameState();
    engine.configureSkirmishState({playerCount:2});
    engine.seedMatchRng('resolved-damage-floats');
    const {player1:friend,player2:enemy}=s.factions;
    Object.assign(s,{gameMode:'selfplay',commanderPhase:'done',currentCamp:friend,skirmishFog:false,weather:'clear',
        turnCounter:0,turnOrder:['player1','player2','neutral'],playerGold:{player1:90,player2:90,neutral:0}});
    s.tiles=[];s.tileMap=new Map();
    for(let q=-1;q<=8;q++)for(let r=-1;r<=1;r++) {
        const tile=new engine.HexTile(q,r);
        Object.assign(tile,{surface:'land',terrain:'plains',camp:q<1?friend:enemy});
        s.tiles.push(tile);s.tileMap.set(q+','+r,tile);
    }
    const at=(q,r=0)=>s.tileMap.get(q+','+r);
    function city(q,hp) {
        return Object.assign(at(q),{isCity:true,isUrban:true,hp,maxHp:250,districtId:'district'+q});
    }
    city(0,250);city(8,250);
    const troop=(type,q,r=0,commander)=> {
        const tile=at(q,r),u=new engine.Unit(type,tile.camp,tile,false,type+q+','+r,commander);
        u.canAct=true;u.isNewRecruit=false;u.rollDodge=()=>false;u._calcFloat=()=>1;
        return u;
    };
    return {at,troop,city,friend,enemy};
}
function numbersAt(tile,kind='damage') {
    return (s._pendingFloatTexts||[]).filter(f=>f.kind===kind && f.x===tile.x && f.y===tile.y && f.value>0).map(f=>f.value);
}

test('specialization floats the actual branch name once and never on restoring a preset',()=>{
    const {at,troop}=board();
    for(const q of [2,3,4]) at(q).surface='deepWater';
    const ship=troop('destroyer',2), silent=troop('destroyer',3), ai=troop('destroyer',4);
    ship._rank=1;silent._rank=2;ai._rank=1;
    s.aiActing=true; s.currentCamp=ai.camp;
    assert.equal(ship.chooseSpecialization('antiAirDestroyer',true),true);
    assert.equal(ship.chooseSpecialization('antiSubDestroyer',true),false);
    silent._setRestoredSpecialization('antiAirDestroyer');
    assert.equal(ai.chooseSpecialization('antiAirDestroyer'),true);
    const labels=(s._pendingFloatTexts||[]).filter(f=>f.tone==='specialization');
    assert.deepEqual(labels.map(f=>[f.q,f.text]),[[at(2).q,'🎖️防空驱逐舰'],[at(4).q,'🎖️防空驱逐舰']]);
});

test('city disability announces only a real shared pool transition, centered after the hit',()=>{
    const {at,city}=board();
    const center=city(5,17), edge=at(5,1);
    Object.assign(edge,{isUrban:true,urbanCenterKey:'5,0',maxHp:250,hp:17});
    assert.equal(damageCityWithFeedback(edge,10,s,{delayMs:130}),7);
    assert.equal(damageCityWithFeedback(edge,10,s,{delayMs:130}),0);
    assert.equal(edge.hp,0);
    assert.equal(damageCityWithFeedback(center,1,s),0);
    const cues=(s._pendingFloatTexts||[]).filter(f=>f.tone==='cityDisabled');
    assert.deepEqual(cues.map(c=>[c.q,c.r,c.text,Math.round(c.delayMs)]),[[5,0,'城市瘫痪',460]]);
});

test('a disconnected drone uses one ordinary confusion label and question marker',()=>{
    const {at,troop,friend}=board();
    const commander=troop('infantry',0,0,'tianyan');
    const drone=troop('drone',7);
    drone.camp=friend;drone._isDrone=true;drone._droneCampKey='player1';
    const seen=[];
    const off=on('fx:confusionMarker',event=>seen.push(event.unitId));
    try {
        refreshDroneSignal(s,friend);
        refreshDroneSignal(s,friend);
        assert.equal(drone.morale,0);
        assert.equal(drone.canAct,false);
        const packet=(s._pendingFloatTexts||[]).filter(f=>f.confusionUnitId===drone.id);
        assert.deepEqual(packet.map(f=>[f.text,f.tone,f.moraleLevel]),[['混乱','morale',0]]);
        flushFloatTexts(performance.now()+500,s);
        flushFloatTexts(performance.now()+501,s);
        assert.deepEqual(seen,[drone.id]);
        const effects=buildUnitEffectItems(drone,s);
        assert.deepEqual(effects.filter(f=>f.key.startsWith('morale:')).map(f=>[f.label,f.icon]),[['混乱','？']]);
        assert.ok(!effects.some(f=>f.label==='信号失联'));
        commander.tile.unit=null;
        commander.tile=at(6);
        commander.tile.unit=commander;
        refreshDroneSignal(s,friend);
        assert.equal(drone.morale,2);
        assert.equal(drone._droneSignalDisabled,false);
    } finally {off();}
});

test('conversion result has the destination faction color and cannot repeat on same camp',()=>{
    const {troop,friend,enemy}=board();
    enemy.colorId='purple';
    const unit=troop('infantry',0,1);
    assert.equal(unit.camp,friend);
    assert.equal(changeUnitCamp(unit,enemy,s.tiles),true);
    assert.equal(changeUnitCamp(unit,enemy,s.tiles),false);
    assert.deepEqual(s._pendingFloatTexts.filter(f=>f.tone==='converted').map(f=>[f.text,f.factionColor]),[['感化','purple']]);
});
test('scouting reveals the area with no board text or binocular icon',()=>{
    const {at,friend}=board();
    s.skirmishFog=true;
    s.playerHands.player1=['scout'];
    s.cardTargeting={cardId:'scout',targeting:'anyTileGlobal',handIndex:0};
    startMatchRecording(s);
    engine.executeTacticalCard('scout',at(4));
    const action=getCurrentMatchLog().timeline.find(e=>e.actionType==='tacticalCard');
    assert.ok(action);
    assert.equal(action.outcome.floatTexts?.length || 0,0);
    assert.ok(s.scoutReveals.player1.has('4,0'));
});
test('transport penalties appear on the actual embarkation only, and do not repeat at sea or on landing',()=>{
    const {at,troop}=board();
    at(1).surface='shallowWater';
    at(2).surface='deepWater';
    const unit=troop('infantry',0);
    unit.remainingMP=5;
    startMatchRecording(s);
    for(const q of [1,2,3]) {
        unit.remainingMP=4;
        unit.canAct=true;
        engine.moveUnit(unit,at(q));
        assert.equal(unit.tile,at(q));
        assert.equal(unit.isEmbarked,q!==3);
    }
    const actions=getCurrentMatchLog().timeline.filter(e=>e.actionType==='move');
    assert.deepEqual(actions.map(e=>(e.outcome.floatTexts||[]).filter(f=>f.tone==='statReduced').map(f=>f.text)),[
        ['攻击降低','防御降低'],[],[]
    ]);
    const landedAction=actions[2];
    assert.equal((landedAction.outcome.floatTexts||[]).some(f=>f.text==='已登陆'||f.text==='解除运输'),false);
});

test('artillery transport reports the actual range loss, not landing recovery or a clamped fog range',()=>{
    for(const [weather,range,expected] of [['clear',2,['射程降低']],['wind',3,['射程降低']],['fog',1,[]]]) {
        const {at,troop}=board();
        at(1).surface='shallowWater';
        const unit=troop('archer',0);
        s.weather=weather;
        assert.equal(unit.getEffectiveRange(),range);
        startMatchRecording(s);
        unit.remainingMP=4;
        engine.moveUnit(unit,at(1));
        assert.equal(unit.getEffectiveRange(),1);
        unit.remainingMP=4;unit.canAct=true;
        engine.moveUnit(unit,at(2));
        assert.equal(unit.getEffectiveRange(),range);
        const labels=getCurrentMatchLog().timeline.filter(e=>e.actionType==='move').map(e=>
            (e.outcome.floatTexts||[]).filter(f=>f.text?.startsWith('射程')).map(f=>f.text));
        assert.deepEqual(labels,[expected,[]]);
    }
});

test('new wind and fog announce only real range changes; expiry and unchanged values are silent',()=>{
    const {at,troop}=board();
    const gun=troop('archer',0);
    const infantry=troop('infantry',1);
    const watch=troop('infantry',8,1);
    watch.commander='astrologer';
    const sheltered=troop('archer',8,0);
    const battery=troop('shoreBattery',3,-1);
    const embarked=troop('archer',4);
    at(4).surface='shallowWater';embarked.isEmbarked=true;
    at(2,1).surface='deepWater';
    const ship=troop('destroyer',2,1);
    const labels=()=>s._pendingFloatTexts.filter(f=>f.text?.startsWith('射程')).map(f=>[f.subjectUnitId,f.text]);
    s._pendingFloatTexts=[];
    setWeatherWithRangeFeedback(s,'wind');
    assert.deepEqual([gun.getEffectiveRange(),infantry.getEffectiveRange(),embarked.getEffectiveRange(),sheltered.getEffectiveRange()],[3,1,1,2]);
    assert.deepEqual(labels(),[[gun.id,'射程提高']]);
    setWeatherWithRangeFeedback(s,'wind');
    setWeatherWithRangeFeedback(s,'clear');
    assert.deepEqual(labels(),[[gun.id,'射程提高']]);
    s._pendingFloatTexts=[];
    setWeatherWithRangeFeedback(s,'fog');
    assert.equal(ship.getEffectiveRange(),1,'range floor does not generate a float');
    assert.equal(sheltered.getEffectiveRange(),2,'weather shield protects both sides');
    assert.deepEqual(labels().sort(),[[gun.id,'射程降低'],[battery.id,'射程降低']].sort());
    s._pendingFloatTexts=[];
    setWeatherWithRangeFeedback(s,'wind');
    assert.deepEqual(labels(),[[gun.id,'射程提高']],'a shore battery only recovering from fog is silent');
});

test('a real round change records weather range results with the end-turn action',async()=>{
    const {troop,enemy}=board();
    const gun=troop('archer',0);
    troop('infantry',5);
    s.currentCamp=enemy;
    s.turnOrder=['player1','player2'];
    s.turnCounter=7;
    s._starlightResume=true; // Enter the native weather update at the next round.
    s.rng.int=()=>4;
    startMatchRecording(s);
    assert.equal(await advanceAutomatedTurn(),true);
    assert.equal(s.weather,'wind');
    const action=getCurrentMatchLog().timeline.find(e=>e.actionType==='endTurn');
    assert.deepEqual(action.outcome.floatTexts.filter(f=>f.text==='射程提高')
        .map(f=>f.subjectUnitId),[gun.id]);
});

test('embarkation does not report an attack decrease if attack was unchanged',()=>{
    const {at,troop}=board();
    const unit=troop('infantry',0);
    at(1).surface='shallowWater';
    at(0).unit=null;
    unit.tile=at(1);at(1).unit=unit;
    unit.getEffectiveAttack=()=>18;
    s._pendingFloatTexts=[];
    assert.equal(applyMovedTransportState(unit,s,100),true);
    assert.deepEqual(s._pendingFloatTexts.filter(f=>f.tone==='statReduced').map(f=>f.text),['防御降低']);
});

test('real turn end records one scoped 隐匿 result when a submarine dives',async()=>{
    const {at,troop}=board();
    at(-1).surface='deepWater';
    const sub=troop('submarine',-1);
    sub._rank=1;sub._submarineAttackExposed=true;sub._submarineLastAttackRound=-1;
    startMatchRecording(s);
    assert.equal(await advanceAutomatedTurn(),true);
    assert.equal(sub._submarineAttackExposed,false);
    const action=getCurrentMatchLog().timeline.find(e=>e.actionType==='endTurn');
    const results=action.outcome.floatTexts.filter(f=>f.tone==='concealment');
    assert.deepEqual(results.map(f=>[f.text,f.visibleToCampKeys]),[['隐匿',['player1']]]);
});

test('actual attack: overkill still displays the HP-side damage after both shields, not HP lost',()=>{
    const {at,troop}=board();
    const a=troop('archer',0),t=troop('infantry',1),guard=troop('infantry',1,1,'ironGuard');
    t.hp=t.displayHp=1;t._shield=t._shieldMax=6;guard._shield=guard._shieldMax=5;
    const roll=Math.round(a.calculateDamage(t,0,{showDamageText:false}).dmg);
    assert.ok(roll>12);
    startMatchRecording(s);
    engine.attackUnit(a,t);
    assert.equal(t.hp,0);
    assert.deepEqual(numbersAt(at(1)),[roll-11]);
    const action=getCurrentMatchLog().timeline.find(e=>e.actionType==='attack');
    assert.ok(action.outcome.floatTexts.some(f=>f.kind==='damage' && f.value===roll-11 && f.x===at(1).x));
});

test('actual attack: per-hit boss cap remains before ordinary HP exhaustion; full shields show no HP number',()=>{
    const {at,troop}=board();
    const a=troop('archer',0),t=troop('infantry',1);
    t.hp=t.displayHp=1;t._campaignHpLossCapRatio=.1;t._campaignNoCounter=true;
    const cap=Math.floor(t.maxHp*.1);
    assert.ok(a.calculateDamage(t,0,{showDamageText:false}).dmg>cap);
    t._shield=t._shieldMax=100;
    engine.attackUnit(a,t);
    assert.equal(t.hp,1);
    assert.deepEqual(numbersAt(at(1)),[]);
    assert.ok(numbersAt(at(1),'shield').length>0);
    t._shield=0;a.canAct=true;
    engine.attackUnit(a,t);
    assert.equal(t.hp,0);
    assert.deepEqual(numbersAt(at(1)),[cap]);
});

test('actual empty-city siege: HP stops at zero but city-colored damage is not clipped at 1 HP',()=>{
    const {troop,city}=board();
    const a=troop('archer',0),gate=city(1,1);
    assert.equal(attackCityTile(a,gate),true);
    assert.equal(gate.hp,0);
    const floats=(s._pendingFloatTexts||[]).filter(f=>f.q===gate.q&&f.r===gate.r&&f.isCityDamage);
    assert.equal(floats.length,1);assert.ok(floats[0].value>1);
});

test('airport strafe producer separates displayed overkill from actual HP lost, including the compatibility builder',()=>{
    const {at,troop}=board();
    const t=troop('infantry',3);
    t.hp=t.displayHp=1;t._shield=t._shieldMax=8;
    at(0).installation={type:'airfield',status:'ready',airCommandReadyRound:{}};
    startMatchRecording(s);
    assert.equal(executeAirCommand('strafe',at(0),at(3)),true);
    assert.equal(t.hp,0);
    const action=getCurrentMatchLog().timeline.find(e=>e.actionType==='airCommand');
    const hit=action.payload.results.find(e=>e.q===3);
    assert.equal(hit.hpDamage,1);
    assert.ok(hit.resolvedDamage>1 && hit.resolvedDamage<hit.damage);
    assert.deepEqual(numbersAt(at(3)),[hit.resolvedDamage]);
    assert.deepEqual(buildAirCommandDamageTexts([hit,{...hit,resolvedDamage:0}],s.tileMap,100).map(t=>t.value),[hit.resolvedDamage]);
});

test('poison tick keeps actual damage as a poison number even on a 1 HP victim',()=>{
    const {at,troop,enemy}=board();
    const t=troop('infantry',3);t.hp=1;t._shield=80;
    t._poison={remainingTicks:3,sourceCampKey:'player1',lastResolvedTurnCounter:null};
    resolvePoisonAtTurnStart(enemy);
    assert.equal(t.hp,0);
    assert.deepEqual(numbersAt(at(3)),[Math.round(t.maxHp*.15)]);
    assert.ok(s._pendingFloatTexts.some(f=>f.isPoison && f.damageType==='magic' && !f.isCrit));
    assert.equal(t._shield,80);
});

test('fire sea and smite stay noncritical and bypass ordinary shields',async()=>{
    const {troop}=board();
    const burning=troop('infantry',3);
    s.turnOrder=['player1','player2'];
    burning.fireSea={roundsRemaining:2,sourceCampKey:'player1'};
    burning._shield=100;
    await engine.advanceAutomatedTurn();
    const burn=Math.round(burning.maxHp*.05);
    assert.equal(burning.hp,burning.maxHp-burn);
    assert.equal(burning._shield,100);
    assert.ok(s._pendingFloatTexts.some(r=>r.kind==='damage'&&r.q===3&&r.value===burn&&r.damageType==='magic'&&!r.isCrit));

    const {troop:place}=board();
    const knight=place('infantry',0,0,'paladin'), target=place('infantry',1);
    target._shield=200;target._campaignNoCounter=true;knight._smiteReady=true;
    engine.attackUnit(knight,target);
    assert.equal(target.hp,target.maxHp);
    await new Promise(resolve=>setTimeout(resolve,COMMANDER_WINDUP_MS+30));
    const smite=s._pendingFloatTexts.find(f=>f.kind==='damage' && f.q===1 && f.r===0);
    assert.ok(smite?.damageType==='magic'&&!smite.isCrit);
    assert.equal(target.hp,target.maxHp-smite.value);
    assert.ok(target._shield<200&&target._shield>0,'only the ordinary swing consumes shield');
});

test('poison only floats on new infection or real duration growth, never on a tick',()=>{
    const {troop,friend,enemy}=board();
    const origin=troop('infantry',0), second=troop('infantry',2);
    const refresh=troop('infantry',1), fresh=troop('infantry',0,-1);
    const full=troop('infantry',2,1), isolated=troop('infantry',3,1);
    // Friendship controls the ticking side; exposure ignores affiliation.
    second.camp=friend;
    full.camp=enemy;fresh.camp=enemy;
    for(const [u,ticks] of [[origin,3],[second,3],[refresh,1],[full,3]]) {
        u._poison={remainingTicks:ticks,sourceCampKey:'player2',lastResolvedTurnCounter:null};
    }
    s._pendingFloatTexts=[];
    resolvePoisonAtTurnStart(friend);
    assert.deepEqual([origin._poison.remainingTicks,second._poison.remainingTicks,
        refresh._poison.remainingTicks,fresh._poison.remainingTicks,
        full._poison.remainingTicks,isolated._poison],[2,2,3,3,3,null]);
    const poisoned=(s._pendingFloatTexts||[]).filter(f=>f.kind==='status'&&f.text==='中毒');
    assert.deepEqual(poisoned.map(f=>`${f.q},${f.r}`).sort(),['0,-1','1,0']);
    assert.equal((s._pendingFloatTexts||[]).some(f=>f.text==='毒发'||f.text==='感染'),false);
    const before=fresh.hp;
    resolvePoisonAtTurnStart(enemy);
    assert.equal(fresh.hp,before,'new infection cannot tick during the same turn');
});

test('first poison card queues one status result and does not display damage until the victim’s turn',()=>{
    const {at,troop}=board();
    const t=troop('infantry',3);
    s.playerHands.player1=['poison'];
    s.cardTargeting={cardId:'poison',targeting:'anyUnit',handIndex:0};
    startMatchRecording(s);
    engine.executeTacticalCard('poison',at(3));
    assert.equal(t._poison.remainingTicks,3);
    assert.equal(t.hp,t.maxHp);
    const action=getCurrentMatchLog().timeline.find(e=>e.actionType==='tacticalCard');
    assert.deepEqual(action.outcome.floatTexts.map(r=>[r.kind,r.text,r.tone]),[['status','中毒','poison']]);
});

test('heal card announces 解除中毒 only when a poison status was actually removed',()=>{
    const {at,troop}=board();
    const poisoned=troop('infantry',0), clean=troop('infantry',-1);
    poisoned.hp-=40;clean.hp-=40;
    poisoned._poison={remainingTicks:2,sourceCampKey:'player2'};
    s.playerHands.player1=['heal','heal'];
    startMatchRecording(s);
    for(const q of [0,-1]) {
        s.cardTargeting={cardId:'heal',targeting:'friendlyUnit',handIndex:0};
        engine.executeTacticalCard('heal',at(q));
    }
    assert.equal(poisoned._poison,null);
    const status=getCurrentMatchLog().timeline.filter(e=>e.actionType==='tacticalCard')
        .flatMap(e=>e.outcome.floatTexts||[]).filter(e=>e.tone==='statusRemoved');
    assert.deepEqual(status.map(e=>[e.q,e.text]),[[0,'解除中毒']]);
});

test('delayed lightning records a boss-capped damage number only when the actual card hits',async()=>{
    const {at,troop}=board();
    const t=troop('infantry',3);t.hp=1;t._campaignHpLossCapRatio=.10;
    s.playerHands.player1=['lightning'];
    s.cardTargeting={cardId:'lightning', targeting:'enemyGlobal', handIndex:0};
    startMatchRecording(s);
    engine.executeTacticalCard('lightning',at(3));
    const action=getCurrentMatchLog().timeline.find(e=>e.actionType==='tacticalCard');
    assert.ok(action?.payload.damageResolvedAtImpact);
    assert.equal(t.hp,1);
    assert.ok(!action.outcome.floatTexts?.some(f=>f.kind==='damage'));
    await new Promise(resolve=>setTimeout(resolve,BURN_MS+40));
    assert.equal(t.hp,0);
    assert.deepEqual(action.outcome.floatTexts?.filter(f=>f.kind==='damage').map(f=>[f.value,f.delayMs,f.damageType,f.isTrueDmg]),
        [[Math.floor(t.maxHp*.10),BURN_MS,'magic',true]]);
});

test('a long offline match still records new damage after the bounded float queue is full',()=>{
    board();startMatchRecording(s);
    for(let i=0;i<300;i++)enqueueResultFloatText({result:'damage',x:i,y:42,amount:10});
    recordCommittedAction(s,{actionType:'attack'});
    enqueueResultFloatText({result:'damage',x:800,y:42,amount:39});
    const next=recordCommittedAction(s,{actionType:'attack'});
    assert.deepEqual(next.outcome.floatTexts.map(f=>[f.x,f.value]),[[800,39]]);
});
