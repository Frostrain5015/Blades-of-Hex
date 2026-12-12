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
    { name: '封宫近卫', away: 'aureliaKingdom', budget: 12, timeout: '宫门落闩，国玺留在了王都。' }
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
m.objective('skill', '阿格里乌斯发动「泣血」', '选中阿格里乌斯，发动主动技，消耗部分生命强化下一击。', [], true, true, 'agrius');
m.objective('break', '用阿格里乌斯攻击门卫', '攻击门廊中的任一队，再清空三队门卫。', [
    [-4, 0],
    [-3, 0],
    [-4, 1]
]);
m.objective('fork', '伊蕾妮选一条撤离路线', '北门可以调开守军，南门能接走伤兵。第一道门开启后另一道落闩。', [
    [0, -4],
    [-2, 4]
]);
m.objective('seal', '卡托携玺通过门廊', '夺回正门，让卡托到东边的交接点。', [
    [2, 0],
    [4, 0]
]);
m.objective('road', '三人出东门', '伊蕾妮走东北，卡托走正东，阿格里乌斯走东南。抵达者立即离场。', [
    [9, -2],
    [8, 0],
    [7, 2]
]);
m.on(
    'remember',
    [],
    set('sealed', false),
    state('@barrier', 'canAct'),
    state('@barrier', 'invulnerable', true),
    note('三年前，暮夏。宫门外。阿格里乌斯的左肩还在流血。'),
    say('varo', '统领，宫里有急令。关门，等医官出来。'),
    say('agrius', '我才送他进去。他说还缺个助手。'),
    say('varo', '门一开，里面几百人会一起往外涌。您能认出哪一个是助手？'),
    say('agrius', '认得。是我。'),
    note('选中阿格里乌斯，发动「泣血」。门卫在等瓦罗下令，这是你的机会。')
);
m.support('trail', buff('irene', 'old_road', '旧路', { spdFlat: 2 }));
m.on(
    'blood',
    { kind: 'skillUsed', target: { unit: 'agrius' } },
    open('break'),
    mark('skill'),
    state('@barrier', 'invulnerable'),
    say('agrius', '门廊的人，退到我后面来！')
);
m.on('strike', [active('break'), hit('agrius', '@barrier')], set('strike'), heal('agrius', 25));
m.on(
    'gap',
    [active('break'), group('barrier')],
    open('fork', 'north', 'south'),
    mark('break'),
    say('irene', '北门有值房钥匙。南边有人被压在门下。只能先抬一边。')
);
m.side('watch', [-2, -5], '查北值房换更簿', null, [say('guard', '我交班的时候，丧钟还没响。你说这上头怎么已经写着先王了？')], true);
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
            ? [remove('deputy'), remove('high'), say('irene', '我照着换更簿念名字。他们真走了。')]
            : [
                  heal('agrius', 45),
                  wave(friend('orderly', -1, 5, 'infantry', 1)),
                  say('irene', '医官的助手在南门。他说先王已经凉了。')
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
    say('cato', '把玺放进匣底。小心，刚磕掉了两瓣。伊蕾妮走东北，南边交给统领，我走中间。')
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
    say('agrius', '我送他们到东门，又回去了。瓦罗隔着门缝，递给我一只鞋。您的鞋。'),
    say('adrian', '我把它卡在门底下。怕你回来，门已经关了。'),
    say('agrius', '我这些年总在想，您是不是在屋里喊过我。'),
    say('adrian', '喊了。你走得太远了。')
);
m.star('skill', '由阿格里乌斯亲自打破封锁', compare('strike'));
m.star('watch', '核对换更簿', checked('watch'));

export const config = m.finish();
