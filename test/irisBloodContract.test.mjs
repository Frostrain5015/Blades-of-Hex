import test from 'node:test';
import assert from 'node:assert/strict';
import { getChronicle } from '../campaign/catalog.js';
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
