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
        placeNames: [
            { q: -7, r: 0, text: '西城' },
            { q: -1, r: -3, text: '北桥' },
            { q: -4, r: 3, text: '南滩' }
        ],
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
m.briefing(
    '阿德里安决定回王都，当面追问摄政。渡口聚着两支没有归属的东境队伍：北岸的人要知道卡托究竟犯了什么罪，南岸的家属只想知道，拖了三年的抚恤还有谁肯认账。国王得先听他们说完，才有人肯跟他过河。',
    '护送国王去北岸公开遗诏抄本，或去南岸签收家属联署——至少一处，两处都可；再渡河向西，北桥或南滩选一；攻下西城、集结五队；最后让国王去集结台点名。',
    '保护国王和马库斯，24 轮内完成。黄旗队伍中立：满足请求并击败附近紫旗卫兵，他们就加入。每岸的承诺独立生效。第 12 轮有援军。'
);
m.objective(
    'council',
    '让国王听取渡口的请求',
    '选中阿德里安，走到北岸公开先王的遗诏，或去南岸签收家属的请愿书。到达一处就能过河，也可以再去另一处。',
    [
        [4, -4],
        [1, 5]
    ],
    true
);
m.objective('cross', '护送国王渡河', '让阿德里安走到北桥或南边浅滩的西端。选定一条路，另一条路就会关闭。追兵会从身后赶来。', [
    [-1, -3],
    [-4, 3]
]);
m.objective('host', '在西城集结五支队伍', '攻入西城中心，换上红旗。把至少五支己方队伍调到城中心两格以内，新加入的队伍也算在内。', [
    [-7, 0]
]);
m.objective('assembly', '让国王去集结台点名', '选中阿德里安，走到西城左边的集结台。他会亲自宣读阵亡者名单，本关随即结束。', [
    [-9, 1]
]);
m.on(
    'ford',
    [],
    set('levy', false),
    set('witness_public', false),
    say('adrian', '伊蕾妮，劳烦你把先王的遗诏念给大家听。'),
    say('porter', '谁要听那个！您把手伸出来！'),
    say('irene', '别推他！老人家，您要干什么？'),
    say('porter', '这张是我爹的阵亡通知。收了我的文书，就得在这儿按手印。头一年来，他们说丢了；第二年，说压根儿没见过我！'),
    say('adrian', '给我。两张都给我，您留一张。'),
    say('titus', '百夫长，我想留在渡口。'),
    say('marcus', '昨天还求我带你进王都。怎么，怕了？'),
    say('titus', '怕。我怕哪天我娘也走这么远的路，到了这儿，连个替她填名字的人都找不着。'),
    say('marcus', '……那就留下。把我的行军桌搬去。左边那条腿短，底下记得垫块石头。')
);
m.support('hand', wave(friend('messenger', 8, -2, 'cavalry', 2)));
m.on(
    'north_door',
    [record('sealed'), record('night_north')],
    buff('north', 'night', '换更', { defPct: 15 }),
    say('aulus', '伊蕾妮，你还叫得出这两个门卫的名字吗？三年前你从北门把他们调走，回去以后，满城的人都骂他们临阵脱逃。'),
    say('irene', '让他们到我跟前来。那道命令是我传的。今天，我当着大家的面，再念一遍。')
);
m.on(
    'south_door',
    [record('sealed'), record('night_north', false)],
    heal('south', 20),
    say('captain', '伊蕾妮！是我啊！当年你从南门底下把我拖出来，差点叫我把你那条胳膊拽脱了。'),
    say('irene', '天哪，你都能走了！那个帮我抬门的孩子呢？'),
    say('captain', '做了医官了。上个月回来看我，嫌我走得太多！')
);
m.on(
    'account',
    record('road_mercy', false),
    say('aulus', '马库斯，北村的医官把我捡回去，养了我半个月。我把那两个鸡蛋的钱还了。咱俩的账，过了河再算。')
);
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
        id === 'north' ? '争取北岸队伍加入' : '争取南岸队伍加入',
        id === 'north'
            ? '让阿德里安去北岸公开遗诏，再击败北桥旁的紫旗卫兵。只要北岸的奥卢斯还活着，他就会带队投奔你。'
            : '让阿德里安去南岸签收请愿书，再击败浅滩旁的紫旗卫兵。保护南岸的守备队长，他会带队加入你。',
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
            ? say('aulus', '卡托当年带走的，是先王的遗诏？我骂了他三年，骂他偷了国玺！快，把这张纸贴到桥头去。')
            : say('adrian', '我签。大娘，您别跪！您儿子活着回来是好事，谁也不许叫您把领过的钱退回去。')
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
    say('nia', '身后有追兵！陛下，快上马！北边能过桥，南边的水也浅，您指条路吧。')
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
    say('adrian', '……最后一位，南岸磨坊的尤里安。这回，念全了吗？'),
    note('人群里举起一只手。接着又一只。书记把诏书翻到背面，匆忙画起格子。'),
    say('adrian', '刚才在河边，我还想快些念完，省得天黑了看不清字。'),
    say('marcus', '天黑了，可以点灯。'),
    say('adrian', '嗯。前面那位大娘，您的腰不好，坐着说。您儿子叫什么？')
);
m.protect('adrian', '王旗倒在渡口。');
m.protect('marcus', '马库斯未能抵达集结地。');
m.star('allies', '两位队长都加入王军', compare('allies', 2));
m.star('agrius', '阿格里乌斯生还', alive('agrius'));

export const config = m.finish({
    council: { actors: ['adrian'] },
    cross: { actors: ['adrian'] },
    assembly: { actors: ['adrian'] },
    north: { actors: ['adrian'] },
    south: { actors: ['adrian'] }
});
