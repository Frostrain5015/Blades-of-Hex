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
    active,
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
    {
        placeNames: [
            { q: 2, r: -6, text: '王宫' },
            { q: -1, r: 5, text: '南市' },
            { q: -6, r: 2, text: '西街' },
            { q: 5, r: 2, text: '东看台' }
        ],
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
    { static: true, name: '节庆人群', weather: 'clear' }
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
m.briefing(
    '东征军回到王都，城里足足热闹了一整天。沿街的窗户上挂满彩带，孩子们骑在父亲肩头，一见到金鸢尾旗就伸长了脖子，想从盔甲底下认出自家人来。',
    '马库斯也在人群里找过几张熟面孔。可队伍刚走过广场，他就接到了留值的命令。士兵们盼了一路的那顿团圆饭，只好再等一等。',
    '按照庆典的安排，十七岁的国王阿德里安要在入夜时登上露台，亲自向东征归来的将士致意。天色早已暗透，广场上的人唱完了整支凯旋曲，又从头唱了一遍。露台上依旧空着。'
);
m.objective(
    'seal',
    '同时守住三个街口',
    '派三支队伍，分别站到西街口、南街口和东街口。三队都站好后点「结束回合」，下一轮开始时就能交班。',
    [
        [-7, 0],
        [-3, 6],
        [7, -1]
    ],
    true
);
m.objective(
    'search',
    '找出国王离开的线索',
    '街口已经有人接班。派巡逻队走到马厩、侧门和泥滩，每处都要查一次。可以让书记先往南市走。',
    [
        [-5, -3],
        [2, -5],
        [6, -3]
    ]
);
m.objective(
    'report',
    '让书记把证词送进宫',
    '先选中书记，走到南市找裁缝。记下她的话以后，再让书记走到北边的宫门交卷。',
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
    say('severus', '再去找。马厩、花园、他小时候躲过的那间钟房，都再找一遍！'),
    say('marcus', '摄政大人，广场上还有几千人等着看国王。我们该怎么跟他们说？'),
    say('severus', '就说他病了。说他……不行，昨晚他还在街上骑马，人人都看见了。'),
    say('marcus', '您先坐下。外头交给我。您把最后见到陛下的那个人叫来。'),
    say('severus', '最后见他的人，是我。我们吵了一架。我叫他滚出去。'),
    note('一名父亲挤过人群，喊着女儿的名字。第 7 轮看台和酒棚就要拆掉，想帮他得趁早。')
);
for (const [id, pos, who, actor, line] of [
    ['wine', [-6, 2], 'girl', 'nia', '睡着的姑娘认得我肩上的花，抓着一直没撒手。'],
    ['stage', [5, 2], 'father', 'elian', '找到她父亲了。他说家里三代人，头一回挤这么近看国王。']
])
    m.side(
        id,
        pos,
        id === 'wine' ? '寻找走散的女孩' : '寻找女孩的父亲',
        id === 'wine'
            ? '派一队人走到西街酒棚。第 7 轮开始时酒棚就会拆掉，在这之前还得去东看台找到她父亲。'
            : '派一队人走到东看台。第 7 轮开始前，父亲和西街酒棚的女孩都要找到，才能让他们团聚。',
        null,
        [add('found'), remove(who), say(actor, line)]
    );
m.on(
    'family',
    compare('found', 2),
    set('square_safe'),
    remove('boy'),
    say('titus', '他找着闺女了！一路喊得嗓子都哑了，见了面，倒先给她屁股上来了一下。'),
    say('nia', '你瞧。挨打的没哭，打人的哭得直不起腰了。')
);
for (const id of ['wine', 'stage']) m.on('missed_' + id, [round(7), active(id)], mark(id, 'failed'));
m.on(
    'clear',
    [round(7), not(record('square_safe'))],
    enable('wine', 'disabled'),
    enable('stage', 'disabled'),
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
    say('marcus', '街上总算空了。艾利安，去看少了哪匹马。提图斯去侧门，妮娅跟我去泥滩。趁雾还没把脚印弄湿。')
);
for (const [id, pos, actor, line] of [
    ['stable', [-5, -3], 'elian', '三副新鞍都在。偏偏少了那副垫过两层毡的——给初学的人用的。'],
    ['postern', [2, -5], 'titus', '门闩在里面。这扇门关了三年，今天，连油都上好了。'],
    ['mud', [6, -3], 'nia', '五瓣花扣，针还好好的。要我说，那件斗篷，是有人自己解下来、叠好的。']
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
    say('clerk', '这枚扣子我知道是谁做的！南市的裁缝，前年她还拿给我炫耀过。让我去问她！')
);
m.point('market', [-1, 5], '书记录口供', ['clerk'], false);
m.point('desk', [3, -6], '书记交卷', ['clerk'], false);
m.on(
    'statement',
    picked('market'),
    enable('desk'),
    buff('clerk', 'relay', '驿骑接送', { spdFlat: 4 }),
    say('clerk', '她要我写：「陛下请我教他自己扣扣子。」一个字也不许改。')
);
m.ending(
    'hunt',
    picked('desk'),
    'report',
    '抄本上已写好“狂战士劫驾”。墨干了，书记刚递进去的口供还在门口。',
    say('severus', '阿格里乌斯把国王带去了北边。马库斯，去把他带回来。'),
    say('marcus', '门是从里面开的，马也是他自己挑的。大人——万一陛下是自愿跟他走的呢？'),
    say('severus', '他十四岁那年，夜里发烧，烧糊涂了，抓着我的袖子喊父亲。整整三年，他连打个喷嚏都有人来告诉我。'),
    say('severus', '他要走，怎么会……连件厚衣服都不知道带。'),
    say('marcus', '我去找他。我会亲口问他。')
);
m.protect('clerk', '书记没能带回裁缝的口供。');
m.protect('marcus', '宵禁还没结束，巡夜队失去了指挥。');
m.sideStar('family', ['wine', 'stage'], '撤棚前让父女团聚');
m.on('toll', round(14), set('late'), mark('star_toll', 'failed'));
m.holdStar('toll', '在第十三轮结束前交卷', '第 13 轮结束前，让书记把证词送进宫门。超过时限仍可交卷。', 'report', compare('late', false));

export const config = m.finish({ search: { required: 3 }, report: { actors: ['clerk'], required: 2 } });
