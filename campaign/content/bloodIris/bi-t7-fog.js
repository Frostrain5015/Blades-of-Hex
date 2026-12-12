import {
    say,
    not,
    active,
    checked,
    picked,
    group,
    count,
    present,
    record,
    set,
    mark,
    enable,
    open,
    state,
    join,
    heal,
    buff,
    fail,
    wave,
    squad,
    foe,
    friend,
    reveal,
    disk,
    mission
} from './mission.js';

const m = mission(
    7,
    19,
    {
        cities: [[0, 0, 'crown', 1]],
        villages: [
            [-6, 1],
            [-4, 5],
            [6, -2],
            [2, -6],
            [-6, -3],
            [5, 2]
        ],
        woods: [
            [-7, 3, 2],
            [-4, -1, 2],
            [-3, 4, 2],
            [1, 6],
            [5, 1, 2],
            [8, -4, 2],
            [-2, -5],
            [4, -6],
            [9, -2]
        ],
        ridges: [
            [-9, 6],
            [-6, -3],
            [2, 3],
            [6, -4],
            [0, -6],
            [-2, 2],
            [7, 3]
        ]
    },
    { locals: '旧宫役', name: '林中散兵', weather: 'fog', fog: true, difficulty: 0.55 }
);
m.deploy(
    friend('titus', -8, 1),
    friend('west', -8, 2),
    friend('nia', -3, 7, 'archer'),
    friend('south', -4, 7),
    friend('elian', 10, -3, 'cavalry'),
    friend('marcus', 9, -3),
    friend('guard_post', 0, 0),
    foe('pine', -5, -2),
    foe('hare', 2, 3, 'cavalry', 0, 65),
    foe('elm', 5, -5),
    foe('decoy', -2, -5, 'archer'),
    squad('lost', 'locals', [1, -6], 'infantry', 0, 52, 'guard')
);
m.team('column', 'titus', 'west', 'nia', 'south', 'elian', 'marcus');
m.variables({ saw_the_deserters: false, knows_postern_opened_inside: false }, 'campaign');
m.objective(
    'stones',
    '沿三条林道辨认路标',
    '每队派一人踩亮格，照亮前路。雾里远程射程缩短，骑队仍能快行。',
    [
        [-6, 1],
        [-4, 5],
        [6, -2]
    ],
    true
);
m.objective('camp', '在旧营集结五队', '加上留守队，中央两格内至少五队。', [...disk([0, 0], 2)]);
m.objective('signal', '找到真正的号手', '北边两处号声，一处是假号。找到值更人，骑队可去东北歪树查路。', [
    [-4, -4],
    [2, -6]
]);
m.objective(
    'return_path',
    '值更人选一条回营路',
    '西侧林屋有热汤，能养伤。东侧山坳抄近路，跑得快，会暴露营地。',
    [
        [-2, -3],
        [4, -3]
    ],
    false,
    true,
    'lost'
);
m.objective('rescue', '送值更人回营', '把值更人带回中央营内，至少四支队伍接应。', disk([0, 0]), false, true, 'lost');
m.area('camp', disk([0, 0], 2));
m.area('back', disk([0, 0]));
m.on(
    'fog',
    [],
    set('saw_the_deserters', false),
    state('lost', 'invulnerable', true),
    state('pine', 'canMove'),
    state('elm', 'canMove'),
    state('decoy', 'canMove'),
    say('titus', '演习那次，您说雾里听令就够了。要是两边都吹号呢？'),
    say('marcus', '你听过两边一起吹？'),
    say('titus', '您先别说话。听。')
);
for (const [id, pos, view, voice, line] of [
    ['west', [-6, 1], [-4, 0], 'titus', '西边的刻痕在树皮里面。认老路，往东。'],
    ['south', [-4, 5], [-2, 3], 'nia', '南路有骑队。雾里我得贴近一格，给我留个步队。'],
    ['east', [6, -2], [4, -3], 'elian', '两道刻痕，新的朝北，旧的往营地。歪树上还插着东西。']
]) {
    m.area('view_' + id, disk(view, 3));
    m.point(id, pos, '辨认路标');
    m.on('read_' + id, picked(id), reveal('view_' + id, 4), say(voice, line));
}
m.side(
    'arrow',
    [7, -5],
    '东北歪树查箭羽',
    null,
    [
        set('saw_the_deserters'),
        say('elian', '向左扎的羽。佩特拉人。那道新刻痕里塞了毡布，摸得到。'),
        say('nia', '那就去摸右边的号桩。')
    ],
    true
);
m.on('rally', [checked('west'), checked('south'), checked('east')], open('camp'), mark('stones'), heal('@column', 25));
m.on(
    'sound',
    [active('camp'), count('camp', 5)],
    open('signal', 'echo', 'voice'),
    mark('camp'),
    say('marcus', '一长两短。头一声从西北来，第二声却在偏东。谁能隔着山跑这么快？')
);
m.on(
    'postern',
    [active('signal'), record('knows_postern_opened_inside')],
    say('nia', '那扇门从里面打开，路上又有人给他留记号。您还觉得咱们是来救人的吗？'),
    say('marcus', '我想先问问吹号的。')
);
m.point('echo', [-4, -4], '西北回声', null, false);
m.point('voice', [2, -6], '东边号桩', null, false);
m.on(
    'false',
    picked('echo'),
    wave(foe('false_one', -5, -3), foe('false_two', -3, -5, 'cavalry')),
    say('titus', '空号筒搁在风口！有人在这儿守着我们。')
);
m.point('hut', [-2, -3], '值更人进林屋', ['lost'], false);
m.point('pass', [4, -3], '值更人穿过山坳', ['lost'], false);
m.on(
    'answer',
    picked('voice'),
    join('lost'),
    state('lost', 'invulnerable', false),
    state('lost', 'canAct', true),
    enable('echo', 'disabled'),
    open('return_path', 'hut', 'pass'),
    mark('signal'),
    wave(foe('pursuer', 5, -6, 'cavalry'), foe('pursuer_two', 4, -5)),
    say('guard', '我吹的是退回去。你们怎么还往前走？'),
    say('marcus', '我们去年换的号谱。您去年在哪一营？')
);
m.on(
    'soup',
    picked('hut'),
    enable('pass', 'disabled'),
    heal('lost', 60),
    heal('@column', 15),
    open('rescue'),
    mark('return_path'),
    say('guard', '灶是热的。汤没搁盐。'),
    say('titus', '您怎么知道？'),
    say('guard', '我儿子在这儿当差。他煮汤总忘。')
);
m.on(
    'rush',
    picked('pass'),
    enable('hut', 'disabled'),
    buff('lost', 'downhill', '下山', { spdFlat: 3 }, 3),
    wave(foe('intercept', -2, 1, 'cavalry'), foe('horn', 2, 1)),
    open('rescue'),
    mark('return_path'),
    say('guard', '这条路我闭着眼都能走。'),
    say('nia', '跟在咱们后面的也认路。旧营两边都有人！')
);
m.protect('lost', '值更人没能回到营地。');
m.protect('marcus', '百夫长在雾中失联。');
m.on('broken', { kind: 'factionUnitCount', camp: 'crown', op: '<', value: 5 }, fail('余下人手不足以接应值更人。'));
m.ending(
    'roll',
    [active('rescue'), count('camp', 5), present('lost', 'back')],
    'rescue',
    '值更人背出了旧号谱。他记得每支曲子，唯独说不出自己如今归哪一营。',
    say('guard', '三年前，我在宫门外当值。名册上他们写我死了。我怕回去，儿子还靠那份钱吃饭。'),
    say('titus', '那我今天点名，点到您怎么办？'),
    say('marcus', '留一格。')
);
m.star('echo', '没有踏进西北假号伏击', not(checked('echo')));
m.star('rescue', '六名行军队员都回来', group('column', 'allAlive'));

export const config = m.finish();
