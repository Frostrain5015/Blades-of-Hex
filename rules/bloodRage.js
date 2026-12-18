import { COMMANDER_CONFIG } from './commanders.js';

const { balance } = COMMANDER_CONFIG.berserker;

export function getBloodRageStacks(unit, hp = unit?.hp) {
    if (!unit || !(unit.maxHp > 0) || !Number.isFinite(hp) || hp >= unit.maxHp) return 0;
    const lost = unit.maxHp - Math.max(0,hp);
    // Scale the whole HP fraction first so exact 2% breakpoints don't
    // fall a stack short from floating-point division (e.g. 58/2).
    return Math.floor((lost*100) / (unit.maxHp*(balance.hpLossPerStackPct*100)));
}

export function getBloodRageAttackBonus(unit, hp = unit?.hp) {
    return Math.round((unit?.config?.attack || 0) * getBloodRageStacks(unit,hp) * balance.statBonusPerStackPct);
}

export function getBloodRageDefenseBonus(unit, hp = unit?.hp) {
    return getBloodRageStacks(unit,hp) * balance.statBonusPerStackPct;
}
