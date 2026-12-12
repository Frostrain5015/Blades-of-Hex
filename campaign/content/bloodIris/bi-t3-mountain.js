import {
    say,
    active,
    checked,
    group,
    hit,
    count,
    owned,
    compare,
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
    20,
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
    '东进的路上横着一道山岭。骑兵上坡跑不动，步兵一出林子就被人看个正着——明天真要翻山，这些都得拿命去试。马库斯不肯：趁扎营前还有半天，他让提图斯、妮娅、艾利安三个新兵各挑一个对手，先把山南山北的克制关系练熟。你指挥红旗这一方，替他把这场演习打赢。',
    '先让三名学员各击败自己克制的对手：提图斯对北坡骑兵、妮娅对林边步兵、艾利安对南滩炮兵。号声一响，分兵到北坡和南滩两处光圈、各站两队守过一轮。最后攻入东营，同时保住左边的西营。',
    '教头马库斯出局即失败，20 轮内须完成。号声后对面会绕袭西营——出发前留人看家，或派一名学员回西岭报信，营里会派两队来帮守。'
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
    '让提图斯、妮娅或艾利安中的一人走到西岭。营里的人收到消息，就会派两支队伍来帮你守西营。',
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
m.star('answers', '三名学员各打中自己的克制目标', compare('answers', 3));
m.star('slate', '登上山背面记录车队', checked('slate'));

export const config = m.finish({
    test: { actors: ['titus', 'nia', 'elian'] },
    slate: { actors: ['titus'] },
    relay: { actors: ['titus', 'nia', 'elian'] },
    switch: { zone: true }
});
