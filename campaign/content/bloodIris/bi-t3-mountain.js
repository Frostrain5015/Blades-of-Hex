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
m.objective(
    'test',
    '打掉三面练习旗',
    '北坡用步队对骑队，林边用炮对步，南滩骑队近身压炮。击倒三队即可。',
    [
        [-2, -2],
        [0, 1],
        [0, 5]
    ],
    true
);
m.area('ridge', disk([2, -4]));
m.area('bank', disk([1, 4]));
m.objective('switch', '换防，南北各留两队', '山脊和河滩各站两队，保持到下轮开始。山地费时，林中可以抵挡远程攻击。', [
    ...disk([2, -4]),
    ...disk([1, 4])
]);
m.objective('retake', '夺下东营，守住西营', '夺取东营，保住西营。同时控制两营至下轮。可让学员绕回西岭报信。', [
    [7, 0],
    [-8, 2]
]);
m.on(
    'field',
    [],
    state('@field', 'canMove'),
    floor('@pupils'),
    say('marcus', '扎营前有半天。对面三个靶队，提图斯去北坡，妮娅去树林，艾利安走南滩。'),
    say('nia', '要是碰上他们换了位置呢？'),
    say('marcus', '那就换你们的位置。打下三旗，再听号换防。老规矩，倒地的算出局。')
);
for (const [id, target, line] of [
    ['titus', 'horse', '让骑队自己过来，山坡上他们走不远。'],
    ['nia', 'foot', '刚好两格。再退一步才真够不着了。'],
    ['elian', 'gun', '南滩是平地，我能一轮绕过去。']
]) {
    m.on('answer_' + id, hit(id, target), add('answers'), morale(id, 3), say(id, line));
}
m.on(
    'horn',
    group('field'),
    open('switch'),
    mark('test'),
    wave(foe('rebel', 3, -5, 'cavalry'), foe('reed', 4, 4, 'archer')),
    say('marcus', '号响了，山脊、河滩各两个，守过对面一轮。谁有空再看看山背面。')
);
m.side(
    'slate',
    [2, -6],
    '提图斯登北坡观测',
    ['titus'],
    [say('titus', '二十七辆车，少了一辆。等等，车夫在追一条狗。教头，这也记？'), say('marcus', '记。有人往回走，就别写全村逃散。')],
    true
);
m.side(
    'relay',
    [-5, -4],
    '三名学员之一回西岭报信',
    ['titus', 'nia', 'elian'],
    [
        wave(friend('cook', -9, 2), friend('driver', -8, 3, 'cavalry')),
        say('marcus', '营里做饭的两个人也举了旗。谁给他们的？'),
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
    say('nia', '要是城里的人也学过这几招呢？'),
    say('marcus', '明天你就知道了。')
);
m.on(
    'raid',
    [active('switch'), { kind: 'turnStarted' }, count('ridge', 2), count('bank', 2)],
    open('retake'),
    open('relay', 'relay'),
    mark('switch'),
    wave(foe('raider', -9, 4, 'cavalry'), foe('raid_two', -7, 0)),
    say('elian', '西营后面怎么也有旗？'),
    say('marcus', '你们盯着山，我把守家的也借走了。现在想个办法把两座营都留下来。')
);
m.protect('marcus', '教头出局，演习中止。');
m.star('answers', '三名学员各打中自己的克制目标', compare('answers', 3));
m.star('slate', '登上山背面记录车队', checked('slate'));

export const config = m.finish();
