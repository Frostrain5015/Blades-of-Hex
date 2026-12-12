import {
    say,
    note,
    either,
    not,
    active,
    checked,
    picked,
    alive,
    dead,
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
    join,
    gold,
    morale,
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
    11,
    24,
    {
        cities: [
            [8, 0, 'crown'],
            [-7, 0, 'guard', 1, 62]
        ],
        villages: [
            [5, -4],
            [1, 5],
            [-2, -4, 2],
            [-5, 4, 2],
            [-8, 4, 2],
            [6, 2]
        ],
        water: [
            [-3, 6],
            [-3, 7],
            [-2, 5],
            [-1, 2],
            [-1, 1],
            [0, 0],
            [0, -1],
            [1, -2],
            [2, -5],
            [3, -6],
            [3, -7]
        ],
        woods: [
            [-5, -4, 2],
            [6, -5],
            [8, -3, 2],
            [4, 4, 2],
            [-6, 4],
            [-1, -6],
            [-10, 5]
        ],
        ridges: [
            [-3, 0],
            [2, 1],
            [-6, 2],
            [1, 6],
            [8, -6],
            [-2, -6]
        ],
        trenches: [
            [2, -3],
            [0, -3],
            [-1, 3],
            [-3, 3],
            [-5, 0]
        ]
    },
    { budget: 24, locals: '东境未归籍者', timeout: '渡船收缆，紫旗援军切断了通往集结地的路。' }
);
m.deploy(
    friend('adrian', 8, 0),
    friend('marcus', 7, 0, 'infantry', 2),
    friend('agrius', 7, 1, 'infantry', 2),
    friend('nia', 7, -1, 'archer', 2),
    friend('elian', 6, -1, 'cavalry', 1),
    friend('escort', 5, 3, 'infantry', 1),
    friend('foot', 6, 0),
    friend('titus', 6, 2, 'infantry', 1),
    friend('cav', 7, -3, 'cavalry', 1),
    squad('north', 'locals', [3, -4], 'infantry', 2, 80, 'aulus'),
    squad('south', 'locals', [0, 5], 'archer', 2, 80, 'captain'),
    foe('west', -7, 0, 'infantry', 1),
    foe('watch', -5, 0, 'archer', 1),
    foe('bank', -3, 3, 'infantry', 1),
    foe('raid', 0, -3, 'cavalry', 1),
    foe('garrison', -5, -1),
    foe('guard_s', -1, 3),
    foe('guard_n', 2, -3),
    foe('scout', -5, 4, 'cavalry')
);
m.variables(
    {
        witness_public: false,
        levy: false,
        road_mercy: false,
        claims_paid: false,
        honest_report: false,
        sealed: false,
        night_north: false
    },
    'campaign'
);
m.variables({ allies: 0 });
m.area('host', disk([-7, 0], 2));
m.objective(
    'council',
    '国王亲赴一岸听证',
    '北岸要公开旧案，南岸要核对抚恤。可走两岸。只要见过一处，便能去渡口。',
    [
        [4, -4],
        [1, 5]
    ],
    true
);
m.objective('cross', '护王渡河', '阿德里安到北桥或南滩西端。每过一处，追兵从身后赶到。', [
    [-1, -3],
    [-4, 3]
]);
m.objective('host', '夺下西城，集结五队', '夺城后，至少五支红旗部队在西城两格内。', [[-7, 0]]);
m.objective('assembly', '请国王到集结台', '阿德里安亲赴城西，念出阵亡者名单。', [[-9, 1]]);
m.on(
    'ford',
    [],
    set('levy', false),
    set('witness_public', false),
    say('adrian', '伊蕾妮，替我把诏书念给他们听。'),
    say('irene', '他们要先看您的手。'),
    say('porter', '大人按个印。我爹的抚恤，请了三年，今天若再不成，我总得知道欠账的是谁。'),
    say('titus', '百夫长，我想留在渡口。'),
    say('marcus', '想清楚了？离队以后，我们未必再回来。'),
    say('titus', '我娘教我认过账。总得有人留着给他们算。')
);
m.support('hand', wave(friend('messenger', 8, -2, 'cavalry', 2)));
m.on(
    'north_door',
    [record('sealed'), record('night_north')],
    buff('north', 'night', '换更', { defPct: 15 }),
    say('aulus', '我身后这两个，都是三年前被伊蕾妮点名调走的门卫。你慢慢念。他们等了三年。')
);
m.on(
    'south_door',
    [record('sealed'), record('night_north', false)],
    heal('south', 20),
    say('captain', '南门抬出来的人里有我。那天救我的孩子跟着医官学了三年，现在轮到他来给我换药了。')
);
m.on('account', record('road_mercy', false), say('aulus', '北村的医官救了我。那两个鸡蛋的钱，我回去还了。咱们的账等渡完河再算。'));
m.on('receipts', record('claims_paid'), gold(10));
m.on('rations', record('road_mercy'), buff('adrian', 'pass', '驿道通行', { spdFlat: 2 }));
m.on('press', record('honest_report'), morale('raid', 1), morale('guard_n', 1));
for (const [id, pos, unit] of [
    ['north', [4, -4], 'guard_n'],
    ['south', [1, 5], 'guard_s']
]) {
    const north = id === 'north';
    m.point(id, pos, north ? '国王公开抄本' : '国王签收联署', ['adrian'], true, !north);
    m.objective(
        id,
        north ? '北岸公开遗诏' : '南岸核对抚恤',
        '国王到场，击退该岸桥头的紫旗卫兵便可收编。',
        [pos],
        true,
        false,
        unit
    );
    m.on(
        'visit_' + id,
        picked(id),
        set(north ? 'witness_public' : 'levy'),
        north
            ? say('aulus', '把抄本贴这儿。也让人看看，卡托带走了什么，又留下了多少人。')
            : say('adrian', '我签。还有一件事。活着回来的人，家里领过的钱，别叫他们退。')
    );
    m.on(
        'join_' + id,
        [checked(id), not(alive(unit)), alive(id)],
        join(id),
        state(id, 'canAct', true),
        heal(id, 40),
        add('allies'),
        mark(id),
        say(north ? 'aulus' : 'captain', north ? '我过桥。先说好，佩特拉的账，等我们回来再算。' : '船给你们用，我跟着上岸。')
    );
    m.on('lost_' + id, [dead(id), active(id)], mark(id, 'failed'));
}
m.on(
    'passage',
    either(checked('north'), checked('south')),
    open('cross', 'bridge', 'ford'),
    mark('council'),
    wave(foe('pursuit', 9, -3, 'cavalry', 1), foe('pursuit_2', 6, 3, 'infantry', 1)),
    say('nia', '紫旗抄过来了。北桥快，南滩有我们的人。您来选。')
);
for (const [id, pos, other, flank] of [
    ['bridge', [-1, -3], 'ford', [1, -6]],
    ['ford', [-4, 3], 'bridge', [-4, 6]]
]) {
    m.point(id, pos, '国王过河', ['adrian'], false);
    m.on(
        'west_' + id,
        picked(id),
        enable(other, 'disabled'),
        open('host'),
        mark('cross'),
        wave(foe('cut_' + id, ...flank, 'infantry', 2), foe('chase_' + id, 4, 0, 'cavalry', 2)),
        gold(12),
        say('agrius', '我去断后。给陛下留几个人，西城还没松口。')
    );
}
m.on('relief', round(12), wave(foe('march', -8, 4, 'cavalry', 1), foe('reserve', -6, -2, 'archer', 1)));
m.point('end', [-9, 1], '国王点名', ['adrian'], false);
m.on('arrive', [active('host'), owned([-7, 0]), count('host', 5)], open('assembly', 'end'), mark('host'));
m.ending(
    'two_flags',
    picked('end'),
    'assembly',
    '黄旗下的人把旗角拆了下来，缝上红旗。十七里外，瓦罗在城头看见了他们。',
    say('adrian', '还有没念到的吗？'),
    note('队伍末尾有个人举起手。又一个。再一个。书记把诏书翻过来，在背面画起了格子。'),
    say('marcus', '这回先留几张空纸。')
);
m.protect('adrian', '王旗倒在渡口。');
m.protect('marcus', '马库斯未能抵达集结地。');
m.star('allies', '两位队长都加入王军', compare('allies', 2));
m.star('agrius', '阿格里乌斯生还', alive('agrius'));

export const config = m.finish();
