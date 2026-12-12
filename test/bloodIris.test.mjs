import test from 'node:test';
import assert from 'node:assert/strict';
import chronicle, { DEEDS, QUORUM } from '../campaign/content/bloodIris/chronicle.js';
import { normalizeLevel, validateLevel } from '../campaign/runtime/schema.js';
import { resolveActiveObjectiveHighlightTiles } from '../campaign/runtime/objectiveHighlights.js';

globalThis.localStorage = { getItem: () => null, setItem: () => {} };
const { isScenarioUnlocked } = await import('../campaign/progress.js');

const { scenarios, collectibles, dossiers } = chronicle;
const levels = await Promise.all(scenarios.map(async entry => (await entry.load()).config));

test('四章十五关按目录加载，每关有两项加星条件、独立遗物和分阶段主线', () => {
    assert.equal(scenarios.length, 15);
    assert.equal(new Set(scenarios.map(s => s.chapter)).size, 4);
    assert.equal(new Set(collectibles.map(c => c.id)).size, 15);
    for (const [i, entry] of scenarios.entries()) {
        const level = levels[i];
        assert.equal(level.id, entry.id);
        assert.equal(level.title, entry.title);
        assert.deepEqual(validateLevel(normalizeLevel(level)), { errors: [], warnings: [] }, entry.id);
        const [low, high] = entry.minutes.split('–').map(Number);
        assert.ok(low >= ({ boss: 30, elite: 23 }[entry.type] || 15) && low < high, entry.id);
        assert.ok(Object.values(level.objectives).filter(o => o.main).length >= 3, entry.id);
        assert.equal(level.result.starRules.length, 2);
        const pickups = level.interactables.filter(p => p.collectibleId);
        assert.deepEqual(
            pickups.map(p => p.collectibleId),
            [collectibles[i].id],
            entry.id
        );
        assert.equal(collectibles[i].scenarioId, entry.id);
        assert.ok(
            level.triggers.some(t => t.do.some(a => a.kind === 'endScenario' && a.result === 'win')),
            entry.id
        );
        if (level.turnLimit) assert.ok(level.triggers.some(t => t.id === 'deadline' && t.when[0].turn === level.turnLimit));
    }
});

test('十五件遗物分属五卷，每卷的全部物证参与一次支援判定', () => {
    assert.equal(dossiers.length, 5);
    assert.deepEqual(dossiers.flatMap(d => d.ids).sort(), collectibles.map(c => c.id).sort());
    for (const d of dossiers) {
        const effects = levels.flatMap(l => l.triggers.filter(t => t.id === 'support_' + d.id));
        assert.equal(effects.length, 1);
        assert.deepEqual(
            effects[0].when.filter(c => c.kind === 'collectibleUnlocked').map(c => c.collectible),
            d.ids
        );
        assert.equal(effects[0].once, true);
    }
});
test('出庭记录逐项来自先前关卡，旧档仍可重玩第十三关', () => {
    assert.equal(QUORUM, 6);
    assert.equal(Object.keys(DEEDS).length, 10);
    for (const [id, text] of Object.entries(DEEDS)) {
        const l = levels[Number(text.slice(0, 2)) - 1];
        assert.ok(l.variables.some(v => v.id === id && v.scope === 'campaign'));
        assert.ok(l.triggers.some(t => t.do.some(a => a.kind === 'setVariable' && a.variable === id && a.value === true)));
    }
    const progress = { scenarioStars: { 'bi-13-oppose': 2 } };
    assert.ok(isScenarioUnlocked(scenarios, scenarios[12].id, progress));
    assert.ok(isScenarioUnlocked(scenarios, scenarios[13].id, progress));
    assert.equal(isScenarioUnlocked(scenarios, scenarios[14].id, progress), false);
});
test('追踪雪地线索时只显示未调查的地点，切换任务可单看哨屋', () => {
    const l = levels[7];
    const states = Object.fromEntries(
        Object.keys(l.objectives).map(id => [id, ['remaining', 'hut'].includes(id) ? 'active' : 'hidden'])
    );
    const tiles = new Map(
        [
            [-6, 2],
            [-1, 0],
            [6, -1],
            [3, -6]
        ].map(([q, r]) => [q + ',' + r, { q, r }])
    );
    const available = resolveActiveObjectiveHighlightTiles(
        l,
        states,
        tiles,
        { roster: 'completed', strap: 'completed' },
        'remaining'
    );
    assert.deepEqual(available, [{ q: -6, r: 2 }]);
    assert.deepEqual(resolveActiveObjectiveHighlightTiles(l, states, tiles, {}, 'hut'), [{ q: 3, r: -6 }]);
});
