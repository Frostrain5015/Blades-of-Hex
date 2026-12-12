import {
    say,
    note,
    not,
    active,
    picked,
    alive,
    hp,
    owned,
    compare,
    record,
    round,
    set,
    mark,
    enable,
    open,
    remove,
    gold,
    morale,
    heal,
    buff,
    floor,
    lock,
    wave,
    squad,
    mission
} from './mission.js';

import { petra } from './petra.js';

const m = mission(5, 28, petra, {
    player: 'expedition',
    enemy: 'petra',
    away: 'petraAutonomy',
    budget: 32,
    skills: true,
    timeout: '增援接管了城门。特使在你抵达前封存了全部现场。'
});
const red = (id, q, r, type, rank = 1, actor) => squad(id, 'expedition', [q, r], type, rank, 100, actor);
const yellow = (id, q, r, type, rank = 0) => squad(id, 'petra', [q, r], type, rank);
m.deploy(
    red('marcus_assault', -7, 0, 'infantry', 2, 'marcus'),
    red('titus_assault', -7, 1, 'infantry', 1, 'titus'),
    red('nia_assault', -8, 1, 'archer', 2, 'nia'),
    red('elian_assault', -6, -2, 'cavalry', 1, 'elian'),
    red('spear', -6, 0),
    red('horse', -9, 4, 'cavalry'),
    red('bow', -7, -1, 'archer'),
    red('foot', -8, 3),
    red('north', -5, -4),
    yellow('tower_n', -4, -2, 'mgNest'),
    yellow('tower_s', -4, 2, 'mgNest'),
    yellow('line', -4, 0),
    yellow('relief', -1, 3, 'cavalry'),
    yellow('archer', -2, 0, 'archer'),
    yellow('archer2', 2, -3, 'archer', 1),
    yellow('keep', 0, 0, 'infantry', 1),
    yellow('keep_s', 3, 1),
    yellow('keep_n', 3, -2),
    yellow('last', 6, 0, 'archer'),
    squad('cato_boss', 'petra', [5, 0], 'infantry', 3, 100, 'cato')
);
m.team('command', 'marcus_assault', 'titus_assault', 'nia_assault', 'elian_assault');
m.variables({ evidence_taken: false, claims_paid: false }, 'campaign');
m.variables({ cool: false });
m.objective(
    'wall',
    '破西门，拆两座侧堡',
    '从两翼接近守城工事。占完南北粮点可削弱守军。',
    [
        [-4, -2],
        [-4, 2]
    ],
    true
);
m.objective('town', '夺取主城', '打破城防，进入城心。将前线移到这里，别让东堡的增援夺回城心。', [[0, 0]]);
m.objective('keep', '拿下东堡，逼卡托出面', '攻下东堡。卡托封在外廊，先从两翼绕过他。', [[6, 0]]);
m.objective('cato', '迫使卡托交印', '卡托生命降至两成时停手。预留一名旧部去西南档案厅。', [], false, true, 'cato_boss');
m.objective('ashes', '赶在特使前查灰烬', '三轮后封厅。马库斯或三名新兵抵达南廊，错过时限也能通关。', [[1, 2]]);
m.on(
    'breach',
    [],
    set('evidence_taken', false),
    set('claims_paid', false),
    floor('cato_boss'),
    lock('cato_boss'),
    say('titus', '围了三十七天。里面连条狗都没叫。'),
    say('nia', '门背后全是字。名字，有人往上刻了两排，底下刻的是数。'),
    say('marcus', '绕过门走。先拔两座侧堡，守军退了再来读。')
);
m.side('granary', [-3, -5], '北坡接管粮仓', null, [
    gold(10, 'expedition'),
    morale('keep', 1),
    say('elian', '仓里半袋粮都没有。倒有一箱没发出去的钱。')
]);
m.side('payment', [0, 4], '南市兑付饷票', null, [
    set('claims_paid'),
    remove('relief'),
    morale('keep_s', 1),
    say('widow', '我儿子守这道门。你把门拆了，我找谁领钱？'),
    say('marcus', '先报名字。'),
    say('widow', '还报？我儿子的名字就在你脚底下。')
]);
m.on(
    'through',
    [not(alive('tower_n')), not(alive('tower_s'))],
    open('town'),
    mark('wall'),
    wave(yellow('from_n', 5, -5, 'cavalry'), yellow('from_s', 3, 5)),
    say('nia', '他们没来堵门，都往东去了。那边有什么？')
);
m.on(
    'town_taken',
    [active('town'), owned([0, 0], 'expedition')],
    open('keep'),
    mark('town'),
    gold(15, 'expedition'),
    say('cato', '门上的名字，替我留着。'),
    say('marcus', '您自己烧的名册。'),
    say('cato', '是。现在求你留一块门板。')
);
m.on('response', round(9), wave(yellow('relief_a', 8, -2, 'cavalry', 1), yellow('relief_b', 6, 3, 'archer', 1)));
m.on(
    'sally',
    [active('keep'), owned([6, 0], 'expedition')],
    lock('cato_boss', false),
    open('cato'),
    mark('keep'),
    buff('cato_boss', 'last', '拒俘', { defPct: 18 }),
    wave(yellow('retainer', 8, -1), yellow('page', 7, 1, 'archer')),
    say('cato', '伊蕾妮走了多久？'),
    say('titus', '您问我？'),
    say('cato', '嗯。你一脸没听过这个名字的样子。很好。')
);
m.on(
    'last_order',
    [active('cato'), hp('cato_boss', 60)],
    morale('cato_boss', 3),
    heal('keep_n', 50),
    say('cato', '东堡的人听好。今日以后，凡来领欠饷的，认那扇门。上头有我的签字。')
);
m.point('archive_ashes', [1, 2], '查档案厅', ['marcus_assault', 'elian_assault', 'titus_assault', 'nia_assault'], false, true);
m.on(
    'refusal',
    [active('cato'), hp('cato_boss', 20)],
    lock('cato_boss'),
    open('ashes', 'archive_ashes'),
    mark('cato'),
    { kind: 'setTriggerEnabled', trigger: 'cooling', enabled: true },
    note('卡托倒在廊下，推开了伸向他的手。医官跪了一会儿，起身摘帽。'),
    say('envoy', '清查逆案。纸张一律焚毁，门板也拆下来。'),
    say('marcus', '你怎么知道门上有字？'),
    say('envoy', '百夫长，你还有三轮交回执。我会替你写好。')
);
m.clearPassage('ashes', ['cato_boss'], [[1, 2]]);
m.on('cooling', round(4), set('cool'), enable('archive_ashes', 'disabled')).enabled = false;
m.ending(
    'silk',
    picked('archive_ashes'),
    'ashes',
    '回执写着“无违碍”。马库斯签了字，把帛片缝进自己的衣领。',
    set('evidence_taken'),
    note('灰里压着一枚弯掉的东境誓章。压在章下的帛书还剩八个字。“君侧之人，实非忠良。”'),
    say('titus', '回执上没有这行。'),
    say('marcus', '嗯。'),
    say('titus', '那我也签？'),
    say('marcus', '你走吧。这里有我一个人的名字就够了。')
);
m.ending(
    'white_ash',
    compare('cool'),
    'ashes',
    '木门和案卷一并付之一炬。马库斯的战报里，东征在这一天结束。',
    say('envoy', '烧干净了。劳你签个字。'),
    say('titus', '连门也烧了。'),
    say('marcus', '提图斯。你还记得几个名字？')
);
m.protect('marcus_assault', '前卫失去指挥，东堡重新落闩。');
m.star('silk', '在档案厅封闭前拿到帛片', record('evidence_taken'));
m.star('claims', '替家属兑付饷票', record('claims_paid'));

export const config = m.finish();
