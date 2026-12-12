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
m.briefing(
    '镜头回到城外。围城第三十七天，佩特拉西门破了，你重新指挥马库斯的王军。可士兵在门板上发现一排刚刻上去的名字——那是卡托昨夜刻下的欠饷。塞维鲁派来的特使随后就到，要王军活捉卡托、把城里文件一概烧毁。马库斯得在特使封门之前，决定要不要抢下那点证据。',
    '从西门攻入：先摧毁两侧堡垒，再占主城、夺东堡，逼卡托停手。卡托倒下后，趁档案厅灰烬未冷，派一名同伴进去搜查。南市替家属兑付欠饷、北坡查粮仓是可选支线。',
    '马库斯必须活着，28 轮内完成。卡托倒下三轮后特使封门，证据就再也拿不到——想抢证据，提前派人到主城南侧档案厅附近等候。错过证据也能过关。'
);
m.objective(
    'wall',
    '攻下西门两侧的堡垒',
    '西门上方和下方各有一座堡垒。派部队攻击金圈里的两座堡垒，直到它们被摧毁。',
    [
        [-4, -2],
        [-4, 2]
    ],
    true
);
m.objective('town', '占领佩特拉主城', '先击退城里的守军，打掉城防。再走进主城正中央的格子，看到城旗变红，就可以向东堡前进。', [
    [0, 0]
]);
m.objective('keep', '夺取东堡', '卡托还不肯出面。绕过他，击退东堡的守军，派一队人走进东堡中心。', [[6, 0]]);
m.objective(
    'cato',
    '迫使卡托交出印信',
    '现在可以攻击卡托了。把他的生命降到 20% 以下，他就会停手。想搜查档案厅，先派一人到主城南边等候。',
    [],
    false,
    true,
    'cato_boss'
);
m.objective(
    'ashes',
    '搜查档案厅的灰烬',
    '让马库斯、提图斯、妮娅或艾利安中的一人走进档案厅。卡托倒下三轮后，特使就会封门。错过也能过关。',
    [[1, 2]]
);
m.on(
    'breach',
    [],
    set('evidence_taken', false),
    set('claims_paid', false),
    floor('cato_boss'),
    lock('cato_boss'),
    say('titus', '西门倒了！百夫长，三十七天，咱们总算……'),
    say('nia', '提图斯，别踩。你脚底下有字。'),
    say('titus', '「欠守门人一个月的饷」……这儿还有，「欠车行两个月」。整扇门，刻满了名字。'),
    say('marcus', '都绕着走，谁也不许拆这扇门。妮娅，门两边堡垒里还有人，先找地方躲。')
);
m.side('granary', [-3, -5], '查北边的粮仓', '派一支随军队伍走到北坡的粮仓。你会得到 10 金，主城守军的士气也会降低。', null, [
    gold(10, 'expedition'),
    morale('keep', 1),
    say('elian', '仓里半袋粮都没有。倒有一箱钱，没发出去。')
]);
m.side('payment', [0, 4], '替阵亡士兵的家人领钱', '派一队人去南边的集市，把拖欠的军饷交给家属。南面的援军会撤走。', null, [
    set('claims_paid'),
    remove('relief'),
    morale('keep_s', 1),
    say('widow', '把脚拿开！你们要进城就进，拿我儿子的名字垫车轮做什么？'),
    say('marcus', '大娘，您儿子叫什么？我替您把钱领出来。'),
    say('widow', '你还问？低头看看！他守了一个月的门，到头来就值这几个字！'),
    say('marcus', '……对不住。提图斯，来，帮我把门板扶起来。')
]);
m.on(
    'through',
    [not(alive('tower_n')), not(alive('tower_s'))],
    open('town'),
    mark('wall'),
    wave(yellow('from_n', 5, -5, 'cavalry'), yellow('from_s', 3, 5)),
    say('nia', '他们没来堵门，都往东去了。东边有什么？')
);
m.on(
    'town_taken',
    [active('town'), owned([0, 0], 'expedition')],
    open('keep'),
    mark('town'),
    gold(15, 'expedition'),
    say('cato', '马库斯！西门上那块板子，还在不在？'),
    say('marcus', '你烧了全城的名册，这会儿倒惦记一块门板？'),
    say('cato', '我烧的是能让你们挨家搜人的东西！那上头刻的，是欠他们的钱！'),
    say('cato', '算我求你。给他们留点儿能讨债的东西。')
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
    say('cato', '你，年轻人。伊蕾妮呢？你们把她带到哪儿去了？'),
    say('titus', '伊……谁？我才刚进城。'),
    note('卡托扶着墙，忽然笑出了声。'),
    say('cato', '好。你没见过她。好孩子——吓着你了吧。')
);
m.on(
    'last_order',
    [active('cato'), hp('cato_boss', 60)],
    morale('cato_boss', 3),
    heal('keep_n', 50),
    say('cato', '东堡的人听好。今日往后，凡来领欠饷的，认那扇门。上头有我的签字。')
);
m.point('archive_ashes', [1, 2], '查档案厅', ['marcus_assault', 'elian_assault', 'titus_assault', 'nia_assault'], false, true);
m.on(
    'refusal',
    [active('cato'), hp('cato_boss', 20)],
    lock('cato_boss'),
    open('ashes', 'archive_ashes'),
    mark('cato'),
    { kind: 'setTriggerEnabled', trigger: 'cooling', enabled: true },
    note('卡托倒在廊下。医官跪下去，片刻后，摘下了帽子。'),
    say('envoy', '摄政有令：城中往来文书，一律烧毁。西门上那块板子，也拆了。'),
    say('marcus', '那上面全是欠条！……等等。你刚进城，怎么知道门上有字？'),
    say('envoy', '百夫长，您那些新兵，都等着回家领赏吧？回执我替您写好了，您只消签个字。'),
    note('特使派人封锁档案厅。趁灰烬还没冷，派马库斯或一名新兵进去搜查。')
);
m.clearPassage('ashes', ['cato_boss'], [[1, 2]]);
m.on('cooling', round(4), set('cool'), enable('archive_ashes', 'disabled')).enabled = false;
m.ending(
    'silk',
    picked('archive_ashes'),
    'ashes',
    '回执写着“无违碍”。马库斯签了字，把帛片缝进自己的衣领。',
    set('evidence_taken'),
    note('灰里，一枚弯掉的誓章压着半幅帛书。残存的八个字：「君侧之人，实非忠良。」'),
    say('titus', '百夫长，卡托写这信，是想提醒国王？那咱们这三十七天……'),
    say('marcus', '别念了！'),
    say('titus', '……我就想问，回执上，还要不要我签字？'),
    say('marcus', '对不起，提图斯。我不该冲你喊。你去找妮娅。这上头，有我一个人的名字就够了。')
);
m.ending(
    'white_ash',
    compare('cool'),
    'ashes',
    '木门和案卷一并付之一炬。马库斯的战报里，东征在这一天结束。',
    say('envoy', '烧干净了。劳您在这儿签字。'),
    say('titus', '他们连门也烧了！您答应过的——您还叫我们绕着走！'),
    say('marcus', '我知道我答应过什么！'),
    note('提图斯把笔搁下，走到门口。'),
    say('marcus', '提图斯，回来。求你帮我一回。刚才门上那些名字……你还记得几个？')
);
m.protect('marcus_assault', '前卫失去指挥，东堡重新落闩。');
m.star('silk', '在档案厅封闭前拿到帛片', record('evidence_taken'));
m.star('claims', '替家属兑付饷票', record('claims_paid'));

export const config = m.finish({ ashes: { actors: ['marcus_assault', 'titus_assault', 'nia_assault', 'elian_assault'] } });
