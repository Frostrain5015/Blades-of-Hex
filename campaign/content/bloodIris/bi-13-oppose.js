import {
    say,
    note,
    tile,
    either,
    not,
    status,
    active,
    picked,
    dead,
    hp,
    hit,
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
    gold,
    morale,
    heal,
    buff,
    floor,
    lock,
    fail,
    wave,
    squad,
    friend,
    disk,
    mission
} from './mission.js';

// 保留外门地貌、两支工兵、前堡和十九格城郭。守方这次会兑现秋操的迂回。
const m = mission(13, 32, {}, { enemy: 'regency', budget: 32, difficulty: 0.78, timeout: '王都集结完毕，外城再度封闭。' });
const NORTH_TOWER = tile([1, -6]),
    SOUTH_TOWER = tile([-6, 6]);
const FORWARD_CITY = tile([-2, 0]),
    CAPITAL_GATE = tile([6, 0]);
m.config.board = {
    layout: 'borderless',
    radius: 4,
    cities: [
        // 王都外郭是十九格大型城市；攻击任一城郭格都会削减同一城防血池。
        { q: CAPITAL_GATE.q, r: CAPITAL_GATE.r, radius: 2, districtId: 13, camp: 'regency' },
        // 中央镇堡是紫军前线补给点；夺取后成为红军可招募的中场基地。
        { q: FORWARD_CITY.q, r: FORWARD_CITY.r, radius: 0, districtId: 11, camp: 'regency', hpPct: 70 },
        { q: -9, r: 0, radius: 0, districtId: 12, camp: 'crown' }
    ],
    surface: [],
    terrain: [
        // 北缘石灰岩脊：连成一片的高地托起北侧塔，不做零散“椒盐式”装饰。
        { q: -5, r: -7, type: 'mountain' },
        { q: -4, r: -7, type: 'mountain' },
        { q: -3, r: -7, type: 'mountain' },
        { q: -2, r: -7, type: 'mountain' },
        { q: -1, r: -7, type: 'mountain' },
        { q: 0, r: -7, type: 'mountain' },
        { q: 1, r: -7, type: 'mountain' },
        { q: 2, r: -7, type: 'mountain' },
        { q: 3, r: -7, type: 'mountain' },
        { q: 4, r: -7, type: 'mountain' },
        { q: 5, r: -7, type: 'mountain' },
        { q: 6, r: -7, type: 'mountain' },
        { q: 7, r: -7, type: 'mountain' },
        { q: 8, r: -7, type: 'mountain' },
        { q: 9, r: -7, type: 'mountain' },
        { q: 10, r: -7, type: 'mountain' },
        { q: -2, r: -6, type: 'mountain' },
        { q: -1, r: -6, type: 'mountain' },
        { q: 0, r: -6, type: 'mountain' },
        { q: 2, r: -6, type: 'mountain' },
        { q: 3, r: -6, type: 'mountain' },

        // 南缘猎苑与果林：用连续林带围合南塔路线，同时留下两格宽的炮车通道。
        { q: -10, r: 7, type: 'forest' },
        { q: -9, r: 7, type: 'forest' },
        { q: -8, r: 7, type: 'forest' },
        { q: -7, r: 7, type: 'forest' },
        { q: -6, r: 7, type: 'forest' },
        { q: -5, r: 7, type: 'forest' },
        { q: -4, r: 7, type: 'forest' },
        { q: -3, r: 7, type: 'forest' },
        { q: -2, r: 7, type: 'forest' },
        { q: -1, r: 7, type: 'forest' },
        { q: 0, r: 7, type: 'forest' },
        { q: 1, r: 7, type: 'forest' },
        { q: 2, r: 7, type: 'forest' },
        { q: 3, r: 7, type: 'forest' },
        { q: 4, r: 7, type: 'forest' },
        { q: -9, r: 6, type: 'forest' },
        { q: -8, r: 6, type: 'forest' },
        { q: -7, r: 6, type: 'forest' },
        { q: -5, r: 6, type: 'forest' },
        { q: -4, r: 6, type: 'forest' },
        { q: -3, r: 6, type: 'forest' },

        // 西部集结地与中央农庄形成三个成片视觉区，模拟《帝国时代2》手工编辑地图。
        { q: -11, r: 3, type: 'forest' },
        { q: -10, r: 3, type: 'forest' },
        { q: -11, r: 4, type: 'forest' },
        { q: -10, r: 4, type: 'forest' },
        { q: -9, r: 4, type: 'forest' },
        { q: -8, r: 4, type: 'forest' },
        { q: -6, r: -4, type: 'forest' },
        { q: -5, r: -4, type: 'forest' },
        { q: -4, r: -4, type: 'forest' },
        { q: -5, r: -3, type: 'forest' },
        { q: -4, r: -3, type: 'forest' },
        { q: -2, r: 2, type: 'forest' },
        { q: -1, r: 2, type: 'forest' },
        { q: -2, r: 3, type: 'forest' },
        { q: -1, r: 3, type: 'forest' },
        { q: 0, r: 3, type: 'forest' },
        // 王都外侧两片御苑残林，给东部增援入口提供视觉边界与伏兵背景。
        { q: 8, r: -5, type: 'forest' },
        { q: 9, r: -5, type: 'forest' },
        { q: 10, r: -5, type: 'forest' },
        { q: 8, r: -4, type: 'forest' },
        { q: 9, r: -4, type: 'forest' },
        { q: 10, r: -4, type: 'forest' },
        { q: 2, r: 6, type: 'forest' },
        { q: 3, r: 6, type: 'forest' },
        { q: 4, r: 6, type: 'forest' },
        { q: 3, r: 5, type: 'forest' },
        { q: 4, r: 5, type: 'forest' },
        { q: 5, r: 5, type: 'forest' }
    ],
    villages: [
        { q: -8, r: -2, districtId: 12 },
        { q: -9, r: 3, districtId: 12 },
        { q: -6, r: -1, districtId: 12 },
        { q: -5, r: 2, districtId: 12 },
        { q: -2, r: -2, districtId: 12 },
        { q: -3, r: 4, districtId: 12 },
        { q: 1, r: -3, districtId: 13 },
        { q: 1, r: 3, districtId: 13 },
        { q: 5, r: -4, districtId: 13 },
        { q: 3, r: 4, districtId: 13 },
        { q: 9, r: -2, districtId: 13 },
        { q: 6, r: 4, districtId: 13 }
    ],
    fortifications: [
        // 南北塔座与射界工事。
        { q: 1, r: -6, type: 'flak' },
        { q: 0, r: -5, type: 'trench' },
        { q: 1, r: -5, type: 'trench' },
        { q: 2, r: -5, type: 'trench' },
        { q: -6, r: 6, type: 'flak' },
        { q: -7, r: 5, type: 'trench' },
        { q: -6, r: 5, type: 'trench' },
        { q: -5, r: 5, type: 'trench' },
        // 中央三道壕线给炮车制造真实的护送压力。
        { q: -4, r: -2, type: 'trench' },
        { q: -4, r: -1, type: 'trench' },
        { q: -4, r: 0, type: 'trench' },
        { q: -4, r: 1, type: 'trench' },
        { q: -4, r: 2, type: 'trench' },
        { q: -1, r: -4, type: 'trench' },
        { q: -1, r: -3, type: 'trench' },
        { q: -1, r: -2, type: 'trench' },
        { q: -1, r: -1, type: 'trench' },
        { q: -1, r: 0, type: 'trench' },
        { q: -1, r: 1, type: 'trench' },
        { q: -1, r: 2, type: 'trench' },
        { q: -1, r: 3, type: 'trench' },
        { q: -1, r: 4, type: 'trench' },
        // 王都门前双堡与甬道。
        { q: 3, r: -2, type: 'flak' },
        { q: 2, r: 2, type: 'flak' },
        { q: 3, r: -1, type: 'trench' },
        { q: 3, r: 0, type: 'trench' },
        { q: 3, r: 1, type: 'trench' }
    ],
    installations: [],
    districts: [],
    rivers: [],
    crossings: [],
    ports: []
};

m.config.units = [
    {
        id: 'marcus_guard',
        type: 'infantry',
        camp: 'crown',
        q: -8,
        r: 0,
        storyCommander: 'marcus',
        hpPct: 100,
        morale: 3,
        rank: 3,
        specializationKey: 'assaultInfantry',
        canAct: true
    },
    {
        id: 'king_adrian',
        type: 'infantry',
        camp: 'crown',
        q: -8,
        r: -1,
        storyCommander: 'adrian',
        hpPct: 100,
        morale: 3,
        canAct: false
    },
    {
        id: 'siege_engine',
        type: 'archer',
        camp: 'crown',
        q: -8,
        r: 1,
        storyCommander: 'gunner',
        hpPct: 100,
        morale: 3,
        rank: 2,
        specializationKey: 'fieldGun',
        canAct: true
    },
    {
        id: 'north_sappers',
        type: 'infantry',
        camp: 'crown',
        q: -6,
        r: -5,
        hpPct: 100,
        morale: 3,
        rank: 2,
        specializationKey: 'assaultInfantry',
        canAct: true
    },
    {
        id: 'south_sappers',
        type: 'infantry',
        camp: 'crown',
        q: -10,
        r: 5,
        hpPct: 100,
        morale: 3,
        rank: 2,
        specializationKey: 'assaultInfantry',
        canAct: true
    },
    {
        id: 'royal_vanguard',
        type: 'infantry',
        camp: 'crown',
        q: -7,
        r: -2,
        hpPct: 100,
        morale: 3,
        rank: 2,
        specializationKey: 'assaultInfantry',
        canAct: true
    },
    {
        id: 'royal_cavalry',
        type: 'cavalry',
        camp: 'crown',
        q: -10,
        r: 2,
        hpPct: 100,
        morale: 2,
        rank: 2,
        specializationKey: 'heavyCavalry',
        canAct: true
    },
    {
        id: 'royal_rockets',
        type: 'archer',
        camp: 'crown',
        q: -7,
        r: 2,
        hpPct: 100,
        morale: 2,
        rank: 2,
        specializationKey: 'fieldGun',
        canAct: true
    },
    {
        id: 'royal_north_support',
        type: 'archer',
        camp: 'crown',
        q: -7,
        r: -3,
        hpPct: 100,
        morale: 2,
        rank: 1,
        specializationKey: 'fieldGun',
        canAct: true
    },
    {
        id: 'royal_south_support',
        type: 'infantry',
        camp: 'crown',
        q: -9,
        r: 4,
        hpPct: 100,
        morale: 2,
        rank: 1,
        specializationKey: 'assaultInfantry',
        canAct: true
    },
    {
        id: 'royal_camp_reserve',
        type: 'cavalry',
        camp: 'crown',
        q: -9,
        r: 1,
        hpPct: 100,
        morale: 2,
        rank: 1,
        specializationKey: 'lightCavalry',
        canAct: true
    },

    {
        id: 'forward_city_garrison',
        type: 'infantry',
        camp: 'regency',
        q: FORWARD_CITY.q,
        r: FORWARD_CITY.r,
        hpPct: 100,
        morale: 3,
        rank: 2,
        specializationKey: 'garrisonInfantry',
        canAct: true
    },
    { id: 'north_tower', type: 'mgNest', camp: 'regency', q: NORTH_TOWER.q, r: NORTH_TOWER.r, hpPct: 100, morale: 3, canAct: true },
    { id: 'south_tower', type: 'mgNest', camp: 'regency', q: SOUTH_TOWER.q, r: SOUTH_TOWER.r, hpPct: 100, morale: 3, canAct: true },
    {
        id: 'north_tower_guard',
        type: 'archer',
        camp: 'regency',
        q: 0,
        r: -5,
        hpPct: 100,
        morale: 3,
        rank: 2,
        specializationKey: 'fieldGun',
        canAct: true
    },
    {
        id: 'south_tower_guard',
        type: 'archer',
        camp: 'regency',
        q: -7,
        r: 5,
        hpPct: 100,
        morale: 3,
        rank: 2,
        specializationKey: 'fieldGun',
        canAct: true
    },
    {
        id: 'north_screen',
        type: 'cavalry',
        camp: 'regency',
        q: -2,
        r: -4,
        hpPct: 100,
        morale: 2,
        rank: 2,
        specializationKey: 'lightCavalry',
        canAct: true
    },
    {
        id: 'south_screen',
        type: 'cavalry',
        camp: 'regency',
        q: -4,
        r: 4,
        hpPct: 100,
        morale: 2,
        rank: 2,
        specializationKey: 'lightCavalry',
        canAct: true
    },
    {
        id: 'centre_spear_north',
        type: 'infantry',
        camp: 'regency',
        q: -1,
        r: -2,
        hpPct: 100,
        morale: 3,
        rank: 2,
        specializationKey: 'garrisonInfantry',
        canAct: true
    },
    {
        id: 'centre_spear_south',
        type: 'infantry',
        camp: 'regency',
        q: -1,
        r: 2,
        hpPct: 100,
        morale: 3,
        rank: 2,
        specializationKey: 'garrisonInfantry',
        canAct: true
    },
    { id: 'gate_bastion_north', type: 'mgNest', camp: 'regency', q: 3, r: -2, hpPct: 100, morale: 3, canAct: true },
    { id: 'gate_bastion_south', type: 'mgNest', camp: 'regency', q: 2, r: 2, hpPct: 100, morale: 3, canAct: true },
    {
        id: 'gate_guard_north',
        type: 'infantry',
        camp: 'regency',
        q: 4,
        r: -1,
        hpPct: 100,
        morale: 3,
        rank: 3,
        specializationKey: 'garrisonInfantry',
        canAct: true
    },
    {
        id: 'gate_guard_south',
        type: 'infantry',
        camp: 'regency',
        q: 4,
        r: 1,
        hpPct: 100,
        morale: 3,
        rank: 3,
        specializationKey: 'garrisonInfantry',
        canAct: true
    },
    {
        id: 'gate_artillery',
        type: 'archer',
        camp: 'regency',
        q: 5,
        r: -2,
        hpPct: 100,
        morale: 3,
        rank: 3,
        specializationKey: 'fieldGun',
        canAct: true
    },
    {
        id: 'varo_iron_guard',
        type: 'infantry',
        camp: 'regency',
        q: 8,
        r: 0,
        storyCommander: 'varo',
        hpPct: 100,
        morale: 3,
        rank: 4,
        specializationKey: 'garrisonInfantry',
        canAct: false
    },
    {
        id: 'purple_standard',
        type: 'infantry',
        camp: 'regency',
        q: 7,
        r: -1,
        storyCommander: 'captain',
        hpPct: 100,
        morale: 3,
        rank: 2,
        specializationKey: 'garrisonInfantry',
        canAct: false
    }
];

const purple = (id, q, r, type, rank = 2) => squad(id, 'regency', [q, r], type, rank);
m.team('varo_guard', 'varo_iron_guard', 'purple_standard');
m.team('royal_assault', 'north_sappers', 'south_sappers', 'royal_vanguard', 'royal_cavalry', 'royal_rockets');
m.variables({ towers_silenced: 0, arsenals_secured: 0, gate_breached: false });
m.variables({ varo_spared: false, drill_flank: false, levy: false }, 'campaign');
m.objective(
    'silence_towers',
    '拔掉南北两塔',
    '同时推进中路。瓦罗会在第九轮抄西营，留两队接应伤员。',
    [
        [1, -6],
        [-6, 6]
    ],
    true
);
m.objective('capture_forward_city', '占前堡', '夺下前堡后，可在中路招募。', [[-2, 0]], true);
m.objective(
    'secure_arsenals',
    '两翼工兵接管军械库',
    '对应侧塔倒下后，让北、南工兵分别进库。',
    [
        [2, -5],
        [-5, 5]
    ],
    true,
    false
);
m.objective('rear', '第九轮西营留两队', '西营两格内保留两队，截住迂回部队。', disk([-8, 0], 2), true, false);
m.objective('break_gate', '攻破外郭', '保住炮队长、马库斯和陛下，夺下城心。', [[6, 0]]);
m.objective('break_varo', '把瓦罗压到两成生命', '半血时他会反冲两轮。', [], false, true, 'varo_iron_guard');
m.objective('badge', '马库斯进城心取章', '在外郭城心接过誓章。', [[6, 0]]);
m.objective('decide_oath', '马库斯亲自下令', '北内门留下医官救瓦罗，南旗门追击撤军。', [
    [8, -3],
    [7, 3]
]);
m.area('camp', disk([-8, 0], 2));
m.on(
    'opening_at_the_gate',
    [],
    floor('varo_iron_guard'),
    lock('varo_iron_guard'),
    state('purple_standard', 'canAct'),
    say('adrian', '铁卫，开门。你怕我是假冒的，我可以一个人过去。'),
    say('varo', '臣认得您。请陛下退到坡后。'),
    say('marcus', '北境那回，你替我挡过一矛。我把你背回过营地。你在我背上说了什么，还记得吗？'),
    say('varo', '记得。那几句话我们入伍那年一起背过。你漏掉半句，我给你补上了。'),
    say('marcus', '你说，疼，慢点走。'),
    note('城上静了很久。瓦罗终于抬起手。南北两塔同时升起紫旗。'),
    say('gunner', '三十二轮。两翼先拔塔，中央占前堡。保住炮队、陛下和百夫长。第九轮前留两队守西营。')
);
m.support(
    'watch',
    buff('north_sappers', 'key', '换岗暗记', { spdFlat: 2 }),
    buff('south_sappers', 'key', '换岗暗记', { spdFlat: 2 })
);
m.on('paid', record('levy'), gold(8));
m.on('trained', record('drill_flank'), buff('siege_engine', 'practice', '秋操', { spdFlat: 1 }));
for (const [side, point, pos] of [
    ['north', 'north_powder_magazine', [2, -5]],
    ['south', 'south_axle_depot', [-5, 5]]
]) {
    m.point(point, pos, side === 'north' ? '北工兵接管北库' : '南工兵接管南库', [side + '_sappers'], false);
    m.on(
        side + '_tower_falls',
        dead(side + '_tower'),
        add('towers_silenced'),
        enable(point),
        say(
            'gunner',
            side === 'north' ? '北塔倒了。北工兵去接库，炮队攻击能提高三成。' : '南塔下有备用车轴。南工兵去，能让炮队快一点。'
        )
    );
}
m.on(
    'take_north_powder',
    picked('north_powder_magazine'),
    gold(10),
    add('arsenals_secured'),
    buff('siege_engine', 'supply', '北库补给', { atkPct: 30 }),
    wave(friend('sapper_n', 3, -5, 'infantry', 1), friend('field', 2, -4, 'archer', 1)),
    say('gunner', '北库入账十金。两队人手归我们调遣。')
);
m.on(
    'take_south_axles',
    picked('south_axle_depot'),
    gold(10),
    add('arsenals_secured'),
    buff('siege_engine', 'axle', '车轴', { spdFlat: 2, hpFlat: 40 }),
    heal('siege_engine', 40),
    wave(friend('sapper_s', -4, 5, 'cavalry', 1), friend('south', -5, 4, 'infantry', 1)),
    say('gunner', '南库十金，另有两支守库队。炮队每轮多走两点。')
);
m.on('full', compare('arsenals_secured', 2), mark('secure_arsenals'));
m.on(
    'both_towers_silent',
    compare('towers_silenced', 2),
    mark('silence_towers'),
    say('marcus', '塔都倒了。看看前堡的旗，红了再推炮。')
);
m.on(
    'forward_city_captured',
    { kind: 'cityCaptured', ...FORWARD_CITY, camp: 'crown' },
    gold(12),
    mark('capture_forward_city'),
    say('adrian', '前堡调十二金。城中空出位置，接收新兵。')
);
m.on(
    'forward_assault_ready',
    [compare('towers_silenced', 2), owned([-2, 0])],
    open('break_gate'),
    morale('@royal_assault', 3),
    say('marcus', '准备进外城。想起我们打赌那辆车了吗？今天车上躺着的都是真人。')
);
for (const [i, x, y, type, line] of [
    [1, 10, -3, 'archer', '城东吹号，第一班预备队入城。'],
    [2, 6, 4, 'cavalry', '南墙有人下来了。'],
    [3, 11, -4, 'archer', '集结钟响到第三遍。西营留人，别再把伤员车丢了。'],
    [4, -8, 3, 'cavalry', '有人绕过两翼，直奔西营！'],
    [5, 8, -1, 'infantry', '最后一班近卫军也出了内门。']
])
    m.on(
        'purple_wave_' + i,
        round(1 + i * 2),
        wave(purple('line_' + i, x, y, type), purple('line_b_' + i, x - 1, y, 'infantry', i === 5 ? 3 : 1)),
        note(line)
    );
m.on(
    'covered',
    [round(9), count('camp', 2)],
    mark('rear'),
    gold(12),
    say('doctor', '两队都到了，伤员车过桥。十二金余款送去前堡。')
);
m.on(
    'exposed',
    [round(9), active('rear')],
    mark('rear', 'failed'),
    wave(purple('rear_raid', -7, -1, 'cavalry')),
    say('doctor', '西营没人接车，骑队冲进来了。')
);
m.on(
    'gate_breached',
    [active('break_gate'), owned([6, 0])],
    set('gate_breached'),
    lock('varo_iron_guard', false),
    state('purple_standard', 'canAct', true),
    open('break_varo'),
    mark('break_gate'),
    wave(purple('sally', 8, -2, 'infantry'), purple('wing', 6, 3, 'cavalry')),
    say('varo', '从门洞里让开！城防归我。'),
    say('marcus', '瓦罗，退一步。城里的人也认得这面红旗。'),
    say('varo', '我若为你开门，以后哪一支带着红旗的军队来了，都可以叫我让开。')
);
m.on(
    'brothers_cross_blades',
    [compare('gate_breached'), either(hit('marcus_guard', 'varo_iron_guard'), hit('varo_iron_guard', 'marcus_guard'))],
    buff('marcus_guard', 'duel', '不再留手', { atkPct: 10 }),
    buff('varo_iron_guard', 'duel', '不再留手', { atkPct: 10 }),
    say('varo', '你左肩还是先沉一下。'),
    say('marcus', '我怕你认不出我。')
);
m.on(
    'varo_counterstroke',
    [active('break_varo'), hp('varo_iron_guard', 55), not(hp('varo_iron_guard', 20))],
    buff('varo_iron_guard', 'charge', '反冲', { atkPct: 30, spdFlat: 1 }, 2),
    morale('@varo_guard', 3),
    say('varo', '我守的从来不是塞维鲁。我守的是这条规矩，哪怕门外是你。近卫军，跟我出去！')
);
m.point('recover_oath_badge', [6, 0], '马库斯取章', ['marcus_guard'], false, true);
m.clearPassage('badge', ['varo_iron_guard'], [[6, 0]]);
m.clearPassage(
    'decide_oath',
    ['varo_iron_guard'],
    [
        [8, -3],
        [7, 3]
    ]
);
m.on(
    'varo_reaches_threshold',
    [active('break_varo'), hp('varo_iron_guard', 20)],
    lock('varo_iron_guard'),
    open('badge', 'recover_oath_badge'),
    mark('break_varo'),
    say('marcus', '三年前你说章交上去了。'),
    say('varo', '我说摘下来了。那晚我把门关上，听见里面有人敲，一直敲到天亮。'),
    say('varo', '我选择了这条路。你要写，就写这句。')
);
m.point('order_spare_varo', [8, -3], '北门救治', ['marcus_guard'], false);
m.point('order_pursue_varo', [7, 3], '南门追击', ['marcus_guard'], false);
m.on(
    'badge_recovered',
    picked('recover_oath_badge'),
    open('decide_oath', 'order_spare_varo', 'order_pursue_varo'),
    mark('badge'),
    say('marcus', '背面缝的那根线还在。'),
    say('varo', '我们发的是同一个誓。'),
    note('马库斯去北内门，留医官救治瓦罗。去南旗门，追击撤军，医官随军离开。')
);
m.ending(
    'spare_varo',
    picked('order_spare_varo'),
    'decide_oath',
    '瓦罗被俘。医官在担架上系了两根带子，一根固定伤口，一根系着出庭令。',
    set('varo_spared'),
    enable('order_pursue_varo', 'disabled'),
    say('marcus', '留一副担架。他得活着到庭。'),
    say('doctor', '那你先松手。你还攥着他的衣领。')
);
m.ending(
    'pursue_varo',
    picked('order_pursue_varo'),
    'decide_oath',
    '追兵在南街截住了紫旗的预备队。等医官赶回城门，瓦罗已经死了。',
    set('varo_spared', false),
    enable('order_spare_varo', 'disabled'),
    say('marcus', '跟我去南门。医官随队。'),
    note('他把誓章塞进衣领。楼梯上没有第二次脚步声。')
);
m.on('siege_engine_destroyed', dead('siege_engine'), fail('炮队被击溃，外城攻势中断。'));
m.protect('marcus_guard', '马库斯倒在阿克罗斯。');
m.protect('king_adrian', '王军失去了国王。');
m.star('arsenals', '同时接管两座军械库', compare('arsenals_secured', 2));
m.star('rear', '第九轮保护西营伤员车', status('rear'));

export const config = m.finish();
