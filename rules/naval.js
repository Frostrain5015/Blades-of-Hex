import { campToKey } from './camps.js';
import { hexDistance, HEX_NEIGHBORS } from './hex.js';
import { getRoundIndex } from './turns.js';
import { isCampaignBridgeDeckTile, isLandTile, isWaterTile } from './surfaces.js';
import { isFriendly } from './diplomacy.js';
import { isCampCulture } from './cultures.js';
import { getUnitBaseType } from './units.js';
import {
    isSubmarineDetector,
    hasSubmarineDetectorInRange,
    isSubmarineTargetableBy,
    isUnitVisibleToCamp
} from './visibility.js';

export { isSubmarineDetector, hasSubmarineDetectorInRange, isSubmarineTargetableBy };

export const NAVAL_RULES = Object.freeze({
    shipVsLandDamage: -0.40,
    landVsShipDamage: -0.40,
    shoreBatteryVsTargetDamage: 0.15,
    shoreBatteryVsOtherDamage: -0.35,
    detectorRadius: 2,
    portGuardRounds: 1,
    submarinePortRevealRounds: 2,
    shoreBatteryCooldownRounds: 2
});

export const NAVAL_UNIT_TYPES = Object.freeze(new Set(['destroyer', 'warship', 'submarine', 'carrier', 'gb_battleship']));

export function isRegularNavalUnit(unitOrType) {
    const type = typeof unitOrType === 'string' ? unitOrType : unitOrType?.type;
    return NAVAL_UNIT_TYPES.has(type);
}

function isDryBridgeOccupant(unit) {
    return isCampaignBridgeDeckTile(unit?.tile) && !isRegularNavalUnit(unit) && unit.isEmbarked!==true;
}

export function isWaterborneUnit(unit) {
    return !!unit && isWaterTile(unit.tile) && !isDryBridgeOccupant(unit) && (
        isRegularNavalUnit(unit)
        || unit.isEmbarked === true
        || unit.type === 'us_marine'
    );
}

export const ROYAL_ESCORT_RADIUS = 2;
export const ROYAL_ESCORT_DODGE = 0.12;

export function getRoyalBattleshipAirReduction(unit, state) {
    if (unit?.type !== 'gb_battleship' || unit.hp <= 0 || !isCampCulture(state, unit.camp, 'gb')) return 0;
    return (unit._rank ?? unit.rank ?? 0) >= 3 ? 0.50 : 0.35;
}

export function getRoyalEscortBonus(unit, state) {
    if (!isWaterborneUnit(unit)) return 0;
    let reduction = 0;
    for (const tile of state?.tiles || []) {
        const escort = tile.unit;
        if (!escort || !isFriendly(state, unit.camp, escort.camp)
            || hexDistance(unit.tile, tile) > ROYAL_ESCORT_RADIUS) continue;
        reduction = Math.max(reduction, getRoyalBattleshipAirReduction(escort, state));
    }
    return reduction;
}

export function isCoastalLandTile(tile, state) {
    if (!isLandTile(tile) || tile.renderOnly === true || tile.playable === false) return false;
    return HEX_NEIGHBORS.some(([dq, dr]) => isWaterTile(state?.tileMap?.get(`${tile.q + dq},${tile.r + dr}`)));
}

export const MARINE_ASSAULT_DAMAGE_BONUS = 0.20;

export function getMarineAssaultDamageBonus(attacker, defender, state) {
    if (attacker?.type !== 'us_marine' || !defender?.tile) return 0;
    const tile = defender.tile;
    const isCoastalGarrison = (tile.isCity || tile.isUrban) && isCoastalLandTile(tile, state);
    return tile.isPort || isCoastalGarrison || defender.type === 'shoreBattery' || isRegularNavalUnit(defender)
        ? MARINE_ASSAULT_DAMAGE_BONUS : 0;
}

export function isShoreBatteryBoostedTarget(defender) {
    if (!defender) return false;
    if (isRegularNavalUnit(defender)) return true;
    if (getUnitBaseType(defender) === 'archer') return true;
    return isWaterTile(defender.tile) && !isDryBridgeOccupant(defender)
        && !isRegularNavalUnit(defender)
        && defender.type !== 'us_marine'
        && defender.type !== 'drone';
}

export function getCrossDomainDamageBonus(attacker, defender) {
    if (!attacker || !defender) return 0;
    if (attacker.type === 'shoreBattery') {
        return isShoreBatteryBoostedTarget(defender)
            ? NAVAL_RULES.shoreBatteryVsTargetDamage
            : NAVAL_RULES.shoreBatteryVsOtherDamage;
    }
    if (attacker.type === 'us_marine') return 0;
    if (isRegularNavalUnit(attacker) && (isLandTile(defender.tile) || isDryBridgeOccupant(defender))) {
        return NAVAL_RULES.shipVsLandDamage;
    }
    if (!isRegularNavalUnit(attacker) && attacker.type !== 'drone' && attacker.type !== 'fr_heavy_cannon' && isRegularNavalUnit(defender)) {
        return NAVAL_RULES.landVsShipDamage;
    }
    return 0;
}

function campKey(camp) {
    return campToKey(camp);
}

function roundIndex(state) {
    const value = getRoundIndex(state);
    return Number.isFinite(value) ? value : 0;
}

export function canUnitTargetUnit(attacker, defender, state) {
    if (!attacker || !defender || !attacker.tile || !defender.tile) return false;
    if (attacker.type === 'submarine' && (!isWaterTile(defender.tile) || isDryBridgeOccupant(defender))) return false;
    if (!isUnitVisibleToCamp(defender, attacker.camp, state)) return false;
    return true;
}

export function markSubmarinesRevealedInArea(state, detectingCamp, centerTile, radius = 1, durationRounds = 2) {
    const key = campKey(detectingCamp);
    if (!state || !centerTile || key === 'neutral') return 0;
    state.submarineReveals ||= {};
    state.submarineReveals[key] ||= {};
    const expires = roundIndex(state) + Math.max(1, durationRounds);
    let count = 0;
    for (const tile of state.tiles || []) {
        if (tile.unit?.type !== 'submarine' || hexDistance(tile, centerTile) > radius) continue;
        state.submarineReveals[key][String(tile.unit.id)] = expires;
        count++;
    }
    return count;
}

export function clearExpiredSubmarineReveals(state) {
    const round = roundIndex(state);
    for (const reveals of Object.values(state?.submarineReveals || {})) {
        for (const [unitId, expires] of Object.entries(reveals || {})) {
            if (!Number.isFinite(expires) || expires <= round) delete reveals[unitId];
        }
    }
}

export function canCapturePort(unit) {
    return isRegularNavalUnit(unit) || unit?.isEmbarked === true || unit?.type === 'us_marine';
}

export function capturePort(state, tile, unit) {
    if (!tile?.isPort || !unit || !canCapturePort(unit) || campKey(tile.camp) === campKey(unit.camp)) return false;
    tile.camp = unit.camp;
    tile._portCapturedIndependent = true;
    tile._portOperationalAtRound = roundIndex(state) + NAVAL_RULES.portGuardRounds;
    unit.remainingMP = 0;
    unit._portGuardUntilRound = tile._portOperationalAtRound;
    if (unit.type === 'submarine') {
        unit._submarinePortRevealUntilRound = roundIndex(state) + NAVAL_RULES.submarinePortRevealRounds;
    }
    return true;
}

export function clearPortDepartureState(unit, fromTile, toTile) {
    if (!unit || !fromTile?.isPort || fromTile === toTile) return;
    unit._portGuardUntilRound = 0;
    if (unit.type === 'submarine') unit._submarinePortRevealUntilRound = 0;
}

export function isPortGuarded(unit, state) {
    return !!unit?.tile?.isPort && Number(unit._portGuardUntilRound) > roundIndex(state);
}

export function isPortOperationalFor(tile, camp, state) {
    return !!tile?.isPort
        && campKey(tile.camp) === campKey(camp)
        && Number(tile._portOperationalAtRound || 0) <= roundIndex(state);
}

export function restoreSurrenderedPorts(state, surrenderedCamp) {
    let restored = 0;
    for (const tile of state?.tiles || []) {
        if (!tile.isPort || campKey(tile.camp) !== campKey(surrenderedCamp)) continue;
        const city = (state.tiles || []).find(candidate => candidate.isCity && candidate.districtId === tile.districtId);
        tile.camp = city?.camp || state.factions?.neutral || null;
        tile._portCapturedIndependent = false;
        tile._portOperationalAtRound = 0;
        restored++;
    }
    return restored;
}

/**
 * 港口维修资格：己方常规舰船停靠在己方且已生效的港口即可主动维修。
 * 与城市「补充兵员」同理——按钮改为玩家花钱主动触发，治疗量/金币消耗/每回合一次的限制
 * 由调用方（gameLogic.repairShipAtPort）负责，这里只判定海军域内的停靠资格。
 */
export function canRepairShipAtPort(unit, state) {
    return !!unit && isRegularNavalUnit(unit) && !!unit.tile?.isPort
        && isPortOperationalFor(unit.tile, unit.camp, state);
}

export function canBuildShoreBattery(state, camp) {
    const last = state?.shoreBatteryBuiltRound?.[campKey(camp)];
    return !Number.isFinite(last) || roundIndex(state) - last >= NAVAL_RULES.shoreBatteryCooldownRounds;
}

export function recordShoreBatteryBuilt(state, camp) {
    state.shoreBatteryBuiltRound ||= {};
    state.shoreBatteryBuiltRound[campKey(camp)] = roundIndex(state);
}
