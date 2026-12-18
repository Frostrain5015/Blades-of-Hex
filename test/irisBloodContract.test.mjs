import test from 'node:test';
import assert from 'node:assert/strict';
import { getChronicle } from '../campaign/catalog.js';
import { PHASES, reinforceWings, springPalaceAmbushes, selectTargets, setPhase,
    applyWhisperHits, resetPalaceMorale, markRegentPressure, turnToRegent, clearRegentPressure
} from '../campaign/content/irisBlood/palaceRules.js';
import { createRng } from '../core/rng.js';
import { getIrisOathBudget, canTriggerAureliaRescue } from '../rules/aurelia.js';
import { getActiveFactionSynergies } from '../rules/factionSynergies.js';
import { buildPalacePartitions, palaceWalkDistances } from '../campaign/content/irisBlood/palaceWalls.js';
import { resolveMovementStep } from '../rules/movement.js';
import { hexDistance } from '../rules/hex.js';
const storage = new Map();
globalThis.localStorage = {
    getItem: key => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
    removeItem: key => storage.delete(key)
};
const { isScenarioUnlocked } = await import('../campaign/progress.js');
const { getUnlockedIrisMedals } = await import('../campaign/content/irisBlood/medals.js');
import {
    applyIrisOpeningMedals, applyIrisSecondAction, getIrisAirDamageBonus,
    getIrisAirfieldBaseCost, getIrisArtilleryDefenseBonus, getIrisArtilleryCritBonus, getIrisDrawBaseCost,
    getIrisNavalMedalDefense, ignoresIrisTransportPenalty, hasIrisMedal
} from '../rules/irisBloodMedals.js';
import { sanitizeIrisMedals } from '../campaign/irisMedalData.js';
import { chooseLocalMandarinVoice, playLocalMandarinLine } from '../campaign/content/irisBlood/localVoice.js';

test('voiced battle lines use only a local Mandarin voice and respect mute', () => {
    const online = { lang: 'zh-CN', localService: false };
    const local = { lang: 'zh-CN', localService: true };
    const other = { lang: 'en-US', localService: true };
    assert.equal(chooseLocalMandarinVoice([online, other]), null);
    assert.equal(chooseLocalMandarinVoice([online, other, local]), local);
    const spoken = [];
    let canceled = 0;
    const speech = { getVoices: () => [online, local], speak: line => spoken.push(line), cancel: () => canceled++ };
    const Utterance = class { constructor(text) { this.text = text; } };
    assert.equal(playLocalMandarinLine('破开外廷！', 0, speech, Utterance), null);
    const stop = playLocalMandarinLine('破开外廷！', .45, speech, Utterance);
    assert.equal(spoken.length, 1);
    assert.equal(spoken[0].voice, local);
    assert.equal(spoken[0].volume, .45);
    stop(); stop();
    assert.equal(canceled, 1);
});

const mine = { id: 'crown' };
const enemy = { id: 'regency' };
function state() {
    return {
        campaignMode: true, campaignId: 'iris-blood', localPlayerCampKey: mine.id,
        currentCamp: mine, turnCounter: 0, turnOrder: [mine.id, enemy.id],
        playerGold: { crown: 8, regency: 8 }, playerHands: { crown: [], regency: [] }, tiles: []
    };
}
test('fifth draft has 16 main chapters and four independent exercises, separate from archived campaign', () => {
    const iris = getChronicle('iris-blood');
    assert.equal(iris.storageKey, 'bladesOfHex.campaign.irisBlood');
    assert.notEqual(iris.storageKey, getChronicle('blood-iris').storageKey);
    assert.deepEqual(iris.scenarios.filter(s => !s.drill).map(s => s.id),
        Array.from({ length: 16 }, (_, i) => 'iris-' + String(i + 1).padStart(2, '0')));
    assert.deepEqual(iris.scenarios.filter(s => s.drill).map(s => s.prerequisiteId),
        ['iris-03', 'iris-05', 'iris-08', 'iris-11']);
    const finale = iris.scenarios[15];
    const griffin = iris.scenarios[13];
    assert.deepEqual(iris.scenarios.filter(s=>s.available).map(s=>s.id),['iris-01','iris-10','iris-14','iris-16']);
    assert.ok(isScenarioUnlocked(iris.scenarios, 'iris-01', { scenarioStars: {} }));
    assert.equal(isScenarioUnlocked(iris.scenarios, 'iris-02', {scenarioStars:{ 'iris-01':3 }}),false);
    assert.deepEqual(getUnlockedIrisMedals({scenarioStars:{ 'iris-01':1 }}),[1]);
    assert.ok(isScenarioUnlocked(iris.scenarios, griffin.id, { scenarioStars: {} }));
    assert.equal(griffin.trialMedals,false);
    assert.equal(griffin.reviewOnly,false);
    assert.equal(isScenarioUnlocked(iris.scenarios, 'iris-15', { scenarioStars: { 'iris-14':3 } }),false);
    assert.equal(finale.title, '王冠之重');
    assert.equal(finale.phases, 3);
    assert.ok(isScenarioUnlocked(iris.scenarios, finale.id, { scenarioStars: {} }));
    for (const meta of iris.scenarios.filter(s => !s.available)) {
        assert.equal(isScenarioUnlocked(iris.scenarios, meta.id, { scenarioStars: { [meta.id]: 3 } }), false);
    }
});
test('medals derive from actual new campaign stars; equip at most two eligible medals', () => {
    const unlocked = getUnlockedIrisMedals({ scenarioStars: { 'bi-t1-sheath': 3, 'iris-05': 1, 'iris-10': 3, 'iris-e3': 1 } });
    assert.deepEqual(unlocked, [5, 10, 19]);
    assert.deepEqual(sanitizeIrisMedals([1, '5', 5, 19, 10, -1], unlocked), [5, 19]);
});
test('opening funds and cards are applied once and only to the player camp', () => {
    const gs = state();
    gs.playerHands.crown = [{ id: 'shield' }, 'scout', 'mine'];
    assert.deepEqual(applyIrisOpeningMedals(gs, [5, 18]), [5, 18]);
    applyIrisOpeningMedals(gs, [5, 18]);
    assert.deepEqual(gs.playerGold, { crown: 18, regency: 8 });
    assert.deepEqual(gs.playerHands, { crown: ['forceMarch', {id:'shield'}, 'scout', 'mine'], regency: [] });
});
test('opening health bonus preserves proportional loss without touching enemies', () => {
    const gs = state();
    const make = camp => ({ camp, isCommanderUnit: true, hp: 80, maxHp: 100,
        refreshCampaignEffectState() { this.maxHp += this._campaignEffects[0].statMods.hpPct; } });
    const ally = make(mine), foe = make(enemy);
    gs.tiles = [{ unit: ally }, { unit: foe }];
    applyIrisOpeningMedals(gs, [1]);
    assert.deepEqual([ally.maxHp, ally.hp, ally.displayHp, foe.maxHp, foe.hp], [125, 100, 100, 100, 80]);
});
test('medal modifiers and one-round second action are scoped by camp, class and match', () => {
    const gs = state();
    gs._irisMedals = [14, 17];
    const naval = { hp: 100, camp: mine, config: { movementDomain: 'naval' } };
    assert.equal(getIrisNavalMedalDefense(gs, naval), .20);
    assert.equal(getIrisNavalMedalDefense(gs, { ...naval, camp: enemy }), 0);
    const transport={ camp:mine,type:'infantry',isEmbarked:true };
    assert.equal(getIrisNavalMedalDefense(gs,transport),0);
    assert.equal(ignoresIrisTransportPenalty(gs,transport),true);
    assert.equal(applyIrisSecondAction(gs, naval), true);
    assert.equal(naval._aureliaOathUntilRound, 1);
    assert.equal(applyIrisSecondAction(gs, naval), false);
    gs.turnCounter = 2;
    naval._aureliaOathUntilRound = 4;
    assert.equal(applyIrisSecondAction(gs, naval), true);
    assert.equal(naval._aureliaOathUntilRound, 4);
    gs._irisMedals = [18, 19];
    assert.equal(getIrisDrawBaseCost(4, gs, mine), 3);
    assert.equal(getIrisDrawBaseCost(4, gs, enemy), 4);
    const artillery={camp:mine,type:'archer'};
    assert.equal(getIrisArtilleryDefenseBonus(gs,artillery),.15);
    assert.equal(getIrisArtilleryCritBonus(gs,artillery),.25);
    assert.equal(getIrisArtilleryDefenseBonus(gs,naval),0);
    gs._irisMedals = [20];
    assert.equal(getIrisAirfieldBaseCost(10, gs, mine), 5);
    assert.equal(getIrisAirDamageBonus(gs, mine, 'bombing'), .20);
    assert.equal(getIrisAirDamageBonus(gs, mine, 'airdrop'), 0);
    assert.equal(hasIrisMedal({ ...gs, campaignId: 'blood-iris' }, 20, mine), false);
});

test('P1 draws any three genuine living enemies, and lowers the existing morale by one step per hit',()=>{
    const crown={id:'crown'},petra={id:'petra'},guard={id:'guard'};
    const gs={...state(),factions:{crown,petra,guard},currentCamp:guard,rng:createRng(3)};
    const make=(id,camp,morale,extra={})=>{
        const unit={id,camp,morale,hp:100,canAct:true,moralePenaltyUntil:0,...extra};
        gs.tiles.push({unit});return unit;
    };
    const boss=make('severus',guard,2), adrian=make('adrian',crown,3), cato=make('cato',petra,2);
    const agrius=make('agrius',crown,1), confused=make('legion',petra,0,{moralePenaltyUntil:11});
    make('dead',crown,2,{hp:0});make('scaffold',petra,2,{_engineerScaffold:true});
    setPhase(boss,1);
    const all=new Set();
    for (let i=0;i<48;i++) {
        const selected=selectTargets(gs,boss);
        assert.equal(new Set(selected).size,3);
        for (const u of selected) all.add(u);
    }
    assert.deepEqual(all,new Set([adrian,cato,agrius,confused]));
    assert.deepEqual(applyWhisperHits(gs,[adrian,confused]),[adrian,confused]);
    assert.deepEqual([adrian.morale,adrian.canAct,confused.morale,confused.moralePenaltyUntil],[2,true,0,11]);
    applyWhisperHits(gs,[adrian]);
    assert.equal(adrian.morale,1);
    applyWhisperHits(gs,[cato]); // a missed cast does not erase existing low morale
    assert.equal(cato.morale,1);
    assert.deepEqual(applyWhisperHits(gs,[adrian,agrius]),[adrian,agrius]);
    assert.equal(agrius.morale,0); // already low before the spell ever hit
    assert.deepEqual([adrian.morale,adrian.canAct,adrian._irisWhisperUntil],[0,false,undefined]);
    resetPalaceMorale(adrian);
    assert.deepEqual([adrian.morale,adrian.moralePenaltyUntil,adrian.canAct],[2,0,false]);
    const healthy={morale:3,moraleBoostUntil:9,_shield:30,_imprisoned:true,remainingMP:2,canAct:false};
    resetPalaceMorale(healthy);
    assert.deepEqual(healthy,{morale:3,moraleBoostUntil:9,_shield:30,_imprisoned:true,
        remainingMP:2,canAct:false,moralePenaltyUntil:0});
});

test('regent pressure draws distinct troops and generals from both allies without changing their city or granting the regent an oath',()=>{
    const crown={id:'crown'},petra={id:'petra'},guard={id:'guard'};
    const gs={...state(),factions:{crown,petra,guard},diplomacy:{crown:{petra:'ally',guard:'enemy'}},
        currentCamp:guard,rng:createRng(16)};
    const make=(id,camp,commander)=>{
        const tile={isCity:true,camp};gs.tiles.push(tile);
        return tile.unit={id,camp,tile,hp:100,commander,isCommanderUnit:!!commander,_campaignEffects:[]};
    };
    const boss=make('severus',guard,'advisor'),king=make('adrian',crown,'king'),cato=make('cato',petra,'minister');
    const marcus=make('marcus',crown,'centurion'),agrius=make('agrius',crown,'berserker');
    const ally=make('volunteer',petra),ordinary=make('soldier',crown);
    make('fallen',crown).hp=0;
    for (const phase of [1,2,3]) {
        setPhase(boss,phase);
        assert.deepEqual(boss._campaignEffects,[]);
    }
    const counts=new Set(),ids=new Set();
    for (let i=0;i<64;i++) {
        const draw=selectTargets(gs,boss);
        counts.add(draw.length);
        assert.equal(new Set(draw).size,draw.length);
        for (const target of draw) ids.add(target.id);
    }
    assert.deepEqual(counts,new Set([1,2]));
    assert.deepEqual(ids,new Set(['marcus','agrius','soldier','volunteer']));
    for (const unit of [king,cato,boss]) {
        markRegentPressure(gs,unit);
        turnToRegent(gs,unit);
        assert.deepEqual(unit._campaignEffects,[]);
    }
    assert.equal(getIrisOathBudget(king,gs).remaining,2);
    for (const unit of [marcus,ally,ordinary]) {
        const original=unit.camp;
        markRegentPressure(gs,unit);markRegentPressure(gs,unit);
        assert.deepEqual(unit._campaignEffects.map(e=>e.name),['逆旌夺心之冕']);
        assert.equal(unit.camp,original,'the initial smoke is not a command transfer');
        turnToRegent(gs,unit);
        assert.equal(unit._irisRegencyCamp,original);
        assert.equal(unit.camp,guard);
        assert.equal(unit.canAct,true);
        assert.equal(unit.tile.camp,original,'the city itself is not a victim of the spell');
        assert.equal(unit.morale,2);
    }
    assert.equal(getIrisOathBudget(king,gs).remaining,2);
    assert.equal(canTriggerAureliaRescue(boss,gs),false);
    assert.equal(canTriggerAureliaRescue(marcus,gs),false);
    assert.deepEqual(getActiveFactionSynergies(gs,guard),[]);
    assert.deepEqual(selectTargets(gs,boss).map(u=>u.id),[agrius.id]);
    markRegentPressure(gs,agrius);turnToRegent(gs,agrius);
    assert.deepEqual(selectTargets(gs,boss),[]);
    assert.equal(canTriggerAureliaRescue(boss,gs),false);
    assert.equal(getIrisOathBudget(king,gs).remaining,2);
    for (const unit of [marcus,agrius,ally,ordinary]) {
        clearRegentPressure(unit);
        assert.equal(unit.camp,unit.tile.camp);
        assert.equal(unit._irisRegencyCamp,undefined);
        assert.deepEqual(unit._campaignEffects,[]);
    }
    assert.equal(getIrisOathBudget(king,gs).remaining,2);
});

test('palace ambushes track player progress and use nearby empty tiles without overwriting occupants',()=>{
    const crown={id:'crown'},petra={id:'petra'},guard={id:'guard'};
    const tiles=[];
    for(let q=-9;q<=9;q++)for(let r=-6;r<=6;r++)tiles.push({q,r,s:-q-r,unit:null});
    const tileMap=new Map(tiles.map(t=>[t.q+','+t.r,t]));
    const at=(q,r)=>tileMap.get(q+','+r);
    const state={tiles,tileMap,turnOrder:['crown','petra','guard'],turnCounter:0,factions:{crown,petra,guard}};
    const flags=new Set();
    const spawn=([type,spec,rank],tile,id)=>tile.unit={type,spec,rank,tile,id,camp:guard,hp:100};
    const set=(tile,camp)=>tile.unit={camp,tile,hp:100};
    set(at(-4,0),crown);set(at(7,4),petra);
    assert.deepEqual(springPalaceAmbushes(state,flags,spawn),[]);
    at(-4,0).unit=null;
    const player=set(at(0,3),crown);
    set(at(2,0),crown);
    const first=springPalaceAmbushes(state,flags,spawn);
    assert.deepEqual(first.map(x=>x.key),['outer']);
    assert.equal(first[0].units.length,1);
    assert.equal(at(0,3).unit,player);
    const fallback=first[0].units[0].tile;
    assert.equal(Math.max(Math.abs(fallback.q),Math.abs(fallback.r-3),Math.abs(fallback.q+fallback.r-3)),1);
    assert.deepEqual(springPalaceAmbushes(state,flags,spawn),[]);
    // Six arrivals remain available, delivered one per turn, with the late raid
    // prioritized over the second stair ambush and no burst if both fronts unlock.
    for(const [round,key] of [[2,'outer'],[3,'stairs'],[4,'chapel'],[5,'chapel'],[6,'stairs']]){
        state.turnCounter=(round-1)*3;
        const batch=springPalaceAmbushes(state,flags,spawn,2);
        assert.deepEqual(batch.map(b=>[b.key,b.units.length]),[[key,1]]);
        if(key==='chapel')assert.ok(batch[0].units[0]._chapelRaid);
        assert.deepEqual(springPalaceAmbushes(state,flags,spawn,2),[]);
    }
    state.turnCounter=18;
    assert.deepEqual(springPalaceAmbushes(state,flags,spawn,2),[]);
    assert.deepEqual(PHASES.slice(1).map(phase=>phase.guards.length),[0,2,2]);

    // The paid barracks never field both wings together. Losing the treasury
    // changes supply cadence, while the southern wing is preferred.
    at(8,3).camp=at(8,-3).camp=at(-1,-4).camp=guard;
    state.playerGold={guard:100};
    state.turnCounter=3;
    assert.deepEqual(reinforceWings(state,spawn).map(u=>u.id),['south-2']);
    at(-1,-4).camp=crown;
    state.turnCounter=9;
    assert.equal(reinforceWings(state,spawn).length,0);
    state.turnCounter=15;
    assert.deepEqual(reinforceWings(state,spawn).map(u=>u.id),['chapel-raid-6']);
});

test('palace masonry is bidirectional and leaves a connected board with staggered doorways', ()=>{
    const tileMap=new Map();
    for(let q=-9;q<=9;q++)for(let r=-6;r<=6;r++)tileMap.set(q+','+r,{q,r,s:-q-r});
    const at=(q,r)=>tileMap.get(q+','+r);
    const layout=buildPalacePartitions(tileMap);
    const state={tileMap,_campaignBlockedEdges:layout.blocked};
    assert.equal(layout.walls.length,60);
    assert.equal(layout.doors.length,28);
    for(const {a,b} of layout.walls) {
        assert.equal(resolveMovementStep('infantry',a,b,state).reason,'wall');
        assert.equal(resolveMovementStep('cavalry',b,a,state).reason,'wall');
    }
    for(const {a,b} of layout.doors)assert.equal(resolveMovementStep('infantry',a,b,state).allowed,true);
    const front=palaceWalkDistances(tileMap,layout.blocked,at(-8,0));
    assert.equal(front.size,247);
    assert.equal(front.get(at(6,0)),14);
    assert.equal(resolveMovementStep('infantry',at(1,-1),at(2,-1),state).allowed,true);
    assert.equal(resolveMovementStep('infantry',at(1,1),at(2,1),state).allowed,true);
    assert.equal(palaceWalkDistances(tileMap,layout.blocked,at(-7,-5)).get(at(5,-3)),14);
    // The opening northern positions do not cover the corridor from the
    // player's northern group to the opposing side of the northern bastion.
    const north=[[-7,-5],[-6,-5],[-5,-5],[-4,-5],[-4,-4],[-3,-4],[-3,-5],[-2,-5],[-1,-6],
        [0,-6],[1,-6],[1,-5],[1,-4],[2,-5],[3,-5],[4,-5],[5,-5],[6,-5],[7,-5],[7,-4],[7,-3],[8,-3]].map(([q,r])=>at(q,r));
    const northernGuard=[[-1,-4,1],[3,-2,2],[4,-2,2]];
    for (const [i,tile] of north.entries()) {
        if(i)assert.equal(resolveMovementStep('infantry',north[i-1],tile,state).allowed,true);
        assert.ok(northernGuard.every(([q,r,reach])=>hexDistance(tile,at(q,r))>reach));
    }
    assert.equal(palaceWalkDistances(tileMap,layout.blocked,at(-4,2)).get(at(-3,2)),4);
    assert.equal(palaceWalkDistances(tileMap,layout.blocked,at(4,-2)).get(at(4,2)),8);
    assert.equal(palaceWalkDistances(tileMap,layout.blocked,at(-5,4)).get(at(8,3)),14);
    assert.equal(resolveMovementStep('infantry',at(-4,2),at(-3,2),{tileMap}).allowed,true,
        'unrelated boards gain no walls');
});
