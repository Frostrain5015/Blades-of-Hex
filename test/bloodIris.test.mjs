import test from 'node:test';
import assert from 'node:assert/strict';
import chronicle, { DEEDS, QUORUM } from '../campaign/content/bloodIris/chronicle.js';
import { normalizeLevel, validateLevel } from '../campaign/runtime/schema.js';
import { currentMainObjective, resolveActiveObjectiveHighlightTiles } from '../campaign/runtime/objectiveHighlights.js';
import { createObjectiveProgress } from '../campaign/runtime/objectiveProgress.js';
import { resolveCampaignLeader } from '../campaign/runtime/storyCommanders.js';

globalThis.localStorage = { getItem: () => null, setItem: () => {} };
const { isScenarioUnlocked } = await import('../campaign/progress.js');

const { scenarios, collectibles, dossiers } = chronicle;
const levels = await Promise.all(scenarios.map(async entry => (await entry.load()).config));

test('阵营卡使用本关本方主将，忽略敌方、普通剧情人物与编队顺序', () => {
    for (const level of levels) {
        const camp = level.localPlayerCamp;
        const leader = resolveCampaignLeader({ ...level, units: [...level.units].reverse() }, camp);
        assert.equal(leader.commander, level.commanders[camp], level.id);
        assert.ok(leader.storyCommanderId && leader.commanderPortrait, level.id);
    }
    assert.equal(resolveCampaignLeader(levels[0], 'player1').commanderName, '马库斯');
    assert.equal(resolveCampaignLeader(levels[3], 'petra').commanderName, '卡托');
    assert.equal(resolveCampaignLeader(levels[9], 'crown').commanderName, '阿格里乌斯');
    const custom = {
        ...levels[3], commanders: {},
        units: levels[3].units.filter(u => u.storyCommander === 'irene')
    };
    assert.equal(resolveCampaignLeader(custom, 'petra').commanderPortrait, 'npcFemale');
    assert.equal(resolveCampaignLeader(custom, 'expedition'), null);
});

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
        assert.equal(level.turnLimit, 0, level.id);
        assert.ok(!level.triggers.some(t => t.id === 'deadline'), level.id);
        const secondary = Object.keys(level.objectives).filter(key => !level.objectives[key].main);
        const awards = level.result.starRules.flatMap(rule => rule.when.map(condition => {
            assert.equal(condition.kind, 'objectiveStatusIs', level.id);
            assert.equal(condition.status, 'completed', level.id);
            return condition.objective;
        }));
        assert.deepEqual(awards.sort(), secondary.sort(), level.id);
        assert.deepEqual(level.optionalObjectives.map(o => o.when), level.result.starRules.map(rule => rule.when));
    }
});

test('各关简报和任务进度引用实机数据，佩特拉攻守两关沿用同一套地名', () => {
    for (const level of levels) {
        const { story, mission, caution } = level.intro.briefing;
        assert.ok(story.split('\n\n').length >= 2, level.id);
        assert.ok(!mission && !caution, level.id);
        assert.doesNotMatch(story, /第\s*\d+\s*轮|回合|点击|点选|光圈|本关|可选支线|加星|移动力/, level.id);
        assert.ok(level.board.placeNames.length > 0, level.id);
        for (const task of Object.values(level.objectives)) {
            assert.ok(task.detail && task.detail !== task.title, level.id);
            const guide = task.guide;
            if (!guide) continue;
            for (const id of guide.actors || []) assert.ok(level.units.some(unit => unit.id === id), level.id);
            if (!guide.required) continue;
            assert.ok(new Set(guide.visits).size >= guide.required, level.id);
            for (const id of guide.visits) assert.ok(level.interactables.some(point => point.id === id), level.id);
        }
    }
    assert.deepEqual(levels[3].board.placeNames, levels[4].board.placeNames);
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
test('雪地线索只标未调查的地点，推进至哨屋后不再高亮支线线索', () => {
    const l = levels[7];
    const states = Object.fromEntries(
        Object.keys(l.objectives).map(id => [id, id === 'trace' ? 'active' : 'hidden'])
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
        currentMainObjective(l, states)
    );
    assert.deepEqual(available, [{ q: -6, r: 2 }]);
    Object.assign(states, { trace: 'completed', hut: 'active', remaining: 'active' });
    assert.deepEqual(resolveActiveObjectiveHighlightTiles(l, states, tiles, {}, currentMainObjective(l, states)),
        [{ q: 3, r: -6 }]);
    states.hut = 'completed';
    assert.equal(currentMainObjective(l, states), null);
});

test('城防进度分别统计档案、烽火台和坚守轮次，已过期限不显示倒计时', () => {
    const state = {
        tileMap: new Map(),
        interactionStates: { tax_register: 'completed', family_letters: 'completed', south_beacon: 'completed' }
    };
    let left = 4;
    const metrics = createObjectiveProgress(levels[3], state, cond => cond.turn === 10 ? left : null);
    assert.equal(metrics('papers')[0].value, '2/3');
    assert.equal(metrics('beacons')[0].value, '1/2');
    assert.equal(metrics('hold').find(m => m.time).value, '4 轮');
    state.interactionStates.garrison_roll = 'completed';
    left = 0;
    assert.equal(metrics('papers')[0].value, '3/3');
    assert.equal(metrics('hold').some(m => m.time), false);
});

test('集结仅统计指定编队，任选一路的任务按一个目标计算', () => {
    const level = levels[0];
    const points = level.areas.find(a => a.id === 'line').tiles;
    const cadets = level.unitGroups.find(g => g.id === 'cadets').unitIds;
    const state = {
        factions: { player1: {}, guard: {} },
        tileMap: new Map(points.slice(0, 3).map(({ q, r }, i) => [
            q + ',' + r, { unit: { id: i < 2 ? cadets[i] : 'other', camp: 'player1' } }
        ])),
        interactionStates: { north: 'completed', south: 'completed' }
    };
    assert.equal(createObjectiveProgress(level, state)('oath')[0].value, '2/6');
    assert.equal(createObjectiveProgress(levels[10], state)('council')[0].value, '1/1');
});

test('护送目标跟随指定角色，首领目标按实际生命比例和停战阈值显示', () => {
    const boss = { id: 'cato_boss', hp: 61, maxHp: 200 };
    const state = { tileMap: new Map([['2,1', { unit: { id: 'other' } }]]), tiles: [{ unit: boss }] };
    const escort = createObjectiveProgress(levels[11], state);
    assert.equal(escort('escort')[0].value, '0/1');
    state.tileMap.get('2,1').unit.id = 'gunner';
    assert.equal(escort('escort')[0].value, '1/1');
    assert.equal(createObjectiveProgress(levels[4], state)('cato')[0].value, '31% → 20%');
});
