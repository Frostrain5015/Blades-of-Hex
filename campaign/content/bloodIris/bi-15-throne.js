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

m.objective(
    'court',
    '护送国王通过外廷',
    '夺取西侧外廷，再把国王带上厅前台阶。国王和马库斯必须存活。',
    [
        [-2, 0],
        [-1, 0]
    ],
    true
);
m.objective('vote', '决定如何处置旧案', '北边交给书记公开，南边交给王室封存。由阿德里安亲行，选择生效后不可更改。', [
    [2, -4],
    [-1, 5]
]);
m.objective('stairs', '夺下长阶与两座侧堡', '拆除长阶两侧工事，占领第二座城。留意后方的旧部。', [
    [2, -1],
    [2, 1],
    [4, 0]
]);
m.objective('seat', '在王座前击败塞维鲁', '压到一成生命。摄政会以欠饷动摇前卫，并在最后召来内廷守军。', [], false, true, 'severus');
m.objective('steps', '由国王走完最后几步', '阿德里安到御座后的亮格。还要查书房的话，现在是最后的机会。', [[8, 0]]);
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
    say('severus', '你进门时，门房有没有照旧替你把披风挂起来？'),
    say('adrian', '他不在。'),
    say('severus', '他儿子在佩特拉死了。我准了他的假。星期一谁来替他，你知道吗？'),
    say('adrian', '你想问我会不会治国。'),
    say('severus', '我问你星期一谁来开门。'),
    note('三十六轮内穿过外廷、长阶和王座厅。西营可征募。王旗已进城，留心两翼和身后。')
);
for (const id of Object.keys(DEEDS)) m.on('remember_' + id, record(id), add('crown_weight'));
m.on('soldiers', record('surrender_taken'), remove('gold'), gold(10));
m.on('badge', record('varo_spared'), remove('page'), morale('bodyguard', 1));
m.on('east', record('evacuated'), buff('irene', 'rescued', '旧城熟路', { spdFlat: 2 }));
m.side('box', [8, -3], '北书房查锡盒', null, [say('irene', '这只盒子里有张旧申请。被退了三回，他却一直留着。')], true);
m.on(
    'support_arrears',
    [...dossierComplete('arrears'), checked('box')],
    heal('@staff', 25),
    say('treasury', 'A-051，塞维鲁的父亲。第一笔逾期的是这一户。卷里有一条旧例，迟付的饷要加付利息。'),
    note('财政官拨出旧库的医药款。随行队伍恢复四分之一生命。')
);
m.side('pay', [-4, 5], '南库发还欠饷', null, [
    gold(14),
    morale('@staff', 3),
    say('nia', '柜上连咱们下个月的饷都分好了。换了旗，拿钱的还是这些人。')
]);
m.on('turn_n', round(5), wave(foe('scouts', -4, -6, 'cavalry', 2), foe('terrace', 0, -6, 'archer', 1)));
m.on(
    'cross',
    [active('court'), owned([-2, 0]), moved('adrian', [-1, 0])],
    open('vote', 'publish', 'vault'),
    mark('court'),
    weather('clear'),
    gold(12),
    say('irene', '北边有十二个抄写员。现在开门，明早全城都能看见诏书，也会看见东征军签过哪些字。'),
    say('marcus', '那张“无违碍”，上面有我的名字。'),
    say('adrian', '南库呢？'),
    say('irene', '锁进南库，钥匙只交给您。')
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
    say('adrian', '每人抄一份。先抄有我签字的。'),
    say('irene', '阶下有人放下旗了。书房外又来了两队！')
);
m.on(
    'seal_records',
    picked('vault'),
    enable('publish', 'disabled'),
    open('stairs'),
    mark('vote'),
    gold(20),
    heal('@staff', 30),
    say('adrian', '先封存。打完这仗，我会亲自听他们讲。'),
    say('irene', '这是第三位叫我“先封存”的大人。南库还有二十金，您带上。')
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
    say('agrius', '先王还活着，你就让人写好了丧报。那晚我再回去，医官在门外哭。'),
    say('severus', '他要进去。我让他等。'),
    say('adrian', '等到什么时候？'),
    say('severus', '等你父亲咽了气。诏书上要免我的相。十五年的事，他用一行字就能抹掉。')
);
m.on(
    'wages',
    [active('seat'), hp('severus', 70), not(checked('pay'))],
    morale('@staff', 1),
    say('severus', '跟你们进来的那位国王，连发饷日都得问我。各位，想一想家里还有几天的粮。'),
    note('前卫士气下降。南库仍可补发军饷。')
);
m.on(
    'final_guard',
    [active('seat'), hp('severus', 40)],
    wave(foe('last_guard', 9, -1, 'infantry', 3), foe('last_watch', 6, 2, 'archer', 2)),
    say('adrian', '我父亲死后，你替他哭了整整一夜。'),
    say('severus', '我很想念他。那一夜是真的。')
);
m.on(
    'last_word',
    [active('seat'), hp('severus', 10)],
    lock('severus'),
    open('steps', 'throne'),
    mark('seat'),
    say('severus', '你可以杀了我。但你能杀掉我说过的每一句话吗？'),
    note('书记把笔递给马库斯。他将笔放回桌上，转了一下笔杆，把笔尖朝向书记。'),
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
    say('adrian', '把王室账簿搬下来。抚恤从国库付，四十个月。凭据烧掉的，由邻人作证。'),
    say('irene', '摄政的期限呢？'),
    say('adrian', '成年当日终止。我要是想改，就得在这里当众念出今天的记录。'),
    say('marcus', '还有一个名字。A-091。'),
    say('adrian', '把章交给他的家人。门前的事，一字不删。'),
    note('阿德里安走完最后一级。书记摊开军籍。少年在一排暗红的指印旁按下了自己的拇指。'),
    say('adrian', '上一回有人替我按了。这一回我自己来。')
);
m.ending(
    'threshold',
    [picked('throne'), not(mandate)],
    'steps',
    '结局 · 门前。王座空了一夜。天亮时，门外排起长队。每个人都想知道自己的那一页还在不在。',
    set('ending', 'threshold'),
    say('adrian', '停止搜捕。先点死者的名字，把誓章送回去。'),
    say('irene', '有一户拿不出凭据。佩特拉的门板给烧了。'),
    note('国王在最后一级坐下来。马库斯蹲在下面，在膝头铺平了一张纸。'),
    say('adrian', '先登记。星期一请他们再来。'),
    say('marcus', '他们今天已经来了。')
);
m.protect('marcus', '王座厅的证人没能出庭。');
m.protect('adrian', '国王倒在亲政之前。');
m.star('publish', '将旧案交给抄写员', record('published'));
m.star('pay', '补发欠饷', checked('pay'));

export const config = m.finish();
