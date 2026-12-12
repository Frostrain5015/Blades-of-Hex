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
        placeNames: [
            { q: -8, r: 0, text: '西营' },
            { q: -1, r: 0, text: '前堡' },
            { q: 6, r: 0, text: '东城' }
        ],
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
m.briefing(
    '王都的城门由瓦罗把守。他和马库斯从新兵起就住同一顶帐篷。望见城外那两座塔，马库斯想起几年前的秋季演习——那一次也是瓦罗守城，他攻城，两人拿洗衣服打赌。这一关回到那场演习。',
    '指挥马库斯的红旗部队：占前堡并控北旗或南旗，两翼都控炮队长提速；护送炮队长本人入壕；摧毁碉堡、攻入东城；最后回援西营、守住前堡，留两队守到下一轮。',
    '保护炮队长，22 轮内完成。攻下东城也要留人守西营——瓦罗还有一支队伍没露面。北库钥匙是可选支线。'
);
m.objective(
    'range',
    '占领前堡和一处旗点',
    '派一队人走进中间的前堡。同时，让另一队停在北旗或南旗旁的一格以内。两边都派人，炮队长就能走得更远。',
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
    '护送炮队长进入壕沟',
    '选中名为「炮队长」的部队，走到金圈里的任意一处壕沟。其他队伍可以替他清路，但必须由他本人到达。',
    [
        [2, -2],
        [2, 1]
    ],
    false,
    true,
    'gunner'
);
m.objective(
    'wall',
    '摧毁碉堡，占领东城',
    '击败路中间的碉堡，再把东城的城防打到零，让一支部队走到城中心。别把守西营的队伍都带走。',
    [
        [3, 0],
        [6, 0]
    ]
);
m.objective('counter', '回援西营，守住前堡', '两处都要挂着红旗。让至少两队人留在西营中心两格以内，结束回合，守到下一轮开始。', [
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
    note('几年前的秋天。联军演习头一天，瓦罗和马库斯挤在一顶帐篷里，拿炭条在床板上记赌账。'),
    say('varo', '喂，脚挪开。上回你输了我一条毯子，还没给呢。'),
    say('marcus', '你身上裹着的这条，翻过来，看看角上缝的是谁的名字。'),
    say('varo', '……哦。那这回赌什么？'),
    say('marcus', '赌你守不住东城。输了的人，给对方洗一个月衣服。'),
    say('varo', '大伙儿听见啦？一个月！马库斯，你可别趁我不在，把那块床板劈了烧火！')
);
m.side(
    'key',
    [2, -5],
    '取回北库的演习钥匙',
    '派一支随行队伍走到北旗旁的仓库，拿到钥匙和 8 金。',
    null,
    [gold(8), say('marcus', '钥匙拿到了！瓦罗昨儿吹了一整晚，说这库房谁也进不去。你们猜管事怎么说？他叫我走的时候，记得把门带上。')],
    true
);
m.on(
    'both',
    [count('north', 1), count('south', 1)],
    set('drill_flank'),
    buff('gunner', 'two', '两翼掩护', { spdFlat: 2 }),
    say('gunner', '两边的旗都换了！快，趁他们还在吵谁该去夺旗，咱们赶路。'),
    note('炮队长每轮的移动力增加 2 点。')
);
m.on(
    'forward',
    [owned([-1, 0]), either(count('north', 1), count('south', 1))],
    open('escort'),
    mark('range'),
    gold(10),
    say('marcus', '瓦罗！看见前堡上那面旗了吗？你那一盆脏衣服，趁早自己洗了吧！'),
    say('gunner', '百夫长，您先让让。我们得从这儿下壕。')
);
m.on(
    'place',
    [active('escort'), moved('gunner', [2, -2], [2, 1])],
    open('wall'),
    mark('escort'),
    buff('gunner', 'anchored', '固守炮位', { atkPct: 30, rangeDefPct: 20 }),
    say('varo', '老远就听见你嚷嚷。怎么，你们西营的人都来了？'),
    say('marcus', '少来套我的话。待会儿城里见。')
);
m.on(
    'reverse',
    [active('wall'), not(alive('bar')), owned([6, 0])],
    open('counter'),
    mark('wall'),
    wave(foe('surprise', -8, -1, 'cavalry', 1), foe('surprise_2', -9, 2, 'infantry', 1), foe('surprise_3', -6, 1, 'archer')),
    say('gunner', '西营在吹号！百夫长，那几个裁判都往咱们营里跑呢！'),
    say('marcus', '瓦罗！你的人什么时候翻过去的？'),
    say('varo', '你在前堡上又蹦又跳、非要我看你那面破旗的时候！')
);
m.ending(
    'lesson',
    [active('counter'), { kind: 'turnStarted' }, owned([-8, 0]), owned([-1, 0]), count('rear', 2)],
    'counter',
    '那年秋天，瓦罗的衬衣洗得比全营都白。后来两人再没赌过。',
    say('marcus', '西营守住了，东城也归我。来，把你那双袜子拿远点儿。'),
    say('varo', '先别忙。裁判，劳驾，把头一条念给他听听。'),
    note('「西营遇袭时，一车伤员无人接应。攻方负。」'),
    say('marcus', '哪儿来的伤员车？'),
    say('varo', '今早陷在泥里、咱俩一块儿推的那辆。你还骂了人家半天，说他挡路。'),
    say('marcus', '……那车上就一捆稻草！'),
    say('varo', '那要是我躺在上头呢？'),
    say('marcus', '我让你下来自己推。'),
    note('瓦罗笑得直不起腰。马库斯趁机把那双袜子塞进了他领口。')
);
m.protect('gunner', '炮队出局，演习结束。');
m.star('flank', '曾同时控制两翼', record('drill_flank'));
m.star('key', '带回北库钥匙', checked('key'));

export const config = m.finish({ escort: { actors: ['gunner'] } });
