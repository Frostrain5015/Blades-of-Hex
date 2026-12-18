import { getAttackReadyEffects } from '../rules/attackReadyEffects.js';
import { getStrafeMissingHpAttack } from '../rules/strafe.js';
import { applyWatcherDefense, WATCHER_MOVEMENT_REDUCTION, absorbCampaignWard, campaignBlocksAttack, campaignProtected } from '../rules/campaignCombat.js';
import { presentCampaignWardBlock } from './wardBlockPresentation.js';
import { resultDamageType } from '../rules/damageTypes.js';
import { isDefenseBuildingOperational, isFieldFortificationOperational } from '../rules/fortificationReadiness.js';
import { presentCombatDodge } from './dodgePresentation.js';
import { presentCritRateChange } from './critRateFeedback.js';
import { hasIrisBloodline, rollIrisBloodlineDodge } from '../rules/irisBloodline.js';
import { getIrisNavalMedalDefense, ignoresIrisTransportPenalty, getIrisArtilleryDefenseBonus, getIrisArtilleryCritBonus, getIrisAirDamageBonus } from '../rules/irisBloodMedals.js';
import { CAMP, campToKey } from '../rules/camps.js';
import {
    UNIT_CONFIG,
    COUNTER_RELATION,
    chooseDefaultSpecialization,
    getSpecializationAbilityValue,
    getSpecialization,
    getMachineGunDamageBonus,
    getAttackRangeCap,
    getMinimumAttackRange,
    isRankLockedUnit,
    isStaticBattleStructure,
    isStrongpointTarget,
    isValidSpecialization,
    getUnitBaseType,
    resolveUnitRankProfile,
    unitNeedsSpecialization
} from '../rules/units.js';
import { MORALE_CONFIG, TERRAIN_CONFIG, FORTIFICATION_CONFIG } from '../rules/terrain.js';
import { hexDistance, HEX_NEIGHBORS } from '../rules/hex.js';
import { getRoundIndex } from '../rules/turns.js';
import { getCommander, getCommanderDefenseBonus, getCommanderAuraDefenseBonus, getCommanderAllyAuraDamage, getCommanderAttackBonus, getCommanderAuraAttackBonus, getCommanderDamageBonusPct, getCommanderWeatherDebuff, getEffectiveWeather, isCommanderGuaranteedCrit, getCommanderCritRateBonus, triggerCommanderOnMoraleChange, triggerCommanderAllyDamage } from './commanderInterface.js';
import { nextId } from './uid.js';
import { emit } from './eventBus.js';
import { getBaseMorale, raiseBaseMorale } from '../rules/morale.js';
import { COMBAT_BALANCE } from '../rules/constants.js';
import { COMMANDER_CONFIG } from '../rules/commanders.js';
import { FRONTEND_TEXT } from '../rules/uiText.js';
import { campFromKey, canAttack, isFriendly, isHostile } from '../rules/diplomacy.js';
import { isMechanicEnabled } from '../rules/mechanics.js';
import { isRangedCombatAttack } from '../rules/attackPresentation.js';
import { getAntiAirReduction } from '../rules/antiAir.js';
import { getCityDefenseBonus, getCannonSiegeDamageBonus, isCannonSiegeTargetTile } from '../rules/citySiege.js';
import { FREE_RESISTANCE_EFFECT, getFreeResistanceTurnDeadline, getCulturalWaterMovementBonus, getCulturalXpMultiplier, getNeverSurrenderStatBonus, getNeverSurrenderAttackBonus, getFireSeaDefenseReduction, isHeavyCannonDeployed, hasNegativeWeatherImmunity, isCampCulture } from '../rules/cultures.js';
import { markSubmarineDamagedWhileExposed } from '../rules/visibility.js';
import {
    COLONEL_AIR_DAMAGE_BONUS,
    COLONEL_AIR_MAX_STACKS,
    COLONEL_AIR_RANGE_BONUS,
    COLONEL_AIR_STACK_BONUS,
    COLONEL_ANTI_AIR_PIERCE,
    getMountedCommanderAirAttackBonus
} from '../rules/airCommands.js';
import { presentBloodRageHpChange, readBloodRageHpChanges } from './bloodRageFeedback.js';
import { areCommanderMechanicsSuppressed, canUnitOccupyTile, getTransportBaseDefense, getUnitCombatRange, getUnitMovementDomain, isBoardWallBetween, isEmbarkableLandUnit, TRANSPORT_RULES, TRANSPORT_SPEED_CAP } from '../rules/movement.js';
import { isWaterTile } from '../rules/surfaces.js';
import { canUnitTargetUnit, getCrossDomainDamageBonus, getMarineAssaultDamageBonus, getRoyalEscortBonus, ROYAL_ESCORT_DODGE } from '../rules/naval.js';
import {
    AURELIA_FACTION_PASSIVE,
    AURELIA_OATH_EFFECT,
    canTriggerAureliaRescue,
    chooseAureliaRescuer,
    spendAureliaOath,
    getAureliaOathRemainingRounds,
    hasAureliaOathEffect
} from '../rules/aurelia.js';
import { getFellowRobeDefenseBonus } from '../rules/factionSynergies.js';
import { getSunMoonOathCritBonus } from '../rules/tianheng.js';
import { isBloodMoonHealSuppressed } from '../rules/noctis.js';
import { isHealingBlocked } from '../rules/healing.js';
import { distributeKmtPoolChange, getKmtLinkedUnits, getKmtLinkDamageBonus, getKmtLinkDefenseBonus, getKmtPoolCapacity } from '../rules/kmtStronghold.js';
import {
    accrueEagleDamageTaken,
    accrueEagleSynergyDamage,
    resolveEagleDamageCreditCampKey,
    resolveEagleDamageTakenCampKey
} from '../rules/eagle.js';
import { enqueueFloatText, enqueueResultFloatText, adjustLatestDamageText, isFloatTextCaptureSuppressed } from './floatTexts.js';
import { resolveAiDifficultyProfile } from '../ai/difficulty.js';

// 延迟引用，由游戏逻辑设置(避免循环依赖)
let _logMessage = null;
let _gameState = null;
let _isNetworkGame = null;
let _onAutoSpecialized = null;
// 晋升事件收集（供联机同步，每轮 action 前清空）
export let _pendingRankUps = [];
export function setLogMessageRef(fn) { _logMessage = fn; }
export function setGameStateRef(ref) { _gameState = ref; }
export function setIsNetworkGameRef(fn) { _isNetworkGame = fn; }
export function setAutoSpecializationRecorder(fn) { _onAutoSpecialized = fn; }

/**
 * 是否允许为该单位走 AI 自动选专精路径。
 * 联机对局中所有玩家席位都是人类，仅中立阵营可自动选择；
 * 这同时防御旧版本快照里被污染成 'ai' 的玩家阵营 controller。
 */
function _allowAutoSpecialization(unit) {
    const campKey = campToKey(unit.camp);
    if (campKey === 'neutral') return true;
    const controller = _gameState?.factions?.[campKey]?.controller;
    return controller === 'ai' && !(_isNetworkGame?.());
}

function _autoSpecializationPolicy(unit) {
    const campKey = campToKey(unit.camp);
    return {
        // 中立方保持原有通用策略；玩家阵营 AI 必须读取自己的分档，
        // 尤其是非对称自对局中不能沿用当前全局难度。
        intelligence: campKey === 'neutral'
            ? 'medium'
            : resolveAiDifficultyProfile(_gameState, campKey).id
    };
}

function _triggerFrenchFreeResistance(victim, state) {
    if (!victim?.tile || !state?.tileMap || !isCampCulture(state, victim.camp, 'fr')) return false;
    const key = campToKey(victim.camp);
    const round = getRoundIndex(state);
    const readyRounds = (state._freeResistanceReadyRound ||= {});
    if ((readyRounds[key] || 0) > round) return false;
    const affected = [];
    const delayMs = Math.max(0, (victim._deferImpactFxUntil || 0) - performance.now());
    for (const [dq, dr] of HEX_NEIGHBORS) {
        const nb = state.tileMap.get(`${victim.tile.q + dq},${victim.tile.r + dr}`);
        const ally = nb?.unit;
        if (!ally || ally.hp <= 0 || !isFriendly(state, ally.camp, victim.camp)) continue;
        const shieldBefore = ally.activeShield;
        ally._freeResistanceUntilTurn = getFreeResistanceTurnDeadline(state, ally.camp);
        ally._freeResistanceShield = FREE_RESISTANCE_EFFECT.shield;
        affected.push({ q: ally.tile.q, r: ally.tile.r, x: ally.tile.x, y: ally.tile.y,
            shieldBefore, shieldAfter: ally.activeShield });
    }
    if (affected.length) {
        readyRounds[key] = round + FREE_RESISTANCE_EFFECT.cooldownRounds;
        const event = {
            q: victim.tile.q, r: victim.tile.r, x: victim.tile.x, y: victim.tile.y, delayMs, affected
        };
        if (!isFloatTextCaptureSuppressed()) (state._pendingFreeResistanceFx ||= []).push(event);
        emit('fx:freeResistance', event);
        _logMessage?.(`${victim.camp.name}触发【${FREE_RESISTANCE_EFFECT.name}】，${affected.length}支友军士气上升并获得临时护盾`);
    }
    return affected.length > 0;
}

function _applyKmtPoolHp(entries, source, { attacker = null, sourceCampKey = null, effect } = {}) {
    const changes = entries.map(({ unit, hp }) => ({ unit, oldHp: unit.hp, hp }));
    for (const { unit, hp } of changes) unit.hp = hp;
    for (const { unit, hp, oldHp } of changes) {
        if (hp === oldHp) continue;
        emit('match:unitHpChanged', {
            unit, unitId: unit.id, oldHp, newHp: hp, delta: hp - oldHp,
            source, sourceUnit: attacker, sourceUnitId: attacker?.id || null, sourceCampKey, effect
        });
    }
    return changes;
}

export class Unit {
    constructor(type, camp, tile, isNewRecruit = false, idOverride = null, commander = null, transportState = null, specializationKey = null) {
        this.id = idOverride ?? nextId();
        this.type = type;
        this.config = UNIT_CONFIG[type];
        if (!this.config) throw new TypeError(`Unknown unit type: ${type}`);
        this.isEmbarked = transportState?.isEmbarked === true
            && isWaterTile(tile)
            && isEmbarkableLandUnit({ type, config: this.config });
        if (!canUnitOccupyTile({ type, config: this.config, isEmbarked: this.isEmbarked }, tile)) {
            throw new TypeError(`Unit ${type} cannot occupy tile ${tile?.q},${tile?.r}`);
        }
        this.movementDomain = getUnitMovementDomain({ type, config: this.config });
        this.camp = camp;
        this.commander = commander;
        // 战役剧情身份与玩法将领原型分离；标准对局保持这些字段为空。
        this.storyCommanderId = null;
        this.commanderName = '';
        this.commanderPortrait = commander || null;
        this._centurionTriggered = false;
        // 应用将领属性加成（百分比化：基于兵种基础面板）
        const cmdCfg = commander ? getCommander(commander) : null;
        const hpBonus = cmdCfg ? Math.round(this.config.hp * (cmdCfg.hpBonusPct || 0)) : 0;
        const atkBonus = cmdCfg ? Math.round(this.config.attack * (cmdCfg.atkBonusPct || 0)) : 0;
        const spdBonus = cmdCfg ? (cmdCfg.spdBonus || 0) : 0;
        this.hp = this.config.hp + hpBonus;
        this.maxHp = this.config.hp + hpBonus;
        this._atkBonus = atkBonus;
        this.canAct = true;
        this.tile = tile;
        this.movedThisTurn = false;
        this.moveDistance = 0;
        this.counterAttackCount = 0;
        this._timesAttackedThisTurn = 0;
        this.isNewRecruit = isNewRecruit;
        this._morale = 2;
        this.moraleBoostUntil = 0;
        this.moralePenaltyUntil = 0;
        this._flankingMoraleBase = null;
        this._flankingMoralePenalty = 0;
        this._flankingMoraleActivePenalty = 0;
        this._applyingFlankingMorale = false;
        this.godMode = false;
        this._xp = 0;
        this._rank = 0;
        this.specializationKey = null;
        this._pendingSpecialization = false;
        this._rankLocked = isRankLockedUnit(type);
        this._rankPanelHpBonus = 0;
        this._rankPanelAttackBonus = 0;
        this._rankPanelDefenseBonus = 0;
        this._rankPanelSpeedBonus = 0;
        this._rankPanelRangeBonus = 0;
        // 旧字段暂留为只读兼容槽；v2 的防御全部由面板差值派生。
        this._rankDefBonus = 0;
        this._rankCritBonus = 0;
        this._rankRegenPct = 0;
        this._fallen = false;
        this._shieldPulseUntil = 0;
        this.activeSkillCD = 0;
        this.activeSkillDur = 0;
        this._imprisoned = false;
        this._isImmobile = false;
        // 城防联动：随指定城市易主的驻防单位（如无主航路离岛岸防炮），{q,r} 或 null
        this._followsCity = null;
        this._engineerConstruction = null;
        this._campaignEffects = [];  // [{id,name,emoji,duration,statMods:{atkPct,defPct,spdPct,hpPct}}]
        this._aureliaOathUntilRound = 0;
        this._sunMoonOathUntilRound = 0;
        this._engineerScaffold = null;
        this._engineerBunkerCD = 0;
        this._phantomStacks = 0;
        this._berserkerQixue = false;
        this._banzaiReadyRound = 0;
        this._banzaiFollowupTurn = null;
        this._guerrillaHiddenThroughRound = null;
        this._guerrillaReadyRound = 0;
        this._heavyCannonAutoFiredThisTurn = false;
        this._freeResistanceUntilTurn = 0;
        this._freeResistanceShield = 0;
        this._submarineLastAttackRound = null;
        this._submarineDamagedWhileExposed = false;
        this._shield = 0;
        this._shieldMax = 0;
        this._shieldTurns = 0;
        this._poison = null;
        this._displayShield = 0;
        this.remainingMP = this.config.speed + spdBonus;
        this.displaySpeed = this.config.speed + spdBonus;
        // 移动动画状态（瞬时，不参与序列化）
        this.movePath = null;       // [{x, y}, ...] waypoints
        this.movePathStart = 0;
        this.movePathDuration = 0;
        // HP 显示平滑过渡
        this.displayHp = this.hp;
        tile.unit = this;
        if (specializationKey) this._setRestoredSpecialization(specializationKey);
    }

    get morale() {
        const suppressed = this._katyushaMoraleUntilTurn > (_gameState?.turnCounter ?? 0) ? this._katyushaMoraleDrop : 0;
        const boosted = this._freeResistanceUntilTurn > (_gameState?.turnCounter ?? 0)
            ? Math.min(3, this._morale + 1) : this._morale;
        return Math.max(0, boosted - suppressed);
    }
    get activeShield() {
        return (this._shield || 0) + (this._freeResistanceUntilTurn > (_gameState?.turnCounter ?? 0) ? this._freeResistanceShield : 0);
    }
    // Native card snapshots/cleanses use the existing property. A campaign
    // can contribute an independent lock without extending the native card.
    get _imprisoned() {
        return this._nativeImprisoned || this._campaignImprisoned === true;
    }
    set _imprisoned(value) {
        this._nativeImprisoned = Boolean(value);
    }
    set morale(v) {
        const old = this._morale;
        const normalized = Math.max(0, Math.min(3, Math.round(Number(v) || 0)));
        this._morale = normalized;
        if (this._irisWhisperUntil && !this._applyingFlankingMorale && normalized !== 1) {
            delete this._irisWhisperUntil;
        }
        // 攻心等效果更新基础士气，阵型惩罚继续作用于显示和战斗使用的数值。
        if (!this._applyingFlankingMorale && Number.isFinite(this._flankingMoraleBase)) {
            this._flankingMoraleBase = normalized;
            const penalty = Math.max(0, Math.min(2, Number(this._flankingMoralePenalty) || 0));
            this._morale = Math.max(0, normalized - penalty);
        }
        if (old !== this._morale) triggerCommanderOnMoraleChange(this, old, this._morale);
    }

    // 返回当前限时效果列表（供 tooltip / UI 展示）
    // 格式：{ label, desc, color, remaining }
    getTimedEffects(gameState) {
        const effects = [];
        const curRound = gameState ? getRoundIndex(gameState) : 0;

        if (this.isEmbarked && isEmbarkableLandUnit(this)) {
            effects.push({
                label: TRANSPORT_RULES.effectLabel,
                desc: ignoresIrisTransportPenalty(gameState, this)
                    ? '水上运输期间保留原有属性。'
                    : getTransportBaseDefense(this, gameState) === TRANSPORT_RULES.deepWaterBaseDefense
                    ? TRANSPORT_RULES.deepWaterEffectDescription
                    : TRANSPORT_RULES.effectDescription,
                color: '#4f91bd',
                status: '当前生效'
            });
        }

        // 击杀士气上升（moraleBoostUntil 为回合数, 0-indexed）
        if (getBaseMorale(this) === 3 && this.moraleBoostUntil > curRound) {
            const remainingRounds = this.moraleBoostUntil - curRound;
            effects.push({
                label: MORALE_CONFIG[3].name,
                desc: MORALE_CONFIG[3].desc,
                color: MORALE_CONFIG[3].color,
                remaining: remainingRounds
            });
        }

        // 主动技能持续中
        if (this.activeSkillDur > 0 && this.commander) {
            const cmdCfg = getCommander(this.commander);
            if (cmdCfg && cmdCfg.activeSkill) {
                const buffParts = [];
                if (cmdCfg.activeSkill.buffs) {
                    const b = cmdCfg.activeSkill.buffs;
                    if (b.atk) buffParts.push(`攻击力提高${b.atk}点`);
                    if (b.def) buffParts.push(`防御力提高${Math.round(b.def * 100)}%`);
                }
                // 占星者星移：详情保持图鉴说明，当前锁定天气放到 status
                let skillDesc = buffParts.length ? buffParts.join('，') : '';
                let skillStatus;
                if (this.commander === 'astrologer' && cmdCfg.activeSkill.name === '星移') {
                    skillDesc = (cmdCfg.activeSkill.desc || '').replace(/（⏳\d+）$/, '');
                    const weatherState = gameState || _gameState;
                    if (weatherState) {
                        const w = weatherState.weather;
                        const wName = w === 'clear' ? '晴' : w === 'rain' ? '雨' : w === 'fog' ? '雾' : w === 'wind' ? '风' : '';
                        if (wName) skillStatus = `锁定${wName}天 持续${this.activeSkillDur}回合`;
                    }
                }
                effects.push({
                    label: cmdCfg.activeSkill.name,
                    desc: skillDesc,
                    color: '#ff8844',
                    remaining: this.activeSkillDur,
                    ...(skillStatus ? { status: skillStatus } : {})
                });
            }
        }

        // 谋士攻心的士气下降/混乱（moralePenaltyUntil 为回合数, 0-indexed）
        if (getBaseMorale(this) < 2 && this.moralePenaltyUntil > curRound) {
            const morale = MORALE_CONFIG[this.morale];
            effects.push({
                label: morale.name,
                desc: this._irisWhisperUntil > curRound ? '【窃座惑众之言】攻击力降低20%，防御力降低20%' : morale.desc,
                color: morale.color,
                remaining: Math.min(this._irisWhisperUntil ? 2 : Infinity,this.moralePenaltyUntil - curRound)
            });
        }

        if (this._berserkerQixue || this._smiteReady) effects.push(...getAttackReadyEffects(this));

        const aureliaOathRemaining = getAureliaOathRemainingRounds(this, gameState);
        if (aureliaOathRemaining > 0) {
            effects.push({
                label: AURELIA_OATH_EFFECT.name,
                desc: AURELIA_OATH_EFFECT.desc,
                color: AURELIA_OATH_EFFECT.color,
                remaining: aureliaOathRemaining,
                status: `持续${aureliaOathRemaining}回合`
            });
        }

        // 自由不屈由 js/effectItems.js 以 culture:free-resistance 单一来源构建（含临时护盾数），不在此重复推送。
        if (this._imprisoned) {
            effects.push(this._campaignImprisoned
                ? { label:'禁锢', desc:'无法行动；打破城防护盾后解除', color:'#ff8844', status:'破盾时解除' }
                : { label:'禁锢', desc:'本回合无法移动', color:'#ff8844', status:'本回合生效' });
        }
        if (this._isImmobile && !isStaticBattleStructure(this)) {
            effects.push({ label: '不可移动', desc: '该单位无法移动', color: '#888', status: '常驻生效' });
        }

        // 勇气灵光（自身）
        if (this.commander === 'paladin' && !areCommanderMechanicsSuppressed(this)) {
            effects.push({ label: '勇气灵光', desc: FRONTEND_TEXT.effectDescriptions.courageAura, color: '#ffd700', status: '当前生效' });
        }

        // 勇气灵光 — 受相邻圣骑士影响
        if (this.commander !== 'paladin' && gameState && gameState.tileMap && this.tile) {
            let hasPaladinAura = false;
            for (const [dq, dr] of HEX_NEIGHBORS) {
                const nb = gameState.tileMap.get(`${this.tile.q + dq},${this.tile.r + dr}`);
                if (nb && nb.unit && nb.unit.commander === 'paladin' && !areCommanderMechanicsSuppressed(nb.unit) && isFriendly(_gameState, nb.unit.camp, this.camp)) {
                    hasPaladinAura = true;
                    break;
                }
            }
            if (hasPaladinAura) {
                effects.push({ label: '勇气灵光', desc: FRONTEND_TEXT.effectDescriptions.courageAura, color: '#ffd700', status: '当前生效' });
            }
        }

        // 牧师治愈灵光
        if (this._healingAura > 0) {
            effects.push({ label: '治愈灵光', desc: FRONTEND_TEXT.effectDescriptions.healingAura, color: '#44dd88', remaining: this._healingAura });
        }

        return effects;
    }

    // 返回主动技能冷却剩余轮数（供 tooltip 属性栏展示）
    getCooldownRounds() {
        return this.activeSkillCD > 0 ? this.activeSkillCD : 0;
    }

    get isCommanderUnit() { return Boolean(this.commander || this.commanderName); }

    getCommanderDisplayName() {
        return this.commanderName || getCommander(this.commander)?.name || this.commander || '';
    }

    getCommanderPortraitId() {
        return this.commanderPortrait || this.commander || null;
    }

    get pendingSpecialization() {
        return unitNeedsSpecialization(this);
    }

    getSpecializationAbility(abilityKey) {
        return getSpecializationAbilityValue(this, abilityKey);
    }

    _setRestoredSpecialization(specializationKey) {
        this.specializationKey = this._rank >= 1 && isValidSpecialization(this.type, specializationKey)
            ? specializationKey
            : null;
        this._rebuildRankProfile({ adjustResources: false });
    }

    /**
     * 从基础兵种、当前军衔和专精重建派生面板。
     * 这是晋升、战役预设和快照恢复共用的唯一入口，避免重复累计奖励。
     */
    _rebuildRankProfile({ adjustResources = true } = {}) {
        const profile = resolveUnitRankProfile(this.type, this._rank, this.specializationKey);
        if (!profile) return false;

        const previousHpBonus = this._rankPanelHpBonus || 0;
        const previousSpeed = this.getEffectiveSpeed();
        this.specializationKey = profile.specializationKey;
        this._pendingSpecialization = profile.pendingSpecialization;
        this._rankPanelHpBonus = profile.hp - this.config.hp;
        this._rankPanelAttackBonus = profile.attack - this.config.attack;
        this._rankPanelDefenseBonus = profile.defense - (this.config.defense || 0) + (this._scenarioBaseDefenseAdd || 0);
        this._rankPanelSpeedBonus = profile.speed - this.config.speed;
        this._rankPanelRangeBonus = profile.range - this.config.range;
        this._rankCritBonus = profile.rankCritBonus;
        this._rankRegenPct = profile.rankRegenPct;
        this._rankDefBonus = 0;
        this._unbranchedRankReward = profile.unbranchedReward;

        const hpDelta = this._rankPanelHpBonus - previousHpBonus;
        if (hpDelta !== 0) {
            if (this._campaignBaseMaxHp != null) {
                this._campaignBaseMaxHp = Math.max(1, this._campaignBaseMaxHp + hpDelta);
                this.refreshCampaignEffectState();
            } else {
                this.maxHp = Math.max(1, this.maxHp + hpDelta);
            }
            if (adjustResources && hpDelta > 0 && !(this.commander === 'martyr' && this._martyrPrimed)) {
                this.hp = Math.min(this._campaignMaxHp || this.maxHp, this.maxHp, this.hp + hpDelta);
            } else {
                this.hp = Math.min(this.hp, this._campaignMaxHp || this.maxHp, this.maxHp);
            }
        }

        const nextSpeed = this.getEffectiveSpeed();
        if (adjustResources) this.remainingMP = Math.max(0, (this.remainingMP || 0) + nextSpeed - previousSpeed);
        this.displaySpeed = nextSpeed;
        this.displayHp = Math.min(this.displayHp ?? this.hp, this.maxHp);
        return true;
    }

    chooseSpecialization(specializationKey, fromUI = false, {silent = false} = {}) {
        if (this._rankLocked || this._rank < 1 || this.specializationKey) return false;
        if (!isValidSpecialization(this.type, specializationKey)) return false;
        // 防守：人类阵营单位只能经玩家显式点击的 UI 路径晋级专精（联机中玩家席位一律视为人类），
        // 避免 AI/模拟逻辑在任一端替玩家单位自动选专精而污染同步快照。
        // 必须用显式入参标记 UI 意图，而非匹配 Error().stack 里的函数名——生产环境走压缩包
        // （BOH_SERVE_DIST=1）时 _applySpecializationChoice 会被重命名，栈名匹配永远失配，
        // 导致联机专精点击静默失败（无报错、不晋级）。
        // 联机 AI 占位席位的例外：AI 代理执行（aiActing）且作用于当前行动阵营本单位时放行，
        // 由 AI 基建链（runV2Infrastructure）显式选择；其他阵营单位仍必须走玩家 UI。
        if (!fromUI && !_allowAutoSpecialization(this) && !(_gameState?.aiActing && this.camp === _gameState.currentCamp)) return false;
        const previousCrit=this._rankCritBonus;
        this.specializationKey = specializationKey;
        this._rebuildRankProfile();
        if (!silent && this.tile && _gameState) {
            const {x,y,q,r}=this.tile;
            enqueueResultFloatText({
                result:'specialization', name:getSpecialization(this.type,this.specializationKey)?.name,x,y,q,r
            },{gs:_gameState});
            presentCritRateChange(_gameState,this,previousCrit,this._rankCritBonus);
        }
        emit('match:unitSpecialized', {
            unit: this,
            unitId: this.id,
            specializationKey,
            rank: this._rank
        });
        return true;
    }

    getCampaignEffectMods() {
        const total = {
            atkPct: 0, atkFlat: 0, defPct: 0, meleeDefPct: 0,
            rangeDefPct: 0, spdFlat: 0, hpPct: 0, hpFlat: 0
        };
        for (const effect of this._campaignEffects || []) {
            const mods = effect?.statMods || {};
            for (const key of Object.keys(total)) total[key] += Number(mods[key]) || 0;
        }
        return total;
    }

    getEffectiveSpeed() {
        if (isHeavyCannonDeployed(this)) return 0;
        const commander = this.commander ? getCommander(this.commander) : null;
        const speed = Math.max(0, this.config.speed + (this._rankPanelSpeedBonus || 0) + (commander?.spdBonus || 0) + this.getCampaignEffectMods().spdFlat);
        const waterBonus = this.tile && isWaterTile(this.tile) ? getCulturalWaterMovementBonus(_gameState, this.camp) : 0;
        const allowance=(this.isEmbarked && !ignoresIrisTransportPenalty(_gameState, this) ? Math.min(TRANSPORT_SPEED_CAP, speed) : speed) + waterBonus;
        return Math.max(0,allowance-(this._irisWatcherMove ? WATCHER_MOVEMENT_REDUCTION : 0));
    }

    getCampaignDefenseBonus(attacker = null) {
        const mods = this.getCampaignEffectMods();
        let percent = mods.defPct;
        // The regent's whisper is stronger than ordinary morale loss. A kill
        // restoring base morale removes both penalties immediately.
        if (this._irisWhisperUntil && getBaseMorale(this) === 1 && _gameState
            && this._irisWhisperUntil > getRoundIndex(_gameState)) percent -= 20;
        if (attacker) {
            const attackerBase = getUnitBaseType(attacker);
            const melee = attackerBase === 'infantry' || attackerBase === 'cavalry';
            percent += melee ? mods.meleeDefPct : mods.rangeDefPct;
        }
        return percent / 100;
    }

    refreshCampaignEffectState() {
        const effects = Array.isArray(this._campaignEffects) ? this._campaignEffects : [];
        const mods = this.getCampaignEffectMods();
        const hasHpModifier = effects.some(effect => {
            const effectMods = effect?.statMods || {};
            return (Number(effectMods.hpPct) || 0) !== 0 || (Number(effectMods.hpFlat) || 0) !== 0;
        });

        if (hasHpModifier) {
            if (this._campaignBaseMaxHp == null) this._campaignBaseMaxHp = this.maxHp;
            this.maxHp = Math.max(1, Math.round(this._campaignBaseMaxHp * (1 + mods.hpPct / 100) + mods.hpFlat));
        } else if (this._campaignBaseMaxHp != null) {
            this.maxHp = Math.max(1, this._campaignBaseMaxHp);
            delete this._campaignBaseMaxHp;
        }

        const minPercent = Math.max(0, ...effects
            .filter(effect => effect?.rule === 'minHp')
            .map(effect => Number(effect.rulePercent) || 0));
        const maxPercents = effects
            .filter(effect => effect?.rule === 'maxHp')
            .map(effect => Number(effect.rulePercent) || 100);
        if (minPercent > 0) this._campaignMinHp = this.maxHp * Math.min(100, minPercent) / 100;
        else delete this._campaignMinHp;
        if (maxPercents.length > 0) this._campaignMaxHp = this.maxHp * Math.max(0, Math.min(...maxPercents)) / 100;
        else delete this._campaignMaxHp;

        const hasGodMode = effects.some(effect => effect?.rule === 'godMode');
        if (hasGodMode) {
            if (!Object.hasOwn(this, '_campaignGodModeBase')) this._campaignGodModeBase = this.godMode;
            this.godMode = true;
        } else if (Object.hasOwn(this, '_campaignGodModeBase')) {
            this.godMode = this._campaignGodModeBase;
            delete this._campaignGodModeBase;
        }

        const maxAllowed = this._campaignMaxHp || this.maxHp;
        this.hp = Math.min(this.hp, maxAllowed, this.maxHp);
        this.displaySpeed = this.getEffectiveSpeed();
    }

    assignCampaignCommander(commander) {
        const nextCommander = commander || null;
        if (this.commander === nextCommander) return;
        const previousSpeed = this.getEffectiveSpeed();
        const oldConfig = this.commander ? getCommander(this.commander) : null;
        const nextConfig = nextCommander ? getCommander(nextCommander) : null;
        const oldHp = oldConfig ? Math.round(this.config.hp * (oldConfig.hpBonusPct || 0)) : 0;
        const nextHp = nextConfig ? Math.round(this.config.hp * (nextConfig.hpBonusPct || 0)) : 0;
        const oldAtk = oldConfig ? Math.round(this.config.attack * (oldConfig.atkBonusPct || 0)) : 0;
        const nextAtk = nextConfig ? Math.round(this.config.attack * (nextConfig.atkBonusPct || 0)) : 0;
        this.commander = nextCommander;
        if (!this.storyCommanderId) this.commanderPortrait = nextCommander;
        if (this._campaignBaseMaxHp != null) this._campaignBaseMaxHp += nextHp - oldHp;
        else this.maxHp = Math.max(1, this.maxHp + nextHp - oldHp);
        this._atkBonus = (this._atkBonus || 0) + nextAtk - oldAtk;
        this.refreshCampaignEffectState();
        this.hp = Math.max(1, Math.min(this._campaignMaxHp || this.maxHp, this.maxHp, this.hp + nextHp - oldHp));
        this.remainingMP = Math.max(0, this.remainingMP + this.getEffectiveSpeed() - previousSpeed);
        this.displaySpeed = this.getEffectiveSpeed();
    }

    getEffectiveAttack() {
        const aureliaOathBonus = hasAureliaOathEffect(this, _gameState)
            ? AURELIA_OATH_EFFECT.attackBonusPct
            : 0;
        if (this.type === 'carrier') {
            return Math.round((this.config.attack + (this._rankPanelAttackBonus || 0)) * (1 + aureliaOathBonus + getNeverSurrenderAttackBonus(_gameState, this.camp)));
        }
        const auraAtk = getCommanderAuraAttackBonus(this);
        let base;
        if (this.isEmbarked && isEmbarkableLandUnit(this) && !ignoresIrisTransportPenalty(_gameState, this)) {
            const commander = this.commander ? getCommander(this.commander) : null;
            const originalCommanderBonus = commander
                ? Math.round(this.config.attack * (commander.atkBonusPct || 0))
                : 0;
            const transportCommanderBonus = commander
                ? Math.round(TRANSPORT_RULES.baseAttack * (commander.atkBonusPct || 0))
                : 0;
            const nonCommanderFlat = (this._atkBonus || 0) - originalCommanderBonus;
            base = TRANSPORT_RULES.baseAttack * (1 + auraAtk) + transportCommanderBonus + nonCommanderFlat;
        } else {
            base = (this.config.attack + (this._rankPanelAttackBonus || 0)) * (1 + auraAtk) + (this._atkBonus || 0) + getCommanderAttackBonus(this);
        }
        const mods = this.getCampaignEffectMods();
        // 士气：①攻击乘区直接百分比加成（±20%），HUD 攻击值、攻城、反击统一生效
        const moraleMulti = isMechanicEnabled(_gameState, 'morale') ? 1 + (MORALE_CONFIG[this.morale]?.atkBonus || 0) : 1;
        return Math.round((base * (1 + mods.atkPct / 100 + aureliaOathBonus + getNeverSurrenderAttackBonus(_gameState, this.camp)) + mods.atkFlat) * moraleMulti);
    }

    getEffectiveRange({state = _gameState, tile = this.tile, weather = state?.weather} = {}) {
        const base = getUnitCombatRange(this, state);
        let range = this.type === 'carrier' && this.commander === 'colonel' && !areCommanderMechanicsSuppressed(this)
            ? base + COLONEL_AIR_RANGE_BONUS
            : base;
        if ((this.isEmbarked && !ignoresIrisTransportPenalty(state, this)) || !isMechanicEnabled(state, 'weatherEffects')) return range;
        const effectiveWeather = getEffectiveWeather(tile, this.camp, state, weather);
        const baseType = getUnitBaseType(this);
        const fogAffected = baseType === 'archer'
            || this.config?.movementDomain === 'naval'
            || (this.config?.building && Number(this.config?.speed || 0) === 0);
        if (effectiveWeather === 'fog' && fogAffected && !hasNegativeWeatherImmunity(state, this.camp)) {
            range += COMBAT_BALANCE.weather.fogArcherRangeDelta;
        } else if (effectiveWeather === 'wind' && baseType === 'archer') {
            range += COMBAT_BALANCE.weather.windArcherRangeDelta;
        }
        return Math.max(1, range);
    }

    // 伤害浮动倍率（替代 critRate + critMulti 二值系统）
    // 浮动倍率区间 —— 暴击率完全由区间体现（阈值以上占比即暴击概率），不做独立随机判定
    _calcFloat(isCounter = false, isCityCounter = false, critRateBonus = 0, noCrit = false, forceCrit = false) {
        const gs = _gameState;
        let lo, hi;
        const floatBalance = COMBAT_BALANCE.float;

        if (isCounter) {
            lo = isCityCounter ? floatBalance.counter.cityMin : floatBalance.counter.min;
            hi = floatBalance.counter.max;
        } else {
            lo = floatBalance.attack.min; hi = floatBalance.attack.max;
        }

        const threshold = isCounter ? floatBalance.counter.critThreshold : floatBalance.attack.critThreshold;
        if (noCrit) {
            // 逆克：整段浮动压到暴击阈值以下 → 暴击率0
            if (hi > threshold) hi = threshold - 0.001;
            if (lo > hi) lo = hi;
        } else if (forceCrit) {
            // 必定暴击：整段上移到阈值之上（保持原宽度）
            const width = hi - lo;
            lo = threshold + 0.001;
            hi = lo + width;
        } else if (critRateBonus > 0) {
            // 暴击率加成：整体上移浮动区间，使阈值以上占比≈基础+加成（cap 100%）
            const shift = Math.min(critRateBonus, 1) * (hi - lo);
            lo += shift; hi += shift;
        } else if (critRateBonus < 0) {
            // 暴击率惩罚（如逆克）：整体下移浮动区间，阈值以上占比相应削减（通常压到 0）
            const shift = Math.max(critRateBonus, -1) * (hi - lo);
            lo += shift; hi += shift;
        }

        if (!gs?.rng) throw new Error('Unit damage calculation requires MatchState.rng');
        return gs.rng.range(lo, hi);
    }

    // ===== 伤害计算管线（四层乘算） =====================
    // 伤害 = ①攻击力乘区 × ②增伤乘区 × ③暴击/浮动乘区 × ④防御乘区 （反击另乘 baseMulti=0.75）
    //   ① 攻击力：getEffectiveAttack()，「攻击力+xx」「攻击力提高xx%」
    //   ② 增伤（层内加算）：兵种克制 + 士气 + 冲锋/城市攻坚等，「造成的伤害提高xx%」
    //   ③ 暴击/浮动：_calcFloat()，「暴击率提高/降低xx%」
    //   ④ 防御（层内加算后 1-Σ）：地形/守城/兵种/军衔/士气/将领/灵光，「防御力提高xx%」
    _resolveDamage(attacker, defender, baseMulti = 1, extraBonus = 0,
                   isCounter = false, isCityCounter = false, isAirDamage = false, ignoreDef = 0, attackFlatBonus = 0,
                   forceNoCrit = false, antiAirBypassPct = 0, bonusDamage = 0, options = {}) {
        const {
            attackPower = null,
            ignoreCounterRelation = false,
            ignoreCommanderOffense = false,
            ignoreCrossDomain = false,
            floatOverride = null,
            narrowFloat = false,
            airDefenseTiles = null,
            antiAirFlatPierce = 0,
            ordinaryIgnoreDef = 0
        } = options;
        const counterCoeff = ignoreCounterRelation ? 1 : (COUNTER_RELATION[attacker?.type]?.[defender?.type] ?? 1);
        const attackerBase = getUnitBaseType(attacker);
        const defenderBase = getUnitBaseType(defender);
        const weatherImmuneDef = hasNegativeWeatherImmunity(_gameState, defender.camp);
        const attackerCommanderSuppressed = !attacker || areCommanderMechanicsSuppressed(attacker);
        const defenderCommanderSuppressed = areCommanderMechanicsSuppressed(defender);
        const qixueActive = !ignoreCommanderOffense && !attackerCommanderSuppressed && attacker?.commander === 'berserker' && attacker._berserkerQixue && !isCounter;

        // ② 增伤乘区
        let dmgUp = extraBonus
            + (ignoreCrossDomain ? 0 : getCrossDomainDamageBonus(attacker, defender))
            + getMachineGunDamageBonus(attacker?.type, defender.type);
        if (!isCounter && !ignoreCrossDomain) dmgUp += getMarineAssaultDamageBonus(attacker, defender, _gameState);
        // 固守：只削减“受到的第一次攻击”，反击伤害不吃也不消耗该标记
        const firstHitReduction = isCounter ? 0 : (defender.getSpecializationAbility?.('holdFirstHitReduction') || 0);
        if (firstHitReduction > 0 && !defender.movedThisTurn && (defender._timesAttackedThisTurn || 0) === 0) {
            dmgUp -= firstHitReduction;
        }
        if (qixueActive) dmgUp += COMMANDER_CONFIG.berserker.balance.qixueDamageBonus;
        // 兵种克制不再给固定增减伤：顺克在③层上移浮动区间（暴击率+40%），逆克下移（−40%）
        // （固定 ±20% 克制增减伤已移除，②层不再包含克制项）

        // 魔术师·千面：攻击克制目标时伤害提高25%（与基础顺克+20%叠加→+45%）
        if (!ignoreCommanderOffense && !attackerCommanderSuppressed && attacker?.commander === 'magician' && counterCoeff > 1) {
            dmgUp += COMMANDER_CONFIG.magician.balance.counterDamageBonus;
        }
        // 魔术师幻形：每层+5%增伤（上限30%），归入②乘区
        if (!ignoreCommanderOffense && !attackerCommanderSuppressed && attacker?.commander === 'magician' && attacker._phantomStacks) {
            const balance = COMMANDER_CONFIG.magician.balance;
            dmgUp += Math.min(attacker._phantomStacks * balance.damagePerStack, balance.maxStacks * balance.damagePerStack);
        }
        // 塞莱斯廷圣国将领增伤（殉道者挽歌、堕天使黑形态、圣骑士勇气灵光等）
        if (!ignoreCommanderOffense && !attackerCommanderSuppressed && attacker) {
            dmgUp += getCommanderDamageBonusPct(attacker);
        }
        const offenseMulti = Math.max(0, 1 + dmgUp + (attacker ? getKmtLinkDamageBonus(attacker, _gameState) : 0));

        // ③ 暴击/浮动乘区：暴击率完全由浮动区间体现，无独立随机判定
        //    各暴击率来源累加 → 在 _calcFloat 内整体上移浮动区间，使阈值以上占比≈基础+加成
        const phantomCrit = (ignoreCommanderOffense || attackerCommanderSuppressed) ? 0 : (attacker._phantomStacks || 0) * COMMANDER_CONFIG.magician.balance.critPerStack;
        const cmdCrit = (ignoreCommanderOffense || !attacker) ? 0 : getCommanderCritRateBonus(attacker);            // 堕天使黑形态 +60% 等
        const counterCrit = counterCoeff > 1 ? COMBAT_BALANCE.counter.advantageCrit : 0;
        const counterFloatPenalty = counterCoeff < 1 ? COMBAT_BALANCE.counter.disadvantageFloatPenalty : 0; // 逆克：浮动区间下移惩罚
        // 天衡【日月天衡】暴击加护：阵营协同 buff，非将领机制，不受 areCommanderMechanicsSuppressed 影响。
        const sunMoonCrit = attacker ? getSunMoonOathCritBonus(attacker, _gameState) : 0;
        const critRateBonus = (attacker?._rankCritBonus || 0) + phantomCrit + cmdCrit + counterCrit + counterFloatPenalty + sunMoonCrit + getIrisArtilleryCritBonus(_gameState, attacker) + (qixueActive ? COMMANDER_CONFIG.berserker.balance.qixueCritBonus : 0);
        const forceCrit = (!ignoreCommanderOffense && attacker) ? isCommanderGuaranteedCrit(attacker) : false;
        let floatMult;
        if (Number.isFinite(floatOverride)) {
            floatMult = floatOverride;
        } else if (narrowFloat) {
            floatMult = _gameState.rng.range(0.95, 1.05);
        } else {
            floatMult = attacker._calcFloat(isCounter, isCityCounter, critRateBonus, forceNoCrit, forceCrit && !forceNoCrit);
        }
        const isCrit = !narrowFloat && floatMult > (isCounter ? COMBAT_BALANCE.float.counter.critThreshold : COMBAT_BALANCE.float.attack.critThreshold);

        // ④ 防御乘区
        const transportedDefender = defender.isEmbarked && isEmbarkableLandUnit(defender);
        const transportDefense = getTransportBaseDefense(defender, _gameState);
        let defSum = transportedDefender ? (transportDefense ?? 0) : (TERRAIN_CONFIG[defender.tile?.terrain]?.defenseBonus || 0);
        // 工事定向减伤：战壕挡近战（步/骑）与炮击（炮/碉堡/舰炮）；高射机枪只挡空军。
        // 空军(isAirDamage，含无人机)不吃工事定向加成，改由下方防空层处理。
        const fortification = isMechanicEnabled(_gameState,'fortifications') && defender.tile.fortification
            && isFieldFortificationOperational(defender.tile.fieldFortification) ? FORTIFICATION_CONFIG[defender.tile.fortification] : null;
        if (!transportedDefender && fortification && !isAirDamage) {
            const isMeleeAtk = attackerBase === 'infantry' || attackerBase === 'cavalry';
            const isBombardmentAtk = attackerBase === 'archer' || attackerBase === 'mgNest' || attacker?.config?.movementDomain === 'naval';
            if ((fortification.appliesTo === 'melee' && isMeleeAtk)
                || (fortification.appliesTo === 'ranged' && (attackerBase === 'archer' || attackerBase === 'mgNest'))
                || (fortification.appliesTo === 'meleeAndBombardment' && (isMeleeAtk || isBombardmentAtk))) {
                defSum += fortification.defenseBonus;
            }
        }
        // 森林掩蔽：对所有远程攻击（炮兵/碉堡/无人机/空军/海军舰炮）额外+15%防御，与地形自带10%加算
        if (!transportedDefender && defender.tile.terrain === 'forest' && (attackerBase === 'archer' || attackerBase === 'mgNest' || attackerBase === 'drone' || isAirDamage || attacker?.config?.movementDomain === 'naval')) {
            defSum += COMBAT_BALANCE.defense.forestVsRangedBonus;
        }
        if (defender.tile.isCity || defender.tile.isUrban) defSum += getCityDefenseBonus(defender.tile);
        defSum += getKmtLinkDefenseBonus(defender, _gameState, defSum);
        // 风天：步兵防御-15%（星移期间扩展至敌方全兵种；占星者星光力场免疫）；星移减益区内额外-15%
        if (!transportedDefender && !weatherImmuneDef && isMechanicEnabled(_gameState, 'weatherEffects') && getEffectiveWeather(defender.tile, defender.camp, _gameState) === 'wind' && (defenderBase === 'infantry' || (_gameState.weatherLockUntil > 0 && getRoundIndex(_gameState) < _gameState.weatherLockUntil && defender.camp !== attacker?.camp))) {
            defSum -= COMBAT_BALANCE.defense.windInfantryPenalty;
            if (getCommanderWeatherDebuff(defender.tile, defender.camp, _gameState)) defSum -= COMBAT_BALANCE.defense.windInfantryPenalty;
        }
        // 雨天：步兵守城防御力额外+10%（占星者星光力场免疫）；城郭格同样算守城
        if (!transportedDefender && isMechanicEnabled(_gameState, 'weatherEffects') && getEffectiveWeather(defender.tile, defender.camp, _gameState) === 'rain' && defenderBase === 'infantry' && (defender.tile.isCity || defender.tile.isUrban)) {
            defSum += COMBAT_BALANCE.defense.rainCityInfantryBonus;
        }
        if (transportDefense == null) defSum += (defender.config.defense || 0) + (defender._rankPanelDefenseBonus || 0);
        if (isMechanicEnabled(_gameState, 'morale')) defSum += MORALE_CONFIG[defender.morale].defBonus;
        defSum += getCommanderDefenseBonus(defender);
        // 魔术师·千面：被克制目标攻击时受伤降低15%
        if (!defenderCommanderSuppressed && defender.commander === 'magician' && counterCoeff > 1) defSum += COMMANDER_CONFIG.magician.balance.counterDefenseBonus;
        // 停滞者力场：2格内友军停滞者 → 对远程攻击(炮兵/碉堡)防御 +25%（单层）
        // 空军伤害(isAirDamage)不走此分支：停滞者已作为防空层在下方计入 +25%，
        // 否则炮兵载体的上校空军卡会被同一个停滞者叠加 15%+25% 双重加防
        if (!isAirDamage && (attackerBase === 'archer' || attackerBase === 'mgNest') && _gameState && _gameState.tileMap) {
            const dirs = [[0,0],[1,0],[1,-1],[0,-1],[-1,0],[-1,1],[0,1]];
            const dirs2 = [[2,0],[2,-1],[2,-2],[1,-2],[1,1],[0,2],[0,-2],[-1,2],[-1,-1],[-2,0],[-2,1],[-2,2]];
            let hasStaller = false;
            for (const [dq, dr] of [...dirs, ...dirs2]) {
                const nb = _gameState.tileMap.get(`${defender.tile.q + dq},${defender.tile.r + dr}`);
                if (!nb || !nb.unit || nb.unit.camp !== defender.camp) continue;
                if (nb.unit.commander === 'staller' && !areCommanderMechanicsSuppressed(nb.unit)) { hasStaller = true; break; }
            }
            if (hasStaller) defSum += COMMANDER_CONFIG.staller.balance.rangedDefenseBonus;
        }
        // 防空火力：2格内友军 炮兵/碉堡/停滞者单位 → 仅对空军(上校空军卡/机场指令/航母舰载机)伤害 +25%/层
        const resolvedAirDefenseTiles = airDefenseTiles || _gameState?.tileMap;
        let antiAir = 0;
        if (isAirDamage && _gameState && resolvedAirDefenseTiles) {
            antiAir = getAntiAirReduction(defender.tile, attacker?.camp, resolvedAirDefenseTiles, {
                state: _gameState,
                bypassPct: antiAirBypassPct
            });
            if (antiAir > 0 && antiAirFlatPierce > 0) antiAir = Math.max(0, antiAir - antiAirFlatPierce);
        }
        defSum += getCommanderAuraDefenseBonus(defender);
        defSum += defender.getCampaignDefenseBonus(attacker);
        defSum += getFellowRobeDefenseBonus(defender, _gameState) + getIrisNavalMedalDefense(_gameState, defender)
            + getIrisArtilleryDefenseBonus(_gameState, defender);
        if (hasAureliaOathEffect(defender, _gameState)) defSum += AURELIA_OATH_EFFECT.defenseBonusPct;
        defSum += getNeverSurrenderStatBonus(_gameState, defender.camp);
        // 对普通防御项（Terrain/Unit/City 等）先结算破甲，再扣除焦土破防并叠加防空层
        if (ordinaryIgnoreDef > 0) defSum = Math.max(0, defSum - ordinaryIgnoreDef);
        defSum -= getFireSeaDefenseReduction(defender);
        defSum = applyWatcherDefense(_gameState,defender,defSum);
        if (antiAir > 0) defSum += antiAir;
        // 穿甲（火炮专精等）：无视目标总防御力
        if (ignoreDef > 0) defSum -= ignoreDef;
        const defenseMulti = Math.max(COMBAT_BALANCE.defense.minimumMultiplier, 1 - Math.min(COMBAT_BALANCE.defense.maximumReduction, defSum));
        const resolvedAttackPower = Number.isFinite(attackPower) ? attackPower : attacker.getEffectiveAttack();

        return {
            dmg: ((resolvedAttackPower + attackFlatBonus) * baseMulti * offenseMulti * floatMult + bonusDamage) * defenseMulti,
            isCrit,
            antiAir,
            floatMult // 供诺克提斯【血潮】按「浮动超 1.00 部分」记暴击伤害
        };
    }

    rollDodge(gs = _gameState) {
        const chance = getRoyalEscortBonus(this, gs) > 0 ? ROYAL_ESCORT_DODGE : 0;
        return chance > 0 && Boolean(gs?.rng) && gs.rng.next() < chance;
    }

    _triggerDodge(gs = _gameState, delayMs = 0, { source = '天佑女王', durationMs } = {}) {
        const result = presentCombatDodge(gs, this.tile, delayMs, this.id, durationMs);
        _logMessage?.(`${this.camp.name} ${this.config.name}触发【${source}】闪避了本次攻击！`);
        return result;
    }

    tryIrisBloodlineDodge(gs, { impactDelayMs = 0, durationMs, ...attack } = {}) {
        if (this.godMode || campaignProtected(gs, this.tile, this)
            || !rollIrisBloodlineDodge(gs, this, attack)) return null;
        return this._triggerDodge(gs, impactDelayMs, { source: '鸢尾血脉', durationMs });
    }

    calculateDamage(targetUnit, textDelayMs = 0, options = {}) {
        if (campaignBlocksAttack(_gameState, targetUnit?.tile, targetUnit)) {
            return presentCampaignWardBlock(_gameState, targetUnit.tile, textDelayMs,{air:this.type==='carrier'?'strafe':false});
        }
        if (targetUnit?.rollDodge?.(_gameState)) {
            return targetUnit._triggerDodge(_gameState, textDelayMs, {durationMs:options.dodgeDurationMs});
        }
        const gs = _gameState;
        const irisDodge = targetUnit?.tryIrisBloodlineDodge?.(gs, {
            source: this.type === 'carrier' || this._isDrone ? 'air' : isRangedCombatAttack(this) ? 'ranged' : 'melee',
            attacker: this, impactDelayMs: textDelayMs, durationMs:options.dodgeDurationMs
        });
        if (irisDodge) return irisDodge;

        if (this.type === 'carrier') {
            const colonelActive = this.commander === 'colonel' && !areCommanderMechanicsSuppressed(this);
            const campKey = campToKey(this.camp);
            const stacks = colonelActive
                ? Math.min(COLONEL_AIR_MAX_STACKS, gs?._colonelAirStacks?.[campKey] || 0)
                : 0;
            const carrierRankBonus = this._unbranchedRankReward?.damageBonus || 0;
            const colonelBonus = colonelActive
                ? COLONEL_AIR_DAMAGE_BONUS + stacks * COLONEL_AIR_STACK_BONUS
                : 0;
            const missingHpPower = getStrafeMissingHpAttack(targetUnit);
            // 舰载机读取所挂将领自身的攻击修正，但不读取宿主舰体的其他单位属性修正。
            const commanderAttackBonus = getMountedCommanderAirAttackBonus(this, this.config.attack);
            const power = this.config.attack + (this._rankPanelAttackBonus || 0) + commanderAttackBonus + missingHpPower;
            const aureliaOathBonus = hasAureliaOathEffect(this, gs) ? AURELIA_OATH_EFFECT.attackBonusPct : 0;
            const neverSurrenderBonus = getNeverSurrenderAttackBonus(gs, this.camp);
            const result = this._resolveDamage(
                this,
                targetUnit,
                1,
                carrierRankBonus + colonelBonus + aureliaOathBonus + neverSurrenderBonus
                    + getIrisAirDamageBonus(gs, this.camp, 'strafe'),
                false,
                false,
                true,
                0,
                0,
                false,
                0,
                0,
                {
                    attackPower: power,
                    ignoreCounterRelation: true,
                    ignoreCommanderOffense: true,
                    ignoreCrossDomain: true,
                    narrowFloat: !(colonelActive || this._rank >= 4),
                    antiAirFlatPierce: colonelActive ? COLONEL_ANTI_AIR_PIERCE : 0
                }
            );
            if (options.showDamageText !== false) this._pushDamageTextDelayed(gs, {
                x: targetUnit.tile.x, y: targetUnit.tile.y, value: result.dmg, isCrit: result.isCrit,
                isAirDamage: true, timeLeft: 900
            }, textDelayMs);
            return result;
        }

        // 无人机机枪射击：走标准四大乘区，空军伤害（受防空减免），克制关系由 COUNTER_RELATION.drone 决定
        if (this._isDrone) {
            const result = this._resolveDamage(this, targetUnit, 1, getIrisAirDamageBonus(gs, this.camp, 'drone'), false, false, true);
            if (options.showDamageText !== false) enqueueFloatText({
                x: targetUnit.tile.x,
                y: targetUnit.tile.y,
                value: result.dmg,
                isCrit: result.isCrit,
                timeLeft: 900
            }, { gs });
            return result;
        }

        // 骑兵冲锋·势能制：本回合每移动1格，造成的伤害提高10%（上限30%），雾天额外+5%/格
        // moveDistance 随回合重置，势能回合结束消失
        const baseChargeRate = this.getSpecializationAbility('chargePerStep') || 0;
        const fogChargeDelta = gs && isMechanicEnabled(gs, 'weatherEffects') && getEffectiveWeather(this.tile, this.camp, gs) === 'fog' && baseChargeRate > 0
            ? COMBAT_BALANCE.cavalry.fogChargeDamagePerStep - COMBAT_BALANCE.cavalry.normalChargeDamagePerStep
            : 0;
        const cavBonus = !this.isEmbarked && baseChargeRate > 0
            ? Math.min(this.moveDistance, COMBAT_BALANCE.cavalry.maxChargeSteps) * (baseChargeRate + fogChargeDelta)
            : 0;
        const assaultBonus = isStrongpointTarget(targetUnit) ? (this.getSpecializationAbility('fortificationDamage') || 0) : 0;
        // 火炮攻城修正并入②增伤乘区：仅对非 0 HP 的城市或城郭（不论是否有驻军）生效
        const cannonSiegeBonus = isCannonSiegeTargetTile(targetUnit.tile, gs?.tileMap) ? getCannonSiegeDamageBonus(this) : 0;
        const antiSubBonus = targetUnit.type === 'submarine' ? (this.getSpecializationAbility('submarineDamage') || 0) : 0;
        const fleetBonus = targetUnit.config?.movementDomain === 'naval' && !targetUnit.isEmbarked
            ? (this.getSpecializationAbility('shipDamage') || 0) : 0;
        // 火控雷达只抵消“舰打岸”的跨域减伤；海上运输状态的陆军没有该减伤，不吃这份增伤
        const supportLandBonus = targetUnit.config?.movementDomain !== 'naval' && !targetUnit.isEmbarked
            ? (this.getSpecializationAbility('landDamage') || 0) : 0;
        const submergedBonus = this.type === 'submarine' && this._submarineChargedAttack
            ? (this._unbranchedRankReward?.nextAttackDamage || 0) : 0;
        // 天气条件增伤：雾天骑兵+20%（归入②增伤乘区）；风天炮兵增伤已由野战炮专精的风天穿甲翻倍取代
        const weatherBonus = (!this.isEmbarked && gs && isMechanicEnabled(gs, 'weatherEffects') && getEffectiveWeather(this.tile, this.camp, gs) === 'fog' && getUnitBaseType(this) === 'cavalry') ? COMBAT_BALANCE.cavalry.fogDamageBonus
            : 0;

        let ignoreDef = this.getSpecializationAbility('armorPierce') || 0;
        if (ignoreDef > 0 && (this.tile.terrain === 'mountain' || (gs && isMechanicEnabled(gs, 'weatherEffects') && getEffectiveWeather(this.tile, this.camp, gs) === 'wind'))) {
            ignoreDef *= 2;
        }
        const targetBase = getUnitBaseType(targetUnit);
        const targetIsRanged = targetBase === 'archer' || targetBase === 'mgNest' || targetBase === 'drone' || targetBase === 'carrier';
        if (targetIsRanged) ignoreDef += this.getSpecializationAbility('rangedArmorPierce') || 0;
        const result = this._resolveDamage(
            this,
            targetUnit,
            options?.baseMulti || 1,
            cavBonus + assaultBonus + cannonSiegeBonus + antiSubBonus + fleetBonus + supportLandBonus + submergedBonus + weatherBonus,
            false,
            false,
            false,
            ignoreDef,
            0,
            false,
            0,
            options.bonusDamage || 0
        );
        if (options.damageMultiplier) result.dmg *= options.damageMultiplier;

        if (options.showDamageText !== false) {
            this._pushDamageTextDelayed(gs, {
                x: targetUnit.tile.x,
                y: targetUnit.tile.y,
                value: result.dmg,
                isCrit: result.isCrit,
                timeLeft: 900,
                lastUpdate: performance.now()
            }, textDelayMs);
        }
        return result;
    }

    calculateCounterDamage(attackerUnit, textDelayMs = 0, { showDamageText = true, dodgeDurationMs } = {}) {
        const gs = _gameState;

        if (!isDefenseBuildingOperational(this) || this.type === 'carrier' || attackerUnit?.type === 'carrier' || this.type === 'fr_heavy_cannon'
            || this.counterAttackCount >= 1 || this._campaignNoCounter
            || (isMechanicEnabled(_gameState, 'morale') && this.morale === 0)) {
            return { dmg: 0, isCrit: false };
        }
        if (attackerUnit?.type === 'submarine' && this.type !== 'submarine') {
            return { dmg: 0, isCrit: false };
        }
        // 无人机攻击地面单位时，地面单位无法反击
        if (attackerUnit && attackerUnit._isDrone && !this._isDrone) {
            return { dmg: 0, isCrit: false };
        }
        // 反击可达性：攻击者必须落在防守方自身射程内才能还击
        //   近战单位(步/骑) 射程1 → 仅贴脸攻击可被反击
        //   远程单位(炮/碉堡) 射程2 → 2格内的攻击者（含远程炮击/近战贴脸）均可被反击
        const counterIsRanged = isRangedCombatAttack(this);
        const counterRange = this._isDrone ? 2 : (counterIsRanged ? this.getEffectiveRange() : 1);
        const distance = hexDistance(attackerUnit.tile, this.tile);
        const minRange = getMinimumAttackRange(this.type);
        const maxRange = minRange > 1 ? Math.min(getAttackRangeCap(this.type), counterRange) : counterRange;
        if (distance < minRange || distance > maxRange || (!counterIsRanged && isBoardWallBetween(gs,this.tile,attackerUnit.tile))) {
            return { dmg: 0, isCrit: false };
        }
        // Melee retaliation follows the same surface-domain rule as a normal
        // assault. For example, infantry on land cannot counter a warship that
        // fired from an adjacent water cell, while ranged defenders still can.
        if (!canUnitTargetUnit(this, attackerUnit, gs)) {
            return { dmg: 0, isCrit: false };
        }

        if (campaignBlocksAttack(gs, attackerUnit?.tile, attackerUnit)) {
            return presentCampaignWardBlock(gs, attackerUnit.tile, textDelayMs);
        }
        if (attackerUnit?.rollDodge?.(gs)) return attackerUnit._triggerDodge(gs, textDelayMs, {durationMs:dodgeDurationMs});
        const irisDodge = attackerUnit?.tryIrisBloodlineDodge?.(gs, {
            source: counterIsRanged ? 'ranged' : 'melee', attacker:this,
            impactDelayMs:textDelayMs, durationMs:dodgeDurationMs
        });
        if (irisDodge) return irisDodge;
        const result = this._resolveDamage(this, attackerUnit, COMBAT_BALANCE.float.counter.baseMultiplier,
            this._isDrone ? getIrisAirDamageBonus(gs, this.camp, 'drone') : 0, true, false, this._isDrone);
        const counterReduction = attackerUnit.getSpecializationAbility?.('counterDamageReduction') || 0;
        if (counterReduction > 0) result.dmg *= 1 - counterReduction;

        if (this.hp > 0) {
            this.counterAttackCount++;
            // Targets with a per-hit HP limit report the actual loss after absorption.
            if (!attackerUnit._campaignHpLossCapRatio && !hasIrisBloodline(attackerUnit)) {
                this.reportCounterDamage(attackerUnit.tile, result.dmg, result.isCrit, textDelayMs, showDamageText);
            }
        }
        return result;
    }

    reportCounterDamage(tile, damage, isCrit, textDelayMs, showDamageText) {
        _logMessage(`${this.camp.name} ${this.config.name}反击造成${Math.round(damage)}伤害${isCrit ? '，反击强击！' : ''}`);
        if (showDamageText) this._pushDamageTextDelayed(_gameState, {
            x: tile.x, y: tile.y, value: damage, isCrit,
            timeLeft: 750, lastUpdate: performance.now()
        }, textDelayMs);
    }

    // ===== 统一伤害入口 =====================
    // 所有伤害结算必须经此进入（普攻/反击由 takeDamage 薄包装转入）。
    // source 来源标签决定结算规则：
    //   'melee'  近战攻击                          —— 吸收护盾；触发铁卫转移/圣骑士誓言
    //   'ranged' 远程攻击(炮兵/碉堡/空袭对策卡)    —— 同上
    //   'true'   魔法伤害(雷击/至圣斩/毒发等) —— 绕过护盾和全部乘区；不触发铁卫转移/誓言
    // opts:
    //   attacker     击杀记功单位（缺省不计 killCount）
    //   skipAura     强制跳过铁卫转移/圣骑士誓言（不跳过阵营协同的致命救援）
    //   ignoreShield 覆写护盾规则（缺省由 source 决定）
    //   minHp        生命下限，伤害不致死（堕天使灼烧=1）
    // 返回 true 表示目标死亡
    applyDamage(dmg, opts = {}) {
        const {
            source = 'true',
            attacker = null,
            sourceCampKey = null,
            effect,
            skipAura = false,
            ignoreShield = source === 'true',
            minHp = 0,
            isCrit = false,
            impactDelayMs = 0
        } = opts;
        const log = _logMessage;
        const oldHp = this.hp;
        const effectiveMinHp = Math.max(minHp, Number(this._campaignMinHp) || 0);
        const rageFeedback=(unit,before,delayMs=Math.max(impactDelayMs,(unit._deferImpactFxUntil || 0)-performance.now()))=>
            presentBloodRageHpChange(_gameState,unit,before,{delayMs,defer:opts.deferBloodRage});
        // Optional presentation readback; the boolean death contract and HP
        // accounting (including overkill truncation) are unchanged.
        const damageResult = opts.damageResult;
        if (damageResult) {
            damageResult.amount = 0;
            damageResult.wardAbsorbed = 0;
            damageResult.dodged = false;
            damageResult.damageType = resultDamageType(source,effect);
        }

        if (campaignProtected(_gameState,this.tile,this)) {
            if (dmg > 0 && campaignBlocksAttack(_gameState,this.tile,this)) {
                const delayMs = Math.max(impactDelayMs || 0,(this._deferImpactFxUntil || 0) - performance.now());
                presentCampaignWardBlock(_gameState,this.tile,delayMs,{air:opts.wardAir||(source==='air'?'bomb':attacker?.type==='carrier'?'strafe':false)});
            }
            return false;
        }
        if (this.godMode) return false;
        if (dmg > 0 && !opts.skipIrisBloodline && this.tryIrisBloodlineDodge(_gameState, {
            source, attacker, sourceCampKey, durationMs:opts.dodgeDurationMs,
            impactDelayMs:Math.max(impactDelayMs || 0, (this._deferImpactFxUntil || 0) - performance.now())
        })) {
            if (damageResult) damageResult.dodged = true;
            return false;
        }

        const linked = getKmtLinkedUnits(this, _gameState);
        if (linked.length && dmg > 0) {
            const { q, r, x, y } = this.tile;
            const event = {
                q, r, x, y, delayMs: Math.max(impactDelayMs || 0, (this._deferImpactFxUntil || 0) - performance.now()),
                angle: attacker?.tile ? Math.atan2(attacker.tile.y - y, attacker.tile.x - x) : -Math.PI / 2
            };
            if (!isFloatTextCaptureSuppressed()) (_gameState._pendingKmtStrongholdFx ||= []).push(event);
            emit('fx:kmtStrongholdImpact', event);
        }

        let actualDmg = dmg;

        // 天鹰特遣队【天基支援协议】：空军/要塞来源的伤害计入战功计量（轨道补给），
        // 敌来源伤害计入受创计量（天基打击授权）。护盾吸收的部分同样算"造成/受到"；
        // 过量伤害按目标剩余生命+护盾截断，防止补刀与斩杀虚增计量。
        // 延迟结算路径（eagleAirForceCampKey）两端各自重算，事件不进待广播队列，
        // 靠 presentationEventId 去重。日志与表现统一由 visualEventBridge 落地。
        if (actualDmg > 0 && _gameState) {
            const eagleCredited = Math.min(Math.round(actualDmg), Math.max(0, this.hp) + this.activeShield);
            const eagleDeferred = opts.eagleDeferred ?? Boolean(opts.eagleAirForceCampKey);
            const eagleCampKey = resolveEagleDamageCreditCampKey({
                attacker,
                airForceCampKey: opts.eagleAirForceCampKey || null,
                target: this,
                gameState: _gameState
            });
            if (eagleCampKey) {
                const eagleEvent = accrueEagleSynergyDamage(_gameState, eagleCampKey, eagleCredited, { deferred: eagleDeferred });
                if (eagleEvent) emit('fx:eagleSynergy', eagleEvent);
            }
            const eagleTakenCampKey = resolveEagleDamageTakenCampKey({
                target: this,
                attacker,
                airForceCampKey: opts.eagleAirForceCampKey || null,
                gameState: _gameState
            });
            if (eagleTakenCampKey) {
                const takenEvent = accrueEagleDamageTaken(_gameState, eagleTakenCampKey, eagleCredited, {
                    deferred: eagleDeferred, triggerUnit: this,
                    delayMs: Math.max(0, impactDelayMs || 0, (this._deferImpactFxUntil || 0) - performance.now())
                });
                if (takenEvent) emit('fx:eagleSynergy', takenEvent);
            }
            // 计量每次变动都通知表现层刷新 HUD（延迟结算路径不在常规 updateUI 节拍上）
            if (eagleCampKey || eagleTakenCampKey) emit('fx:eagleMeterChanged');
        }

        const airWardHit = opts.wardAir || (source==='air' || opts.eagleAirForceCampKey
            || attacker?.type==='carrier' || attacker?._isDrone);
        const wardAbsorbed = absorbCampaignWard(_gameState,this.tile,this,actualDmg,{
            source,attacker,sourceCampKey,air:airWardHit,
            delayMs:Math.max(impactDelayMs || 0,(this._deferImpactFxUntil || 0)-performance.now())
        });
        if (wardAbsorbed>0) {
            actualDmg-=wardAbsorbed;
            if(damageResult)damageResult.wardAbsorbed=wardAbsorbed;
            if(actualDmg<=0)return false;
        }

        // 护盾优先吸收伤害（魔法伤害沿用对应来源的原有绕盾规则）
        const suppressedIronGuardShield = areCommanderMechanicsSuppressed(this) && this.commander === 'ironGuard' && this._shieldTurns >= 999;
        if (!ignoreShield && this.activeShield > 0 && actualDmg > 0) {
            const shieldBefore = this.activeShield;
            const rallyShield = shieldBefore - this._shield;
            const rallyAbsorbed = Math.min(rallyShield, actualDmg);
            const regularAbsorbed = suppressedIronGuardShield ? 0 : Math.min(this._shield, actualDmg - rallyAbsorbed);
            const absorbed = rallyAbsorbed + regularAbsorbed;
            this._freeResistanceShield -= rallyAbsorbed;
            this._shield -= regularAbsorbed;
            actualDmg -= absorbed;
            if (absorbed > 0 && this.tile) {
                // 鱼雷等飞行中攻击：护盾跳字同样等弹体抵达再跳出（_deferImpactFxUntil
                // 由攻击流程在 takeDamage 前设置；即时攻击/落弹时刻结算时该时间戳已过期→0）
                const shieldDelayMs = Math.max(0, impactDelayMs || 0, (this._deferImpactFxUntil || 0) - performance.now());
                enqueueResultFloatText({
                    result: 'shield', before: shieldBefore, after: this.activeShield,
                    x: this.tile.x, y: this.tile.y, q: this.tile.q, r: this.tile.r,
                    shieldImpact: true,
                    timeLeft: 1000, delayMs: shieldDelayMs
                }, { gs: _gameState });
            }
            if (actualDmg <= 0) return false;
        }

        const auraApplies = !skipAura && (source === 'melee' || source === 'ranged');

        // 铁卫灵光：相邻友军所受伤害由铁卫护盾承担；护盾不足时溢出部分由友军自己承担
        if (auraApplies && this.commander !== 'ironGuard' && _gameState) {
            const ironGuard = this._findAdjacentFriendlyIronGuard();
            if (ironGuard && ironGuard._shield > 0) {
                const leftover = Math.max(0, getCommanderAllyAuraDamage(this, actualDmg, ironGuard));
                // 同步友军头顶伤害数字：全部吸收则移除，部分吸收则改为实际承受值
                // （活动数组、pending 队列与待广播捕获副本三处同步改写）
                if (!damageResult) adjustLatestDamageText(this.tile.x, this.tile.y, leftover, _gameState);
                actualDmg = leftover;
                if (actualDmg <= 0) return false;
            }
        }

        // Per-hit HP loss is bounded after absorption, before lethal checks.
        if (actualDmg > 0 && this._campaignHpLossCapRatio > 0) {
            actualDmg = Math.min(actualDmg, Math.floor(this.maxHp * this._campaignHpLossCapRatio));
        }
        if (damageResult) {
            const capped = effectiveMinHp > 0
                ? Math.min(actualDmg, (linked.length ? linked.reduce((sum, unit) => sum + unit.hp, 0) : this.hp) - effectiveMinHp)
                : actualDmg;
            damageResult.amount = Math.max(0, Math.round(capped));
        }

        // 圣骑士誓言：友军受击概率获得誓言
        if (auraApplies && actualDmg > 0) {
            triggerCommanderAllyDamage(this, actualDmg);
        }

        // 牧师治愈灵光·临终迸发：致命一击时提前释放剩余 HoT，若仍不足抵扣或治疗后
        // 仍低于20%最大生命，则血量固定为20%最大生命；灵光随之消耗。
        // （minHp>0 的伤害本就不致死，如堕天使灼烧，不触发此保底）
        // 血月·永夜禁疗：敌方单位在血月下无法靠临终迸发（治愈灵光 HoT）续命。
        if (!linked.length && this._healingAura > 0 && effectiveMinHp <= 0 && (this.hp - actualDmg) <= 0
            && !isBloodMoonHealSuppressed(this, _gameState)) {
            const balance = COMMANDER_CONFIG.priest.balance;
            const burst = Math.round(this.maxHp * balance.auraHealPct * this._healingAura);
            const floor = Math.round(this.maxHp * balance.minimumHpPct);
            this._healingAura = 0;
            this.hp = Math.max(Math.round(this.hp - actualDmg + burst), floor);
            if (_gameState) {
                enqueueFloatText({
                    kind: 'heal',
                    x: this.tile.x, y: this.tile.y, value: burst, timeLeft: 1000
                }, { gs: _gameState });
            }
            emit('fx:healFlash', { x: this.tile.x, y: this.tile.y });
            emit('fx:healParticles', { x: this.tile.x, y: this.tile.y });
            emit('fx:commanderSkill', { x: this.tile.x, y: this.tile.y, glyph: '\u{1F54A}\u{FE0F}', label: '临终迸发' });
            rageFeedback(this,oldHp);
            log(`${this.camp.name}${this.config.name}的【治愈灵光】临终迸发，从致命一击中幸存（+${burst}HP）`);
            return false;
        }

        // 奥雷利亚王国阵营协同被动【同一个誓言】：拦截所有经统一伤害入口造成的致命伤害，
        // 包括普通攻击、空袭、中毒、地雷、天气和亡魂诅咒等无实体攻击者来源。
        // 明确带有 minHp 生命下限的自损不会进入致命判定。
        if (!linked.length && actualDmg > 0 && effectiveMinHp <= 0 && (this.hp - actualDmg) <= 0
            && canTriggerAureliaRescue(this, _gameState)) {
            const rescuer = chooseAureliaRescuer(this, _gameState);
            if (rescuer) {
                const rescuedOriginalHp = this.hp;
                // 对广播而言，“救援前”是致命伤害结算后的 0HP；这样治疗浮字能准确显示
                // 从死亡线抬升到 40% 最大生命的实际恢复量，而不是拿受击前血量相减。
                const rescuedHpBefore = Math.max(0, Math.round(this.hp - actualDmg));
                const rescuerHpBefore = rescuer.hp;
                const rescuedHpAfter = Math.max(1, Math.round(this.maxHp * AURELIA_FACTION_PASSIVE.rescuedMaxHpPct));
                const rescuerHpAfter = Math.max(1, Math.round(rescuer.hp * (1 - AURELIA_FACTION_PASSIVE.rescueCurrentHpCostPct)));
                const expiresAtRound = getRoundIndex(_gameState) + AURELIA_OATH_EFFECT.durationRounds;
                const newBlessingRecipients=[this,rescuer]
                    .filter(unit=>!hasAureliaOathEffect(unit,_gameState))
                    .map(({tile:{x,y,q,r}})=>({x,y,q,r}));
                spendAureliaOath(this,_gameState);
                this.hp = rescuedHpAfter;
                rescuer.hp = rescuerHpAfter;
                this._aureliaOathUntilRound = expiresAtRound;
                rescuer._aureliaOathUntilRound = expiresAtRound;

                emit('match:unitHpChanged', {
                    unit: rescuer, unitId: rescuer.id,
                    oldHp: rescuerHpBefore, newHp: rescuer.hp, delta: rescuer.hp - rescuerHpBefore,
                    source: 'aureliaOath', sourceUnit: this, sourceUnitId: this.id
                });
                emit('match:unitHpChanged', {
                    unit: this, unitId: this.id,
                    oldHp: rescuedOriginalHp, newHp: this.hp, delta: this.hp - rescuedOriginalHp,
                    source: 'aureliaOath', sourceUnit: rescuer, sourceUnitId: rescuer.id
                });

                // 广播锚定棋子的落格中心。getVisualPos() 会包含近战突进、后坐力和移动插值，
                // 在致命伤害发生的一帧取它会让救援飞线偏离棋子实际所在位置。
                const rescuerPos = rescuer.tile;
                const rescuedPos = this.tile;
                const event = {
                    rescuerUnitId: rescuer.id,
                    rescuedUnitId: this.id,
                    rescuerCommanderId: rescuer.commander,
                    rescuedCommanderId: this.commander,
                    rescuerName: rescuer.getCommanderDisplayName(),
                    rescuedName: this.getCommanderDisplayName(),
                    rescuerX: rescuerPos.x,
                    rescuerY: rescuerPos.y,
                    rescuedX: rescuedPos.x,
                    rescuedY: rescuedPos.y,
                    rescuerHpBefore,
                    rescuerHpAfter,
                    rescuedHpBefore,
                    rescuedHpAfter,
                    bloodRageChanges: [readBloodRageHpChanges(rescuer,rescuerHpBefore),
                        readBloodRageHpChanges(this,rescuedOriginalHp)].filter(Boolean),
                    expiresAtRound,
                    newBlessingRecipients
                };
                if (!Array.isArray(_gameState._pendingAureliaOathEvents)) {
                    _gameState._pendingAureliaOathEvents = [];
                }
                _gameState._pendingAureliaOathEvents.push(event);
                emit('fx:aureliaOath', event);
                log(`${this.camp.name}阵营被动【${AURELIA_FACTION_PASSIVE.name}】触发，${rescuer.getCommanderDisplayName()}与${this.getCommanderDisplayName()}获得【${AURELIA_OATH_EFFECT.name}】`);
                return false;
            }
        }

        if (linked.length && actualDmg > 0) {
            const total = linked.reduce((sum, unit) => sum + unit.hp, 0);
            const delayUntil = this._deferImpactFxUntil || 0;
            const damage = effectiveMinHp > 0 ? Math.max(0, Math.min(actualDmg, total - effectiveMinHp)) : actualDmg;
            const next = distributeKmtPoolChange(linked, damage);
            for (const { unit } of next) {
                if (delayUntil > performance.now()) {
                    unit._hpBarDelayUntil = delayUntil;
                    unit._deferImpactFxUntil = delayUntil;
                }
            }
            const changes = _applyKmtPoolHp(next, source, { attacker, sourceCampKey, effect });
            for (const { unit, hp, oldHp: previous } of changes) {
                if (unit !== this && previous > hp) enqueueFloatText({
                    x: unit.tile.x, y: unit.tile.y, q: unit.tile.q, r: unit.tile.r,
                    value: previous - hp, timeLeft: 900, delayMs: Math.max(0, delayUntil - performance.now())
                }, { gs: _gameState });
            }
            for (const { unit, hp, oldHp: previous } of changes) {
                if (hp <= 0) unit.destroy(attacker, sourceCampKey);
                else rageFeedback(unit,previous);
            }
            return this.hp <= 0;
        }
        this.hp = Math.round(Math.max(effectiveMinHp, this.hp - actualDmg));
        if (this.hp !== oldHp) emit('match:unitHpChanged', {
            unit: this, unitId: this.id, oldHp, newHp: this.hp, delta: this.hp - oldHp,
            source, sourceUnit: attacker, sourceUnitId: attacker?.id || null, sourceCampKey, effect
        });
        rageFeedback(this,oldHp);
        if (actualDmg > 0 && _gameState) {
            if (this.type === 'submarine') markSubmarineDamagedWhileExposed(this);
            if (isCrit && this.hp < oldHp && this.hp > 0) _triggerFrenchFreeResistance(this, _gameState);
        }
        // 殉道者：HP≤1时进入自爆倒计时（包括致死伤害）
        if (!areCommanderMechanicsSuppressed(this) && this.commander === 'martyr' && !this._martyrPrimed && this.hp <= COMMANDER_CONFIG.martyr.balance.triggerHp) {
            this._martyrPrimed = true;
            this.hp = COMMANDER_CONFIG.martyr.balance.triggerHp;
            this.canAct = false;
            this.remainingMP = 0;
            log(`${this.camp.name}殉道者【${this.config.name}】生命垂危，进入殉道倒计时！`);
            emit('fx:commanderSkill', { x: this.tile.x, y: this.tile.y, glyph: '💥', label: '殉道倒计时' });
            return false;
        }
        // 殉道者已进入倒计时后再次受伤：血量锁死在1，不会死亡
        if (this.commander === 'martyr' && this._martyrPrimed && this.hp <= 0) {
            this.hp = 1;
            return false;
        }
        if (this.hp <= 0) {
            this.destroy(attacker, sourceCampKey);
            return true;
        }
        return false;
    }

    // 单位死亡统一出口：将领效果清除、离场、击杀计数、阵亡特效
    // （殉道者自爆的自毁也走这里，保证 commanderP1/P2/P3 引用被清除）
    destroy(attackerUnit = null, sourceCampKey = null, { force = false } = {}) {
        if (!force && (campaignBlocksAttack(_gameState, this.tile, this)
            || ((attackerUnit || sourceCampKey) && campaignProtected(_gameState, this.tile, this)))) return false;
        const log = _logMessage;
        if (this._campaignDeathEmitted) return;
        this._campaignDeathEmitted = true;
        _triggerFrenchFreeResistance(this, _gameState);
        const deathSnapshot = {
            unitId: this.id,
            unitType: this.type,
            commanderId: this.commander || null,
            isCommanderUnit: !!this.isCommanderUnit,
            camp: this.camp,
            killerId: attackerUnit?.id || null,
            killerType: attackerUnit?.type || null,
            killerCommanderId: attackerUnit?.commander || null,
            killerCamp: attackerUnit?.camp || null,
            killerCampKey: sourceCampKey,
            reason: attackerUnit ? 'combat' : 'effect',
            campaignMinHp: this._campaignMinHp || 0,
            campaignMaxHp: this._campaignMaxHp || 0
        };
        // 工程师脚手架被摧毁：立即解除对应工程师的施工锁定（金币不返还）
        if (this._engineerScaffold && _gameState) {
            const builderId = this._engineerScaffold.builderId;
            for (const t of _gameState.tiles) {
                const u = t.unit;
                if (u && u.id === builderId && u._engineerConstruction && u._engineerConstruction.scaffoldId === this.id) {
                    u._engineerConstruction = null;
                    break;
                }
            }
            if (log) log(`${this.camp.name}工程师的碉堡在施工中被摧毁，工程师解除锁定`);
        }
        if (this.commander) {
            // 空军上校阵亡 → 禁用对应玩家的专属空军卡
            if (this.commander === 'colonel' && _gameState && _gameState._colonelDeployed) {
                const campKey = campToKey(this.camp);
                _gameState._colonelDeployed[campKey] = false;
                // 上校阵亡：收回所有空军对策卡（仅保留部署卡）
                if (_gameState.playerHands && _gameState.playerHands[campKey]) {
                    const hand = _gameState.playerHands[campKey];
                    for (let hi = hand.length - 1; hi >= 0; hi--) {
                        const cid = typeof hand[hi] === 'object' ? hand[hi].id : hand[hi];
                        if (cid === 'diveStrafe' || cid === 'carpetBomb' || cid === 'airlift') {
                            hand.splice(hi, 1);
                        }
                    }
                }
            }
            const commanderSlots = campToKey(this.camp) === 'player1'
                ? ['commanderP1', 'commanderP1Secondary']
                : campToKey(this.camp) === 'player2'
                    ? ['commanderP2', 'commanderP2Secondary']
                    : campToKey(this.camp) === 'player3'
                        ? ['commanderP3', 'commanderP3Secondary']
                        : null;
            if (commanderSlots && _gameState[commanderSlots[0]] === this.commander) _gameState[commanderSlots[0]] = null;
            else if (commanderSlots && _gameState[commanderSlots[1]] === this.commander) _gameState[commanderSlots[1]] = null;
        }
        if (this.isCommanderUnit && log) log(`${this.camp.name}将领【${this.getCommanderDisplayName()}】阵亡${this.commander ? '，效果消失' : ''}`);

        // 所有来源击杀将领：全军士气+1（攻击方阵营；无明确攻击者时以当前回合阵营为准）
        if (this.isCommanderUnit) {
            let killerCamp = null;
            if (attackerUnit && isHostile(_gameState, attackerUnit.camp, this.camp)) {
                killerCamp = attackerUnit.camp;
            } else if (!attackerUnit && _gameState) {
                const strict=this._campaignRequireHostileMoraleCredit;
                const source=strict && sourceCampKey ? campFromKey(sourceCampKey,_gameState) : _gameState.currentCamp;
                if (source && source !== this.camp && (!strict || isHostile(_gameState,source,this.camp))) killerCamp=source;
            }
            if (killerCamp) {
                const kKey = campToKey(killerCamp);
                if (kKey) {
                    if (!_gameState.factionMoraleBoost) _gameState.factionMoraleBoost = {};
                    _gameState.factionMoraleBoost[kKey] = getRoundIndex(_gameState) + COMMANDER_CONFIG.martyr.balance.moraleBoostRounds;
                    for (const tile of _gameState.tiles) {
                        const u = tile.unit;
                        if (u?.camp === killerCamp && raiseBaseMorale(u, _gameState.factionMoraleBoost[kKey])) {
                            emit('fx:morale', { unit: u });
                        }
                    }
                    emit('fx:factionMorale', { color: '#ffd700' });
                    log(`⚔ ${killerCamp.name}斩杀敌方将领，全军士气+1！`);
                }
            }
        }

        // 己方阵营 key（供留魂标记 + 殉道者挽歌被动共用）
        const ownKey = campToKey(this.camp) === 'neutral' ? null : campToKey(this.camp);

        // E2 亡灵法师留魂：非魂卒、非将领单位阵亡时留下亡魂标记（脚手架不留魂）
        if (!this._isSoulMinion && !this.isCommanderUnit && !this._engineerScaffold && this.tile && _gameState && _gameState.tileMap) {
            // 检查是否有亡灵法师在场上
            let hasNecromancer = false;
            for (const t of _gameState.tiles) {
                // 仅同阵营亡灵法师能牵引本方亡魂 → 只有同阵营在场才留标记
                if (t.unit && t.unit.commander === 'necromancer' && !areCommanderMechanicsSuppressed(t.unit) && isFriendly(_gameState, t.unit.camp, this.camp) && t.unit.hp > 0) {
                    hasNecromancer = true;
                    break;
                }
            }
            if (hasNecromancer) {
                if (!_gameState._soulMarks) _gameState._soulMarks = [];
                _gameState._soulMarks.push({
                    q: this.tile.q, r: this.tile.r,
                    campKey: ownKey,
                    bornAt: getRoundIndex(_gameState),  // 回合数(0-indexed)，与老化检查一致
                    origType: this.type,                // 保留原兵种
                    origMaxHp: this.maxHp,              // 保留原生命上限（含将领加成）
                    origAtkBonus: this._atkBonus || 0   // 保留原攻击加成（含将领加成）
                });
            }
        }

        // 记录己方阵营阵亡数（供殉道者挽歌被动使用）
        if (ownKey) {
            if (!_gameState._friendlyDeathCount) _gameState._friendlyDeathCount = {};
            _gameState._friendlyDeathCount[ownKey] = (_gameState._friendlyDeathCount[ownKey] || 0) + 1;
        }
        this.hp = 0;
        this.tile.unit = null;
        log(`${this.camp.name} ${this.config.name}被消灭`);
        if (attackerUnit) {
            const key = campToKey(attackerUnit.camp);
            _gameState.killCount[key] = (_gameState.killCount[key] || 0) + 1;
            if (!attackerUnit.isVirtualAirfield && typeof attackerUnit.heal === 'function'
                && canAttack(_gameState, attackerUnit.camp, this.camp) && isCampCulture(_gameState, attackerUnit.camp, 'jp')) {
                attackerUnit.heal(Math.round((attackerUnit.maxHp - attackerUnit.hp) * 0.20), {
                    bypassAntiHeal: true,
                    delayMs: Math.max(0, this._deferImpactFxUntil - performance.now()) || 0
                });
            }
        }
        const _deathFxX = this.tile.x, _deathFxY = this.tile.y;
        const _emitDeathFx = () => {
            emit('fx:explosion', { x: _deathFxX, y: _deathFxY, color: '#ff2200', count: 30 });
            emit('fx:explosion', { x: _deathFxX, y: _deathFxY, color: '#ffaa00', count: 15 });
            emit('fx:screenShake', { strength: 4, duration: 150 });
        };
        // 鱼雷/舰载机弹流等飞行中攻击的击杀：爆炸延迟到弹体抵达时刻，
        // 且阵亡单位保留绘制（残影）到爆炸时刻才消失，避免"弹未至人先没"
        if (_gameState && this._deferImpactFxUntil > performance.now()) {
            (_gameState.unitDeathGhosts ||= []).push({
                unit: this, until: this._deferImpactFxUntil,
                onImpact: _emitDeathFx
            });
        } else if (!this._campaignDeathScene) {
            _emitDeathFx();
        }
        emit('match:unitKilled', deathSnapshot);
    }

    // 伤害数字延迟推送：鱼雷等有飞行时间的攻击，数字要等弹体抵达再跳出。
    // 统一走浮字队列同步登记（含 delayMs），广播快照可捕获、远端按同批条目重放。
    _pushDamageTextDelayed(gs, entry, delayMs = 0) {
        enqueueFloatText({ ...entry, delayMs }, { gs });
    }

    // 普攻/反击入口（保留旧签名，内部转入 applyDamage）
    takeDamage(dmg, attackerUnit, _skipAura = false, opts = {}) {
        let source = 'true';
        if (attackerUnit) source = isRangedCombatAttack(attackerUnit) ? 'ranged' : 'melee';
        return this.applyDamage(dmg, {
            source, attacker: attackerUnit, skipAura: _skipAura, isCrit: Boolean(opts?.isCrit),
            impactDelayMs: opts?.impactDelayMs, skipIrisBloodline: opts?.skipIrisBloodline,
            damageResult: opts?.damageResult, deferBloodRage: opts?.deferBloodRage
        });
    }

    // 查找相邻6格内己方铁卫
    _findAdjacentFriendlyIronGuard() {
        if (!this.tile || !_gameState) return null;
        const tileMap = _gameState.tileMap;
        const dirs = HEX_NEIGHBORS;
        for (const [dq, dr] of dirs) {
            const neighbor = tileMap.get(`${this.tile.q + dq},${this.tile.r + dr}`);
            if (neighbor && neighbor.unit && neighbor.unit.commander === 'ironGuard' && !areCommanderMechanicsSuppressed(neighbor.unit) && isFriendly(_gameState, neighbor.unit.camp, this.camp) && neighbor.unit._shield > 0) {
                return neighbor.unit;
            }
        }
        return null;
    }

    heal(amount, opts = {}) {
        if (isHealingBlocked(this, _gameState, opts)) return 0;
        const gs = _gameState;
        if (!(amount > 0) || this.hp <= 0) return 0;
        const linked = getKmtLinkedUnits(this, gs).filter(unit => !isHealingBlocked(unit, gs, opts));
        if (linked.length > 1) {
            const total = linked.reduce((sum, unit) => sum + unit.hp, 0);
            const capacity = linked.reduce((sum, unit) => sum + getKmtPoolCapacity(unit), 0);
            const restored = Math.min(capacity - total, Math.round(amount));
            if (restored <= 0) return 0;
            const changes = _applyKmtPoolHp(distributeKmtPoolChange(linked, restored, true), 'heal');
            for (const { unit, hp, oldHp } of changes) {
                if (hp <= oldHp) continue;
                enqueueFloatText({
                    kind: opts.structureRepair ? 'damage' : 'heal', isCityHeal: opts.structureRepair,
                    x: unit.tile.x, y: unit.tile.y, q: unit.tile.q, r: unit.tile.r,
                    value: hp - oldHp, timeLeft: 1000, delayMs: opts.delayMs
                }, { gs });
                presentBloodRageHpChange(gs,unit,oldHp,{delayMs:opts.delayMs,afterHeal:true});
                if (!opts.delayMs) {
                    emit('fx:healFlash', { x: unit.tile.x, y: unit.tile.y });
                    emit('fx:healParticles', { x: unit.tile.x, y: unit.tile.y });
                }
            }
            return restored;
        }
        const oldHp = this.hp;
        const cap = this._campaignMaxHp || this.maxHp;
        this.hp = Math.min(this.maxHp, Math.min(cap, this.hp + amount));
        const actualHeal = this.hp - oldHp;

        if (actualHeal > 0) {
            emit('match:unitHpChanged', {
                unit: this, unitId: this.id, oldHp, newHp: this.hp, delta: actualHeal,
                source: 'heal', sourceUnit: null, sourceUnitId: null
            });
            gs && enqueueFloatText({
                kind: opts.structureRepair ? 'damage' : 'heal', isCityHeal: opts.structureRepair,
                x: this.tile.x,
                y: this.tile.y,
                q: this.tile.q,
                r: this.tile.r,
                value: actualHeal,
                timeLeft: 1000,
                delayMs: opts.delayMs
            }, { gs });
            presentBloodRageHpChange(gs,this,oldHp,{delayMs:opts.delayMs,afterHeal:true});
            if (!opts.delayMs) {
                emit('fx:healFlash', { x: this.tile.x, y: this.tile.y });
                emit('fx:healParticles', { x: this.tile.x, y: this.tile.y });
            }
            return actualHeal;
        }
        return 0;
    }

    // silent=true 时静默结算：不推晋升动画事件，也不留待广播的晋升记录（战役触发器 fx:false 用）
    addXP(amount, { silent = false } = {}) {
        if (this._rankLocked || this._rank >= 4 || amount <= 0) return;
        if (this.commander === 'centurion' && !areCommanderMechanicsSuppressed(this)) amount *= COMMANDER_CONFIG.centurion.balance.veteranXpMultiplier;
        amount *= getCulturalXpMultiplier(_gameState, this.camp);
        this._xp += amount;
        this._checkRankUp(silent);
    }

    _checkRankUp(silent = false) {
        if (this._rankLocked) return;
        const rankRules = COMBAT_BALANCE.rank;
        const thresholds = rankRules.xpThresholds;
        const previousRank = this._rank;
        while (this._rank < thresholds.length && this._xp >= thresholds[this._rank]) {
            this._rank++;
            if (!silent) {
                _pendingRankUps.push({ unitId: this.id, rank: this._rank, x: this.tile.x, y: this.tile.y });
                emit('fx:rankUp', { x: this.tile.x, y: this.tile.y, rank: this._rank, unit: this });
            }
        }
        if (this._rank === previousRank) return;

        const previousCrit=this._rankCritBonus;
        this._rebuildRankProfile();
        if (!silent) presentCritRateChange(_gameState,this,previousCrit,this._rankCritBonus,
            Math.max(0,(this._deferImpactFxUntil || 0)-performance.now()));
        if (this.pendingSpecialization && _allowAutoSpecialization(this)) {
            const defaultSpecialization = chooseDefaultSpecialization(
                this,
                _gameState,
                _autoSpecializationPolicy(this)
            );
            if (defaultSpecialization) {
                this.chooseSpecialization(defaultSpecialization, false, {silent});
                if (this.camp && campToKey(this.camp) !== 'neutral') {
                    _onAutoSpecialized?.(this, defaultSpecialization);
                }
            }
        }
        // 一次经验结算即使跨越多阶，也只按最终面板恢复一次已损失生命值。
        if (!(this.commander === 'martyr' && this._martyrPrimed)) {
            const lostHp = this.maxHp - this.hp;
            if (lostHp > 0) this.heal(Math.round(lostHp * rankRules.rankUpHealLostPct));
        }
    }

    _applyRankBonus() {
        return this._rebuildRankProfile();
    }
}
