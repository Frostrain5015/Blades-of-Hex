// rules/aurelia.js — 奥雷利亚王国阵营协同规则。
// 这里只保存成员身份、平衡参数与无副作用的判定；实际扣血/抬血由 Unit 统一伤害入口结算。

import { isFriendly } from './diplomacy.js';
import { campToKey } from './camps.js';
import { isFactionSynergyRuleActive } from './cultures.js';
import { getRoundIndex } from './turns.js';
import {
    AURELIA_COMMANDER_IDS,
    AURELIA_FACTION_SYNERGY,
    getCommanderFactionSynergy,
    getLivingCommanderUnits
} from './factionSynergies.js';

export { AURELIA_COMMANDER_IDS };

export const AURELIA_FACTION_PASSIVE = Object.freeze({
    name: AURELIA_FACTION_SYNERGY.hero.title,
    icon: AURELIA_FACTION_SYNERGY.marker.symbol,
    type: '阵营被动',
    rescueCurrentHpCostPct: 0.20,
    rescuedMaxHpPct: 0.40,
    usesPerMatch: 2
});

export const AURELIA_OATH_EFFECT = Object.freeze({
    name: '鸢尾花的加护',
    icon: '⚜️',
    durationRounds: 2,
    attackBonusPct: 0.30,
    defenseBonusPct: 0.30,
    desc: '攻击力和防御力各提高30%',
    color: '#e7bf69'
});

export function isAureliaCommanderId(commanderId) {
    return getCommanderFactionSynergy(commanderId)?.id === AURELIA_FACTION_SYNERGY.id;
}

export function isAureliaCommanderUnit(unit) {
    return Boolean(unit?.isCommanderUnit && isAureliaCommanderId(unit.commander));
}

export function getAureliaCampKey(unit) {
    return unit?.camp ? campToKey(unit.camp) : null;
}

export function getLivingAureliaCommanders(gameState, camp) {
    return getLivingCommanderUnits(gameState,camp).filter(isAureliaCommanderUnit);
}

function getAureliaOathSpent(gameState) {
    // Older saves record a successful rescue as true instead of 1.
    return Object.values(gameState?._aureliaOathUsed || {})
        .reduce((sum,value)=>sum+Math.max(0,Number(value)||0),0);
}

export function getAureliaOathRemainingUses(gameState) {
    return Math.max(0,AURELIA_FACTION_PASSIVE.usesPerMatch-getAureliaOathSpent(gameState));
}

export function wasAureliaOathRescued(unit,gameState) {
    return unit?.id!=null && (gameState?._aureliaOathRescuedIds || []).includes(String(unit.id));
}

export function getIrisOathBudget(unit,gameState) {
    const campKey=gameState?.localPlayerCampKey;
    if (gameState?.campaignId!=='iris-blood' || !campKey || !unit?.camp
        || !isFriendly(gameState,campKey,unit.camp) || !(unit.isCommanderUnit || unit._royalBadge==='king')) return null;
    const commanders=(gameState.tiles || []).map(tile=>tile.unit).filter(candidate=>candidate?.hp>0
        && (candidate.isCommanderUnit || candidate._royalBadge==='king') && isFriendly(gameState,campKey,candidate.camp));
    const spent=getAureliaOathSpent(gameState);
    return {campKey,commanders,spent,remaining:getAureliaOathRemainingUses(gameState)};
}

export function spendAureliaOath(unit,gameState) {
    const key=getIrisOathBudget(unit,gameState)?.campKey ?? getAureliaCampKey(unit);
    gameState._aureliaOathUsed ||= {};
    gameState._aureliaOathUsed[key]=(Number(gameState._aureliaOathUsed[key])||0)+1;
    (gameState._aureliaOathRescuedIds ||= []).push(String(unit.id));
}

export function hasAureliaOathPassive(unit, gameState) {
    const budget=getIrisOathBudget(unit,gameState);
    if (budget) return isFactionSynergyRuleActive(gameState) && budget.commanders.length>=2;
    return isFactionSynergyRuleActive(gameState)
        && !unit?._irisRegencyCamp && isAureliaCommanderUnit(unit)
        && getLivingAureliaCommanders(gameState, unit.camp).length >= 2;
}

export function hasUsedAureliaOath(unit, gameState) {
    return wasAureliaOathRescued(unit,gameState) || getAureliaOathRemainingUses(gameState)===0;
}

export function canTriggerAureliaRescue(unit, gameState) {
    return hasAureliaOathPassive(unit, gameState) && !hasUsedAureliaOath(unit, gameState);
}

export function chooseAureliaRescuer(rescuedUnit, gameState) {
    if (!rescuedUnit) return null;
    const candidates = (getIrisOathBudget(rescuedUnit,gameState)?.commanders || getLivingAureliaCommanders(gameState, rescuedUnit.camp))
        .filter(unit => unit !== rescuedUnit);
    candidates.sort((left, right) => {
        const leftRatio = left.hp / Math.max(1, left.maxHp);
        const rightRatio = right.hp / Math.max(1, right.maxHp);
        if (rightRatio !== leftRatio) return rightRatio - leftRatio;
        if (right.hp !== left.hp) return right.hp - left.hp;
        return String(left.id).localeCompare(String(right.id));
    });
    return candidates[0] || null;
}

export function getAureliaOathRemainingRounds(unit, gameState) {
    if (!unit || !gameState) return 0;
    const expiresAt = Number(unit._aureliaOathUntilRound) || 0;
    return Math.max(0, expiresAt - getRoundIndex(gameState));
}

export function hasAureliaOathEffect(unit, gameState) {
    return getAureliaOathRemainingRounds(unit, gameState) > 0;
}
