import {
    say,
    note,
    not,
    active,
    checked,
    picked,
    group,
    hit,
    owned,
    compare,
    round,
    set,
    mark,
    enable,
    open,
    state,
    remove,
    heal,
    buff,
    wave,
    foe,
    friend,
    mission
} from './mission.js';

// 弑君夜。两条门路只能选一条，分别改变撤离阶段的追兵和伤员负担。
const m = mission(
    10,
    21,
    {
        placeNames: [
            { q: 0, r: -4, text: '北门' },
            { q: -2, r: 4, text: '南门' },
            { q: 2, r: 0, text: '正门' }
        ],
        cities: [
            [-8, 0, 'crown'],
            [2, 0, 'guard', 0, 55]
        ],
        villages: [
            [-2, -5],
            [1, 4],
            [7, -3, 2],
            [6, 2, 2],
            [-7, 4]
        ],
        woods: [
            [-5, 5, 2],
            [-6, -2],
            [2, -5, 2],
            [6, 3],
            [9, -6],
            [-10, 4],
            [0, 6]
        ],
        ridges: [
            [-5, -6],
            [-1, 3],
            [3, -2],
            [-2, -2],
            [8, -1],
            [2, 6]
        ],
        trenches: [
            [-4, 0],
            [-3, 0],
            [1, 0],
            [3, 0],
            [4, 1],
            [4, -2]
        ]
    },
    { name: '封宫近卫', away: 'regency', budget: 12, timeout: '宫门落闩，国玺留在了王都。' }
);
m.deploy(
    friend('agrius', -5, 0, 'infantry', 3, 62),
    friend('cato', -7, 1, 'infantry', 1),
    friend('irene', -8, 1, 'cavalry'),
    friend('shield', -7, -1, 'infantry', 1),
    friend('old', -6, 2),
    friend('arch', -6, -1, 'archer', 1),
    friend('runner', -8, 2, 'cavalry'),
    foe('bar', -4, 0),
    foe('sentry', -3, 0),
    foe('door', -4, 1),
    foe('mount', 1, -2, 'cavalry'),
    foe('deputy', 2, 0, 'infantry', 1),
    foe('patrol', 4, 1),
    foe('high', 5, -3, 'archer'),
    foe('east', 5, 2, 'cavalry')
);
m.team('barrier', 'bar', 'sentry', 'door');
m.variables({ sealed: false, night_north: false }, 'campaign');
m.variables({ strike: false });
m.briefing(
    '猎宫的火熄了，阿格里乌斯要把三年前那一夜从头说起。这一关回到那个夜晚：先王病危，瓦罗奉命封锁王宫，医官被关在门外，卡托和伊蕾妮带着国玺困在里面。你指挥年轻的阿格里乌斯，从西边门廊突围，替他们开路，把国玺带出王宫。',
    '先让阿格里乌斯用主动技能「泣血」（耗 30% 当前生命换强击），才能打伤门卫；击败门廊三队守卫；让伊蕾妮选一扇门——北门调走守军，南门救出医官助手；攻下正门让卡托交玺；最后三人分别从三个出口撤离。',
    '阿格里乌斯、卡托、伊蕾妮都必须活着离开，21 轮内完成。北门和南门只能选一扇。北值房的换班记录是可选支线。'
);
m.objective(
    'skill',
    '让阿格里乌斯使用「泣血」',
    '点选阿格里乌斯，再点技能「泣血」。他会消耗当前生命的 30%，换来更强的一击。这一步完成后才能打伤门卫。',
    [],
    true,
    true,
    'agrius'
);
m.objective('break', '击败门廊里的三队守卫', '先让阿格里乌斯攻击身旁的一队门卫，再用其他部队帮他击败剩下的守卫。', [
    [-4, 0],
    [-3, 0],
    [-4, 1]
]);
m.objective(
    'fork',
    '让伊蕾妮打开一扇门',
    '选中伊蕾妮。走到北门能调走两队守军，走到南门能救出医官的助手，帮阿格里乌斯疗伤。只能选一扇门。',
    [
        [0, -4],
        [-2, 4]
    ]
);
m.objective('seal', '让卡托把国玺送到交接点', '先攻下正门，让己方部队占住正门中心。再选卡托，走到正门右边两格的交接点。', [
    [2, 0],
    [4, 0]
]);
m.objective(
    'road',
    '护送三人分别撤离',
    '让伊蕾妮走右上方的出口，卡托走中间的出口，阿格里乌斯走右下方的出口。每人走到自己的出口就会离场。',
    [
        [9, -2],
        [8, 0],
        [7, 2]
    ]
);
m.on(
    'remember',
    [],
    set('sealed', false),
    state('@barrier', 'canAct'),
    state('@barrier', 'invulnerable', true),
    note('三年前，暮夏。寝宫里传来金属盘子落地的声音。先王的医官刚出来取药，宫门就在他背后关上了。'),
    say('agrius', '瓦罗！开门！医官还在外面！'),
    say('varo', '统领，宰相说先王染了疫病。里面几百号人，谁进谁出，都得等他来。'),
    say('agrius', '你听不见吗？那孩子在叫人！'),
    say('varo', '我听得见！'),
    note('门缝里伸出一只小小的皮鞋。门闩落下去，卡住了。'),
    say('agrius', '……是王子的鞋。瓦罗，你敢再往下压一下试试。')
);
m.support('trail', buff('irene', 'old_road', '识途', { spdFlat: 2 }));
m.on(
    'blood',
    { kind: 'skillUsed', target: { unit: 'agrius' } },
    open('break'),
    mark('skill'),
    state('@barrier', 'invulnerable'),
    say('agrius', '卡托！把伊蕾妮带上！我来拦住他们，快走！')
);
m.on('strike', [active('break'), hit('agrius', '@barrier')], set('strike'), heal('agrius', 25));
m.on(
    'gap',
    [active('break'), group('barrier')],
    open('fork', 'north', 'south'),
    mark('break'),
    say('irene', '等一下！南门底下压着人！'),
    say('cato', '北边的值房有调令。拿到它，守卫就会给我们让路。'),
    say('irene', '我知道！老师，您让我听一听……底下还有人在敲。')
);
m.side(
    'watch',
    [-2, -5],
    '查看当晚的换班记录',
    '派一支随行队伍走到北边的值班房。查一查守卫接到封门令时，王宫的丧钟响了没有。',
    null,
    [say('guard', '我交班的时候，丧钟还没响。你说这上头怎么已经写着先王了？')],
    true
);
for (const [id, pos, other] of [
    ['north', [0, -4], 'south'],
    ['south', [-2, 4], 'north']
]) {
    m.point(id, pos, '伊蕾妮开门', ['irene'], false);
    m.on(
        'via_' + id,
        picked(id),
        enable(other, 'disabled'),
        set('night_north', id === 'north'),
        id === 'north'
            ? [
                  remove('deputy'),
                  remove('high'),
                  say('irene', '我照着调令念了两个名字。他们真就跟着我走了。'),
                  say('irene', '老师，您替我回头看一眼好不好？南门底下……还有人敲吗？')
              ]
            : [
                  heal('agrius', 45),
                  wave(friend('orderly', -1, 5, 'infantry', 1)),
                  say('irene', '拉住我的手！一、二……出来了！老师，是医官的助手，他说先王已经没气了。'),
                  say('cato', '慢点说。刚才门关上的时候，陛下还在叫我。你再问他一遍。')
              ],
        open('seal', 'transfer'),
        mark('fork')
    );
}
m.point('transfer', [4, 0], '卡托交玺', ['cato'], false);
m.on('held', [picked('transfer'), not(owned([2, 0]))], enable('transfer'), note('正门还在守军手中。夺回后让卡托重新抵达。'));
m.on(
    'king',
    [checked('transfer'), owned([2, 0])],
    set('sealed'),
    open('road', 'king', 'box', 'rear'),
    mark('seal'),
    wave(foe('chase', -2, 2, 'cavalry', 1), foe('chase_two', 2, -4, 'archer', 1)),
    say('cato', '玺摔了！快看看，缺的是哪儿？'),
    say('irene', '边上掉了两瓣花。老师，您的手抖得这么厉害，还是我来拿吧。'),
    say('cato', '放在匣子最底下。咱们分开走。伊蕾妮，万一没等到我，你知道该去找谁。')
);
for (const [id, actor, pos] of [
    ['king', 'cato', [8, 0]],
    ['box', 'irene', [9, -2]],
    ['rear', 'agrius', [7, 2]]
]) {
    m.point(id, pos, { cato: '卡托走正东', irene: '伊蕾妮走东北', agrius: '阿格里乌斯走东南' }[actor], [actor], false);
    m.on('leave_' + id, picked(id), remove(actor));
    m.protect(actor, '突围失败，封宫令生效。');
}
m.on('pursuit', round(10), wave(foe('new', 7, -5, 'cavalry'), foe('new_two', 4, 4)));
m.ending(
    'silence',
    [checked('king'), checked('box'), checked('rear')],
    'road',
    '猎宫，三年后。伊蕾妮掀开匣底，把缺了两瓣的国玺递给阿德里安。',
    note('猎宫的火渐渐熄了。阿格里乌斯从怀里掏出一只小皮鞋，鞋头已经压扁。'),
    say('agrius', '我把他们送出去，又往回跑。等我跑到寝宫，瓦罗从门底下把它推给了我。'),
    say('adrian', '我把脚抽出来的时候，疼得在地上打滚。我还怕你看见，笑话我。'),
    say('agrius', '殿下……那天，您是不是一直在叫我？'),
    say('adrian', '嗯。后来我听见你的脚步声了。'),
    say('agrius', '可我没能进去。'),
    say('adrian', '我知道。我坐在门后，听你在外面哭。')
);
m.star('skill', '由阿格里乌斯亲自打破封锁', compare('strike'));
m.star('watch', '核对换更簿', checked('watch'));

export const config = m.finish({
    skill: { actors: ['agrius'] },
    break: { actors: ['agrius'] },
    fork: { actors: ['irene'] },
    seal: { actors: ['cato'] },
    road: { actors: ['irene', 'cato', 'agrius'], required: 3 }
});
