import {
    say,
    note,
    status,
    checked,
    picked,
    alive,
    present,
    owned,
    compare,
    record,
    round,
    set,
    mark,
    open,
    state,
    remove,
    gold,
    heal,
    buff,
    fail,
    wave,
    squad,
    mission
} from './mission.js';

import { petra } from './petra.js';
const m = mission(4, 18, petra, {
    player: 'petra',
    enemy: 'expedition',
    home: 'petraAutonomy',
    away: 'aureliaKingdom',
    budget: 22,
    timeout: '东道口已被包围，最后一辆车没能出城。'
});
const home = (id, q, r, type, actor) => squad(id, 'petra', [q, r], type, 1, 100, actor);
const red = (id, q, r, type, rank = 0) => squad(id, 'expedition', [q, r], type, rank);
m.deploy(
    home('cato_defender', 0, 0, 'infantry', 'cato'),
    home('irene_courier', 1, 0, 'cavalry', 'irene'),
    home('petra_gate_guard', -3, 0, 'infantry', 'captain'),
    home('wall', -3, -1),
    home('arch', -2, 1, 'archer'),
    home('north', -2, -4, 'archer'),
    home('south', -3, 4, 'cavalry'),
    home('rear', 5, 0),
    home('refugees', -1, 0, 'infantry', 'porter'),
    home('second', -3, 2),
    red('probe', -6, 0),
    red('bow', -7, 1, 'archer'),
    red('ride', -5, -3, 'cavalry'),
    red('rush', -8, 5, 'cavalry')
);
m.variables({ evacuated: false }, 'campaign');
m.variables({ held: false });
m.objective(
    'papers',
    '清理三处档案，保住主城',
    '卡托或伊蕾妮去税库、军籍处、往来函室。守住城心到第十一轮，二人必须生还。',
    [
        [-1, 1],
        [0, -1],
        [2, 0]
    ],
    true
);
m.objective(
    'beacons',
    '南北各点一处烽火',
    '让守军分头去两翼。第一处给护送队加速，第二处打开东道。',
    [
        [-1, -6],
        [-4, 5]
    ],
    true
);
m.objective('escape', '伊蕾妮送匣出东道', '让伊蕾妮经东堡去密道。船户也可以从南渡撤走。', [[8, 0]], false, true, 'irene_courier');
m.objective('hold', '坚守到第十一轮，卡托回城', '保住主城。卡托回城心西侧接应断后者。', [[-1, 0]]);
m.objective('boat', '船户先从南渡撤走', '把船户送到东南渡口。', [[5, 3]], true, false, 'refugees');
m.on(
    'sealed',
    [],
    set('evacuated', false),
    state('refugees', 'canAttack'),
    say('captain', '西门落闩了。外面有个车夫，想进来找他弟弟。'),
    say('cato', '不开。你弟弟也在外头，队长。我知道。'),
    say('irene', '那我去把他名字勾掉？'),
    say('cato', '把整本烧了。税库、军籍、往来函。先让两头的烟升起来，城里人认得路。')
);
m.support('grain', gold(12, 'petra'));
m.point('refuge', [5, 3], '船户渡河', ['refugees']);
m.on(
    'boats',
    picked('refuge'),
    set('evacuated'),
    mark('boat'),
    remove('refugees'),
    gold(8, 'petra'),
    say('porter', '头一船都是孩子。剩下的钱还给守门的，他弟弟搭了我的车。')
);
for (const [id, pos, actor, line] of [
    ['tax_register', [-1, 1], 'irene', '借了粮的村子都在这里。烧掉以后，他们拿什么来讨？'],
    ['garrison_roll', [0, -1], 'cato', '我签的征发令也放进去。往后若有人追问，叫他们找我。'],
    ['family_letters', [2, 0], 'irene', '信的下半截是付饷印。我把信留下，您就当没看见。']
]) {
    m.point(id, pos, '清理档案', ['cato_defender', 'irene_courier'], true, id === 'family_letters');
    m.on('burn_' + id, picked(id), say(actor, line));
}
for (const [id, pos] of [
    ['north_beacon', [-1, -6]],
    ['south_beacon', [-4, 5]]
]) {
    m.point(id, pos, '点燃烽火');
    m.on(
        'light_' + id,
        picked(id),
        buff('refugees', id, '认路', { spdFlat: 1 }),
        heal('petra_gate_guard', 20),
        note('烽火升起。船户移动力增加一点，西门守备队恢复两成生命。')
    );
}
m.on('smoke', [checked('north_beacon'), checked('south_beacon')], mark('beacons'), buff('wall', 'backs', '背城', { defPct: 22 }));
m.on('ash', [checked('tax_register'), checked('garrison_roll'), checked('family_letters')], mark('papers'));
m.point('tunnel', [8, 0], '送出封蜡匣', ['irene_courier'], false);
m.on(
    'east',
    [status('papers'), status('beacons')],
    open('hold'),
    open('escape', 'tunnel'),
    say('cato', '匣给你。东堡再往东两格，墙里那条缝。走时把灯留给我。'),
    say('irene', '留灯做什么？'),
    say('cato', '让他们在城外看得见，还有人坐在这间屋里。')
);
m.on('out', picked('tunnel'), remove('irene_courier'), mark('escape'), say('irene', '城墙上最后一盏灯，我走到河对岸还能看见。'));
m.area('desk', [[-1, 0]]);
for (const [n, units] of [
    [3, [red('wing', -6, -6, 'cavalry'), red('bridge', -9, 6), red('crew', -8, 2, 'archer')]],
    [5, [red('raid', 7, -6, 'cavalry'), red('scouts', 6, -6), red('field', -8, -1, 'archer', 1)]],
    [7, [red('cut', 4, 6, 'cavalry'), red('ford', 3, 6), red('middle', -7, 0, 'infantry', 1)]],
    [9, [red('veteran', -7, 1, 'infantry', 2), red('horse', -6, -1, 'cavalry', 1), red('column', -8, 1, 'archer', 1)]]
])
    m.on(
        'wave_' + n,
        round(n),
        wave(...units),
        note(
            {
                3: '两翼来人，西门守军还能退到内城。',
                5: '东堡北面出现骑队，密道口有危险。',
                7: '南渡有人截路，船户还来得及走。',
                9: '西门的第二班守兵上城。再撑两轮。'
            }[n]
        )
    );
m.on('dawn', round(11), set('held'));
m.on('city_lost', owned([0, 0], 'expedition'), fail('西门失守，来不及清空档案厅了。'));
m.protect('cato_defender', '卡托没能守到撤离。');
m.protect('irene_courier', '封蜡匣留在了城里。');
m.ending(
    'light',
    [status('escape'), compare('held'), present('cato_defender', 'desk')],
    'hold',
    '第三十七天，西门终于塌了。城头挂的仍是那面角上缝着红布的黄旗。',
    say('captain', '还有个消息。发饷处今天开门，来了十几户，手里都没有凭据。'),
    say('cato', '让他们在门上记名字。'),
    say('captain', '档案厅的门都拆去烧了。'),
    say('cato', '那就刻在西门上。我第一个签。')
);
m.star('boats', '送船户过南渡', record('evacuated'));
m.star('guard', '西门守备队生还', alive('petra_gate_guard'));

export const config = m.finish();
