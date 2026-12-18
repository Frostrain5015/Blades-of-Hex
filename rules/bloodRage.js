import { COMMANDER_CONFIG } from './commanders.js';

const { balance } = COMMANDER_CONFIG.berserker;

export function getBloodRageStacks(unit, hp = unit?.hp) {
    if (!unit || !(unit.maxHp > 0) || !Number.isFinite(hp) || hp >= unit.maxHp) return 0;
    const hpLostRatio = (unit.maxHp - hp) / unit.maxHp;
    return Math.min(balance.maxStacks, Math.floor(hpLostRatio / balance.hpLossPerStackPct));
}

export function getBloodRageAttackBonus(unit, hp = unit?.hp) {
    return Math.round((unit?.config?.attack || 0) * getBloodRageStacks(unit,hp) * balance.statBonusPerStackPct);
}

export function getBloodRageDefenseBonus(unit, hp = unit?.hp) {
    return getBloodRageStacks(unit,hp) * balance.statBonusPerStackPct;
}
