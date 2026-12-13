import {
    say,
    active,
    group,
    hit,
    count,
    owned,
    add,
    mark,
    open,
    state,
    morale,
    floor,
    wave,
    foe,
    friend,
    disk,
    mission
} from './mission.js';

const m = mission(
    3,
    {
        placeNames: [
            { q: -8, r: 2, text: '西营' },
            { q: 7, r: 0, text: '东营' }
        ],
        cities: [
            [-8, 2, 'crown'],
            [7, 0, 'guard', 0, 45]
        ],
        villages: [
            [2, -6],
            [-5, 5],
            [6, 2, 2]
        ],
        woods: [
            [-6, 3, 2],
            [-2, 1],
            [1, 4, 2],
            [5, -4],
            [-4, -5],
            [9, -3],
            [4, 6]
        ],
        ridges: [
            [-2, -3, 2],
            [1, -6],
            [3, 1],
            [5, -6],
            [-8, 1],
            [-8, 6]
        ],
        trenches: [
            [4, 0],
            [5, 0],
            [6, 0]
        ]
    },
    { name: '对练队', budget: 8, difficulty: 0.55 }
);
m.deploy(
    friend('titus', -5, -2),
    friend('nia', -5, 1, 'archer'),
    friend('elian', -5, 5, 'cavalry'),
    friend('marcus', -7, 2),
    friend('south', -7, 4),
    friend('north', -6, -1, 'archer'),
    friend('west', -6, 2, 'cavalry'),
    foe('horse', -2, -2, 'cavalry', 0, 52),
    foe('foot', 0, 1, 'infantry', 0, 48),
    foe('gun', 0, 5, 'archer', 0, 60),
    foe('high', 5, -4, 'archer'),
    foe('reserve', 6, 0),
    foe('screen', 4, 0, 'cavalry'),
    foe('camp', 7, 0)
);
m.team('field', 'horse', 'foot', 'gun');
m.team('pupils', 'titus', 'nia', 'elian');
m.variables({ answers: 0 });
m.briefing(
    '粮车进了东库，提图斯总算能把那张回执交出去。驿丞接过来，歪着头看了半天，才看清挤在格子外面的那行小字。东境巡道队。那几个在路上拦他们的人，也在这里领饷。',
    '再往东，驿道便钻进了山里。马库斯带来的新兵大多生在平原，头一回见到这样的路。隔着山涧，两边的人说话都听得清，真要从这头走到那头，得绕过大半座山。',
    '明日就要翻岭。离天黑还有半日，马库斯让人卸了行装，把营里的旗子分了分。新兵们一听要比试，立刻来了精神。至于晚上扎营还有多少活儿，谁也没顾上问。'
);
m.objective(
    'test',
    '击败三支练习队',
    '试试让提图斯对付北坡的骑兵，妮娅攻击林边的步兵，艾利安绕到南边对付炮兵。其他队伍也可以帮忙。',
    [
        [-2, -2],
        [0, 1],
        [0, 5]
    ],
    true
);
m.area('ridge', disk([2, -4]));
m.area('bank', disk([1, 4]));
m.objective(
    'switch',
    '分守北坡和南滩',
    '上方山坡和下方河滩各有一个金色光圈。两处要同时各站至少两队，然后点「结束回合」——下一轮开始时两边都还守着，才算换防成功。',
    [...disk([2, -4]), ...disk([1, 4])]
);
m.objective(
    'retake',
    '守住西营，夺取东营',
    '让一队人攻入东营中心。下一轮开始时，左边的西营和右边的东营都要挂着红旗。西营失守了还能夺回来。',
    [
        [7, 0],
        [-8, 2]
    ]
);
m.on(
    'field',
    [],
    state('@field', 'canMove'),
    floor('@pupils'),
    say('marcus', '明天真要进山了。今天这场，谁把对面三面旗都带回来，晚上的排水沟就免了。'),
    say('elian', '教头，您瞧好吧。我那匹马，跑起来连汗都不出。'),
    say('nia', '上回你也这么说。结果呢？你在前头拉，我在后头推，你那匹宝贝倒是省了力气。'),
    say('marcus', '所以这回你走南边平地，骑兵上坡吃亏。提图斯上北坡，妮娅盯林子边。去吧，天黑前我还得验沟。')
);
for (const [id, target, line] of [
    ['titus', 'horse', '刚才它冲下来，我心都提到嗓子眼了。可一上坡……它的马还没我跑得快！'],
    ['nia', 'foot', '你再往林子里退一步，我就够不着你了。可惜，你退晚了。'],
    ['elian', 'gun', '妮娅你看这边！我全程没下马！']
]) {
    m.on('answer_' + id, hit(id, target), add('answers'), morale(id, 3), say(id, line));
}
m.on(
    'horn',
    group('field'),
    open('switch'),
    mark('test'),
    wave(foe('rebel', 3, -5, 'cavalry'), foe('reed', 4, 4, 'archer')),
    say('marcus', '号声响了。对面这是要来抢旗。北坡、南滩都得守住——谁也别急着回来领赏。')
);
m.side(
    'slate',
    [2, -6],
    '让提图斯去山背面看看',
    '选中提图斯，走到北坡上方的观测点。他能在那里看见山道上的车队。',
    ['titus'],
    [say('titus', '二十七辆车……少了一辆。等等，那个车夫在追一条狗。教头，这也记？'), say('marcus', '记。有人往回走，就不能写全村逃散。照实写。')],
    true
);
m.side(
    'relay',
    [-5, -4],
    '派一名学员回去报信',
    '让提图斯、妮娅或艾利安中的一人走到西岭报信。营里收到消息，或许会派人来帮守西营。',
    ['titus', 'nia', 'elian'],
    [
        wave(friend('cook', -9, 2), friend('driver', -8, 3, 'cavalry')),
        say('marcus', '营里做饭的两个人也举了旗。谁给他们的旗？'),
        say('titus', '我让他们把围裙翻过来。背面是红的。')
    ],
    false,
    false
);
m.ending(
    'camp',
    [active('retake'), { kind: 'turnStarted' }, owned([7, 0]), owned([-8, 2])],
    'retake',
    '当天傍晚，前卫把山脊、林带和两座营都画进了图里。山背后的那条路只画了一半。',
    say('nia', '赢了！教头，今晚这沟归谁挖？'),
    say('marcus', '归我。愿赌服输。'),
    say('nia', '那我给您打灯。明天到了佩特拉，对面的人，可不会等咱们吹完号再动手。')
);
m.on(
    'raid',
    [active('switch'), { kind: 'turnStarted' }, count('ridge', 2), count('bank', 2)],
    open('retake'),
    open('relay', 'relay'),
    mark('switch'),
    wave(foe('raider', -9, 4, 'cavalry'), foe('raid_two', -7, 0)),
    say('elian', '教头！西营冒烟了！他们什么时候绕到咱们背后去的？'),
    say('marcus', '出发前我问你，要不要留两个人看家。你怎么答的？'),
    say('elian', '……我这就回去。您等着，我把人追回来。')
);
m.protect('marcus', '教头出局，演习中止。');
m.sideStar('relay', 'relay');
m.sideStar('slate', 'slate');

export const config = m.finish({
    test: { actors: ['titus', 'nia', 'elian'] },
    slate: { actors: ['titus'] },
    relay: { actors: ['titus', 'nia', 'elian'] },
    switch: { zone: true }
});
