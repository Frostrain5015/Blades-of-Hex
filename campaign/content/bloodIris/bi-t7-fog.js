import {
    say,
    note,
    active,
    checked,
    picked,
    group,
    count,
    present,
    record,
    set,
    mark,
    enable,
    open,
    state,
    join,
    heal,
    buff,
    fail,
    wave,
    squad,
    foe,
    friend,
    reveal,
    disk,
    mission
} from './mission.js';

const m = mission(
    7,
    {
        placeNames: [
            { q: 0, r: 0, text: '旧营' },
            { q: -2, r: -3, text: '林屋' }
        ],
        cities: [[0, 0, 'crown', 1]],
        villages: [
            [-6, 1],
            [-4, 5],
            [6, -2],
            [2, -6],
            [-6, -3],
            [5, 2]
        ],
        woods: [
            [-7, 3, 2],
            [-4, -1, 2],
            [-3, 4, 2],
            [1, 6],
            [5, 1, 2],
            [8, -4, 2],
            [-2, -5],
            [4, -6],
            [9, -2]
        ],
        ridges: [
            [-9, 6],
            [-6, -3],
            [2, 3],
            [6, -4],
            [0, -6],
            [-2, 2],
            [7, 3]
        ]
    },
    { locals: '旧宫役', name: '林中散兵', weather: 'fog', fog: true, difficulty: 0.55 }
);
m.deploy(
    friend('titus', -8, 1),
    friend('west', -8, 2),
    friend('nia', -3, 7, 'archer'),
    friend('south', -4, 7),
    friend('elian', 10, -3, 'cavalry'),
    friend('marcus', 9, -3),
    friend('guard_post', 0, 0),
    foe('pine', -5, -2),
    foe('hare', 2, 3, 'cavalry', 0, 65),
    foe('elm', 5, -5),
    foe('decoy', -2, -5, 'archer'),
    squad('lost', 'locals', [1, -6], 'infantry', 0, 52, 'guard')
);
m.team('column', 'titus', 'west', 'nia', 'south', 'elian', 'marcus');
m.variables({ saw_the_deserters: false, knows_postern_opened_inside: false }, 'campaign');
m.briefing(
    '广场上的人都散了，王宫里还亮着灯。马库斯临走时，塞维鲁仍在念叨阿德里安出门穿得太单薄。书记摊在桌上的那份公文倒是已经写妥了，连劫走国王的人都填上了姓名。',
    '旧卫统领阿格里乌斯。马库斯一路上反复琢磨着这个名字。宫里的侧门从里面开过，马厩和泥地里留下的痕迹也都指向北方。至于国王是怎么走出那道门的，他答应过塞维鲁，要亲口问一问阿德里安。',
    '北路上有一座旧军营，马库斯从前在那里驻过防。出城时他还跟新兵们说，等看见那几棵歪脖子树，就快到了。走着走着，雾气漫过林间，身前那匹马渐渐只剩下了蹄声。'
);
m.objective(
    'stones',
    '沿三条路寻找路标',
    '三路人马附近各有一个路标。选离它最近的一队，走到金圈里查看。三个路标都要查看。',
    [
        [-6, 1],
        [-4, 5],
        [6, -2]
    ],
    true
);
m.objective(
    'camp',
    '让五队人回到旧营',
    '把分散的部队带进旧营周围两格的金色光圈内。营地原有的守军也算在内，凑够五支队伍。',
    [...disk([0, 0], 2)]
);
m.objective(
    'signal',
    '找到吹号的人',
    '派人走到北面的号桩旁。两处号声中有一处是诱饵，走错会遇到伏兵，仍可去另一处。歪树下有条线索。',
    [
        [-4, -4],
        [2, -6]
    ]
);
m.objective(
    'return_path',
    '替值更人选一条回营路',
    '值更人现在听你指挥。选中他，在左边林屋与右边山坳之间选一条回营路。两条路各有各的代价。',
    [
        [-2, -3],
        [4, -3]
    ],
    false,
    true,
    'lost'
);
m.objective(
    'rescue',
    '护送值更人回到旧营',
    '让值更人走到旧营中心或紧邻的一格。再把四队人调到营地两格以内接应他。',
    disk([0, 0]),
    false,
    true,
    'lost'
);
m.area('camp', disk([0, 0], 2));
m.area('back', disk([0, 0]));
m.on(
    'fog',
    [],
    set('saw_the_deserters', false),
    state('lost', 'invulnerable', true),
    state('pine', 'canMove'),
    state('elm', 'canMove'),
    state('decoy', 'canMove'),
    say('titus', '教头？您还在我旁边吗？'),
    say('marcus', '在。你已经踩了我两回了。'),
    say('titus', '那……前面吹集合号的，是谁？'),
    note('雾里传来一长两短的号声。最后一音还没落，另一边又响了起来。'),
    say('marcus', '都别跟着号声走。先找树上的路标。迷了路的，咱们旧营碰头。')
);
for (const [id, pos, view, voice, line] of [
    ['west', [-6, 1], [-4, 0], 'titus', '西边的刻痕在树皮里头。这是老路——往东。'],
    ['south', [-4, 5], [-2, 3], 'nia', '南路有骑队。雾里我得贴近一格才看得清，给我留个步队。'],
    ['east', [6, -2], [4, -3], 'elian', '两道刻痕，新的朝北，旧的往营地。歪树上还插着东西。']
]) {
    m.area('view_' + id, disk(view, 3));
    m.point(id, pos, '辨认路标');
    m.on('read_' + id, picked(id), reveal('view_' + id, 4), say(voice, line));
}
m.side(
    'arrow',
    [7, -5],
    '调查歪树下的断箭',
    '派人走到东北角的歪树下。看看箭羽和树上的刻痕，或许能分辨哪边的号声是真的。',
    null,
    [
        set('saw_the_deserters'),
        say('elian', '向左扎的羽，佩特拉人的旧习。这道新刻痕里塞了毡布——隔着冬手套也摸得出。'),
        say('nia', '那就去摸右边的号桩。')
    ],
    true
);
m.on('rally', [checked('west'), checked('south'), checked('east')], open('camp'), mark('stones'), heal('@column', 25));
m.on(
    'sound',
    [active('camp'), count('camp', 5)],
    open('signal', 'echo', 'voice'),
    mark('camp'),
    say('marcus', '一长两短。头一声从西北来，第二声却在偏东。一个人，隔着山，跑不了这么快。')
);
m.on(
    'postern',
    [active('signal'), record('knows_postern_opened_inside')],
    say('nia', '那扇门从里面开的，路上又有人给他留记号。您还觉得，咱们是来救人的吗？'),
    say('marcus', '我想先问问吹号的。')
);
m.point('echo', [-4, -4], '西北回声', null, false);
m.point('voice', [2, -6], '东边号桩', null, false);
m.on(
    'false',
    picked('echo'),
    wave(foe('false_one', -5, -3), foe('false_two', -3, -5, 'cavalry')),
    say('titus', '趴下！树后面有人！……该死，号筒是绑在树上的，风一吹就响！')
);
m.point('hut', [-2, -3], '值更人进林屋', ['lost'], false);
m.point('pass', [4, -3], '值更人穿过山坳', ['lost'], false);
m.on(
    'answer',
    picked('voice'),
    join('lost'),
    state('lost', 'invulnerable', false),
    state('lost', 'canAct', true),
    enable('echo', 'disabled'),
    open('return_path', 'hut', 'pass'),
    mark('signal'),
    wave(foe('pursuer', 5, -6, 'cavalry'), foe('pursuer_two', 4, -5)),
    say('guard', '退回去！我腮帮子都快吹破了，你们怎么还往这儿跑？'),
    say('marcus', '这是集合号！'),
    say('guard', '胡说！我在宫门口吹了十一年，闭着眼都……'),
    say('marcus', '老人家。去年春天就换了号谱。您……到底多久没回营了？')
);
m.on(
    'soup',
    picked('hut'),
    enable('pass', 'disabled'),
    heal('lost', 60),
    heal('@column', 15),
    open('rescue'),
    mark('return_path'),
    say('guard', '这锅汤，闻着就知道又忘了搁盐。'),
    say('titus', '您都没尝，怎么知道？'),
    say('guard', '我儿子在这儿当差。他从小就这样。'),
    note('他拿起灶边的木勺，端详了好一会儿，又悄悄放回了原处。')
);
m.on(
    'rush',
    picked('pass'),
    enable('hut', 'disabled'),
    buff('lost', 'downhill', '疾行', { spdFlat: 3 }, 3),
    wave(foe('intercept', -2, 1, 'cavalry'), foe('horn', 2, 1)),
    open('rescue'),
    mark('return_path'),
    say('guard', '这条路，我闭着眼都能走。'),
    say('nia', '跟在咱们后面的也认路。旧营两边都有人！')
);
m.protect('lost', '值更人没能回到营地。');
m.protect('marcus', '百夫长在雾中失联。');
m.on('broken', { kind: 'factionUnitCount', camp: 'crown', op: '<', value: 5 }, fail('余下人手不足以接应值更人。'));
m.ending(
    'roll',
    [active('rescue'), count('camp', 5), present('lost', 'back')],
    'rescue',
    '值更人背出了旧号谱。他记得每支曲子，唯独说不出自己如今归哪一营。',
    say('guard', '千万别写我的名字！三年前守宫门的那一班人，名册上全死了。我儿子，靠那份抚恤才熬过头两个冬天。'),
    say('titus', '他知道您还活着吗？'),
    say('guard', '我去看过他一回。他就站在我跟前，长得比我还高了。我……我扭头就跑了。'),
    say('titus', '百夫长，点到他的时候，我该怎么念？'),
    say('marcus', '先空一格。等他父子俩自己商量。')
);
m.sideStar('arrow', 'arrow');
m.holdStar('rescue', '六名行军队员全部生还', '保护开场的六支队伍，直到值更人回到营地。', 'rescue', group('column', 'allAlive'));

export const config = m.finish({
    stones: { required: 3 },
    return_path: { actors: ['lost'] },
    rescue: { actors: ['lost'], zone: true },
    camp: { zone: true }
});
