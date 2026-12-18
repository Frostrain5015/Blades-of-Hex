import test from 'node:test';
import assert from 'node:assert/strict';
import {engine} from '../core/headless.js';
import {createRoyalWatcherRules} from '../campaign/content/irisBlood/royalWatcherRules.js';
import {applyIrisSecondAction} from '../rules/irisBloodMedals.js';
import {startMatchRecording,getCurrentMatchLog} from '../js/matchRecorder.js';
import {captureAuraResults,presentAuraChanges} from '../js/auraFeedback.js';

const s=engine.gameState;
function board(){
    engine.resetGameState();
    engine.configureSkirmishState({playerCount:2});
    engine.seedMatchRng('aura-result');
    const {player1:friend,player2:enemy}=s.factions;
    Object.assign(s,{gameMode:'selfplay',commanderPhase:'done',currentCamp:friend,skirmishFog:false,
        weather:'clear',turnCounter:0,turnOrder:['player1','player2','neutral'],tiles:[],tileMap:new Map()});
    for(let q=-3;q<=9;q++)for(let r=-2;r<=2;r++){
        const tile=new engine.HexTile(q,r);
        Object.assign(tile,{surface:'land',terrain:'plains',camp:friend});
        s.tiles.push(tile);s.tileMap.set(q+','+r,tile);
    }
    const at=(q,r=0)=>s.tileMap.get(q+','+r);
    const troop=(id,q,r=0,commander,camp=friend)=>new engine.Unit('infantry',camp,at(q,r),false,id,commander);
    function move(unit,q,r=0) {
        unit.canAct=true;unit.isNewRecruit=false;unit.remainingMP=Math.max(9,unit.getEffectiveSpeed());
        s.currentCamp=unit.camp;
        engine.moveUnit(unit,at(q,r));
        assert.equal(unit.tile,at(q,r));
    }
    const floats=(q,r=0)=>(s._pendingFloatTexts||[]).filter(f=>f.q===q&&f.r===r
        && (f.tone==='auraGain'||f.tone==='statReduced')).map(f=>f.text);
    return {at,troop,move,floats,friend,enemy};
}
test('committed move gains actual Paladin benefits, retains equal overlap, and reports leaving',()=>{
    const {troop,move,floats}=board();
    troop('palA',2,0,'paladin');troop('palB',3,0,'paladin');
    const ally=troop('ally',0,1);
    startMatchRecording(s);
    move(ally,1,1);
    assert.deepEqual(floats(1,1),['伤害提高','免疫夹击士气下降']);
    move(ally,2,1);
    assert.deepEqual(floats(2,1),[]);
    move(ally,2,2);
    assert.deepEqual(floats(2,2),['伤害降低','失去夹击士气免疫']);
    const timeline=getCurrentMatchLog().timeline.filter(e=>e.actionType==='move');
    assert.deepEqual(timeline.map(e=>e.outcome.floatTexts?.filter(f=>f.tone==='auraGain'||f.tone==='statReduced').length ?? 0),[2,0,2]);
});
test('Iron Guard reports defense and protection only with a working shield',()=>{
    const {troop,move,floats}=board();
    const guard=troop('guard',2,0,'ironGuard');
    const ally=troop('ally',0);
    guard._shield=0;
    move(ally,1);
    assert.deepEqual(floats(1),[]);
    const before=captureAuraResults(s);
    guard._shield=80;
    presentAuraChanges(s,before);
    assert.deepEqual(floats(1),['防御提高','获得伤害分担']);
    const restored=captureAuraResults(s);
    guard._shield=0;
    s._pendingFloatTexts=[];
    presentAuraChanges(s,restored);
    assert.deepEqual(floats(1),['防御降低','失去伤害分担']);
});
test('Staller reports actual snare stages and the separate allied ranged defense',()=>{
    const {troop,move,floats,enemy}=board();
    troop('staller',3,0,'staller');
    const foe=troop('enemy',0,0,undefined,enemy);
    const ally=troop('ally',6);
    move(foe,1);move(foe,2);move(foe,1);move(foe,0);
    assert.deepEqual(floats(1),['缚足','缚足减轻']);
    assert.deepEqual(floats(2),['缚足加深']);
    assert.deepEqual(floats(0),['解除缚足']);
    move(ally,5);
    assert.deepEqual(floats(5),['远程防御提高']);
    move(ally,6);
    assert.deepEqual(floats(6),['远程防御降低']);
});

test('Titus mark reports defense only; Adrian curse reports actual action cap and defense',()=>{
    const {troop,floats,enemy}=board();
    const source=troop('watcher',0), target=troop('target',2,0,undefined,enemy);
    const titus=createRoyalWatcherRules(s,source,()=>true,{stance:true});
    source.canAct=true;source.isNewRecruit=false;
    assert.equal(titus.toggle(),true);
    assert.equal(titus.mark(target),true);
    assert.deepEqual(floats(2),['防御降低']);
    titus.dispose();
    s._pendingFloatTexts=[];
    const adrian=createRoyalWatcherRules(s,source);
    const cap=target.getEffectiveSpeed();
    assert.equal(adrian.mark(target),true);
    assert.equal(target.getEffectiveSpeed(),cap-3);
    assert.equal(adrian.mark(target),false);
    assert.deepEqual(floats(2),['行动力上限降低','防御降低']);
    adrian.dispose();
});

test('second-action blessing reports attack and defense only when first activated, not on renewal',()=>{
    const {troop,floats}=board();
    const unit=troop('recipient',0);
    Object.assign(s,{campaignMode:true,campaignId:'iris-blood',localPlayerCampKey:'player1',_irisMedals:[14]});
    assert.equal(applyIrisSecondAction(s,unit),true);
    assert.equal(applyIrisSecondAction(s,unit),false);
    assert.deepEqual(floats(0),['攻击提高','防御提高']);
    s.turnCounter=3;
    unit._aureliaOathUntilRound=3;
    assert.equal(applyIrisSecondAction(s,unit),true);
    assert.deepEqual(floats(0),['攻击提高','防御提高']);
});

test('adding or removing the last source reports only pre-existing recipients and computes each delay once',()=>{
    const {troop,floats}=board();
    const ally=troop('existing-ally',1);
    const empty=captureAuraResults(s);
    const paladin=troop('introduced-source',2,0,'paladin');
    const lookups=[];
    presentAuraChanges(s,empty,unit=>{lookups.push(unit.id);return 225;});
    assert.deepEqual(lookups,[ally.id]);
    assert.deepEqual(floats(1),['伤害提高','免疫夹击士气下降']);
    assert.deepEqual(floats(2),[]);
    const active=captureAuraResults(s);
    s._pendingFloatTexts=[];
    paladin.isEmbarked=true; // aura suppression still affects former recipients outside the sparse after footprint
    presentAuraChanges(s,active);
    assert.deepEqual(floats(1),['伤害降低','失去夹击士气免疫']);
});

test('a sparse field uses its footprint, not a radius query for every distant unit',async()=>{
    const {friend,enemy}=board();
    const radius=12, occupied=[];
    s.tiles=[];s.tileMap=new Map();
    let reads=0;
    const get=s.tileMap.get.bind(s.tileMap);
    s.tileMap.get=key=>{reads++;return get(key);};
    for(let q=-radius;q<=radius;q++)for(let r=-radius;r<=radius;r++) {
        const tile=new engine.HexTile(q,r);
        Object.assign(tile,{surface:'land',terrain:'plains',camp:friend});
        s.tiles.push(tile);s.tileMap.set(q+','+r,tile);
        if ((q+r)%3===0 && (Math.abs(q)>3 || Math.abs(r)>3)) {
            occupied.push(new engine.Unit('infantry',friend,tile,false,`occupied:${q},${r}`));
        }
    }
    const ally=new engine.Unit('infantry',friend,get('1,0'),false,'nearest-ally');
    const foe=new engine.Unit('infantry',enemy,get('-2,0'),false,'nearest-enemy');
    const beforeEmpty=captureAuraResults(s);
    assert.ok(beforeEmpty.size>=190);
    assert.equal(reads,0);
    assert.equal(presentAuraChanges(s,beforeEmpty),undefined);
    assert.equal(reads,0);
    new engine.Unit('infantry',friend,get('0,0'),false,'staller','staller');
    const {getCommanderFieldDefenseBonus,getStallerSnareLayers}=await import('../js/commanderInterface.js');
    reads=0;
    for(const u of [...occupied,ally,foe]) {
        getCommanderFieldDefenseBonus(u.tile,u.camp,s.tileMap);
        getStallerSnareLayers(u.tile,u.camp,s.tileMap);
    }
    const baseline=reads;
    reads=0;
    const before=captureAuraResults(s);
    presentAuraChanges(s,before);
    assert.ok(baseline>6000);
    assert.ok(reads<300,`neighbor lookups: ${reads} vs at least ${baseline} per old pass`);
    assert.equal(before.get(ally.id).stallerDefense,.25);
    assert.equal(before.get(foe.id).snare,1);
    console.log(`aura neighbor lookups: ${reads} for capture + comparison; legacy full snapshot alone at least ${baseline}`);
});
