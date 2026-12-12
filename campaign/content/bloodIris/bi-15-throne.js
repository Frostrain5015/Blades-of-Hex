import {
    say,
    note,
    all,
    not,
    active,
    checked,
    picked,
    alive,
    hp,
    moved,
    owned,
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
    gold,
    morale,
    heal,
    buff,
    floor,
    lock,
    wave,
    squad,
    foe,
    friend,
    mission
} from './mission.js';

import { dossierComplete } from './collectibles.js';
import { DEEDS, QUORUM } from './chronicle.js';

// 每次进入终局重新核算前十四关的决定。藏品和星级都不参与裁决。
const m = mission(
    15,
    36,
    {
        placeNames: [
            { q: -2, r: 0, text: '外廷' },
            { q: 4, r: 0, text: '长阶' },
            { q: 8, r: 0, text: '王座厅' },
            { q: -4, r: 5, text: '军饷库' }
        ],
        cities: [
            [-8, 0, 'crown'],
            [-2, 0, 'guard', 1, 55],
            [4, 0, 'guard', 1, 68]
        ],
        villages: [
            [-5, -4],
            [-7, 4],
            [-1, -5, 2],
            [-3, 5, 2],
            [4, -5, 3],
            [2, 4, 3],
            [8, -3, 3],
            [6, 2, 3]
        ],
        woods: [
            [-6, -3],
            [0, -5, 2],
            [-7, 5, 2],
            [0, 5],
            [5, -6],
            [8, -1],
            [-9, 4],
            [4, 5]
        ],
        ridges: [
            [-4, -6],
            [-4, 3],
            [1, -2],
            [1, 2],
            [5, 3],
            [9, -5],
            [-6, 6]
        ],
        trenches: [
            [-4, 0],
            [-3, 1],
            [-1, -1],
            [0, 0],
            [2, -1],
            [2, 0],
            [2, 1],
            [4, -2],
            [3, 2],
            [6, -1],
            [6, 1]
        ],
        roads: [
            [7, 0],
            [8, 0],
            [8, -3],
            [5, -5],
            [1, -4],
            [0, 4]
        ]
    },
    { budget: 36, weather: 'rain', difficulty: 0.8, timeout: '议事钟响，近卫军重新封锁王宫。国王没能走完长阶。' }
);
m.deploy(
    friend('adrian', -8, 0, 'infantry', 2),
    friend('marcus', -7, 0, 'infantry', 3),
    friend('agrius', -7, 1, 'infantry', 3),
    friend('nia', -7, -1, 'archer', 3),
    friend('elian', -5, -3, 'cavalry', 2),
    friend('irene', -8, 2, 'cavalry', 1),
    friend('gunner', -6, 1, 'archer', 2),
    friend('left', -6, -2, 'infantry', 2),
    friend('right', -8, 4, 'infantry', 2),
    friend('flank', -7, 4, 'cavalry', 2),
    friend('second', -6, 2, 'archer', 1),
    foe('front', -4, 0, 'infantry', 2),
    foe('hall', -2, 0, 'infantry', 2),
    foe('clerk', -1, -1, 'archer', 1),
    foe('sentry', -3, 1),
    foe('north', 1, -4, 'cavalry', 2),
    foe('south', -1, 4, 'infantry', 2),
    foe('gold', 0, 0, 'archer', 1),
    foe('bastion', 2, 1, 'mgNest'),
    foe('stair', 2, -1, 'mgNest'),
    foe('centre', 4, 0, 'infantry', 2),
    foe('loyal', 3, 2, 'infantry', 2),
    foe('standard', 4, -2, 'archer', 2),
    foe('bodyguard', 6, -1, 'infantry', 3),
    foe('page', 6, 1, 'infantry', 2),
    foe('watch', 7, -4, 'archer', 1),
    squad('severus', 'guard', [7, 0], 'infantry', 4, 100, 'severus')
);
m.team('staff', 'marcus', 'nia', 'adrian', 'agrius', 'elian', 'irene', 'gunner', 'left', 'right', 'flank', 'second');
m.team('inner', 'bodyguard', 'page', 'standard');
m.variables(
    { ...Object.fromEntries(Object.keys(DEEDS).map(id => [id, false])), crown_weight: 0, published: false, ending: '' },
    'campaign'
);

m.briefing(
    '王宫的大门开了。塞维鲁仍坐在王座旁，手边放着这十五年的账簿。伊蕾妮带来的旧案能揭开先王死去那夜的真相，也会让全城看见马库斯在佩特拉签过的字。公开，还是封存，得由国王自己定。',
    '护送国王攻入外廷、走上台阶；去北边书记处公开旧案，或去南库封存——封存得 20 金和治疗，但放弃庭议；夺长阶两堡；攻击塞维鲁到 10% 逼他交权；最后让国王登上王座。北书房锡盒、南库发饷是可选支线。',
    '国王和马库斯都必须活着，36 轮内完成。召开庭议需至少六项出庭记录且本关公开旧案。欠饷会动摇军心，先去南库领饷。'
);
m.objective(
    'court',
    '护送国王进入外廷',
    '先派部队攻入外廷中心，等它换上红旗，再让阿德里安走到中心右边一格的台阶上。',
    [
        [-2, 0],
        [-1, 0]
    ],
    true
);
m.objective(
    'vote',
    '让国王决定是否公开旧案',
    '派阿德里安去北边的书记处公开案卷，或到南库封存。封存可以得到 20 金和治疗，但会放弃庭议。抵达即生效。',
    [
        [2, -4],
        [-1, 5]
    ]
);
m.objective('stairs', '攻下长阶的两座堡垒', '摧毁台阶上方和下方的两座堡垒，再让部队走进长阶中心，占领这座城。', [
    [2, -1],
    [2, 1],
    [4, 0]
]);
m.objective(
    'seat',
    '迫使塞维鲁交出权力',
    '攻击塞维鲁，直到他只剩 10% 的生命。若军饷还没发，他会动摇军心。你可以先派人去南边领饷。',
    [],
    false,
    true,
    'severus'
);
m.objective('steps', '让阿德里安登上王座', '选中国王，走到塞维鲁身后的金圈。到达后将进入结局，想调查北书房请先去取回锡盒。', [
    [8, 0]
]);
m.on(
    'rain',
    [],
    set('crown_weight', 0),
    set('published', false),
    set('ending', ''),
    lock('severus'),
    floor('severus', 8),
    state('@inner', 'canMove'),
    state('centre', 'canMove'),
    say('severus', '浑身都湿透了。过来，先把披风脱了。'),
    say('adrian', '我还以为，您看见我带兵回来，头一句话会是叫人把我抓起来。'),
    say('severus', '门房呢？怎么连件干衣服都不给你拿？'),
    say('adrian', '他儿子死在佩特拉。你准了他的假。'),
    say('severus', '嗯。那星期一，谁来替他开门？'),
    say('adrian', '塞维鲁，我有话要问你。三年前，我父亲……'),
    say('severus', '又是你父亲！他在的时候，连一扇门该由谁来开，都得问我！'),
    note('塞维鲁把手里的干披风折了两次，搁回椅背上。'),
    say('severus', '等你坐到这儿，就知道我为什么问你了。')
);
for (const id of Object.keys(DEEDS)) m.on('remember_' + id, record(id), add('crown_weight'));
m.on('soldiers', record('surrender_taken'), remove('gold'), gold(10));
m.on('badge', record('varo_spared'), remove('page'), morale('bodyguard', 1));
m.on('east', record('evacuated'), buff('irene', 'rescued', '旧城熟路', { spdFlat: 2 }));
m.side(
    'box',
    [8, -3],
    '查找塞维鲁的锡盒',
    '派一支随行队伍到右上方的北书房，查看锡盒里的申请书。若已集齐另外两件物证，财政官也会来作证。',
    null,
    [say('irene', '这张抚恤申请，退了三回。第四回说来得太晚，过期了。'), say('irene', '火漆都碎成末了，他还用一块小手绢包着。')],
    true
);
m.on(
    'support_arrears',
    [...dossierComplete('arrears'), checked('box')],
    heal('@staff', 25),
    say('treasury', '这编号我认得。A-051，塞维鲁的父亲。欠饷簿上头一户就是他们家。'),
    say('treasury', '我还记得他母亲来领钱，特地给我带了把椅子。她怕我又说站累了，明天再办。'),
    note('财政官查出迟发的军饷应当付息，又从旧库拨出医药费。随行队伍恢复四分之一生命。')
);
m.side(
    'pay',
    [-4, 5],
    '替士兵补发军饷',
    '派人走到左下方的军饷库，领取 14 金并恢复随行队伍的士气。领饷不会替国王做出封存案卷的决定。',
    null,
    [
        gold(14),
        morale('@staff', 3),
        say('nia', '发饷啦！前排的先等等，替后头那几个伤员也领一份！'),
        say('nia', '咦，柜子里连咱们下个月的饷都分好了。每个袋子上都写着名字。')
    ]
);
m.on('turn_n', round(5), wave(foe('scouts', -4, -6, 'cavalry', 2), foe('terrace', 0, -6, 'archer', 1)));
m.on(
    'cross',
    [active('court'), owned([-2, 0]), moved('adrian', [-1, 0])],
    open('vote', 'publish', 'vault'),
    mark('court'),
    weather('clear'),
    gold(12),
    say('irene', '北边的书记处还有十二个抄写员。把旧案交给他们，明早街上就能买到抄本。'),
    say('marcus', '那张写着“无违碍”的文书，也在里头？'),
    say('irene', '在。你签得很用力，底下两张纸上都有你的名字。'),
    say('adrian', '要是我把它们锁进南库，钥匙归谁？'),
    say('irene', '归您。和从前一样，只有一个人知道里面写了什么。')
);
m.point('publish', [2, -4], '国王公开案卷', ['adrian'], false);
m.point('vault', [-1, 5], '国王封存案卷', ['adrian'], false);
m.on(
    'open_records',
    picked('publish'),
    enable('vault', 'disabled'),
    set('published'),
    open('stairs'),
    mark('vote'),
    remove('loyal'),
    morale('@inner', 1),
    wave(foe('burners', 4, -5, 'cavalry', 2), foe('block', 5, -4, 'infantry', 2)),
    say('adrian', '让他们抄吧。从我在猎宫说的那些话开始。'),
    say('irene', '连那句“我听见了”也要？'),
    say('adrian', '那句写大些。让孩子的家里人一眼就能看见。'),
    say('irene', '有人放下旗了！当心，书房外面又来了两队人！')
);
m.on(
    'seal_records',
    picked('vault'),
    enable('publish', 'disabled'),
    open('stairs'),
    mark('vote'),
    gold(20),
    heal('@staff', 30),
    say('adrian', '先封存。等打完这一仗，我会亲自听他们讲。伊蕾妮，我保证。'),
    say('irene', '老师当年也叫我先收好，等他回来。后来我去找他，只找着一扇烧黑的门。'),
    say('adrian', '我会回来的。'),
    say('irene', '那您可得记住，今天是哪一天。南库还有二十金，拿上吧。')
);
m.on(
    'return',
    round(13),
    wave(foe('east_foot', 8, 2, 'infantry', 2), foe('east_horse', 7, 3, 'cavalry', 2), foe('north_bow', 9, -5, 'archer', 2))
);
m.on(
    'hall',
    [active('stairs'), not(alive('bastion')), not(alive('stair')), owned([4, 0])],
    lock('severus', false),
    state('severus', 'canMove'),
    state('@inner', 'canMove', true),
    buff('severus', 'chair', '摄政十五年', { hpFlat: 180, defPct: 12 }),
    heal('severus', 100),
    open('seat'),
    mark('stairs'),
    say('agrius', '那晚我赶回寝宫，医官还在门口，手里端着给先王的药。谁不许他进去？'),
    say('severus', '我。'),
    say('adrian', '你告诉我，是医官来晚了。'),
    say('severus', '他来过两次。第二回药都凉了，我叫他拿回去热一热。'),
    say('adrian', '所以他又走了？'),
    say('severus', '嗯。'),
    say('adrian', '那时候父亲还醒着。他叫我去搬把椅子，说你站了一天，腰该疼了。'),
    say('severus', '别说了。'),
    say('adrian', '你叫医官等到什么时候？'),
    say('severus', '等他死！行了吗？十五年里，他哪一回犯了错，最后留在这儿收拾的人不是我？他凭什么写一行字，就把我赶走！'),
    note('台阶边的椅子翻倒了。塞维鲁弯腰去扶，第一次没扶起来。'),
    say('severus', '他还记得我的腰啊。')
);
m.on(
    'wages',
    [active('seat'), hp('severus', 70), not(checked('pay'))],
    morale('@staff', 1),
    say('severus', '士兵们！问问你们的国王，哪天发饷？要是他答不上来，今晚回去，你们拿什么给孩子买面包？'),
    note('前排士兵开始动摇。派人去西南的军饷库，就能补发军饷。')
);
m.on(
    'final_guard',
    [active('seat'), hp('severus', 40)],
    wave(foe('last_guard', 9, -1, 'infantry', 3), foe('last_watch', 6, 2, 'archer', 2)),
    say('adrian', '父亲下葬那天夜里，你在我床头哭。我怕你难为情，整夜都装睡。'),
    say('severus', '我知道。你小时候一装睡，就把两个拳头攥得紧紧的。'),
    note('阿德里安低头看了一眼自己的手。'),
    say('severus', '我那天真想叫醒你。屋子里除了你，再没一个人知道他年轻的时候有多爱笑。')
);
m.on(
    'last_word',
    [active('seat'), hp('severus', 10)],
    lock('severus'),
    open('steps', 'throne'),
    mark('seat'),
    say('severus', '马库斯，你肯替他作证？他把旧案翻开，你签过的那些字，一张也跑不了。'),
    say('marcus', '我知道。书记，劳驾你往旁边挪一挪。'),
    note('书记把笔递给他。马库斯在证人坐的那把窄凳上坐下，把笔递了回去。'),
    say('marcus', '你来写。我说。从佩特拉那扇门说起。')
);
m.point('throne', [8, 0], '国王登阶', ['adrian'], false);
const mandate = all(record('published'), record('crown_weight', QUORUM, '>='));
m.ending(
    'council',
    [picked('throne'), mandate],
    'steps',
    '结局 · 让王冠承担重量。星期一，宫门开了。头一个来领钱的是推着空车的女人，她也带了自己的笔。',
    set('ending', 'council'),
    say('adrian', '开庭吧。第一件事，国库补发四十个月的抚恤。凭据烧了的，请街坊来作证。'),
    say('irene', '摄政到哪一天结束？'),
    say('adrian', '我成年的那天。将来我要是反悔，你就站在这儿，当着大家的面，把今天这段话念给我听。'),
    say('marcus', '还有瓦罗。A-091。'),
    say('adrian', '把誓章送到他家去。他在门前做过什么、说过什么，都照实写。你也一样，马库斯。'),
    say('marcus', '好。'),
    note('书记翻开新兵名册。提图斯的名字旁边有两个指印：一个归他，一个归塞维鲁。'),
    say('adrian', '怎么这儿按了两次？'),
    say('marcus', '这小子说，誓词有两句。第一句他按了；第二句，得找个能替王冠算数的人来按。'),
    say('adrian', '「奥雷利亚不负于我。」'),
    note('阿德里安把拇指按进印泥，压在那两个旧指印旁边。'),
    say('adrian', '够深吗？'),
    say('marcus', '够了。磨坊的米拉眼睛不好。这个印，她也能看得清。')
);
m.ending(
    'threshold',
    [picked('throne'), not(mandate)],
    'steps',
    '结局 · 门前。王座空了一夜。天亮时，门外排起长队。每个人都想知道自己的那一页还在不在。',
    set('ending', 'threshold'),
    say('adrian', '停止搜捕。先把阵亡的人一个个点过名，再把誓章送回去。'),
    say('irene', '外头有位太太，连她儿子的名字都查不到。她说，就刻在佩特拉的门板上。'),
    say('adrian', '请她星期一再来吧。等书记把名册理好，我亲自见她。'),
    say('marcus', '她说，她来过六个星期一了。'),
    note('国王在最后一级台阶上坐下。门外传来车轮声，那女人正费力地把一辆空车掉过头去。'),
    say('adrian', '等等！太太，您等一等！'),
    note('那辆车停了一下。阿德里安跑下台阶，手里还攥着那张空白的纸。')
);
m.protect('marcus', '王座厅的证人没能出庭。');
m.protect('adrian', '国王倒在亲政之前。');
m.star('publish', '将旧案交给抄写员', record('published'));
m.star('pay', '补发欠饷', checked('pay'));

export const config = m.finish({ court: { actors: ['adrian'] }, vote: { actors: ['adrian'] }, steps: { actors: ['adrian'] } });
