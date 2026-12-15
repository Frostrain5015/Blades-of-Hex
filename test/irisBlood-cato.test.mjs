import test from 'node:test';
import assert from 'node:assert/strict';
import {
    CATO_FALLEN, CHAPEL_LOST, FINISHED_IN_TIME, IRIS_FINALE_LEADERS, IRIS_FINALE_REQUIRED_LEADERS, applyCatoPenalty, finaleStars
} from '../campaign/content/irisBlood/finaleConditions.js';
import { afterCatoFalls, battleLines, scenes } from '../campaign/content/irisBlood/finaleScript.js';

test('卡托属于剧情阵容，但不是三名必保将领之一', () => {
    assert.equal(IRIS_FINALE_LEADERS.cato, '卡托');
    assert.deepEqual(Object.keys(IRIS_FINALE_REQUIRED_LEADERS), ['adrian', 'marcus', 'agrius']);
});

test('实际阵亡仅扣一次；圣堂、时限仍独立判断，胜利保底一星，失败不获星', () => {
    const flags = new Set([CATO_FALLEN]);
    for (const [ids, stars, expected] of [
        [['chapel', 'time'], 3, 2], [['chapel'], 2, 1], [['time'], 2, 1], [[], 1, 1], [[], 0, 0]
    ]) {
        const original = Object.freeze({ stars, completedOptionalObjectives: ids });
        assert.equal(applyCatoPenalty(original, new Set()), original);
        const scored = applyCatoPenalty(original, flags);
        assert.equal(scored.stars, expected);
        assert.equal(scored.completedOptionalObjectives, ids);
        assert.equal(applyCatoPenalty(scored, flags), scored);
    }
});

test('隐蔽的星级判定与任务成功数无关', () => {
    assert.equal(finaleStars(true,new Set([FINISHED_IN_TIME])),3);
    assert.equal(finaleStars(true,new Set(['treasury',FINISHED_IN_TIME])),3);
    assert.equal(finaleStars(true,new Set(['treasury'])),2);
    assert.equal(finaleStars(true,new Set([FINISHED_IN_TIME,CHAPEL_LOST])),2);
    assert.equal(finaleStars(true,new Set(['treasury',CHAPEL_LOST])),1);
    assert.equal(finaleStars(false,new Set([FINISHED_IN_TIME])),0);
});

test('阵亡分支三句战中对白，卡托不再应答、立于殿前或监印；重试不受影响', () => {
    assert.deepEqual(battleLines.catoFall.map(b => b.name), ['塞维鲁', '马库斯', '阿德里安']);
    const before = JSON.stringify({ scenes, battleLines });
    for (const spec of [scenes.empty, scenes.print, scenes.tomb,
        { beats: battleLines.flank }, { beats: battleLines.betrayal }]) {
        const after = afterCatoFalls(spec);
        assert.ok(after.beats.length);
        assert.ok(!JSON.stringify(after).includes('卡托'));
    }
    assert.equal(JSON.stringify({ scenes, battleLines }), before);
    assert.ok(scenes.empty.beats.some(b => b.text.includes('请卡托将军亲自监印')));
});
