import {
    say,
    note,
    not,
    active,
    checked,
    picked,
    group,
    hp,
    owned,
    compare,
    record,
    round,
    set,
    mark,
    enable,
    open,
    state,
    weather,
    morale,
    heal,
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
    9,
    26,
    {
        cities: [
            [0, 6, 'crown'],
            [2, -5, 'guard', 1, 60]
        ],
        villages: [
            [-5, 2],
            [5, 1],
            [7, -5, 2],
            [-3, -3, 2]
        ],
        woods: [
            [-7, 3, 2],
            [-2, 4],
            [3, 4, 2],
            [6, -2],
            [9, -5, 2],
            [-4, -5],
            [0, -7]
        ],
        ridges: [
            [-9, 3],
            [-6, -1],
            [0, 2],
            [5, -4],
            [4, 1],
            [-4, 6]
        ],
        trenches: [
            [-3, 0],
            [-2, 0],
            [2, 0],
            [3, 0],
            [0, -2],
            [2, -2],
            [4, -3]
        ]
    },
    { name: '无籍旧卫', weather: 'fog', budget: 28, skills: true, timeout: '屋顶塌下来，门后的人没能走出来。' }
);
m.deploy(
    friend('marcus', 0, 5, 'infantry', 2),
    friend('titus', -2, 5, 'infantry', 1),
    friend('nia', 1, 5, 'archer', 2),
    friend('elian', -2, 6, 'cavalry', 1),
    friend('shield', -3, 6, 'infantry', 2),
    friend('right', 2, 4, 'cavalry', 1),
    friend('bow', 0, 6, 'archer', 1),
    friend('light', -4, 6, 'cavalry'),
    friend('foot', -1, 5, 'infantry', 1),
    squad('agrius_boss', 'guard', [1, -3], 'infantry', 4, 100, 'agrius'),
    foe('west', -3, 0, 'infantry', 1),
    foe('east', 3, 0, 'infantry', 1),
    foe('post', 0, -2, 'archer'),
    foe('horse', -4, -1, 'cavalry'),
    foe('rear', 2, -5),
    foe('left', -1, -4),
    foe('right_guard', 4, -3, 'archer', 1),
    foe('screen', 2, -2),
    foe('picket', -2, 0, 'archer'),
    foe('pair', 2, 0, 'cavalry')
);
const witnesses = ['west', 'east', 'post', 'horse', 'rear', 'left', 'right_guard'];
const guard = [...witnesses, 'screen', 'picket', 'pair'];
m.team('witnesses', ...witnesses);
m.variables({ evidence_taken: false, clue_roster: false, clue_seal: false, clue_strap: false }, 'campaign');
m.variables({ water: false, smoke: false, witness: false });
m.objective(
    'wells',
    '分兵开两处水闸',
    '西南水井、东边蓄水池各派一队。第九轮侧厅塌落，趁早抢书。',
    [
        [-5, 2],
        [5, 1]
    ],
    true
);
m.objective('guard', '夺下猎宫正厅', '占领北面七格正厅，水烟散去后，守门人才肯出阵。', [[2, -5]]);
m.objective('duel', '让阿格里乌斯停手', '压到四分之一生命，旧卫会退开。可先抢私录，救两侧的人。', [], false, true, 'agrius_boss');
m.objective('parley', '把马库斯带到门口', '马库斯到门口传令。旧卫已经停手，外围赶来的援军还没接到命令。', [[1, -4]]);
m.on(
    'door',
    [],
    floor('agrius_boss', 24),
    lock('agrius_boss'),
    state('rear', 'canMove'),
    state('post', 'canMove'),
    say('agrius', '你们有没有带水？'),
    say('marcus', '把陛下交出来。'),
    say('agrius', '那就是没带。'),
    note('廊下的人解开披风，蒙住口鼻。他把最后一块湿布递进门缝。第 26 轮结束前必须叫停这场战斗。')
);
for (const [id, pos, actor, line] of [
    ['well', [-5, 2], 'nia', '水道通侧厅。那里有人把书一摞摞往窗外扔。'],
    ['pool', [5, 1], 'titus', '上游闸是开的。他们也在救火。']
]) {
    m.point(id, pos, '引水');
    m.on('draw_' + id, picked(id), heal('marcus', 20), say(actor, line));
}
m.side(
    'copied_codex',
    [-3, -3],
    '第九轮前抢出西厅私录',
    null,
    [say('nia', '两种字。同一句话，上面写得快，底下一个笔画一个笔画地描。')],
    true
);
m.on('smoke', round(5), set('smoke'), say('titus', '西廊起火了！站在井北边那片烟里的队伍，每轮都会掉士气。'));
m.area('smoke', disk([-3, -1], 2));
m.on('choke', [{ kind: 'turnStarted' }, compare('smoke'), compare('water', false)], {
    kind: 'changeUnitMorale',
    area: 'smoke',
    operation: 'subtract',
    value: 1
}).once = false;
m.on(
    'roof',
    [round(9), not(checked('copied_codex'))],
    enable('copied_codex', 'disabled'),
    mark('copied_codex', 'failed'),
    note('西侧屋架断了，私录埋在下面。')
);
m.on(
    'sluice',
    [checked('well'), checked('pool')],
    set('water'),
    weather('clear'),
    open('guard'),
    mark('wells'),
    wave(foe('runner', 6, -5, 'cavalry', 1), foe('spear', -2, -5, 'infantry', 1)),
    say('marcus', '烟散了。去北边的正厅，把人接出来。')
);
m.on(
    'threshold',
    [active('guard'), owned([2, -5])],
    lock('agrius_boss', false),
    open('duel'),
    mark('guard'),
    buff('agrius_boss', 'vigil', '守夜', { hpFlat: 120 }),
    heal('agrius_boss', 100),
    say('agrius', '把传令的那个叫来。我要他亲眼看见。'),
    say('marcus', '我就在这里。')
);
m.on(
    'fire',
    [active('duel'), hp('agrius_boss', 65)],
    buff('agrius_boss', 'flare', '余烬', { atkPct: 18 }, 2),
    wave(foe('swing', -5, 1, 'cavalry'), foe('swing_two', 6, -1, 'cavalry')),
    say('agrius', '你们在佩特拉也这么喊？“把人接出来”？')
);
m.on(
    'silk',
    [active('duel'), record('evidence_taken'), checked('copied_codex')],
    say('marcus', '这勾我认得。卡托写完字，总把笔在边角上带一下。帛书也是。'),
    say('agrius', '那就带进去给他学生看。')
);
m.point('door', [1, -4], '马库斯喊停', ['marcus'], false);
m.on(
    'yield',
    [active('duel'), hp('agrius_boss', 25)],
    lock('agrius_boss'),
    ...guard.map(id => lock(id)),
    open('parley', 'door'),
    mark('duel'),
    say('agrius', '都退下。让他来开门。'),
    say('marcus', '你手还抵在门上。'),
    say('agrius', '我在扶它。门轴早烧断了。')
);
m.on('survivors', [active('parley'), group('witnesses', 'anyAlive')], set('witness'));
m.clearPassage('parley', ['agrius_boss', ...guard], [[1, -4]]);
m.on('roster', [active('parley'), record('clue_roster')], say('titus', '剜掉的二十七个名字里，值更人排第一个。他让我替他点到。'));
m.on(
    'straps',
    [active('duel'), record('clue_strap')],
    morale('marcus', 3),
    say('elian', '看那守门人的领子。没有系带，拿线把章缝在了里头。'),
    say('marcus', '七个人，七只环。传下去，给肯放下旗的人留条路。')
);
m.on('seal', [active('parley'), record('clue_seal')], say('nia', '门缝里塞出来半张纸。百夫长，渡口那枚少两瓣的印，合上了。'));
m.ending(
    'king',
    picked('door'),
    'parley',
    '天亮前，王都发出第二道令。仍听摄政府调遣的军队，一律改挂紫旗。',
    say('adrian', '住手。我自己出来的。马是我牵的，门是我开的。'),
    say('marcus', '您知道今晚会有人死在门外吗？'),
    say('adrian', '知道。我在这儿听了很久，想等你们打完再出来。'),
    note('少年把一只封蜡匣放在台阶上。匣上系着一段磨得发白的黄缎。'),
    say('adrian', '伊蕾妮带回来父王的遗诏抄本。父王要免塞维鲁的相。原本烧了，活着见过它的人只剩几个。'),
    say('marcus', '您现在要我做什么？'),
    say('adrian', '借我你的书记。我想把刚才那句“知道”写进去。'),
    say('agrius', '再给我留一页。三年前那道门，我也守过。')
);
m.protect('marcus', '百夫长倒在阶前，没人听见开门声。');
m.star('codex', '抢出侧厅私录', checked('copied_codex'));
m.star('witness', '至少保留一名旧卫作证', compare('witness'));

export const config = m.finish();
