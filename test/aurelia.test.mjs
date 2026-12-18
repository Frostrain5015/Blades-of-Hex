import assert from 'node:assert/strict';
import { test } from 'node:test';

const context = {};
globalThis.document = {
    getElementById() {
        return { getContext: () => context };
    }
};
globalThis.localStorage = { getItem: () => null, setItem: () => {} };

const [unitModule, tileModule, stateModule, aureliaRules, factionSynergyRules] = await Promise.all([
    import('../js/Unit.js'),
    import('../engine/HexTile.js'),
    import('../engine/matchState.js'),
    import('../rules/aurelia.js'),
    import('../rules/factionSynergies.js')
]);

const { applyIrisSecondAction } = await import('../rules/irisBloodMedals.js');
const { Unit, setGameStateRef, setLogMessageRef, setIsNetworkGameRef } = unitModule;
const { EngineHexTile } = tileModule;
const { createMatchState, restoreMatchState, serializeMatchState } = stateModule;
const {
    AURELIA_OATH_EFFECT,
    AURELIA_FACTION_PASSIVE,
    canTriggerAureliaRescue,
    getAureliaOathRemainingUses,
    wasAureliaOathRescued,
    getAureliaOathRemainingRounds,
    hasAureliaOathPassive,
    hasAureliaOathEffect
} = aureliaRules;

// 救援数值由规则常量派生，避免测试硬编码与平衡数值脱节（历史上曾写死 40% 献祭而漏更）。
const { rescueCurrentHpCostPct, rescuedMaxHpPct } = AURELIA_FACTION_PASSIVE;
const {
    AURELIA_FACTION_SYNERGY,
    FELLOW_ROBE_FACTION_SYNERGY,
    getActiveFactionSynergies,
    getActiveSpecialFactionSynergies,
    getCommanderFactionSynergy,
    getFactionSynergy,
    getFellowRobeDefenseBonus,
    hasFellowRobeSynergy
} = factionSynergyRules;

function createTile(q, r) {
    return new EngineHexTile(q, r);
}

function setupAureliaState() {
    const state = createMatchState();
    state.factionRuleMode = 'synergy';
    const tiles = [createTile(0, 0), createTile(1, 0), createTile(2, 0)];
    state.tiles = tiles;
    state.tileMap = new Map(tiles.map(tile => [`${tile.q},${tile.r}`, tile]));
    state.damageTexts = [];
    state.healTexts = [];
    setGameStateRef(state);
    setLogMessageRef(() => {});
    setIsNetworkGameRef(() => false);
    return { state, tiles };
}

test('阵营协同注册表统一提供成员、将领卡标识与可替换 Hero 徽记', () => {
    const synergy = getFactionSynergy('aurelia');
    assert.equal(synergy, AURELIA_FACTION_SYNERGY);
    assert.equal(getCommanderFactionSynergy('ironGuard'), synergy);
    assert.equal(getCommanderFactionSynergy('nonexistentCommander'), null);
    assert.equal(synergy.marker.symbol, '⚜️');
    assert.equal(synergy.hero.emblem.kind, 'text');
    assert.equal(synergy.hero.emblem.value, '⚜️');
    assert.equal(synergy.hero.kicker, '阵营被动');
    assert.equal(synergy.hero.title, '同一个誓言');
    assert.equal(synergy.hero.followup.kind, 'rescue-link');
});

test('混编双将未激活特殊协同时获得【与子同袍】防御加成', () => {
    const { state, tiles } = setupAureliaState();
    const defender = new Unit('infantry', state.factions.player1, tiles[0], false, 751, 'ironGuard');
    const fellow = new Unit('infantry', state.factions.player1, tiles[1], false, 752, 'necromancer');
    const ordinary = new Unit('infantry', state.factions.player1, tiles[2], false, 753, null);

    assert.equal(getFactionSynergy('fellow-robe'), FELLOW_ROBE_FACTION_SYNERGY);
    assert.equal(FELLOW_ROBE_FACTION_SYNERGY.effect.name, '与子同袍');
    assert.equal(FELLOW_ROBE_FACTION_SYNERGY.effect.defenseBonusPct, 0.10);
    assert.equal(hasFellowRobeSynergy(state, defender.camp), true);
    assert.equal(getFellowRobeDefenseBonus(defender, state), 0.10);
    assert.equal(getFellowRobeDefenseBonus(fellow, state), 0.10);
    assert.equal(getFellowRobeDefenseBonus(ordinary, state), 0);
    assert.deepEqual(getActiveSpecialFactionSynergies(state, defender.camp), []);
    assert.deepEqual(getActiveFactionSynergies(state, defender.camp), [FELLOW_ROBE_FACTION_SYNERGY]);
});

test('【与子同袍】只强化将领且会被任意特殊阵营协同取代', () => {
    const { state, tiles } = setupAureliaState();
    const defender = new Unit('infantry', state.factions.player1, tiles[0], false, 761, 'ironGuard');
    const aureliaFellow = new Unit('infantry', state.factions.player1, tiles[1], false, 762, 'minister');
    const outsider = new Unit('infantry', state.factions.player1, tiles[2], false, 763, 'necromancer');

    assert.equal(hasFellowRobeSynergy(state, defender.camp), false);
    assert.equal(getFellowRobeDefenseBonus(defender, state), 0);
    assert.equal(getFellowRobeDefenseBonus(aureliaFellow, state), 0);
    assert.equal(getFellowRobeDefenseBonus(outsider, state), 0);
    assert.deepEqual(getActiveSpecialFactionSynergies(state, defender.camp), [AURELIA_FACTION_SYNERGY]);
    assert.deepEqual(getActiveFactionSynergies(state, defender.camp), [AURELIA_FACTION_SYNERGY]);
});

test('【与子同袍】的10%防御实际进入统一伤害结算', () => {
    const { state, tiles } = setupAureliaState();
    const defender = new Unit('infantry', state.factions.player1, tiles[0], false, 771, 'ironGuard');
    const fellow = new Unit('infantry', state.factions.player1, tiles[1], false, 772, 'necromancer');
    const attacker = new Unit('infantry', state.factions.player2, tiles[2], false, 773, null);

    state.rng.setState(20260719);
    const protectedDamage = attacker.calculateDamage(defender).dmg;
    fellow.hp = 0;
    state.rng.setState(20260719);
    const normalDamage = attacker.calculateDamage(defender).dmg;

    assert.ok(protectedDamage < normalDamage);
});

test('同阵营两名奥雷利亚将领激活致命救援，并获得两回合加护', () => {
    const { state, tiles } = setupAureliaState();
    const rescued = new Unit('infantry', state.factions.player1, tiles[0], false, 701, 'ironGuard');
    const rescuer = new Unit('infantry', state.factions.player1, tiles[1], false, 702, 'centurion');
    const attacker = new Unit('infantry', state.factions.player2, tiles[2], false, 703, null);
    rescuer.hp = 100;
    const rescuerHpBefore = rescuer.hp;
    assert.ok(rescuerHpBefore < rescuer.maxHp);
    const attackBefore = rescuer.getEffectiveAttack();
    // 表现层的临时位移不得污染广播锚点，飞线必须落在双方棋子的固定落格中心。
    rescued.getVisualPos = () => ({ x: 991, y: 992 });
    rescuer.getVisualPos = () => ({ x: 993, y: 994 });

    assert.equal(hasAureliaOathPassive(rescued, state), true);
    assert.equal(canTriggerAureliaRescue(rescued, state), true);
    assert.equal(rescued.applyDamage(9999, { source: 'melee', attacker }), false);
    assert.equal(rescued.hp, Math.round(rescued.maxHp * 0.50));
    assert.equal(rescuer.hp, 75);
    assert.equal(state._aureliaOathUsed.player1, 1);
    assert.equal(getAureliaOathRemainingUses(state), 1);
    assert.equal(canTriggerAureliaRescue(rescuer, state), true);
    assert.equal(canTriggerAureliaRescue(rescued, state), false);
    assert.equal(getAureliaOathRemainingRounds(rescued, state), 2);
    assert.equal(hasAureliaOathEffect(rescuer, state), true);
    assert.equal(rescuer.getEffectiveAttack(), Math.round(attackBefore * (1 + AURELIA_OATH_EFFECT.attackBonusPct)));
    assert.equal(state._pendingAureliaOathEvents.length, 1);
    assert.equal(state._pendingAureliaOathEvents[0].rescuerUnitId, rescuer.id);
    assert.equal(state._pendingAureliaOathEvents[0].rescuedUnitId, rescued.id);
    assert.equal(state._pendingAureliaOathEvents[0].rescuerX, rescuer.tile.x);
    assert.equal(state._pendingAureliaOathEvents[0].rescuerY, rescuer.tile.y);
    assert.equal(state._pendingAureliaOathEvents[0].rescuedX, rescued.tile.x);
    assert.equal(state._pendingAureliaOathEvents[0].rescuedY, rescued.tile.y);
    assert.equal(state._pendingAureliaOathEvents[0].rescuerHpBefore
        - state._pendingAureliaOathEvents[0].rescuerHpAfter, Math.round(rescuerHpBefore * rescueCurrentHpCostPct));
    assert.equal(state._pendingAureliaOathEvents[0].rescuedHpBefore, 0);
    assert.equal(state._pendingAureliaOathEvents[0].rescuedHpAfter
        - state._pendingAureliaOathEvents[0].rescuedHpBefore, rescued.hp);

    state.turnCounter = state.turnOrder.length * 2;
    assert.equal(hasAureliaOathEffect(rescued, state), false);
    assert.equal(rescuer.getEffectiveAttack(), attackBefore);
});

test('鸢尾花的加护：誓言与王国十字勋章共用攻防加成，重复触发不叠加也不缩短', () => {
    const { state, tiles } = setupAureliaState();
    Object.assign(state, { campaignMode: true, campaignId: 'iris-blood', localPlayerCampKey: 'player1',
        currentCamp: state.factions.player1, _irisMedals: [14] });
    const ally = new Unit('infantry', state.factions.player1, tiles[0], false, 781, 'minister');
    const peer = new Unit('infantry', state.factions.player1, tiles[1], false, 782, 'centurion');
    const enemy = new Unit('infantry', state.factions.player2, tiles[2], false, 783, null);
    const damage = () => enemy._resolveDamage(enemy, ally, 1, 0, false, false, false, 0, 0, false, 0, 0,
        { attackPower: 100, floatOverride: 1 }).dmg;
    const originalAttack = ally.getEffectiveAttack();
    const originalDamage = damage();
    const check = remaining => {
        const effects = ally.getTimedEffects(state).filter(fx => fx.label === '鸢尾花的加护');
        assert.equal(effects.length, 1);
        assert.equal(effects[0].desc, '攻击力和防御力各提高30%');
        assert.equal(effects[0].remaining, remaining);
        assert.equal(ally.getEffectiveAttack(), Math.round(originalAttack * 1.3));
        assert.ok(Math.abs(originalDamage - damage() - 30) < 1e-6);
    };
    assert.ok(applyIrisSecondAction(state, ally));
    check(1);
    assert.equal(peer.applyDamage(9999, { source: 'melee', attacker: enemy }), false);
    check(2);
    assert.ok(applyIrisSecondAction(state, peer));
    assert.equal(getAureliaOathRemainingRounds(peer, state), 2);
    state.turnCounter = state.turnOrder.length * 2;
    assert.equal(ally.getEffectiveAttack(), originalAttack);
    assert.equal(damage(), originalDamage);
});

test('不同阵营奥雷利亚将领不能互相激活协同', () => {
    const { state, tiles } = setupAureliaState();
    const left = new Unit('infantry', state.factions.player1, tiles[0], false, 711, 'minister');
    new Unit('infantry', state.factions.player2, tiles[1], false, 712, 'advisor');

    assert.equal(hasAureliaOathPassive(left, state), false);
    assert.equal(canTriggerAureliaRescue(left, state), false);
});

test('空袭、中毒、亡魂诅咒与地雷造成致命伤害时均可触发救援', () => {
    const scenarios = [
        { label: '空袭', options: { source: 'ranged', attacker: null } },
        { label: '中毒', options: { source: 'true', attacker: null } },
        { label: '亡魂诅咒', options: { source: 'true', withAttacker: true } },
        { label: '地雷', options: { source: 'effect', attacker: null, skipAura: true } }
    ];

    for (let index = 0; index < scenarios.length; index++) {
        const { label, options } = scenarios[index];
        const { state, tiles } = setupAureliaState();
        const rescued = new Unit('infantry', state.factions.player1, tiles[0], false, 730 + index * 3, 'ironGuard');
        const rescuer = new Unit('infantry', state.factions.player1, tiles[1], false, 731 + index * 3, 'centurion');
        const attacker = options.withAttacker
            ? new Unit('infantry', state.factions.player2, tiles[2], false, 732 + index * 3, null)
            : null;
        const damageOptions = { ...options, attacker };
        delete damageOptions.withAttacker;

        assert.equal(rescued.applyDamage(9999, damageOptions), false, `${label}不应直接杀死被救援者`);
        assert.equal(rescued.hp, Math.round(rescued.maxHp * rescuedMaxHpPct), `${label}后应抬升至${rescuedMaxHpPct * 100}%最大生命`);
        assert.equal(rescuer.hp, Math.round(rescuer.maxHp * (1 - rescueCurrentHpCostPct)), `${label}后救援者应献出${rescueCurrentHpCostPct * 100}%当前生命`);
        assert.equal(state._aureliaOathUsed.player1, 1, `${label}后应标记本局已使用`);
        assert.equal(state._pendingAureliaOathEvents.length, 1, `${label}后应产生一次广播事件`);
    }
});

test('两次额度全场共用，获救者即使更换阵营也不能再获救',()=>{
    const {state,tiles}=setupAureliaState();
    for (const q of [3,4,5]) {
        const tile=createTile(q,0);
        tiles.push(tile);
        state.tileMap.set(q+',0',tile);
    }
    const make=(index,side,commander)=>new Unit('infantry',state.factions[side],tiles[index],false,790+index,commander);
    const first=make(0,'player1','minister'), donor=make(1,'player1','centurion');
    const second=make(2,'player2','ironGuard'), third=make(3,'player2','berserker');
    make(4,'player2','advisor');
    make(5,'player1','ironGuard');
    const hit=unit=>unit.applyDamage(9999,{source:'true'});
    assert.equal(getAureliaOathRemainingUses(state),2);
    assert.equal(hit(first),false);
    assert.equal(wasAureliaOathRescued(donor,state),false);
    first.camp=state.factions.player2;
    assert.equal(hasAureliaOathPassive(first,state),true);
    assert.equal(hit(first),true,'a new camp cannot rescue the same leader twice');
    assert.equal(getAureliaOathRemainingUses(state),1);
    assert.equal(hit(second),false);
    assert.equal(getAureliaOathRemainingUses(state),0);
    assert.equal(hasAureliaOathPassive(third,state),true);
    assert.equal(hit(third),true,'an eligible third leader is not rescued');
    assert.deepEqual(state._pendingAureliaOathEvents.map(e=>e.rescuedUnitId),[first.id,second.id]);
    assert.equal(getAureliaOathRemainingUses(createMatchState()),2);
});

test('奥雷利亚使用记录与加护到期回合可通过快照恢复', () => {
    const { state, tiles } = setupAureliaState();
    const rescued = new Unit('infantry', state.factions.player1, tiles[0], false, 721, 'berserker');
    const rescuer = new Unit('infantry', state.factions.player1, tiles[1], false, 722, 'advisor');
    const attacker = new Unit('infantry', state.factions.player2, tiles[2], false, 723, null);
    rescued.applyDamage(9999, { source: 'ranged', attacker });

    const snapshot = serializeMatchState(state);
    const restored = createMatchState();
    restoreMatchState(restored, snapshot, {
        HexTileClass: EngineHexTile,
        UnitClass: Unit,
        computeCampBorders: () => [],
        computeDistrictBorders: () => []
    });
    setGameStateRef(restored);

    assert.equal(restored._aureliaOathUsed.player1, 1);
    assert.equal(getAureliaOathRemainingUses(restored),1);
    assert.equal(canTriggerAureliaRescue(restored.tileMap.get('0,0').unit,restored),false);
    assert.equal(canTriggerAureliaRescue(restored.tileMap.get('1,0').unit,restored),true);
    assert.equal(restored.tileMap.get('0,0').unit._aureliaOathUntilRound, 2);
    assert.equal(restored.tileMap.get('1,0').unit._aureliaOathUntilRound, 2);
    assert.equal(hasAureliaOathEffect(restored.tileMap.get('1,0').unit, restored), true);
    assert.equal(rescuer._aureliaOathUntilRound, 2);
});
