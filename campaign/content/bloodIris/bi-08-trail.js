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
        placeNames: [
            { q: -6, r: 2, text: '渡口' },
            { q: -1, r: 0, text: '驿站' },
            { q: 3, r: -6, text: '哨屋' }
        ],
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
m.briefing(
    '吹号的值更人三年前就被写进了阵亡名册，如今他指给马库斯三处地方，说沿着这些痕迹就能找到国王。可摄政府已经替马库斯写好了军报，只等他签上「劫驾」二字。这一回，马库斯不想再闭着眼签字。',
    '查渡口、驿站、火塘三处线索——任选两处即可推进，查全三处才能改报；夺取北面哨屋、集结四队；再由马库斯亲自去东岗照抄原令，或去北岗改报「身份待查」。',
    '马库斯必须生还，20 轮内完成。查第一处会引来追兵，给调查的人留个帮手。第 8 轮风起，第 12 轮雪停。改报需三件凭据，照抄不需要。'
);
m.objective(
    'trace',
    '从三处地点中调查两处',
    '派人去渡口、驿站和火塘，任选两处调查。查第一处时，身后会出现追兵，记得给调查的人留个帮手。',
    [
        [-6, 2],
        [-1, 0],
        [6, -1]
    ],
    true
);
m.objective('hut', '占领哨屋，集结四队', '让一队人进入北边哨屋的中心，把旗换成红色。算上占领哨屋的人，三格内至少要有四队。', [
    [3, -6]
]);
m.objective(
    'dispatch',
    '选择要送出的军报',
    '让马库斯走到东岗，会照抄“劫驾”。集齐三份证据后，也可以让他去北岗改报“身份待查”。到达就会发出。',
    [
        [1, -6],
        [7, -5]
    ]
);
m.on(
    'print',
    [],
    set('clue_roster', false),
    set('clue_seal', false),
    set('clue_strap', false),
    state('@front', 'canMove'),
    say('titus', '您看看！咱们连国王的影子都没见着，王都送来的军报上，劫驾的人名都填好了！'),
    say('marcus', '声音小点。你想让后头跟着的传令官也听见？'),
    say('titus', '我就是想让他听见。上回在佩特拉，他也是叫您签个字就完了。'),
    say('marcus', '……好。那就把三处证据都找齐。这一回，我要他带着咱们写的军报回去。')
);
m.on('old_road', record('saw_the_deserters'), reveal('valley', 5), buff('elian', 'stitch', '识途', { spdFlat: 2 }, 5));
for (const [id, pos, unit, actor, line, answer, flank] of [
    [
        'roster',
        [-1, 0],
        'station',
        'titus',
        '旧名册，剜了二十七个名字。藏身份用的。',
        '剜痕里积了一层陈灰。谁三年前就知道，今天要藏名？',
        [-4, 3]
    ],
    [
        'seal',
        [-6, 2],
        'ford',
        'nia',
        '渡口有只空匣。蜡上的鸢尾少两瓣，跟咱们的军令对不上。',
        '照着缺口描一张。咱们手里这枚，是宰相府的印。',
        [0, 4]
    ],
    ['strap', [6, -1], 'cairn', 'elian', '七只铜环，系带都烧了。', '章却一枚没扔。你想过没有——逃兵带着誓章，能去哪儿？', [3, 3]]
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
    say('nia', '风起来了。看得远了，他们的炮，也够得着咱们了。')
);
m.on('thaw', round(12), weather('clear'), wave(foe('frost', 9, -6, 'cavalry', 1), foe('snow', 8, -5, 'infantry', 1)));
m.objective(
    'remaining',
    '查清最后一条线索',
    '把一队人派到还亮着的地点。查完第三处，马库斯就能在北岗改写军报。',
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
    say('marcus', '看到北边那缕烟了吗？那就是哨屋。先带四支队伍过去，剩下的人，还能赶去查最后一处。')
);
m.on('all_clues', compare('snow', 3), mark('remaining'));
m.on(
    'hill',
    [active('hut'), owned([3, -6]), count('fire', 4)],
    open('dispatch', 'copy'),
    mark('hut'),
    say('titus', '传令官催第三回了。东岗那份是王都写好的；北岗肯替咱们发另一份，可他们要三件凭据。'),
    say('marcus', '把笔给我。你站在这儿，别走。')
);
m.point('copy', [7, -5], '照抄原令', ['marcus'], false);
m.point('doubt', [1, -6], '改写军报', ['marcus'], false);
m.on('enough', [active('dispatch'), compare('snow', 3)], enable('doubt'),     say('nia', '三份齐了。北岗也肯发咱们的信了。'));
m.variables({ honest_report: false }, 'campaign');
m.ending(
    'doubt',
    picked('doubt'),
    'dispatch',
    '急件往王都去了。寄件人一栏，马库斯写了全名。',
    set('honest_report'),
    say('marcus', '去向，猎宫。同行者，七人。是否劫驾……待查。'),
    say('titus', '您真划掉了？'),
    say('marcus', '这一回，写咱们看见的。'),
    say('titus', '那……借您的笔用用。底下替您作证的地方，还空着一格呢。')
);
m.ending(
    'copy',
    picked('copy'),
    'dispatch',
    '原令沿驿道返回。猎宫的火已经连烧了三夜。',
    set('honest_report', false),
    say('marcus', '送东岗。照原令发。'),
    say('titus', '您刚才答应过我！我们在雪里趴了那么久，捡回来的东西，您看都不看一眼？'),
    say('marcus', '看了。我怕他们接到另一份军报，会赶在咱们之前，去猎宫灭口。'),
    say('titus', '那您早跟我说啊……我还以为，您又要烧了它。')
);
m.protect('marcus', '军报没能送出。');
m.star('truth', '查清三处后改写军报', record('honest_report'));
m.star('riders', '两队骑兵存活', alive('elian'), alive('rider'));

export const config = m.finish({ trace: { required: 2 }, dispatch: { actors: ['marcus'] }, remaining: { required: 3 } });
