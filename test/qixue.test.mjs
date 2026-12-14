import test from 'node:test';
import assert from 'node:assert/strict';
import { qixueFan, qixueFacing, qixueTargets } from '../rules/qixue.js';
import { HEX_NEIGHBORS } from '../rules/hex.js';
import { canonicalHexEdgeKey } from '../rules/surfaces.js';

const target = { q: 4, r: -7 };
function shift(origin, direction, steps = 1) {
    const [dq, dr] = HEX_NEIGHBORS[(direction + 6) % 6];
    return { q: origin.q + dq * steps, r: origin.r + dr * steps };
}
const key = ({ q, r }) => q + ',' + r;
for (let d = 0; d < 6; d++) {
    test('泣血朝向 ' + d + '：五格、出刀缺口、倍率、顺序与远攻分界', () => {
        const origin = shift(target, d, -1);
        assert.equal(qixueFacing(origin, target), d);
        const slots = qixueFan(origin, target);
        assert.deepEqual(slots.map(key), HEX_NEIGHBORS.map((_, i) => key(shift(target, i))).filter(k => k !== key(origin)));
        assert.equal(slots.reduce((sum, s) => sum + Math.round(100 * s.multiplier), 0), 230);
        const values = new Map(slots.map(s => [key(s), s.multiplier]));
        for (const [i, k] of [[0, .66], [-1, .38], [1, .38], [-2, .44], [2, .44], [3, undefined]]) {
            assert.equal(values.get(key(shift(target, d + i))), k);
        }
        // A non-axial shot nearest d; then on the exact bisector, pick d+1, even for 5 → 0.
        assert.deepEqual(qixueFan(shift(shift(origin, d, -1), d + 1, -1), target), slots);
        assert.equal(qixueFacing(shift(origin, d + 1, -1), target), (d + 1) % 6);
    });
}

test('换位后保留发动时的朝向；地图边缘、盟军、同阵营与溃灭单位不受伤；合法中立单位可被波及', () => {
    const attacker = { camp: 'crown', tile: target, hp: 100 };
    const state = { tileMap: new Map(), factions: { crown: {}, petra: {}, guard: {}, neutral: {} },
        diplomacy: { crown: { petra: 'ally', guard: 'enemy' } } };
    for (const [i, camp] of ['guard', 'petra', 'crown', 'guard', 'neutral', 'guard'].entries()) {
        const tile = { ...shift(target, i), unit: { camp, hp: i === 5 ? 0 : 100 } };
        state.tileMap.set(key(tile), tile);
    }
    const hits = () => [...qixueTargets(state, attacker, shift(target, 3, 2), target)].map(h => h.multiplier);
    assert.deepEqual(hits(), [.66, .44]);
    state.tileMap.delete(key(shift(target, 0)));
    assert.deepEqual(hits(), [.44]);
    assert.deepEqual(qixueFan(target, target), []);
    assert.deepEqual(qixueFan(null, target), []);
});

test('中立 AI 的泣血仍限于中立管区', () => {
    const camp = { id: 'neutral', controller: 'ai' };
    const state = { tileMap: new Map(), factions: { neutral: camp, player1: {} } };
    for (const d of [0, 1]) {
        const tile = { ...shift(target, d), unit: { camp: 'player1', hp: 80 }, isCity: true,
            districtId: d + 1, camp: d === 0 ? camp : 'player1' };
        state.tileMap.set(key(tile), tile);
    }
    const hits = [...qixueTargets(state, { camp }, shift(target, 3), target)];
    assert.deepEqual(hits.map(h => h.multiplier), [.66]);
});

test('宫墙挡住近战扇刃，但不挡炮兵的溅射', () => {
    const origin=shift(target,3);
    const rear={...shift(target,0),unit:{camp:'guard',hp:100}};
    const side={...shift(target,1),unit:{camp:'guard',hp:100}};
    const state={tileMap:new Map([[key(rear),rear],[key(side),side]]),
        factions:{crown:{},guard:{}},diplomacy:{crown:{guard:'enemy'}},
        _campaignBlockedEdges:new Set([canonicalHexEdgeKey(target,rear)])};
    const hit=type=>[...qixueTargets(state,{type,camp:'crown',tile:origin},origin,target)].map(h=>h.multiplier);
    assert.deepEqual(hit('infantry'),[.38]);
    assert.deepEqual(hit('archer'),[.66,.38]);
});
