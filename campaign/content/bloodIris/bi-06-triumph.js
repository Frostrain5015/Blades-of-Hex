import {
    say,
    note,
    not,
    picked,
    count,
    compare,
    record,
    round,
    set,
    add,
    mark,
    enable,
    open,
    close,
    state,
    remove,
    weather,
    buff,
    foe,
    friend,
    mission
} from './mission.js';

// 没有敌军的宵禁。封口会改变人流，因而也会改变其余街口的成本。
const m = mission(
    6,
    18,
    {
        cities: [[2, -6, 'crown', 1]],
        villages: [
            [-5, -2],
            [-5, 4],
            [4, 2],
            [7, -4],
            [2, 4],
            [-9, 4],
            [9, -6]
        ],
        woods: [
            [-2, -4, 2],
            [6, 1],
            [-5, 3],
            [2, 2],
            [8, -5, 2],
            [-9, 5],
            [1, 6]
        ],
        ridges: [
            [-6, -2],
            [-2, 3],
            [3, -2],
            [-1, -1],
            [7, -2],
            [-7, 1]
        ],
        roads: [
            [-1, 0],
            [1, 1],
            [2, -3]
        ]
    },
    { static: true, name: '节庆人群', weather: 'clear', timeout: '晨钟响了。还有被堵在街上的市民，搜查令已经贴满了广场。' }
);
m.deploy(
    friend('marcus', 0, -3),
    friend('nia', 1, -3, 'archer'),
    friend('titus', -1, -2),
    friend('elian', -2, -2, 'cavalry'),
    friend('mounted', 3, -3, 'cavalry'),
    friend('detail', 0, -1),
    friend('clerk', 2, -4),
    foe('barrel', -4, 0),
    foe('bench', -3, 4),
    foe('tent', 5, -1),
    foe('girl', -4, -1),
    foe('father', 4, 0),
    foe('boy', -2, 4)
);
m.team('crowd', 'barrel', 'bench', 'tent', 'girl', 'father', 'boy');
m.variables({ sealed: 0, notes: 0, found: 0, late: false });
m.variables({ square_safe: false, knows_postern_opened_inside: false }, 'campaign');
m.objective(
    'seal',
    '三口同时值守',
    '西、南、东三个街口各留一队，持续到下轮开始。先去两处棚下找人更容易疏散。',
    [
        [-7, 0],
        [-3, 6],
        [7, -1]
    ],
    true
);
m.objective('search', '分查马厩、侧门与泥滩', '封口后去三处亮格，派书记回北宫递交记录。', [
    [-5, -3],
    [2, -5],
    [6, -3]
]);
m.objective(
    'report',
    '把原始口供送到宫门',
    '让书记先在南市对口供，再回北面交卷。',
    [
        [-1, 5],
        [3, -6]
    ],
    false,
    true,
    'clerk'
);
m.on(
    'night',
    [],
    set('square_safe', false),
    set('knows_postern_opened_inside', false),
    state('@crowd', 'canCounterattack'),
    state('@crowd', 'targetable'),
    state('@crowd', 'invulnerable', true),
    say('severus', '有人报陛下失踪。你带过一座城的兵，今晚借你七个人，清一座广场。'),
    say('marcus', '搜谁？'),
    say('severus', '西街有家酒棚，孩子都在棚下睡觉。让他们回家，明早你再来问我。'),
    note('西、南、东街口各留一队。人群挤向最后封的路口。第七轮撤棚，错过的家庭会失散。')
);
for (const [id, pos, who, actor, line] of [
    ['wine', [-6, 2], 'girl', 'nia', '睡着的姑娘认得我肩上的花，抓着一直没撒手。'],
    ['stage', [5, 2], 'father', 'elian', '找到她父亲了。他说家里三代人，头一回挤这么近看国王。']
])
    m.side(id, pos, id === 'wine' ? '西酒棚抱出孩子' : '东看台找父亲', null, [add('found'), remove(who), say(actor, line)]);
m.on(
    'family',
    compare('found', 2),
    set('square_safe'),
    remove('boy'),
    say('titus', '他把姑娘架到脖子上了。她问，看不到国王，明天能不能再来。')
);
m.on(
    'clear',
    [round(7), not(record('square_safe'))],
    close('wine', 'wine'),
    close('stage', 'stage'),
    remove('girl'),
    remove('father'),
    note('酒棚拆了。寻亲的人挤到了南街，名册上添了一行失散。')
);
for (const [id, pos, block] of [
    ['west', [-7, 0], 'barrel'],
    ['south', [-3, 6], 'bench'],
    ['east', [7, -1], 'tent']
]) {
    m.area(id, [pos]);
    const report = { west: '西街酒桶已经滚到路旁。', south: '南街的长凳搬开了。', east: '东街拆开了篷布。' };
    m.on('posted_' + id, count(id, 1), add('sealed'), remove(block), note(report[id] + '留人值守，三处齐了再交班。'));
}
m.on(
    'surge',
    [compare('sealed', 2), not(record('square_safe'))],
    weather('rain'),
    buff('mounted', 'packed', '人潮', { spdFlat: -2 }, 3),
    note('骤雨把看客赶进了最后一条街。巡骑三轮内少两点移动力。')
);
m.on(
    'still',
    [{ kind: 'turnStarted' }, count('west', 1), count('south', 1), count('east', 1)],
    open('search', 'stable', 'postern', 'mud'),
    mark('seal'),
    remove('@crowd'),
    weather('fog'),
    say('marcus', '换岗。雾起了。去马厩、侧门、东边泥滩找一找，看到什么记什么。')
);
for (const [id, pos, actor, line] of [
    ['stable', [-5, -3], 'elian', '三副新鞍。偏偏少了那副垫过两层毡的，给初学的人用的。'],
    ['postern', [2, -5], 'titus', '门闩在里面。关了三年，今天连油都上好了。'],
    ['mud', [6, -3], 'nia', '五瓣花扣，针还好好的。要我说，那件斗篷是有人自己解下来叠好的。']
]) {
    m.point(id, pos, '勘查现场', null, false, id === 'mud');
    m.on('find_' + id, picked(id), add('notes'), say(actor, line));
}
m.on(
    'testimony',
    compare('notes', 3),
    set('knows_postern_opened_inside'),
    open('report', 'market'),
    mark('search'),
    say('clerk', '南市有个裁缝肯作证。给我点时间，我拿到她的口供再去宫门。')
);
m.point('market', [-1, 5], '书记录口供', ['clerk'], false);
m.point('desk', [3, -6], '书记交卷', ['clerk'], false);
m.on(
    'statement',
    picked('market'),
    enable('desk'),
    buff('clerk', 'relay', '驿骑接送', { spdFlat: 4 }),
    say('clerk', '她要我写“陛下请我教他自己扣扣子”。一个字也不许改。')
);
m.ending(
    'hunt',
    picked('desk'),
    'report',
    '抄本上已写好“狂战士劫驾”。墨干了，书记刚递进去的口供还在门口。',
    say('severus', '马库斯，去北边。把陛下从阿格里乌斯手里带回来。'),
    say('marcus', '您看过门闩的记录了？'),
    say('severus', '他十四岁丧父，我带他长到十七岁。你觉得他会躲着我走？')
);
m.protect('clerk', '书记没能带回裁缝的口供。');
m.protect('marcus', '宵禁还没结束，巡夜队失去了指挥。');
m.star('family', '撤棚前让父女团聚', record('square_safe'));
m.on('toll', round(14), set('late'));
m.star('toll', '在第十三轮结束前交卷', compare('late', false));

export const config = m.finish();
