import test from 'node:test';
import assert from 'node:assert/strict';
import { engine } from '../core/headless.js';
import { executeAirfieldConstruction, executeConstructionAt, executeEngineerBunkerConstruction, executeShoreBatteryConstruction,
    executeEngineerFlak, executeEngineerTrench, executeFieldRepair, getAttackableTiles } from '../js/gameLogic.js';
import { getCurrentMatchLog, startMatchRecording } from '../js/matchRecorder.js';
import { getAntiAirReduction } from '../rules/antiAir.js';
import { getAirCommandAvailability } from '../rules/airCommands.js';
import { isAirfieldOperational, isDefenseBuildingOperational, isFieldFortificationOperational } from '../rules/fortificationReadiness.js';

const s=engine.gameState;
function setup() {
    engine.resetGameState(); engine.configureSkirmishState({playerCount:2}); engine.seedMatchRng('operational-forts');
    const {player1,player2}=s.factions;
    Object.assign(s,{gameMode:'selfplay',commanderPhase:'done',currentCamp:player2,skirmishFog:false,weather:'clear',
        turnCounter:1,turnOrder:['player1','player2'],playerGold:{player1:100,player2:100,neutral:0}});
    s.tiles=[];s.tileMap=new Map();
    for(let q=-1;q<=9;q++)for(let r=-1;r<=1;r++) {
        const tile=new engine.HexTile(q,r);
        Object.assign(tile,{surface:'land',terrain:'plains',camp:q<4?player1:player2});
        s.tiles.push(tile);s.tileMap.set(q+','+r,tile);
    }
    const at=(q,r=0)=>s.tileMap.get(q+','+r);
    for(const q of [0,8]) Object.assign(at(q),{isCity:true,isUrban:true,hp:250,maxHp:250,districtId:'home-'+q});
    const troop=(type,q,r=0,commander=null)=>{
        const tile=at(q,r),u=new engine.Unit(type,tile.camp,tile,false,`${type}${q},${r}`,commander);
        u.canAct=true;u.isNewRecruit=false;u.rollDodge=()=>false;u._calcFloat=()=>1;
        return u;
    };
    return {at,troop,player1,player2};
}

test('finished models and one float at build; only the owner’s next turn activates defence and runway',async()=>{
    const {at,troop,player1,player2}=setup();
    const attacker=troop('infantry',3), dugIn=troop('infantry',4,1);
    troop('infantry',6); at(7).fortification='flak'; troop('infantry',7);
    const damage=()=>attacker.calculateDamage(dugIn,0,{showDamageText:false}).dmg;
    const base=damage(), aa=q=>getAntiAirReduction(at(q),player1,s.tileMap,{state:s});
    assert.ok(aa(7)>0,'preplaced flak is ready');
    startMatchRecording(s);
    for(const [kind,q,r] of [['trench',4,1],['flak',6,0],['bunker',4,0]]) assert.equal(executeConstructionAt(kind,at(q,r)),true);
    assert.equal(executeAirfieldConstruction(at(8)),true);
    const bunker=at(4).unit;
    assert.equal(bunker.type,'mgNest'); assert.ok(!bunker._constructionScaffold);
    assert.equal(at(8).installation.status,'ready','normal runway model, not a scaffold');
    const labels=getCurrentMatchLog().timeline.filter(e=>e.kind==='action').flatMap(e=>e.outcome.floatTexts||[]);
    assert.deepEqual(labels.filter(e=>e.tone==='construction').map(e=>e.text),['🛠️战壕','🛠️高射机枪','🛠️碉堡','🛠️机场']);
    const dormant=()=>{
        assert.equal(damage(),base); assert.equal(aa(6),0);
        assert.equal(bunker.calculateCounterDamage(attacker,0,{showDamageText:false}).dmg,0);
        assert.equal(getAirCommandAvailability('strafe',at(8),s).available,false);
    };
    dormant(); await engine.advanceAutomatedTurn();
    assert.equal(s.currentCamp,player1); dormant(); bunker.hp=140;
    await engine.advanceAutomatedTurn(); assert.equal(s.currentCamp,player2);
    assert.equal(bunker.hp,140); assert.ok(damage()<base && aa(6)>0);
    assert.ok(bunker.calculateCounterDamage(attacker,0,{showDamageText:false}).dmg>0);
    assert.ok(getAttackableTiles(bunker).includes(attacker.tile)); assert.equal(bunker.canAct,true);
    assert.equal(getAirCommandAvailability('strafe',at(8),s).available,true);
    assert.ok(!(s._pendingFloatTexts||[]).some(e=>['施工中','碉堡完工','机场完工'].includes(e.text)));
});

test('both shore battery entry points erect the same dormant defensive unit',()=>{
    for(const recruit of [false,true]) {
        const {at}=setup();
        Object.assign(at(8,-1),{surface:'shallowWater',terrain:'water'});
        Object.assign(at(9,-1),{surface:'shallowWater',terrain:'water'});
        const tile=at(9);
        if (recruit) { s.selectedCityTile=tile; engine.recruitUnit('shoreBattery'); }
        else assert.equal(executeShoreBatteryConstruction(tile),true);
        assert.equal(tile.unit?.type,'shoreBattery');
        assert.equal(tile.unit._isImmobile,true);
        assert.equal(isDefenseBuildingOperational(tile.unit),false);
    }
});

test('engineer and bunker card build immediately; field repair floats only structural heal',()=>{
    const {at,troop}=setup();
    const engineer=troop('infantry',4,0,'engineer'), flak=troop('infantry',6,0,'engineer'), trench=troop('infantry',7,0,'engineer');
    assert.equal(executeEngineerBunkerConstruction(engineer,at(5)),true);
    const bunker=at(5).unit;
    assert.ok(bunker&&!bunker._engineerScaffold&&!engineer._engineerConstruction);
    assert.equal(isDefenseBuildingOperational(bunker),false);
    assert.deepEqual([engineer.canAct,engineer.remainingMP],[false,0]);
    assert.equal(executeEngineerFlak(flak),true); assert.equal(executeEngineerTrench(trench),true);
    assert.equal(isFieldFortificationOperational(at(6).fieldFortification),false);
    assert.equal(isFieldFortificationOperational(at(7).fieldFortification),false);
    bunker.hp=50; engineer.canAct=true; startMatchRecording(s);
    assert.equal(executeFieldRepair(engineer,bunker),true); assert.equal(bunker.hp,150);
    const action=getCurrentMatchLog().timeline.find(e=>e.actionType==='fieldRepair');
    assert.deepEqual(action.outcome.floatTexts.map(f=>[f.value,f.isCityHeal,f.text]),[[100,true,undefined]]);
    s.playerHands.player2=['mgNest']; s.cardTargeting={cardId:'mgNest',targeting:'emptyFriendlyNonCity',handIndex:0};
    engine.executeTacticalCard('mgNest',at(9));
    assert.equal(at(9).unit?.type,'mgNest'); assert.equal(!!at(9).unit._airdropWaiting,false);
    assert.equal(isDefenseBuildingOperational(at(9).unit),false);
});

test('network/load preserve pending markers and migrate legacy scaffolds with their HP',()=>{
    const {at,troop}=setup();
    const engineer=troop('infantry',4,0,'engineer');
    assert.equal(executeEngineerBunkerConstruction(engineer,at(5)),true);
    assert.equal(executeConstructionAt('flak',at(6)),true); assert.equal(executeAirfieldConstruction(at(8)),true);
    const snapshot=engine.serializeState(), tile=q=>s.tileMap.get(`${q},0`);
    engine.deserializeState(structuredClone(snapshot),engine.HexTile,engine.Unit);
    assert.deepEqual([isDefenseBuildingOperational(tile(5).unit),isFieldFortificationOperational(tile(6).fieldFortification),isAirfieldOperational(tile(8).installation)], [false,false,false]);
    const builder=snapshot.tiles.find(t=>t.q===4&&t.r===0).unit, old=snapshot.tiles.find(t=>t.q===5&&t.r===0).unit;
    delete old.fortificationReadyRound;
    old.engineerScaffold={builderId:builder.id,turnsRemaining:1}; old.hp=83;
    builder.engineerConstruction={scaffoldId:old.id,turnsRemaining:1};
    const airport=snapshot.tiles.find(t=>t.q===8&&t.r===0).installation;
    delete airport.operationalFromRound; airport.status='constructing'; airport.constructionReadyRound=1;
    engine.deserializeState(snapshot,engine.HexTile,engine.Unit);
    assert.deepEqual([tile(5).unit.hp,tile(5).unit._engineerScaffold,tile(5).unit._fortificationReadyRound,tile(4).unit._engineerConstruction],[83,null,1,null]);
    assert.deepEqual([tile(8).installation.status,tile(8).installation.operationalFromRound],['ready',1]);
});
