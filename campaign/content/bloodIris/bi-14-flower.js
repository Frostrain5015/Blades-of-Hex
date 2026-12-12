import {
    say,
    note,
    not,
    status,
    active,
    checked,
    picked,
    alive,
    dead,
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
    remove,
    join,
    gold,
    heal,
    buff,
    fail,
    wave,
    squad,
    foe,
    friend,
    mission
} from './mission.js';

// 街垒可以分批拿下，居民要从两侧走回西门。停火与追击在这里兑现。
const m = mission(
    14,
    27,
    {
        placeNames: [
            { q: 0, r: -4, text: '北街' },
            { q: -3, r: 4, text: '南街' },
            { q: 5, r: 0, text: '钟楼广场' }
        ],
        cities: [
            [-8, 0, 'crown'],
            [0, -4, 'guard', 0, 42],
            [-3, 4, 'guard', 0, 42],
            [5, 0, 'guard', 1, 58]
        ],
        villages: [
            [-5, -2],
            [-6, 3],
            [4, -5, 2],
            [0, 5, 3],
            [7, -3, 4],
            [6, 3, 4],
            [2, 2, 4],
            [-7, 5]
        ],
        woods: [
            [-4, -5],
            [1, 5],
            [7, 1],
            [9, -6],
            [-9, 5],
            [-7, -2],
            [4, 3],
            [5, -4]
        ],
        ridges: [
            [-3, 0],
            [1, -1],
            [2, 3],
            [3, -4],
            [-2, 2],
            [8, -2],
            [0, -7],
            [-5, 6]
        ],
        trenches: [
            [-2, -4],
            [1, -3],
            [-4, 4],
            [-1, 4],
            [3, -1],
            [3, 1],
            [4, 0]
        ]
    },
    { weather: 'rain', budget: 28, locals: '外城住户', timeout: '内廷关门，最后一趟接人的车没能进城。' }
);
m.deploy(
    friend('marcus', -7, 0, 'infantry', 3),
    friend('adrian', -8, 0, 'infantry', 1),
    friend('agrius', -7, 3, 'infantry', 2),
    friend('nia', -6, -1, 'archer', 2),
    friend('elian', -5, -3, 'cavalry', 2),
    friend('west', -7, 1, 'infantry', 2),
    friend('south', -7, 4, 'archer', 2),
    friend('rider', -8, 5, 'cavalry', 1),
    friend('north', -5, -2, 'infantry', 2),
    friend('rail', -6, 4),
    squad('mill', 'locals', [3, -5], 'infantry', 0, 70, 'widow'),
    squad('loom', 'locals', [1, 4], 'infantry', 0, 70, 'dyer'),
    foe('pike', 0, -4, 'infantry', 1),
    foe('bow', 1, -3, 'archer', 1),
    foe('road', -3, 4, 'infantry', 1),
    foe('tower', -1, 4, 'archer', 1),
    foe('east', 5, 0, 'infantry', 2),
    foe('side', 3, -1, 'mgNest'),
    foe('reserve', 6, -1, 'archer', 1),
    foe('wall', 3, 1),
    foe('flee', 6, 3, 'cavalry', 2),
    foe('deputy', 7, -3, 'infantry', 1),
    foe('white', 2, 1)
);
m.variables({ varo_spared: false, civilians_safe: false, surrender_taken: false }, 'campaign');
m.variables({ safe: 0, lost: 0 });
m.briefing(
    '王军穿过外城。几乎每户窗台都摆了一盆鸢尾，士兵们以为是欢迎国王的礼节。一位染坊主拦下马库斯，指着楼上几扇没打开的窗子——花盆朝外，是屋里有个走不动的人。每一盆花，就是一个等着接的人。',
    '攻下南北两处街垒，获救的住户会听你指挥：送磨坊主去西北棚、染坊主去西南棚，至少一户，两户多一星；夺东边钟楼广场；让国王敲钟解除宵禁。马库斯去白旗旁受降是可选支线。',
    '保护国王和马库斯，27 轮内完成。第 15 轮仍未脱困的住户会失散，两户都失散即失败。别攻击举白旗的队伍。'
);
m.objective(
    'streets',
    '攻下南北两处街垒',
    '让红旗部队分别占领南街和北街的中心。每夺下一处，你就能指挥附近的住户逃往西门。尽量赶在第 15 轮前。',
    [
        [-3, 4],
        [0, -4]
    ],
    true
);
m.objective(
    'shelter',
    '把至少一户人送到西门',
    '先夺下街垒，再选获救的住户。把磨坊主送到西北棚，染坊主送到西南棚。救出一户就能继续，两户都救可多得一星。',
    [
        [-7, -1],
        [-8, 2]
    ],
    true
);
m.objective('square', '占领钟楼广场', '击退东边广场的守军，再派一队人走到广场中心。想接受投降，请先让马库斯去白旗旁。', [[5, 0]]);
m.objective('bell', '让国王敲响钟楼的钟', '把阿德里安移到广场右边的钟楼，敲钟后本关结束。还有人没到避难棚的话，可以先去接他们。', [
    [8, 0]
]);
m.on(
    'rain',
    [],
    set('civilians_safe', false),
    set('surrender_taken', false),
    state('white', 'canMove'),
    state('white', 'canAttack'),
    say('elian', '百夫长，快看楼上！我说城里还有人盼着陛下回来吧——满街的鸢尾花！'),
    say('dyer', '朝哪边？'),
    say('elian', '啊？'),
    say('dyer', '花冲着屋里，还是冲着街上？'),
    say('elian', '街上。三楼有两盆。怎么了？'),
    say('dyer', '哎哟，那是我姐姐家！一盆花，就是一个走不动的人。早上还只有一盆啊！'),
    say('elian', '把缰绳给我。不，算了，替我牵一会儿！三楼从哪儿上？')
);
m.on(
    'spared',
    record('varo_spared'),
    remove('deputy'),
    buff('marcus', 'truce', '停手令', { defPct: 15 }),
    say('doctor', '马库斯！刚才担架上那位睁眼了。头一句就问，他那双袜子是不是还在你那儿。'),
    say('marcus', '……他真这么问的？'),
    say('doctor', '嗯。东北角的守军听说他活着，已经给咱们让路了。'),
    say('marcus', '告诉他，自己洗去。')
);
m.on(
    'chased',
    record('varo_spared', false),
    remove('flee'),
    gold(10),
    say('nia', '南街的预备队叫咱们截住了。有个俘虏跑来问我，瓦罗是不是真死了。我说是。他绕了一圈，又来问。'),
    say('marcus', '跟他说，是我把医官带走的。'),
    say('nia', '我叫他过来？'),
    say('marcus', '先别。我……你让我在这儿待一会儿。')
);
for (const [id, city, exit, name] of [
    ['mill', [0, -4], [-7, -1], '磨坊主'],
    ['loom', [-3, 4], [-8, 2], '染坊主']
]) {
    const north = id === 'mill';
    m.objective(
        id,
        id === 'mill' ? '送磨坊主去西北棚' : '送染坊主去西南棚',
        id === 'mill'
            ? '点选刚从北街获救的磨坊主，让她走到地图左边靠上的避难棚。她不能攻击，先替她清路。'
            : '点选刚从南街获救的染坊主，带她走到地图左边靠下的避难棚。她不能攻击，沿途派人保护她。',
        [exit],
        false,
        false,
        id
    );
    m.point(id, exit, '送' + name + '进棚', [id], false, !north);
    m.on(
        'free_' + id,
        [owned(city), alive(id)],
        join(id),
        state(id, 'canAct', true),
        state(id, 'canAttack'),
        open(id, id),
        say(
            north ? 'widow' : 'dyer',
            north
                ? '走慢些！你们一转过街角，我就看不见了。小伙子，能让我拽着你的衣角吗？'
                : '花盆给我抱着，你腾只手扶他。轻些！他嘴上说着不疼，后背都湿透了。'
        )
    );
    m.on(
        'save_' + id,
        picked(id),
        add('safe'),
        remove(id),
        mark(id),
        heal('marcus', 20),
        gold(8),
        north
            ? say('widow', '到了？让我坐一会儿……哎哟，小伙子，瞧我把你衣角攥成什么样了。')
            : say('dyer', '姐姐！我在这儿！他们把我也带出来了！'),
        note(name + '进了棚。街坊凑来八金，马库斯恢复两成生命。')
    );
    m.on('lost_' + id, dead(id), add('lost'), mark(id, 'failed'), enable(id, 'disabled'));
    m.on(
        'smoke_' + id,
        [round(15), alive(id), status(id, 'hidden')],
        add('lost'),
        remove(id),
        mark(id, 'failed'),
        note(name + '所在的街巷已被封死。')
    );
}
m.on('broken', compare('lost', 2), fail('两户人家都没能等来接应。'));
m.on('one', compare('safe', 1, '>='), mark('shelter'));
m.on(
    'both',
    compare('safe', 2),
    set('civilians_safe'),
    say('adrian', '两家人都到了？'),
    say('nia', '都到了。您看，窗台上的花掉头了。'),
    say('adrian', '太好了！……我刚才一扇一扇地数，数到第三遍，还是多出一盆。原来是窗玻璃里照出来的。')
);
m.side(
    'truce',
    [2, 0],
    '接受白旗下的士兵投降',
    '不要攻击举白旗的队伍。让马库斯走到他们旁边的金圈里，接受投降。这支队伍会加入你。',
    ['marcus'],
    [
        set('surrender_taken'),
        join('white'),
        state('white', 'canMove', true),
        state('white', 'canAttack', true),
        say('marcus', '想回家的，过来留个名字。'),
        note('白旗下的士兵纷纷往后退，有人把已经放下的行囊又背了起来。'),
    say('nia', '百夫长，您还记得佩特拉的车夫吗？他们也是交了名字。第二天，就有人上门抓人了。'),
    say('marcus', '……把那张纸撕了吧。'),
    say('marcus', '书记，另拿一张。写上我马库斯准他们回家，谁拦着就来找我。给他们一人一份。')
    ]
);
m.on('white_lost', [dead('white'), not(checked('truce'))], enable('truce', 'disabled'), mark('truce', 'failed'));
m.on(
    'east',
    [owned([0, -4]), owned([-3, 4])],
    open('square'),
    mark('streets'),
    wave(foe('reinforce', 8, -3, 'archer', 1), foe('attack', 6, 4, 'cavalry', 2))
);
m.on('surge', round(9), wave(foe('last', -4, -6, 'cavalry', 1), foe('charge', -3, 6, 'infantry', 2)));
m.point('bell', [8, 0], '国王敲钟', ['adrian'], false);
m.on('all_clear', [status('shelter'), active('square'), owned([5, 0])], open('bell', 'bell'), mark('square'));
m.ending(
    'flower',
    picked('bell'),
    'bell',
    '钟声落下，窗台上最后一盆花被人挪回了屋里。王宫的大门开着。',
    say('adrian', '解除宵禁，敲三下，对吧？'),
    say('marcus', '对。使点劲，得让西门那边也听见。'),
    note('第三声钟响过去，阿德里安放开了绳子。又响了一声。接着是第五声。'),
    say('adrian', '糟了，我敲多了？'),
    say('nia', '您听，西边。是避难棚那口钟！'),
    note('对面楼里有人拿勺子敲起了锅。艾利安把两只空水桶倒扣在台阶上，一手一只，跟着敲。'),
    say('adrian', '借我一只！'),
    note('马库斯往旁边让了一步。自打在猎宫见到这个孩子，他还是头一回听他笑出声。')
);
m.protect('marcus', '街垒失守。');
m.protect('adrian', '国王没能走到钟楼。');
m.star('homes', '两户全部安全撤出', record('civilians_safe'));
m.star('truce', '接受降兵', record('surrender_taken'));

export const config = m.finish({
    bell: { actors: ['adrian'] },
    mill: { actors: ['mill'] },
    loom: { actors: ['loom'] },
    truce: { actors: ['marcus'] }
});
