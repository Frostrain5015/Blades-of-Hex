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
        placeNames: [{ q: -4, r: -3, text: '饷房' }],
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
m.briefing(
    '奥雷利亚是个年轻的王国：国王阿德里安还未成年，国玺握在摄政塞维鲁手里。东境的佩特拉城拒缴粮税、不听王令，摄政决意出兵。百夫长马库斯明天就要带六个昨天才放下锄头的新兵开赴东境——今天，他们连齐步走到校场另一头都做不到。你替马库斯带这六个人：练会走、练会打，再让他们站到授章台前，把名字按进名册。',
    '你指挥红旗下的六队新兵。先点选提图斯练移动和攻击，再分队击倒四面旗靶、东北和西南两面旗旁各留两队值守，最后把六队都调进北边授章台的金色光圈宣誓。想给家里留一张领饷的存根，趁宣誓前去西北角的饷房。',
    '演习不限回合，新兵不会真的阵亡。点对白读下一句。点右上角「任务目标」，可切换到「关卡简报」重读。六队必须齐全才能宣誓。'
);
m.objective(
    'lesson',
    '选中提图斯',
    '你指挥红旗下的六队新兵。在校场下方找到提图斯，点一下他所在的格子。蓝色区域就是他这回合能走到的地方。',
    [],
    true,
    true,
    'titus'
);
m.objective('practice', '让提图斯走到木桩旁', '先点木桩左边金圈里的格子。提图斯走到后，再选中他，点右边的木桩攻击。', [
    [-1, 2],
    [0, 2]
]);
m.objective('wings', '击倒左右两个靶子', '两边各有一个灰旗靶子。选一队新兵，走到靶子旁边，再点靶子攻击。距离太远就分几轮走。', [
    [-6, 0],
    [5, 1]
]);
m.objective('relay', '两面旗旁同时各留两队', '先击倒右上和左下的两座骑队靶。然后东北、西南两处要同时各站两队新兵——站在旗子原来的格子或紧邻的格子上都算。两处凑齐，裁判才验旗。', [
    [6, -5],
    [-7, 5]
]);
m.objective(
    'oath',
    '六队新兵回到授章台',
    '把六队新兵都移进北边授章台的金色光圈内，每队占一格。最后一队到达就开始宣誓，本关随即结束——想领存根，务必在这之前去饷房。',
    parade
);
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
    say('marcus', '提图斯，到前头来。我看了你的名册。「阵亡后饷银由谁具领」这一栏，你填的是自己。我带了十几年兵，这一栏填自己的人见过不少，后来没有一个能自己来领。'),
    say('titus', '我娘不识字。填了她，她连去哪儿领、领多少都不知道。我想着，万一我……我自己总归认得字。大人，我这不是盼着自己回来么。'),
    say('marcus', '盼着自己回来，是好事。可这一栏不能这么填。练完跟我走一趟饷房，你娘不识字，有别的办法。先归队。')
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
    say('titus', '中了！妮娅你看见没有？我照着教头说的，肩沉下去，一下就——'),
    say('nia', '看见了。你出手的时候眼睛闭上了。下次睁开，看着你要打的地方。'),
    say('elian', '教头，东边那面旗归我！我的马比谁都快，我去去就回！'),
    say('marcus', '去。提图斯带两个人往西，艾利安往东。别光顾着跑，看着点脚下。'),
    note('选中另一队就能接着行动。六队都走完，点右侧「结束回合」进入下一轮。')
);
m.on(
    'turnabout',
    [active('wings'), not(alive('east')), not(alive('west'))],
    open('relay'),
    mark('wings'),
    say('elian', '旗！我拿到了！教头，这回我是头一个吧？'),
    say('marcus', '旗底下的人呢？'),
    say('elian', '人？哪儿有人……您是说那个草人？教头，那是靶子，又不是真的——'),
    say('marcus', '今天是草人，你笑得出来。明天躺在那儿的是提图斯，你也只把旗带回来？'),
    say('elian', '……我错了。提图斯，过来搭把手，我抬这头，你抬那头。')
);
m.on(
    'checked',
    [active('relay'), not(alive('north')), not(alive('rear')), count('northPost', 2, 'player1'), count('southPost', 2, 'player1')],
    open('oath'),
    mark('relay'),
    buff('@cadets', 'return', '归队', { spdFlat: 2 }),
    say('titus', '艾利安。你刚才抬的那头，是脚。'),
    say('elian', '……难怪你一路都在笑。换过来换过来。'),
    say('marcus', '都回来领誓章。提图斯，饷房的书记还在等你，我答应过你的。')
);
m.side(
    'pay',
    [-4, -3],
    '替家人领一张存根',
    '选任意一队新兵，走到校场左上方的饷房。书记会交给你一张存根，家人以后可以凭它领钱。',
    recruits,
    [
        say('clerk', '你娘不识字？那咱们不写字。四十个月的抚恤，我画四十个格子，每领一个月，拿炭涂黑一格。涂到第四十格，就领完了。'),
        say('titus', '能不能画大一点儿？她眼睛不好，凑近了也看不清。'),
        say('clerk', '……来，换张大纸。你帮我按住这头。')
    ],
    true
);
m.variables({ late: false });
m.on('third_bell', round(15), set('late'));
m.ending(
    'signed',
    [active('oath'), { ...count('line', 6, 'player1'), target: { group: 'cadets' } }],
    'oath',
    '东征前一日，军籍上多了六枚指印。第二天，六家人各得了一张存根。',
    say('severus', '念到名字的，上来按手印。提图斯，A-411。妮娅，A-412。艾利安，A-413。'),
    note('六个人齐声念：「以血印此花。我守奥雷利亚，奥雷利亚不负于我。」念到后半句，提图斯的声音慢了下来。'),
    say('titus', '摄政大人，我有个问题。前半句「我守奥雷利亚」，我们六个人都按了手印。后半句「奥雷利亚不负于我」……这一句，该谁来按？'),
    note('台上静了一下。有人笑出声，书记慌忙去翻页。塞维鲁却伸手，把名册拉回了自己面前。'),
    say('severus', '笑什么。这小伙子比我手底下那帮大臣仔细。来，我替王冠按。你母亲叫什么名字？'),
    say('titus', '米拉。磨坊的米拉。大人，您按重一点儿，印子深些——她眼睛不好，得让她看得清。')
);
m.star('pay', '为家里取回存根', checked('pay'));
m.star('bell', '十四轮内列队', compare('late', false));

export const config = m.finish({ lesson: { actors: ['titus'] }, practice: { actors: ['titus'] }, oath: { zone: true } });
