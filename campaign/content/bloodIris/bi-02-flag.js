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
m.objective(
    'road',
    '让巡道队撤开',
    '去北村取路凭，再派马库斯去路障前交涉。也可以直接打垮三队巡兵。',
    [
        [-3, -4],
        [-3, 0]
    ],
    true
);
m.objective('ford', '粮车过南渡口', '把标作粮车的步队送到南岸。它无法攻击，需要护送。', [[0, 4]], false, true, 'cart');
m.objective('mouth', '夺取峡口驿站', '占领东方的城。沿途保住马库斯和粮车。', [[6, 0]]);
m.objective('deliver', '粮车到东库，四队入峡', '粮车进东库，另外三队进入驿站周围两格。', [[7, -1]]);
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
    say('severus', '把粮交到峡口。过村照价付钱。有人挡道，先问他领的是谁的饷。'),
    say('elian', '路障上也有面鸢尾旗。泥糊住左上角了，我认不出是哪边。'),
    say('marcus', '去北村借路凭，或强行清路。粮车先往南靠，十九轮内进峡。')
);
m.side(
    'receipt',
    [-3, -4],
    '北村借路凭',
    null,
    [enable('talk'), say('widow', '上个月他们从我这儿买过粮。你给奥卢斯看看背面，问他，他赊的两个鸡蛋算在哪一军头上。')],
    true
);
m.on(
    'let_pass',
    [picked('talk'), active('road'), group('watch', 'allAlive')],
    set('road_mercy'),
    remove('@watch'),
    gold(6),
    say('aulus', '我封路是为了让车走完。还差最后一辆。鸡蛋的钱你先替我还上，行吗？')
);
m.on(
    'too_late',
    [active('road'), group('watch', 'casualty')],
    enable('talk', 'disabled'),
    say('titus', '有人把伤员拖到路边去了。现在举路凭，他们也不会认了。')
);
m.on(
    'survivor',
    [active('road'), group('watch'), record('road_mercy', false)],
    say('nia', '那个领头的还有气。'),
    say('marcus', '把他交给北村。医官的车给他腾个位置。')
);
m.on(
    'cleared',
    [active('road'), group('watch')],
    open('ford', 'ferry'),
    mark('road'),
    enable('talk', 'disabled'),
    say('titus', '我刚摸到旗角了。和我们的一样大，缝边的针脚也一样。')
);
m.on(
    'crossing',
    picked('ferry'),
    open('mouth'),
    mark('ford'),
    heal('cart', 35),
    wave(foe('charge', -5, 6, 'cavalry'), foe('outpost', 6, -2, 'archer')),
    say('nia', '南岸又来了骑队！我留下护车，你们去夺东边的城。')
);
m.on('patrol', round(8), wave(foe('rider_a', 9, -2, 'cavalry'), foe('foot_a', 7, 3)));
m.on(
    'depot',
    [active('mouth'), owned([6, 0])],
    open('deliver', 'deliver'),
    mark('mouth'),
    buff('cart', 'ox', '换牛', { spdFlat: 2 }),
    say('elian', '驿丞留下两头牛。粮车加快了，谁把它送去东北的仓门？')
);
m.ending(
    'return',
    [checked('deliver'), count('valley', 4)],
    'deliver',
    '回执连同路上的花销一起送往王都。离开驿站时，提图斯把旗上的泥洗了。',
    say('titus', '百夫长，敌军那栏怎么填？我只知道他们也从这座驿站领饷。'),
    say('marcus', '写东境巡道队。'),
    say('titus', '这儿只能填个数。'),
    say('marcus', '那就写在格子外面。')
);
m.protect('marcus', '前卫失去指挥。');
m.protect('cart', '粮车失陷。');
m.star('mercy', '巡兵全员在场时交还路凭', record('road_mercy'));
m.star('escort', '六支护卫全部生还', group('escort', 'allAlive'));

export const config = m.finish();
