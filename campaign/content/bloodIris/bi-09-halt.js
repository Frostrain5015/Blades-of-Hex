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
        placeNames: [
            { q: 2, r: -5, text: '猎宫正厅' },
            { q: -3, r: -3, text: '西侧厅' }
        ],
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
m.briefing(
    '追到猎宫，马库斯终于见到了被指控「劫驾」的阿格里乌斯。统领挡在正厅门外，身后的屋顶却已经着火，有人还困在里面。他不像劫匪，倒像个守着门不肯让开的人。马库斯得先救火，再让他停手，亲自去开那扇门。',
    '先开左下水井和右边蓄水池两处水闸救火；夺取正厅；集中攻击阿格里乌斯到 25% 生命逼他停手；最后让马库斯走到正厅门前开门。西侧厅的手抄本要在第 9 轮塌顶前抢出。',
    '保住马库斯，26 轮内完成。第 5 轮西廊起烟，每轮掉士气，开两闸才散。至少留一名旧卫活着，就有人能为今夜作证。'
);
m.objective(
    'wells',
    '打开两处水闸救火',
    '派随军部队走到左下的水井和右边的蓄水池。到达就会开闸。两处都打开以后，西廊的浓烟才会散去。',
    [
        [-5, 2],
        [5, 1]
    ],
    true
);
m.objective('guard', '夺取猎宫正厅', '攻击北面正厅的守军和城防，再让一队人走到正厅中心。只占外围的格子，阿格里乌斯还不会出来。', [
    [2, -5]
]);
m.objective(
    'duel',
    '让阿格里乌斯停手',
    '集中攻击阿格里乌斯，直到他只剩 25% 的生命。他会命令旧卫停手。至少留下一名旧卫，就有人能为今夜的事作证。',
    [],
    false,
    true,
    'agrius_boss'
);
m.objective(
    'parley',
    '让马库斯到正厅门前',
    '选中马库斯，走到门口的金圈里。旧卫已停手，外面的援军仍会攻击。有人挡住门口时，先等旧卫让路。',
    [[1, -4]]
);
m.on(
    'door',
    [],
    floor('agrius_boss', 24),
    lock('agrius_boss'),
    state('rear', 'canMove'),
    state('post', 'canMove'),
    say('agrius', '水！谁带了水？'),
    say('marcus', '阿格里乌斯！以王国的名义，我命令你交出国王！'),
    say('agrius', '你再敢站在那儿念一个字，我就把这扇门卸下来砸你！抬头看看——房顶着了！'),
    note('廊下传来一阵急促的咳嗽。阿格里乌斯解下披风，把仅剩的一块湿布塞进门缝。'),
    say('marcus', '提图斯，带人去开水闸！里面还有人！')
);
for (const [id, pos, actor, line] of [
    ['well', [-5, 2], 'nia', '水进西侧厅了！有人在往窗外扔书——哎！人先出来啊！'],
    ['pool', [5, 1], 'titus', '他们也在帮忙开闸。百夫长，刚刚还跟咱们打的那个人，他拉了我一把！']
]) {
    m.point(id, pos, '引水');
    m.on('draw_' + id, picked(id), heal('marcus', 20), say(actor, line));
}
m.side(
    'copied_codex',
    [-3, -3],
    '抢救西侧厅的手抄本',
    '让一支随行队伍走进西侧厅，拿到书就可以离开。第 9 轮开始时屋顶坍塌，之后无法再取。',
    null,
    [say('nia', '两种字。同一句话，上面写得快，底下一个笔画一个笔画地描。')],
    true
);
m.on(
    'smoke',
    round(5),
    set('smoke'),
    say('titus', '咳……西廊不能再待了！人都睁不开眼睛了！'),
    note('水井北面的浓烟会让队伍每轮损失 1 点士气。打开两处水闸就能驱散它。')
);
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
    say('marcus', '火小了！去正厅！还站得起来的，跟我去把人接出来！')
);
m.on(
    'threshold',
    [active('guard'), owned([2, -5])],
    lock('agrius_boss', false),
    open('duel'),
    mark('guard'),
    buff('agrius_boss', 'vigil', '守夜', { hpFlat: 120 }),
    heal('agrius_boss', 100),
    say('agrius', '刚才喊着要接人的那个呢？叫他过来！'),
    say('marcus', '我在这儿。让开。'),
    say('agrius', '你们每回都说接人。上回要接的那个人——活着走出佩特拉了吗？')
);
m.on(
    'fire',
    [active('duel'), hp('agrius_boss', 65)],
    buff('agrius_boss', 'flare', '余烬', { atkPct: 18 }, 2),
    wave(foe('swing', -5, 1, 'cavalry'), foe('swing_two', 6, -1, 'cavalry')),
    say('agrius', '卡托是教陛下认字的人！你回去领赏的时候，敢告诉他，你是怎么把他老师接回来的吗？')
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
    say('agrius', '都停手！……马库斯，你来。把门推开。'),
    say('marcus', '那你倒是松手啊！'),
    say('agrius', '我一松它就倒了，混蛋！门轴早烧断了。过来搭把手。')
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
    say('adrian', '别打了！是我自己开的宫门！马也是我自己牵的！阿格里乌斯没劫持我！'),
    say('marcus', '陛下。您什么时候到的？'),
    say('adrian', '你们来的时候，我就在门后。'),
    say('marcus', '刚才那孩子一直喊您，嗓子都喊破了。隔着这么薄的一扇门——你听见没有？'),
    say('adrian', '……听见了。'),
    say('marcus', '那你怎么不应他一声！'),
    note('马库斯一把推开要扶他的人。台阶上只剩水从檐角落进空桶的声音。'),
    say('adrian', '我怕一出声，你们就会把我押回去。我想，等你们打完，剩下的人，总能听我说话。'),
    say('adrian', '我连剩下的会是谁，都没想过。'),
    say('irene', '马库斯，匣子是我从佩特拉带出来的。先王临终前写了遗诏，要罢免塞维鲁。老师怕原件被烧，叫我抄了一份。'),
    say('adrian', '我本来想拿着它回去问他。现在……能借你的书记用一用吗？'),
    say('marcus', '您想让他抄诏书？'),
    say('adrian', '先记我刚才说的那句。那个孩子喊我的时候，我听见了。'),
    say('agrius', '也给我留一页。三年前在王宫，我也隔着一扇门。')
);
m.protect('marcus', '百夫长倒在阶前，没人听见开门声。');
m.star('codex', '抢出侧厅私录', checked('copied_codex'));
m.star('witness', '至少保留一名旧卫作证', compare('witness'));

export const config = m.finish({ wells: { required: 2 }, parley: { actors: ['marcus'] } });
