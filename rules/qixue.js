import { HEX_NEIGHBORS } from './hex.js';
import { COMMANDER_CONFIG } from './commanders.js';
import { canAttack } from './diplomacy.js';
import { areCommanderMechanicsSuppressed, isBoardWallBetween } from './movement.js';
import { isRangedCombatAttack } from './attackPresentation.js';
import { canNeutralAttackTile } from './neutralDefense.js';
import { canTargetCampaignStructure } from './campaignCombat.js';
import { getCityPoolTile, isSiegeableCityTile } from './citySiege.js';

export function isQixueArmed(unit) {
    return unit.type!=='carrier' && unit.commander==='berserker'
        && !!unit._berserkerQixue && !areCommanderMechanicsSuppressed(unit);
}

// 轴坐标投影到六条单位轴（同倍数的整数点积）。远攻恰好在两轴间时，
// 一律取逆时针那条轴，包括 5 → 0，保证转动棋盘后扇面跟着转动。
export function qixueFacing(origin, target) {
    const q = target?.q - origin?.q, r = target?.r - origin?.r;
    if (!Number.isFinite(q + r) || (!q && !r)) return -1;
    const dots = [2*q+r, q-r, -q-2*r, -2*q-r, r-q, q+2*r];
    const max = Math.max(...dots);
    return dots.findIndex((v, i) => v === max && dots[(i + 1) % 6] < v);
}

// 固定按棋盘邻格顺序结算，避免因为朝向改变暴击等随机数的消费顺序。
export function qixueFan(origin, target) {
    const facing = qixueFacing(origin, target);
    if (facing < 0) return [];
    const rates = COMMANDER_CONFIG.berserker.balance.qixueFan;
    const slots = [];
    HEX_NEIGHBORS.forEach(([dq, dr], i) => {
        const d = Math.abs(i - facing);
        if (d === 3) return; // 朝向攻击者的那一格永不溅射，远攻也一样
        const multiplier = d === 0 ? rates.rear : (d === 1 || d === 5) ? rates.rearSide : rates.side;
        slots.push({ q: target.q + dq, r: target.r + dr, multiplier });
    });
    return slots;
}

// Geometry is shared by the hover wash and the two resolution paths. Empty
// cells are part of the footprint; only valid victims get individual accents.
export function* qixueFanTiles(state, attacker, origin, target) {
    const ranged = isRangedCombatAttack(attacker);
    for (const { q, r, multiplier } of qixueFan(origin, target)) {
        const tile = state.tileMap.get(q + ',' + r);
        if (!tile || (!ranged && isBoardWallBetween(state, target, tile))
            || !canNeutralAttackTile(state, attacker, tile)) continue;
        yield { tile, multiplier };
    }
}

export function* qixueTargets(state, attacker, origin, target, camp = attacker.camp) {
    for (const { tile, multiplier } of qixueFanTiles(state, attacker, origin, target)) {
        const unit = tile.unit;
        if (!unit || unit.hp <= 0 || unit === attacker || unit.camp === camp
            || !canAttack(state, camp, unit.camp)) continue;
        yield { tile, unit, multiplier };
    }
}

// Empty towers and living wall hexes use the same fan as units. A city
// footprint shares one HP pool: choose its strongest exposed hex, once.
export function* qixueStructureTargets(state, attacker, origin, target) {
    const pools = new Map();
    const fromPool = getCityPoolTile(origin,state.tileMap);
    const primaryPool = getCityPoolTile(target,state.tileMap);
    for (const { tile, multiplier } of qixueFanTiles(state, attacker, origin, target)) {
        if(tile._campaignStructure) {
            if(canTargetCampaignStructure(state,tile,attacker,'area'))yield {tile,multiplier};
            continue;
        }
        const pool=getCityPoolTile(tile,state.tileMap);
        if(!pool || pool===fromPool || pool===primaryPool || pool.hp<=0 || !isSiegeableCityTile(attacker,tile,state))continue;
        if(multiplier>(pools.get(pool)?.multiplier||0))pools.set(pool,{tile,pool,multiplier});
    }
    yield* pools.values();
}
