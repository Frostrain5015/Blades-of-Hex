// rules/antiAir.js — 百分比防空覆盖的单一纯规则入口。

import { campToKey } from './camps.js';
import { COMMANDER_CONFIG } from './commanders.js';
import { isFriendly } from './diplomacy.js';
import { isMechanicEnabled } from './mechanics.js';
import { getKmtLinkDefenseBonus } from './kmtStronghold.js';
import { areCommanderMechanicsSuppressed } from './movement.js';
import { FORTIFICATION_CONFIG } from './terrain.js';
import { getSpecialization, getSpecializationAbilityValue } from './units.js';
import { getRoyalBattleshipAirReduction, ROYAL_ESCORT_RADIUS } from './naval.js';
import { isDefenseBuildingOperational, isFieldFortificationOperational } from './fortificationReadiness.js';

export const FLAK_SELF_REDUCTION = FORTIFICATION_CONFIG.flak.antiAirReduction;
export const ANTI_AIR_TOTAL_REDUCTION_CAP = 0.85;
export const ANTI_AIR_RADIUS = 2;

export function capAntiAirReduction(reduction, cap = ANTI_AIR_TOTAL_REDUCTION_CAP) {
    const value = Number(reduction);
    if (!Number.isFinite(value) || value <= 0) return 0;
    return Math.min(cap, value);
}

function axialDistance(a, b) {
    const dq = Number(a?.q) - Number(b?.q);
    const dr = Number(a?.r) - Number(b?.r);
    if (!Number.isFinite(dq) || !Number.isFinite(dr)) return Infinity;
    return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
}

function tileKey(tile) {
    return `${tile.q},${tile.r}`;
}

// Integrated flak belongs to the active structure, not to the underlying
// terrain. A ruined or relocated tower leaves no gun on its foundation.
export function getStructureFlakOperator(tile) {
    const structure = tile?._campaignStructure;
    return structure?.hp > 0 && structure.tile === tile && structure.fieldFortification?.type === 'flak'
        ? structure : null;
}

export function getFieldFortification(tile) {
    const structure = getStructureFlakOperator(tile);
    if (structure) return structure.fieldFortification;
    if (tile?.fieldFortification && typeof tile.fieldFortification === 'object') return tile.fieldFortification;
    if (typeof tile?.fortification === 'object') return tile.fortification;
    if (typeof tile?.fortification === 'string') {
        return { type: tile.fortification, campKey: null, ownerKnown: false };
    }
    return null;
}

export function getAntiAirUnitProfile(unit) {
    if (!unit || unit.hp <= 0 || !isDefenseBuildingOperational(unit)) return null;
    const antiAir = getSpecialization(unit.type, unit.specializationKey)?.abilities?.antiAir;
    if (antiAir) {
        return {
            radius: Number(antiAir.radius) || 0,
            reduction: Number(getSpecializationAbilityValue(unit, 'antiAir')) || 0,
            provider: unit.specializationKey
        };
    }
    if (unit.commander === 'staller' && !areCommanderMechanicsSuppressed(unit)) {
        return {
            radius: 2,
            reduction: COMMANDER_CONFIG.staller.balance.rangedDefenseBonus,
            provider: 'staller'
        };
    }
    return null;
}

export function isAntiAirUnit(unit) {
    return !!getAntiAirUnitProfile(unit);
}

/**
 * 返回目标格受到的原始防空百分比。不同来源直接相加，不在此处应用总减伤上限。
 */
export function resolveAntiAirCoverage(targetTile, attackingCamp, tileMap, options = {}) {
    const includeSources = options.includeSources === true;
    const empty = includeSources ? { reduction: 0, sources: [] } : { reduction: 0 };
    if (!targetTile) return empty;

    const attackingCampKey = campToKey(attackingCamp);
    const tileUnitCampKey = targetTile.unit ? campToKey(targetTile.unit.camp) : null;
    const isAirspace = options.airspace === true;
    const ignorePlacedAttackerUnit = (isAirspace || options.ignoreTileUnit === true)
        && targetTile.unit
        && isFriendly(options.state, tileUnitCampKey, attackingCampKey);
    const defendingTileUnit = ignorePlacedAttackerUnit ? null : targetTile.unit || getStructureFlakOperator(targetTile);
    const defendingCampKey = campToKey(defendingTileUnit?.camp || targetTile.camp);
    // Ward interception is a guaranteed shield block, not another stack under
    // the normal 85% mitigation cap. The source is its city, not each hex.
    const ward = options.state?._campaignCombat?.airWardAt?.(targetTile);
    // The ward protects defenders. It is not an extra gun against a landing force.
    if (ward && !isAirspace && !isFriendly(options.state, ward.camp, attackingCampKey)
        && (!defendingTileUnit || isFriendly(options.state, ward.camp, defendingCampKey))) {
        return includeSources ? { reduction: 1, sources: [{
            kind: 'ward', tileKey: tileKey(ward), q: ward.q, r: ward.r,
            campKey: campToKey(ward.camp), reduction: 1
        }] } : { reduction: 1 };
    }
    const sources = [];
    let reduction = 0;
    const add = source => {
        reduction += source.reduction;
        if (includeSources) sources.push(source);
    };

    const fortification = getFieldFortification(targetTile);
    if (fortification?.type === 'flak' && isFieldFortificationOperational(fortification)
        && isMechanicEnabled(options.state, 'fortifications')) {
        const hasFlakOperator = !!defendingTileUnit && (defendingTileUnit.hp == null || defendingTileUnit.hp > 0);
        const ownerKnown = fortification.ownerKnown !== false && !!fortification.campKey;
        const protectsTarget = !ownerKnown
            || isFriendly(options.state, fortification.campKey, defendingCampKey);
        const opposesAttacker = !ownerKnown
            || !isFriendly(options.state, fortification.campKey, attackingCampKey);
        if (hasFlakOperator && protectsTarget && opposesAttacker) {
            add({
                kind: 'flak', tileKey: tileKey(targetTile), q: targetTile.q, r: targetTile.r,
                campKey: fortification.campKey || null, ownerKnown,
                reduction: FLAK_SELF_REDUCTION + getKmtLinkDefenseBonus(defendingTileUnit, options.state, FLAK_SELF_REDUCTION)
            });
        }
    }

    const tiles = tileMap && typeof tileMap.values === 'function' ? tileMap.values() : [];
    let royalEscort = null;
    for (const tile of tiles) {
        const unit = tile?.unit;
        const royalReduction = getRoyalBattleshipAirReduction(unit, options.state);
        const profile = royalReduction > 0
            ? { radius: ROYAL_ESCORT_RADIUS, reduction: royalReduction, provider: 'royalEscort' }
            : getAntiAirUnitProfile(unit);
        if (!profile || profile.reduction <= 0) continue;
        const unitCampKey = campToKey(unit.camp);
        if (unitCampKey === attackingCampKey || (isAirspace && isFriendly(options.state, unitCampKey, attackingCampKey))) continue;
        const airspaceProtects = isAirspace && isFriendly(options.state, defendingCampKey, attackingCampKey);
        if (defendingCampKey !== 'neutral' && !airspaceProtects && !isFriendly(options.state, unitCampKey, defendingCampKey)) continue;
        if (axialDistance(tile, targetTile) > profile.radius) continue;
        const source = {
            kind: 'unit', tileKey: tileKey(tile), q: tile.q, r: tile.r,
            campKey: unitCampKey, unitId: unit.id ?? null, unitType: unit.type,
            specializationKey: unit.specializationKey || null, provider: profile.provider,
            radius: profile.radius, reduction: profile.reduction
        };
        if (royalReduction > 0) {
            if (isFriendly(options.state, unitCampKey, defendingCampKey)
                && (!royalEscort || royalReduction > royalEscort.reduction)) royalEscort = source;
        } else add(source);
    }
    if (royalEscort) add(royalEscort);

    const normalized = Math.max(0, reduction);
    return includeSources ? { reduction: normalized, sources } : { reduction: normalized };
}

export function getAntiAirReduction(targetTile, attackingCamp, tileMap, options = {}) {
    const raw = resolveAntiAirCoverage(targetTile, attackingCamp, tileMap, options).reduction;
    const bypassPct = Math.max(0, Math.min(1, Number(options.bypassPct) || 0));
    return bypassPct > 0 ? raw * (1 - bypassPct) : raw;
}

// 过渡别名：旧调用方在迁移完成前仍可读取数值，但返回值已经是百分比而非层数。
export const getAntiAirLayers = getAntiAirReduction;
