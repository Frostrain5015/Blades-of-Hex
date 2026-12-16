import assert from 'node:assert/strict';
import {
    getCardAttackAreaTiles,
    getUnitAttackAreaTiles,
    resolveTargetingPreview,
    isResolvedTargetingCandidate,
    TARGET_INTENTS,
    TARGET_SHAPES
} from '../rules/targeting.js';

const camps = {
    player1: { id: 'player1', name: '甲' },
    player2: { id: 'player2', name: '乙' }
};

function tile(q, r, extra = {}) {
    return { q, r, s: -q - r, x: q * 50, y: r * 50, terrain: 'plain', ...extra };
}

function unit(id, camp, extra = {}) {
    return { id, camp, type: 'infantry', hp: 100, canAct: true, ...extra };
}

function state(tiles, extra = {}) {
    const tileMap = new Map(tiles.map(t => [`${t.q},${t.r}`, t]));
    for (const t of tiles) if (t.unit) t.unit.tile = t;
    return {
        tiles,
        tileMap,
        factions: { player1: camps.player1, player2: camps.player2 },
        currentCamp: camps.player1,
        skirmishFog: false,
        weather: 'clear',
        mechanics: { weatherEffects: true, fortifications: true },
        ...extra
    };
}

const own = tile(0, 0, { unit: unit('own', camps.player1) });
const enemy = tile(1, 0, { unit: unit('enemy', camps.player2) });
const empty = tile(0, 1);
const occupied = tile(-1, 1, { unit: unit('occupied', camps.player1) });
let gs = state([own, enemy, empty, occupied]);

let preview = resolveTargetingPreview(gs, { cardId: 'airdrop', targeting: 'emptyTile' });
assert.equal(preview.intent, TARGET_INTENTS.TRANSPORT);
assert.equal(preview.shape, TARGET_SHAPES.TILE);
assert.equal(isResolvedTargetingCandidate(preview, empty), true);
assert.equal(isResolvedTargetingCandidate(preview, occupied), false, 'emptyTile 必须排除占用格');

const defendedEnemyCity = tile(2, 0, { isCity: true, camp: camps.player2, hp: 300, maxHp: 300 });
const breachedEnemyCity = tile(3, 0, { isCity: true, camp: camps.player2, hp: 0, maxHp: 300 });
const breachedFootprint = tile(3, -1, { isUrban: true, camp: camps.player2, hp: 0, maxHp: 300, urbanCenterKey: '2,0' });
const cityGs = state([own, defendedEnemyCity, breachedEnemyCity], {
    diplomacy: {
        player1: { player2: 'enemy' },
        player2: { player1: 'enemy' }
    }
});
preview = resolveTargetingPreview(cityGs, { cardId: 'airdrop', targeting: 'emptyTile' });
assert.equal(isResolvedTargetingCandidate(preview, defendedEnemyCity), false, '未破城不得空降偷城');
assert.equal(isResolvedTargetingCandidate(preview, breachedEnemyCity), true, '城市HP归零后允许空降占领');
cityGs.tiles.push(breachedFootprint);
cityGs.tileMap.set('3,-1', breachedFootprint);
preview = resolveTargetingPreview(cityGs, { cardId: 'airdrop', targeting: 'emptyTile' });
assert.equal(isResolvedTargetingCandidate(preview, breachedFootprint), true,
    '所选城市地块HP为0时，即使共享城市中心仍有HP也允许空降');

own.unit.commander = 'paladin';
preview = resolveTargetingPreview(gs, { cardId: 'commanderDeploy', targeting: 'friendlyAny' });
assert.equal(preview.intent, TARGET_INTENTS.ATTACH);
assert.equal(isResolvedTargetingCandidate(preview, own), false, '已有将领单位不得再次挂载');
assert.equal(isResolvedTargetingCandidate(preview, occupied), true);

preview = resolveTargetingPreview(gs, { cardId: 'heal', targeting: 'anyUnit' });
assert.equal(preview.intent, TARGET_INTENTS.HEAL);
assert.equal(isResolvedTargetingCandidate(preview, enemy), true, '疗愈沿用 anyUnit 的真实敌我皆可契约');

const colonelTile = tile(0, 0, { unit: unit('colonel', camps.player1, { commander: 'colonel' }) });
const nearEnemy = tile(6, 0, { unit: unit('near', camps.player2) });
const farEnemy = tile(7, 0, { unit: unit('far', camps.player2) });
const nearEmpty = tile(0, 6);
const farEmpty = tile(0, 7);
gs = state([colonelTile, nearEnemy, farEnemy, nearEmpty, farEmpty], {
    _colonelDeployed: { player1: true }
});

preview = resolveTargetingPreview(gs, { cardId: 'diveStrafe', targeting: 'enemyGlobal' });
assert.equal(isResolvedTargetingCandidate(preview, nearEnemy), true);
assert.equal(isResolvedTargetingCandidate(preview, farEnemy), false);
assert.equal(preview.air.colonelOriginUnitId, 'colonel');

preview = resolveTargetingPreview(gs, { cardId: 'airdrop', targeting: 'emptyTile' });
assert.equal(isResolvedTargetingCandidate(preview, farEmpty), true, '空降不受上校航程限制');
assert.equal(preview.air.colonelOriginUnitId, undefined, '空降不得伪造上校起点');
assert.equal(preview.air.rangeTileKeys.size, 0);

const airfield = tile(0, 0, {
    isCity: true,
    camp: camps.player1,
    installation: { type: 'airfield', status: 'ready' }
});
const airfieldNear = tile(8, 0, { unit: unit('airfield-near', camps.player2) });
const airfieldFar = tile(9, 0, { unit: unit('airfield-far', camps.player2) });
gs = state([airfield, airfieldNear, airfieldFar]);
preview = resolveTargetingPreview(gs, {
    cardId: 'air_command_strafe', targeting: 'enemyGlobal', launcherQ: 0, launcherR: 0
});
assert.equal(isResolvedTargetingCandidate(preview, airfieldNear), true);
assert.equal(isResolvedTargetingCandidate(preview, airfieldFar), false);
assert.equal(preview.air.rangeTileKeys.has('0,0'), true, '机场航程圈应包含起点');
assert.equal(preview.air.rangeTileKeys.has('8,0'), true, '机场基础航程圈应覆盖 8 格');
assert.equal(preview.air.rangeTileKeys.has('9,0'), false, '机场基础航程圈不应越过 8 格');

{
    const sea = tile(1, 0, { surface: 'deepWater', fortification: 'flak', unit: unit('sea-guard', camps.player2) });
    const filler = tile(1, -1, { isVisualFiller: true, renderOnly: true, playable: false, fortification: 'flak', unit: unit('filler-guard', camps.player2) });
    const unmannedFlak = tile(2, 0, { fortification: 'flak' });
    const map = state([airfield, sea, filler, unmannedFlak]);
    const bombing = { cardId: 'air_command_bombing', launcherQ: 0, launcherR: 0 };
    const bombingPreview = resolveTargetingPreview(map, bombing, { hoveredTile: sea });
    assert.equal(isResolvedTargetingCandidate(bombingPreview, sea), true, '可玩深海仍可选作轰炸中心');
    assert.equal(isResolvedTargetingCandidate(bombingPreview, filler), false);
    assert.equal(bombingPreview.air.rangeTileKeys.has('1,-1'), false);
    assert.equal(bombingPreview.air.aaLayersByTileKey.has('1,-1'), false);
    assert.equal(bombingPreview.air.aaLayersByTileKey.has('1,0'), true);
    assert.equal(bombingPreview.air.aaLayersByTileKey.has('2,0'), false, '无单位驻守的高射机枪不提供防空覆盖');
    assert.deepEqual([...bombingPreview.affectedTileKeys].sort(), ['0,0', '1,0', '2,0']);

}

// 机场扫射可指定无驻军但HP>0的敌方/中立空城市（削减城市HP）
const strafeCity = tile(4, 0, { isCity: true, camp: camps.player2, hp: 300, maxHp: 300 });
const strafeUrban = tile(4, -1, { isUrban: true, urbanCenterKey: '4,0', camp: camps.player2, hp: 300, maxHp: 300 });
const strafeCityDead = tile(4, 1, { isCity: true, camp: camps.player2, hp: 0, maxHp: 300 });
const strafeOwnCity = tile(3, 1, { isCity: true, camp: camps.player1, hp: 300, maxHp: 300 });
gs = state([airfield, strafeCity, strafeUrban, strafeCityDead, strafeOwnCity], {
    diplomacy: {
        player1: { player2: 'enemy' },
        player2: { player1: 'enemy' }
    }
});
preview = resolveTargetingPreview(gs, {
    cardId: 'air_command_strafe', targeting: 'enemyGlobal', launcherQ: 0, launcherR: 0
});
assert.equal(isResolvedTargetingCandidate(preview, strafeCity), true, '扫射可指定HP>0的空敌城');
assert.equal(isResolvedTargetingCandidate(preview, strafeUrban), true, '扫射可指定HP>0的敌城城郭格');
assert.equal(isResolvedTargetingCandidate(preview, strafeCityDead), true, 'HP=0的空破城可作为扫射目标');
assert.equal(isResolvedTargetingCandidate(preview, strafeOwnCity), false, '己方城市不是扫射目标');
const stukaEmptyPlain = tile(2, 0, { surface: 'plains' });
const stukaEmptySea = tile(2, 1, { surface: 'water' });
gs.tiles.push(stukaEmptyPlain, stukaEmptySea);
gs.tileMap.set('2,0', stukaEmptyPlain);
gs.tileMap.set('2,1', stukaEmptySea);
for (const airCardId of ['air_command_strafe', 'air_command_stukaDiveBomb']) {
    const singlePreview = resolveTargetingPreview(gs, {
        cardId: airCardId, targeting: 'anyTileGlobal', launcherQ: 0, launcherR: 0
    });
    assert.equal(isResolvedTargetingCandidate(singlePreview, strafeCity), true, `${airCardId} 可指定HP>0的空敌城`);
    assert.equal(isResolvedTargetingCandidate(singlePreview, strafeCityDead), true, `${airCardId} 可指定HP=0的空破城`);
    assert.equal(isResolvedTargetingCandidate(singlePreview, stukaEmptyPlain), true, `${airCardId} 可指定空地`);
    assert.equal(isResolvedTargetingCandidate(singlePreview, stukaEmptySea), true, `${airCardId} 可指定空海域`);
    assert.equal(isResolvedTargetingCandidate(singlePreview, strafeOwnCity), false, `${airCardId} 禁止指定己方城市`);
}

gs = state([colonelTile, nearEnemy, farEnemy, nearEmpty, farEmpty], {
    _colonelDeployed: { player1: true }
});
colonelTile.unit._imprisoned = false;
preview = resolveTargetingPreview(gs, { cardId: 'airlift', targeting: 'friendlyAny' });
assert.equal(isResolvedTargetingCandidate(preview, colonelTile), false, '空运不得运送上校自身');

const cargoTile = tile(1, 0, { unit: unit('cargo', camps.player1) });
const prisonTile = tile(2, 0, { unit: unit('prison', camps.player1, { _imprisoned: true }) });
gs.tiles.push(cargoTile, prisonTile);
gs.tileMap.set('1,0', cargoTile);
gs.tileMap.set('2,0', prisonTile);
cargoTile.unit.tile = cargoTile;
prisonTile.unit.tile = prisonTile;
preview = resolveTargetingPreview(gs, { cardId: 'airlift', targeting: 'friendlyAny' });
assert.equal(isResolvedTargetingCandidate(preview, cargoTile), true);
assert.equal(isResolvedTargetingCandidate(preview, prisonTile), false);

gs._airliftTarget = { unitId: 'cargo' };
preview = resolveTargetingPreview(gs, { cardId: 'airlift_dest', targeting: 'emptyTile' });
assert.equal(isResolvedTargetingCandidate(preview, nearEmpty), true);
assert.equal(isResolvedTargetingCandidate(preview, farEmpty), false);

const defendedAirliftCity = tile(3, 0, { isCity: true, camp: camps.player2, hp: 300, maxHp: 300 });
const breachedAirliftCity = tile(4, 0, { isCity: true, camp: camps.player2, hp: 0, maxHp: 300 });
gs.tiles.push(defendedAirliftCity, breachedAirliftCity);
gs.tileMap.set('3,0', defendedAirliftCity);
gs.tileMap.set('4,0', breachedAirliftCity);
gs.diplomacy = {
    player1: { player2: 'enemy' },
    player2: { player1: 'enemy' }
};
preview = resolveTargetingPreview(gs, { cardId: 'airlift_dest', targeting: 'emptyTile' });
assert.equal(isResolvedTargetingCandidate(preview, defendedAirliftCity), false, '未破城不得空运偷城');
assert.equal(isResolvedTargetingCandidate(preview, breachedAirliftCity), true, '城市HP归零后允许空运占领');

gs.weather = 'fog';
preview = resolveTargetingPreview(gs, { cardId: 'airdrop', targeting: 'emptyTile' });
assert.equal(preview.candidateTileKeys.size, 0, '开启天气机制时雾天所有空军卡停飞');
assert.equal(preview.air.grounded, true);

const tianyanTile = tile(0, 0, { unit: unit('tianyan', camps.player1, { commander: 'tianyan' }) });
const droneNear = tile(1, 0);
const droneFar = tile(2, 0);
const mountain = tile(0, 1, { terrain: 'mountain' });
gs = state([tianyanTile, droneNear, droneFar, mountain]);
preview = resolveTargetingPreview(gs, { cardId: 'drone_deploy', targeting: 'emptyTile' });
assert.equal(isResolvedTargetingCandidate(preview, droneNear), true);
assert.equal(isResolvedTargetingCandidate(preview, droneFar), false);
assert.equal(isResolvedTargetingCandidate(preview, mountain), false);

const engineerTile = tile(0, 0, { unit: unit('eng', camps.player1, { commander: 'engineer' }) });
const adjacent = tile(1, 0);
const same = tile(0, 0);
const village = tile(0, 1, { isVillage: true });
gs = state([engineerTile, adjacent, village]);
preview = resolveTargetingPreview(gs, {
    cardId: 'engineer_bunker', targeting: 'emptyTile', engineerUnitId: 'eng'
});
assert.equal(isResolvedTargetingCandidate(preview, adjacent), true);
assert.equal(isResolvedTargetingCandidate(preview, same), false);
assert.equal(isResolvedTargetingCandidate(preview, village), false);

gs = state([tile(0, 0), tile(1, 0), tile(0, 1)], {
    skirmishFog: true
});
preview = resolveTargetingPreview(gs, { cardId: 'scout', targeting: 'anyTileGlobal' }, {
    hoveredTile: gs.tiles[0],
    isTileVisible: () => false
});
assert.equal(preview.candidateTileKeys.size, 3, '侦察中心允许选未显形真实格');
assert.equal(preview.affectedTileKeys.size, 3, '范围集合只包含真实棋盘格');

// The animated overlay must only disclose the deterministic footprint. A
// hover can run every frame: it must neither sample RNG nor alter a unit.
{
    const focus = tile(0, 0, { unit: unit('focus', camps.player2) });
    const ring = [[1,0],[1,-1],[0,-1],[-1,0],[-1,1],[0,1]].map(([q,r]) => tile(q,r));
    const origin = tile(-2, 0, {
        unit: unit('pilot', camps.player1, { commander: 'colonel', _isDrone: true })
    });
    const map = state([focus, ...ring, origin], {
        rng: new Proxy({}, { get() { throw Error('RNG was accessed on hover'); } }),
        diplomacy: { player1: { player2: 'enemy' } }
    });
    const aimed = cardId => resolveTargetingPreview(map, {
        cardId, launcherQ: -2, launcherR: 0, droneId: 'pilot',
        targeting: cardId === 'carpetBomb' ? 'enemyGlobal' : 'anyTileGlobal'
    }, { hoveredTile: focus }).affectedTileKeys;
    for (const cardId of ['carpetBomb', 'air_command_bombing', 'orbitalStrike']) {
        assert.equal(aimed(cardId).size, 7, cardId);
    }
    assert.equal(aimed('drone_suicide').size, 3);
    for (const cardId of ['air_command_strafe', 'air_command_stukaDiveBomb', 'diveStrafe', 'lightning',
        'scout', 'air_command_recon', 'airlift', 'poison']) {
        assert.deepEqual(getCardAttackAreaTiles(map, { cardId }, focus), [], cardId);
    }
    const zone = [focus, ring[0], ring[1]];
    map._campaignCombat = { skill: { canTarget: t => zone.includes(t), area: () => zone } };
    assert.deepEqual([...aimed('campaign_skill')], ['0,0', '1,0', '1,-1']);

    const attack = (type, extra = {}, from = ring[3]) => getUnitAttackAreaTiles(map,
        unit('soldier', camps.player1, { type, ...extra }), from, focus);
    const armed = { commander: 'berserker', _berserkerQixue: true };
    assert.deepEqual(attack('infantry', armed), [focus, ...ring.filter(t => t !== ring[3])]);
    assert.deepEqual(attack('infantry', armed, ring[2]), [focus, ...ring.filter(t => t !== ring[2])]);
    assert.deepEqual(attack('warship', { specializationKey: 'supportCruiser' }), []);
    assert.deepEqual(attack('infantry'), []);
    const salvo = { config: { splashPct: .35 } };
    for (const type of ['fr_heavy_cannon', 'ru_katyusha']) assert.equal(attack(type, salvo).length, 7);
    ring[0].unit = unit('ally', camps.player1);
    ring[1].isVisualFiller = true;
    assert.deepEqual(attack('infantry', armed), [focus, ring[2], ring[4], ring[5]]);
    assert.equal(aimed('orbitalStrike').size, 6);
    map._campaignCombat.protects = t => t === focus;
    assert.deepEqual(attack('infantry', armed), []);
    assert.equal(focus.unit.hp, 100);
}

for (const type of ['jp_samurai', 'cpc_guerrilla']) {
    const actor = unit('leader', camps.player1, { type, morale: 2, remainingMP: 4 });
    const line = [tile(0, 0, { unit: actor }),
        tile(1, 0, { unit: unit('first', camps.player2) }),
        tile(2, 0, { unit: unit('second', camps.player2) }),
        tile(3, 0, { unit: unit('friend', camps.player1) }),
        tile(4, 0, { unit: unit('blocked', camps.player2) }),
        tile(1, 1), tile(2, 1)];
    const map = state(line, { turnCounter: 2 });
    const skill = { cardId: 'culture_strike', unitId: actor.id };
    const hover = aim => [...resolveTargetingPreview(map, skill, { hoveredTile: aim }).affectedTileKeys];
    assert.deepEqual(hover(line[1]), ['1,0', '2,0'], type + ' must only mark confirmed hits');
    assert.deepEqual(hover(line[4]), [], type + ' may not extend through a friendly blocker');
}

console.log('targeting resolver tests passed');
