import {
    say,
    active,
    picked,
    alive,
    count,
    owned,
    compare,
    record,
    round,
    set,
    add,
    mark,
    enable,
    open,
    state,
    remove,
    weather,
    buff,
    wave,
    foe,
    friend,
    reveal,
    disk,
    mission
} from './mission.js';

const m = mission(
    8,
    20,
    {
        cities: [
            [0, 6, 'crown'],
            [3, -6, 'guard', 0, 45]
        ],
        villages: [
            [-6, 2],
            [-1, 0],
            [6, -1],
            [0, -5, 2],
            [8, -4, 2],
            [-5, 5]
        ],
        woods: [
            [-8, 4, 2],
            [-4, -2, 2],
            [0, 3],
            [2, -3, 2],
            [6, 2],
            [9, -5, 2],
            [-4, 6],
            [2, 6]
        ],
        ridges: [
            [-7, -1],
            [-1, -5, 2],
            [4, 0],
            [5, -5],
            [7, 2],
            [-2, 4]
        ],
        water: [
            [-7, 0],
            [-6, 0],
            [-5, 0],
            [-4, 0],
            [-6, 1],
            [-5, -1],
            [-4, -1]
        ],
        trenches: [
            [-2, 0],
            [0, -1],
            [2, -5],
            [4, -6],
            [6, -2]
        ]
    },
    { name: '旧卫队', weather: 'fog', fog: true, budget: 16, timeout: '入夜后风盖住了足迹，猎宫的信号也熄了。' }
);
m.deploy(
    friend('marcus', 0, 5, 'infantry', 2),
    friend('titus', -1, 5, 'infantry', 1),
    friend('nia', 0, 6, 'archer', 1),
    friend('elian', 1, 5, 'cavalry', 1),
    friend('foot', -2, 6),
    friend('rider', -3, 6, 'cavalry'),
    friend('gun', 1, 6, 'archer'),
    friend('scout', -2, 5),
    foe('station', -2, 0),
    foe('north', 0, -1, 'archer'),
    foe('ford', -5, 2),
    foe('west', -6, 3, 'cavalry'),
    foe('cairn', 6, -2),
    foe('east', 5, 0),
    foe('lodge', 3, -6, 'archer', 1),
    foe('steps', 2, -5, 'infantry', 1),
    foe('pine', 4, -6)
);
m.variables({ snow: 0, early: true });
m.variables({ clue_roster: false, clue_seal: false, clue_strap: false, saw_the_deserters: false }, 'campaign');
m.team('front', 'station', 'north', 'ford', 'west', 'cairn', 'east');
m.area('fire', disk([3, -6], 3));
m.area('valley', disk([-6, 2], 3));
m.objective(
    'trace',
    '三条路至少查两条',
    '西渡口、正中驿站、东丘火塘。第一条线索决定追兵从哪来。第二条之后可先奔猎宫。',
    [
        [-6, 2],
        [-1, 0],
        [6, -1]
    ],
    true
);
m.objective('hut', '夺哨屋，聚集至少四队', '去北端夺取哨屋。手里还缺一件东西，仍可分队回查。', [[3, -6]]);
m.objective('dispatch', '马库斯亲自发报', '北岗填“身份待查”，东岗照抄“劫驾”。前者要有三份证据。', [
    [1, -6],
    [7, -5]
]);
m.on(
    'print',
    [],
    set('clue_roster', false),
    set('clue_seal', false),
    set('clue_strap', false),
    state('@front', 'canMove'),
    say('titus', '那位值更人给咱们画了三条路。他藏在三条路上的东西，咱们全得找？'),
    say('marcus', '天黑前到哨屋。你要让我在军报上把劫驾二字划了，三处我都要看。')
);
m.on('old_road', record('saw_the_deserters'), reveal('valley', 5), buff('elian', 'stitch', '辨路', { spdFlat: 2 }, 5));
for (const [id, pos, unit, actor, line, answer, flank] of [
    [
        'roster',
        [-1, 0],
        'station',
        'titus',
        '旧名册，剜了二十七个名字。藏身份用的。',
        '剜痕里积了一层陈灰。谁三年前就知道今天要藏名？',
        [-4, 3]
    ],
    [
        'seal',
        [-6, 2],
        'ford',
        'nia',
        '渡口有只空匣。蜡上的鸢尾少两瓣，和咱们的军令对不上。',
        '照着缺口描一张。咱们手里是宰相府的印。',
        [0, 4]
    ],
    ['strap', [6, -1], 'cairn', 'elian', '七只铜环，系带都烧了。', '章却一枚没扔。你想过没有，逃兵带着誓章能去哪儿？', [3, 3]]
]) {
    m.point(id, pos, '搜查' + { roster: '驿站', seal: '渡口', strap: '火塘' }[id], null, true, id === 'strap');
    m.on(
        'first_' + id,
        [picked(id), compare('snow', 0)],
        wave(foe(id + '_flank', ...flank, 'cavalry', 1), foe(id + '_foot', flank[0] + 1, flank[1]))
    );
    m.on('find_' + id, picked(id), set('clue_' + id), add('snow'), remove(unit), say(actor, line), say('marcus', answer));
}
m.on(
    'thin',
    round(8),
    weather('wind'),
    set('early', false),
    state('@front', 'canMove', true),
    say('nia', '风起来了。看得远了，他们的炮也够得着我们了。')
);
m.on('thaw', round(12), weather('clear'), wave(foe('frost', 9, -6, 'cavalry', 1), foe('snow', 8, -5, 'infantry', 1)));
m.objective(
    'remaining',
    '补查第三处线索',
    '三份凭据齐全，马库斯可以在北岗改写军报。',
    [
        [-6, 2],
        [-1, 0],
        [6, -1]
    ],
    false,
    false
);
m.on(
    'two',
    compare('snow', 2, '>='),
    open('hut'),
    open('remaining'),
    mark('trace'),
    reveal('fire', 4),
    say('marcus', '北面有烟。占下哨屋，四队在附近接应。若有余力，把第三处也查了。')
);
m.on('all_clues', compare('snow', 3), mark('remaining'));
m.on(
    'hill',
    [active('hut'), owned([3, -6]), count('fire', 4)],
    open('dispatch', 'copy'),
    mark('hut'),
    say('titus', '两份军报都在案上。北边那一份要附三件凭据，东边这份只差您的名字。')
);
m.point('copy', [7, -5], '照抄原令', ['marcus'], false);
m.point('doubt', [1, -6], '改写军报', ['marcus'], false);
m.on('enough', [active('dispatch'), compare('snow', 3)], enable('doubt'), say('nia', '三份齐了。北岗也肯发我们的信了。'));
m.variables({ honest_report: false }, 'campaign');
m.ending(
    'doubt',
    picked('doubt'),
    'dispatch',
    '急件往王都去了。寄件人一栏，马库斯写了全名。',
    set('honest_report'),
    say('marcus', '去向，猎宫。同行者，七人。是否劫驾，待查。'),
    say('titus', '这回您还写格子外头？'),
    say('marcus', '把格子划掉。')
);
m.ending(
    'copy',
    picked('copy'),
    'dispatch',
    '原令沿驿道返回。猎宫的火已经连烧了三夜。',
    set('honest_report', false),
    say('marcus', '照原令发。'),
    say('titus', '那我抄的这几张纸呢？'),
    say('marcus', '给我。今夜见了人，我想当面问。')
);
m.protect('marcus', '军报没能送出。');
m.star('truth', '查清三处后改写军报', record('honest_report'));
m.star('riders', '两队骑兵存活', alive('elian'), alive('rider'));

export const config = m.finish();
