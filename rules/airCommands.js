import { STRAFE_MISSING_HP_TEXT } from './strafe.js';
import { campaignBlocksAttack, campaignProtected, canTargetCampaignStructure } from './campaignCombat.js';
import { campToKey } from './camps.js';
import { getRoundIndex } from './turns.js';
import { isMechanicEnabled } from './mechanics.js';
import { COMMANDER_CONFIG } from './commanders.js';
import { areCommanderMechanicsSuppressed, isLandDeploymentTile } from './movement.js';
import { isCityDisabled } from './citySiege.js';
import { getHistoricalCost, hasNegativeWeatherImmunity, isCampCulture } from './cultures.js';
import { canAttack } from './diplomacy.js';
import { isUnitVisibleToCamp } from './visibility.js';
import { isNeutralAi } from './neutralDefense.js';
import { isAirfieldOperational } from './fortificationReadiness.js';
import { isPlayableBoardTile } from './boardLayout.js';
import astrologerDef from '../commander/astrologer.js';

export const AIRFIELD_BASE_RANGE = 8;

export const AIR_COMMAND_CONFIG = Object.freeze({
    strafe: Object.freeze({ name: '扫射', icon: '✈️', cost: 4, range: AIRFIELD_BASE_RANGE, cooldown: 2, targeting: 'anyTileGlobal', multiplier: 1, desc: `对目标造成空军伤害（可对空地/空城施放，引爆非己方地雷/水雷）；${STRAFE_MISSING_HP_TEXT}。` }),
    bombing: Object.freeze({ name: '轰炸', icon: '💣', cost: 5, range: AIRFIELD_BASE_RANGE, cooldown: 2, targeting: 'anyTileGlobal', multiplier: 1, desc: '对目标及其相邻地块造成范围空军伤害（溅射伤害为原本的一半），命中要塞单位时无视敌人25%的防御力，并引爆范围内非己方地雷/水雷。' }),
    airdrop: Object.freeze({ name: '空降', icon: '🪂', cost: 10, range: AIRFIELD_BASE_RANGE, cooldown: 3, targeting: 'emptyTile', multiplier: 0, desc: '在空地或无驻军的破城投放一名步兵，可直接占城。' }),
    recon: Object.freeze({ name: '侦察机', icon: '🔭', cost: 4, range: AIRFIELD_BASE_RANGE, cooldown: 2, targeting: 'anyTileGlobal', multiplier: 0, desc: '侦察目标区域并驱散迷雾（半径1~2格，持续1~2回合）。' }),
    stukaDiveBomb: Object.freeze({ name: '斯图卡俯冲射击', icon: '🦅', cost: 2, range: AIRFIELD_BASE_RANGE, cooldown: 0, targeting: 'anyTileGlobal', multiplier: 0.45, cultureId: 'de', desc: '俯冲扫射指定目标并附加「火海」（可对空地/空城施放，引爆非己方地雷/水雷）。' })
});

export const AIRFIELD_BASE_POWER = 50;
export const COLONEL_AIR_DAMAGE_BONUS = 0;
export const COLONEL_AIR_STACK_BONUS = 0.05;
export const COLONEL_AIR_MAX_STACKS = 8;
export const COLONEL_AIR_RANGE_BONUS = 2;
export const COLONEL_AIR_COOLDOWN_REDUCTION = 1;
export const COLONEL_ANTI_AIR_PIERCE = 0.15;
export const AIR_COMMAND_IMPACT_DELAY_MS = Object.freeze({
    strafe: 1200,
    bombing: 1200,
    stukaDiveBomb: 1000
});

/**
 * 把机场空军指令的结算结果转换为本地表现层的伤害数字。
 * 结算广播使用 damage 字段；兼容历史空袭结果的 dmg 字段。
 */
export function buildAirCommandDamageTexts(results, tileMap, now) {
    if (!Array.isArray(results) || !tileMap || typeof tileMap.get !== 'function') return [];
    const timestamp = Number.isFinite(now) ? now : performance.now();
    const texts = [];
    for (const result of results) {
        const tile = tileMap.get(`${result?.q},${result?.r}`);
        const value = Number(result?.resolvedDamage ?? result?.hpDamage ?? result?.damage ?? result?.dmg);
        if (!tile || !Number.isFinite(value) || value <= 0) continue;
        texts.push({
            x: tile.x,
            y: tile.y,
            value,
            isCrit: result?.isCrit === true,
            ...(result?.isCitySiege || result?.isCampaignStructure ? { isCityDamage:true } : {}),
            isAirDamage: true,
            timeLeft: 900,
            lastUpdate: timestamp
        });
    }
    return texts;
}

/**
 * 空军平台只读取所挂将领本人的面板攻击修正，不读取宿主兵种 ATK。
 * 以空军基础火力换算成定值，语义与普通单位构造时的将领攻击加成一致。
 */
export function getMountedCommanderAirAttackBonus(unit, baseAirPower) {
    if (!unit?.commander || unit.hp <= 0 || areCommanderMechanicsSuppressed(unit)) return 0;
    const modifier = Number(COMMANDER_CONFIG[unit.commander]?.definition?.atkBonusPct) || 0;
    return Math.round(Math.max(0, Number(baseAirPower) || 0) * modifier);
}

export function getAirfieldCommander(cityTile) {
    const unit = cityTile?.unit;
    return unit?.commander && unit.hp > 0 && unit.camp === cityTile.camp ? unit : null;
}

export function getAirfieldColonel(cityTile) {
    const unit = getAirfieldCommander(cityTile);
    return unit?.commander === 'colonel' && !areCommanderMechanicsSuppressed(unit) ? unit : null;
}

export function getAirCommandRange(cityTile) {
    return AIRFIELD_BASE_RANGE + (getAirfieldColonel(cityTile) ? COLONEL_AIR_RANGE_BONUS : 0);
}

export function getAirCommandCooldown(kind, cityTile) {
    const base = AIR_COMMAND_CONFIG[kind]?.cooldown || 0;
    if (base <= 0) return 0;
    const reduction = getAirfieldColonel(cityTile) ? COLONEL_AIR_COOLDOWN_REDUCTION : 0;
    return Math.max(0, base - reduction);
}

export function canAirCommandAirdropAt(tile) {
    return isLandDeploymentTile(tile) && !tile.unit && !tile.isPort
        && (!tile.isCity || isCityDisabled(tile));
}

export function getVisibleAirCommandKinds(cityTile, state) {
    return Object.keys(AIR_COMMAND_CONFIG).filter(kind => {
        const reqCulture = AIR_COMMAND_CONFIG[kind].cultureId;
        return !reqCulture || isCampCulture(state, cityTile?.camp, reqCulture);
    });
}

export function isAirfieldGrounded(cityTile, state) {
    return isMechanicEnabled(state, 'weatherEffects') && state?.weather === 'fog'
        && !hasNegativeWeatherImmunity(state, cityTile?.camp)
        && !astrologerDef.isInWeatherShield(cityTile, null, state.tileMap);
}



export function canTargetWithSingleAirCommand(tile, camp, state, unitOnly = false) {
    if (!isPlayableBoardTile(tile)) return false;
    const target = tile.unit;
    if (tile._campaignStructure) return !unitOnly && canTargetCampaignStructure(state,tile,null,'air',campToKey(camp));
    if (campaignProtected(state,tile,target) && !campaignBlocksAttack(state,tile,target)) return false;
    if (target) return target._campaignTargetable !== false && canAttack(state, camp, target.camp)
        && isUnitVisibleToCamp(target, camp, state);
    if (unitOnly) return false;
    // 空地/空城均可作为扫射/斯图卡目标（便于试探或扫除埋伏的非己方地雷/水雷），仅禁止误击己方完整主城
    if (tile.isCity && !canAttack(state, camp, tile.camp)) return false;
    return true;
}

export function getAirCommandCost(kind, cityTile, state) {
    return getHistoricalCost(AIR_COMMAND_CONFIG[kind]?.cost ?? Infinity, state, cityTile?.camp);
}

export function getAirCommandAvailability(kind, cityTile, state) {
    if (isNeutralAi(cityTile?.camp)) return { available: false, reason: '中立守军不执行空军指令' };
    const config = AIR_COMMAND_CONFIG[kind];
    const installation = cityTile?.installation;
    if (!config || !cityTile?.isCity || installation?.type !== 'airfield') return { available: false, reason: '没有机场' };
    if (config.cultureId && !isCampCulture(state, cityTile.camp, config.cultureId)) return { available: false, reason: '需对应国家文化加成' };
    if (!isMechanicEnabled(state, 'airCommands')) return { available: false, reason: '本关未开放空军' };
    if (!isAirfieldOperational(installation)) return { available: false, reason: '机场下回合启用' };
    if (cityTile.camp !== state?.currentCamp) return { available: false, reason: '不是当前阵营的机场' };
    if (isCityDisabled(cityTile)) return { available: false, reason: '城市处于瘫痪' };
    // 雾天停飞以机场地块的有效天气为准：夜观覆盖下视为晴天，可正常起飞
    if (isAirfieldGrounded(cityTile, state)) return { available: false, reason: '雾天停飞' };
    // 每种指令按 (机场 × 指令) 独立冷却；同回合可出动多种不同指令，不设机场级共享闸。
    const currentRound = getRoundIndex(state);
    const readyRound = installation.airCommandReadyRound?.[kind];
    const legacyCooldown = installation.cooldowns?.[kind] || 0;
    const cooldown = config.cooldown === 0 ? 0 : Number.isFinite(readyRound)
        ? Math.max(0, readyRound - currentRound)
        : Math.max(0, legacyCooldown);
    if (cooldown > 0) return { available: false, reason: `冷却${cooldown}回合`, cooldown };
    if (kind === 'recon' && (!state.skirmishFog || state.campaignMode)) return { available: false, reason: '仅遭遇战迷雾可用' };
    const campKey = campToKey(cityTile.camp);
    if ((state.playerGold?.[campKey] || 0) < getAirCommandCost(kind, cityTile, state)) return { available: false, reason: '金币不足' };
    return { available: true, reason: '', range: getAirCommandRange(cityTile), cooldown: 0 };
}

export function markAirCommandUsed(kind, cityTile, state) {
    const config = AIR_COMMAND_CONFIG[kind];
    if (!config || !cityTile?.installation) return;
    cityTile.installation.airCommandReadyRound ||= {};
    const cooldown = getAirCommandCooldown(kind, cityTile);
    // R 回合使用后，冷却 N 回合意味着 R+N+1 回合恢复；空军上校驻城时冷却 -1（最低 0 回合）。
    cityTile.installation.airCommandReadyRound[kind] = cooldown > 0 ? getRoundIndex(state) + cooldown + 1 : 0;
    if (cityTile.installation.cooldowns) cityTile.installation.cooldowns[kind] = 0;
    state.playerGold[campToKey(cityTile.camp)] -= getAirCommandCost(kind, cityTile, state);
}
