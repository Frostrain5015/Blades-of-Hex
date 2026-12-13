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
const m = mission(4, petra, {
    player: 'petra',
    enemy: 'expedition',
    home: 'petraAutonomy',
    away: 'aureliaKingdom',
    budget: 22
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
m.briefing(
    '佩特拉被围的第三十七天，西门里又排起了长队。最早来的人天没亮就守在门洞里，怀里揣着家人的衣裳，等着认一认从城外送回来的伤兵。',
    '在王都发来的公文里，佩特拉是一座抗命不肯交粮的城。守将卡托手里也有一本账。哪家开过仓，哪家借过车，哪家的儿子上了城墙，城里靠着这些人撑到今天，欠他们的每一笔，他都让书记仔细记下了。',
    '这几天，来找卡托的人渐渐换了问法。先前还问欠下的饷钱几时能发，如今只问，等王军进了城，他们一家老小还能不能留在家里。'
);
m.objective(
    'papers',
    '销毁城内三处档案',
    '选卡托或伊蕾妮，走到税库、军籍处和信件室。每到一处会自动处理档案。两人可以分头走，也可以由一人跑完三处。',
    [
        [-1, 1],
        [0, -1],
        [2, 0]
    ],
    true
);
m.objective(
    'beacons',
    '点亮两座烽火台',
    '选一队开场就有的黄旗守军，走到北边或南边的烽火台，站上去就会点火。另一座也要点亮，可以换一队去。',
    [
        [-1, -6],
        [-4, 5]
    ],
    true
);
m.objective(
    'escape',
    '送伊蕾妮从密道出城',
    '密道已经打开。选中伊蕾妮，带她穿过东堡，走到最右边的密道入口。她会带着密匣自动离开。',
    [[8, 0]],
    false,
    true,
    'irene_courier'
);
m.objective(
    'hold',
    '让卡托回城接应',
    '把卡托移到主城中心左边一格，让他留在那里。守住主城，等伊蕾妮出城。最早在第 11 轮完成任务。',
    [[-1, 0]]
);
m.objective(
    'boat',
    '帮船户带百姓渡河',
    '选中船户，让他走到右下方的渡口。他不能攻击，需要有人替他清路。城头的火光或许能帮他认路。',
    [[5, 3]],
    true,
    false,
    'refugees'
);
m.on(
    'sealed',
    [],
    set('evacuated', false),
    state('refugees', 'canAttack'),
    say('captain', '开门！把西门打开！那辆车上是我弟弟，他还在外头！'),
    say('cato', '门闩谁都不许碰。'),
    say('captain', '是您派他出去运粮的！他走的时候说怕，我还笑他——我说卡托大人亲口答应了，会等他回来！'),
    say('cato', '……我答应过他。'),
    note('城下又是两声鞭子。车夫们被押上北面的路。队长抓着门闩的手没有松。'),
    say('irene', '老师，王军是照着单子抓人的。税库里有车夫的名字，军籍上有各家的住址，连家书咱们都留着底。'),
    say('cato', '跟我去烧。把我的征粮令留下，谁要问责，叫他来找我。'),
    say('captain', '那还在往城外跑的人呢？天都快黑了，他们摸不着渡口。'),
    say('cato', '你弟弟教过船户认城头的火光。把南北两座烽火台点起来。队长——咱们还来得及接他们。'),
    note('你指挥黄旗守军。蓝圈标出能处理档案的人，金圈标出档案的位置。点右上角「任务目标」查看全部任务和进度。')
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
    say('porter', '把孩子抱稳了。好，最后一个——开船！'),
    say('porter', '劳驾，给守门的队长捎句话：他弟弟从北路溜出来了，刚才还在这儿帮我推船呢。')
);
for (const [id, pos, actor, line] of [
    ['tax_register', [-1, 1], 'irene', '这一页上，十七个村子借过粮给咱们。烧了这本账，往后他们找谁要钱去？'],
    ['garrison_roll', [0, -1], 'cato', '这本名册，是他弟弟一笔一画誊的。你看，把自己的名字写得这么大。拿火来。'],
    ['family_letters', [2, 0], 'irene', '信上写着他家住哪儿，底下盖着领钱用的印。上半截烧了就好。下半截……我想给他妹妹留着，那是她哥哥的饷。']
]) {
    m.point(
        id,
        pos,
        { tax_register: '销毁税库账册', garrison_roll: '销毁军籍', family_letters: '处理家书' }[id],
        ['cato_defender', 'irene_courier'],
        true,
        id === 'family_letters'
    );
    m.on('burn_' + id, picked(id), say(actor, line));
}
for (const [id, pos] of [
    ['north_beacon', [-1, -6]],
    ['south_beacon', [-4, 5]]
]) {
    const tower = id === 'north_beacon' ? '北烽火台' : '南烽火台';
    m.point(id, pos, '点亮' + tower);
    m.on(
        'light_' + id,
        picked(id),
        buff('refugees', id, '识途', { spdFlat: 1 }),
        heal('petra_gate_guard', 20),
        note(tower + '亮了。船户每轮的移动力增加 1 点，西门守备队恢复 20% 生命。')
    );
}
m.on('smoke', [checked('north_beacon'), checked('south_beacon')], mark('beacons'), buff('wall', 'backs', '坚守', { defPct: 22 }));
m.on('ash', [checked('tax_register'), checked('garrison_roll'), checked('family_letters')], mark('papers'));
m.point('tunnel', [8, 0], '送出封蜡匣', ['irene_courier'], false);
m.on(
    'east',
    [status('papers'), status('beacons')],
    open('hold'),
    open('escape', 'tunnel'),
    say('captain', '南北两头的火都起来了！东堡回了信号，密道开了！'),
    say('cato', '伊蕾妮，这匣子里是先王留给他儿子的东西。过了东堡，沿墙往东，亲手交给阿德里安。'),
    say('irene', '您跟我走。那条道我走过，两个人挤一挤能过去。'),
    say('cato', '就因为你走过，我才放心。把灯留给我吧。'),
    say('irene', '都什么时候了，您还要在这儿批公文？'),
    say('cato', '你小时候，夜里从河对岸回家，总要先找这扇窗户，看见灯才肯过河。今晚过河的人多。我给他们也留一盏。')
);
m.on(
    'out',
    picked('tunnel'),
    remove('irene_courier'),
    mark('escape'),
    say('irene', '船家，慢一点。就一下。过了这个弯，我就看不见老师那扇窗了。')
);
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
                3: '王军从西北和西南同时逼近。西门守不住时，可以退回主城。主城中心不能落到王军手里。',
                5: '东堡北面出现了王军骑兵。伊蕾妮要从这条路出城，留意密道口。',
                7: '王军已到南边的渡口。还没撤走的船户需要有人护送。',
                9: '王军又向西门增派了三队人。守到第 11 轮，让卡托留在主城中心左边的接应点。'
            }[n]
        )
    );
m.on('dawn', round(11), set('held'));
m.on('city_lost', owned([0, 0], 'expedition'), fail('王军占领了主城中心。西门可以放弃，主城中心必须一直由黄旗守军控制。'));
m.protect('cato_defender', '卡托没能守到撤离。');
m.protect('irene_courier', '封蜡匣留在了城里。');
m.ending(
    'light',
    [status('escape'), compare('held'), present('cato_defender', 'desk')],
    'hold',
    '第三十七天，西门终于塌了。城头挂的仍是那面角上缝着红布的黄旗。',
    say('captain', '大人，来领钱的人把路都堵了。一听说您烧了账本，磨坊那位老太太差点把我从城墙上推下去。'),
    say('cato', '她骂得对。她儿子替我守了一个月的门，一个铜子都没拿到。'),
    say('captain', '那现在拿什么给他们作凭据？档案厅的门都拆下来烧了。'),
    say('cato', '西门总还在。拿把凿子来。愿意留名的，写上我们欠他多少。'),
    say('captain', '明早王军进来，头一个看见的就是这扇门！'),
    say('cato', '好。第一行刻大些，刻我的名字。')
);
m.sideStar('boats', 'boat');
m.holdStar('guard', '西门守备队生还', '保护西门守备队直到本关结束。可以让他们撤离西门。', 'hold', alive('petra_gate_guard'));

export const config = m.finish({
    papers: { actors: ['cato_defender', 'irene_courier'], required: 3 },
    beacons: { required: 2 },
    escape: { actors: ['irene_courier'] },
    hold: { actors: ['cato_defender'] },
    boat: { actors: ['refugees'] }
});
