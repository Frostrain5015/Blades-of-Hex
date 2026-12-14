import test from 'node:test';
import assert from 'node:assert/strict';
import { getChronicle } from '../campaign/catalog.js';
import { springPalaceAmbushes } from '../campaign/content/irisBlood/palaceRules.js';
import { buildPalacePartitions, palaceWalkDistances } from '../campaign/content/irisBlood/palaceWalls.js';
import { resolveMovementStep } from '../rules/movement.js';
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
    getIrisAirfieldBaseCost, getIrisArtillerySiegeBonus, getIrisDrawBaseCost,
    getIrisNavalMedalBonus, hasIrisMedal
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
    assert.deepEqual(applyIrisOpeningMedals(gs, [5, 10]), [5, 10]);
    applyIrisOpeningMedals(gs, [5, 10]);
    assert.deepEqual(gs.playerGold, { crown: 18, regency: 8 });
    assert.deepEqual(gs.playerHands, { crown: ['forceMarch', 'shield', 'scout'], regency: [] });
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
    assert.equal(getIrisNavalMedalBonus(gs, naval), .15);
    assert.equal(getIrisNavalMedalBonus(gs, { ...naval, camp: enemy }), 0);
    assert.equal(getIrisNavalMedalBonus(gs, { camp: mine, isEmbarked: true }), .15);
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
    assert.equal(getIrisArtillerySiegeBonus(gs, naval, true, 'archer'), .30);
    assert.equal(getIrisArtillerySiegeBonus(gs, naval, false, 'archer'), 0);
    gs._irisMedals = [20];
    assert.equal(getIrisAirfieldBaseCost(10, gs, mine), 7);
    assert.equal(getIrisAirDamageBonus(gs, mine, 'bombing'), .15);
    assert.equal(getIrisAirDamageBonus(gs, mine, 'airdrop'), 0);
    assert.equal(hasIrisMedal({ ...gs, campaignId: 'blood-iris' }, 20, mine), false);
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
    const player=set(at(0,-3),crown);
    set(at(2,0),crown);
    const first=springPalaceAmbushes(state,flags,spawn);
    assert.deepEqual(first.map(x=>x.key),['outer']);
    assert.equal(first[0].units.length,2);
    assert.equal(at(0,-3).unit,player);
    const fallback=first[0].units[0].tile;
    assert.equal(Math.max(Math.abs(fallback.q),Math.abs(fallback.r+3),Math.abs(fallback.q+fallback.r+3)),1);
    state.turnCounter=3;
    assert.deepEqual(springPalaceAmbushes(state,flags,spawn).map(x=>x.key),['stairs']);
    state.turnCounter=6;
    assert.deepEqual(springPalaceAmbushes(state,flags,spawn,2),[]);
    state.turnCounter=9;
    const raid=springPalaceAmbushes(state,flags,spawn,2);
    assert.deepEqual(raid.map(x=>x.key),['chapel']);
    assert.ok(raid[0].units.every(u=>u.type==='cavalry'&&u._chapelRaid));
    for(const u of raid[0].units)u.tile.unit=null;
    assert.deepEqual(springPalaceAmbushes(state,flags,spawn,2),[]);
});

test('palace masonry is bidirectional and leaves a connected board with staggered doorways', ()=>{
    const tileMap=new Map();
    for(let q=-9;q<=9;q++)for(let r=-6;r<=6;r++)tileMap.set(q+','+r,{q,r,s:-q-r});
    const at=(q,r)=>tileMap.get(q+','+r);
    const layout=buildPalacePartitions(tileMap);
    const state={tileMap,_campaignBlockedEdges:layout.blocked};
    assert.equal(layout.walls.length,74);
    assert.equal(layout.doors.length,18);
    for(const {a,b} of layout.walls) {
        assert.equal(resolveMovementStep('infantry',a,b,state).reason,'wall');
        assert.equal(resolveMovementStep('cavalry',b,a,state).reason,'wall');
    }
    for(const {a,b} of layout.doors)assert.equal(resolveMovementStep('infantry',a,b,state).allowed,true);
    const front=palaceWalkDistances(tileMap,layout.blocked,at(-8,0));
    assert.equal(front.size,247);
    assert.equal(front.get(at(6,0)),14);
    assert.equal(palaceWalkDistances(tileMap,layout.blocked,at(-4,2)).get(at(-3,2)),4);
    assert.equal(palaceWalkDistances(tileMap,layout.blocked,at(4,-2)).get(at(4,2)),8);
    assert.equal(palaceWalkDistances(tileMap,layout.blocked,at(-5,4)).get(at(8,3)),14);
    assert.equal(resolveMovementStep('infantry',at(-4,2),at(-3,2),{tileMap}).allowed,true,
        'unrelated boards gain no walls');
});
