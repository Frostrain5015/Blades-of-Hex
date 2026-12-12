import {
    say,
    note,
    not,
    active,
    checked,
    alive,
    moved,
    count,
    compare,
    round,
    set,
    mark,
    open,
    state,
    buff,
    floor,
    squad,
    foe,
    disk,
    mission
} from './mission.js';

// 校场先做一次有提示的操作，随后在没有脚本接管的情况下分队、救援、夺旗和合练。
const m = mission(
    1,
    0,
    {
        cities: [[0, -4, 'player1']],
        villages: [
            [-4, -3],
            [6, 1],
            [-8, 5],
            [7, -5]
        ],
        woods: [
            [-7, 2, 2],
            [-3, -6],
            [4, -1],
            [3, 5],
            [9, -4, 2],
            [-10, 5],
            [1, 6]
        ],
        ridges: [
            [-6, -1],
            [-3, 6],
            [8, 0],
            [6, -7],
            [0, -7]
        ],
        roads: [
            [-1, 2],
            [0, 2],
            [1, 2]
        ]
    },
    { player: 'player1', static: true }
);
const recruits = ['titus', 'nia', 'elian', 'first', 'second', 'third'];
const red = (id, q, r, type, actor) => squad(id, 'player1', [q, r], type, 0, 100, actor);
const parade = disk([0, -2], 2).filter(([q, r]) => q || r > -3);
m.deploy(
    red('titus', -3, 3, 'infantry', 'titus'),
    red('nia', -2, 3, 'archer', 'nia'),
    red('elian', -3, 2, 'cavalry', 'elian'),
    red('first', -4, 4),
    red('second', -1, 4),
    red('third', -2, 5),
    red('marcus_instructor', 0, -3, 'infantry', 'marcus'),
    red('severus_regent', 0, -4, 'infantry', 'severus'),
    foe('straw', 0, 2, 'infantry', 0, 12),
    foe('west', -6, 0, 'infantry', 0, 55),
    foe('east', 5, 1, 'infantry', 0, 55),
    foe('north', 6, -5, 'infantry', 0, 65),
    foe('rear', -7, 5, 'cavalry', 0, 60)
);
m.team('cadets', ...recruits);
m.team('targets', 'straw', 'west', 'east', 'north', 'rear');
m.area('line', parade);
m.objective('lesson', '选中提图斯', '点选南边的提图斯。蓝格表示本轮能走到的位置。', [], true, true, 'titus');
m.objective('practice', '移到木桩左边，再攻击木桩', '选中提图斯，走到亮格，点击相邻木桩。', [
    [-1, 2],
    [0, 2]
]);
m.objective('wings', '东西两翼各拔一面旗', '打掉西、东两座旗靶。骑队走得远，炮队可以隔格支援。', [
    [-6, 0],
    [5, 1]
]);
m.objective('relay', '两翼同时就位', '东北、西南各有一座骑队靶。清除后两处各留至少两人，等裁判验旗。', [
    [6, -5],
    [-7, 5]
]);
m.objective('oath', '六队回授章台', '全员进北面亮区，教头和摄政已在台上。', parade);
m.area('northPost', disk([6, -5]));
m.area('southPost', disk([-7, 5]));
m.on(
    'muster',
    [],
    state('marcus_instructor', 'canAct'),
    state('severus_regent', 'canAct'),
    state('@targets', 'canCounterattack'),
    floor('@cadets'),
    state('straw', 'invulnerable', true),
    say('marcus', '提图斯！把你母亲的名字补上。这里填领饷人。'),
    say('titus', '我自己来领。每月十五，对吧？'),
    say('marcus', '你要是没来呢？……别往后看了，提图斯，出列。')
);
m.on(
    'choose',
    { kind: 'unitSelected', target: { unit: 'titus' } },
    open('practice'),
    mark('lesson'),
    note('蓝色是可走的格子。把提图斯移到木桩左侧亮格，再点木桩攻击。走错可在下轮回来。')
);
m.on('stand', moved('titus', [-1, 2]), state('straw', 'invulnerable', false), note('木桩就在右边。选中提图斯，点木桩出手。'));
m.on(
    'strike',
    [active('practice'), not(alive('straw'))],
    open('wings'),
    mark('practice'),
    say('nia', '教头，旗靶离这么远，哪边先打？'),
    say('marcus', '你问问骑队肯不肯等你。给你六队人，自己分。'),
    note('一队行动后，可以改选另一队。全部走完，按“结束回合”进入下一轮。')
);
m.on(
    'turnabout',
    [active('wings'), not(alive('east')), not(alive('west'))],
    open('relay'),
    mark('wings'),
    say('elian', '我先去东北！拿到旗就算赢？'),
    say('marcus', '两个人才抬得动伤员。东北、西南各去两队，打掉靶子，留在旗边一格内等验旗。')
);
m.on(
    'checked',
    [active('relay'), not(alive('north')), not(alive('rear')), count('northPost', 2, 'player1'), count('southPost', 2, 'player1')],
    open('oath'),
    mark('relay'),
    buff('@cadets', 'return', '归队', { spdFlat: 2 }),
    say('marcus', '验过了。归队，每队多两点移动力。留心西北饷房，想给家里带存根的现在去拿。')
);
m.side(
    'pay',
    [-4, -3],
    '西北饷房取存根',
    recruits,
    [say('clerk', '四十个月，我替你画好了。给你娘带句话，谁找她讨手续费，记下名字。')],
    true
);
m.variables({ late: false });
m.on('third_bell', round(15), set('late'));
m.ending(
    'signed',
    [active('oath'), { ...count('line', 6, 'player1'), target: { group: 'cadets' } }],
    'oath',
    '东征前一日，军籍上多了六枚指印。第二天，六家人各得了一张存根。',
    say('severus', '念到名字，按下拇指。提图斯，A-411。妮娅，A-412。艾利安，A-413。'),
    note('“以血印此花。我守奥雷利亚，奥雷利亚不负于我。”'),
    say('titus', '大人，后半句该谁来按？'),
    note('书记把名册翻到下一页。塞维鲁叫他翻回来，挽起袖子，在六个红印旁边添了第七个。'),
    say('severus', '我替王冠按。你母亲叫什么？'),
    say('titus', '米拉。磨坊的米拉。')
);
m.star('pay', '为家里取回存根', checked('pay'));
m.star('bell', '十四轮内列队', compare('late', false));

export const config = m.finish();
