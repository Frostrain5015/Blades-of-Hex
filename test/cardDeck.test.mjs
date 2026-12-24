import test from 'node:test';
import assert from 'node:assert/strict';
import { engine } from '../core/headless.js';
import { initMap } from '../js/gameLogic.js';
import { DECK_COMPOSITION, SKIRMISH_EXTRAS } from '../rules/constants.js';
import { shuffled } from '../rules/shuffle.js';

test('洗牌保持原牌表和重复张数，三张不同的牌有六种等可能排列', () => {
    const cards = Object.freeze(['A', 'B', 'C']);
    const orders = new Set();
    for (let first = 0; first < 3; first++) {
        for (let second = 0; second < 2; second++) {
            const picks = [first, second];
            const pile = shuffled(cards, count => {
                assert.equal(count, picks.length + 1);
                return picks.shift();
            });
            assert.deepEqual([...pile].sort(), cards);
            orders.add(pile.join(''));
        }
    }
    assert.equal(orders.size, 6);
    assert.deepEqual(shuffled([]), []);
    assert.deepEqual(shuffled(['heal']), ['heal']);
});

function deal(start, playerCount) {
    engine.resetGameState();
    engine.configureSkirmishState({ playerCount });
    engine.seedMatchRng(0x1414);
    const state = engine.gameState;
    state.skirmishFog = playerCount === 3;
    start();
    const cards = Object.values(state.playerHands).flat().filter(card => card !== 'commanderDeploy');
    assert.equal(cards.length, playerCount);
    const deck = [...state.cardDrawPile, ...cards];
    assert.deepEqual([...deck].sort(), [...DECK_COMPOSITION, ...(state.skirmishFog ? SKIRMISH_EXTRAS : [])].sort());
    return deck;
}

for (const count of [2, 3]) {
    test(`${count} 人局开局重新取随机数，指定种子的模拟仍可复现`, t => {
        let sample = 0;
        t.mock.method(globalThis.crypto, 'getRandomValues', values => values.fill(sample));
        const first = deal(initMap, count);
        const simulation = deal(engine.initMap, count);
        sample = 7; // 索引 0 是疗愈，7 是碉堡。前四张都是疗愈。
        assert.notDeepEqual(deal(initMap, count), first);
        assert.deepEqual(deal(engine.initMap, count), simulation);
    });
}
