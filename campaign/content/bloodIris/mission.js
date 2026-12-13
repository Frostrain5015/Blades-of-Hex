// 《染血的鸢尾花》创作工具。输出普通 v4 数据，仍由编辑器校验和战役运行时执行。
import { getViewportHexCoordinates } from '../../../rules/boardLayout.js';
import { SCENARIOS, BLOOD_IRIS_FACTION_PRESETS as flags } from './chronicle.js';
import { collectiblesForScenario, dossierComplete } from './collectibles.js';

const people = {
    marcus: ['马库斯', 'centurion'],
    varo: ['瓦罗', 'ironGuard'],
    cato: ['卡托', 'minister'],
    severus: ['塞维鲁', 'advisor'],
    agrius: ['阿格里乌斯', 'berserker'],
    adrian: ['阿德里安'],
    irene: ['伊蕾妮', 'npcFemale'],
    elian: ['艾利安'],
    nia: ['妮娅', 'npcFemale'],
    titus: ['提图斯'],
    aulus: ['奥卢斯'],
    clerk: ['书记'],
    captain: ['守备队长'],
    widow: ['磨坊主', 'npcFemale'],
    envoy: ['特使'],
    guard: ['值更人'],
    porter: ['船户'],
    dyer: ['染坊主', 'npcFemale'],
    gunner: ['炮队长'],
    doctor: ['医官'],
    treasury: ['财政官'],
    cart: ['粮车']
};
function identity(id) {
    const [name, portrait = 'npcMale'] = people[id];
    return portrait.startsWith('npc') ? { id, name, portrait } : { id, name, archetype: portrait };
}
export function say(id, text) {
    const [name, portrait = 'npcMale'] = people[id];
    return { kind: 'showStep', speaker: { name, portrait }, text };
}
export const note = text => ({ kind: 'showStep', text });
export const tile = ([q, r]) => ({ q, r });
const tiles = coords => coords.map(tile);
const ref = id => (id.startsWith('@') ? { group: id.slice(1) } : { unit: id });
export const all = (...conditions) => ({ kind: 'all', conditions });
export const either = (...conditions) => ({ kind: 'any', conditions });
export const not = condition => ({ kind: 'not', condition });
export const status = (objective, status = 'completed') => ({ kind: 'objectiveStatusIs', objective, status });
export const active = objective => status(objective, 'active');
export const checked = interactable => ({ kind: 'interactionStateIs', interactable, state: 'completed' });
export const picked = interactable => ({ kind: 'eventInteractionIs', interactable });
export const alive = unit => ({ kind: 'unitExists', unit });
export const dead = id => ({ kind: 'unitKilled', target: ref(id) });
export const group = (group, state = 'allDead') => ({ kind: 'groupState', group, state });
export const hp = (unit, value) => ({ kind: 'unitHpCompare', unit, mode: 'percent', op: '<=', value });
export const hit = (a, b) => ({ kind: 'unitAttacksUnit', attacker: ref(a), defender: ref(b) });
export const moved = (id, ...coords) => ({ kind: 'unitMovesToTile', target: ref(id), tiles: tiles(coords) });
export const count = (area, value, camp = 'crown', op = '>=') => ({ kind: 'unitsInArea', area, value, camp, op });
export const present = (id, area) => ({ kind: 'unitsInArea', area, target: ref(id), value: 1, op: '>=' });
export const owned = (pos, camp = 'crown') => ({ kind: 'cityOwnedBy', ...tile(pos), camp });
export const compare = (variable, value = true, op = '==', scope = 'level') => ({
    kind: 'variableCompare',
    variable,
    value,
    op,
    scope
});
export const record = (variable, value = true, op = '==') => compare(variable, value, op, 'campaign');
// turnStarted 从首次匹配的轮次算起，首轮由控制器在开局派发。
export const round = n => ({ kind: 'turnStarted', turn: n - 1 });
export const set = (variable, value = true, operation = 'set') => ({ kind: 'setVariable', variable, value, operation });
export const add = (variable, value = 1) => set(variable, value, 'add');
export const mark = (objective, status = 'completed') => ({ kind: 'setObjectiveStatus', objective, status });
export const enable = (interactable, state = 'available') => ({ kind: 'setInteractionState', interactable, state });
export const open = (id, ...points) => [...points.map(p => enable(p)), mark(id, 'active')];
export const state = (id, state, value = false) => ({ kind: 'setUnitState', target: ref(id), state, value });
export const remove = id => ({ kind: 'removeUnits', target: ref(id), mode: 'despawn' });
export const join = (id, camp = 'crown') => ({ kind: 'changeUnitFaction', target: ref(id), camp });
export const weather = weather => ({ kind: 'setWeather', weather });
export const gold = (value, camp = 'crown') => ({ kind: 'changeGold', camp, value, operation: 'add' });
export const morale = (id, value) => ({ kind: 'changeUnitMorale', target: ref(id), value, operation: 'set' });
export const heal = (id, value) => ({
    kind: 'changeUnitHp',
    target: ref(id),
    value: Math.abs(value),
    mode: 'percent',
    operation: value < 0 ? 'subtract' : 'add'
});
export const buff = (id, effectId, name, statMods, duration = 0) => ({
    kind: 'applyEffect',
    target: ref(id),
    effectId,
    name,
    statMods,
    duration,
    emoji: '⚜️'
});
export const floor = (id, value = 1) => ({ ...buff(id, 'stand', '不屈', {}), rule: 'minHp', rulePercent: value });
export const lock = (id, locked = true) => [
    state(id, 'canAct', !locked),
    state(id, 'targetable', !locked),
    state(id, 'invulnerable', locked)
];
export const fail = reason => ({ kind: 'endScenario', result: 'lose', reason });
export const wave = (...units) => ({ kind: 'spawnUnits', units });
export function squad(id, camp, pos, type = 'infantry', rank = 0, hpPct = 100, storyCommander) {
    const spec = { infantry: 'assaultInfantry', cavalry: 'lightCavalry', archer: 'fieldGun' };
    const unit = { id, type, camp, ...tile(pos), hpPct, rank, canAct: true };
    if (rank) unit.specializationKey = spec[type];
    if (storyCommander) unit.storyCommander = storyCommander;
    return unit;
}
export const foe = (id, q, r, type, rank, life) => squad(id, 'guard', [q, r], type, rank, life);
export const friend = (id, q, r, type, rank, life) => squad(id, 'crown', [q, r], type, rank, life, people[id] ? id : null);
export const reveal = (area, durationRounds = 2) => ({ kind: 'revealTiles', camp: 'crown', target: { area }, durationRounds });
export const advance = value => ({ kind: 'eventNextIs', value });

const distance = (a, b) => Math.max(Math.abs(a.q - b.q), Math.abs(a.r - b.r), Math.abs(a.q + a.r - b.q - b.r));
export function disk(pos, radius = 1) {
    return getViewportHexCoordinates()
        .filter(t => distance(t, tile(pos)) <= radius)
        .map(t => [t.q, t.r]);
}

// 手绘地形簇。城郭、聚落和保留道路优先于地貌。
function landscape({
    placeNames = [],
    cities = [],
    woods = [],
    ridges = [],
    villages = [],
    trenches = [],
    roads = [],
    water = []
}) {
    const centers = cities.map(([q, r, camp, radius = 0, hpPct = 100], i) => ({ q, r, camp, districtId: i + 1, radius, hpPct }));
    const key = ([q, r]) => q + ',' + r;
    const clear = new Set([...villages, ...roads, ...water, ...trenches].map(key));
    const terrain = new Map();
    for (const [type, patches] of [
        ['forest', woods],
        ['mountain', ridges]
    ]) {
        for (const [q, r, radius = 1] of patches)
            for (const point of disk([q, r], radius)) {
                if (!clear.has(key(point)) && !centers.some(city => distance(tile(point), city) <= city.radius)) {
                    terrain.set(key(point), { ...tile(point), type });
                }
            }
    }
    return {
        layout: 'borderless',
        radius: 4,
        cities: centers,
        placeNames: placeNames.map(place => ({ ...place })),
        terrain: [...terrain.values()],
        villages: villages.map(([q, r, districtId = 1]) => ({ q, r, districtId })),
        fortifications: trenches.map(pos => ({ ...tile(pos), type: 'trench' })),
        surface: water.map(pos => ({ ...tile(pos), kind: 'shallowWater' })),
        rivers: [],
        crossings: [],
        installations: [],
        districts: [],
        ports: []
    };
}

export function mission(order, map, options = {}) {
    const { id, label, title, chapterTitle } = SCENARIOS[order - 1];
    const player = options.player || 'crown';
    const enemy = options.enemy || 'guard';
    const faction = (id, preset, controller, name) => ({
        id,
        ...flags[preset],
        name: name || flags[preset].name,
        controller,
        active: true,
        participatesInTurns: controller !== 'scripted',
        canRecruit: controller === 'human' && !!options.budget
    });
    const factions = [
        faction(player, options.home || 'aureliaKingdom', 'human'),
        faction(
            enemy,
            options.away || (order > 10 ? 'regency' : 'trainingTargets'),
            options.static ? 'scripted' : 'ai',
            options.name
        )
    ];
    const diplomacy = { [player]: { [enemy]: 'enemy' }, [enemy]: { [player]: 'enemy' } };
    if (options.locals) {
        factions.push(faction('locals', 'petraAutonomy', 'scripted', options.locals));
        diplomacy.locals = { [player]: 'neutral', [enemy]: 'neutral' };
        diplomacy[player].locals = diplomacy[enemy].locals = 'neutral';
    }
    const displayId = 'BI-' + label;
    const config = {
        schemaVersion: 4,
        id,
        title,
        displayId,
        chronicleId: 'blood-iris',
        seed: 8200 + order,
        turnLimit: 0,
        intro: { campaignTitle: '染血的鸢尾花', chapterTitle, scenarioSubtitle: displayId + ' ' + title },
        weather: options.weather || 'clear',
        localPlayerCamp: player,
        factions,
        diplomacy,
        turnOrder: factions.filter(f => f.participatesInTurns).map(f => f.id),
        mechanics: {
            tacticalCards: false,
            airCommands: false,
            alliedVision: false,
            recruitment: !!options.budget,
            reinforcement: !!options.budget,
            commanderSkills: options.skills ?? order >= 10,
            fortifications: true,
            morale: true,
            weatherEffects: !!options.weather,
            fogOfWar: !!options.fog
        },
        aiOpponentCamp: options.static ? '' : enemy,
        aiDifficulty: options.difficulty || 0.68,
        gold: Object.fromEntries(factions.map(f => [f.id, f.id === player ? options.budget || 0 : 0])),
        hands: Object.fromEntries(factions.map(f => [f.id, []])),
        commanders: {},
        board: landscape(map),
        units: [],
        storyCommanders: [],
        unitGroups: [],
        areas: [],
        variables: [],
        collectibles: collectiblesForScenario(id),
        objectives: {},
        interactables: [],
        optionalObjectives: [],
        triggers: [],
        result: { winText: '', loseText: '队伍没能完成任务。', starRules: [] }
    };
    const on = (id, when, ...actions) => {
        const trigger = { id, once: true, enabled: true, when: [when].flat(), do: actions.flat() };
        config.triggers.push(trigger);
        return trigger;
    };
    const objective = (id, title, detail, coords = [], active = false, main = true, unit) => {
        const highlight = {};
        if (coords.length) highlight.tiles = tiles(coords);
        if (unit) highlight.unit = unit;
        config.objectives[id] = { title, detail, active, main, ...(unit || coords.length ? { highlight } : {}) };
    };
    function point(id, pos, label, ids, enabled = true, relic = false) {
        const unitIds = ids || config.units.filter(u => u.camp === player).map(u => u.id);
        config.interactables.push({
            id,
            ...tile(pos),
            label,
            unitIds,
            enabled,
            ...(relic ? { collectibleId: config.collectibles[0].id } : {})
        });
    }
    function side(id, pos, label, detail, ids, actions, relic = false, enabled = true) {
        point(id, pos, label, ids, enabled, relic);
        objective(id, label, detail, [pos], enabled, false);
        on('visit_' + id, picked(id), ...actions, mark(id));
    }
    // 结算、星级与面板共用本局目标状态，避免旧存档的剧情选择影响重玩评分。
    function sideStar(id, targets, label) {
        const ids = [targets].flat();
        const text = label || config.objectives[ids[0]].title;
        const when = ids.map(key => status(key));
        config.optionalObjectives.push({ id, text, when });
        config.result.starRules.push({ when });
    }
    function holdStar(id, text, detail, finalObjective, ...conditions) {
        const key = 'star_' + id;
        objective(key, text, detail, [], true, false);
        on(key + '_lost', [active(key), not(all(...conditions))], mark(key, 'failed'));
        on(key + '_kept', [active(key), status(finalObjective), ...conditions], mark(key));
        sideStar(id, key);
    }
    function actionStar(id, text, detail, condition, missed) {
        const key = 'star_' + id;
        objective(key, text, detail, [], true, false);
        on(key + '_done', condition, mark(key));
        if (missed) on(key + '_lost', [active(key), missed, not(condition)], mark(key, 'failed'));
        sideStar(id, key);
    }
    function variables(values, scope = 'level') {
        for (const [id, initial] of Object.entries(values)) config.variables.push({ id, initial, type: typeof initial, scope });
    }
    // 结局对白读完才结算。最后一页始终使用显式跳转，避免状态切换抢走末句。
    function ending(id, when, finalObjective, text, ...actions) {
        const trigger = on(id, when, ...actions);
        for (const action of trigger.do) {
            if (action.kind !== 'showStep') continue;
            action.boardLock = true;
            action.highlight = { hint: '点击对白继续，读完后结算。' };
        }
        const last = trigger.do.findLast(a => a.kind === 'showStep');
        last.next = '__read_' + id;
        on('finish_' + id, advance(last.next), mark(finalObjective), { kind: 'endScenario', result: 'win', ending: text });
        if (!config.result.winText) config.result.winText = text;
    }
    // 战斗结算仍要读双方所在格，等到下一轮才移走恰好堵在交互点上的退场角色。
    function clearPassage(objective, units, coords) {
        const area = 'passage_' + objective;
        config.areas.push({ id: area, tiles: tiles(coords) });
        for (const id of units) {
            on(area + '_' + id, [{ kind: 'turnStarted' }, active(objective), present(id, area)], remove(id));
        }
    }
    function finish(guides = {}) {
        // 进度计数复用实际交互点，地名由独立的地图层管理。
        for (const [key, guide] of Object.entries(guides)) {
            const objective = config.objectives[key];
            objective.guide = { ...guide };
            if (guide.required) {
                objective.guide.visits = objective.highlight.tiles.map(
                    tile => config.interactables.find(item => item.q === tile.q && item.r === tile.r)?.id
                );
            }
        }
        const ids = [...new Set(config.units.map(u => u.storyCommander).filter(Boolean))];
        config.storyCommanders = ids.map(identity);
        for (const spec of config.units) {
            const commander = config.storyCommanders.find(c => c.id === spec.storyCommander);
            if (commander?.archetype) config.commanders[spec.camp] ??= commander.archetype;
        }
        return config;
    }
    return {
        config,
        briefing(...paragraphs) {
            config.intro.briefing = { story: paragraphs.join('\n\n') };
        },
        on,
        objective,
        point,
        side,
        sideStar,
        holdStar,
        actionStar,
        variables,
        ending,
        finish,
        clearPassage,
        deploy: (...units) => config.units.push(...units),
        team: (id, ...unitIds) => config.unitGroups.push({ id, unitIds }),
        area: (id, coords) => config.areas.push({ id, tiles: tiles(coords) }),
        protect: (unit, message) => on('lost_' + unit, dead(unit), fail(message)),
        support: (id, ...actions) => on('support_' + id, dossierComplete(id), ...actions)
    };
}
