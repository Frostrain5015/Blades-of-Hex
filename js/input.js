import { setWeatherWithRangeFeedback } from './weatherRangeFeedback.js';
import { getOrbitalCardGrantPose } from './orbitalAuthorizationFx.js';
import { isAirfieldOperational, isDefenseBuildingOperational, isFieldFortificationOperational } from '../rules/fortificationReadiness.js';
import { STRAFE_MISSING_HP_TEXT } from '../rules/strafe.js';
import { getUndergroundIntelligenceStatus } from '../rules/undergroundIntelligence.js';
import { CULTURE_STRIKES, cultureStrikeCooldown, cultureStrikeUnavailable, hasCultureStrikeTarget } from '../rules/cultureStrike.js';
import { HEX_SIZE, canvas, cardCanvas, invalidateBoard, settings, saveSettings, MORALE_CONFIG, TERRAIN_CONFIG, FORTIFICATION_CONFIG, LOGICAL_W, LOGICAL_H, WEATHER_CONFIG, TACTICAL_CARD_CONFIG, CARD_SYSTEM_CONFIG, UNIT_CONFIG, COLONEL_CARDS, COLONEL_CARD_GOLD, getCardMeta, getRoundIndex, getFactionCount, getFlagColors, hexDistance } from './config.js';
import { allCommanders as COMMANDER_CONFIG } from '../commander/index.js';
import { getCommander, getCommanderDefenseBonus, getCommanderAuraDefenseBonus, getEffectiveWeather } from './commanderInterface.js';
import { buildUnitEffectItems } from './effectItems.js';
import { buildIrisMedalPassives, createIrisMedalIcon } from './irisMedalPassives.js';
import { gameState, clearselection, deselectUnit, updateRecruitButtonStates, updateRecruitCostDisplay, updateButtonColors, notify, notifyRule, logMessage, serializeState, showTargetingBanner, hideTargetingBanner, getViewingCamp, getLocalPlayerCamp, updateUI, setInspectionTarget, refreshInspectionSelection } from './state.js';
import { on, emit } from './eventBus.js';
import { withMatchAction } from './matchRecorder.js';
import { isTileVisible, updateAllFogOfWar } from './fogOfWar.js';
import { isMyTurn, isNetworkGame, getMyRole, syncCommanderState, sendAction } from './network.js';
import { drainPendingFloatTexts } from './floatTexts.js';
import { campaignValidateCanvasClick, campaignValidateCardClick, campaignValidateAction } from './campaignController.js';
import { getFaction, getRelation, getRoleCamp, getViewingCampKey, RELATION_META } from '../rules/diplomacy.js';
import { getKmtLinkedUnits, getKmtLinkDefenseBonus, getKmtReinforceDeficit, getKmtSharedHealth } from '../rules/kmtStronghold.js';
import { isMechanicEnabled } from '../rules/mechanics.js';
import { applyWatcherDefense } from '../rules/campaignCombat.js';
import { getCityDefenseBonus, getCityPoolTile, getCannonSiegeDamageBonus, isCityDisabled, isSiegeableCityTile } from '../rules/citySiege.js';
import {
    getMovableTiles, getAttackableTiles, refreshChainAttackPlans, refreshUnitActionRanges,
    moveUnit, attackUnit, attackCityTile, recruitUnit, endTurn,
    executeTacticalCard, executeDroneDeploy, executeDroneSuicide, executeEngineerTrench, executeEngineerFlak, executeEngineerBunkerConstruction,
    executeConstructionAt, executeFieldConstruction, executeBunkerConstruction, executeAirfieldConstruction, executeFieldRepair, executeAirCommand, executeCultureStrike, executeHeavyCannonStance, executeRiverGateSwitch,
    cancelCardTargeting, recalcAllFlankingMorale, drawCard, reinforceUnit, repairShipAtPort, recordAuxiliaryAction
} from './gameLogic.js';
import { getBoardCamera } from './boardCamera.js';
import { getAureliaOathPresentedHealth } from './aureliaOathHealth.js';
import { screenShake, spawnCommanderSkillEffect, spawnPaladinOrbitBeams, spawnAstrologerEffect, getKatyushaPresentedHealth } from './effects.js';
import { setCardHoveredIndex, triggerFlyingCard } from './renderer.js';
import { updateAudioVolumes, setMuted } from './audio.js';
import { canDeployDrone, DRONE_DEPLOY_COST } from '../commander/tianyan.js';
import { COMMANDER_CONFIG as COMMANDER_BALANCE_CONFIG } from '../rules/commanders.js';
import { COMBAT_BALANCE } from '../rules/constants.js';
import { EMOJI_FONT_STACK } from '../rules/symbols.js';
import { FRONTEND_TEXT, getConstructionChoiceContent } from '../rules/uiText.js';
import { FACTION_ABILITY_LABELS } from '../rules/factionLabels.js';
import { paintFlagBadgeCanvas } from './flagBadgeCanvas.js';
import { campToKey } from '../rules/camps.js';
import { campFromKey } from '../rules/diplomacy.js';
import { getFactionKeys } from '../rules/diplomacy.js';
import { AIR_TARGETING_CARD_IDS, resolveTargetingPreview, isResolvedTargetingCandidate } from '../rules/targeting.js';
import { isPlayableBoardTile, isPointInBoardHex } from '../rules/boardLayout.js';
import { RECRUITMENT_OPTIONS, getUniqueRecruitmentOption } from './recruitmentUi.js';
import { areCommanderMechanicsSuppressed, getTransportBaseDefense } from '../rules/movement.js';
import { isCoastalLandTile, canRepairShipAtPort } from '../rules/naval.js';
import { canReinforceAtTile, computeHealGoldCost, isFreeReinforcementAtTile } from '../rules/healing.js';
import { canSwitchRiverGate, getRiverGate, getRiverGateOpenLane } from '../rules/riverGate.js';
import { getSpecialization, getSpecializationOptions, getUnitBaseType, getUnitDisplayName, getAttackRangeCap, getMinimumAttackRange, resolveUnitRankProfile, UNBRANCHED_UNIT_REWARDS } from '../rules/units.js';
import { getAntiAirReduction, getFieldFortification } from '../rules/antiAir.js';
import { CONSTRUCTION_CONFIG, canBuildAirfieldAt, canFieldRepair, constructionCost, findConstructionEngineer, isFieldRepairTarget } from '../rules/construction.js';
import { measure, perfEnabled } from './perf.js';
import { AIR_COMMAND_CONFIG, getAirCommandAvailability, getAirCommandCost, getAirCommandRange, getAirfieldColonel, getVisibleAirCommandKinds } from '../rules/airCommands.js';
import { isUnitVisibleToCamp } from '../rules/visibility.js';
import { getIrisDrawBaseCost, getIrisNavalMedalDefense, getIrisArtilleryDefenseBonus } from '../rules/irisBloodMedals.js';
import { HEAVY_CANNON_STANCE, UNDERGROUND_INTELLIGENCE, getHistoricalCost, getHeavyCannonStanceBlock, isHeavyCannonDeployed, getActiveFactionCulture, getCultureForFaction, getCulturalReinforceCostScale, getFireSeaDefenseReduction, getNeverSurrenderStatBonus, hasNegativeWeatherImmunity } from '../rules/cultures.js';
import {
    AURELIA_FACTION_PASSIVE,
    AURELIA_OATH_EFFECT,
    hasAureliaOathEffect,
    hasAureliaOathPassive,
    getAureliaOathRemainingUses,
    wasAureliaOathRescued
} from '../rules/aurelia.js';
import {
    FELLOW_ROBE_FACTION_SYNERGY,
    getFellowRobeDefenseBonus
} from '../rules/factionSynergies.js';
import { getCelestineOracleState } from '../rules/celestine.js';
import { isNoctisCommanderUnit, hasNoctisSynergyActive, getBloodMoonChargeRatio, isBloodMoonWeatherActive } from '../rules/noctis.js';
import { isTianhengCommanderUnit, hasTianhengSynergyActive, getSunMoonChargeRatio, hasSunMoonOathEffect, getSunMoonOathRemainingRounds, SUN_MOON_OATH_EFFECT } from '../rules/tianheng.js';
import {
    EAGLE_FACTION_PASSIVE,
    getEagleSynergyMeter,
    hasEagleSynergyActive,
    isEagleCommanderUnit
} from '../rules/eagle.js';

const BOARD_ACTION_THEMES = {
    default: {
        background: 'linear-gradient(135deg, #d4380d, #ad2102)',
        hover: 'linear-gradient(135deg, #e8471a, #c4250a)',
        border: '#ff6b3d'
    },
    paladin: {
        background: 'linear-gradient(135deg, #bb7a12, #84510a)',
        hover: 'linear-gradient(135deg, #d99a24, #a9680e)',
        border: '#f5cb62'
    },
    priest: {
        background: 'linear-gradient(135deg, #15836f, #0d5d50)',
        hover: 'linear-gradient(135deg, #22a68b, #147666)',
        border: '#76e4bf'
    },
    astrologer: {
        background: 'linear-gradient(135deg, #3869ae, #28467b)',
        hover: 'linear-gradient(135deg, #4e86d3, #355b9d)',
        border: '#9ac8ff'
    },
    tianyan: {
        background: 'linear-gradient(135deg, #087b9e, #07526f)',
        hover: 'linear-gradient(135deg, #0ca5cb, #08748f)',
        border: '#79dbef'
    },
    engineer: {
        background: 'linear-gradient(135deg, #947026, #665019)',
        hover: 'linear-gradient(135deg, #b68b32, #7d6020)',
        border: '#e2c56e'
    },
    drone: {
        background: 'linear-gradient(135deg, #337fae, #235879)',
        hover: 'linear-gradient(135deg, #469fcc, #2f7197)',
        border: '#86d1f2'
    },
    reinforce: {
        background: 'linear-gradient(135deg, #3a8a54, #28623d)',
        hover: 'linear-gradient(135deg, #51aa6d, #347b4d)',
        border: '#9ae2aa'
    },
    repairShip: {
        background: 'linear-gradient(135deg, #2f8a8a, #1e5f5f)',
        hover: 'linear-gradient(135deg, #3fabab, #2a7b7b)',
        border: '#8fe2e2'
    },
    specialization: {
        background: 'linear-gradient(135deg, #7258a8, #44326f)',
        hover: 'linear-gradient(135deg, #8d70c8, #5a438d)',
        border: '#c9b1ff'
    },
    construction: {
        background: 'linear-gradient(135deg, #8c6a2e, #554019)',
        hover: 'linear-gradient(135deg, #aa843d, #705423)',
        border: '#e2c56e'
    },
    airView: {
        background: 'linear-gradient(135deg, #1b6578, #104351)',
        hover: 'linear-gradient(135deg, #258299, #16596b)',
        border: '#72d9ec'
    },
    airViewActive: {
        background: 'linear-gradient(135deg, #229880, #126253)',
        hover: 'linear-gradient(135deg, #2bb498, #197967)',
        border: '#68f2c2'
    }
};

const boardActionQueue = new Map();
const boardPassiveQueue = new Map();
const boardEffectQueue = new Map();
let _lastBoardActionSignature = null;
let _lastPassiveSignature = null;
let _lastEffectSignature = null;
let _lastHudSignature = null;
let _lastHudSelectionKey = null;
let _detailCloseTimer = null;
let _boardDetailState = null;

const selectionHudEl = document.getElementById('selectionHud');
const selectionHudTitle = document.getElementById('selectionHudTitle');
const selectionHudHp = document.getElementById('selectionHudHp');
const selectionHudHpFill = document.getElementById('selectionHudHpFill');
const selectionHudHpText = document.getElementById('selectionHudHpText');
const selectionHudCityHp = document.getElementById('selectionHudCityHp');
const selectionHudCityHpFill = document.getElementById('selectionHudCityHpFill');
const selectionHudCityHpText = document.getElementById('selectionHudCityHpText');
const selectionHudStats = document.getElementById('selectionHudStats');
const selectionEffectButtons = document.getElementById('selectionEffectButtons');
const boardDetailPopover = document.getElementById('boardDetailPopover');
const boardDetailKicker = document.getElementById('boardDetailKicker');
const boardDetailTitle = document.getElementById('boardDetailTitle');
const boardDetailDesc = document.getElementById('boardDetailDesc');
const boardDetailStatus = document.getElementById('boardDetailStatus');

function _getMyCampInput() {
    if (isNetworkGame()) return getRoleCamp(gameState, getMyRole());
    return getLocalPlayerCamp(gameState);
}

function _campKeyInput(camp) {
    if (!camp) return null;
    const key = campToKey(camp);
    return gameState.factions?.[key] ? key : null;
}

function _campFromKeyInput(key) {
    return gameState.factions?.[key] ? campFromKey(key, gameState) : null;
}

function _sameCampInput(a, b) {
    const ak = _campKeyInput(a);
    return ak !== null && ak === _campKeyInput(b);
}

let _inputTargetingPreviewCache = null;
function _getInputTargetingPreview(cardTargeting, myCamp) {
    const campKey = campToKey(myCamp);
    if (_inputTargetingPreviewCache?.cardTargeting === cardTargeting
        && _inputTargetingPreviewCache.campKey === campKey) {
        return _inputTargetingPreviewCache.preview;
    }
    const preview = resolveTargetingPreview(gameState, cardTargeting, {
        myCamp,
        hoveredTile: null,
        isTileVisible
    });
    _inputTargetingPreviewCache = { cardTargeting, campKey, preview };
    return preview;
}

function _isLocalActionTurn() {
    // The palace timeline can remain active while the camera and private
    // inspection HUD are free. It never gives control of a scripted faction.
    if ((gameState._campaignCamera || gameState._griffinGate) && (gameState._campaignSequence || gameState._campaignInputLock)) return false;
    if (gameState._replayMode || gameState.gameOver || campToKey(gameState.currentCamp) === 'neutral') return false;
    const myCamp = _getMyCampInput();
    if (!myCamp) return false;
    if (isNetworkGame()) return _sameCampInput(gameState.currentCamp, myCamp) && isMyTurn(gameState.currentCamp);
    if (gameState.campaignMode || gameState.gameMode === 'pve') {
        return _sameCampInput(gameState.currentCamp, myCamp);
    }
    return true;
}

function _isLocalActionCamp(camp) {
    return _isLocalActionTurn() && _sameCampInput(camp, _getMyCampInput());
}

function _isLocalActionUnit(unit) {
    return !!unit && unit.hp > 0 && _isLocalActionCamp(unit.camp);
}

function _getActiveDiplomatOverride(campKey) {
    const override = gameState._cardOverrides?.[campKey];
    if (!override) return null;
    const diplomat = gameState.tiles.find(tile => tile.unit?.commander === 'diplomat'
        && _campKeyInput(tile.unit.camp) === campKey
        && tile.unit.hp > 0)?.unit;
    return diplomat && !areCommanderMechanicsSuppressed(diplomat) ? override : null;
}

function _canUseDroneSkill(unit) {
    return _isLocalActionUnit(unit);
}

function _hasDroneSuicideTarget(unit) {
    return !!unit?.tile && gameState.tiles.some(tile =>
        tile.unit && !_sameCampInput(tile.unit.camp, unit.camp) && hexDistance(unit.tile, tile) <= 3
    );
}

function _canUseDroneSuicide(unit) {
    return _canUseDroneSkill(unit) && _hasDroneSuicideTarget(unit);
}

function _canUseCommanderActiveSkill(unit) {
    if (!_isLocalActionUnit(unit) || !unit.commander) return false;
    if (areCommanderMechanicsSuppressed(unit)) return false;
    const cmdCfg = getCommander(unit.commander);
    const hasActiveSkill = !!(cmdCfg && (cmdCfg.activeSkill || (Array.isArray(cmdCfg.activeSkills) && cmdCfg.activeSkills.length > 0)));
    if (!hasActiveSkill || unit._engineerConstruction) return false;
    if (cmdCfg.activeSkill && (unit.activeSkillCD > 0 || unit.activeSkillDur > 0)) return false;
    const noFaith = unit.commander === 'paladin' && unit._faith < 1 && !unit._smiteReady;
    const noFaithUpgrade = unit.commander === 'paladin' && unit._smiteReady && !unit._smiteCharged && unit._faith < 1;
    const smiteFull = unit.commander === 'paladin' && unit._smiteReady && unit._smiteCharged;
    return !unit.isNewRecruit && !noFaith && !noFaithUpgrade && !smiteFull;
}

function _hasTianyanDeployTarget(unit) {
    return !!unit?.tile && gameState.tiles.some(tile =>
        !tile.unit && !tile.isCity && tile.terrain !== 'mountain' && hexDistance(unit.tile, tile) <= 1
    );
}

function _hasEngineerBunkerTarget(unit) {
    return !!unit?.tile && gameState.tiles.some(tile =>
        !tile.unit && !tile.isCity && !tile.isVillage
        && hexDistance(unit.tile, tile) <= 1
        && (!gameState.skirmishFog || isTileVisible(tile, unit.camp, gameState))
    );
}

function _getCommanderSkillAvailability(unit, skillId = '') {
    if (!_canUseCommanderActiveSkill(unit)) return { canUse: false, reason: '当前不可用' };

    if (unit.commander === 'priest' && unit._healingAura > 0) {
        return { canUse: false, reason: '持续' + unit._healingAura + '回合' };
    }
    if (unit.commander === 'tianyan') {
        if (!canDeployDrone(unit, gameState)) return { canUse: false, reason: '金币不足或本回合部署次数已满' };
        if (!_hasTianyanDeployTarget(unit)) return { canUse: false, reason: '周围没有可部署的空地' };
    }
    if (unit.commander === 'engineer') {
        const cmdCfg = getCommander(unit.commander);
        const skill = cmdCfg?.activeSkills?.find(item => item.id === skillId);
        const campKey = _campKeyInput(unit.camp);
        if (!skill || !campKey || (gameState.playerGold[campKey] || 0) < skill.goldCost) {
            return { canUse: false, reason: '金币不足' };
        }
        if ((skillId === 'trench' || skillId === 'flak') && unit.tile.fortification) {
            return { canUse: false, reason: '当前地块已有工事' };
        }
        if (skillId === 'bunker') {
            if ((unit._engineerBunkerCD || 0) > 0) {
                return { canUse: false, reason: `冷却${unit._engineerBunkerCD}回合` };
            }
            if (!_hasEngineerBunkerTarget(unit)) {
                return { canUse: false, reason: '没有可施工的目标地块' };
            }
        }
    }
    return { canUse: true, reason: '' };
}

function _applyBoardActionTheme(button, commanderId) {
    const theme = BOARD_ACTION_THEMES[commanderId] || BOARD_ACTION_THEMES.default;
    button.style.setProperty('--board-action-background', theme.background);
    button.style.setProperty('--board-action-hover', theme.hover);
    button.style.setProperty('--board-action-border', theme.border);
}

function _findUnitById(unitId) {
    return gameState.tiles.reduce((found, tile) => found || (tile.unit?.id === unitId ? tile.unit : null), null);
}

function _canReinforceUnit(unit) {
    return _isLocalActionUnit(unit)
        && canReinforceAtTile(unit, gameState)
        && getKmtReinforceDeficit(unit, gameState) > 0
        && !unit.tile._reinforcedThisTurn;
}

function _getReinforcementAction(unit) {
    if (!unit || !_isLocalActionCamp(unit.camp) || !canReinforceAtTile(unit, gameState)) return null;
    const free=isFreeReinforcementAtTile(unit,gameState);

    if (unit.tile._reinforcedThisTurn) {
        return {
            key: `reinforce:${unit.id}`,
            buttonId: 'boardReinforce',
            kind: 'reinforce',
            unitId: unit.id,
            icon: '📯',
            label: '本回合已补员',
            canUse: false,
            reason: '该地块本回合已补员',
            free,
            theme: 'reinforce'
        };
    }
    const deficit = getKmtReinforceDeficit(unit, gameState);
    if (deficit <= 0) {
        return {
            key: `reinforce:${unit.id}`,
            buttonId: 'boardReinforce',
            kind: 'reinforce',
            unitId: unit.id,
            icon: '📯',
            label: '无需补员',
            canUse: false,
            reason: '生命值已满',
            free,
            theme: 'reinforce'
        };
    }

    const healAmt = Math.min(Math.floor(unit.maxHp * 0.50), deficit);
    const cost = free ? 0 : getHistoricalCost(computeHealGoldCost(unit.config.cost, healAmt, unit.maxHp, getCulturalReinforceCostScale(gameState, unit.tile, unit.camp)), gameState, unit.camp);
    const campKey = _campKeyInput(unit.camp);
    const hasGold = !!campKey && (gameState.playerGold[campKey] || 0) >= cost;
    return {
        key: `reinforce:${unit.id}`,
        buttonId: 'boardReinforce',
        kind: 'reinforce',
        unitId: unit.id,
        icon: '📯',
        goldCost: cost,
        free,
        label: free ? '免费补充兵员' : `🪙 补充兵员 $${cost}`,
        canUse: _canReinforceUnit(unit) && hasGold,
        reason: hasGold ? '' : '金币不足',
        theme: 'reinforce'
    };
}

function _canRepairShipUnit(unit) {
    return _isLocalActionUnit(unit)
        && canRepairShipAtPort(unit, gameState)
        && unit.hp < unit.maxHp
        && !unit.tile._reinforcedThisTurn;
}

// 港口维修按钮：与补员同构，面向停靠己方已生效港口的常规舰船。
function _getPortRepairAction(unit) {
    if (!unit || !_isLocalActionCamp(unit.camp) || !canRepairShipAtPort(unit, gameState)) return null;

    if (unit.tile._reinforcedThisTurn) {
        return {
            key: `repairShip:${unit.id}`,
            buttonId: 'boardRepairShip',
            kind: 'repairShip',
            unitId: unit.id,
            icon: '🔧',
            label: '本回合已维修',
            canUse: false,
            reason: '该港口本回合已维修',
            theme: 'repairShip'
        };
    }
    if (unit.hp >= unit.maxHp) {
        return {
            key: `repairShip:${unit.id}`,
            buttonId: 'boardRepairShip',
            kind: 'repairShip',
            unitId: unit.id,
            icon: '🔧',
            label: '无需维修',
            canUse: false,
            reason: '舰船生命值已满',
            theme: 'repairShip'
        };
    }

    const healAmt = Math.min(Math.floor(unit.maxHp * 0.50), unit.maxHp - unit.hp);
    const cost = getHistoricalCost(computeHealGoldCost(unit.config.cost, healAmt, unit.maxHp), gameState, unit.camp);
    const campKey = _campKeyInput(unit.camp);
    const hasGold = !!campKey && (gameState.playerGold[campKey] || 0) >= cost;
    return {
        key: `repairShip:${unit.id}`,
        buttonId: 'boardRepairShip',
        kind: 'repairShip',
        unitId: unit.id,
        icon: '🔧',
        goldCost: cost,
        label: `🪙 港口维修 $${cost}`,
        canUse: _canRepairShipUnit(unit) && hasGold,
        reason: hasGold ? '' : '金币不足',
        theme: 'repairShip'
    };
}

function _getCommanderActionIcon(commanderId, skillId) {
    if (commanderId === 'engineer') return skillId === 'bunker' ? '🏰' : skillId === 'flak' ? '🔫' : '🚧';
    if (commanderId === 'paladin') return '⚔️';
    if (commanderId === 'priest') return '🙏';
    if (commanderId === 'astrologer') return '🔮';
    if (commanderId === 'tianyan') return '🛰️';
    if (commanderId === 'berserker') return '🩸';
    return '✦';
}

// 300ms 微缓存：syncBoardActionBar 每帧调用，这些全板扫描的结果在短时间内不会变化。
// 动作落子后的刷新间隔天然超过该窗口，HUD 显示无感知延迟。
function _timedMemo(cache, key, compute, ms = 300) {
    const now = performance.now();
    if (cache.key === key && now - cache.at < ms) return cache.value;
    const value = compute();
    cache.key = key;
    cache.at = now;
    cache.value = value;
    return value;
}
const _engineerRepairMemo = {};
const _fellowRobeMemo = {};

function _collectBoardActions(unit, tile = null) {
    if (gameState._replayMode) return [];
    const actions = [];
    const persistentActions = [];
    const setupComplete = gameState.commanderPhase === 'done';
    const gate = getRiverGate(gameState);
    if (gate && tile?.q === gate.q && tile.r === gate.r && _isLocalActionCamp(tile.camp)) {
        const northOpen = getRiverGateOpenLane(gameState) === 'north';
        const localTurn = _isLocalActionTurn();
        const canUse = localTurn && canSwitchRiverGate(gameState, tile);
        actions.push({
            key: 'river-gate', buttonId: 'boardRiverGate', kind: 'riverGate',
            tileQ: gate.q, tileR: gate.r, icon: '🌊',
            label: northOpen ? '开启南渡口' : '开启北桥',
            canUse, reason: canUse ? '' : (localTurn ? '本轮已调闸' : '非己方回合'), theme: 'specialization'
        });
    }
    if (setupComplete && isMechanicEnabled(gameState, 'airCommands')) {
        const canOpenAirCommands = tile?.isCity && tile.installation?.type === 'airfield'
            && isAirfieldOperational(tile.installation) && _isLocalActionCamp(tile.camp);
        const active = !!gameState.airViewActive;
        persistentActions.push(canOpenAirCommands ? {
            key: `airCommands:${tile.q}:${tile.r}`,
            buttonId: 'boardOpenAirCommands',
            kind: 'openAirCommands',
            tileQ: tile.q, tileR: tile.r,
            icon: '🛫',
            label: '空军',
            canUse: true,
            reason: '',
            theme: 'specialization'
        } : {
            key: 'air-view:toggle',
            buttonId: 'boardAirViewToggle',
            kind: 'toggleAirView',
            icon: '🛫',
            label: active ? '关闭空军视图' : '空军视图',
            canUse: !gameState.gameOver,
            active,
            reason: gameState.gameOver ? '对局已结束' : '',
            theme: active ? 'airViewActive' : 'airView'
        });
    }
    if (setupComplete && isMechanicEnabled(gameState, 'fortifications')) {
        const hasOtherTargeting = !!gameState.cardTargeting
            && !gameState.cardTargeting.cardId?.startsWith('build_');
        const canUse = !gameState.gameOver && _isLocalActionTurn() && !hasOtherTargeting;
        persistentActions.push({
            key: 'construction:global',
            buttonId: 'boardConstructionMenu',
            kind: 'openConstruction',
            icon: '🛠️',
            label: '建造工事',
            canUse,
            reason: canUse ? '' : hasOtherTargeting ? '请先结束当前选址' : '当前不是你的行动回合',
            theme: 'construction'
        });
    }
    if (isMechanicEnabled(gameState, 'airCommands')
        && tile?.isCity && _isLocalActionCamp(tile.camp) && !tile.installation) {
        const cost = constructionCost('airfield', null, tile, gameState);
        const structurallyAvailable = canBuildAirfieldAt(tile, tile.camp, gameState);
        const affordable = (gameState.playerGold[_campKeyInput(tile.camp)] || 0) >= cost;
        const canUse = structurallyAvailable && affordable;
        actions.push({
            key: `construction:city:${tile.q}:${tile.r}:airfield`, buttonId: 'boardBuild-airfield',
            kind: 'buildAirfield', tileQ: tile.q, tileR: tile.r, icon: '🛫', label: '建设机场',
            goldCost: cost,
            canUse,
            reason: canUse ? '' : (affordable ? '当前城市不可建设机场' : '金币不足'),
            theme: 'construction'
        });
    }
    if (!unit) return [...actions, ...persistentActions];

    const campaignAction = gameState._campaignCombat?.skill?.action(unit);
    if (campaignAction) actions.push(campaignAction);
    const watcher = gameState._royalWatcher;
    if(watcher?.stance && watcher.unit===unit) {
        const active=watcher.watching();
        actions.push({kind:'watcherStance',key:'campaign:watcher-stance',buttonId:'boardRoyalStance',unitId:unit.id,
            icon:'🎯',label:active?'切换到普通武器':'切换到守望者',theme:'specialization',active,canUse:watcher.canToggle()});
    }
    const isControllable = _isLocalActionCamp(unit.camp);
    const unavailableReason = _sameCampInput(unit.camp, _getMyCampInput())
        ? '当前不是你的行动回合'
        : '非己方单位，无法施放';
    if (unit.pendingSpecialization) {
        actions.push({
            key: `specialization:${unit.id}`,
            buttonId: 'boardChooseSpecialization',
            kind: 'chooseSpecialization',
            unitId: unit.id,
            icon: '🎖️',
            label: '选择专精',
            canUse: isControllable,
            reason: isControllable ? '' : unavailableReason,
            theme: 'specialization'
        });
    }
    if (isMechanicEnabled(gameState, 'fortifications') && unit.commander === 'engineer') {
        const hasRepairTarget = _timedMemo(_engineerRepairMemo, unit.id,
            () => gameState.tiles.some(tile => isFieldRepairTarget(unit, tile.unit, gameState)));
        const currentRound = getRoundIndex(gameState);
        const cooldown = Number.isFinite(unit._engineerFieldRepairReadyRound)
            ? Math.max(0, unit._engineerFieldRepairReadyRound - currentRound)
            : Math.max(0, unit._fieldRepairCooldown || 0);
        const repairCost = constructionCost('fieldRepair', unit, null, gameState);
        const canRepair = hasRepairTarget && cooldown === 0
            && (gameState.playerGold[_campKeyInput(unit.camp)] || 0) >= repairCost;
        actions.push({
            key: `construction:${unit.id}:fieldRepair`, buttonId: 'boardFieldRepair',
            kind: 'fieldRepair', unitId: unit.id, icon: '🛠️', label: '战地抢修',
            goldCost: repairCost,
            cooldown,
            canUse: canRepair,
            reason: canRepair ? '' : !hasRepairTarget ? '相邻没有受损建筑'
                : cooldown > 0 ? `冷却${cooldown}回合` : '金币不足', theme: 'construction'
        });
    }
    const strike = CULTURE_STRIKES[unit.type];
    if (strike) {
        const cooldown = cultureStrikeCooldown(unit, gameState);
        let reason = isControllable ? cultureStrikeUnavailable(unit, gameState) : unavailableReason;
        if (!reason && !hasCultureStrikeTarget(unit, gameState)) reason = '没有合法目标';
        actions.push({
            key: `cultureStrike:${unit.id}`, buttonId: 'boardCultureStrike', kind: 'cultureStrike',
            unitId: unit.id, icon: strike.icon, label: strike.name, cooldown,
            canUse: isControllable && !reason, reason, theme: 'commander'
        });
    }
    if (unit._isDrone) {
        actions.push({
            key: `droneSuicide:${unit.id}`,
            buttonId: 'boardActiveSkill',
            kind: 'droneSuicide',
            unitId: unit.id,
            icon: '💥',
            label: '自爆',
            canUse: isControllable && _canUseDroneSuicide(unit),
            reason: isControllable
                ? (_hasDroneSuicideTarget(unit) ? '当前不可用' : '3格内没有敌方单位')
                : unavailableReason,
            theme: 'drone'
        });
    } else if (unit.commander) {
        const cmdCfg = getCommander(unit.commander);
        const skills = cmdCfg?.activeSkills?.length
            ? cmdCfg.activeSkills
            : cmdCfg?.activeSkill ? [{ id: '', name: cmdCfg.activeSkill.name }] : [];
        skills.forEach((skill, index) => {
            const skillId = skill.id || '';
            const availability = isControllable
                ? _getCommanderSkillAvailability(unit, skillId)
                : { canUse: false, reason: unavailableReason };
            const skillName = unit.commander === 'paladin' && unit._smiteReady && !unit._smiteCharged
                ? '至圣斩·誓约' : skill.name;
            // 牧师的技能持续以治愈灵光剩余回合计；碉堡走独立冷却，其余走通用主动技能冷却/持续
            const duration = unit.commander === 'priest'
                ? Math.max(0, unit._healingAura || 0)
                : (cmdCfg?.activeSkill && unit.activeSkillDur > 0 ? unit.activeSkillDur : 0);
            const cooldown = skillId === 'bunker'
                ? (unit._engineerBunkerCD || 0)
                : (cmdCfg?.activeSkill ? unit.getCooldownRounds() : 0);
            actions.push({
                key: `commander:${unit.id}:${skillId || 'default'}`,
                buttonId: index === 0 ? 'boardActiveSkill' : index === 1 ? 'boardSecondarySkill' : `boardCommanderSkill${index}`,
                kind: 'commanderSkill',
                unitId: unit.id,
                skillId,
                icon: _getCommanderActionIcon(unit.commander, skillId),
                label: skillName,
                goldCost: skill.goldCost || (unit.commander === 'tianyan' ? DRONE_DEPLOY_COST : 0),
                duration,
                cooldown,
                canUse: availability.canUse,
                reason: availability.reason,
                theme: unit.commander
            });
        });
    }

    if (unit.type === 'fr_heavy_cannon' && _isLocalActionCamp(unit.camp)) {
        const reason = getHeavyCannonStanceBlock(unit, gameState);
        actions.push({
            key: `heavy-cannon-stance:${unit.id}`, buttonId: 'boardHeavyCannonStance', kind: 'heavyCannonStance',
            unitId: unit.id, icon: '⚙️', label: isHeavyCannonDeployed(unit) ? '机动收起' : '架设部署',
            canUse: !reason, reason, theme: 'specialization'
        });
    }
    const reinforcement = _getReinforcementAction(unit);
    if (reinforcement) actions.push(reinforcement);
    const portRepair = _getPortRepairAction(unit);
    if (portRepair) actions.push(portRepair);
    return [...actions, ...persistentActions];
}

function _formatBoardActionTitle(action) {
    const hasEmbeddedCost = action.goldCost && action.label.includes(`$${action.goldCost}`);
    const cost = action.goldCost && !hasEmbeddedCost ? ` $${action.goldCost}` : '';
    return action.reason ? `${action.label}${cost} - ${action.reason}` : `${action.label}${cost}`;
}

function _animateAbilityGroup(container, selectionKey) {
    const nextKey = selectionKey || '';
    if (container.dataset.selectionKey === nextKey) return;
    container.dataset.selectionKey = nextKey;
    container.classList.remove('is-swapping');
    void container.offsetWidth;
    container.classList.add('is-swapping');
}

function _finalizeExitingBoardActionButton(button) {
    if (button._exitTimer) {
        clearTimeout(button._exitTimer);
        button._exitTimer = null;
    }
    if (button._exitOnTransitionEnd) {
        button.removeEventListener('transitionend', button._exitOnTransitionEnd);
        button._exitOnTransitionEnd = null;
    }
    if (button.dataset.exiting === 'true') button.remove();
}

function _cancelExitingBoardActionButton(button) {
    if (button._exitTimer) {
        clearTimeout(button._exitTimer);
        button._exitTimer = null;
    }
    if (button._exitOnTransitionEnd) {
        button.removeEventListener('transitionend', button._exitOnTransitionEnd);
        button._exitOnTransitionEnd = null;
    }
    delete button.dataset.exiting;
    button.classList.remove('is-exiting');
    button.removeAttribute('aria-hidden');
}

function _renderBoardActionQueue(actions) {
    const container = document.getElementById('canvasActionButtons');
    if (!container) return;

    const signature = actions.map(action => [
        action.key,
        action.icon,
        action.label,
        action.goldCost || 0,
        action.duration || 0,
        action.cooldown || 0,
        action.canUse,
        action.active ? 1 : 0,
        action.reason,
        action.theme
    ].join(':')).join('|');
    if (signature === _lastBoardActionSignature) return;
    _lastBoardActionSignature = signature;

    boardActionQueue.clear();
    const wasVisible = container.classList.contains('visible');
    const willBeVisible = actions.length > 0;
    const animateDiff = wasVisible && willBeVisible;

    const existingByKey = new Map();
    for (const button of Array.from(container.querySelectorAll('button'))) {
        const key = button.dataset.boardActionKey;
        if (key && !existingByKey.has(key)) {
            existingByKey.set(key, button);
        } else if (key && existingByKey.get(key)?.dataset.exiting === 'true' && button.dataset.exiting !== 'true') {
            _finalizeExitingBoardActionButton(existingByKey.get(key));
            existingByKey.set(key, button);
        } else {
            if (button._exitTimer) clearTimeout(button._exitTimer);
            button.remove();
        }
    }

    const nextButtons = [];
    const enteringButtons = [];

    actions.forEach(action => {
        let button = existingByKey.get(action.key);
        const isNew = !button;
        if (button) {
            existingByKey.delete(action.key);
            if (button.dataset.exiting === 'true') _cancelExitingBoardActionButton(button);
        } else {
            button = document.createElement('button');
            button.type = 'button';
            button.className = 'canvas-action-button';
            if (animateDiff) {
                button.classList.add('is-entering');
                enteringButtons.push(button);
            }
        }

        boardActionQueue.set(action.key, action);
        button.id = action.buttonId;
        // 保持禁用技能可悬浮查看，因此使用语义禁用并在执行层拦截点击。
        button.disabled = false;
        button.classList.toggle('is-disabled', !action.canUse);
        button.classList.toggle('is-active', !!action.active);
        button.setAttribute('aria-disabled', action.canUse ? 'false' : 'true');
        if (action.kind === 'toggleAirView') {
            button.setAttribute('aria-pressed', action.active ? 'true' : 'false');
        } else {
            button.removeAttribute('aria-pressed');
        }
        button.removeAttribute('title');
        button.setAttribute('aria-label', _formatBoardActionTitle(action));
        button.dataset.boardActionKey = action.key;
        _applyBoardActionTheme(button, action.theme);

        // 持续优先于冷却：技能生效期间展示剩余持续，之后展示剩余冷却
        const timeRounds = action.duration || action.cooldown || 0;
        const contentSig = `${action.icon || '✦'}|${action.goldCost || 0}|${timeRounds}`;
        if (button.dataset.contentSig !== contentSig) {
            button.dataset.contentSig = contentSig;
            const icon = document.createElement('span');
            icon.className = 'canvas-action-icon';
            icon.setAttribute('aria-hidden', 'true');
            icon.textContent = action.icon || '✦';
            button.replaceChildren(icon);
            if (action.goldCost) {
                const cost = document.createElement('span');
                cost.className = 'canvas-action-cost';
                cost.textContent = `$${action.goldCost}`;
                button.appendChild(cost);
            }
            if (timeRounds > 0) {
                const time = document.createElement('span');
                time.className = 'canvas-action-time';
                time.textContent = `⏳${timeRounds}`;
                button.appendChild(time);
            }
        }
        nextButtons.push(button);
    });

    // 按 actions 顺序插入或校正位置，未变动的按钮保持原 DOM 节点不动。
    let anchor = null;
    for (let i = nextButtons.length - 1; i >= 0; i--) {
        const button = nextButtons[i];
        if (!button.parentNode) {
            container.insertBefore(button, anchor);
        } else if (anchor && button.nextSibling !== anchor) {
            if (button.compareDocumentPosition(anchor) & Node.DOCUMENT_POSITION_PRECEDING) {
                container.insertBefore(button, anchor);
            }
        }
        anchor = button;
    }

    for (const staleButton of existingByKey.values()) {
        if (!animateDiff) {
            if (staleButton._exitTimer) clearTimeout(staleButton._exitTimer);
            staleButton.remove();
            continue;
        }
        if (staleButton.dataset.exiting === 'true') continue;
        staleButton.removeAttribute('id');
        staleButton.dataset.exiting = 'true';
        staleButton.classList.remove('is-entering', 'is-active');
        staleButton.setAttribute('aria-hidden', 'true');
        const onTransitionEnd = event => {
            if (event.target !== staleButton) return;
            if (event.propertyName !== 'opacity' && event.propertyName !== 'height') return;
            _finalizeExitingBoardActionButton(staleButton);
        };
        staleButton._exitOnTransitionEnd = onTransitionEnd;
        staleButton.addEventListener('transitionend', onTransitionEnd);
        staleButton._exitTimer = setTimeout(() => _finalizeExitingBoardActionButton(staleButton), 260);
        staleButton.classList.add('is-exiting');
    }

    if (enteringButtons.length > 0) {
        void container.offsetWidth;
        for (const button of enteringButtons) {
            button.classList.remove('is-entering');
        }
    }

    container.classList.remove('is-swapping');
    container.classList.toggle('visible', willBeVisible);
    container.setAttribute('aria-hidden', willBeVisible ? 'false' : 'true');
    document.getElementById('canvasPassiveButtons')?.classList.toggle('has-actions', willBeVisible);
}

let selectedRangeSample=null, rangeRefreshQueued=false;

function refreshSelectedUnitRanges(force=false) {
    const unit=gameState.selectedUnit;
    if(!unit || gameState.cardTargeting || gameState.airViewActive) {
        selectedRangeSample=null;
        return;
    }
    const usable=_isLocalActionUnit(unit)&&unit.tile?.unit===unit&&unit.canAct&&!unit.isNewRecruit;
    // Only sample the one selected unit. The native search runs on changes,
    // never on every frame; a click checks the same sample before using it.
    const sample=[unit,unit.tile,usable,gameState.tileMap,gameState.turnCounter,gameState.weather,
        unit.remainingMP,unit.getEffectiveSpeed?.(),unit.getEffectiveRange?.(),unit.morale,unit.isEmbarked,
        unit._campaignCanAct,unit._campaignCanMove,unit._campaignCanAttack,unit._isImmobile,unit._imprisoned,
        unit._specializationAttackSpent,unit._heavyCannonAutoFiredThisTurn,unit._portGuardUntilRound,
        unit._constructionScaffold,unit._engineerScaffold,unit._martyrPrimed];
    if(!force&&selectedRangeSample&&sample.every((value,i)=>value===selectedRangeSample[i]))return;
    selectedRangeSample=sample;
    refreshUnitActionRanges(usable?unit:null);
    invalidateBoard();
}

on('client:uiUpdated',()=>refreshSelectedUnitRanges());
for(const event of ['match:unitMoved','match:unitRecruited','match:unitKilled','match:diplomacyChanged',
    'match:combatResolved','match:unitSpecialized','match:unitActionBudgetChanged']) {
    on(event,()=>{
        if(!gameState.selectedUnit||rangeRefreshQueued)return;
        rangeRefreshQueued=true;
        selectedRangeSample=null;
        // Finish all battle and aura listeners before sampling the resulting state.
        queueMicrotask(()=>{
            rangeRefreshQueued=false;
            refreshSelectedUnitRanges();
        });
    });
}

export function syncBoardActionBar() {
    return perfEnabled() ? measure('syncBoardActionBar', _syncBoardActionBar) : _syncBoardActionBar();
}
function _syncBoardActionBar() {
    const tile = refreshInspectionSelection();
    refreshSelectedUnitRanges();
    _syncSelectionHud(tile);
    const inFog = gameState.skirmishFog && tile && !isTileVisible(tile, getViewingCamp(), gameState);
    const rawUnit = !gameState.cardTargeting && !inFog ? tile?.unit || null : null;
    const unit = rawUnit && isUnitVisibleToCamp(rawUnit, getViewingCamp(), gameState) ? rawUnit : null;
    _renderBoardActionQueue(_collectBoardActions(unit, tile));
    _renderPassiveQueue(!gameState.cardTargeting && !inFog ? _buildPassiveItems(unit) : []);
}

function _activateBoardAction(action) {
    if (action.kind !== 'toggleAirView' && !_isLocalActionTurn()) return;
    if (action.kind === 'watcherStance') {
        const watcher=gameState._royalWatcher;
        if(watcher?.unit.id===action.unitId && watcher.toggle()) {
            const unit=watcher.unit;
            if(gameState.selectedUnit===unit) {
                gameState.attackableTiles=getAttackableTiles(unit);
                refreshChainAttackPlans(unit);
            }
            updateUI();
        }
        return;
    }
    if (action.kind === 'campaignSkill') {
        gameState._campaignCombat?.skill?.begin(action.unitId);
        return;
    }
    if (action.kind === 'toggleAirView') {
        if (gameState.gameOver) return;
        gameState.airViewActive = !gameState.airViewActive;
        syncBoardActionBar();
        return;
    }
    if (action.kind === 'riverGate') {
        const tile = gameState.tileMap.get(`${action.tileQ},${action.tileR}`);
        if (!_isLocalActionTurn() || !executeRiverGateSwitch(tile)) return;
        showSelectionHudForTile(tile);
        return;
    }
    if (action.kind === 'openAirCommands') {
        // 再次点击已激活的空军按钮 → 取消目标选择
        if (gameState.cardTargeting?.cardId?.startsWith('air_command_')) {
            cancelCardTargeting();
            return;
        }
        const tile = gameState.tileMap.get(`${action.tileQ},${action.tileR}`);
        if (!isAirfieldOperational(tile?.installation)) return;
        _showAirCommandChoice(tile);
        return;
    }
    if (action.kind === 'buildAirfield') {
        const tile = gameState.tileMap.get(`${action.tileQ},${action.tileR}`);
        if (tile && executeAirfieldConstruction(tile)) showSelectionHudForTile(tile);
        return;
    }
    if (action.kind === 'airCommand') {
        const launcher = gameState.tileMap.get(`${action.tileQ},${action.tileR}`);
        const availability = getAirCommandAvailability(action.airKind, launcher, gameState);
        if (!availability.available) return;
        gameState.airViewActive = false;
        clearselection();
        showTargetingBanner(`请选择${AIR_COMMAND_CONFIG[action.airKind].name}目标`);
        gameState.cardTargeting = {
            cardId: `air_command_${action.airKind}`,
            targeting: AIR_COMMAND_CONFIG[action.airKind].targeting,
            handIndex: -1, airKind: action.airKind,
            launcherQ: action.tileQ, launcherR: action.tileR,
            startedAt: performance.now()
        };
        updateUI();
        return;
    }
    if (action.kind === 'openConstruction') {
        // 常驻建造入口再次点击时取消当前工事选址。
        if (gameState.cardTargeting?.cardId?.startsWith('build_')) {
            cancelCardTargeting();
            return;
        }
        _showConstructionChoice();
        return;
    }
    const unit = _findUnitById(action.unitId);
    if (!unit) return;

    if (action.kind === 'cultureStrike') {
        const skill = _collectBoardActions(unit, unit.tile).find(a => a.kind === 'cultureStrike');
        if (!skill?.canUse) return;
        if (gameState.cardTargeting?.cardId === 'culture_strike' && gameState.cardTargeting.unitId === unit.id) {
            cancelCardTargeting();
            return;
        }
        gameState.airViewActive = false;
        showTargetingBanner(unit.type === 'jp_samurai' ? '选择连斩首个目标' : '选择轴线上的敌军以瞄准');
        gameState.cardTargeting = {
            cardId: 'culture_strike', targeting: 'enemyGlobal', handIndex: -1,
            unitId: unit.id, startedAt: performance.now()
        };
        updateUI();
        return;
    }
    if (action.kind === 'droneSuicide') {
        if (!_canUseDroneSuicide(unit)) return;
        if (gameState.cardTargeting?.cardId === 'drone_suicide' && gameState.cardTargeting.droneId === unit.id) {
            cancelCardTargeting();
            return;
        }
        gameState.airViewActive = false;
        showTargetingBanner('请选择目标');
        gameState.cardTargeting = { cardId: 'drone_suicide', targeting: 'anyTileGlobal', handIndex: -1, droneId: unit.id, startedAt: performance.now() };
        updateUI();
        return;
    }

    if (action.kind === 'heavyCannonStance') {
        if (executeHeavyCannonStance(unit)) {
            if (gameState.selectedUnit !== unit && unit.remainingMP > 0) {
                gameState.selectedUnit = unit;
                gameState.movableTiles = getMovableTiles(unit);
                gameState.selectionTime = performance.now();
            }
            showSelectionHudForTile(unit.tile);
        }
        return;
    }
    if (action.kind === 'reinforce') {
        const reinforcement = _getReinforcementAction(unit);
        if (!reinforcement?.canUse) return;
        reinforceUnit(unit);
        showSelectionHudForTile(unit.tile);
        return;
    }

    if (action.kind === 'repairShip') {
        const portRepair = _getPortRepairAction(unit);
        if (!portRepair?.canUse) return;
        repairShipAtPort(unit);
        showSelectionHudForTile(unit.tile);
        return;
    }

    if (action.kind === 'chooseSpecialization') {
        if (_isLocalActionUnit(unit)) _showSpecializationChoice(unit);
        return;
    }

    if (action.kind === 'buildFieldFortification') {
        if (executeFieldConstruction(unit, action.constructionKind)) showSelectionHudForTile(unit.tile);
        return;
    }
    if (action.kind === 'buildBunker') {
        gameState.airViewActive = false;
        clearselection();
        showTargetingBanner('请选择相邻的己方空地');
        gameState.cardTargeting = {
            cardId: 'build_bunker', targeting: 'emptyTile', handIndex: -1,
            builderUnitId: unit.id, startedAt: performance.now()
        };
        updateUI();
        return;
    }
    if (action.kind === 'fieldRepair') {
        gameState.airViewActive = false;
        clearselection();
        showTargetingBanner('请选择相邻的受损建筑');
        gameState.cardTargeting = {
            cardId: 'field_repair', targeting: 'friendlyAny', handIndex: -1,
            engineerUnitId: unit.id, startedAt: performance.now()
        };
        updateUI();
        return;
    }

    if (action.kind !== 'commanderSkill') return;
    const availability = _getCommanderSkillAvailability(unit, action.skillId);
    if (!availability.canUse) return;

    if (unit.commander === 'engineer') {
        if (action.skillId === 'trench') {
            if (executeEngineerTrench(unit)) showSelectionHudForTile(unit.tile);
        } else if (action.skillId === 'flak') {
            if (executeEngineerFlak(unit)) showSelectionHudForTile(unit.tile);
        } else if (action.skillId === 'bunker') {
            _beginEngineerBunkerTargeting(unit);
        }
        return;
    }

    const cmdCfg = getCommander(unit.commander);
    if (!cmdCfg?.activeSkill) return;
    withMatchAction('activateSkill', () => {
        const skill = cmdCfg.activeSkill;
        const activated = skill.onActivate(unit, {
            gameState, logMessage,
            spawnFx: spawnCommanderSkillEffect,
            spawnOrbitBeams: spawnPaladinOrbitBeams
        });
        if (unit._pendingWeatherChoice) {
            unit._pendingWeatherChoice = false;
            _showWeatherChoice(unit);
            return;
        }
        if (unit._pendingDroneDeploy) {
            unit._pendingDroneDeploy = false;
            gameState.airViewActive = false;
            clearselection();
            showTargetingBanner('请选择目标');
            gameState.cardTargeting = { cardId: 'drone_deploy', targeting: 'emptyTile', handIndex: -1, startedAt: performance.now() };
            updateUI();
            return;
        }
        unit.activeSkillDur = skill.duration;
        unit.activeSkillCD = skill.cooldown;
        recalcAllFlankingMorale();
        showSelectionHudForTile(unit.tile);
        if (activated !== false) {
            emit('input:commanderSkillUsed', { unit, skillId: action.skillId || '', skillName: skill.name });
            recordAuxiliaryAction('activateSkill', {
                unitId: unit.id,
                commanderId: unit.commander,
                skillId: action.skillId || '',
                skillName: skill.name
            }, unit.camp);
        }
        if (isNetworkGame()) sendAction('activateSkill', serializeState(), { unitId: unit.id, floatTexts: drainPendingFloatTexts() });
    });

}

function _beginEngineerBunkerTargeting(unit) {
    const availability = _getCommanderSkillAvailability(unit, 'bunker');
    if (!availability.canUse) {
        notifyRule(availability.reason, 'error');
        return;
    }

    if (gameState.cardTargeting?.cardId === 'engineer_bunker' && gameState.cardTargeting.engineerUnitId === unit.id) {
        cancelCardTargeting();
        return;
    }

    gameState.airViewActive = false;
    clearselection();
    showTargetingBanner('请选择目标');
    gameState.cardTargeting = { cardId: 'engineer_bunker', targeting: 'emptyTile', handIndex: -1, engineerUnitId: unit.id, startedAt: performance.now() };
    updateUI();
}

// Canvas 卡牌堆叠区域点击处理
let _cardFromX = 500, _cardFromY = 375;
function _handleCardCanvasClick(e) {
    if (!cardCanvas) return;
    const rect = cardCanvas.getBoundingClientRect();
    const cx = e.clientX - rect.left, cy = e.clientY - rect.top;
    const W = cardCanvas.clientWidth, H = cardCanvas.clientHeight;

    const myCamp = _getMyCampInput();
    if (!myCamp) return;
    const campKey = _campKeyInput(myCamp);
    const hand = gameState.playerHands[campKey] || [];
    const isNeutralTurn = !isNetworkGame() && campToKey(gameState.currentCamp) === 'neutral';
    if (gameState._replayMode || isNeutralTurn) return;

    const cardW = 90, cardH = 130, peekW = 72;
    const pileW = cardW, pileH = cardH, pileX = W - pileW - 8, pileY = 8;

    // draw pile / fuel purchase check (top-right corner)
    // E4 空军上校：右上角无抽牌/无燃料
    if (cx >= pileX - 4 && cx <= pileX + pileW + 4 && cy >= pileY - 4 && cy <= pileY + pileH + 4) {
        const isMyTurnLocal = _isLocalActionTurn();
        if (!isMyTurnLocal || gameState.cardTargeting) return;

        // 上校与其他将领一样可普通抽牌（专属空军卡为金币门控、不经此入口）

        // 普通抽牌（E3 纵横家合纵：手牌上限覆盖）
        const _dcCost = getHistoricalCost(getIrisDrawBaseCost(gameState.playerDrawsThisTurn[campKey] === 0 ? CARD_SYSTEM_CONFIG.drawCost : CARD_SYSTEM_CONFIG.drawCost * 2, gameState, myCamp), gameState, myCamp);
        const handSizeBonus = _getActiveDiplomatOverride(campKey)?.handSizeBonus || 0;
        if (hand.length >= CARD_SYSTEM_CONFIG.maxHandSize + handSizeBonus ||
            gameState.playerGold[campKey] < _dcCost ||
            gameState.playerDrawsThisTurn[campKey] >= CARD_SYSTEM_CONFIG.maxDrawsPerTurn) {
            return;
        }

        const drawn = drawCard(myCamp);
        if (drawn) {
            const endX = 8 + cardW / 2;
            const endY = H - 120 + cardH / 2;
            triggerFlyingCard(drawn, pileX + pileW / 2, pileY + pileH / 2, endX, endY);
        }
        return;
    }

    const n = hand.length;
    if (n === 0) return;

    const cxBase2 = 8;
    const cyBase2 = H - 120;

    // search from top card down
    for (let i = n - 1; i >= 0; i--) {
        const cardEntry0 = hand[i];
        if(getOrbitalCardGrantPose(gameState,campKey,i,cardEntry0)?.hidden)continue;
        const cardId0 = typeof cardEntry0 === 'object' ? cardEntry0.id : cardEntry0;
        const cfg = TACTICAL_CARD_CONFIG[cardId0] || COLONEL_CARDS[cardId0];
        if (!cfg) continue;
        const bx = cxBase2 + (n - 1 - i) * peekW;
        const by = cyBase2;
        if (cx >= bx && cx <= bx + cardW && cy >= by && cy <= by + cardH) {
            const cardEntry = hand[i];
            const cardId = typeof cardEntry === 'object' ? cardEntry.id : cardEntry;
            const isCopyCard = typeof cardEntry === 'object' && cardEntry._copy;
            const isDeploy = cardId === 'commanderDeploy';
            const primaryKey = campToKey(myCamp) === 'player1' ? 'commanderP1' : campToKey(myCamp) === 'player2' ? 'commanderP2' : 'commanderP3';
            const deployCommanderId = isDeploy && typeof cardEntry === 'object' ? cardEntry.commanderId : null;
            const deployedKey = deployCommanderId && gameState[`${primaryKey}Secondary`] === deployCommanderId
                ? `${primaryKey}SecondaryDeployed`
                : `${primaryKey}Deployed`;
            const alreadyDeployed = isDeploy && gameState[deployedKey];
            if (isDeploy && alreadyDeployed) return;

            // only allow during own turn (network safety)
            const isMyTurnCheck = _isLocalActionTurn();
            if (!isMyTurnCheck) return;

            if (gameState.cardTargeting && gameState.cardTargeting.cardId === cardId) {
                cancelCardTargeting();
                return;
            }
            // E3 纵横家合纵：用卡次数上限覆盖
            const useBonus = _getActiveDiplomatOverride(campKey)?.useBonus || 0;
            if (gameState.playerUsesThisTurn[campKey] >= CARD_SYSTEM_CONFIG.maxUsesPerTurn + useBonus) {
                notifyRule('本回合已达到使用上限', 'error'); return;
            }
            // E4 空军上校：进入选目标前先校验部署/金币/雾天，避免卡在选目标态
            if (COLONEL_CARDS[cardId]) {
                if (!gameState._colonelDeployed || !gameState._colonelDeployed[campKey]) { notifyRule('请先部署空军上校', 'error'); return; }
                const goldCost = COLONEL_CARD_GOLD[cardId] || 0;
                if ((gameState.playerGold[campKey] || 0) < goldCost) { notifyRule('金币不足', 'error'); return; }
                if (gameState.weather === 'fog' && isMechanicEnabled(gameState, 'weatherEffects')
                    && !hasNegativeWeatherImmunity(gameState, myCamp)) {
                    notifyRule('雾天停飞，无法使用空军卡', 'error'); return;
                }
            }
            gameState.airViewActive = false;
            if (gameState.selectedUnit) deselectUnit(); else clearselection();
            hideSelectionHud();
            gameState.selectedTile = null;
            // capture card hand position in game logical coords for burn animation
            {
                const cardRect = cardCanvas.getBoundingClientRect();
                const gameRect = canvas.getBoundingClientRect();
                const scaleX = LOGICAL_W / gameRect.width;
                const scaleY = LOGICAL_H / gameRect.height;
                const screenX = cardRect.left + bx + cardW / 2;
                const screenY = cardRect.top + by + cardH / 2;
                _cardFromX = (screenX - gameRect.left) * scaleX;
                _cardFromY = (screenY - gameRect.top) * scaleY;
            }
            // 无目标即时卡：点击即结算，不进入选目标态。
            if (getCardMeta(cardId).instant) {
                executeTacticalCard(cardId, null, _cardFromX, _cardFromY);
                return;
            }
            gameState.cardTargeting = { cardId, targeting: cfg.targeting, handIndex: i, commanderId: deployCommanderId, startedAt: performance.now() };
            if (cardId === 'commanderDeploy') {
                const cmdKey = deployCommanderId || gameState[primaryKey];
                const cmdCfg = COMMANDER_CONFIG[cmdKey];
                if (cmdCfg) {
                    showTargetingBanner('请选择目标');
                } else {
                    showTargetingBanner('请选择目标');
                }
            } else {
                showTargetingBanner('请选择目标');
            }
            return;
        }
    }
}

const PASSIVE_DEFS = {
    shoreBattery: { ...FRONTEND_TEXT.unitPassives.shoreBattery, active: () => true },
    mgNest: { ...FRONTEND_TEXT.unitPassives.mgNest, active: () => true },
    carrier: { ...FRONTEND_TEXT.unitPassives.carrier, active: () => true }
};

const SPECIALIZATION_PASSIVES = {
    garrisonInfantry: { name: '固守', icon: '🏰' },
    assaultInfantry: { name: '攻坚', icon: '⚔️' },
    lightCavalry: { name: '冲锋', icon: '🐎' },
    heavyCavalry: { name: '铁蹄', icon: '🛡️' },
    fieldGun: { name: '穿甲榴弹', icon: '🎯' },
    antiAirArtillery: { name: '高射', icon: '🔫' },
    antiAirDestroyer: { name: '防空机枪', icon: '🛡️' },
    antiSubDestroyer: { name: '猎潜', icon: '🔎' },
    fleetCruiser: { name: '大口径舰炮', icon: '💣' },
    supportCruiser: { name: '火控雷达', icon: '📡' }
};

// 军衔折形沿用战场单位的图形语言：1–3 阶为折形，4 阶及以上为金色星章。
let _hudRankCanvas = null;
function _getHudRankCanvas() {
    if (!_hudRankCanvas) {
        _hudRankCanvas = document.createElement('canvas');
        _hudRankCanvas.className = 'selection-hud-rank';
    }
    return _hudRankCanvas;
}

function _drawHudRank(cv, rank) {
    const pad = 2;
    const ctx = cv.getContext('2d');
    if (rank >= 4) {
        const outerRadius = 7;
        const innerRadius = outerRadius * 0.382;
        const extra = 4;
        cv.width = Math.ceil(outerRadius * 2 + pad * 2 + extra * 2);
        cv.height = cv.width;
        ctx.clearRect(0, 0, cv.width, cv.height);
        const centerX = cv.width / 2;
        const centerY = cv.height / 2;
        ctx.beginPath();
        for (let index = 0; index < 5; index++) {
            const outerAngle = -Math.PI / 2 + index * 2 * Math.PI / 5;
            const innerAngle = outerAngle + Math.PI / 5;
            if (index === 0) ctx.moveTo(centerX + outerRadius * Math.cos(outerAngle), centerY + outerRadius * Math.sin(outerAngle));
            else ctx.lineTo(centerX + outerRadius * Math.cos(outerAngle), centerY + outerRadius * Math.sin(outerAngle));
            ctx.lineTo(centerX + innerRadius * Math.cos(innerAngle), centerY + innerRadius * Math.sin(innerAngle));
        }
        ctx.closePath();
        ctx.fillStyle = '#ffd700';
        ctx.shadowColor = 'rgba(0,0,0,0.5)';
        ctx.shadowBlur = 1.5;
        ctx.shadowOffsetY = 1;
        ctx.fill();
        ctx.shadowColor = '#ffd700';
        ctx.shadowBlur = 2.5;
        ctx.shadowOffsetY = 0;
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.shadowOffsetY = 0;
        return;
    }

    const halfWidth = 5.5;
    const halfHeight = 1.5;
    const spacing = 4;
    cv.width = Math.ceil(halfWidth * 2 + pad * 2);
    cv.height = Math.ceil((rank - 1) * spacing + halfHeight * 2 + pad * 2 + 2);
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.strokeStyle = '#ffd700';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const centerX = cv.width / 2;
    const centerY = pad + halfHeight;
    for (let level = 0; level < rank; level++) {
        const offsetY = level * spacing;
        ctx.beginPath();
        ctx.moveTo(centerX - halfWidth, centerY + halfHeight + offsetY);
        ctx.lineTo(centerX, centerY - halfHeight + offsetY);
        ctx.lineTo(centerX + halfWidth, centerY + halfHeight + offsetY);
        ctx.shadowColor = 'rgba(0,0,0,0.5)';
        ctx.shadowBlur = 1.5;
        ctx.shadowOffsetY = 1;
        ctx.stroke();
        ctx.shadowColor = '#ffd700';
        ctx.shadowBlur = 2.5;
        ctx.shadowOffsetY = 0;
        ctx.stroke();
    }
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
}

function _setHudTitle(text, rank = 0, relationEmoji = '', faction = null) {
    const children = [];
    if (faction) {
        if (faction.flagUrl) {
            const flag = document.createElement('img');
            flag.className = 'selection-hud-flag';
            flag.src = faction.flagUrl;
            flag.alt = faction.flagAlt || `${faction.name || '阵营'}旗帜`;
            children.push(flag);
        } else {
            const flag = document.createElement('span');
            const colors = getFlagColors(faction.colorId || faction.color);
            flag.className = 'selection-hud-flag selection-hud-flag-color';
            flag.style.background = `linear-gradient(135deg, ${colors.light}, ${colors.main} 55%, ${colors.dark})`;
            flag.setAttribute('aria-label', `${faction.name || '阵营'}纯色旗帜`);
            children.push(flag);
        }
    }
    children.push(document.createTextNode(text));
    selectionHudTitle.replaceChildren(...children);
    if (rank > 0) {
        const rankCanvas = _getHudRankCanvas();
        _drawHudRank(rankCanvas, rank);
        selectionHudTitle.appendChild(rankCanvas);
    }
    if (relationEmoji) selectionHudTitle.appendChild(document.createTextNode(relationEmoji));
}

const UNIT_TYPE_NAMES = {
    infantry: '步兵',
    cavalry: '骑兵',
    archer: '炮兵',
    mgNest: '碉堡',
    drone: '天眼哨机',
    shoreBattery: '要塞炮',
    destroyer: '驱逐舰',
    warship: '巡洋舰',
    submarine: '潜艇',
    carrier: '航空母舰',
    ru_katyusha: '喀秋莎火箭炮',
    cpc_guerrilla: '游击纵队',
    kmt_training_brigade: '中央教导旅',
    fr_heavy_cannon: '法国巨炮',
    gb_battleship: '皇家战列舰',
    us_marine: '海军陆战队',
    jp_samurai: '帝国武士'
};

const PASSIVE_ICONS = FRONTEND_TEXT.icons.unitPassive;
const COMMANDER_ICONS = FRONTEND_TEXT.icons.commander;
const SKILL_ICONS = FRONTEND_TEXT.icons.skill;
const EFFECT_ICONS = FRONTEND_TEXT.icons.effect;

function _commanderSkillIcon(commanderId, skillName) {
    return SKILL_ICONS[skillName] || COMMANDER_ICONS[commanderId] || '✦';
}

function _getUnitPassiveRuntimeState(unit, passive) {
    const active = passive.active(unit);
    const presentation = {
        desc: passive.desc,
        color: active ? '#7de89a' : '#7b8790',
        status: active ? '当前生效' : '当前未生效',
        count: '',
        active,
        intensity: active ? 1 : 0
    };

    if (unit.type === 'cavalry') {
        const stacks = Math.min(COMBAT_BALANCE.cavalry.maxChargeSteps, Math.max(0, unit.moveDistance || 0));
        presentation.count = '';
        presentation.active = stacks > 0;
        presentation.intensity = stacks / COMBAT_BALANCE.cavalry.maxChargeSteps;
        presentation.status = presentation.active
            ? '当前生效 造成的伤害提高' + Math.round(stacks * COMBAT_BALANCE.cavalry.normalChargeDamagePerStep * 100) + '%'
            : '当前未生效';
    } else if (unit.type === 'infantry') {
        const inCity = !!(unit.tile?.isCity || unit.tile?.isUrban);
        presentation.status = inCity ? '当前生效' : '当前未生效';
        presentation.active = inCity;
        presentation.intensity = presentation.active ? 1 : 0;
    } else if (unit.type === 'archer') {
        const mountain = unit.tile?.terrain === 'mountain';
        const wind = gameState.weather === 'wind';
        presentation.color = mountain || wind ? '#7de89a' : '#7b8790';
        presentation.active = mountain || wind;
        presentation.intensity = presentation.active ? 1 : 0;
        presentation.status = mountain
            ? '当前生效 山地射程 +1'
            : wind ? '当前生效 风天射程 +1' : '当前未生效';
    }
    return presentation;
}

function _getPassiveRuntimeState(unit, skill) {
    const presentation = {
        desc: skill.desc,
        color: '#88ccff',
        status: '当前生效',
        count: '',
        active: true,
        intensity: 1
    };

    if (unit.commander === 'paladin' && skill.name === '誓言') {
        const balance = COMMANDER_BALANCE_CONFIG.paladin.balance;
        const faith = Math.max(0, unit._faith || 0);
        const charged = unit._smiteReady
            ? (unit._smiteCharged ? ' 至圣斩已满蓄力' : ' 至圣斩已蓄力')
            : '';
        presentation.count = '';
        presentation.active = faith > 0;
        presentation.intensity = faith / balance.faithMax;
        presentation.status = '当前生效 防御力提高' + Math.round(faith * balance.defensePerFaith * 100) + '%' + charged;
    }

    if (unit.commander === 'martyr' && skill.name === '挽歌') {
        const balance = COMMANDER_BALANCE_CONFIG.martyr.balance;
        const bonus = unit._elegyBonus || 0;
        const deathPct = Math.round(balance.elegyDamagePerDeath * 100);
        const stacks = deathPct > 0 ? Math.round(bonus / deathPct) : 0;
        const maxStacks = Math.round(balance.elegyDamageCap / balance.elegyDamagePerDeath);
        presentation.count = '';
        presentation.active = stacks > 0;
        presentation.intensity = maxStacks > 0 ? stacks / maxStacks : 0;
        if (stacks > 0) {
            presentation.status = `当前生效 造成的伤害提高${bonus}%`;
        }
    }

    if (unit.commander === 'martyr' && skill.name === '殉道') {
        if (unit._martyrPrimed) {
            const balance = COMMANDER_BALANCE_CONFIG.martyr.balance;
            presentation.desc = '生命锁定为' + balance.triggerHp + '，下回合开始时对' + balance.explosionRange + '格范围内所有非己方单位造成基于攻击力的范围伤害。';
            presentation.color = '#ff5533';
            presentation.status = '已进入倒计时';
            presentation.active = true;
            presentation.intensity = 1;
        } else {
            presentation.status = '常驻生效';
        }
    }

    if (unit.commander === 'magician' && skill.name === '幻形') {
        const balance = COMMANDER_BALANCE_CONFIG.magician.balance;
        const stacks = Math.min(balance.maxStacks, unit._phantomStacks || 0);
        presentation.count = '';
        presentation.active = stacks > 0;
        presentation.intensity = stacks / balance.maxStacks;
        presentation.status = '当前生效 造成的伤害提高' + Math.round(stacks * balance.damagePerStack * 100) + '%，暴击率提高' + Math.round(stacks * balance.critPerStack * 100) + '%';
        if (stacks > 0) presentation.color = '#d79cff';
    }

    if (unit.commander === 'ironGuard' && skill.name === '守护') {
        const balance = COMMANDER_BALANCE_CONFIG.ironGuard.balance;
        const shield = Math.max(0, unit._campaignWardAura?.hp ?? unit._shield ?? 0);
        presentation.active = shield > 0;
        presentation.intensity = shield / (unit._campaignWardAura?.maxHp || skill.shieldMax || balance.shieldMax);
        presentation.status = '当前生效 护盾 ' + shield;
        if (shield <= 0) presentation.color = '#7b8790';
    }

    if (unit.commander === 'ironGuard' && skill.name === '守护灵光') {
        const shield = Math.max(0, unit._campaignWardAura?.hp ?? unit._shield ?? 0);
        presentation.status = shield > 0 ? '当前生效' : '护盾耗尽 当前失效';
        presentation.active = shield > 0;
        presentation.intensity = presentation.active ? 1 : 0;
        if (shield <= 0) presentation.color = '#7b8790';
    }

    if (unit.commander === 'centurion' && skill.name === '乘胜') {
        presentation.status = unit._centurionTriggered ? '本回合已触发' : '当前生效 本回合可触发';
        presentation.active = !unit._centurionTriggered;
        presentation.intensity = presentation.active ? 1 : 0;
        if (unit._centurionTriggered) presentation.color = '#f5ca67';
    }

    if (
        (unit.commander === 'colonel' && skill.name === '制空')
        || (unit.commander === 'astrologer' && skill.name === '夜观')
        || (unit.commander === 'priest' && skill.name === '神恩')
    ) {
        presentation.status = '常驻生效';
    }
    if (unit.commander === 'colonel' && skill.name === '老练') {
        const balance = COMMANDER_BALANCE_CONFIG.colonel.balance;
        const stacks = Math.min(balance.maxAirDamageStacks, gameState._colonelAirStacks?.[_campKeyInput(unit.camp)] || 0);
        presentation.count = stacks || '';
        presentation.active = stacks > 0;
        presentation.intensity = stacks / balance.maxAirDamageStacks;
        presentation.status = stacks > 0
            ? '当前生效 空军伤害提高' + Math.round(stacks * balance.airDamagePerStack * 100) + '%'
            : '当前未生效';
        if (stacks > 0) presentation.color = '#94cdf8';
    }

    if (unit.commander === 'necromancer') {
        const balance = COMMANDER_BALANCE_CONFIG.necromancer.balance;
        const campKey = _campKeyInput(unit.camp);
        const marks = (gameState._soulMarks || []).filter(mark => mark.campKey === campKey).length;
        const soulMinions = gameState.tiles.filter(tile => tile.unit?._isSoulMinion && _sameCampInput(tile.unit.camp, unit.camp)).length;
        if (skill.name === '留魂') {
            presentation.count = marks || '';
            presentation.active = marks > 0;
            presentation.intensity = presentation.active ? 1 : 0;
            presentation.status = '当前生效 场上亡魂 ' + marks + ' 个';
        } else if (skill.name === '回魂') {
            presentation.count = soulMinions || '';
            presentation.active = soulMinions > 0;
            presentation.intensity = soulMinions / balance.maxSoulMinions;
            presentation.status = '当前生效 场上魂卒 ' + soulMinions + ' 名';
        }
    }

    if (unit.commander === 'fallenAngel') {
        const form = unit._fallen ? '堕天使·黑' : '堕天使·白';
        presentation.status = '当前生效 处于' + form;
        presentation.color = unit._fallen ? '#ff6644' : '#6688ff';
    }

    if (unit.commander === 'diplomat') {
        const override = gameState._cardOverrides?.[_campKeyInput(unit.camp)];
        if (skill.name === '合纵') {
            presentation.status = override ? '当前生效' : '尚未部署';
            presentation.active = !!override;
            presentation.intensity = presentation.active ? 1 : 0;
            if (!override) presentation.color = '#7b8790';
        } else if (skill.name === '连横') {
            const active = unit.tile && !_sameCampInput(unit.tile.camp, unit.camp);
            presentation.status = active ? '当前生效 位于非己方行政区' : '当前未生效';
            presentation.active = !!active;
            presentation.intensity = presentation.active ? 1 : 0;
            presentation.color = active ? '#ffd27a' : '#7b8790';
        }
    }

    // 状态栏只描述当前效果：标题已标明“将领被动”，不再重复显示该分类。
    // “本回合已触发”是已结算的历史状态，保留以提示本回合不能再次触发。
    if (!presentation.active && presentation.status !== '本回合已触发') {
        presentation.status = '当前未生效';
        presentation.color = '#7b8790';
    }
    return presentation;
}

function _getTerrainEffect(tile) {
    const terrain = TERRAIN_CONFIG[tile.terrain];
    if (tile.isCity || tile.isUrban) {
        const ownerName = getFaction(gameState, tile.camp)?.name || tile.camp?.name || '中立';
        let desc = '当前由' + ownerName + '控制';
        if (tile.unit && isUnitVisibleToCamp(tile.unit, getViewingCamp(), gameState)) {
            desc += '，驻守单位防御力提高' + Math.round(getCityDefenseBonus(tile) * 100) + '%';
        }
        // 瘫痪判定读共享血池宿主（中心格），城郭格与中心格状态一致
        const poolTile = getCityPoolTile(tile, gameState.tileMap) || tile;
        if (isCityDisabled(poolTile)) {
            desc += '，当前处于瘫痪状态';
        }
        return {
            key: 'terrain:city:' + tile.q + ':' + tile.r,
            icon: '🏙️',
            label: tile.isCity ? '城市' : '城区',
            desc,
            color: tile.camp?.color || '#ffffff',
            status: '当前生效',
            kind: 'effect'
        };
    }

    // 平原没有额外修正，不占用效果栏注意力。
    if (tile.terrain === 'plains') return null;

    let desc = '防御力提高' + Math.round((terrain.defenseBonus || 0) * 100) + '%';
    if (tile.terrain === 'forest') desc += '，受到远程攻击（炮兵/碉堡/无人机/空军/海军舰炮）时防御额外提高15%';
    if (terrain.moveDesc) desc += '，' + terrain.moveDesc;
    return {
        key: 'terrain:' + tile.terrain + ':' + tile.q + ':' + tile.r,
        icon: terrain.icon || '🌾',
        iconFont: terrain.iconFont || EMOJI_FONT_STACK,
        label: terrain.name,
        desc,
        color: '#e6dfc8',
        status: '当前生效',
        kind: 'effect'
    };
}

function _getWeatherEffect(unit) {
    const weather = WEATHER_CONFIG[gameState.weather];
    if (!weather || gameState.weather === 'clear') return null;
    if (!unit) return null;
    // 夜观：星光范围内天气一律视为晴天，不再展示任何天气效果
    if (getEffectiveWeather(unit.tile, unit.camp, gameState) === 'clear') return null;
    let desc = weather.desc;
    const baseType = getUnitBaseType(unit);
    const weatherImmune = hasNegativeWeatherImmunity(gameState, unit.camp);
    const details = [];
    if (gameState.weather === 'rain') {
        if (unit.tile.isCity || unit.tile.isUrban) details.push('每回合回复' + Math.round(COMBAT_BALANCE.weather.rainCityHealPct * 100) + '%最大生命值');
        if (baseType === 'infantry' && (unit.tile.isCity || unit.tile.isUrban)) details.push('驻守城市时防御提高' + Math.round(COMBAT_BALANCE.defense.rainCityInfantryBonus * 100) + '%');
        if (!weatherImmune && baseType === 'cavalry') details.push('每步移动消耗+' + COMBAT_BALANCE.weather.rainCavalryMovementCost);
    } else if (gameState.weather === 'fog') {
        if (!weatherImmune && (baseType === 'archer' || unit.config?.movementDomain === 'naval'
            || (unit.config?.building && Number(unit.config?.speed || 0) === 0))) {
            details.push('射程' + COMBAT_BALANCE.weather.fogArcherRangeDelta);
        }
        if (baseType === 'cavalry') details.push('伤害提高' + Math.round(COMBAT_BALANCE.cavalry.fogDamageBonus * 100) + '%，每格冲锋伤害额外提高' + Math.round((COMBAT_BALANCE.cavalry.fogChargeDamagePerStep - COMBAT_BALANCE.cavalry.normalChargeDamagePerStep) * 100) + '%');
    } else if (gameState.weather === 'wind') {
        if (baseType === 'archer') details.push('射程+' + COMBAT_BALANCE.weather.windArcherRangeDelta);
        if (!weatherImmune && baseType === 'infantry') details.push('防御降低' + Math.round(COMBAT_BALANCE.defense.windInfantryPenalty * 100) + '%');
    }
    // 天气未对当前单位产生修正时，不显示为该单位的效果。
    if (!details.length) return null;
    desc = details.join('；');
    return {
        key: 'weather:' + gameState.weather,
        icon: weather.icon,
        label: weather.name + '天',
        desc,
        color: weather.color,
        status: '当前生效',
        kind: 'effect'
    };
}

function _buildEffectItems(tile, unit) {
    if (!tile) return [];
    const terrainEffect = _getTerrainEffect(tile);
    const items = terrainEffect ? [terrainEffect] : [];
    if (tile.installation?.type === 'airfield') {
        const ready = isAirfieldOperational(tile.installation);
        items.push({
            key: `installation:airfield:${tile.q}:${tile.r}`,
            icon: '🛫',
            label: '机场',
            desc: ready ? '可调度空军执行作战指令。' : '尚未启用，不能调度空军。',
            color: ready ? '#9fd7ff' : '#e8c477',
            status: ready ? '当前生效' : '下个己方回合启用',
            kind: 'effect'
        });
    }
    const field = getFieldFortification(tile);
    const fortType = field?.type;
    const fortification = FORTIFICATION_CONFIG[fortType];
    if (fortification) {
        items.push({
            key: 'fortification:' + fortType,
            icon: EFFECT_ICONS[fortification.name] || '🛡️',
            label: fortification.name,
            desc: tile._campaignStructure && fortType === 'flak'
                ? `为本塔提供${Math.round(fortification.antiAirReduction * 100)}%防空火力。` : fortification.desc,
            color: '#e8c477',
            status: isFieldFortificationOperational(field) ? '当前生效' : '下个己方回合启用',
            kind: 'effect'
        });
    }

    const intelligence = getUndergroundIntelligenceStatus(gameState, tile, getViewingCamp());
    if (intelligence) {
        items.push({
            key: 'culture:underground-intelligence',
            icon: '🔭', label: UNDERGROUND_INTELLIGENCE.name, desc: UNDERGROUND_INTELLIGENCE.desc,
            status: intelligence.active ? '当前生效' : `当前剩余${intelligence.roundsRemaining}/2回合`,
            color: '#8fd18b', kind: 'effect'
        });
    }
    const weather = _getWeatherEffect(unit);
    if (weather) items.push(weather);
    if (!unit) return items;

    // 单位级效果与棋盘状态图标行同源（js/effectItems.js），HUD 与棋盘共用一份清单。
    items.push(...buildUnitEffectItems(unit, gameState));
    return items;
}

function _buildPassiveItems(unit) {
    if (!unit) return [];
    const items = [];
    const campaignPassive=unit._campaignUnitPassive;
    if (campaignPassive) items.push({
        key: 'campaign-unit:' + campaignPassive.id,
        icon: campaignPassive.emoji,
        label: campaignPassive.name,
        desc: campaignPassive.desc,
        color: '#f2ce76',
        kicker: '兵种被动',
        active: true,
        kind: 'passive'
    });
    if (gameState._irisMedals?.length) items.push(...buildIrisMedalPassives(unit, gameState));
    if (unit._isDrone) {
        items.push({
            key: 'unit:' + unit.id + ':drone',
            icon: '✈',
            label: '无人机',
            desc: 'HP ' + unit.maxHp + ' / ATK ' + unit.config.attack + ' / MP ' + unit.config.speed
                + ' / 射程 ' + unit.config.range + '。行动力消耗2，无视地形。',
            color: '#88ccff',
            status: '常驻生效',
            kicker: '兵种被动',
            active: true,
            intensity: 1,
            kind: 'passive'
        });
        return items;
    }

    const specialization = unit.specializationKey && unit.storyCommanderId !== 'adrian' ? getSpecialization(unit.type, unit.specializationKey) : null;
    const specializationPassive = specialization && SPECIALIZATION_PASSIVES[unit.specializationKey];
    const unitPassive = PASSIVE_DEFS[unit.type];
    const siegePassive = getCannonSiegeDamageBonus(unit) > 0 ? FRONTEND_TEXT.unitPassives.cannonSiege : null;
    if (specializationPassive) {
        // 专精沿用兵种原有特性。只拼接同一兵种的说明，层数、图标和交互仍归专精。
        const inherited = [unitPassive, siegePassive].filter(Boolean);
        const detail = typeof specialization.description === 'function' ? specialization.description(unit) : specialization.description;
        const desc = [detail, ...inherited.map(passive => passive.desc)]
            .map(text => text.replace(/[。；]+$/, '')).join('；') + '。';
        // 层数追踪：自动检测能力中是否有 maxStacks，有则接入 moveDistance
        const maxStacks = Object.values(specialization.abilities || {}).find(a => a?.maxStacks)?.maxStacks || 0;
        const stacks = maxStacks > 0
            ? Math.min(maxStacks, Math.max(0, unit.moveDistance || 0))
            : 0;
        items.push({
            key: 'specialization:' + unit.id + ':' + unit.specializationKey,
            icon: specializationPassive.icon,
            label: [specializationPassive.name, ...inherited.map(passive => passive.name)].join('·'),
            desc,
            color: '#a9d8ff',
            status: stacks > 0 ? `当前 ${stacks}/${maxStacks} 层` : (stacks === 0 && maxStacks > 0 ? '0 层' : '当前生效'),
            count: stacks || '',
            kicker: '兵种被动',
            active: true,
            intensity: maxStacks > 0 ? stacks / maxStacks : 1,
            kind: 'passive'
        });
    } else if ((unit.type === 'submarine' || unit.type === 'carrier') && unit._rank >= 1) {
        const isSubmarine = unit.type === 'submarine';
        const unbranchedReward = UNBRANCHED_UNIT_REWARDS[unit.type]?.[unit._rank >= 3 ? 'rank3' : 'rank1'] || {};
        items.push({
            key: 'unit:' + unit.id + ':' + unit.type,
            icon: isSubmarine ? '🌊' : '✈️',
            label: isSubmarine ? '潜航' : '舰载航空',
            desc: isSubmarine
                ? `脱离暴露后潜航，下一次攻击伤害提高${Math.round((unbranchedReward.nextAttackDamage || 0) * 100)}%。`
                : `舰载机攻击伤害提高${Math.round((unbranchedReward.damageBonus || 0) * 100)}%；${STRAFE_MISSING_HP_TEXT}。`,
            color: '#88ccff',
            status: '当前生效',
            kicker: '兵种被动',
            active: true,
            intensity: 1,
            kind: 'passive'
        });
    } else if (unitPassive) {
        const runtime = _getUnitPassiveRuntimeState(unit, unitPassive);
        items.push({
            key: 'unit:' + unit.id + ':' + unit.type,
            icon: PASSIVE_ICONS[unit.type] || '✦',
            label: unitPassive.name,
            desc: runtime.desc,
            color: runtime.color,
            status: runtime.status,
            count: runtime.count,
            kicker: '兵种被动',
            active: runtime.active,
            intensity: runtime.intensity,
            kind: 'passive'
        });
    }
    if (siegePassive && !specializationPassive) {
        items.push({
            key: 'unit:passive:cannonSiege',
            icon: '🎯',
            label: siegePassive.name,
            desc: siegePassive.desc,
            color: '#f2b866',
            kicker: '兵种被动',
            active: true,
            kind: 'passive'
        });
    }
    if (!isDefenseBuildingOperational(unit)) {
        items.push({
            key: 'fortification:inactive', icon: '🛡️', label: unit.config.name,
            desc: '启用前不能攻击或反击。', color: '#e8c477', status: '下个己方回合启用', kind: 'effect'
        });
    }
    // 天衡【日月天衡】暴击加护：释放后本阵营全体（含普通兵）暴击率提升，持续2回合。
    // 放在将领判定之前，使普通兵身上也能显示该 buff。
    if (hasSunMoonOathEffect(unit, gameState)) {
        const remainRounds = getSunMoonOathRemainingRounds(unit, gameState);
        items.push({
            key: 'faction:tianheng:oath',
            icon: SUN_MOON_OATH_EFFECT.icon,
            label: SUN_MOON_OATH_EFFECT.name,
            desc: `日月天衡释放的加护：暴击率提升${Math.round(SUN_MOON_OATH_EFFECT.critRateBonus * 100)}%，持续${SUN_MOON_OATH_EFFECT.durationRounds}回合。`,
            color: SUN_MOON_OATH_EFFECT.color,
            status: `当前生效 暴击率提升${Math.round(SUN_MOON_OATH_EFFECT.critRateBonus * 100)}%`,
            count: '⏳' + remainRounds,
            kicker: SUN_MOON_OATH_EFFECT.type,
            active: true,
            intensity: 1,
            kind: 'effect'
        });
    }
    const activeCulture = getActiveFactionCulture(gameState, unit.camp);
    const faction = getFaction(gameState, unit.camp);
    const culture = activeCulture || (!gameState.campaignMode && getCultureForFaction(faction));
    if (culture) {
        const active = activeCulture?.id === culture.id;
        items.push({
            key: `culture:${unit.id}:${culture.id}:tier2`,
            flagBadge: {
                url: faction?.flagUrl || culture.flagPreset,
                crop: culture.badgeCrop,
                color: faction?.colorId || culture.colorId
            },
            label: `${culture.name}：${culture.tier2.title}`,
            desc: culture.tier2.summary,
            color: '#9fd7ff',
            status: active ? '当前生效' : '未生效（仅限历史模式）',
            kicker: FACTION_ABILITY_LABELS.passive,
            active,
            kind: 'passive'
        });
        if (active && culture.uniqueUnitType && unit.type === culture.uniqueUnitType) {
            items.push({
                key: `culture:${unit.id}:${culture.id}:tier1`,
                icon: '⭐',
                label: culture.tier1.abilityName || culture.tier1.title,
                desc: culture.tier1.summary,
                color: '#ffd866',
                status: unit.type === 'fr_heavy_cannon'
                    ? (isHeavyCannonDeployed(unit) ? '当前处于架设形态' : '当前处于机动形态') : '常驻生效',
                kicker: '特色兵种',
                active: true,
                intensity: 1,
                kind: 'passive'
            });
        }
    }
    if (!unit.commander) return items;
    const fellowRobeBonus = getFellowRobeDefenseBonus(unit, gameState);
    if (fellowRobeBonus > 0) {
        items.push({
            key: 'faction:fellow-robe',
            icon: FELLOW_ROBE_FACTION_SYNERGY.effect.icon,
            label: FELLOW_ROBE_FACTION_SYNERGY.effect.name,
            desc: FELLOW_ROBE_FACTION_SYNERGY.effect.description,
            color: '#d8c79e',
            status: '当前生效 防御力提高' + Math.round(fellowRobeBonus * 100) + '%',
            count: '',
            kicker: FELLOW_ROBE_FACTION_SYNERGY.effect.type,
            active: true,
            intensity: 1,
            kind: 'passive'
        });
    }
    // 塞莱斯廷圣国【神谕】HUD 显示
    const campKey = campToKey(unit.camp);
    const celestineOracleState = getCelestineOracleState?.(gameState, campKey);
    if (celestineOracleState && celestineOracleState.active) {
        const stageNames = ['', '壹·神临', '贰·神启', '叁·神怒', '肆·神威', '伍·神灭'];
        const stageName = stageNames[celestineOracleState.stage] || `第${celestineOracleState.stage}阶段`;
        items.push({
            key: 'faction:celestine-oracle',
            icon: '🔆',
            label: '神谕',
            desc: '每轮开始时，【祂】对全场攻击力最高的单位降下神罚造成魔法伤害，并为全场防御力最低的单位施加等量护盾；伤害与护盾比例随轮次提升。',
            color: '#f5d76e',
            status: `当前神临 ${stageName}`,
            count: '',
            kicker: FACTION_ABILITY_LABELS.passive,
            active: true,
            intensity: celestineOracleState.stage / 3, // 神谕封顶 3 阶
            kind: 'passive'
        });
    }
    // 诺克提斯【血月之夜】HUD：显示血月充能进度（不暴露浮动/暴击机制）。
    if (isNoctisCommanderUnit(unit) && hasNoctisSynergyActive(gameState, unit.camp)) {
        const ratio = getBloodMoonChargeRatio(gameState, campToKey(unit.camp));
        const moonUp = isBloodMoonWeatherActive(gameState);
        items.push({
            key: 'faction:noctis:bloodmoon',
            icon: '🌑',
            label: '血月之夜',
            desc: '攻击敌方时为血月积攒充能；充能满时召唤血月（持续2回合）：血月下敌方无法回复生命，且全场半血以下单位持续流血。',
            color: '#b3121f',
            status: moonUp ? '血月降临中' : `血月充能 ${Math.round(ratio * 100)}%`,
            count: '',
            kicker: FACTION_ABILITY_LABELS.skill,
            active: true,
            intensity: moonUp ? 1 : ratio,
            kind: 'passive'
        });
    }
    const oathRescued=wasAureliaOathRescued(unit,gameState);
    const oathRemaining=getAureliaOathRemainingUses(gameState);
    if (hasAureliaOathPassive(unit,gameState) || oathRescued) {
        const ready=!oathRescued && oathRemaining>0;
        items.push({
            key: 'faction:aurelia:oath',
            icon: AURELIA_FACTION_PASSIVE.icon,
            label: AURELIA_FACTION_PASSIVE.name,
            desc: '受到致命攻击时，另一名王国将领将消耗'+Math.round(AURELIA_FACTION_PASSIVE.rescueCurrentHpCostPct*100)+'%当前生命值，将此单位生命值抬升至最大生命值的'+Math.round(AURELIA_FACTION_PASSIVE.rescuedMaxHpPct*100)+'%，双方获得持续2回合的【鸢尾花的加护】（'+AURELIA_OATH_EFFECT.desc+'）。每场战斗最多触发'+AURELIA_FACTION_PASSIVE.usesPerMatch+'次，每位将领最多获救1次。',
            color: ready ? '#e7bf69' : '#786d5b',
            status: oathRescued ? '本将已获救' : oathRemaining ? '全场剩余 '+oathRemaining+' 次' : '全场次数已用尽',
            count: '',
            kicker: AURELIA_FACTION_PASSIVE.type,
            active: ready,
            intensity: ready ? 1 : 0,
            kind: 'passive'
        });
    }
    // 天鹰【天基支援协议】：激活时展示战功/受创两条计量的百分比进度
    if (isEagleCommanderUnit(unit)) {
        const eagleActive = hasEagleSynergyActive(gameState, unit.camp);
        const eagleMeter = getEagleSynergyMeter(gameState, unit.camp);
        const fundAmount = (eagleMeter.progress / eagleMeter.threshold) * eagleMeter.goldPaidPerTrigger;
        const satPct = Math.round((eagleMeter.takenProgress / eagleMeter.takenThreshold) * 100);
        items.push({
            key: 'faction:eagle:skylink',
            icon: EAGLE_FACTION_PASSIVE.icon,
            label: EAGLE_FACTION_PASSIVE.name,
            desc: '己方空军或要塞单位造成伤害时可积累总部拨款，在回合开始时发放额外资金；己方单位承受敌方伤害时为天鹰卫星充能，充能满时获得对策卡【天基打击】。',
            color: eagleActive ? EAGLE_FACTION_PASSIVE.color : '#6b7c8c',
            status: eagleActive
                ? `待拨资金 $${fundAmount.toFixed(1)} 卫星充能 ${satPct}%`
                : '未激活 需要两名天鹰特遣队将领同时在场',
            count: '',
            kicker: EAGLE_FACTION_PASSIVE.type,
            active: eagleActive,
            intensity: eagleActive
                ? Math.max(fundAmount / eagleMeter.goldPaidPerTrigger, satPct / 100)
                : 0,
            kind: 'passive'
        });
    }
    // 天衡【日月天衡】：充能进度百分比
    if (isTianhengCommanderUnit(unit) && hasTianhengSynergyActive(gameState, unit.camp)) {
        const ratio = getSunMoonChargeRatio(gameState, unit.camp);
        items.push({
            key: 'faction:tianheng:sunmoon',
            icon: '⚖️',
            label: '日月天衡',
            desc: `每回合结束时回收本阵营单位的剩余行动力；充能满时自动释放，己方阵营全部单位获得40点护盾、士气上升、暴击率提升30%（持续2回合）并获得1回合的全图视野`,
            color: ratio >= 1 ? '#ffd700' : '#8ab8d9',
            status: `充能 ${Math.round(ratio * 100)}%`,
            count: '',
            kicker: FACTION_ABILITY_LABELS.skill,
            active: ratio >= 1,
            intensity: ratio,
            kind: 'passive'
        });
    }
    if (areCommanderMechanicsSuppressed(unit) && unit.commander !== 'colonel') return items;
    // 首领的基础将领仅作模板。关卡逐阶段列出仍在使用的原生被动，空列表不回退到模板。
    const bossPassives = unit._campaignBossPassives;
    if (bossPassives && !bossPassives.length) return items;
    const commander = getCommander(unit.commander);
    if (!commander) return items;

    if (!bossPassives && unit.commander === 'fallenAngel') {
        const fallen = !!unit._fallen;
        items.push({
            key: 'commander:' + unit.id + ':fallenAngel',
            icon: fallen ? '🖤' : '🤍',
            label: fallen ? '堕天使·黑' : '堕天使·白',
            desc: fallen
                ? '每回合流失当前生命值的20%，攻击力提高30点，暴击率提高60%；士气恢复正常时切换至白形态。'
                : '每回合回复已损失生命值的30%；士气上升或下降时切换至黑形态。',
            color: fallen ? '#ff6644' : '#6688ff',
            status: '当前生效 处于' + (fallen ? '堕天使·黑' : '堕天使·白'),
            kicker: '将领被动',
            active: true,
            intensity: 1,
            kind: 'passive'
        });
        return items;
    }

    const skills = bossPassives ?? commander.skills;
    if (Array.isArray(skills) && skills.length) {
        skills.filter(skill => skill.type !== 'active').forEach((skill, index) => {
            const runtime = _getPassiveRuntimeState(unit, skill);
            items.push({
                key: 'commander:' + unit.id + ':passive:' + index,
                icon: _commanderSkillIcon(unit.commander, skill.name),
                label: skill.name,
                desc: runtime.desc,
                color: runtime.color,
            status: runtime.status,
            count: runtime.count,
            kicker: '将领被动',
            active: runtime.active,
            intensity: runtime.intensity,
            kind: 'passive'
            });
        });
        return items;
    }

    let desc = commander.tooltipDesc || commander.desc || '';
    let color = '#ffd700';
    let status = '当前生效';
    let count = '';
    let active = true;
    let intensity = 1;
    if (unit.commander === 'minister') {
        active = !!unit.tile?.isCity;
        status = active ? '当前生效' : '当前未生效';
        color = active ? '#ffd700' : '#7b8790';
        intensity = active ? 1 : 0;
    } else if (unit.commander === 'martyr' && unit._martyrPrimed) {
        desc = '下回合开始时对2格范围内所有非己方单位造成大量范围伤害。';
        status = '当前生效 即将触发';
        color = '#ff3300';
        active = true;
        intensity = 1;
    } else if (unit.commander === 'berserker') {
        const balance = COMMANDER_BALANCE_CONFIG.berserker.balance;
        const hpLostRatio = (unit.maxHp - unit.hp) / unit.maxHp;
        const stacks = Math.min(balance.maxStacks, Math.floor(hpLostRatio / balance.hpLossPerStackPct));
        count = '';
        color = stacks > 0 ? '#ff7b5c' : '#7b8790';
        active = stacks > 0;
        intensity = stacks / balance.maxStacks;
        status = '当前生效 攻击力提高' + Math.round(stacks * balance.statBonusPerStackPct * 100) + '%，防御力提高' + Math.round(stacks * balance.statBonusPerStackPct * 100) + '%';
    }
    if (!active) status = '当前未生效';
    if (commander.skill) {
        items.push({
            key: 'commander:' + unit.id + ':legacy',
            icon: _commanderSkillIcon(unit.commander, commander.skill),
            label: commander.skill,
            desc,
            color,
            status,
            count,
            kicker: '将领被动',
            active,
            intensity,
            kind: 'passive'
        });
    }
    return items;
}

function _describeBoardAction(action) {
    if (action.kind === 'campaignSkill' || action.kind === 'watcherStance') {
        return {
            key: action.key, icon: action.icon, label: action.label, desc: action.desc,
            color: BOARD_ACTION_THEMES.specialization.border, status: action.canUse ? '可用' : action.reason,
            kicker: action.kicker, kind: 'action', action
        };
    }
    if (action.kind === 'riverGate') {
        return {
            key: action.key, icon: action.icon, label: action.label,
            desc: '开启一侧渡口，另一侧河段随即涨水封渡。中桥始终通行，每轮限调一次。',
            color: BOARD_ACTION_THEMES.specialization.border, status: action.canUse ? '可用' : action.reason,
            kicker: '中央水闸', kind: 'action', action
        };
    }
    if (action.kind === 'buildAirfield') {
        return {
            key: action.key, icon: action.icon, label: action.label,
            desc: '城市设施，下一次所属阵营回合开始时完工；不消耗驻军行动。',
            color: BOARD_ACTION_THEMES.construction.border,
            status: action.canUse ? `消耗 $${action.goldCost}` : action.reason,
            kicker: '城市建设', kind: 'action', action
        };
    }
    if (action.kind === 'openAirCommands') {
        return {
            key: action.key, icon: action.icon, label: action.label,
            desc: '打开空军面板以释放扫射、轰炸、空降、侦察等空军指令。',
            color: BOARD_ACTION_THEMES.specialization.border,
            status: '可用',
            kicker: '机场空军指令', kind: 'action', action
        };
    }
    if (action.kind === 'airCommand') {
        const launcher = gameState.tileMap.get(`${action.tileQ},${action.tileR}`);
        const colonel = getAirfieldColonel(launcher);
        const config = AIR_COMMAND_CONFIG[action.airKind];
        return {
            key: action.key, icon: action.icon, label: action.label,
            desc: config.desc,
            color: BOARD_ACTION_THEMES.default.border,
            status: action.canUse ? `消耗 $${action.goldCost} 航程${action.range}格${colonel ? ' 将领强化' : ''}` : action.reason,
            kicker: '机场空军指令', kind: 'action', action
        };
    }
    if (action.kind === 'toggleAirView') {
        return {
            key: action.key, icon: action.icon, label: '空军视图',
            desc: '在棋盘上标记己方（绿）与非己方（红）的机场位置及有效防空火力覆盖；悬停任意机场可预览其航程。',
            color: BOARD_ACTION_THEMES[action.active ? 'airViewActive' : 'airView'].border,
            status: action.active ? '已开启（点击关闭）' : '点击开启',
            kicker: '空军情报', kind: 'action', action
        };
    }
    if (action.kind === 'openConstruction') {
        return {
            key: action.key, icon: action.icon, label: action.label,
            desc: '打开常驻建设菜单，在己方行政区或部队支援范围内选择工事位置。',
            color: BOARD_ACTION_THEMES.construction.border,
            status: action.canUse ? '可用' : action.reason,
            kicker: '阵营建设', kind: 'action', action
        };
    }
    const unit = _findUnitById(action.unitId);
    if (!unit) return null;
    let desc = '';
    let kicker = '单位操作';
    let color = (BOARD_ACTION_THEMES[action.theme] || BOARD_ACTION_THEMES.default).border;
    if (action.kind === 'heavyCannonStance') {
        return { key: action.key, icon: action.icon, label: action.label, desc: HEAVY_CANNON_STANCE.desc,
            status: action.canUse ? '可施放' : action.reason, color, kicker: '主动技能', kind: 'action', action };
    }
    if (action.kind === 'commanderSkill') {
        kicker = '主动技能';
        const commander = getCommander(unit.commander);
        const activeDefs = commander?.skills?.filter(skill => skill.type === 'active') || [];
        if (commander?.activeSkills?.length) {
            const activeIndex = commander.activeSkills.findIndex(skill => skill.id === action.skillId);
            desc = activeDefs[activeIndex]?.desc || '';
        }
        if (!desc && commander?.activeSkill) desc = commander.activeSkill.desc || '';
        if (!desc) desc = '该将领的主动技能。';
    } else if (action.kind === 'cultureStrike') {
        kicker = '特色主动技';
        desc = CULTURE_STRIKES[unit.type]?.desc || '';
    } else if (action.kind === 'droneSuicide') {
        kicker = '单位技能';
        desc = '选择3格内的敌方单位后自爆，对目标造成伤害。';
    } else if (action.kind === 'reinforce') {
        kicker = '单位操作';
        desc = action.free ? '战地医院每回合可免费补员一次，恢复至多 50% 最大生命。' : '在城市或村庄消耗金币补充兵员，最多恢复至满生命。';
    } else if (action.kind === 'chooseSpecialization') {
        kicker = '兵种专精';
        desc = '打开专精选择，比较分支面板与独特被动。选择后不可逆。';
    } else if (action.kind === 'buildFieldFortification' || action.kind === 'buildBunker') {
        kicker = '建设';
        desc = action.kind === 'buildBunker'
            ? '在相邻己方空地建成碉堡，下个己方回合启用。'
            : '立即建成，下个己方回合启用。消耗建造者本回合全部行动。';
    } else if (action.kind === 'fieldRepair') {
        kicker = '工程师技能';
        desc = '为相邻己方建筑恢复50%最大生命值。';
    }

    const statusParts = [];
    if (action.goldCost) statusParts.push('消耗 $' + action.goldCost);
    if (unit.commander === 'tianyan' && action.kind === 'commanderSkill') {
        const droneCount = gameState.tiles.filter(tile => tile.unit?._isDrone && _sameCampInput(tile.unit.camp, unit.camp)).length;
        statusParts.push('当前哨机 ' + droneCount + '/2');
    }
    const timeParts = [];
    if (action.duration > 0) timeParts.push('持续' + action.duration + '回合');
    if (action.cooldown > 0) timeParts.push('冷却' + action.cooldown + '回合');
    statusParts.push(...timeParts);
    // 冷却/持续本身即不可用原因时，不再重复笼统的"当前不可用"
    const reasonText = action.canUse ? '可施放' : (action.reason || '当前不可用');
    if (action.canUse || !(timeParts.includes(reasonText) || (timeParts.length && reasonText === '当前不可用'))) {
        statusParts.push(reasonText);
    }
    return {
        key: action.key,
        icon: action.icon,
        label: action.label,
        desc,
        color,
        status: statusParts.join(' '),
        kicker,
        kind: 'action',
        action
    };
}

function _createAbilityIcon(item, iconClass) {
    if (item.medalId) return createIrisMedalIcon(item.medalId, iconClass);
    if (!item.flagBadge) {
        const icon = document.createElement('span');
        icon.className = iconClass;
        icon.setAttribute('aria-hidden', 'true');
        icon.style.fontFamily = item.iconFont || EMOJI_FONT_STACK;
        icon.textContent = item.icon || '✦';
        return icon;
    }

    const icon = document.createElement('canvas');
    icon.className = `${iconClass} ability-flag-badge`;
    icon.setAttribute('aria-hidden', 'true');
    paintFlagBadgeCanvas(icon, item.flagBadge);
    return icon;
}

function _renderIconQueue(container, queue, items, className, iconClass, signaturePrefix) {
    if (!container) return;
    const signature = items.map(item => [
        item.key, item.icon, item.iconFont || '', item.label, item.desc, item.color, item.count || '', item.status || '', item.active, item.intensity,
        item.flagBadge ? JSON.stringify(item.flagBadge) : ''
    ].join(':')).join('|');
    const signatureProp = signaturePrefix === 'passive' ? '_lastPassiveSignature' : '_lastEffectSignature';
    if (signatureProp === '_lastPassiveSignature' && signature === _lastPassiveSignature) return;
    if (signatureProp === '_lastEffectSignature' && signature === _lastEffectSignature) return;
    if (signatureProp === '_lastPassiveSignature') _lastPassiveSignature = signature;
    else _lastEffectSignature = signature;

    queue.clear();
    const buttons = Array.from(container.querySelectorAll('button'));
    items.forEach((item, index) => {
        let button = buttons[index];
        if (!button) {
            button = document.createElement('button');
            button.type = 'button';
            container.appendChild(button);
        }
        queue.set(item.key, item);
        button.className = className;
        button.dataset.abilityKey = item.key;
        button.style.setProperty('--ability-color', item.color || '#8fcfff');
        const intensity = Math.max(0, Math.min(1, Number.isFinite(item.intensity) ? item.intensity : (item.active ? 1 : 0)));
        button.style.setProperty('--ability-fill', item.active ? String(0.18 + intensity * 0.36) : '0');
        button.style.setProperty('--ability-emphasis', item.active ? String(0.45 + intensity * 0.55) : '0');
        button.style.setProperty('--ability-icon-scale', item.active ? String(1.025 + intensity * 0.045) : '1');
        button.classList.toggle('is-active', item.active === true);
        button.classList.toggle('has-flag-badge', Boolean(item.flagBadge));
        button.removeAttribute('title');
        button.setAttribute('aria-label', item.label + (item.medalId ? '：' + item.desc : '') + (item.status ? '，' + item.status : ''));
        button.replaceChildren(_createAbilityIcon(item, iconClass));
        if (item._isShielded) {
            const starOverlay = document.createElement('span');
            starOverlay.className = 'ability-star-overlay';
            starOverlay.textContent = '🌟';
            button.appendChild(starOverlay);
        }
        if (item.count !== undefined && item.count !== null && item.count !== '') {
            const count = document.createElement('span');
            count.className = 'ability-badge-count';
            count.textContent = String(item.count);
            button.appendChild(count);
        }
    });
    for (let index = items.length; index < buttons.length; index++) buttons[index].remove();
}

function _renderPassiveQueue(items) {
    const container = document.getElementById('canvasPassiveButtons');
    if (!container) return;
    _renderIconQueue(container, boardPassiveQueue, items, 'canvas-passive-button', 'canvas-passive-icon', 'passive');
    container.classList.toggle('visible', items.length > 0);
    container.setAttribute('aria-hidden', items.length > 0 ? 'false' : 'true');
    _animateAbilityGroup(container, items[0]?.key.split(':')[1]);
}

function _renderEffectQueue(items, selectionKey) {
    _renderIconQueue(selectionEffectButtons, boardEffectQueue, items, 'selection-effect-button', 'selection-effect-icon', 'effect');
    _animateAbilityGroup(selectionEffectButtons, selectionKey);
}

function _syncSelectionHud(tile) {
    if (!selectionHudEl) return;
    if (!tile || (gameState.skirmishFog && !isTileVisible(tile, getViewingCamp(), gameState))) {
        selectionHudEl.classList.remove('visible', 'is-effects-only');
        _renderEffectQueue([], '');
        if (_boardDetailState) _closeBoardDetail();
        _lastHudSignature = null;
        _lastHudSelectionKey = null;
        return;
    }

    const unit = tile.unit && isUnitVisibleToCamp(tile.unit, getViewingCamp(), gameState) ? tile.unit : null;
    const effects = _buildEffectItems(tile, unit);
    const selectionKey = unit ? 'unit:' + unit.id : 'tile:' + tile.q + ':' + tile.r;
    const sharedHealth = getKmtSharedHealth(getKmtLinkedUnits(unit, gameState));
    const minRange = getMinimumAttackRange(unit?.type);
    const watcher = gameState._royalWatcher;
    const watcherRange = watcher?.stance && watcher.unit === unit && watcher.watching() ? watcher.range : null;
    const maxRange = watcherRange ?? (unit ? unit.getEffectiveRange?.() ?? unit.config.range : 0);
    const rangeLabel = minRange > 1 ? `${minRange}-${Math.min(getAttackRangeCap(unit.type), maxRange)}` : maxRange;
    const now = performance.now();
    const oathHp = unit ? getAureliaOathPresentedHealth(unit,now) : null;
    const presentedHp = unit ? oathHp ?? getKatyushaPresentedHealth(unit,now) ?? unit.hp : 0;
    selectionHudHpFill.classList.toggle('is-timeline-driven',oathHp != null);
    const cityPool = getCityPoolTile(tile, gameState.tileMap);
    const cityHp = Math.max(0, Math.round((cityPool ? getKatyushaPresentedHealth(cityPool, now) : null) ?? tile.hp ?? 0));

    // 攻防按当前值直接参与签名：任何修正来源（幻形/挽歌/制空/灵光等）变化都会触发刷新
    let attack = 0;
    let defense = 0;
    let hoverMoveCost = 0;
    if (unit) {
        attack = unit.getEffectiveAttack();
        const moraleDefBonus = MORALE_CONFIG[unit.morale].defBonus;
        const auraDefBonus = getCommanderAuraDefenseBonus(unit);
        const commanderDefBonus = getCommanderDefenseBonus(unit);
        const terrainDefBonus = unit.isEmbarked ? 0 : TERRAIN_CONFIG[tile.terrain].defenseBonus;
        // 工事防御为定向减伤（战壕挡近战与炮击），其数值不并入汇总，由效果栏条目承担说明
        const rankDefBonus = unit._rankPanelDefenseBonus || 0;
        const campaignDefBonus = unit.getCampaignDefenseBonus?.() || 0;
        const oathDefBonus = hasAureliaOathEffect(unit, gameState) ? AURELIA_OATH_EFFECT.defenseBonusPct : 0;
        const factionSynergyDefBonus = _timedMemo(_fellowRobeMemo, `${unit.id}:${unit.hp > 0}`,
            () => getFellowRobeDefenseBonus(unit, gameState));
        const neverSurrenderDefBonus = getNeverSurrenderStatBonus(gameState, unit.camp);
        const cityDefBonus = (tile.isCity || tile.isUrban) ? getCityDefenseBonus(tile) : 0;
        const kmtStrongholdDefBonus = getKmtLinkDefenseBonus(unit, gameState, terrainDefBonus + cityDefBonus);
        const transportDefense = getTransportBaseDefense(unit, gameState);
        const baseDefense = transportDefense ?? (unit.config.defense || 0);
        const medalDefense = getIrisNavalMedalDefense(gameState, unit) + getIrisArtilleryDefenseBonus(gameState, unit);
        defense = Math.round(applyWatcherDefense(gameState,unit,baseDefense + moraleDefBonus + terrainDefBonus
            + (transportDefense == null ? rankDefBonus : 0) + auraDefBonus + commanderDefBonus + medalDefense
            + campaignDefBonus + oathDefBonus + factionSynergyDefBonus + neverSurrenderDefBonus + kmtStrongholdDefBonus + cityDefBonus - getFireSeaDefenseReduction(unit)) * 100);
        // 悬浮可走地块时预览本次移动的行动力消耗
        if (gameState.selectedUnit === unit && gameState.hoveredTile
            && (!gameState.hoveredTile.unit || !isUnitVisibleToCamp(gameState.hoveredTile.unit, unit.camp, gameState))
            && gameState.movableTiles.includes(gameState.hoveredTile)) {
            const entry = gameState.moveParents?.get(gameState.hoveredTile);
            if (entry) hoverMoveCost = Math.max(0, unit.remainingMP - entry.remaining);
        }
    }

    const signature = selectionKey + '|' + effects.map(effect => [effect.key, effect.count, effect.desc, effect.status].join(':')).join('|')
        + '|' + ((tile.isCity || tile.isUrban) ? cityHp + '/' + (tile.maxHp || 0) : '')
        + '|' + (unit ? [
            presentedHp, unit.maxHp, sharedHealth?.hp, sharedHealth?.maxHp, unit.activeShield, unit.remainingMP, unit.canAct,
            unit._faith || 0, unit.moralePenaltyUntil || 0, unit._rank || 0, unit.specializationKey || 'pending',
            attack, defense, rangeLabel, hoverMoveCost, getRelation(gameState, getViewingCampKey(gameState), unit.camp)
        ].join(':') : '');
    if (signature === _lastHudSignature) return;
    const selectionChanged = _lastHudSelectionKey && _lastHudSelectionKey !== selectionKey;
    _lastHudSignature = signature;
    _lastHudSelectionKey = selectionKey;
    if (selectionChanged) {
        _closeBoardDetail();
        selectionHudEl.classList.remove('is-swapping');
        void selectionHudEl.offsetWidth;
        selectionHudEl.classList.add('is-swapping');
    }

    if (unit) {
        const commander = unit.commander ? getCommander(unit.commander) : null;
        const typeName = unit._isDrone ? '无人机' : (unit.specializationKey && unit.storyCommanderId !== 'adrian' ? getUnitDisplayName(unit) : (UNIT_TYPE_NAMES[unit.type] || unit.config.name));
        const faction = getFaction(gameState, unit.camp);
        const relation = getRelation(gameState, getViewingCampKey(gameState), unit.camp);
        const relationMeta = RELATION_META[relation] || RELATION_META.unknown;
        _setHudTitle(`${faction?.name || unit.camp.name} ${typeName}`, unit._rank || 0, relationMeta.emoji, faction || unit.camp);
        selectionHudEl.style.setProperty('--selection-camp-color', getFlagColors(faction?.color || unit.camp?.color).main);
        selectionHudEl.style.setProperty('--selection-relation-color', relationMeta.color);
        selectionHudHp.hidden = false;
        const hp = sharedHealth?.hp ?? presentedHp;
        const maxHp = sharedHealth?.maxHp ?? unit.maxHp;
        const shield = unit.activeShield;
        const total = maxHp + (sharedHealth ? 0 : shield);
        const hpRatio = total ? hp / total : 0;
        const shieldRatio = !sharedHealth && total ? shield / total : 0;
        const hpColor = hp / maxHp > 0.5 ? '#4caf50' : hp / maxHp > 0.25 ? '#ff9800' : '#f44336';
        selectionHudHpFill.style.width = Math.min(100, Math.max(0, (hpRatio + shieldRatio) * 100)) + '%';
        selectionHudHpFill.style.background = shieldRatio > 0
            ? 'linear-gradient(to right, ' + hpColor + ' ' + (hpRatio / (hpRatio + shieldRatio) * 100) + '%, #66bbff ' + (hpRatio / (hpRatio + shieldRatio) * 100) + '%)'
            : hpColor;
        const hpBonus = commander ? Math.round(unit.config.hp * (commander.hpBonusPct || 0)) : 0;
        selectionHudHpText.textContent = '❤ ' + (sharedHealth ? '共享 ' : '') + Math.round(hp) + '/' + maxHp
            + (!sharedHealth && hpBonus > 0 ? ' (+' + hpBonus + ')' : '')
            + (shield > 0 ? (sharedHealth ? '  本旅🛡' : '  +🛡') + Math.round(shield) : '');

        const attackDelta = attack - unit.config.attack;
        const mpText = '⚡ ' + unit.remainingMP
            + (hoverMoveCost > 0 ? '(-' + hoverMoveCost + ')' : '') + '/' + (unit.getEffectiveSpeed?.() ?? unit.config.speed);
        selectionHudStats.replaceChildren(
            _textSpan('⚔ ' + attack + (attackDelta ? ' (' + (attackDelta > 0 ? '+' : '') + attackDelta + ')' : ''), attackDelta > 0 ? '#ffe875' : '#ffdf70'),
            _textSpan('🛡 ' + defense + '%（防空 ' + Math.round(_calcAADefense(tile, unit) * 100) + '%）', defense > 0 ? '#9be5df' : defense < 0 ? '#ff8f96' : '#b3b3b3'),
            _textSpan(mpText, '#87d5ff'),
            _textSpan('📡 ' + rangeLabel, '#f4a8d4')
        );
    } else {
        _setHudTitle('');
        selectionHudHp.hidden = true;
        selectionHudStats.replaceChildren();
    }

    // 城防 HP：仿部队血条的第二条血条，位于驻军血条（如有）之上纵向堆叠，宽度由 CSS 固定（min(220px, 64vw)）。
    // 颜色对齐地块上的城市HP六边形框（石黄→焦褐），与部队绿/橙/红血条显著区分。
    const showCityHp = (tile.isCity || tile.isUrban) && tile.maxHp > 0;
    selectionHudCityHp.hidden = !showCityHp;
    if (showCityHp) {
        const cityHpRatio = Math.max(0, Math.min(1, cityHp / tile.maxHp));
        const burn = 1 - cityHpRatio;
        selectionHudCityHpFill.style.width = (cityHpRatio * 100) + '%';
        selectionHudCityHpFill.style.background = `rgb(${Math.round(180 - burn * 100)},${Math.round(158 - burn * 108)},${Math.round(120 - burn * 90)})`;
        selectionHudCityHpText.textContent = '🏰 ' + cityHp + '/' + tile.maxHp;
    }

    // 空地块只需展示地形等效果队列，不应额外包一层半透明单位信息卡；有城防血条时保留面板底板。
    selectionHudEl.classList.toggle('is-effects-only', !unit && effects.length > 0 && !showCityHp);
    selectionHudEl.classList.toggle('visible', !!unit || effects.length > 0);
    _renderEffectQueue(effects, selectionKey);
}

// 计算该地块的防空层数（0~2，与 Unit.js 防空逻辑一致：友军AA单位2格内 + 己方高射机枪）
function _calcAADefense(tile, unit) {
    if (!gameState.tileMap) return 0;
    return getAntiAirReduction(tile, null, gameState.tileMap, { state: gameState });
}

function _textSpan(text, color) {
    const span = document.createElement('span');
    span.textContent = text;
    span.style.color = color;
    return span;
}

function _clearDetailCloseTimer() {
    if (_detailCloseTimer) window.clearTimeout(_detailCloseTimer);
    _detailCloseTimer = null;
}

function _positionBoardDetail(source) {
    if (!boardDetailPopover) return;
    boardDetailPopover.classList.remove('from-left', 'from-right', 'from-hud');
    boardDetailPopover.style.removeProperty('top');
    boardDetailPopover.style.removeProperty('right');
    boardDetailPopover.style.removeProperty('bottom');
    boardDetailPopover.style.removeProperty('left');
    if (source === 'action') {
        boardDetailPopover.classList.add('from-right');
        boardDetailPopover.style.right = '64px';
        boardDetailPopover.style.bottom = '14px';
    } else if (source === 'passive') {
        boardDetailPopover.classList.add('from-left');
        boardDetailPopover.style.left = '14px';
        boardDetailPopover.style.bottom = '64px';
    } else {
        boardDetailPopover.classList.add('from-hud');
        boardDetailPopover.style.left = '14px';
        boardDetailPopover.style.top = Math.min(selectionHudEl.offsetTop + selectionHudEl.offsetHeight + 8, 160) + 'px';
    }
}

function _openBoardDetail(item, source, pinned = false) {
    if (!boardDetailPopover || !item) return;
    _clearDetailCloseTimer();
    _boardDetailState = { key: item.key, source, pinned, item };
    boardDetailPopover.style.setProperty('--detail-color', item.color || '#8fcfff');
    boardDetailPopover.dataset.kind = item.kind || '';
    boardDetailPopover.dataset.active = item.active === true ? 'true' : item.active === false ? 'false' : '';
    boardDetailKicker.textContent = item.kicker || (item.kind === 'passive' ? '被动技能' : item.kind === 'effect' ? '效果' : '主动技能');
    if (item.flagBadge) boardDetailTitle.replaceChildren(_createAbilityIcon(item, 'board-detail-flag'), document.createTextNode(item.label));
    else boardDetailTitle.textContent = (item.icon ? item.icon + ' ' : '') + item.label;
    boardDetailDesc.textContent = item.desc || '';
    boardDetailDesc.classList.toggle('is-shielded', !!item._isShielded);
    boardDetailStatus.textContent = item.status || '';
    _positionBoardDetail(source);
    boardDetailPopover.classList.add('visible');
    boardDetailPopover.setAttribute('aria-hidden', 'false');
}

function _closeBoardDetail() {
    _clearDetailCloseTimer();
    _boardDetailState = null;
    if (!boardDetailPopover) return;
    boardDetailPopover.classList.remove('visible');
    boardDetailPopover.setAttribute('aria-hidden', 'true');
}

function _scheduleBoardDetailClose() {
    if (_boardDetailState?.pinned) return;
    _clearDetailCloseTimer();
    _detailCloseTimer = window.setTimeout(() => {
        if (!_boardDetailState?.pinned) _closeBoardDetail();
    }, 140);
}

function _previewBoardDetail(item, source) {
    if (_boardDetailState?.pinned) return;
    _openBoardDetail(item, source, false);
}

function _toggleBoardDetail(item, source) {
    if (_boardDetailState?.pinned && _boardDetailState.key === item.key) {
        _closeBoardDetail();
        return;
    }
    _openBoardDetail(item, source, true);
}

export function showSelectionHudForTile(tile) {
    // 所有单位信息均由棋盘 HUD 呈现。
    setInspectionTarget(tile || null);
    _syncSelectionHud(tile || null);
    syncBoardActionBar();
}

function hideSelectionHud() {
    setInspectionTarget(null);
    _syncSelectionHud(null);
    _renderBoardActionQueue(_collectBoardActions(null, null));
    _renderPassiveQueue([]);
    _closeBoardDetail();
}

// 收到对手操作时，state 只恢复本地观察目标；HUD 由输入层重新绘制，避免状态层反向依赖 DOM。
on('client:inspectionRestored', (tile) => {
    if (!tile) {
        hideSelectionHud();
        return;
    }

    // 快照恢复会重建 Tile / Unit 实例并主动清掉旧实例计算出的范围。若恢复后
    // 仍轮到本地玩家、观察目标仍是可行动的己方单位，则基于新实例完整重算，
    // 避免“点中单位后范围一闪即逝”以及随后无法继续操作。
    const unit = tile.unit;
    if (_isLocalActionUnit(unit) && unit.canAct && !unit.isNewRecruit) {
        gameState.selectedTile = tile;
        gameState.selectedUnit = unit;
        refreshSelectedUnitRanges(true);
        gameState.selectionTime = performance.now();
    }
    syncBoardActionBar();
});
// ==== 像素 → 地块 =====================
function getTileAtPixel(px, py) {
    let result = null;
    const airTargeting = AIR_TARGETING_CARD_IDS.has(gameState.cardTargeting?.cardId);
    let minDistSq = airTargeting ? Infinity : HEX_SIZE * HEX_SIZE;
    for (const tile of gameState.tiles) {
        if (airTargeting && (!isPlayableBoardTile(tile) || !isPointInBoardHex(px, py, tile, HEX_SIZE))) continue;
        const dx = px - tile.x;
        const dy = py - tile.y;
        const distSq = dx * dx + dy * dy;
        if (distSq < minDistSq) {
            minDistSq = distSq;
            result = tile;
        }
    }
    // Visual fillers and outside corners cannot receive a move.
    if (result && !isPointInBoardHex(px, py, result, HEX_SIZE)) return null;
    return result;
}

// ==== 鼠标输入 =====================
function _bindDetailQueue(containerId, queue, source, itemForKey, keyAttribute = 'abilityKey', onActivate = null) {
    const container = document.getElementById(containerId);
    if (!container || container._detailBound) return;
    container._detailBound = true;

    const getButton = (target) => {
        if (!(target instanceof HTMLElement)) return null;
        const button = target.closest('button');
        return button && container.contains(button) ? button : null;
    };
    const getItem = (button) => {
        if (!button) return null;
        const key = button.dataset[keyAttribute];
        return key ? itemForKey(key) : null;
    };

    container.addEventListener('pointerover', (e) => {
        const item = getItem(getButton(e.target));
        if (item) _previewBoardDetail(item, source);
    });
    container.addEventListener('pointerout', (e) => {
        const button = getButton(e.target);
        if (!button) return;
        const next = getButton(e.relatedTarget);
        if (next === button) return;
        _scheduleBoardDetailClose();
    });
    container.addEventListener('focusin', (e) => {
        const item = getItem(getButton(e.target));
        if (item) _previewBoardDetail(item, source);
    });
    container.addEventListener('focusout', () => _scheduleBoardDetailClose());
    container.addEventListener('click', (e) => {
        const button = getButton(e.target);
        const item = getItem(button);
        if (!item) return;
        e.preventDefault();
        e.stopPropagation();
        if (onActivate) {
            onActivate(item);
            return;
        }
        _toggleBoardDetail(item, source);
    });
}

function _bindBoardAbilityControls() {
    _bindDetailQueue(
        'canvasActionButtons',
        boardActionQueue,
        'action',
        key => {
            const action = boardActionQueue.get(key);
            return action ? _describeBoardAction(action) : null;
        },
        'boardActionKey',
        item => {
            const action = item.action;
            if (!action?.canUse) return;
            // 战役/教程输入白名单校验
            if (action.kind !== 'toggleAirView' && gameState.tutorialMode && gameState.tutorialStep) {
                if (gameState.campaignMode && !isMechanicEnabled(gameState, 'commanderSkills')) { notifyRule('本关尚未开放将领主动技', 'info'); return; }
                if (gameState.campaignMode && !campaignValidateAction(action.key)) return;
            }
            _activateBoardAction(action);
            _closeBoardDetail();
        }
    );
    _bindDetailQueue('canvasPassiveButtons', boardPassiveQueue, 'passive', key => boardPassiveQueue.get(key));
    _bindDetailQueue('selectionEffectButtons', boardEffectQueue, 'effect', key => boardEffectQueue.get(key));

    if (!boardDetailPopover || boardDetailPopover._bound) return;
    boardDetailPopover._bound = true;
    boardDetailPopover.addEventListener('pointerenter', _clearDetailCloseTimer);
    boardDetailPopover.addEventListener('pointerleave', _scheduleBoardDetailClose);
    document.getElementById('boardDetailClose')?.addEventListener('click', () => _closeBoardDetail());
}

let _inputInitialized = false;
// ===== 移动+攻击连招（预演目标点击后一口气执行） =====================
// 左键点中预演目标 C：立即执行 moveUnit(A→B)，把攻击段挂到移动动画结束后
// 开火；期间任何新的棋盘点击都会取消未开火的攻击段（新指令覆盖旧指令）。
let _pendingChainTimer = null;

export function cancelPendingChainAttack() {
    if (_pendingChainTimer !== null) {
        clearTimeout(_pendingChainTimer);
        _pendingChainTimer = null;
    }
    gameState.pendingChainAttack = null;
}

function _firePendingChainAttack(pending) {
    const { unit, viaTile, targetUnit, targetTile: plannedTile } = pending;
    // 下半场重验证：回合/存活/站位/攻击合法性任一失效则静默放弃
    if (!_isLocalActionTurn() || gameState._campaignInputLock || unit.camp !== gameState.currentCamp) return;
    if (unit.hp <= 0 || !unit.canAct || unit.tile !== viaTile) return;
    const targetTile = targetUnit?.tile || plannedTile;
    if (targetUnit ? (targetUnit.hp <= 0 || targetTile.unit !== targetUnit)
        : !isSiegeableCityTile(unit, targetTile, gameState)) return;
    if (!getAttackableTiles(unit).includes(targetTile)) return;
    if (targetUnit) attackUnit(unit, targetUnit);
    else attackCityTile(unit, targetTile);
    // 与手动攻击分支一致的选中善后；玩家若已改选其他对象则不打扰
    if (gameState.selectedUnit !== unit) return;
    if (unit.canAct) {
        gameState.selectedTile = unit.tile;
        showSelectionHudForTile(unit.tile);
    } else {
        clearselection();
        gameState.selectedTile = targetTile;
        showSelectionHudForTile(targetTile);
    }
}

function _beginChainAttack(attacker, viaTile, targetTile) {
    cancelPendingChainAttack();
    const fromTile = attacker.tile;
    const targetUnit = targetTile.unit;
    moveUnit(attacker, viaTile);
    if (attacker.tile === fromTile) return false;         // 移动被拒绝（非法/状态变化）
    if (attacker.tile !== viaTile) return true;           // 移动到了别处（不应发生），放弃攻击段
    if (attacker.hp <= 0 || !attacker.canAct) return true; // 地雷阵亡/状态剥夺 → 只移动
    return _queueAttackOnArrival(attacker,viaTile,targetTile,targetUnit);
}

function _queueAttackOnArrival(attacker,viaTile,targetTile,targetUnit=targetTile.unit) {
    const arriveAt = (attacker.movePathStart || 0) + (attacker.movePathDuration || 0);
    const delayMs = Math.max(0, arriveAt - performance.now()) + 30;
    const pending = { unit: attacker, viaTile, targetTile, targetUnit };
    gameState.pendingChainAttack = pending;
    _pendingChainTimer = setTimeout(() => {
        _pendingChainTimer = null;
        if (gameState.pendingChainAttack !== pending) return;
        gameState.pendingChainAttack = null;
        _firePendingChainAttack(pending);
    }, delayMs);
    return true;
}

// A tap or click orders a unit, a drag moves the camera. The capture-phase
// click filter prevents a drag or a pinch from ever issuing a board order.
let _cameraControlsBound = false;
function bindCameraControls(toCanvas, hover) {
    if (_cameraControlsBound) return;
    _cameraControlsBound = true;
    canvas.style.touchAction = 'none';
    let gesture = null;
    let suppressClick = false;
    const activeCamera = () => !gameState._campaignInputLock && getBoardCamera(gameState);
    const clearHover = () => {
        gameState.hoveredTile = null;
        canvas.style.cursor = 'grabbing';
    };

    canvas.addEventListener('wheel', e => {
        const camera = activeCamera();
        if (!camera || e.ctrlKey || e.metaKey || !e.deltaY) return;
        e.preventDefault();
        if (gesture) return;
        const { x, y } = toCanvas(e);
        const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? canvas.clientHeight : 1;
        camera.zoomAt(x, y, Math.exp(Math.max(-3, Math.min(3, -e.deltaY * unit * 0.0016))));
        hover(e);
    }, { passive: false });

    const sample = e => ({ ...toCanvas(e), cx: e.clientX, cy: e.clientY });
    const pair = points => {
        const [a, b] = points.values();
        return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, distance: Math.hypot(a.x-b.x,a.y-b.y) };
    };
    canvas.addEventListener('pointerdown', e => {
        if (e.button !== 0 && !(e.button === 1 && e.pointerType === 'mouse')) return;
        const camera = activeCamera();
        if (!camera) return;
        const point = sample(e);
        if (gesture) {
            if (gesture.camera !== camera || gesture.type !== 'touch' || e.pointerType !== 'touch'
                || gesture.points.size !== 1) return;
            gesture.points.set(e.pointerId, point);
            gesture.dragged = suppressClick = true;
            clearHover();
        } else {
            if (!e.isPrimary && e.pointerType !== 'touch') return;
            suppressClick = e.button !== 0;
            gesture = { camera, turn: gameState.turnCounter, type: e.pointerType,
                origin: point, points: new Map([[e.pointerId, point]]), dragged: suppressClick };
            // A finger can inspect the aim until release; drag/pinch still cancels it.
            if (e.pointerType === 'touch' && (gameState.cardTargeting || gameState.selectedUnit)) hover(e);
        }
        if (e.button === 1) e.preventDefault();
        canvas.setPointerCapture?.(e.pointerId);
    });

    function cancelGesture(e) {
        if (!gesture || (e.pointerId != null && !gesture.points.has(e.pointerId))) return;
        suppressClick = true;
        gesture = null;
        gameState.hoveredTile = null;
        canvas.style.cursor = 'default';
    }

    function trackGesture(e) {
        if (!gesture?.points.has(e.pointerId)) return;
        if (gesture.camera !== activeCamera()) return cancelGesture(e);
        const { camera, points, origin } = gesture;
        const point = sample(e);
        if (!gesture.dragged && Math.hypot(point.cx-origin.cx, point.cy-origin.cy) < 5) return;
        gesture.dragged = suppressClick = true;
        clearHover();
        if (points.size === 2) {
            const before = pair(points);
            points.set(e.pointerId, point);
            const after = pair(points);
            camera.dragBy(after.x-before.x, after.y-before.y);
            if (before.distance > 1 && after.distance > 1) {
                camera.zoomAt(after.x, after.y, after.distance/before.distance);
            }
        } else {
            const last = points.get(e.pointerId);
            camera.dragBy(point.x-last.x, point.y-last.y);
            points.set(e.pointerId, point);
        }
    }
    canvas.addEventListener('pointermove', trackGesture);
    canvas.addEventListener('pointerup', e => {
        if (!gesture?.points.has(e.pointerId)) return;
        const turnChanged = gesture.turn !== gameState.turnCounter;
        trackGesture(e);
        if (!gesture || !gesture.points.delete(e.pointerId)) return;
        if (turnChanged) suppressClick = true;
        if (!gesture.points.size) {
            gesture = null;
            if (e.pointerType === 'touch') gameState.hoveredTile = null;
            else if (suppressClick && activeCamera()) hover(e);
        }
    });
    canvas.addEventListener('pointercancel', cancelGesture);
    canvas.addEventListener('lostpointercapture', cancelGesture);
    window.addEventListener('blur', cancelGesture);
    canvas.addEventListener('mousemove', e => {
        if (!gesture && activeCamera()) hover(e);
    });
    canvas.addEventListener('click', e => {
        if (suppressClick || gameState._campaignInputLock) {
            suppressClick = false;
            e.preventDefault();
            e.stopImmediatePropagation();
        }
    }, true);
}

export function rebindInputEvents() { _inputInitialized = false; initInput(); }
export function initInput() {
    if (_inputInitialized) return;
    _inputInitialized = true;
    _bindBoardAbilityControls();
    function toCanvas(e) {
        const rect = canvas.getBoundingClientRect();
        const x = (e.clientX - rect.left) * (LOGICAL_W / rect.width);
        const y = (e.clientY - rect.top) * (LOGICAL_H / rect.height);
        return { x: x - screenShake.x, y: y - screenShake.y };
    }
    function toLogical(e) {
        const point = toCanvas(e);
        return getBoardCamera(gameState)?.unproject(point.x, point.y) || point;
    }

    // 对策卡手牌独立画布交互
    if (cardCanvas) {
        cardCanvas.addEventListener('mousemove', (e) => {
            if (gameState.gameOver) return;
            const rect = cardCanvas.getBoundingClientRect();
            const cx = e.clientX - rect.left, cy = e.clientY - rect.top;
            const W = cardCanvas.clientWidth, H = cardCanvas.clientHeight;
            const myCamp2 = _getMyCampInput();
            if (!myCamp2) return;
            const ck = _campKeyInput(myCamp2);
            const hand2 = gameState.playerHands[ck] || [];
            const n2 = hand2.length;
            if (n2 === 0) return;
            const cardW2 = 90, cardH2 = 130, peekW2 = 72;
            const cxBase2 = 8;
            const cyBase2 = H - 120;

            // search from top card (highest index) downward
            let found = -1;
            for (let i = n2 - 1; i >= 0; i--) {
                if(getOrbitalCardGrantPose(gameState,ck,i,hand2[i])?.hidden)continue;
                const bx = cxBase2 + (n2 - 1 - i) * peekW2;
                const by = cyBase2;
                if (cx >= bx && cx <= bx + cardW2 && cy >= by && cy <= by + cardH2) {
                    found = i; break;
                }
            }
            setCardHoveredIndex(found);
            if (found >= 0) {
                const cardEntry = hand2[found];
                if (!cardEntry) { if (_boardDetailState?.key?.startsWith('card:')) _closeBoardDetail(); return; }
                const cardId = typeof cardEntry === 'object' ? cardEntry.id : cardEntry;
                const cfg = TACTICAL_CARD_CONFIG[cardId] || COLONEL_CARDS[cardId];
                if (cfg) {
                    const usesLeft = CARD_SYSTEM_CONFIG.maxUsesPerTurn - (gameState.playerUsesThisTurn?.[ck] || 0);
                    const rawDesc = cfg.desc || '';
                    const cleanDesc = rawDesc.replace(/^【[^】]+】\s*\n?/, '');
                    _openBoardDetail({
                        key: 'card:' + cardId,
                        icon: cfg.icon || '🃏',
                        label: cfg.name,
                        desc: cleanDesc,
                        kicker: '对策卡',
                        status: usesLeft > 0 ? '可用' : '使用次数已达到上限',
                        active: true,
                        color: COLONEL_CARDS[cardId] ? '#94cdf8' : '#b8d4e8'
                    }, 'passive', false);
                }
            } else {
                if (_boardDetailState?.key?.startsWith('card:')) _closeBoardDetail();
            }
        });
        cardCanvas.addEventListener('mouseleave', () => {
            setCardHoveredIndex(-1);
            if (_boardDetailState?.key?.startsWith('card:')) _closeBoardDetail();
        });
        cardCanvas.addEventListener('click', (e) => {
            if (gameState.gameOver) return;
            // 战役输入白名单校验
            if (gameState.tutorialMode && gameState.tutorialStep && gameState.campaignMode) {
                const rect = cardCanvas.getBoundingClientRect();
                const cx = e.clientX - rect.left, cy = e.clientY - rect.top;
                const W = cardCanvas.clientWidth, H = cardCanvas.clientHeight;
                const myCamp2 = _getMyCampInput();
                if (myCamp2) {
                    const ck = _campKeyInput(myCamp2);
                    const hand2 = gameState.playerHands[ck] || [];
                    for (let i = hand2.length - 1; i >= 0; i--) {
                        const cardEntry = hand2[i];
                        if(getOrbitalCardGrantPose(gameState,ck,i,cardEntry)?.hidden)continue;
                        const cardId = typeof cardEntry === 'object' ? cardEntry.id : cardEntry;
                        const cardW = 90, cardH = 130, peekW = 72;
                        const bx = 8 + (hand2.length - 1 - i) * peekW;
                        const by = H - 120;
                        if (cx >= bx && cx <= bx + cardW && cy >= by && cy <= by + cardH) {
                            if (!isMechanicEnabled(gameState, 'tacticalCards')) { notifyRule('本关尚未开放对策卡', 'info'); return; }
                            if (!campaignValidateCardClick(cardId)) return;
                            break;
                        }
                    }
                }
            }
            _handleCardCanvasClick(e);
        });
    }

    canvas.addEventListener('click', (e) => {
        if (gameState.gameOver) return;
        const { x: clickX, y: clickY } = toLogical(e);

        const clickedTile = getTileAtPixel(clickX, clickY);

        // 战役输入白名单校验
        if (gameState.tutorialMode && gameState.tutorialStep && gameState.campaignMode) {
            if (!campaignValidateCanvasClick(clickedTile)) return;
        }
        // View-only clicks resolve before every queued attack, card, royal
        // order and city action. Only a stable local inspection target is set.
        if (!_isLocalActionTurn()) {
            const tile = clickedTile === gameState.selectedTile ? null : clickedTile;
            gameState.airViewActive = false;
            clearselection();
            gameState.selectedTile = tile;
            if (tile) showSelectionHudForTile(tile);
            else hideSelectionHud();
            return;
        }
        // 新的己方棋盘点击覆盖尚未开火的连招攻击段
        cancelPendingChainAttack();
        if (!clickedTile) {
            if (gameState.cardTargeting) { cancelCardTargeting(); return; }
            if (gameState.cardStackExpanded) { gameState.cardStackExpanded = false; return; }
            gameState.airViewActive = false;
            clearselection();
            hideSelectionHud();
            return;
        }

        // 对策卡选择目标模式
        if (gameState.cardTargeting) {
            const ct = gameState.cardTargeting;
            const myCamp = _getMyCampInput();
            const targetingPreview = _getInputTargetingPreview(ct, myCamp);
            if (ct.cardId === 'campaign_skill') {
                if (isResolvedTargetingCandidate(targetingPreview, clickedTile)) gameState._campaignCombat?.skill?.cast(clickedTile);
                return;
            }
            // E4 空运第二段：直接执行空运（不取消，_executeAirliftDest 内部会清理）
            if (ct.cardId === 'airlift_dest') {
                if (!isResolvedTargetingCandidate(targetingPreview, clickedTile)) return;
                executeTacticalCard('airlift_dest', clickedTile);
                return;
            }
            // 天眼无人机部署：跳过 cfg 检查（非真实卡牌）
            if (ct.cardId === 'drone_deploy') {
                const tianyanUnit = gameState.tiles.reduce((f, t) => f || (t.unit && t.unit.commander === 'tianyan' && !areCommanderMechanicsSuppressed(t.unit) && _sameCampInput(t.unit.camp, myCamp) && t.unit.hp > 0 ? t.unit : null), null);
                if (!tianyanUnit) { notifyRule('天眼已阵亡', 'error'); cancelCardTargeting(); return; }
                if (!isResolvedTargetingCandidate(targetingPreview, clickedTile)) return;
                const drone = executeDroneDeploy(tianyanUnit, clickedTile);
                if (drone) {
                    gameState.cardTargeting = null;
                    hideTargetingBanner();
                }
                return;
            }
            // 无人机自爆
            if (ct.cardId === 'culture_strike') {
                const unit = _findUnitById(ct.unitId);
                if (!unit || !isResolvedTargetingCandidate(targetingPreview, clickedTile)) return;
                if (executeCultureStrike(unit, clickedTile)) {
                    gameState.cardTargeting = null;
                    hideTargetingBanner();
                    showSelectionHudForTile(unit.hp > 0 ? unit.tile : clickedTile);
                } else {
                    notifyRule('当前无法完成这次攻击', 'warn');
                }
                return;
            }
            if (ct.cardId === 'drone_suicide') {
                const drone = gameState.tiles.reduce((f, t) => f || (t.unit && t.unit.id === ct.droneId ? t.unit : null), null);
                if (!drone || !drone._isDrone) { notifyRule('无人机无效', 'error'); cancelCardTargeting(); return; }
                if (!isResolvedTargetingCandidate(targetingPreview, clickedTile)) return;
                if (executeDroneSuicide(drone, clickedTile)) {
                    gameState.cardTargeting = null;
                    hideTargetingBanner();
                }
                return;
            }
            if (ct.cardId === 'engineer_bunker') {
                const engineer = gameState.tiles.reduce((found, tile) => found || (tile.unit && tile.unit.id === ct.engineerUnitId ? tile.unit : null), null);
                if (!engineer || engineer.commander !== 'engineer') {
                    notifyRule('工程师无效，无法建造碉堡', 'error');
                    cancelCardTargeting();
                    return;
                }
                if (gameState.skirmishFog && !isTileVisible(clickedTile, myCamp, gameState)) {
                    notifyRule('目标不在视野范围内', 'error');
                    return;
                }
                if (!isResolvedTargetingCandidate(targetingPreview, clickedTile)) return;
                if (executeEngineerBunkerConstruction(engineer, clickedTile)) {
                    gameState.cardTargeting = null;
                    hideTargetingBanner();
                    showSelectionHudForTile(engineer.tile);
                }
                return;
            }
            if (['build_trench', 'build_flak', 'build_bunker', 'build_shore_battery'].includes(ct.cardId)) {
                if (!isResolvedTargetingCandidate(targetingPreview, clickedTile)) return;
                if (executeConstructionAt(ct.constructionKind, clickedTile)) {
                    gameState.cardTargeting = null;
                    hideTargetingBanner();
                    syncBoardActionBar();
                }
                return;
            }
            if (ct.cardId === 'field_repair') {
                const engineer = _findUnitById(ct.engineerUnitId);
                if (!engineer || !isResolvedTargetingCandidate(targetingPreview, clickedTile)) return;
                if (executeFieldRepair(engineer, clickedTile.unit)) {
                    gameState.cardTargeting = null;
                    hideTargetingBanner();
                    showSelectionHudForTile(engineer.tile);
                }
                return;
            }
            if (ct.cardId.startsWith('air_command_')) {
                const launcher = gameState.tileMap.get(`${ct.launcherQ},${ct.launcherR}`);
                if (!launcher || !isResolvedTargetingCandidate(targetingPreview, clickedTile)) return;
                if (executeAirCommand(ct.airKind, launcher, clickedTile)) {
                    gameState.cardTargeting = null;
                    hideTargetingBanner();
                    showSelectionHudForTile(launcher);
                }
                return;
            }
            const cfg = TACTICAL_CARD_CONFIG[ct.cardId] || COLONEL_CARDS[ct.cardId];
            if (!cfg) { cancelCardTargeting(); return; }
            if (isResolvedTargetingCandidate(targetingPreview, clickedTile)) {
                executeTacticalCard(ct.cardId, clickedTile, _cardFromX, _cardFromY);
            }
            return;
        }

        refreshSelectedUnitRanges();
        // 点选已选中单位/地块 → 取消选中（己方可操作单位有光圈倒放动画）
        if (gameState.selectedTile === clickedTile) {
            gameState.airViewActive = false;
            if (gameState.selectedUnit) deselectUnit(); else clearselection();
            hideSelectionHud();
            gameState.selectedTile = null;
            return;
        }

        if (gameState._royalOrder?.(gameState.selectedUnit, clickedTile.unit)) {
            clearselection();
            gameState.selectedTile = clickedTile;
            showSelectionHudForTile(clickedTile);
            return;
        }

        // Action: friendly unit selected, clicking a movable tile → move (hidden stealth occupiers trigger ambush inside _moveUnit)
        if (gameState.selectedUnit && gameState.movableTiles.includes(clickedTile)
            && (!clickedTile.unit || !isUnitVisibleToCamp(clickedTile.unit, gameState.selectedUnit.camp, gameState))) {
            moveUnit(gameState.selectedUnit, clickedTile);
            gameState.selectedTile = gameState.selectedUnit ? gameState.selectedUnit.tile : clickedTile;
            showSelectionHudForTile(gameState.selectedTile);
            return;
        }

        // Action: friendly unit selected, clicking an attackable tile → attack (unit, or an empty fortified city → siege)
        if (gameState.selectedUnit && gameState.attackableTiles.includes(clickedTile)) {
            const attacker = gameState.selectedUnit;
            if (attacker.movePath && attacker.movePathStart+attacker.movePathDuration>performance.now()) {
                _queueAttackOnArrival(attacker,attacker.tile,clickedTile);
                return;
            }
            if (clickedTile.unit) attackUnit(attacker, clickedTile.unit);
            else attackCityTile(attacker, clickedTile);
            // 百夫长乘胜：技能触发后 canAct 仍为 true，保持选中让玩家继续行动
            if (attacker.canAct) {
                gameState.selectedUnit = attacker;
                gameState.selectedTile = attacker.tile;
                showSelectionHudForTile(attacker.tile);
            } else {
                clearselection();
                gameState.selectedTile = clickedTile;
                showSelectionHudForTile(clickedTile);
            }
            return;
        }

        // Action: friendly unit selected, clicking a chained move+attack target
        // → 一口气执行：先移动到预演落点 B，动画走完自动对 C 开火
        if (gameState.selectedUnit && gameState.chainAttackTiles?.includes(clickedTile)
            && (clickedTile.unit ? isUnitVisibleToCamp(clickedTile.unit, gameState.selectedUnit.camp, gameState)
                : isSiegeableCityTile(gameState.selectedUnit, clickedTile, gameState))) {
            const attacker = gameState.selectedUnit;
            const viaTile = gameState.chainAttackPlans?.get(clickedTile);
            if (viaTile && _beginChainAttack(attacker, viaTile, clickedTile)) {
                gameState.selectedTile = gameState.selectedUnit ? gameState.selectedUnit.tile : clickedTile;
                showSelectionHudForTile(gameState.selectedTile);
                return;
            }
        }

        // Select: pick any tile
        gameState.airViewActive = false;
        clearselection();
        gameState.selectedTile = clickedTile;

        const isOwnUnit = clickedTile.unit && _isLocalActionCamp(clickedTile.unit.camp) && !clickedTile.unit.isNewRecruit;
        const ownActionable = isOwnUnit && clickedTile.unit.canAct;
        const ownEmptyCity = clickedTile.isCity && _isLocalActionCamp(clickedTile.camp) && !clickedTile.unit;
        const ownEmptyVillage = clickedTile.isVillage && _isLocalActionCamp(clickedTile.camp) && !clickedTile.unit;
        const ownEmptyPort = clickedTile.isPort && _isLocalActionCamp(clickedTile.camp) && !clickedTile.unit;
        const ownEmptyCoast = !clickedTile.isCity && !clickedTile.isVillage && !clickedTile.isPort
            && _isLocalActionCamp(clickedTile.camp) && !clickedTile.unit
            && isCoastalLandTile(clickedTile, gameState);

        if (isOwnUnit) {
            gameState.selectedUnit = clickedTile.unit;
            if (ownActionable) {
                refreshSelectedUnitRanges(true);
                // 碉堡等不可移动单位：若无攻击目标则直接标记为不可行动
                if (clickedTile.unit.type !== 'fr_heavy_cannon' && clickedTile.unit._royalBadge !== 'king'
                    && gameState.movableTiles.length === 0 && gameState.attackableTiles.length === 0) {
                    clickedTile.unit.canAct = false;
                    gameState.selectedUnit = null;
                    return;
                }
                gameState.selectionTime = performance.now();
            } else {
                gameState.movableTiles = [];
                gameState.attackableTiles = [];
            }
        } else if (ownEmptyCity || ownEmptyVillage || ownEmptyPort || ownEmptyCoast) {
            gameState.selectedCityTile = clickedTile;
            // 选中城市后刷新 commandPanel 的 data-camp，保证招募按钮色与当前阵营一致
            updateButtonColors();
        } else if (clickedTile.unit && isUnitVisibleToCamp(clickedTile.unit, getViewingCamp(), gameState)) {
            // 敌方/中立/不可行动单位：可选中查看 HUD 信息，不显示行动范围
            gameState.selectedUnit = clickedTile.unit;
        }

        updateRecruitButtonStates();
        updateRecruitCostDisplay();
        showSelectionHudForTile(clickedTile);
        const visibleClickedUnit = clickedTile.unit && isUnitVisibleToCamp(clickedTile.unit, getViewingCamp(), gameState)
            ? clickedTile.unit : null;
        emit('input:tileSelected', { tile: clickedTile, unit: visibleClickedUnit });
    });

    canvas.addEventListener('mouseleave', () => {
        gameState.hoveredTile = null;
        canvas.style.cursor = 'default';
    });

    // 对策卡交互已改为 canvas 渲染，不再使用 DOM 事件

    // 对策卡悬浮提示 — 从右侧边界滑出
    const cardTooltip = document.getElementById('cardTooltip');
    document.getElementById('tacticalCardArea').addEventListener('mouseover', (e) => {
        const cardEl = e.target.closest('.tactical-card');
        if (!cardEl || !cardTooltip) return;
        const desc = cardEl.dataset.cardDesc;
        if (!desc) return;
        cardTooltip.textContent = desc;
        cardTooltip.classList.add('visible');
    });
    document.getElementById('tacticalCardArea').addEventListener('mouseleave', () => {
        if (cardTooltip) cardTooltip.classList.remove('visible');
    });

    // 右键取消对策卡选择或关闭空军视图
    canvas.addEventListener('contextmenu', (e) => {
        if (gameState.cardTargeting) {
            e.preventDefault();
            cancelCardTargeting();
            return;
        }
        if (gameState.airViewActive) {
            e.preventDefault();
            gameState.airViewActive = false;
            syncBoardActionBar();
        }
    });

    function hoverBoard(e) {
        const { x: mouseX, y: mouseY } = toLogical(e);
        gameState.hoveredTile = getTileAtPixel(mouseX, mouseY);

        const hovered = gameState.hoveredTile;
        if (!_isLocalActionTurn()) {
            const visible = hovered?.unit && isUnitVisibleToCamp(hovered.unit, getViewingCamp(), gameState);
            canvas.style.cursor = visible ? 'pointer' : 'grab';
            return;
        }
        if (hovered) {
            if (gameState.cardTargeting) {
                const myCamp = _getMyCampInput();
                const preview = _getInputTargetingPreview(gameState.cardTargeting, myCamp);
                canvas.style.cursor = isResolvedTargetingCandidate(preview, hovered) ? 'crosshair' : 'not-allowed';
                return;
            }
            const visibleHoveredUnit = hovered.unit && isUnitVisibleToCamp(hovered.unit, getViewingCamp(), gameState)
                ? hovered.unit : null;
            const isOwnUnit = visibleHoveredUnit && _isLocalActionCamp(visibleHoveredUnit.camp) && !visibleHoveredUnit.isNewRecruit;
            const isOwnCity = hovered.isCity && _isLocalActionCamp(hovered.camp) && !visibleHoveredUnit && !gameState.selectedUnit;
            const isMovable = gameState.selectedUnit && gameState.movableTiles.includes(hovered)
                && (!hovered.unit || !isUnitVisibleToCamp(hovered.unit, gameState.selectedUnit.camp, gameState));
            const isAttackable = gameState.selectedUnit
                && (gameState.attackableTiles.includes(hovered) || gameState.chainAttackTiles?.includes(hovered))
                && (visibleHoveredUnit || ((hovered._campaignStructure || gameState._campaignCamera)
                    && isSiegeableCityTile(gameState.selectedUnit, hovered, gameState)));
            if (isOwnUnit || isOwnCity) canvas.style.cursor = 'pointer';
            else if (isMovable) canvas.style.cursor = 'move';
            else if (isAttackable) canvas.style.cursor = 'crosshair';
            else canvas.style.cursor = 'default';
        } else {
            canvas.style.cursor = 'default';
        }
    }
    bindCameraControls(toCanvas, hoverBoard);
}

// ==== 键盘快捷键 =====================
let _keyboardInitialized = false;
export function rebindKeyboardEvents() { _keyboardInitialized = false; initKeyboard(); }
export function initKeyboard() {
    if (_keyboardInitialized) return;
    _keyboardInitialized = true;
    document.addEventListener('keydown', (e) => {
        // 不拦截输入框的按键
        if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

        // ESC 取消对策卡选择
        if (e.key === 'Escape' && gameState.cardTargeting) {
            e.preventDefault();
            cancelCardTargeting();
            return;
        }

        if (e.key === 'Escape') {
            e.preventDefault();
            const hadAirView = !!gameState.airViewActive;
            gameState.airViewActive = false;
            if (gameState.selectedUnit) deselectUnit(); else clearselection();
            hideSelectionHud();
            gameState.selectedTile = null;
            if (hadAirView) syncBoardActionBar();
            return;
        }

        if (!gameState.gameOver && !gameState._replayMode) {
            if (e.key === 'e' || e.key === 'Enter') {
                e.preventDefault();
                if (_isLocalActionTurn()) endTurn();
                return;
            }

            const recruitmentOption = e.key === '7'
                ? getUniqueRecruitmentOption(gameState, gameState.currentCamp)
                : RECRUITMENT_OPTIONS.find(option => option.shortcut === e.key);
            if (recruitmentOption) {
                e.preventDefault();
                if (_isLocalActionTurn()) recruitUnit(recruitmentOption.type);
                return;
            }
        }
    });
}

// ==== 设置面板事件 =====================
let _settingsInitialized = false;
export function initSettingsPanel() {
    if (_settingsInitialized) return;
    _settingsInitialized = true;
    const settingsBtn = document.getElementById('settingsBtn');
    const settingsOverlay = document.getElementById('settingsOverlay');
    const settingsClose = document.getElementById('settingsClose');
    const factionBtn = document.getElementById('factionListBtn');
    const factionOverlay = document.getElementById('factionListOverlay');
    const factionClose = document.getElementById('factionListClose');
    const factionBody = document.getElementById('factionListBody');

    if (!settingsBtn || !settingsOverlay || !settingsClose) return;

    function renderFactionList() {
        if (!factionBody) return;
        const viewer = getViewingCampKey(gameState);
        factionBody.replaceChildren();
        for (const key of getFactionKeys(gameState)) {
            const faction = getFaction(gameState, key);
            if (!faction || faction.active === false) continue;
            const relation = getRelation(gameState, viewer, key);
            const meta = RELATION_META[relation] || RELATION_META.unknown;
            const row = document.createElement('div');
            row.className = 'faction-list-row';
            const flagMain = getFlagColors(faction.color).main;
            row.style.setProperty('--flag-main', flagMain);
            row.style.setProperty('--relation-color', meta.color);
            const flag = document.createElement('span'); flag.className = 'faction-list-flag';
            if (faction.flagUrl) {
                const image = document.createElement('img');
                image.className = 'faction-list-flag-image';
                image.src = faction.flagUrl;
                image.alt = faction.flagAlt || `${faction.name}旗帜`;
                flag.appendChild(image);
            } else if (faction.flag) {
                const emblem = document.createElement('span');
                emblem.className = 'faction-list-flag-emblem';
                emblem.textContent = faction.flag;
                flag.appendChild(emblem);
            }
            const copy = document.createElement('div');
            const name = document.createElement('div'); name.className = 'faction-list-name'; name.textContent = faction.name;
            copy.appendChild(name);
            if (faction.note && !faction.neutralThemeId) {
                const detail = document.createElement('div');
                detail.className = 'faction-list-meta';
                detail.textContent = faction.note;
                copy.appendChild(detail);
            }
            const badge = document.createElement('span'); badge.className = 'faction-list-relation'; badge.textContent = `${meta.emoji} ${meta.label}`;
            row.append(flag, copy, badge); factionBody.appendChild(row);
        }
    }
    const closeFactionList = () => { factionOverlay?.classList.remove('show'); factionOverlay?.setAttribute('aria-hidden', 'true'); };
    factionBtn?.addEventListener('click', () => { renderFactionList(); factionOverlay?.classList.add('show'); factionOverlay?.setAttribute('aria-hidden', 'false'); });
    factionClose?.addEventListener('click', closeFactionList);
    factionOverlay?.addEventListener('click', event => { if (event.target === factionOverlay) closeFactionList(); });
    on('campaign:mechanicsChanged', () => { if (factionOverlay?.classList.contains('show')) renderFactionList(); });
    on('match:diplomacyChanged', () => { if (factionOverlay?.classList.contains('show')) renderFactionList(); });

    const speedBtns = document.querySelectorAll('.speed-btn');
    const exitBtn = document.getElementById('settingsExit');
    const showGrid = document.getElementById('showGrid');
    const settingsMute = document.getElementById('settingsMute');
    const volumeSliders = ['musicVolume', 'effectsVolume'].map(key => [key, document.getElementById(key)]);

    function notifyRendererSettingsChanged(changed) {
        window.dispatchEvent(new CustomEvent('battlefield-renderer-settings-changed', {
            detail: { changed, settings: { ...settings } }
        }));
    }

    function updateSpeedBtns() {
        speedBtns.forEach(b => {
            b.classList.toggle('active', Math.abs(parseFloat(b.dataset.speed) - settings.animationSpeed) < 0.01);
        });
    }

    settingsBtn.addEventListener('click', () => {
        settingsOverlay.classList.add('show');
        updateSpeedBtns();
        document.getElementById('screenShake').checked = settings.screenShake;
        settingsMute.checked = !settings.soundEnabled;
        for (const [key, slider] of volumeSliders) {
            slider.value = Math.round(settings[key] * 100);
        }
        if (showGrid) showGrid.checked = settings.showGrid !== false;
        // 单人模式显示退出按钮
        exitBtn.style.display = isNetworkGame() ? 'none' : '';
    });

    settingsClose.addEventListener('click', () => {
        settingsOverlay.classList.remove('show');
    });

    settingsOverlay.addEventListener('click', (e) => {
        if (e.target === settingsOverlay) {
            settingsOverlay.classList.remove('show');
        }
    });

    speedBtns.forEach(b => {
        b.addEventListener('click', () => {
            settings.animationSpeed = parseFloat(b.dataset.speed);
            updateSpeedBtns();
            saveSettings();
        });
    });

    document.getElementById('screenShake').addEventListener('change', (e) => {
        settings.screenShake = e.target.checked;
        saveSettings();
    });

    showGrid?.addEventListener('change', event => {
        settings.showGrid = event.target.checked;
        saveSettings();
        notifyRendererSettingsChanged('showGrid');
    });

    on('audio:muteChanged', muted => { settingsMute.checked = muted; });
    settingsMute.addEventListener('change', () => {
        setMuted(settingsMute.checked);
        saveSettings();
    });

    for (const [key, slider] of volumeSliders) {
        slider.addEventListener('input', () => {
            settings[key] = slider.valueAsNumber / 100;
            updateAudioVolumes();
            saveSettings();
        });
    }

    exitBtn.addEventListener('click', () => {
        settingsOverlay.classList.remove('show');
        if (gameState.campaignId === 'iris-blood' && gameState.campaignMode) {
            emit('campaign:returnToAtlas');
        } else {
            window.location.reload();
        }
    });

    const choiceOverlay = document.getElementById('weatherChoiceOverlay');
    const choiceCancel = document.getElementById('choiceModalCancel');
    if (choiceCancel && !choiceCancel._bound) {
        choiceCancel._bound = true;
        choiceCancel.addEventListener('click', _closeChoiceModal);
    }
    if (choiceOverlay && !choiceOverlay._dismissBound) {
        choiceOverlay._dismissBound = true;
        choiceOverlay.addEventListener('click', event => {
            if (event.target === choiceOverlay) _closeChoiceModal();
        });
    }
}

function _closeChoiceModal() {
    const overlay = document.getElementById('weatherChoiceOverlay');
    if (!overlay) return;
    overlay.classList.remove('show');
    overlay.setAttribute('aria-hidden', 'true');
    overlay._astrologerUnitId = null;
    overlay._specializationUnitId = null;
}

function _prepareChoiceModal(title, subtitle, wide = false) {
    const overlay = document.getElementById('weatherChoiceOverlay');
    const panel = overlay?.querySelector('.weather-choice-panel');
    const header = document.getElementById('choiceModalHeader');
    const subtitleElement = document.getElementById('choiceModalSubtitle');
    const grid = document.getElementById('choiceModalGrid');
    if (!overlay || !panel || !header || !subtitleElement || !grid) return null;
    header.textContent = title;
    subtitleElement.textContent = subtitle;
    grid.replaceChildren();
    panel.classList.toggle('is-wide', wide);
    overlay.classList.add('show');
    overlay.setAttribute('aria-hidden', 'false');
    return { overlay, grid };
}

function _showSpecializationChoice(unit) {
    if (!unit?.pendingSpecialization) return;
    const modal = _prepareChoiceModal('✦ 选择兵种专精', '', true);
    if (!modal) return;
    modal.overlay._specializationUnitId = unit.id;
    const icons = { infantry: '⚔️', cavalry: '🐎', archer: '💥', destroyer: '⚓', warship: '🚢' };
    for (const option of getSpecializationOptions(unit)) {
        const profile = resolveUnitRankProfile(unit.type, unit._rank, option.key);
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'weather-card specialization-card';
        const icon = document.createElement('span'); icon.className = 'wc-icon'; icon.textContent = icons[unit.type] || '✦';
        const name = document.createElement('span'); name.className = 'wc-name'; name.textContent = option.name;
        const stats = document.createElement('span'); stats.className = 'specialization-stats';
        const values = [
            ['HP', profile.hp, unit.config.hp], ['ATK', profile.attack, unit.config.attack],
            ['DEF', `${Math.round(profile.defense * 100)}%`, `${Math.round((unit.config.defense || 0) * 100)}%`],
            ['SPD', profile.speed, unit.config.speed], ['RNG', profile.range, unit.config.range]
        ];
        for (const [label, value, base] of values) {
            const stat = document.createElement('span');
            stat.className = 'specialization-stat' + (String(value) !== String(base) ? ' is-bonus' : '');
            stat.textContent = `${label} ${value}`;
            stats.appendChild(stat);
        }
        const passive = document.createElement('span'); passive.className = 'specialization-passive';
        // 临时套用候选键读取当前阶能力，展示完成后立即还原，不修改派生面板。
        const originalKey = unit.specializationKey;
        unit.specializationKey = option.key;
        const desc = typeof option.description === 'function' ? option.description(unit) : option.description;
        passive.textContent = desc;
        unit.specializationKey = originalKey;
        card.append(icon, name, stats, passive);
        card.addEventListener('click', () => _applySpecializationChoice(unit.id, option.key));
        modal.grid.appendChild(card);
    }
}

function _applySpecializationChoice(unitId, specializationKey) {
    const unit = _findUnitById(unitId);
    if (!unit || !_isLocalActionUnit(unit) || !unit.chooseSpecialization(specializationKey, true)) return;
    _closeChoiceModal();
    showSelectionHudForTile(unit.tile);
    updateUI();
    recordAuxiliaryAction('chooseSpecialization', {
        unitId: unit.id, type: unit.type, rank: unit._rank, specializationKey
    }, unit.camp);
    if (isNetworkGame()) sendAction('chooseSpecialization', serializeState(), {
        unitId: unit.id, type: unit.type, rank: unit._rank, specializationKey,
        floatTexts: drainPendingFloatTexts()
    });
}

function _showConstructionChoice() {
    const camp = gameState.currentCamp;
    const engineer = findConstructionEngineer(gameState, camp);
    const modal = _prepareChoiceModal(
        '🛠️ 战场建设',
        engineer ? '工兵指挥已生效：折扣价格已直接计入。' : '选择工事后，在地图上指定合法建造位置。',
        true
    );
    if (!modal) return;
    const campKey = _campKeyInput(camp);
    const gold = gameState.playerGold[campKey] || 0;
    const definitions = [
        { kind: 'trench', cardId: 'build_trench', icon: '🚧' },
        { kind: 'flak', cardId: 'build_flak', icon: '🔫' },
        { kind: 'bunker', cardId: 'build_bunker', icon: '🏰' },
        { kind: 'shoreBattery', cardId: 'build_shore_battery', icon: '🏯' }
    ];
    for (const definition of definitions) {
        const cost = constructionCost(definition.kind, engineer, null, gameState);
        const structurallyAvailable = resolveTargetingPreview(
            gameState,
            { cardId: definition.cardId, targeting: 'emptyTile' },
            { myCamp: camp, isTileVisible }
        ).candidateTiles.length > 0;
        const available = structurallyAvailable && gold >= cost;
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'weather-card specialization-card';
        card.disabled = !available;
        const icon = document.createElement('span'); icon.className = 'wc-icon'; icon.textContent = definition.icon;
        const name = document.createElement('span'); name.className = 'wc-name'; name.textContent = CONSTRUCTION_CONFIG[definition.kind].name;
        const costLabel = document.createElement('span'); costLabel.className = 'specialization-stat is-bonus'; costLabel.textContent = `费用 $${cost}`;
        const copy = getConstructionChoiceContent(definition.kind, { engineer: !!engineer });
        const effectEl = document.createElement('span'); effectEl.className = 'specialization-passive';
        effectEl.style.color = '#e3daf0';
        effectEl.textContent = copy.effect;
        const detail = document.createElement('span'); detail.className = 'specialization-passive';
        detail.textContent = available ? copy.placement : `${copy.placement}（${structurallyAvailable ? '金币不足' : '当前位置不可建造'}）`;
        card.append(icon, name, costLabel, effectEl, detail);
        card.addEventListener('click', () => {
            _closeChoiceModal();
            _beginBuildTargeting(
                definition.cardId,
                definition.kind,
                definition.kind === 'shoreBattery'
                    ? '请选择己方控制的临海空地'
                    : definition.kind === 'trench' || definition.kind === 'flak'
                        ? '请选择己方行政区地块，或己方部队当前所处地块'
                        : '请选择己方行政区空地，或己方部队6格内的非己方空地'
            );
        });
        modal.grid.appendChild(card);
    }
}

// 建设类选址统一入口：清空移动/攻击预览，进入目标选择态
function _beginBuildTargeting(cardId, constructionKind, bannerText) {
    gameState.airViewActive = false;
    gameState.selectedCityTile = null;
    gameState.movableTiles = [];
    gameState._fogSafeMovablePreview = null;
    gameState.attackableTiles = [];
    gameState.chainAttackTiles = [];
    gameState.chainAttackPlans = new Map();
    gameState.selectionTime = 0;
    showTargetingBanner(bannerText);
    gameState.cardTargeting = {
        cardId, targeting: 'emptyTile', handIndex: -1,
        constructionKind, startedAt: performance.now()
    };
    updateUI();
}

// 空军指令选择面板：显示可用空军指令供玩家选择。
function _showAirCommandChoice(launcherTile) {
    const modal = _prepareChoiceModal('✈ 空军', `当前最大航程 ${getAirCommandRange(launcherTile)} 格`, true);
    if (!modal) return;
    const visibleKinds = new Set(getVisibleAirCommandKinds(launcherTile, gameState));
    for (const [airKind, config] of Object.entries(AIR_COMMAND_CONFIG)) {
        if (!visibleKinds.has(airKind)) continue;
        if (airKind === 'recon' && (!gameState.skirmishFog || gameState.campaignMode)) continue;
        const availability = getAirCommandAvailability(airKind, launcherTile, gameState);
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'weather-card specialization-card';
        card.disabled = !availability.available;
        const icon = document.createElement('span'); icon.className = 'wc-icon'; icon.textContent = config.icon;
        const name = document.createElement('span'); name.className = 'wc-name'; name.textContent = config.name;
        const costLabel = document.createElement('span'); costLabel.className = 'specialization-stat is-bonus';
        costLabel.textContent = availability.available ? `费用 ${getAirCommandCost(airKind, launcherTile, gameState)}` : availability.reason;
        const detail = document.createElement('span'); detail.className = 'specialization-passive';
        detail.textContent = config.desc || '';
        const range = document.createElement('span'); range.className = 'specialization-stat';
        range.textContent = `航程${getAirCommandRange(launcherTile)}格${availability.cooldown > 0 ? ` 冷却${availability.cooldown}回合` : ''}`;
        card.append(icon, name, costLabel, detail, range);
        card.addEventListener('click', () => {
            _closeChoiceModal();
            if (!availability.available) return;
            // 保持已选地块不放，让✈按钮继续可见以便再次点击取消
            gameState.airViewActive = false;
            gameState.selectedUnit = null;
            gameState.selectedCityTile = null;
            gameState.movableTiles = [];
            gameState._fogSafeMovablePreview = null;
            gameState.attackableTiles = [];
            gameState.chainAttackTiles = [];
            gameState.chainAttackPlans = new Map();
            gameState.selectionTime = 0;
            showTargetingBanner(`请选择${config.name}目标`);
            gameState.cardTargeting = {
                cardId: `air_command_${airKind}`,
                targeting: config.targeting,
                handIndex: -1, airKind,
                launcherQ: launcherTile.q, launcherR: launcherTile.r,
                startedAt: performance.now()
            };
            updateUI();
        });
        modal.grid.appendChild(card);
    }
}

// E1 占星者：显示与专精共用的选择覆盖层。
function _showWeatherChoice(unit) {
    const modal = _prepareChoiceModal('🔮 星移 · 选择天气', '天气锁定2回合；自然天气循环将在锁定结束后继续。');
    if (!modal) return;
    modal.overlay._astrologerUnitId = unit ? unit.id : null;
    const choices = [
        ['clear', '☀️', '晴', '无特殊效果'], ['rain', '🌧️', '雨', '骑兵减速 步兵城防'],
        ['fog', '🌫️', '雾', '火炮受限 骑兵冲锋'], ['wind', '💨', '风', '炮击强化 步兵脆弱']
    ];
    for (const [weather, glyph, name, desc] of choices) {
        const card = document.createElement('button'); card.type = 'button'; card.className = 'weather-card';
        const icon = document.createElement('span'); icon.className = 'wc-icon'; icon.textContent = glyph;
        const title = document.createElement('span'); title.className = 'wc-name'; title.textContent = name;
        const detail = document.createElement('span'); detail.className = 'wc-desc'; detail.textContent = desc;
        card.append(icon, title, detail);
        card.addEventListener('click', () => _applyWeatherChoice(weather));
        modal.grid.appendChild(card);
    }
}

// E1 占星者：应用天气选择
function _applyWeatherChoice(chosenWeather) {
    const overlay = document.getElementById('weatherChoiceOverlay');
    if (!overlay) return;
    overlay.classList.remove('show');
    overlay.setAttribute('aria-hidden', 'true');
    // 通过 ID 重新查找 unit，防止网络同步后引用悬空
    let unit = null;
    if (overlay._astrologerUnitId != null) {
        for (const t of gameState.tiles) {
            if (t.unit && t.unit.id === overlay._astrologerUnitId) { unit = t.unit; break; }
        }
    }
    overlay._astrologerUnitId = null;
    if (!unit) return;

    // 锁定天气：不覆盖 lastWeather（让自然天气循环在锁定结束后干净恢复），设 resume 标记
    setWeatherWithRangeFeedback(gameState,chosenWeather);
    gameState._starlightResume = true;
    gameState.weatherLockUntil = getRoundIndex(gameState) + 2;
    updateAllFogOfWar(gameState);

    logMessage(`占星者【星移】：天气强制为${chosenWeather === 'clear' ? '晴' : chosenWeather === 'rain' ? '雨' : chosenWeather === 'fog' ? '雾' : '风'}，锁定2回合`);
    spawnAstrologerEffect(unit.tile.x, unit.tile.y);

    // 设置持续与冷却（duration=2→按钮显示「持续」，结束后进入冷却）
    const cmdCfg = getCommander(unit.commander);
    if (cmdCfg && cmdCfg.activeSkill) {
        unit.activeSkillDur = cmdCfg.activeSkill.duration;
        unit.activeSkillCD = cmdCfg.activeSkill.cooldown;
    }
    recalcAllFlankingMorale();
    // 强制刷新 HUD 天气显示 + 全图单位天气效果徽章
    _lastHudSignature = null;
    _lastHudSelectionKey = null;
    _lastEffectSignature = null;
    showSelectionHudForTile(unit.tile);
    updateUI();
    recordAuxiliaryAction('activateSkill', {
        unitId: unit.id,
        commanderId: unit.commander,
        skillId: 'weatherChoice',
        skillName: cmdCfg?.activeSkill?.name || null,
        weather: chosenWeather
    }, unit.camp);
    if (isNetworkGame()) sendAction('activateSkill', serializeState(), { unitId: unit.id, floatTexts: drainPendingFloatTexts() });
}
