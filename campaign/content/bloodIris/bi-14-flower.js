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
m.objective(
    'streets',
    '夺取南北街垒',
    '占领街垒后居民听你指挥。第十五轮开始仍困在楼里的住户会失散。',
    [
        [-3, 4],
        [0, -4]
    ],
    true
);
m.objective(
    'shelter',
    '护送至少一户到西门',
    '磨坊主走西北棚，染坊主走西南棚。两户全失散即失败。',
    [
        [-7, -1],
        [-8, 2]
    ],
    true
);
m.objective('square', '占领钟楼广场', '先取南北街垒，再夺东边的大城。广场上可以接受降兵。', [[5, 0]]);
m.objective('bell', '国王敲钟，结束宵禁', '仍可先接人。阿德里安登上东边钟楼即结束任务。', [[8, 0]]);
m.on(
    'rain',
    [],
    set('civilians_safe', false),
    set('surrender_taken', false),
    state('white', 'canMove'),
    state('white', 'canAttack'),
    say('elian', '百夫长，城里的人在欢迎我们。你看，家家窗台上都搁着鸢尾。'),
    say('dyer', '朝里还是朝外？'),
    say('elian', '什么？'),
    say('dyer', '朝外的屋里有人走不动。三楼，两个人。你要站在雨里看花看到什么时候？')
);
m.on(
    'spared',
    record('varo_spared'),
    remove('deputy'),
    buff('marcus', 'truce', '停手令', { defPct: 15 }),
    say('doctor', '铁卫活着的消息传开了。东北角那班人肯让路。')
);
m.on(
    'chased',
    record('varo_spared', false),
    remove('flee'),
    gold(10),
    say('nia', '追兵扣下南街的预备队。俘虏听说瓦罗死了，回来问了我三次。')
);
for (const [id, city, exit, name] of [
    ['mill', [0, -4], [-7, -1], '磨坊主'],
    ['loom', [-3, 4], [-8, 2], '染坊主']
]) {
    const north = id === 'mill';
    m.objective(id, name + '回西门', north ? '磨坊主到西北棚。' : '染坊主到西南棚。', [exit], false, false, id);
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
            north ? '我脚慢。把我放在队伍里头，别走着走着把我落下。' : '花盆给我抱着，空出来的手你去扶他。'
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
m.on('both', compare('safe', 2), set('civilians_safe'), say('adrian', '敲钟之前，再逐个窗口看一遍。朝外的，还剩几盆？'));
m.side(
    'truce',
    [2, 0],
    '马库斯接受白旗',
    ['marcus'],
    [
        set('surrender_taken'),
        join('white'),
        state('white', 'canMove', true),
        state('white', 'canAttack', true),
        say('marcus', '想回家的把名字留下。'),
        say('nia', '他们怕填了名字明天就要挨家搜。'),
        say('marcus', '那我先写我的。搜到谁家，叫他们拿这张纸来找我。')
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
    say('adrian', '鸣几声是解除宵禁？'),
    say('marcus', '三声。'),
    note('第四声响了。接着是第五声。'),
    say('adrian', '我只敲了三下。'),
    say('nia', '我知道。别的街也有人敲。')
);
m.protect('marcus', '街垒失守。');
m.protect('adrian', '国王没能走到钟楼。');
m.star('homes', '两户全部安全撤出', record('civilians_safe'));
m.star('truce', '接受降兵', record('surrender_taken'));

export const config = m.finish();
