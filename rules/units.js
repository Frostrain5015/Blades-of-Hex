// rules/units.js — 0 阶标准兵种、专精与克制关系的单一规则源。

import { deepFreeze } from './freeze.js';
import { campToKey } from './camps.js';

/**
 * 所有可招募常规单位都从这里的 0 阶标准面板创建。
 * 专精面板差值与逐阶能力不得反写到本对象，避免招募阶段泄露专精。
 */
export const UNIT_CONFIG = deepFreeze({
    infantry: { name: '步兵', hp: 180, attack: 40, defense: 0.05, speed: 4, range: 1, cost: 8, color: '#0a0a0a', movementDomain: 'land' },
    cavalry: { name: '骑兵', hp: 160, attack: 50, defense: 0, speed: 8, range: 1, cost: 10, color: '#0a0a0a', movementDomain: 'land' },
    archer: { name: '炮兵', hp: 85, attack: 55, defense: 0, speed: 3, range: 2, cost: 12, color: '#0a0a0a', movementDomain: 'land' },
    mgNest: { name: '碉堡', hp: 200, attack: 40, defense: 0.05, speed: 0, range: 2, cost: 0, color: '#8B7355', movementDomain: 'land', rankLocked: true, building: true },
    shoreBattery: { name: '要塞炮', hp: 150, attack: 50, defense: 0, speed: 0, range: 2, cost: 10, color: '#6f6657', movementDomain: 'land', rankLocked: true, building: true },
    drone: { name: '无人机', hp: 75, attack: 30, defense: 0, speed: 8, range: 2, cost: 0, color: '#6bbcff', movementDomain: 'land', rankLocked: true, building: true },
    destroyer: { name: '驱逐舰', hp: 160, attack: 45, defense: 0, speed: 6, range: 1, cost: 10, color: '#477b8c', movementDomain: 'naval' },
    // 保留 warship 内部 ID 兼容旧存档与战役，显示及数值为 0 阶巡洋舰。
    warship: { name: '巡洋舰', hp: 175, attack: 50, defense: 0.05, speed: 4, range: 2, cost: 15, color: '#315f78', movementDomain: 'naval' },
    submarine: { name: '潜艇', hp: 100, attack: 50, defense: 0, speed: 8, range: 1, cost: 8, color: '#233f50', movementDomain: 'naval' },
    carrier: { name: '航空母舰', hp: 250, attack: 50, defense: 0.10, speed: 3, range: 5, cost: 18, color: '#244d69', movementDomain: 'naval', attackRole: 'carrierStrafe' },
    // ==== 历史文化特色兵种 ====
    us_marine: {
        name: '海军陆战队', hp: 200, attack: 55, defense: 0.05, speed: 8, range: 1, cost: 10,
        color: '#1b6d96', movementDomain: 'amphibious', baseType: 'cavalry',
        cultureId: 'us', isUniqueUnit: true, recruitmentSites: ['city', 'port']
    },
    gb_battleship: {
        name: '皇家战列舰', hp: 220, attack: 60, defense: 0.10, speed: 4, range: 2, cost: 18,
        color: '#3b4f6e', movementDomain: 'naval', baseType: 'warship',
        cultureId: 'gb', isUniqueUnit: true, recruitmentSites: ['port']
    },
    fr_heavy_cannon: {
        name: '巨炮', hp: 115, attack: 80, defense: 0, speed: 2, range: 5, cost: 15,
        color: '#334d39', movementDomain: 'land', baseType: 'archer',
        cultureId: 'fr', isUniqueUnit: true, recruitmentSites: ['city'], splashPct: 0.35
    },
    ru_katyusha: {
        name: '喀秋莎火箭炮', hp: 100, attack: 48, defense: 0, speed: 4, range: 2, cost: 15,
        color: '#8c1d18', movementDomain: 'land', baseType: 'archer',
        cultureId: 'ru', isUniqueUnit: true, recruitmentSites: ['city'], splashPct: 0.30
    },
    kmt_training_brigade: {
        name: '中央教导旅', hp: 210, attack: 42, defense: 0.05, speed: 4, range: 1, cost: 9,
        color: '#1f4488', movementDomain: 'land', baseType: 'infantry',
        cultureId: 'kmt', isUniqueUnit: true, recruitmentSites: ['city']
    },
    cpc_guerrilla: {
        name: '游击纵队', hp: 170, attack: 34, defense: 0.05, speed: 6, range: 3, cost: 13,
        color: '#9e3b14', movementDomain: 'land', baseType: 'infantry',
        cultureId: 'cpc', isUniqueUnit: true, recruitmentSites: ['city'], recruitmentLimit: 2
    },
    jp_samurai: {
        name: '帝国武士', hp: 210, attack: 50, defense: 0.05, speed: 5, range: 1, cost: 14,
        color: '#6b2259', movementDomain: 'land', baseType: 'infantry',
        cultureId: 'jp', isUniqueUnit: true, recruitmentSites: ['city']
    }
});

export function getUnitBaseType(unitOrType) {
    const type = typeof unitOrType === 'string' ? unitOrType : unitOrType?.type;
    return UNIT_CONFIG[type]?.baseType || type || '';
}

export function isUniqueCultureUnit(unitOrType) {
    const type = typeof unitOrType === 'string' ? unitOrType : unitOrType?.type;
    return UNIT_CONFIG[type]?.isUniqueUnit === true;
}

export function getMinimumAttackRange(type) {
    return type === 'fr_heavy_cannon' ? 2 : 1;
}

export function getAttackRangeCap(type) {
    if (type === 'carrier') return 7;
    return type === 'fr_heavy_cannon' ? 5 : 4;
}

export const DEFAULT_UNIQUE_RECRUITMENT_LIMIT = 2;

export function getUniqueRecruitmentLimit(type) {
    return isUniqueCultureUnit(type) ? (UNIT_CONFIG[type].recruitmentLimit ?? DEFAULT_UNIQUE_RECRUITMENT_LIMIT) : Infinity;
}

export function countLivingUnitsOfType(state, camp, type) {
    const campKey = campToKey(camp);
    return (state?.tiles || []).filter(({ unit }) =>
        unit?.type === type && unit.hp > 0 && campToKey(unit.camp) === campKey).length;
}

/** 特色兵种在场上限统一门控：返回当前存活数、上限、剩余可招名额及是否允许继续招募。 */
export function getUniqueRecruitmentStatus(state, camp, type) {
    const isUnique = isUniqueCultureUnit(type);
    const limit = getUniqueRecruitmentLimit(type);
    const count = isUnique && state && camp ? countLivingUnitsOfType(state, camp, type) : 0;
    const remaining = isUnique ? Math.max(0, limit - count) : Infinity;
    return {
        isUnique,
        limit,
        count,
        remaining,
        allowed: !isUnique || remaining > 0
    };
}

export function getRemainingUniqueRecruitmentSlots(state, camp, type) {
    return getUniqueRecruitmentStatus(state, camp, type).remaining;
}

export function canRecruitUniqueUnit(state, camp, type) {
    return getUniqueRecruitmentStatus(state, camp, type).allowed;
}

const DEFAULT_RECRUITMENT_SITES = Object.freeze({
    infantry: ['city'],
    cavalry: ['city'],
    archer: ['city'],
    destroyer: ['port'],
    warship: ['port'],
    submarine: ['port']
});

export function canUnitBeRecruitedAtSite(unitType, siteType) {
    const sites = UNIT_CONFIG[unitType]?.recruitmentSites ?? DEFAULT_RECRUITMENT_SITES[unitType];
    return Array.isArray(sites) ? sites.includes(siteType) : false;
}

/** 同类防御建筑最小间距：hexDistance 小于该值的同类建筑不得再建。 */
export const DEFENSE_BUILDING_MIN_DISTANCE = 7;

/** 防御建筑类型（同类间距规则适用）；战术卡/工程师建造同样受约束。 */
export const DEFENSE_BUILDING_TYPES = Object.freeze(['mgNest', 'shoreBattery']);

/** v2 四阶奖励合同。所有待校准数值集中在此处。 */
export const UNIT_RANK_CONFIG = deepFreeze({
    xpThresholds: [5, 15, 25, 35],
    rankUpHealLostPct: 0.25,
    rank2: { hp: 15, attack: 8 },
    rank4: { regenPct: 0.15, critBonus: 0.25 }
});

const spec = (name, panel, abilities, description) => ({ name, panel, abilities, description });

/**
 * 专精键保持全局唯一，便于联机校验、战役预设和旧存档迁移。
 * abilities 中带斜线语义的数值以 rank1/rank3 保存。
 */
export const UNIT_SPECIALIZATION_CONFIG = deepFreeze({
    infantry: {
        garrisonInfantry: spec('卫戍步兵', { hp: 210, attack: 40, defense: 0.10, speed: 4, range: 1 }, {
            cityRegen: { rank1: 0.10, rank3: 0.20 },
            holdFirstHitReduction: { rank1: 0.15, rank3: 0.25 }
        }, unit => `驻守城市时每回合恢复${Math.round((unit.getSpecializationAbility('cityRegen') || 0) * 100)}%最大生命；本回合未移动时，首次受击伤害降低${Math.round((unit.getSpecializationAbility('holdFirstHitReduction') || 0) * 100)}%。`),
        assaultInfantry: spec('突击步兵', { hp: 190, attack: 50, defense: 0.05, speed: 6, range: 1 }, {
            fortificationDamage: { rank1: 0.20, rank3: 0.35 },
            killHeal: { rank1: 0.10, rank3: 0.20 }
        }, unit => `对要塞单位的伤害提高${Math.round((unit.getSpecializationAbility('fortificationDamage') || 0) * 100)}%；击败敌军时立即恢复${Math.round((unit.getSpecializationAbility('killHeal') || 0) * 100)}%最大生命。`)
    },
    cavalry: {
        lightCavalry: spec('轻骑兵', { hp: 160, attack: 55, defense: 0.05, speed: 9, range: 1 }, {
            chargePerStep: { rank1: 0.10, rank3: 0.15, maxStacks: 3 },
            skirmishVisionBonus: 1
        }, unit => `每移动1格伤害提高${Math.round((unit.getSpecializationAbility('chargePerStep') || 0) * 100)}%，最多3层；未击败目标时可用剩余行动力撤退；遭遇战视野+1。`),
        heavyCavalry: spec('重骑兵', { hp: 180, attack: 50, defense: 0.10, speed: 5, range: 1 }, {
            counterDamageReduction: { rank1: 0.25, rank3: 0.40 },
            rangedArmorPierce: { rank1: 0.10, rank3: 0.15 }
        }, unit => `受到的反击伤害降低${Math.round((unit.getSpecializationAbility('counterDamageReduction') || 0) * 100)}%；攻击远程单位时无视敌人${Math.round((unit.getSpecializationAbility('rangedArmorPierce') || 0) * 100)}%防御力。`)
    },
    archer: {
        fieldGun: spec('野战炮', { hp: 100, attack: 60, defense: 0, speed: 3, range: 2 }, {
            armorPierce: { rank1: 0.08, rank3: 0.12, terrainOrWindMultiplier: 2 }
        }, unit => `无视敌人${Math.round((unit.getSpecializationAbility('armorPierce') || 0) * 100)}%防御；位于山地或风天时效果翻倍。`),
        antiAirArtillery: spec('防空炮', { hp: 110, attack: 45, defense: 0.05, speed: 4, range: 2 }, {
            antiAir: { radius: 2, rank1: 0.35, rank3: 0.50 }
        }, unit => `使2格内友军受到的空军伤害降低${Math.round((unit.getSpecializationAbility('antiAir') || 0) * 100)}%。`)
    },
    destroyer: {
        antiAirDestroyer: spec('防空驱逐舰', { hp: 175, attack: 45, defense: 0.10, speed: 6, range: 1 }, {
            antiAir: { radius: 2, rank1: 0.35, rank3: 0.50 }
        }, unit => `使2格内友军受到的空军伤害降低${Math.round((unit.getSpecializationAbility('antiAir') || 0) * 100)}%。`),
        antiSubDestroyer: spec('反潜驱逐舰', { hp: 165, attack: 45, defense: 0.05, speed: 7, range: 1 }, {
            submarineDetectionRadius: 2,
            submarineDamage: { rank1: 0.40, rank3: 0.60 }
        }, unit => `侦测2格内潜艇，对潜艇伤害提高${Math.round((unit.getSpecializationAbility('submarineDamage') || 0) * 100)}%。`)
    },
    warship: {
        fleetCruiser: spec('制海型巡洋舰', { hp: 200, attack: 55, defense: 0.10, speed: 4, range: 2 }, {
            shipDamage: { rank1: 0.25, rank3: 0.4 },
            extraSalvo: { rank1: 0.25, rank3: 0.4, multiplier: 0.5 }
        }, unit => `对海军单位的伤害提高${Math.round((unit.getSpecializationAbility('shipDamage') || 0) * 100)}%，并有同等概率舰炮齐射造成原本50%的额外伤害。`),
        supportCruiser: spec('支援型巡洋舰', { hp: 180, attack: 60, defense: 0.05, speed: 5, range: 3 }, {
            landDamage: 0.40,
            shoreSplashChance: { rank1: 0.25, rank3: 0.40, multiplier: 0.30, totalDamageCap: 1 }
        }, unit => `对陆地单位造成的伤害提高${Math.round((unit.getSpecializationAbility('landDamage') || 0) * 100)}%；攻击要塞单位时有${Math.round((unit.getSpecializationAbility('shoreSplashChance') || 0) * 100)}%的概率对相邻敌方单位造成相当于原本30%的溅射伤害。`)
    }
});

export const UNBRANCHED_UNIT_REWARDS = deepFreeze({
    submarine: {
        rank1: { ability: 'submerge', nextAttackDamage: 0.25 },
        rank3: { ability: 'submerge', nextAttackDamage: 0.40 }
    },
    carrier: {
        rank1: { ability: 'carrierAviation', damageBonus: 0.15 },
        rank3: { ability: 'carrierAviation', damageBonus: 0.30 }
    }
});

const BUILDING_TYPES = new Set(Object.entries(UNIT_CONFIG)
    .filter(([, config]) => config.building === true || config.rankLocked === true)
    .map(([type]) => type));

const SPECIALIZATION_TO_TYPE = new Map();
for (const [type, options] of Object.entries(UNIT_SPECIALIZATION_CONFIG)) {
    for (const key of Object.keys(options)) SPECIALIZATION_TO_TYPE.set(key, type);
}

export function isBuildingUnit(unitOrType) {
    const type = typeof unitOrType === 'string' ? unitOrType : unitOrType?.type;
    return BUILDING_TYPES.has(type);
}

export function isRankLockedUnit(unitOrType) {
    const type = typeof unitOrType === 'string' ? unitOrType : unitOrType?.type;
    return unitOrType?._rankLocked === true || UNIT_CONFIG[type]?.rankLocked === true;
}

/**
 * 固定火力点：不可移动的战斗建筑（碉堡/岸防炮）。
 * 无人机共享 building 标记（用于禁止军衔/专精）但可移动，不算固定火力点。
 */
export function isStaticBattleStructure(unitOrType) {
    const type = typeof unitOrType === 'string' ? unitOrType : unitOrType?.type;
    const config = UNIT_CONFIG[type];
    return config?.building === true && (config.speed ?? 0) === 0;
}

/**
 * “要塞单位”：仅包括城市（中心城市/城郭及城内驻军）、碉堡与要塞炮。
 * 无人机与野战工事（战壕/高射机枪）不算要塞，显式排除。
 * 接受真实 Unit（走 building/isCity 分支）或只带 tile 的裸壳（供空城攻城复用）。
 */
export function isStrongpointTarget(target) {
    if (!target) return false;
    if (isBuildingUnit(target) && target.type !== 'drone') return true;
    // 城郭（isUrban）驻军与中心城市驻军同属要塞目标，共享城市血池庇护。
    return !!(target.tile?.isCity || target.tile?.isUrban);
}

export function getSpecializationOptions(unitOrType) {
    const type = typeof unitOrType === 'string' ? unitOrType : unitOrType?.type;
    const options = UNIT_SPECIALIZATION_CONFIG[type] || {};
    return Object.entries(options).map(([key, value]) => ({ key, ...value }));
}

export function getSpecialization(type, specializationKey) {
    return UNIT_SPECIALIZATION_CONFIG[type]?.[specializationKey] || null;
}

export function getSpecializationBaseType(specializationKey) {
    return SPECIALIZATION_TO_TYPE.get(specializationKey) || null;
}

export function isValidSpecialization(type, specializationKey) {
    return Boolean(specializationKey && getSpecializationBaseType(specializationKey) === type);
}

export function unitNeedsSpecialization(unit) {
    return !!unit
        && !isRankLockedUnit(unit)
        && Number(unit._rank ?? unit.rank ?? 0) >= 1
        && getSpecializationOptions(unit).length > 0
        && !unit.specializationKey;
}

export function getSpecializationAbilityValue(unit, abilityKey) {
    const rank = Math.max(0, Number(unit?._rank ?? unit?.rank ?? 0));
    const ability = getSpecialization(unit?.type, unit?.specializationKey)?.abilities?.[abilityKey];
    if (ability == null) return null;
    if (typeof ability !== 'object' || Array.isArray(ability)) return ability;
    if (rank >= 3 && ability.rank3 != null) return ability.rank3;
    if (rank >= 1 && ability.rank1 != null) return ability.rank1;
    return ability;
}

/** 派生当前军衔与专精应有的面板；不会修改传入对象。 */
export function resolveUnitRankProfile(type, rank = 0, specializationKey = null) {
    const base = UNIT_CONFIG[type];
    if (!base) return null;
    const normalizedRank = Math.max(0, Math.min(4, Math.trunc(Number(rank) || 0)));
    const selected = normalizedRank >= 1 && isValidSpecialization(type, specializationKey)
        ? getSpecialization(type, specializationKey)
        : null;
    const pendingSpecialization = normalizedRank >= 1
        && getSpecializationOptions(type).length > 0
        && !selected;
    const rewardRank = pendingSpecialization ? 0 : normalizedRank;
    const panel = selected?.panel || base;
    const rank2 = rewardRank >= 2 ? UNIT_RANK_CONFIG.rank2 : { hp: 0, attack: 0 };
    const carrierAttack = type === 'carrier' ? rank2.attack : 0;
    return {
        hp: panel.hp + rank2.hp,
        attack: panel.attack + rank2.attack,
        defense: panel.defense,
        speed: panel.speed,
        range: panel.range,
        rankCritBonus: rewardRank >= 4 ? UNIT_RANK_CONFIG.rank4.critBonus : 0,
        rankRegenPct: rewardRank >= 4 ? UNIT_RANK_CONFIG.rank4.regenPct : 0,
        carrierAirPowerBonus: carrierAttack,
        specializationKey: selected ? specializationKey : null,
        pendingSpecialization,
        unbranchedReward: rewardRank >= 3
            ? UNBRANCHED_UNIT_REWARDS[type]?.rank3 || null
            : rewardRank >= 1 ? UNBRANCHED_UNIT_REWARDS[type]?.rank1 || null : null
    };
}

export function getUnitDisplayName(unit) {
    return getSpecialization(unit?.type, unit?.specializationKey)?.name
        || UNIT_CONFIG[unit?.type]?.name
        || unit?.type
        || '';
}

/** AI 与无控制者使用的确定性兜底；不含随机数，保证联机重放一致。 */
export function chooseDefaultSpecialization(unit, state = null, policy = {}) {
    const specializationOptions = getSpecializationOptions(unit, state);
    if (!specializationOptions.length) return null;
    const units = (state?.tiles || []).map(tile => tile.unit).filter(Boolean);
    const hostileUnits = units.filter(other => other.camp !== unit.camp);
    const intelligence = policy.intelligence || 'medium';
    if (intelligence === 'easy') return specializationOptions[0].key;
    if (unit.type === 'archer') {
        const hostileAirfields = (state?.tiles || []).filter(tile =>
            tile.isCity && tile.camp && tile.camp !== unit.camp && tile.camp.id !== 'neutral'
            && tile.installation?.type === 'airfield' && tile.installation?.status === 'ready').length;
        const hostileColonels = hostileUnits.filter(other =>
            other.commander === 'colonel' && other.camp?.id !== 'neutral').length;
        const hostileAirPlatforms = hostileUnits.filter(other => other.type === 'carrier' || other._isDrone).length
            + hostileAirfields + hostileColonels;
        const ownArtilleryCount = units.filter(other =>
            other.camp === unit.camp && other.type === 'archer').length;
        const ownAntiAir = units.filter(other =>
            other.camp === unit.camp && other.specializationKey === 'antiAirArtillery').length;
        const needsAntiAir = hostileAirPlatforms >= (intelligence === 'hard' ? 2 : 1)
            && (ownArtilleryCount >= 2 || hostileAirPlatforms >= 3)
            && ownAntiAir < Math.max(1, Math.ceil(hostileAirPlatforms / 2));
        return needsAntiAir ? 'antiAirArtillery' : 'fieldGun';
    }
    if (unit.type === 'destroyer') {
        const enemySubs = hostileUnits.filter(other => other.type === 'submarine').length;
        const ownAntiSub = units.filter(other =>
            other.camp === unit.camp && other.specializationKey === 'antiSubDestroyer').length;
        return enemySubs > ownAntiSub ? 'antiSubDestroyer' : 'antiAirDestroyer';
    }
    if (unit.type === 'warship') {
        return hostileUnits.filter(other => other.config?.movementDomain === 'naval').length
            >= hostileUnits.filter(other => other.config?.movementDomain !== 'naval').length
            ? 'fleetCruiser' : 'supportCruiser';
    }
    if (unit.type === 'infantry') return unit.tile?.isCity ? 'garrisonInfantry' : 'assaultInfantry';
    if (unit.type === 'cavalry') {
        const rangedThreats = hostileUnits.filter(other =>
            other.type === 'archer' || other.type === 'mgNest' || other.type === 'carrier').length;
        return intelligence === 'hard' && rangedThreats >= 3 ? 'heavyCavalry' : 'lightCavalry';
    }
    return specializationOptions[0].key;
}

/** 行为克制关系。专精与文化特色兵种自动继承其基础模板兵种的行列。 */
const targetTypes = Object.keys(UNIT_CONFIG);
const baseCounterOverrides = {
    infantry: { archer: 0.75, cavalry: 1.25, mgNest: 0.75 },
    archer: { cavalry: 0.75, infantry: 1.25, mgNest: 1.25 },
    cavalry: { infantry: 0.75, archer: 1.25, mgNest: 0.75 },
    mgNest: { infantry: 1.25, archer: 0.75, cavalry: 1.25 },
    shoreBattery: { destroyer: 1.25, warship: 1.25, submarine: 1.25, carrier: 1.25 },
    drone: { infantry: 1.25 },
    destroyer: { warship: 0.75, submarine: 1.25 },
    warship: { destroyer: 1.25, submarine: 0.75, carrier: 1.25 },
    submarine: { destroyer: 0.75, warship: 1.25, carrier: 1.25 },
    carrier: {}
};
const relationRow = baseType => {
    const overrides = baseCounterOverrides[baseType] || {};
    return Object.fromEntries(targetTypes.map(type => {
        const defenderBase = UNIT_CONFIG[type]?.baseType || type;
        return [type, overrides[type] ?? overrides[defenderBase] ?? 1];
    }));
};

export const COUNTER_RELATION = deepFreeze(
    Object.fromEntries(targetTypes.map(type => {
        const baseType = UNIT_CONFIG[type]?.baseType || type;
        return [type, relationRow(baseType)];
    }))
);

/** 碉堡兵种被动【机枪】：对步兵/骑兵（含对应特色兵种）造成的伤害提高（与岸防炮对舰加成同类，归入②增伤乘区）。 */
export const MG_NEST_MACHINE_GUN_DAMAGE_BONUS = 0.50;

/** 【机枪】增伤判定：攻击方为碉堡且目标为步兵或骑兵时返回加成，否则为 0。 */
export function getMachineGunDamageBonus(attackerType, defenderType) {
    const defenderBase = getUnitBaseType(defenderType);
    return attackerType === 'mgNest' && (defenderBase === 'infantry' || defenderBase === 'cavalry')
        ? MG_NEST_MACHINE_GUN_DAMAGE_BONUS
        : 0;
}
