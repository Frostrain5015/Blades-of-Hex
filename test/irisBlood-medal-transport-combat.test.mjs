import assert from 'node:assert/strict';
import test from 'node:test';
import { engine } from '../core/headless.js';
import { areCommanderMechanicsSuppressed, resolveMovementStep } from '../rules/movement.js';
import { applyMovedTransportState } from '../js/transportFeedback.js';
import { drainPendingFloatTexts } from '../js/floatTexts.js';

const s=engine.gameState;
function fixture() {
    engine.resetGameState();
    engine.configureSkirmishState({playerCount:2});
    const [land,water,land2,water2,water3]=[[0,0],[1,0],[0,1],[2,0],[3,0]].map(([q,r],i)=>{
        const tile=new engine.HexTile(q,r);
        Object.assign(tile,{surface:[1,3,4].includes(i)?'shallowWater':'land',terrain:'plains'});
        return tile;
    });
    s.tiles=[land,water,land2,water2,water3];
    s.tileMap=new Map(s.tiles.map(t=>[t.q+','+t.r,t]));
    Object.assign(s,{campaignMode:true,campaignId:'iris-blood',localPlayerCampKey:'player1',_irisMedals:[]});
    return {land,water,land2,water2,water3,mine:s.factions.player1,enemy:s.factions.player2};
}

function physicalDamage(attacker,defender) {
    return attacker._resolveDamage(attacker,defender,1,0,false,false,false,0,0,false,0,0,
        {attackPower:100,ignoreCounterRelation:true,ignoreCrossDomain:true,floatOverride:1}).dmg;
}

test('medal 17 preserves native armor, speed, artillery range and attack through embarkation',()=>{
    const {land,water,land2,mine,enemy}=fixture();
    const transport=new engine.Unit('archer',mine,land,false,'ford-gun','berserker');
    transport._rankPanelDefenseBonus=.10;
    transport._rankPanelSpeedBonus=3;
    transport.hp=Math.floor(transport.maxHp/2);
    const foe=new engine.Unit('infantry',enemy,land2,false,'enemy');
    const landStats=[transport.getEffectiveAttack(),transport.getEffectiveSpeed(),transport.getEffectiveRange(),physicalDamage(foe,transport)];
    assert.equal(resolveMovementStep(transport,land,water,s).transportSpeedCap,4);
    s._irisMedals=[17];
    const step=resolveMovementStep(transport,land,water,s);
    assert.equal(step.transportSpeedCap,null);
    assert.equal(step.drainRemaining,true,'embarking outside a port still ends movement');
    transport.tile=water;water.unit=transport;land.unit=null;
    drainPendingFloatTexts(s);
    applyMovedTransportState(transport,s,0,land);
    assert.deepEqual([transport.getEffectiveAttack(),transport.getEffectiveSpeed(),transport.getEffectiveRange(),physicalDamage(foe,transport)],landStats);
    assert.deepEqual(drainPendingFloatTexts(s) || [],[]);
    assert.equal(areCommanderMechanicsSuppressed(transport),true);
    s._irisMedals=[];
    assert.ok(transport.getEffectiveAttack()<landStats[0]);
    assert.equal(transport.getEffectiveSpeed(),4);
    assert.equal(transport.getEffectiveRange(),1);
    assert.ok(physicalDamage(foe,transport)>landStats[3]);
});

test('medal 17 increases only actual naval armor; medal 19 buffs artillery armor and both crit rolls',()=>{
    const {land,land2,water,water2,mine,enemy}=fixture();
    const frigate=new engine.Unit('warship',mine,water,false,'fleet');
    const enemyFleet=new engine.Unit('warship',enemy,water2,false,'opponent');
    const gun=new engine.Unit('archer',mine,land,false,'gun');
    const opp=new engine.Unit('archer',enemy,land2,false,'opp');
    const fleetBaseline=[frigate.getEffectiveAttack(),physicalDamage(enemyFleet,frigate)];
    const gunBaseline=physicalDamage(opp,gun);
    let critBonus;
    gun._calcFloat=(_counter,_city,bonus)=>{critBonus=bonus;return 1;};
    gun.calculateDamage(opp,0,{showDamageText:false});
    const attackCrit=critBonus;
    gun.calculateCounterDamage(opp,0,{showDamageText:false});
    const counterCrit=critBonus;
    gun.counterAttackCount=0;
    s._irisMedals=[17,19];
    assert.equal(frigate.getEffectiveAttack(),fleetBaseline[0]);
    assert.ok(Math.abs(fleetBaseline[1]-physicalDamage(enemyFleet,frigate)-20)<1e-8);
    assert.ok(Math.abs(gunBaseline-physicalDamage(opp,gun)-15)<1e-8);
    gun.calculateDamage(opp,0,{showDamageText:false});
    assert.equal(critBonus-attackCrit,.25);
    gun.calculateCounterDamage(opp,0,{showDamageText:false});
    assert.equal(critBonus-counterCrit,.25);
});