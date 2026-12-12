import {
    say,
    active,
    checked,
    picked,
    group,
    count,
    owned,
    record,
    round,
    set,
    mark,
    enable,
    open,
    state,
    remove,
    gold,
    heal,
    buff,
    wave,
    squad,
    foe,
    friend,
    disk,
    mission
} from './mission.js';

const m = mission(
    2,
    19,
    {
        placeNames: [
            { q: -3, r: -4, text: '北村' },
            { q: 0, r: 4, text: '南渡口' },
            { q: 6, r: 0, text: '驿站' }
        ],
        cities: [
            [-8, 1, 'crown'],
            [6, 0, 'guard', 0, 48]
        ],
        villages: [
            [-3, -4],
            [0, 4],
            [7, -3, 2],
            [-8, 5]
        ],
        woods: [
            [-5, -3, 2],
            [-1, -5],
            [3, -2],
            [0, 3, 2],
            [-8, 4],
            [8, -6],
            [5, 4]
        ],
        ridges: [
            [3, -6, 2],
            [6, 2],
            [8, -2],
            [2, 6, 2],
            [-4, 6]
        ],
        trenches: [
            [-2, 0],
            [-1, -1],
            [4, 0],
            [5, 1]
        ]
    },
    { name: '东境巡道队', away: 'petraAutonomy', budget: 12, timeout: '峡口已经封闭，粮车被困在山下。' }
);
m.deploy(
    friend('marcus', -7, 0, 'infantry', 1),
    friend('titus', -8, 0),
    friend('nia', -7, 1, 'archer'),
    friend('elian', -6, -2, 'cavalry'),
    friend('rear', -9, 3),
    friend('flank', -8, 3, 'cavalry'),
    friend('cart', -8, 2),
    squad('aulus', 'guard', [-2, 0], 'infantry', 1, 100, 'aulus'),
    foe('flag', -1, -1),
    foe('picket', -1, 0, 'archer'),
    foe('sentry', 4, 0),
    foe('ford', 1, 4, 'cavalry'),
    foe('ridge', 5, 1),
    foe('post', 6, 0, 'archer'),
    foe('runner', 7, -4, 'cavalry')
);
m.team('watch', 'aulus', 'flag', 'picket');
m.team('escort', 'titus', 'nia', 'elian', 'marcus', 'rear', 'flank');
m.variables({ road_mercy: false }, 'campaign');
m.briefing(
    '你随马库斯的前卫押着一车军粮东进，去接济围城的队伍。峡口以西，一队佩特拉巡兵拦住了去路——怪的是，他们穿着佩特拉军服，手里却攥着和王室一模一样的通行文书。同一批粮，两边都说奉了王命。前方几百人等着这车粮下锅，马库斯得先弄清怎么回事，再把粮送过去。',
    '护送粮车过路障、南渡渡口、送进东库。路障可谈可打：想谈，先去北村找磨坊主借通行凭据，再让马库斯出面交涉，且三队巡兵不能减员；想打，击败守路巡兵即可。随后夺下东边驿站，把粮交到东库，并调三队到驿站附近会合。',
    '马库斯和粮车都必须平安抵达，任一失陷即失败；须在 19 轮内送达，否则峡口封闭。一旦伤了巡兵，交涉就再也谈不成，只能硬闯。'
);
m.objective(
    'road',
    '让粮车通过路障',
    '两条路任选其一。谈：先去北村找磨坊主借通行凭据，再让马库斯走到路障前的金圈——前提是三队巡兵一个都没少。打：击败守路的三队巡兵，路障自然让开。一旦伤了巡兵，就只剩打这一条路。',
    [
        [-3, -4],
        [-3, 0]
    ],
    true
);
m.objective(
    'ford',
    '护送粮车到南渡口',
    '点选「粮车」，把它移到南边标出的渡口。粮车无法攻击，先派其他部队赶走渡口旁的敌人。',
    [[0, 4]],
    false,
    true,
    'cart'
);
m.objective('mouth', '占领东边的驿站', '先击退驻军，攻击驿站直到城防耗尽，再让一队人走进城中心。驿站换上红旗就算占领。', [[6, 0]]);
m.objective('deliver', '把粮食送到东库', '让粮车走到驿站右上方的东库交粮。同时，驿站中心两格内要凑满四队人（粮车也算一队），所以还得再调三队过来。', [[7, -1]]);
m.area('valley', disk([6, 0], 2));
m.point('talk', [-3, 0], '马库斯出示路凭', ['marcus'], false);
m.point('ferry', [0, 4], '粮车渡河', ['cart'], false);
m.point('deliver', [7, -1], '交粮', ['cart'], false);
m.on(
    'order',
    [],
    set('road_mercy', false),
    state('@watch', 'canMove'),
    state('@watch', 'canAttack'),
    state('cart', 'canAttack'),
    say('severus', '这是给东征军的粮，有我的签字。沿途关隘，见字放行。'),
    say('elian', '百夫长！前头让人堵死了。佩特拉的巡兵，说咱们抢了他们的粮！'),
    say('marcus', '把我的通行令给他们看了？'),
    say('elian', '看了。对面那个队长也掏出一张——连上头的签名，都跟咱们的一模一样。'),
    say('marcus', '两份命令，同一个签名。这事不对。北村的磨坊主经手了这批粮，先去问她。')
);
m.side(
    'receipt',
    [-3, -4],
    '向磨坊主借通行凭据',
    '派一支随行队伍走到北村。拿到凭据后，只要三队巡兵都还在，就能让马库斯去交涉。',
    null,
    [
        say('widow', '昨天黄旗来，今早红旗来。一模一样的令，一模一样的「奉陛下之命」。我这磨坊就剩个石头轱辘了，各位要不要也装上带走？'),
        say('widow', '收条在墙上钉着，两张，你自己揭。拿去给奥卢斯瞧瞧。顺便问他，欠我两只鸡蛋的钱，打算什么时候结。')
    ],
    true
);
m.on('can_talk', [checked('receipt'), active('road'), group('watch', 'allAlive')], enable('talk'));
m.on(
    'let_pass',
    [picked('talk'), active('road'), group('watch', 'allAlive')],
    set('road_mercy'),
    remove('@watch'),
    gold(6),
    say('aulus', '两只鸡蛋。这老太太，账记得比谁都清。……这字是我写的。'),
    say('marcus', '你写的？'),
    say('aulus', '昨儿我替她押车，押到这儿，上头一道令叫我回去，我当是寻常调防。他们把同一批粮卖了两回！我押的那车，转头又卖给了你们！'),
    say('aulus', '把路让开。百夫长，下回见着管粮的，替我问候他全家。')
);
m.on(
    'too_late',
    [active('road'), group('watch', 'casualty')],
    enable('talk', 'disabled'),
    say('titus', '住手！奥卢斯，你听我说，我们不是来抢粮的——'),
    say('nia', '把手放下，提图斯。他们已经有人倒了。这会儿你说什么，他们都听不进去了。')
);
m.on(
    'survivor',
    [active('road'), group('watch'), record('road_mercy', false)],
    say('nia', '等等——这人还在喘气。是他们的队长！'),
    say('marcus', '把我那匹马牵来，送他回北村。快。'),
    say('nia', '那您呢？'),
    say('marcus', '我有腿，走回去就是。先救他。')
);
m.on(
    'cleared',
    [active('road'), group('watch')],
    open('ford', 'ferry'),
    mark('road'),
    enable('talk', 'disabled'),
    say('titus', '百夫长，旗上的泥我擦干净了。您看这针脚——缝咱们这面旗的铺子，我娘在那儿做过工。刚才那面黄旗，针脚一模一样。')
);
m.on(
    'crossing',
    picked('ferry'),
    open('mouth'),
    mark('ford'),
    heal('cart', 35),
    wave(foe('charge', -5, 6, 'cavalry'), foe('outpost', 6, -2, 'archer')),
    say('nia', '粮车停下！河湾后头还有骑兵！'),
    say('elian', '我去把他们引开。妮娅，看好车——这一车要是丢了，前方几百人就得饿着。')
);
m.on('patrol', round(8), wave(foe('rider_a', 9, -2, 'cavalry'), foe('foot_a', 7, 3)));
m.on(
    'depot',
    [active('mouth'), owned([6, 0])],
    open('deliver', 'deliver'),
    mark('mouth'),
    buff('cart', 'ox', '疾行', { spdFlat: 2 }),
    say('elian', '驿丞给找了两头牛，比我还饿。快赶去东库，趁它们闻见草料味儿还肯走。')
);
m.ending(
    'return',
    [checked('deliver'), count('valley', 4)],
    'deliver',
    '回执连同路上的花销一起送往王都。离开驿站时，提图斯把旗上的泥洗了。',
    say('titus', '百夫长，回执上「敌军」那一栏怎么填？我打听过了，他们跟咱们一样，也从这座驿站领饷。算敌军么？'),
    say('marcus', '写东境巡道队。'),
    say('titus', '可这一栏……只能填个数。'),
    say('marcus', '那就写在格子外面。')
);
m.protect('marcus', '前卫失去指挥。');
m.protect('cart', '粮车失陷。');
m.star('mercy', '巡兵全员在场时交还路凭', record('road_mercy'));
m.star('escort', '六支护卫全部生还', group('escort', 'allAlive'));

export const config = m.finish({ road: { actors: ['marcus'] }, ford: { actors: ['cart'] }, deliver: { actors: ['cart'] } });
