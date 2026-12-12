import {
    say,
    note,
    either,
    not,
    active,
    checked,
    alive,
    moved,
    count,
    owned,
    record,
    set,
    mark,
    open,
    state,
    gold,
    buff,
    floor,
    lock,
    wave,
    squad,
    foe,
    friend,
    disk,
    mission
} from './mission.js';

const m = mission(
    12,
    22,
    {
        cities: [
            [-8, 0, 'crown'],
            [-1, 0, 'guard', 0, 50],
            [6, 0, 'guard', 1, 60]
        ],
        villages: [
            [-4, -4],
            [-7, 4],
            [2, -5, 2],
            [-2, 5, 2],
            [7, -4, 3],
            [4, 4, 3]
        ],
        woods: [
            [-6, -3, 2],
            [-7, 4],
            [-2, 5, 2],
            [6, -5],
            [3, 4],
            [9, -4],
            [1, -6]
        ],
        ridges: [
            [-5, -6],
            [-10, 6],
            [4, -3],
            [-4, 3],
            [5, 5],
            [9, -2]
        ],
        trenches: [
            [-2, 0],
            [-2, 1],
            [-1, -1],
            [2, -2],
            [2, 1],
            [3, 0],
            [3, -1],
            [4, 0],
            [1, 3]
        ]
    },
    { name: '瓦罗的守方', away: 'trainingTargets', budget: 24, skills: false, difficulty: 0.62 }
);
m.deploy(
    friend('marcus', -7, 0, 'infantry', 2),
    friend('gunner', -8, 1, 'archer', 2),
    friend('rider', -8, 4, 'cavalry', 1),
    friend('second', -6, -2, 'cavalry', 1),
    friend('sapper', -5, -3, 'infantry', 1),
    friend('south', -6, 3, 'infantry', 1),
    friend('troop', -7, 1, 'infantry', 1),
    friend('gun', -7, 2, 'archer', 1),
    squad('varo', 'guard', [7, 0], 'infantry', 3, 100, 'varo'),
    foe('keep', 6, 0),
    foe('bar', 3, 0, 'mgNest'),
    foe('road', -1, 0),
    foe('north', 1, -4, 'archer', 1),
    foe('orchard', -1, 4, 'cavalry', 1),
    foe('reserve', 3, -1),
    foe('patrol', 1, 3)
);
m.variables({ drill_flank: false }, 'campaign');
m.objective(
    'range',
    '压住一翼，夺前堡',
    '同时占领中路前堡和任一标旗区。两翼全拿，炮队能更快到位。',
    [
        [1, -4],
        [-1, 4],
        [-1, 0]
    ],
    true
);
m.area('north', disk([1, -4]));
m.area('south', disk([-1, 4]));
m.objective(
    'escort',
    '炮队长进前沿壕沟',
    '让炮队长开到北壕或南壕。提前拔掉碉堡也要把炮队送到。',
    [
        [2, -2],
        [2, 1]
    ],
    false,
    true,
    'gunner'
);
m.objective('wall', '打掉外堡，攻入练兵城', '壕内守军难正面击退。拔除中央碉堡，再占领东城。', [
    [3, 0],
    [6, 0]
]);
m.objective('counter', '回防！保住西营和前堡', '两座营城同时在手，西营两格内留两队，守到下轮。', [
    [-8, 0],
    [-1, 0]
]);
m.area('rear', disk([-8, 0], 2));
m.on(
    'horn',
    [],
    set('drill_flank', false),
    lock('varo'),
    floor('marcus'),
    state('north', 'canMove'),
    state('orchard', 'canMove'),
    note('数年前，联军秋操。瓦罗守城，马库斯攻城。两人在帐篷里用炭画了一张赌账。'),
    say('varo', '上次你输了我一床毯子。'),
    say('marcus', '这回赌洗一个月衣服。'),
    say('varo', '成。壕沟挡得住近身的兵。你把炮送进前壕，塔就算丢了一半。')
);
m.side('key', [2, -5], '取北库的演习钥匙', null, [gold(8), say('marcus', '管事放行了。别笑，他真以为那是铜的。')], true);
m.on(
    'both',
    [count('north', 1), count('south', 1)],
    set('drill_flank'),
    buff('gunner', 'two', '两翼掩护', { spdFlat: 2 }),
    say('gunner', '两翼都有咱们的人，炮队每轮多走两点。')
);
m.on(
    'forward',
    [owned([-1, 0]), either(count('north', 1), count('south', 1))],
    open('escort'),
    mark('range'),
    gold(10),
    say('marcus', '前堡归我们了。招募就近办。留人守住退路，炮队长进亮起来的壕沟。')
);
m.on(
    'place',
    [active('escort'), moved('gunner', [2, -2], [2, 1])],
    open('wall'),
    mark('escort'),
    buff('gunner', 'anchored', '入壕', { atkPct: 30, rangeDefPct: 20 }),
    say('varo', '比从前快了两轮。你还记得赌的是哪座城吗？')
);
m.on(
    'reverse',
    [active('wall'), not(alive('bar')), owned([6, 0])],
    open('counter'),
    mark('wall'),
    wave(foe('surprise', -8, -1, 'cavalry', 1), foe('surprise_2', -9, 2, 'infantry', 1), foe('surprise_3', -6, 1, 'archer')),
    say('gunner', '西边吹了守营号！'),
    say('marcus', '瓦罗，你的人什么时候过的山？'),
    say('varo', '你进前堡，叫我看旗的时候。')
);
m.ending(
    'lesson',
    [active('counter'), { kind: 'turnStarted' }, owned([-8, 0]), owned([-1, 0]), count('rear', 2)],
    'counter',
    '那年秋天，瓦罗的衬衣洗得比全营都白。后来两人再没赌过。',
    say('marcus', '两座城都在我手里。'),
    say('varo', '裁判的笔记，拿来看看。'),
    note('“西营告急，伤员车队无人接应。攻方负。”'),
    say('marcus', '你上哪儿弄的伤员车？'),
    say('varo', '早上我们一起推过的那辆。你还嫌它挡路。')
);
m.protect('gunner', '炮队出局，演习结束。');
m.star('flank', '曾同时控制两翼', record('drill_flank'));
m.star('key', '带回北库钥匙', checked('key'));

export const config = m.finish();
