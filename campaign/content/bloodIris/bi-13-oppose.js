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
    placeNames: [
        { q: -2, r: 0, text: '前堡' },
        { q: 6, r: 0, text: '阿克罗斯城' },
        { q: -9, r: 0, text: '西营' }
    ],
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
m.briefing(
    '秋季演习早已结束。如今站在王都城下的，是国王亲自率领的军队。城头的瓦罗认出了阿德里安，也认出了马库斯，却仍按摄政府的命令关着城门。当年赌洗衣服的两个人，这回赌的是命。',
    '摧毁南北两座守城塔、夺中间前堡（可招募）；派工兵接管南北两库；攻入王都外城中心；攻击瓦罗到 20% 逼他停手；马库斯取回誓章后，去北门留医官救他，或去南门追击。',
    '国王、马库斯、炮队长都必须活着，32 轮内完成。第 9 轮敌军绕袭西营，留两队保护伤员车可得 12 金。北门南门只能选一，抵达即不可反悔。'
);
m.objective(
    'silence_towers',
    '摧毁南北两座守城塔',
    '地图上方和下方各有一座塔。击毁两座塔，同时让另一队人去占领中间的前堡，才能进攻王都。',
    [
        [1, -6],
        [-6, 6]
    ],
    true
);
m.objective(
    'capture_forward_city',
    '占领中间的前堡',
    '击败前堡的守军，打掉城防，让一队人进入堡垒中心。红旗升起后，你可以在这里招募新兵。',
    [[-2, 0]],
    true
);
m.objective(
    'secure_arsenals',
    '派工兵接管两座仓库',
    '击毁北塔后让北工兵走进北库，击毁南塔后让南工兵走进南库。两库各有 10 金和两队援兵。北库增强炮队攻击，南库提高移动力。',
    [
        [2, -5],
        [-5, 5]
    ],
    true,
    false
);
m.objective(
    'rear',
    '留两队人保护伤员',
    '第 9 轮开始时，西营中心两格内至少要有两支己方部队。守住伤员车，可以得到 12 金。',
    disk([-8, 0], 2),
    true,
    false
);
m.objective('break_gate', '进入王都外城中心', '攻击右边的大城。城墙和城中心共用一道城防，打破后让一支队伍走进金圈标出的中心格。', [
    [6, 0]
]);
m.objective(
    'break_varo',
    '让瓦罗停战',
    '攻击瓦罗，直到他的生命降至 20% 或更低。他在生命剩下一半左右时会反击两轮，注意保护国王和炮队长。',
    [],
    false,
    true,
    'varo_iron_guard'
);
m.objective('badge', '让马库斯取回誓章', '选中马库斯，走到刚刚攻下的外城中心。如果已有友军站在那里，先把它移开。', [[6, 0]]);
m.objective(
    'decide_oath',
    '由马库斯决定瓦罗的去留',
    '走到北门，医官会留下救治瓦罗。走到南门，医官会随军追击。由马库斯亲自前往，抵达后就不能反悔。',
    [
        [8, -3],
        [7, 3]
    ]
);
m.area('camp', disk([-8, 0], 2));
m.on(
    'opening_at_the_gate',
    [],
    floor('varo_iron_guard'),
    lock('varo_iron_guard'),
    state('purple_standard', 'canAct'),
    say('adrian', '瓦罗，开门！你要是看不清我的脸，我可以一个人走过去。'),
    say('varo', '臣认得您。陛下，求您退到坡后！'),
    say('marcus', '喂！北境那回，你替我挡过一矛。我把你背回过营地。你还记得你在我背上说了什么吗？'),
    say('varo', '记得。那段誓词咱们入伍那年一起背过。你漏了半句，我还给你补上了。'),
    say('marcus', '你说，疼啊，马库斯，你慢一点。'),
    note('城头传来一声短促的笑。瓦罗低下头，双手撑着墙，过了一会儿才直起身。'),
    say('varo', '你非得当着我手底下这帮小子的面说这个？'),
    say('marcus', '下来吧，老弟。这么多年了，你还没告诉过我，关上那扇门的时候，到底听见了什么。'),
    say('varo', '……升旗。'),
    say('varo', '都愣着干什么？我叫你们升旗！'),
    note('南北两座塔上，紫旗同时升起。')
);
m.support(
    'watch',
    buff('north_sappers', 'key', '换岗暗记', { spdFlat: 2 }),
    buff('south_sappers', 'key', '换岗暗记', { spdFlat: 2 })
);
m.on('paid', record('levy'), gold(8));
m.on('trained', record('drill_flank'), buff('siege_engine', 'practice', '操练有素', { spdFlat: 1 }));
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
            side === 'north'
                ? '北塔倒了！北库门前已经能过人了，快去叫北工兵！'
                : '南塔倒了！谢天谢地，南库的车轴还在。南工兵在哪儿？'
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
    say('gunner', '原来你们全躲在库房里！行，认得这面旗就好，跟我们来！'),
    note('北库交出 10 金，两支守库队加入。炮队攻击力提高三成。')
);
m.on(
    'take_south_axles',
    picked('south_axle_depot'),
    gold(10),
    add('arsenals_secured'),
    buff('siege_engine', 'axle', '整备', { spdFlat: 2, hpFlat: 40 }),
    heal('siege_engine', 40),
    wave(friend('sapper_s', -4, 5, 'cavalry', 1), friend('south', -5, 4, 'infantry', 1)),
    say('gunner', '瞧瞧，守库的连备车都牵出来了。大伙儿搭把手！'),
    note('南库交出 10 金，两支守库队加入。炮队每轮的移动力增加 2 点。')
);
m.on('full', compare('arsenals_secured', 2), mark('secure_arsenals'));
m.on(
    'both_towers_silent',
    compare('towers_silenced', 2),
    mark('silence_towers'),
    say('marcus', '两座塔都安静了。看仔细，只有前堡挂上咱们的旗，才能往外城走。')
);
m.on(
    'forward_city_captured',
    { kind: 'cityCaptured', ...FORWARD_CITY, camp: 'crown' },
    gold(12),
    mark('capture_forward_city'),
    say('adrian', '开门的是个小姑娘。她问我，还记不记得她父亲。'),
    say('adrian', '我想了半天，实在想不起来。她还在那儿等着我呢。'),
    note('前堡已归王军，获得 12 金。你可以在这里招募新兵。')
);
m.on(
    'forward_assault_ready',
    [compare('towers_silenced', 2), owned([-2, 0])],
    open('break_gate'),
    morale('@royal_assault', 3),
    say(
        'marcus',
        '临走前再看一眼西营。那年秋操，有辆车挡了我的路，我追着车夫骂了半里地。今天才想起来，一次都没问过他，车上躺着谁。'
    )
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
    say('doctor', '车全过去了！最后那辆陷进泥里，多亏你留下的那两队人！'),
    note('西营送来 12 金。')
);
m.on(
    'exposed',
    [round(9), active('rear')],
    mark('rear', 'failed'),
    wave(purple('rear_raid', -7, -1, 'cavalry')),
    say('doctor', '有人吗？桥上还有一辆车！来个人帮帮我啊！'),
    note('西营人手不足，敌军已经冲到伤员车前。')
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
    say('varo', '门洞里的人都出去！我来守！'),
    say('marcus', '你看看身后！门是他们自己开的，瓦罗，是他们自己开的！'),
    say('varo', '我今天给你开了门。明天再来一支举着王旗的军队，要我把你交出去——我也开吗？'),
    say('marcus', '那你倒是问问他啊！阿德里安就在你面前。三年前他隔着门叫你，今天你还要他叫几遍？')
);
m.on(
    'brothers_cross_blades',
    [compare('gate_breached'), either(hit('marcus_guard', 'varo_iron_guard'), hit('varo_iron_guard', 'marcus_guard'))],
    buff('marcus_guard', 'duel', '不再留手', { atkPct: 10 }),
    buff('varo_iron_guard', 'duel', '不再留手', { atkPct: 10 }),
    say('varo', '还是老毛病，一动手左肩就先沉一下。'),
    say('marcus', '嗯。总盼着你能看出来，躲得开。')
);
m.on(
    'varo_counterstroke',
    [active('break_varo'), hp('varo_iron_guard', 55), not(hp('varo_iron_guard', 20))],
    buff('varo_iron_guard', 'charge', '反冲', { atkPct: 30, spdFlat: 1 }, 2),
    morale('@varo_guard', 3),
    say('varo', '我守的从来不是塞维鲁！当年我们两个一块儿发的誓——城门交给我，哪怕门外是你……'),
    say('varo', '马库斯，你走啊！我求你了，别再往前走了！')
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
    say('marcus', '三年前你说，你已经把誓章交上去了！'),
    say('varo', '我说的是摘下来了。我在门外站了一宿。里头那个孩子敲一下，我就把它往手心里攥一下。'),
    say('varo', '天快亮的时候，他不敲了。我那时候居然……松了口气。'),
    say('marcus', '行了。剩下的话，留到庭上说。'),
    say('varo', '你别替我说「奉命行事」。马库斯，我选择了这条路。')
);
m.point('order_spare_varo', [8, -3], '北门救治', ['marcus_guard'], false);
m.point('order_pursue_varo', [7, 3], '南门追击', ['marcus_guard'], false);
m.on(
    'badge_recovered',
    picked('recover_oath_badge'),
    open('decide_oath', 'order_spare_varo', 'order_pursue_varo'),
    mark('badge'),
    say('marcus', '背面这根线，怎么还没换？'),
    say('varo', '你缝的那个死结，我拆了两回，没拆开。'),
    say('varo', '马库斯，我们发的是同一个誓。怎么就走到今天这一步了？'),
    note('医官在北门等候，南门外的守军正在撤退。让马库斯去北门，医官留下救瓦罗；去南门追击，医官随军离开。')
);
m.ending(
    'spare_varo',
    picked('order_spare_varo'),
    'decide_oath',
    '瓦罗被俘。医官在担架上系了两根带子，一根固定伤口，一根系着出庭令。',
    set('varo_spared'),
    enable('order_pursue_varo', 'disabled'),
    say('marcus', '医官！他刚才还在跟我说话！你快摸摸看，他还有气吗？'),
    say('doctor', '手松开。'),
    say('marcus', '什么？'),
    say('doctor', '你把他领子攥得那么紧，他怎么喘气？'),
    say('varo', '……疼啊，马库斯。'),
    say('marcus', '知道了。这回，咱们慢点走。')
);
m.ending(
    'pursue_varo',
    picked('order_pursue_varo'),
    'decide_oath',
    '追兵在南街截住了紫旗的预备队。等医官赶回城门，瓦罗已经死了。',
    set('varo_spared', false),
    enable('order_spare_varo', 'disabled'),
    say('marcus', '医官跟我走，去南门。'),
    say('doctor', '那他呢？'),
    note('马库斯替瓦罗把领口理好，将誓章收进自己的衣襟。'),
    say('marcus', '他最怕冷。你把我那条毯子留下。')
);
m.on('siege_engine_destroyed', dead('siege_engine'), fail('炮队被击溃，外城攻势中断。'));
m.protect('marcus_guard', '马库斯倒在阿克罗斯。');
m.protect('king_adrian', '王军失去了国王。');
m.star('arsenals', '同时接管两座军械库', compare('arsenals_secured', 2));
m.star('rear', '第九轮保护西营伤员车', status('rear'));

export const config = m.finish({
    secure_arsenals: { actors: ['north_sappers', 'south_sappers'], required: 2 },
    badge: { actors: ['marcus_guard'] },
    decide_oath: { actors: ['marcus_guard'] },
    rear: { zone: true }
});
