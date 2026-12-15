import test from 'node:test';
import assert from 'node:assert/strict';
import { installCampaignCombat, campaignProtected, canTargetCampaignStructure,
    withCampaignCombatAction, damageCampaignStructure } from '../rules/campaignCombat.js';
import { damageCityPool, isCitySiegeBlocked } from '../rules/citySiege.js';
import { canUnitOccupyTile, resolveMovementStep } from '../rules/movement.js';

test('tower breaks at action boundary; the same grouped strike cannot bypass the shield',()=>{
    const crown={id:'crown'},guard={id:'guard'};
    const actor={camp:crown}, defender={camp:guard};
    const tower={q:0,r:0,s:0,surface:'deepWater',camp:null};
    tower._campaignStructure={tile:tower,hp:85,maxHp:85};
    const city={q:1,r:0,s:-1,isCity:true,hp:250,maxHp:250,camp:guard,unit:defender};
    const state={tiles:[tower,city],tileMap:new Map([['0,0',tower],['1,0',city]]),currentCamp:crown,
        turnOrder:['crown','guard'],diplomacy:{crown:{guard:'enemy'},guard:{crown:'enemy'}}};
    let closed=true;
    const events=[];
    const off=installCampaignCombat(state,{
        protects:(tile,unit)=>closed && tile===city && (!unit || unit.camp===guard),
        canDamageStructure:(structure,source)=>source.sourceCampKey==='crown' && source.kind!=='delayed',
        damageStructure:(structure,damage)=>{structure.hp=Math.max(0,structure.hp-damage); if(!structure.hp)closed=false;},
        beginAction:kind=>events.push('begin:'+kind),endAction:kind=>events.push('end:'+kind)
    });
    assert.equal(canTargetCampaignStructure(state,tower,actor),true);
    assert.equal(canUnitOccupyTile('destroyer',tower,state),false);
    assert.equal(resolveMovementStep('destroyer',city,tower,state).allowed,false);
    assert.equal(damageCampaignStructure(state,tower,100,{kind:'delayed',attacker:actor}),0);
    assert.equal(damageCityPool(city,50,state.tileMap),250);
    withCampaignCombatAction(state,'air',()=>{
        assert.equal(damageCampaignStructure(state,tower,100,{kind:'air',sourceCampKey:'crown'}),85);
        assert.equal(closed,false);
        assert.equal(campaignProtected(state,city,defender),true);
        assert.equal(damageCityPool(city,50,state.tileMap),250);
    });
    assert.equal(campaignProtected(state,city,defender),false);
    assert.equal(damageCityPool(city,50,state.tileMap),200);
    assert.deepEqual(events,['begin:air','end:air']);
    assert.equal(canTargetCampaignStructure(state,tower,actor),false);
    assert.equal(canUnitOccupyTile('destroyer',tower,state),false);
    off();
    assert.equal(state._campaignCombat,undefined);
});

test('scenario can reserve the river to ships without blocking ordinary bridges or naval passages',()=>{
    const land={q:0,r:0,s:0,surface:'land'};
    const bridge={q:0,r:1,s:-1,surface:'land'};
    const westWater={q:1,r:0,s:-1,surface:'deepWater'};
    const eastWater={q:2,r:0,s:-2,surface:'deepWater'};
    const state={_campaignNoLandEmbark:true};
    assert.equal(resolveMovementStep('infantry',land,westWater,{}).allowed,true);
    assert.equal(resolveMovementStep('infantry',land,westWater,state).allowed,false);
    assert.equal(resolveMovementStep('infantry',land,bridge,state).allowed,true);
    assert.equal(resolveMovementStep('destroyer',westWater,eastWater,state).allowed,true);
});
