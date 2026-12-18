import { setWeatherWithRangeFeedback } from './weatherRangeFeedback.js';
import { getStrafeMissingHpAttack } from '../rules/strafe.js';
import { presentBloodRageHpChange } from './bloodRageFeedback.js';
import { COMMANDER_WINDUP_MS, COMMANDER_PURSUIT_RELEASE_MS, COMMANDER_CONTACT_HOLD_MS, presentCommanderWindup, presentCommanderContact } from './commanderImpactFx.js';
import { hasIrisBloodline } from '../rules/irisBloodline.js';
import { damageCityWithFeedback } from './cityDamageFeedback.js';
import { presentCritRateChange } from './critRateFeedback.js';
import { presentAuraChanges } from './auraFeedback.js';
import { applyMovedTransportState } from './transportFeedback.js';
import { presentConcealmentTransitions } from './concealmentFeedback.js';
import { MAGIC_DAMAGE } from '../rules/damageTypes.js';
import { applyWatcherDefense, campaignBlocksAttack, campaignProtected, canTargetCampaignStructure, damageCampaignStructure, withCampaignCombatAction } from '../rules/campaignCombat.js';
import { UNIT_CONFIG, hexDistance, invalidateBoard, HEX_NEIGHBORS, TERRAIN_CONFIG, calcIncome, WEATHER_CYCLE, TACTICAL_CARD_CONFIG, CARD_SYSTEM_CONFIG, DECK_COMPOSITION, SKIRMISH_EXTRAS, VILLAGE_GOLD, applyNeutralEconomyRate, VILLAGE_MIN_DIST, HEX_SIZE, COLONEL_CARDS, COLONEL_CARD_GOLD, COMMANDER_REROLL_COST, getRound, getRoundIndex, getFactionCount } from './config.js';
import { allCommanders as COMMANDER_CONFIG } from '../commander/index.js';
import { applyIrisSecondAction, getIrisArtilleryCritBonus, getIrisArtilleryDefenseBonus, getIrisDrawBaseCost, getIrisAirDamageBonus, getIrisNavalMedalDefense, getIrisPurpleHeartDamage } from '../rules/irisBloodMedals.js';
import { getUnitBaseType, isStrongpointTarget, isBuildingUnit, isStaticBattleStructure, canUnitBeRecruitedAtSite, isUniqueCultureUnit, getAttackRangeCap, getMinimumAttackRange, getUniqueRecruitmentLimit, getUniqueRecruitmentStatus, countLivingUnitsOfType } from '../rules/units.js';
import {
    calculateCityStructureDamage,
    getCannonSiegeDamageBonus,
    getCityDefenseBonus,
    getCityMaxHp,
    getCityPoolTile,
    getCityRegenAmount,
    isCannonSiegeTargetTile,
    isCityDisabled,
    isCitySiegeBlocked,
    isSiegeableCityTile,
    shouldDamageCityAlongsideGarrison,
    syncCityHpMirrors
} from '../rules/citySiege.js';
import { campToKey } from '../rules/camps.js';
import { collectIncomeVillages } from '../rules/income.js';
import { DRONE_RANGE, DRONE_SIGNAL_RANGE, deployDrone, isDroneInSignal, refreshDroneSignal, _findTianyanUnit } from '../commander/tianyan.js';
import { collectSnareSources, snareLayersFromSources } from '../commander/staller.js';
import { digEngineerTrench, digEngineerFlak, beginEngineerBunkerConstruction, tickEngineerBunkerCooldowns } from '../commander/engineer.js';
import { activateFortificationsFor, installFieldFortification, isAirfieldOperational, isDefenseBuildingOperational,
    nextFortificationRound, setDefenseBuildingBuilt } from '../rules/fortificationReadiness.js';
import { gameState, updateButtonColors, updateUI, logMessage, clearselection, serializeState, deserializeState, rebuildTileMap, notify, notifyRule, updateRecruitCostDisplay, showTargetingBanner, hideTargetingBanner, resetGameState, seedMatchRng, getViewingCamp } from './state.js';
import { isNetworkGame, sendAction, getMyRole, syncCommanderState, leaveRoom, listRooms, isMyTurn, getMyRoomId, getMatchSeed } from './network.js';
import { neutralDriverRole } from '../protocol/messages.js';
import { stopCampaignRuntime } from './campaignController.js';
import { triggerCommanderTurnStart, triggerCommanderTurnEnd, getCommanderRecruitCost, triggerCommanderOnAttackEx, triggerCommanderOnAttack, triggerCommanderOnCounterAttack, triggerCommanderOnKill, triggerCommanderOnMoraleChange, getCommanderRangeReduction, getCommanderWeatherDebuff, getEffectiveWeather, getCommander, getCommanderDefenseBonus, getCommanderAuraDefenseBonus, getCommanderDamageBonusPct, setSpawnFxRef, setSpawnGoldenBeamRef, setSpawnBeamProjectilesRef, setSpawnHealingChainRef, setCityCaptureRef } from './commanderInterface.js';
import { HexTile, computeCampBorders, computeDistrictBorders } from './HexTile.js';
import { buildBoardFromConfig } from '../campaign/runtime/mapBuilder.js';
import { getStandardMap, normalizeStandardMapFamilyId } from '../rules/standardMaps.js';
import { syncStandardMapCarrierControl, syncCityLinkedGarrisons } from '../rules/standardMapEvents.js';
import { Unit, _pendingRankUps, setAutoSpecializationRecorder } from './Unit.js';
import {
    spawnExplosionParticles, spawnDirectionalParticles, spawnHealParticles, spawnGoldParticles, spawnRecruitEffect,
    triggerAttackFlash, triggerHealFlash, triggerRecruitFlash, triggerScreenShake,
    presentAssaultImpact, triggerPhysicalCriticalImpact,
    spawnConfetti, triggerTurnFlash, clearTransientEffects,
    spawnMoraleEffect, spawnCommanderSkillEffect,
    triggerFactionMoraleFlash,
    spawnGuerrillaBullet, spawnProjectile, getProjectileFlightMs, spawnTorpedo, getTorpedoFlightMs, spawnDroneProjectile, DRONE_PROJECTILE_IMPACT_MS,
    spawnStrafeTracer, spawnDroneSuicideFlak, spawnDroneDive, triggerRecoil, triggerCharge, holdChargeAtPeak,
    spawnLightningStrike, spawnOrbitalBeam,
    spawnGoldenFlame, spawnVictoryRipple,
    spawnCoinRain, spawnMinisterDominionRing,
    spawnCardUseEffect, spawnAirstrikeEffect, spawnAirliftEffect, playAirCommandImpact, playStukaStrafe,
    spawnGoldenBeam, spawnPaladinBeamProjectiles, spawnPaladinOrbitBeams,
    spawnHealingChain,
    spawnReinforceEffect, spawnCardCopyEffect,
    HEAVY_CANNON_IMPACT_MS, KATYUSHA_IMPACT_MS, KATYUSHA_IMPACT_TIMES, getKatyushaDamageShares, stageKatyushaHealth,
    spawnHeavyCannonShell, spawnKatyushaBarrage
} from './effects.js';
import { playSound } from './audio.js';
import { presentCampaignWardBlock } from './wardBlockPresentation.js';
import {
    applyScoutReveal,
    beginFogPresentationHold,
    expireScoutReveals,
    getPresentedTileVisibilityState,
    isTileVisible,
    updateAllFogOfWar,
    updateFogOfWar
} from './fogOfWar.js';
import { COLONEL_CARD_DATA, ORBITAL_STRIKE_TICK_DELAYS_MS, getCardMeta } from '../rules/cards.js';
import { COMBAT_BALANCE } from '../rules/constants.js';
import { MORALE_CONFIG } from '../rules/terrain.js';
import { applyPositionalMoralePenalty, clearPositionalMoralePenalty, expireMoraleModifiers, getBaseMorale, raiseBaseMorale } from '../rules/morale.js';
import { getFellowRobeDefenseBonus } from '../rules/factionSynergies.js';
import { COMMANDER_CONFIG as COMMANDER_BALANCE_CONFIG } from '../rules/commanders.js';
import { emit, on } from './eventBus.js';
import { canAttack, getRelation, isFriendly, setRelation } from '../rules/diplomacy.js';
import { getKmtLinkDamageBonus, getKmtLinkDefenseBonus, getKmtReinforceDeficit } from '../rules/kmtStronghold.js';
import { canReinforceAtTile, computeHealGoldCost, isFreeReinforcementAtTile } from '../rules/healing.js';
import { campFromKey, getFactionKeys, getRoleCamp } from '../rules/diplomacy.js';
import { isMechanicEnabled } from '../rules/mechanics.js';
import { AIRDROP_LANDING_MS, AIRSTRIKE_FLIGHT, AIRSTRIKE_TARGET_PROGRESS, ATTACK_PRESENTATION, CARRIER_STRAFE_IMPACT_MS, classifyAttackPresentation, createAirdropPass, getDiveStrafeMuzzlePosition, isRangedCombatAttack } from '../rules/attackPresentation.js';
import { AURELIA_OATH_EFFECT, hasAureliaOathEffect } from '../rules/aurelia.js';
import { resolveOraclePulse, hasCelestineSynergyActive, getOracleStatueAnchor, CELESTINE_ORACLE_PULSE_TIMING } from '../rules/celestine.js';
import {
    accrueEagleSynergyDamage,
    hasEagleSynergyActive,
    isEagleAirAttacker,
    isEagleFortressAttacker,
    processEagleSupplyAtTurnStart,
    buildCommanderAnchors,
    buildControlledCityAnchors
} from '../rules/eagle.js';
import {
    BLOOD_MOON_WEATHER,
    NOCTIS_BLOODMOON_BALANCE,
    anyBloodMoonPending,
    consumeBloodMoonSummon,
    getBloodMoonAnchor,
    isBloodMoonWeatherActive,
    resolveBloodMoonBleed,
    accrueBloodTideFromHit
} from '../rules/noctis.js';
import {
    resolveBorrowDay,
    accrueSunMoonCharge,
    getSunMoonChargeRatio,
    getSunMoonOathCritBonus,
    getLivingCampUnits,
    getUnusedMovementCharge,
    hasTianhengSynergyActive
} from '../rules/tianheng.js';
import { measure, perfEnabled } from './perf.js';
import { getSuicidePiercingTiles, getTargetingAreaTiles, resolveTargetingPreview, isResolvedTargetingCandidate } from '../rules/targeting.js';
import { isPlayableBoardTile } from '../rules/boardLayout.js';
import {
    ANTI_AIR_RADIUS,
    getAntiAirReduction,
    isAntiAirUnit as isAntiAirUnitRule,
    resolveAntiAirCoverage
} from '../rules/antiAir.js';
import {
    areCommanderMechanicsSuppressed,
    canUnitAssaultOccupiedTile,
    isBoardWallBetween,
    canUnitOccupyTile,
    getTransportBaseDefense,
    isEmbarkableLandUnit,
    isLandDeploymentTile,
    resolveRiverMovement,
    resolveMovementStep
} from '../rules/movement.js';
import { isCampaignBridgeDeckTile, isLandTile, isLandTravelTile, isWaterTile } from '../rules/surfaces.js';
import { isQixueArmed, qixueTargets, qixueStructureTargets } from '../rules/qixue.js';
import { isSmiteArmed } from '../rules/attackReadyEffects.js';
import { consumePreparedSmite } from '../commander/paladin.js';
import { canNeutralAttackTile, isNeutralAi } from '../rules/neutralDefense.js';
import { applyHistoricalNeutralAppearance } from '../rules/historicalNeutral.js';
import { getActivePlayerKeys, getSurvivingPlayerKeys, hasFactionSurrendered } from '../rules/matchOutcome.js';
import { setResultFlagPreview } from './resultFlagPreview.js';
import {
    CONSTRUCTION_CONFIG,
    canBuildAirfieldAt,
    canBuildBunkerAt,
    canBuildFieldFortification,
    canBuildFieldFortificationAt,
    canBuildShoreBatteryAt,
    canFieldRepair,
    constructionCost,
    findConstructionEngineer
} from '../rules/construction.js';
import {
    AIR_COMMAND_CONFIG,
    AIRFIELD_BASE_POWER,
    AIR_COMMAND_IMPACT_DELAY_MS,
    COLONEL_AIR_DAMAGE_BONUS,
    COLONEL_AIR_MAX_STACKS,
    COLONEL_AIR_STACK_BONUS,
    COLONEL_ANTI_AIR_PIERCE,
    canAirCommandAirdropAt,
    canTargetWithSingleAirCommand,
    getAirCommandAvailability,
    getAirCommandRange,
    getAirCommandCost,
    getAirfieldColonel,
    getMountedCommanderAirAttackBonus,
    buildAirCommandDamageTexts,
    markAirCommandUsed
} from '../rules/airCommands.js';
import {
    GUERRILLA_CONCEALMENT_CONFIG,
    applyFireSeaToUnit,
    FIRE_SEA_CONFIG,
    getFireSeaDefenseReduction,
    getHistoricalCost,
    getHistoricalRecruitCost,
    isHeavyCannonDeployed,
    isCultureSystemEnabled,
    HEAVY_CANNON_STANCE,
    getHeavyCannonStanceBlock,
    getFreeResistanceTurnDeadline,
    getNeverSurrenderAttackBonus,
    getActiveCultureId,
    getArtilleryCostDiscount,
    getCultureUniqueUnitType,
    getCulturalAirfieldCost,
    getCulturalReinforceCostScale,
    getCulturalTerrainStepDelta,
    getFireSeaState,
    getNeverSurrenderStacks,
    getNeverSurrenderStatBonus,
    hasNegativeWeatherImmunity,
    isCampCulture
} from '../rules/cultures.js';
import { getRiverGateOpenLane, switchRiverGate } from '../rules/riverGate.js';
import {
    isUnitVisibleToCamp,
    isStealthGuerrilla,
    markSubmarineAttackExposed,
    resolveSubmarineTurnEndStealth
} from '../rules/visibility.js';
import {
    canUnitTargetUnit,
    capturePort,
    clearExpiredSubmarineReveals,
    clearPortDepartureState,
    getCrossDomainDamageBonus,
    isPortGuarded,
    isPortOperationalFor,
    isRegularNavalUnit,
    isWaterborneUnit,
    markSubmarinesRevealedInArea,
    recordShoreBatteryBuilt,
    canRepairShipAtPort,
    restoreSurrenderedPorts
} from '../rules/naval.js';
import { FLOAT_TEXT_GAP_MS, enqueueFloatText, enqueueResultFloatText, drainPendingFloatTexts, setFloatTextCaptureSuppressed, withFloatTextImpactTiming } from './floatTexts.js';
import {
    bindMatchRecorderState,
    drainBroadcastMatchEvents,
    recordCommittedAction,
    startMatchRecording,
    withMatchAction, withMatchActionCause, recordDeferredDamageText, recordDeferredResultFloatText, getActionConcealmentBefore, getActionAuraBefore
} from './matchRecorder.js';
import { canUseFullAiTargeting, resolveAiIncomeMultiplier } from '../ai/difficulty.js';

const isVisibleForAction = (tile, camp, state) =>
    canUseFullAiTargeting(state, camp) || isTileVisible(tile, camp, state);

// ===== 联机广播 =====================
function broadcastAction(actionType, effectData = null, actorCampKey = null) {
    const before=getActionConcealmentBefore();
    const auraBefore=getActionAuraBefore();
    if(before?.size || auraBefore?.size) {
        const mover = actionType==='move' && effectData?.unitId!=null
            ? gameState.tiles.find(t=>t.unit?.id===effectData.unitId)?.unit : null;
        const duration=mover ? Math.max(0,(mover.movePathStart || performance.now())
            +(mover.movePathDuration || 0)-performance.now()) : 0;
        const delayForUnit=unit=>Math.max(duration,(unit._deferImpactFxUntil || 0)-performance.now());
        if (gameState.campaignMode && (actionType==='move' || actionType==='cultureStrike'
            || (actionType==='tacticalCard' && effectData?.cardId==='airlift'))) {
            emit('match:auraPositionCommitted',{unit:mover,impactDelayMs:duration});
        }
        presentConcealmentTransitions(gameState,before,delayForUnit);
        presentAuraChanges(gameState,auraBefore,delayForUnit);
        before?.clear(); // report each action once
        auraBefore?.clear();
    }
    const historicalFx = gameState._pendingHistoricalFx?.splice(0);
    if (historicalFx?.length) effectData = { ...effectData, historicalFx };
    const freeResistanceFx = gameState._pendingFreeResistanceFx?.splice(0);
    if (freeResistanceFx?.length) effectData = { ...effectData, freeResistanceFx };
    const pendingEagle = gameState._pendingEagleSynergyEvents?.splice(0);
    if (pendingEagle?.length) effectData = {...effectData,
        eagleSynergyEvents:[...(effectData?.eagleSynergyEvents || []),...pendingEagle]};
    const kmtStrongholdFx = gameState._pendingKmtStrongholdFx?.splice(0);
    if (kmtStrongholdFx?.length) effectData = { ...effectData, kmtStrongholdFx };
    // 所有模式先写本地结构化复盘日志；联机仅额外发送权威快照。
    const recordedAction = recordCommittedAction(gameState, {
        actionType,
        payload: effectData,
        actorCampKey,
        origin: 'local',
        originRole: isNetworkGame() ? getMyRole() : null,
        accepted: isNetworkGame() ? null : true
    });
    if (!isNetworkGame()) return recordedAction;
    try {
        const state = serializeState();
        // 本动作同步登记的浮字一并广播，远端按同批条目重放（两端时序一致）
        const floatTexts = drainPendingFloatTexts();
        const matchEvents = drainBroadcastMatchEvents();
        const effects = (floatTexts || matchEvents)
            ? { ...(effectData || {}), ...(floatTexts ? { floatTexts } : {}), ...(matchEvents ? { matchEvents } : {}) }
            : effectData;
        sendAction(actionType, state, effects);
    } catch (e) {
        console.warn(`broadcastAction(${actionType}) failed:`, e);
    }
    return recordedAction;
}

function presentHistoricalPassive(kind, tile) {
    const event = { kind, q: tile.q, r: tile.r, x: tile.x, y: tile.y };
    (gameState._pendingHistoricalFx ||= []).push(event);
    emit('fx:historicalPassive', event);
}

// 不经过统一广播链的已提交动作（例如抽牌、将领主动技能、兵种专精）也使用同一记录格式。
// 联机调用方仍负责发送权威快照，这里只负责复盘记录。
export function recordAuxiliaryAction(actionType, effectData = null, actorCamp = gameState.currentCamp) {
    return recordCommittedAction(gameState, {
        actionType,
        payload: effectData,
        actorCampKey: _campKey(actorCamp),
        origin: 'local',
        originRole: isNetworkGame() ? getMyRole() : null,
        accepted: isNetworkGame() ? null : true
    });
}

bindMatchRecorderState(gameState);
setAutoSpecializationRecorder((unit, specializationKey) => {
    if (!gameState.aiActing) return;
    recordAuxiliaryAction('chooseSpecialization', {
        unitId: unit.id,
        type: unit.type,
        rank: unit._rank,
        specializationKey
    }, unit.camp);
});

// ===== 二次确认弹窗 =====================
let _confirmActive = false;
export function resetConfirmActive() {
    _confirmActive = false;
    const overlay = document.getElementById('confirmOverlay');
    if (overlay) overlay.classList.remove('show');
}
let _cityCapturedInAttack = false;
let _capturedCityOnMove = null;
let _moraleFxUnitId = null;

function _getActiveDiplomatOverride(campKey) {
    const override = gameState._cardOverrides?.[campKey];
    if (!override) return null;
    const diplomat = gameState.tiles.find(tile => tile.unit?.commander === 'diplomat'
        && campToKey(tile.unit.camp) === campKey
        && tile.unit.hp > 0);
    return diplomat && !areCommanderMechanicsSuppressed(diplomat.unit) ? override : null;
}
let _ctrMoraleFxUnitId = null; // 反击攻心目标士气特效
let _cmdFxData = null;     // 攻击将领特效 { x, y, glyph, label }
let _ctrCmdFxData = null;  // 反击将领特效 { x, y, glyph, label }
let _cmdFxExtra = null;    // 额外的将领特效（如尚书进驻城市）
let _endTurnCmdFxList = null; // 回合结束时的将领特效列表（联机同步用）
let _rainLightningFx = null; // 本整轮雨天环境落雷（联机重放用）
let _attackDmg = 0, _attackIsCrit = false;
let _counterDmg = 0, _counterX = 0, _counterY = 0, _counterIsRanged = false, _counterIsCrit = false;
let _healAmtRemote = 0, _healX = 0, _healY = 0;
let _smiteDmgRemote = 0;
let _killedThisAttack = null; // 击杀后延迟播放士气动画用
let _killerMoraleChanged = false;

function showConfirm(message) {
    if (_confirmActive) return Promise.resolve(false);
    _confirmActive = true;
    return new Promise((resolve) => {
        const overlay = document.getElementById('confirmOverlay');
        const msgEl = document.getElementById('confirmMessage');
        const yesBtn = document.getElementById('confirmYes');
        const noBtn = document.getElementById('confirmNo');

        msgEl.textContent = message;
        overlay.classList.add('show');

        function cleanup() {
            overlay.classList.remove('show');
            yesBtn.removeEventListener('click', onYes);
            noBtn.removeEventListener('click', onNo);
            document.removeEventListener('keydown', onKey);
            _confirmActive = false;
        }

        function onYes() { cleanup(); resolve(true); }
        function onNo()  { cleanup(); resolve(false); }
        function onKey(e) {
            if (e.key === 'Enter')       { e.preventDefault(); onYes(); }
            else if (e.key === 'Escape') { e.preventDefault(); onNo(); }
        }

        yesBtn.addEventListener('click', onYes);
        noBtn.addEventListener('click', onNo);
        document.addEventListener('keydown', onKey);
    });
}

/**
 * 阵营选择器：弹出一组按钮让用户选择要投降的阵营。
 * 只在热座等共享屏幕模式下使用。返回选中的 camp 或 null（取消）。
 */
function _showCampPicker(message, camps) {
    if (camps.length === 0) return Promise.resolve(null);
    if (camps.length === 1) return showConfirm(message + '\n\n' + camps[0].name).then(ok => ok ? camps[0] : null);
    return new Promise((resolve) => {
        const overlay = document.getElementById('confirmOverlay');
        const msgEl = document.getElementById('confirmMessage');
        const yesBtn = document.getElementById('confirmYes');
        const noBtn = document.getElementById('confirmNo');
        const btnBox = yesBtn.parentElement;

        // 隐藏原有按钮，改放阵营选择按钮
        yesBtn.style.display = 'none';
        noBtn.style.display = 'none';
        msgEl.textContent = message;

        const pickerBtns = camps.map(camp => {
            const btn = document.createElement('button');
            btn.textContent = '投降 · ' + camp.name;
            btn.style.cssText = 'display:block;width:100%;padding:10px;margin:6px 0;border-radius:6px;border:1px solid rgba(255,255,255,0.15);background:rgba(200,50,40,0.7);color:#fff;font:600 15px/1.4 sans-serif;cursor:pointer;';
            btn.addEventListener('click', () => {
                cleanup();
                resolve(camp);
            });
            btnBox.appendChild(btn);
            return btn;
        });
        const cancelBtn = document.createElement('button');
        cancelBtn.textContent = '取消';
        cancelBtn.style.cssText = 'display:block;width:100%;padding:8px;margin:4px 0;border-radius:6px;border:1px solid rgba(255,255,255,0.1);background:rgba(255,255,255,0.08);color:#aaa;font:600 14px/1.4 sans-serif;cursor:pointer;';
        cancelBtn.addEventListener('click', () => { cleanup(); resolve(null); });
        btnBox.appendChild(cancelBtn);

        overlay.classList.add('show');

        function cleanup() {
            overlay.classList.remove('show');
            yesBtn.style.display = '';
            noBtn.style.display = '';
            for (const b of pickerBtns) b.remove();
            cancelBtn.remove();
            document.removeEventListener('keydown', onKey);
            _confirmActive = false;
        }
        function onKey(e) {
            if (e.key === 'Escape') { e.preventDefault(); cleanup(); resolve(null); }
        }
        document.addEventListener('keydown', onKey);
    });
}

export function showInfo(message) {
    if (_confirmActive) return Promise.resolve();
    _confirmActive = true;
    return new Promise((resolve) => {
        const overlay = document.getElementById('confirmOverlay');
        const msgEl = document.getElementById('confirmMessage');
        const yesBtn = document.getElementById('confirmYes');
        const noBtn = document.getElementById('confirmNo');

        msgEl.textContent = message;
        noBtn.style.display = 'none';
        yesBtn.textContent = '知道了';
        overlay.classList.add('show');

        function cleanup() {
            overlay.classList.remove('show');
            yesBtn.removeEventListener('click', onOk);
            document.removeEventListener('keydown', onKey);
            noBtn.style.display = '';
            yesBtn.textContent = '确认';
            _confirmActive = false;
            resolve();
        }

        function onOk() { cleanup(); }
        function onKey(e) {
            if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); onOk(); }
        }

        yesBtn.addEventListener('click', onOk);
        document.addEventListener('keydown', onKey);
    });
}

// ===== 地图初始化 =====================

// Axial hex axes: each pair are opposite directions on the same axis
const HEX_AXES = [
    [[1, 0], [-1, 0]],
    [[0, 1], [0, -1]],
    [[1, -1], [-1, 1]]
];

function generateTerrain(tiles) {
    const nonCityTiles = tiles.filter(t => isLandTile(t) && !t.isCity && !t.isVillage);
    const total = nonCityTiles.length;
    if (total === 0) return;

    const rng = gameState.rng;

    const forestSeeds   = Math.floor(total * 0.08);
    const mountainSeeds = Math.floor(total * 0.04);

    for (let i = nonCityTiles.length - 1; i > 0; i--) {
        const j = rng.int(i + 1);
        [nonCityTiles[i], nonCityTiles[j]] = [nonCityTiles[j], nonCityTiles[i]];
    }

    for (let i = 0; i < forestSeeds; i++) {
        nonCityTiles[i].terrain = 'forest';
    }
    for (let i = forestSeeds; i < forestSeeds + mountainSeeds; i++) {
        nonCityTiles[i].terrain = 'mountain';
    }

    const map = gameState.tileMap;
    for (const tile of nonCityTiles) {
        if (tile.terrain !== 'plains') continue;
        let fCount = 0, mCount = 0;
        for (const [dq, dr] of HEX_NEIGHBORS) {
            const nb = map.get(`${tile.q + dq},${tile.r + dr}`);
            if (!nb) continue;
            if (nb.terrain === 'forest')   fCount++;
            if (nb.terrain === 'mountain') mCount++;
        }
        if (fCount >= 2) {
            tile.terrain = 'forest';
        } else if (mCount >= 2) {
            tile.terrain = 'mountain';
        } else if (fCount === 1 && rng.chance(0.30)) {
            tile.terrain = 'forest';
        } else if (mCount === 1 && rng.chance(0.20)) {
            tile.terrain = 'mountain';
        }
    }

    // 镜像对称：非战役模式下，确保各玩家地形公平
    if (!gameState.campaignMode) {
        if (gameState.isThreePlayer) {
            // 三人 120° 旋转对称：以 P1 所在楔形（右上 120° 扇区）为源，旋转生成其他两翼
            function rot120(q, r) { return { q: -q - r, r: q }; }
            function canonical(q, r) {
                // 定义 P1 的楔形：从 P1(6,0) 到 P2(-6,6) 之间的区域
                // 即 angle(q,r) 在 [0°, 120°) 区间；使用 kv 比较
                const k1 = (q * 10000 + r) | 0;
                const r1 = rot120(q, r); const k2 = (r1.q * 10000 + r1.r) | 0;
                const r2 = rot120(r1.q, r1.r); const k3 = (r2.q * 10000 + r2.r) | 0;
                if (k2 < k1 && k2 < k3) return r1;
                if (k3 < k1 && k3 < k2) return r2;
                return { q, r };
            }
            for (const tile of tiles) {
                const src = canonical(tile.q, tile.r);
                if (src.q !== tile.q || src.r !== tile.r) {
                    const srcTile = map.get(`${src.q},${src.r}`);
                    if (srcTile) tile.terrain = srcTile.terrain;
                }
            }
        } else {
            // 双人 180° 点对称
            for (const tile of tiles) {
                if (tile.q < 0 || (tile.q === 0 && tile.r < 0)) continue;
                const mirror = map.get(`${-tile.q},${-tile.r}`);
                if (mirror) tile.terrain = mirror.terrain;
            }
        }
    }

}

function getFlankingPenalty(unit) {
    function hasEnemy([dq, dr]) {
        const other = gameState.tileMap.get(`${unit.tile.q + dq},${unit.tile.r + dr}`)?.unit;
        return !!other && other.hp > 0 && canAttack(gameState, unit.camp, other.camp);
    }
    if (HEX_NEIGHBORS.every(hasEnemy)) return 2;
    return HEX_AXES.some(axis => axis.every(hasEnemy)) ? 1 : 0;
}

let pendingFlankingMap = null;
on('match:unitKilled', death => {
    if (death?.commanderId==='tianyan' && death.camp) refreshDroneSignal(gameState,death.camp);
    const board = gameState.tileMap;
    if (pendingFlankingMap === board) return;
    pendingFlankingMap = board;
    // Let the whole strike finish, including any advance into the vacated hex.
    // This also covers delayed tactical-card impacts on both clients.
    queueMicrotask(() => {
        if (pendingFlankingMap !== board) return;
        pendingFlankingMap = null;
        if (gameState.tileMap === board) recalcAllFlankingMorale();
    });
});

export function recalcAllFlankingMorale() {
    if (pendingFlankingMap === gameState.tileMap) pendingFlankingMap = null;
    // 圣骑士勇气灵光：范围内友军免疫夹击/包围士气下降
    function hasCourageAura(u) {
        for (const [dq, dr] of HEX_NEIGHBORS) {
            const nb = gameState.tileMap.get(`${u.tile.q + dq},${u.tile.r + dr}`);
            if (nb && nb.unit && nb.unit.commander === 'paladin' && !areCommanderMechanicsSuppressed(nb.unit) && isFriendly(gameState, nb.unit.camp, u.camp)) {
                return true;
            }
        }
        return false;
    }

    gameState.tiles.forEach(tile => {
        if (!tile.unit) return;
        const u = tile.unit;
        const prev = u.morale;

        const courageProtected = hasCourageAura(u);
        // 勇气灵光保护下免疫夹击/包围士气压制
        if (!courageProtected && !campaignProtected(gameState,tile,u)) {
            applyPositionalMoralePenalty(u, getFlankingPenalty(u));

        } else {
            clearPositionalMoralePenalty(u);
        }

        // 士气归零时禁用行动；若是本次被包围强制缴械，解除包围或获得勇气灵光后归还。
        if (u.morale === 0) {
            if (u.canAct) u._flankForcedIdle = true;
            u.canAct = false;
        } else if (u._flankForcedIdle) {
            u.canAct = u._campaignCanAct !== false && !u._imprisoned && isDefenseBuildingOperational(u)
                && !u._engineerConstruction && !u.isNewRecruit;
            u._flankForcedIdle = false;
        }

        if (u.morale !== prev) {
            spawnMoraleEffect(u);
        }
    });

    // 圣骑士勇气灵光：范围内友军士气≥2
    for (const tile of gameState.tiles) {
        if (!tile.unit || tile.unit.morale >= 2) continue;
        for (const [dq, dr] of HEX_NEIGHBORS) {
            const nb = gameState.tileMap.get(`${tile.q + dq},${tile.r + dr}`);
            if (nb && nb.unit && nb.unit.commander === 'paladin' && !areCommanderMechanicsSuppressed(nb.unit) && isFriendly(gameState, nb.unit.camp, tile.unit.camp)) {
                tile.unit.morale = 2;
                break;
            }
        }
    }
}

export function initMap() {
    // 联机对局使用服务端逐局种子；旧服务端降级为房间号，保证兼容现有房间。
    if (isNetworkGame()) seedMatchRng(getMatchSeed() ?? `room:${getMyRoomId() || '0'}`);
    gameState.tiles = [];
    gameState.unitDeathGhosts = [];
    applyHistoricalNeutralAppearance(gameState);

    const is3P = gameState.isThreePlayer;
    const standardMap = getStandardMap(is3P ? 3 : 2, gameState.standardMapId);
    // 直接从编辑器导出的配置嵌入（JSON字符串，保证与文件完全一致）
    const boardJSON = is3P
        ? '{"radius":7,"cities":[{"q":0,"r":0,"districtId":5,"camp":"neutral"},{"q":-3,"r":-3,"districtId":1,"camp":"player1"},{"q":-6,"r":3,"districtId":3,"camp":"player2"},{"q":-3,"r":6,"districtId":4,"camp":"player2"},{"q":3,"r":3,"districtId":6,"camp":"player3"},{"q":6,"r":-3,"districtId":7,"camp":"player3"},{"q":3,"r":-6,"districtId":2,"camp":"player1"}],"terrain":[],"villages":[{"q":1,"r":-6,"districtId":2},{"q":-6,"r":5,"districtId":3},{"q":-1,"r":6,"districtId":4},{"q":5,"r":1,"districtId":6},{"q":0,"r":2,"districtId":5},{"q":2,"r":-2,"districtId":5},{"q":-2,"r":0,"districtId":5},{"q":-4,"r":-2,"districtId":1},{"q":6,"r":-4,"districtId":7}],"fortifications":[],"districts":[{"q":-4,"r":0,"districtId":1},{"q":-5,"r":0,"districtId":1},{"q":-6,"r":0,"districtId":1},{"q":-7,"r":0,"districtId":1},{"q":0,"r":-7,"districtId":2},{"q":1,"r":-7,"districtId":2},{"q":0,"r":-6,"districtId":2},{"q":1,"r":-6,"districtId":2},{"q":0,"r":-5,"districtId":2},{"q":1,"r":-5,"districtId":2},{"q":0,"r":-4,"districtId":2},{"q":1,"r":-4,"districtId":2},{"q":-3,"r":2,"districtId":5},{"q":-3,"r":1,"districtId":5},{"q":-3,"r":0,"districtId":5},{"q":-1,"r":-1,"districtId":5},{"q":-1,"r":-2,"districtId":5},{"q":0,"r":-3,"districtId":5},{"q":1,"r":-3,"districtId":5},{"q":2,"r":-3,"districtId":5},{"q":3,"r":-3,"districtId":5},{"q":3,"r":-2,"districtId":5},{"q":3,"r":-1,"districtId":5},{"q":3,"r":0,"districtId":5},{"q":2,"r":1,"districtId":5},{"q":1,"r":1,"districtId":5},{"q":1,"r":2,"districtId":5},{"q":-2,"r":3,"districtId":5},{"q":-1,"r":3,"districtId":5},{"q":0,"r":3,"districtId":5},{"q":4,"r":-4,"districtId":7},{"q":5,"r":-5,"districtId":7},{"q":6,"r":-6,"districtId":7},{"q":7,"r":-7,"districtId":7}]}'
        : '{"radius":7,"cities":[{"q":0,"r":0,"districtId":5,"camp":"neutral"},{"q":-5,"r":0,"districtId":1,"camp":"player1"},{"q":5,"r":0,"districtId":2,"camp":"player2"},{"q":-2,"r":4,"districtId":4,"camp":"neutral"},{"q":2,"r":-4,"districtId":3,"camp":"neutral"}],"terrain":[],"villages":[{"q":-5,"r":6,"districtId":4},{"q":-1,"r":6,"districtId":4},{"q":-1,"r":-1,"districtId":5},{"q":1,"r":1,"districtId":5},{"q":1,"r":-6,"districtId":3},{"q":5,"r":-6,"districtId":3},{"q":-6,"r":3,"districtId":1},{"q":-3,"r":-3,"districtId":1},{"q":6,"r":-3,"districtId":2},{"q":3,"r":3,"districtId":2}],"fortifications":[],"districts":[{"q":2,"r":5,"districtId":2},{"q":4,"r":-2,"districtId":2},{"q":5,"r":-2,"districtId":2},{"q":6,"r":-3,"districtId":2}]}';

    // 标准地图池优先使用海岛竞技图；旧纯陆配置保留为兼容降级入口。
    buildBoardFromConfig(standardMap || { board: JSON.parse(boardJSON) }, gameState);
    updateButtonColors();
    if (standardMap?.randomTerrain !== false) generateTerrain(gameState.tiles);
    initInitialUnits(standardMap);

    // 遭遇战迷雾：初始化（支持联机遭遇战与 PVE 遭遇战）
    if (gameState.skirmishFog) {
        for (const key of (gameState.turnOrder || []).filter(key => key !== 'neutral')) {
            updateFogOfWar(gameState, campFromKey(key, gameState));
        }
    }

    // 开局即评估固定火力点（碉堡/岸防炮）：射程内没有合法目标时标记为不可行动
    for (const tile of gameState.tiles) {
        if (tile.unit?.canAct && isStaticBattleStructure(tile.unit)
            && getAttackableTiles(tile.unit).length === 0) {
            tile.unit.canAct = false;
        }
    }

    logMessage(`${is3P ? '三人模式' : '游戏'}开始，${gameState.factions?.[gameState.turnOrder?.[0]]?.name || '首个阵营'}先手`);

    // 绑定按钮事件（仅首次，避免重开时重复绑定）
    _bindGameButtons();

    initCardDeck();
    startMatchRecording(gameState);
    invalidateBoard();
}

// 游戏按钮/事件重绑定（联机重连后调用以恢复事件监听）
export function rebindGameEvents() {
    _initMapEventsBound = false;
    _bindGameButtons();
}

let _replayEndTurnHandler = null;
export function setReplayEndTurnHandler(fn) {
    _replayEndTurnHandler = typeof fn === 'function' ? fn : null;
}

function _onEndTurnButtonClick() {
    if (gameState._replayMode) {
        _replayEndTurnHandler?.();
        return;
    }
    endTurn();
}

function _bindGameButtons() {
    if (_initMapEventsBound) return;
    _initMapEventsBound = true;
    const surrenderBtn = document.getElementById('surrenderBtn');
    if (surrenderBtn) {
        // 移除旧监听以防重复绑定
        surrenderBtn.removeEventListener('click', handleSurrender);
        surrenderBtn.addEventListener('click', handleSurrender);
    }
    const endTurnBtn = document.getElementById('endTurnBtn');
    if (endTurnBtn) {
        endTurnBtn.removeEventListener('click', _onEndTurnButtonClick);
        endTurnBtn.addEventListener('click', _onEndTurnButtonClick);
    }
    document.getElementById('recruitInfantry').addEventListener('click', _onRecruitInfantry);
    document.getElementById('recruitCavalry').addEventListener('click', _onRecruitCavalry);
    document.getElementById('recruitArcher').addEventListener('click', _onRecruitArcher);
    document.getElementById('recruitDestroyer').addEventListener('click', _onRecruitDestroyer);
    document.getElementById('recruitWarship').addEventListener('click', _onRecruitWarship);
    document.getElementById('recruitSubmarine').addEventListener('click', _onRecruitSubmarine);
    const recruitUniqueBtn = document.getElementById('recruitUnique');
    if (recruitUniqueBtn) recruitUniqueBtn.addEventListener('click', _onRecruitUnique);
}

const _onRecruitInfantry = () => recruitUnit('infantry');
const _onRecruitCavalry = () => recruitUnit('cavalry');
const _onRecruitArcher = () => recruitUnit('archer');
const _onRecruitDestroyer = () => recruitUnit('destroyer');
const _onRecruitWarship = () => recruitUnit('warship');
const _onRecruitSubmarine = () => recruitUnit('submarine');
const _onRecruitUnique = () => {
    const cultureId = getActiveCultureId(gameState, gameState.currentCamp);
    const uniqueType = getCultureUniqueUnitType(cultureId);
    if (uniqueType) recruitUnit(uniqueType);
};

function initCardDeck() {
    const deck = [...DECK_COMPOSITION];
    if (gameState.skirmishFog) deck.push(...SKIRMISH_EXTRAS);
    const rng = gameState.rng;
    for (let i = deck.length - 1; i > 0; i--) {
        const j = rng.int(i + 1);
        [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    gameState.cardDrawPile = deck;
    gameState.cardDiscardPile = [];
    // E4 空军上校：替换牌库和手牌
    const commanderIds = {
        player1: [gameState.commanderP1, gameState.commanderP1Secondary].filter(Boolean),
        player2: [gameState.commanderP2, gameState.commanderP2Secondary].filter(Boolean),
        player3: [gameState.commanderP3, gameState.commanderP3Secondary].filter(Boolean)
    };
    const deploymentCards = (campKey) => {
        const ids = commanderIds[campKey];
        if (!gameState.doubleCommanderMode) return ['commanderDeploy'];
        return ids.map(commanderId => ({ id: 'commanderDeploy', commanderId }));
    };
    // 上校与其他将领一样使用标准对策牌；空军能力完全由机场/航母提供。
    const freeCard1 = gameState.cardDrawPile.pop();
    const freeCard2 = gameState.cardDrawPile.pop();
    const freeCard3 = gameState.isThreePlayer ? gameState.cardDrawPile.pop() : null;
    gameState.playerHands = {
        player1: [...deploymentCards('player1'), freeCard1].filter(Boolean),
        player2: [...deploymentCards('player2'), freeCard2].filter(Boolean),
        player3: gameState.isThreePlayer ? [...deploymentCards('player3'), freeCard3].filter(Boolean) : []
    };
    gameState.playerDrawsThisTurn = { player1: 0, player2: 0, player3: 0 };
    gameState.playerUsesThisTurn = { player1: 0, player2: 0, player3: 0 };
    gameState.cardStackExpanded = false;
}

export function drawCard(camp) {
    if (gameState.campaignMode && !isMechanicEnabled(gameState, 'tacticalCards')) { notifyRule('本关尚未开放对策卡', 'info'); return false; }
    const campKey = _campKey(camp);
    if (campKey === 'neutral') return null;

    if (gameState.playerDrawsThisTurn[campKey] >= CARD_SYSTEM_CONFIG.maxDrawsPerTurn) {
        notifyRule('本回合已达到抽牌上限', 'error'); return null;
    }
    // E3 纵横家合纵：手牌上限覆盖
    const handSizeBonus = _getActiveDiplomatOverride(campKey)?.handSizeBonus || 0;
    const maxHand = CARD_SYSTEM_CONFIG.maxHandSize + handSizeBonus;
    if (gameState.playerHands[campKey].length >= maxHand) {
        notifyRule(`当前手牌队列已满`, 'error'); return null;
    }
    const drawCost = getHistoricalCost(getIrisDrawBaseCost(gameState.playerDrawsThisTurn[campKey] === 0 ? CARD_SYSTEM_CONFIG.drawCost : CARD_SYSTEM_CONFIG.drawCost * 2, gameState, camp), gameState, camp);
    if (gameState.playerGold[campKey] < drawCost) {
        notifyRule(`资金不足`, 'error'); return null;
    }

    if (gameState.cardDrawPile.length === 0 && gameState.cardDiscardPile.length > 0) {
        gameState.cardDrawPile = [...gameState.cardDiscardPile];
        gameState.cardDiscardPile = [];
        for (let i = gameState.cardDrawPile.length - 1; i > 0; i--) {
            const j = gameState.rng.int(i + 1);
            [gameState.cardDrawPile[i], gameState.cardDrawPile[j]] = [gameState.cardDrawPile[j], gameState.cardDrawPile[i]];
        }
        logMessage('弃牌堆已洗入抽牌堆');
    }
    if (gameState.cardDrawPile.length === 0) {
        notifyRule('当前无法抽牌', 'error'); return null;
    }

    gameState.playerGold[campKey] -= drawCost;
    const cardId = gameState.cardDrawPile.pop();
    gameState.playerHands[campKey].push(cardId);
    gameState.playerDrawsThisTurn[campKey]++;

    const cfg = TACTICAL_CARD_CONFIG[cardId];
    logMessage(`${camp.name}花费$${drawCost}抽到了【${cfg ? cfg.name : cardId}】`);
    updateUI();
    recordAuxiliaryAction('drawCard', { cardId, cost: drawCost }, camp);
    return cardId;
}

let _initMapEventsBound = false;

function applyHistoricalOpening(standardMap) {
    const replacements = new Map();
    if (!isCultureSystemEnabled(gameState) || normalizeStandardMapFamilyId(standardMap.id) === 'river-valley') return replacements;
    const activeCamps = new Set(gameState.turnOrder.filter(key => key !== 'neutral'));
    const plannedUniqueCounts = new Map();
    for (const unit of standardMap.initialUnits || []) {
        if (isUniqueCultureUnit(unit.type)) {
            const key = `${unit.camp}:${unit.type}`;
            plannedUniqueCounts.set(key, (plannedUniqueCounts.get(key) || 0) + 1);
        }
    }
    for (const airfield of standardMap.board.installations || []) {
        const { camp, q, r } = airfield;
        if (airfield.type !== 'airfield' || !activeCamps.has(camp)) continue;
        const runtimeCamp = campFromKey(camp, gameState);
        const culture = getActiveCultureId(gameState, runtimeCamp);
        if (!culture) continue;
        const type = getCultureUniqueUnitType(culture);
        const cost = type ? getHistoricalRecruitCost(UNIT_CONFIG[type].cost, gameState, runtimeCamp, type) : 0;
        const gold = type ? Math.min(12, 4 + Math.max(0, UNIT_CONFIG.fr_heavy_cannon.cost - cost)) : 12;
        gameState.playerGold[camp] = gold;
        gameState.previousGold[camp] = gold;
        if (!type) continue;
        const uniqueKey = `${camp}:${type}`;
        if ((plannedUniqueCounts.get(uniqueKey) || 0) >= getUniqueRecruitmentLimit(type)) continue;

        const city = gameState.tileMap.get(`${q},${r}`);
        if (!city?.isCity) continue;
        let original = standardMap.initialUnits.find(unit => unit.type === 'infantry' && unit.camp === camp
            && unit.q === q && unit.r === r);
        if (isRegularNavalUnit(type)) {
            const port = standardMap.board.ports?.find(site => site.districtId === city.districtId);
            const anchor = port ? gameState.tileMap.get(`${port.q},${port.r}`) || city : city;
            const portDistance = unit => hexDistance(anchor, gameState.tileMap.get(`${unit.q},${unit.r}`));
            original = standardMap.initialUnits.filter(unit => unit.camp === camp && unit.type === 'warship')
                .sort((a, b) => portDistance(a) - portDistance(b))[0];
        }
        if (original && !replacements.has(original)) {
            replacements.set(original, type);
            plannedUniqueCounts.set(uniqueKey, (plannedUniqueCounts.get(uniqueKey) || 0) + 1);
        }
    }
    return replacements;
}

function initInitialUnits(standardMap) {
    const map = gameState.tileMap;
    function spawn(type, camp, q, r) {
        const tile = map.get(`${q},${r}`);
        const runtimeCamp = campFromKey(campToKey(camp), gameState);
        if (tile && !tile.unit) new Unit(type, runtimeCamp, tile, false);
    }
    if (Array.isArray(standardMap?.initialUnits)) {
        const replacements = applyHistoricalOpening(standardMap);
        for (const original of standardMap.initialUnits) {
            spawn(replacements.get(original) || original.type, original.camp, original.q, original.r);
        }
        // 城防联动标记：这些单位只随所属城市易主
        for (const link of standardMap.cityLinkedUnits || []) {
            const unit = map.get(`${link.q},${link.r}`)?.unit;
            if (unit) unit._followsCity = { q: link.cityQ, r: link.cityR };
        }
        return;
    }
    if (gameState.isThreePlayer) {
        // 三个稳定席位的初始部署；外观颜色由运行时阵营配置决定。
        spawn('infantry', 'player1', -3, -3);
        spawn('infantry', 'player1', 3, -6);
        spawn('infantry', 'player1', 2, -6);
        spawn('infantry', 'player1', -2, -4);
        spawn('archer',   'player1', -3, -4);
        spawn('archer',   'player1', 3, -7);
        spawn('cavalry',  'player1', 2, -5);
        spawn('cavalry',  'player1', -2, -3);
        spawn('infantry', 'player2', -6, 3);
        spawn('infantry', 'player2', -3, 6);
        spawn('infantry', 'player2', -2, 6);
        spawn('infantry', 'player2', -6, 4);
        spawn('archer',   'player2', -7, 4);
        spawn('archer',   'player2', -3, 7);
        spawn('cavalry',  'player2', -5, 3);
        spawn('cavalry',  'player2', -2, 5);
        spawn('infantry', 'player3', 3, 3);
        spawn('infantry', 'player3', 6, -3);
        spawn('infantry', 'player3', 6, -2);
        spawn('infantry', 'player3', 4, 2);
        spawn('archer',   'player3', 4, 3);
        spawn('archer',   'player3', 7, -3);
        spawn('cavalry',  'player3', 3, 2);
        spawn('cavalry',  'player3', 5, -2);
        // 中立
        spawn('infantry', 'neutral', 0, 0);
        spawn('infantry', 'neutral', 2, -2);
        spawn('infantry', 'neutral', 0, 2);
        spawn('infantry', 'neutral', -2, 0);
        spawn('archer',   'neutral', 0, -1);
        spawn('cavalry',  'neutral', -1, 1);
        spawn('cavalry',  'neutral', 1, 0);
    } else {
        // 双方席位的镜像部署；席位不再暗含阵营色。
        spawn('infantry', 'player1', -5, 0);
        spawn('infantry', 'player1', -4, 0);
        spawn('infantry', 'player1', -6, 3);
        spawn('infantry', 'player1', -3, -3);
        spawn('cavalry',  'player1', -4, -1);
        spawn('cavalry',  'player1', -5, 1);
        spawn('archer',   'player1', -5, -1);
        spawn('archer',   'player1', -6, 1);

        spawn('infantry', 'player2', 5, 0);
        spawn('infantry', 'player2', 4, 0);
        spawn('infantry', 'player2', 6, -3);
        spawn('infantry', 'player2', 3, 3);
        spawn('cavalry',  'player2', 5, -1);
        spawn('cavalry',  'player2', 4, 1);
        spawn('archer',   'player2', 6, -1);
        spawn('archer',   'player2', 5, 1);

        // 中立
        spawn('infantry', 'neutral', 0, 0);
        spawn('infantry', 'neutral', 2, -4);
        spawn('infantry', 'neutral', -2, 4);
        spawn('infantry', 'neutral', 2, -5);
        spawn('infantry', 'neutral', -2, 5);
        spawn('infantry', 'neutral', 1, 1);
        spawn('infantry', 'neutral', -1, -1);
        spawn('archer',   'neutral', 3, -5);
        spawn('archer',   'neutral', -3, 5);
        spawn('cavalry',  'neutral', -2, 1);
        spawn('cavalry',  'neutral', 2, -1);
    }
}

// ===== 回合管理 =====================
let _turnProcessing = false;
let _neutralAiLock = false; // 防止AI在非中立回合异常触发

function _campKey(camp) {
    return campToKey(camp);
}

// 天鹰【天基支援协议】记账：不经 Unit.applyDamage 的合规伤害（城市血池结构伤害）
// 与延迟落弹路径从这里计入。deferred=true 时事件只本地发射、不进待广播队列。
// 远端重放（main.js 空军指令落弹）复用同一入口，保证两端确定性一致。
// 日志与表现统一由 visualEventBridge 落地。
export function creditEagleSynergyDamage(campKey, amount, { deferred = false } = {}) {
    if (!campKey || !(amount > 0) || !hasEagleSynergyActive(gameState, campKey)) return;
    const event = accrueEagleSynergyDamage(gameState, campKey, amount, { deferred });
    if (event) emit('fx:eagleSynergy', event);
    emit('fx:eagleMeterChanged');
}

function _updateSkirmishFogAll() {
    updateAllFogOfWar(gameState);
    if (_onFogUpdated) _onFogUpdated();
}

let _onFogUpdated = null;
export function setOnFogUpdated(cb) { _onFogUpdated = cb; }

function _showTurnTransition(camp) {
    return new Promise(resolve => {
        const overlay = document.getElementById('turnTransitionOverlay');
        const text = document.getElementById('turnTransitionText');
        const name = camp?.name || _campKey(camp);
        const color = camp?.color || '#ffffff';
        text.textContent = `${name} 的回合`;
        text.style.color = color;
        overlay.classList.add('show');
        overlay.onclick = () => {
            overlay.classList.remove('show');
            overlay.onclick = null;
            resolve();
        };
    });
}

// 三人模式中跳过已投降阵营，切换到下一个活跃阵营
/**
 * 把回合指针推进到下一个存活阵营，并按跨过的席位数推进 turnCounter。
 * turnCounter 的语义是"席位步数"（getRoundIndex = turnCounter / turnOrder.length）：
 * 跳过已投降阵营时若只 +1，整轮判定（天气/冷却/回合上限）会随淘汰人数漂移。
 */
function _advanceTurnPointer(fromCamp) {
    const order = gameState.turnOrder?.length ? gameState.turnOrder : getFactionKeys(gameState);
    const len = order.length;
    const next = _nextActiveCamp(fromCamp);
    const fromIdx = order.indexOf(_campKey(fromCamp));
    const nextIdx = order.indexOf(_campKey(next));
    const steps = (len > 0 && fromIdx >= 0 && nextIdx >= 0)
        ? ((nextIdx - fromIdx + len - 1) % len) + 1
        : 1;
    gameState.currentCamp = next;
    gameState.turnCounter += steps;
}

// 获取下一个未投降的阵营（用于回合轮转）
function _nextActiveCamp(camp) {
    const order = gameState.turnOrder?.length ? gameState.turnOrder : getFactionKeys(gameState)
        .filter(key => gameState.factions[key]?.active !== false && gameState.factions[key]?.participatesInTurns !== false);
    const idx = order.indexOf(_campKey(camp));
    for (let i = 1; i <= order.length; i++) {
        const key = order[((idx < 0 ? -1 : idx) + i) % order.length];
        const faction = gameState.factions[key];
        const next = campFromKey(key, gameState);
        if (faction?.active !== false && faction?.participatesInTurns !== false && !gameState.surrenderedCamps.includes(next)) return next;
    }
    return camp;
}

// 雨天环境落雷：每个雨天整轮开始时结算一次。
// 总雷数恒定（氛围不冷场），有效雷按场上非建筑单位数浮动（残局不被雷主宰），
// 其余劈向战场活跃区空地作氛围。有效雷伤害 = 雷击卡伤害区间 × 0.7（约28~42魔法伤害）。
export function _resolveRainLightning() {
    if (!isMechanicEnabled(gameState, 'weatherEffects') || gameState.weather !== 'rain') return;
    const cfg = COMBAT_BALANCE.weather.rainLightning;
    if (!cfg) return;
    const cardBalance = TACTICAL_CARD_CONFIG.lightning?.balance || { minDamage: 40, maxDamage: 60 };
    // 洗牌取前 N 个，保证每单位每轮最多被劈一次
    // 夜观范围内天气视为晴天：有效雷与氛围雷都完全避开星光覆盖的地块
    const isNightWatch = t => getEffectiveWeather(t, null, gameState) === 'clear';
    const candidates = gameState.tiles.filter(t => t.unit && !isBuildingUnit(t.unit)
        && !hasNegativeWeatherImmunity(gameState, t.unit.camp) && !isNightWatch(t));
    for (let i = candidates.length - 1; i > 0; i--) {
        const j = gameState.rng.int(i + 1);
        [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
    }
    const effectiveCount = Math.min(candidates.length,
        Math.max(1, Math.min(cfg.totalStrikes - 1, Math.round(candidates.length / cfg.unitsPerEffective))));
    const strikes = [];
    for (const tile of candidates.slice(0, effectiveCount)) {
        const unit = tile.unit;
        const dmg = Math.max(1, Math.round(gameState.rng.range(cardBalance.minDamage, cardBalance.maxDamage) * cfg.damageMultiplier));
        // 环境伤害：无攻击方，不给击杀经验/击杀士气/击杀计数
        if (campaignBlocksAttack(gameState, tile, unit)) {
            presentCampaignWardBlock(gameState, tile);
            strikes.push({ q: tile.q, r: tile.r, x: tile.x, y: tile.y, dmg: 0, killed: false, wardBlocked: true });
            continue;
        }
        const damageResult = {};
        const killed = unit.applyDamage(dmg, { source: 'true', attacker: null, damageResult });
        strikes.push({ q: tile.q, r: tile.r, x: tile.x, y: tile.y, dmg, killed });
        if (damageResult.amount > 0) enqueueResultFloatText({ x: tile.x, y: tile.y, q: tile.q, r: tile.r,
            result:'damage', amount:damageResult.amount, damageType:damageResult.damageType, timeLeft: 1000 });
        logMessage(`⚡ 雨天落雷劈中${unit.camp.name}${unit.config.name}，造成${dmg}魔法伤害${killed ? '，将其消灭' : ''}`);
    }
    // 氛围雷：战场活跃区（距任意单位 ≤ambientRadius 格）的空地，只放特效无伤害
    const ambient = [];
    const ambientCount = Math.max(0, cfg.totalStrikes - strikes.length);
    if (ambientCount > 0) {
        const unitTiles = gameState.tiles.filter(t => t.unit);
        let pool = gameState.tiles.filter(t => !t.unit && isLandTile(t) && !isNightWatch(t)
            && unitTiles.some(u => hexDistance(u, t) <= cfg.ambientRadius));
        if (!pool.length) pool = gameState.tiles.filter(t => !t.unit && isLandTile(t));
        for (let i = pool.length - 1; i > 0; i--) {
            const j = gameState.rng.int(i + 1);
            [pool[i], pool[j]] = [pool[j], pool[i]];
        }
        for (const tile of pool.slice(0, ambientCount)) ambient.push({ q: tile.q, r: tile.r, x: tile.x, y: tile.y });
    }
    for (const fx of [...strikes, ...ambient]) spawnLightningStrike(fx.x, fx.y);
    if (strikes.length || ambient.length) {
        playSound('lightning');
        triggerScreenShake(6, 250);
    }
    _rainLightningFx = (strikes.length || ambient.length) ? { strikes, ambient } : null;
}

function _rollSpecialWeather() {
    return ['rain', 'rain', 'fog', 'wind', 'wind'][gameState.rng.int(5)];
}

function _updateWeather() {
    // 固定天气及剧情切换由关卡控制，只有 cycle 参加普通对局的天气轮换。
    if (gameState.campaignMode && gameState._campaignWeatherCycle === false) return;
    const previousWeather = gameState.weather;
    const refreshVision = () => {
        if (gameState.weather !== previousWeather && gameState.skirmishFog) {
            _updateSkirmishFogAll();
        }
    };
    // E1 占星者星移：锁定期间跳过天气循环
    if (gameState.weatherLockUntil > 0 && getRoundIndex(gameState) < gameState.weatherLockUntil) {
        return;
    }
    // E1 占星者星移锁定结束后首次更新：强制重新随机，避免 stale lastWeather
    if (gameState._starlightResume) {
        gameState._starlightResume = false;
        gameState.lastWeather = _rollSpecialWeather();
        setWeatherWithRangeFeedback(gameState,gameState.lastWeather);
        refreshVision();
        return;
    }
    const round = getRoundIndex(gameState);  // 0-indexed full round
    if (round < WEATHER_CYCLE.warmupRounds) {
        gameState.weather = 'clear';
        refreshVision();
        return;
    }

    // 诺克提斯【血月】：蓄满血潮时即时降临（不限于天气切换点），持续 durationRounds 回合。
    if (anyBloodMoonPending(gameState) && consumeBloodMoonSummon(gameState)) {
        gameState.lastWeather = BLOOD_MOON_WEATHER;
        gameState._bloodMoonRising = true;
        gameState._bloodMoonEndRound = getRoundIndex(gameState) + NOCTIS_BLOODMOON_BALANCE.durationRounds;
        const anchor = getBloodMoonAnchor(gameState);
        if (anchor) gameState._bloodMoonAnchor = anchor;
    }

    // 血月持续期间用自己的计时器；到期后清理状态、fallthrough 到普通天气循环继续。
    if (gameState.lastWeather === BLOOD_MOON_WEATHER) {
        if (getRoundIndex(gameState) < (gameState._bloodMoonEndRound || 0)) {
            gameState.weather = BLOOD_MOON_WEATHER;
            refreshVision();
            return;
        }
        // 血月到期：切回晴天，下一轮 position=0 正常掷普通天气
        delete gameState._bloodMoonAnchor;
        delete gameState._bloodMoonEndRound;
        gameState.lastWeather = null;
        gameState.weather = 'clear';
        refreshVision();
        return;
    }

    // 普通天气循环
    const cycleRound = round - WEATHER_CYCLE.warmupRounds;
    const cycleLen = WEATHER_CYCLE.weatherDuration + WEATHER_CYCLE.clearDuration;  // 3
    const position = cycleRound % cycleLen;  // 0,1,2
    if (position === 0) {
        gameState.lastWeather = _rollSpecialWeather();
    }
    setWeatherWithRangeFeedback(gameState,position < WEATHER_CYCLE.weatherDuration ? gameState.lastWeather : 'clear');
    refreshVision();
}

// 限时效果到期检查（每回合 P1 开始时调用一次）
function _expireTimedEffects() {
    // E2 亡灵法师：亡魂标记老化（3回合后消失）；bornAt 为回合数(0-indexed)
    // 全局一次性结算，不放进 per-unit 循环（避免 O(单位数×标记数) 且无单位时不老化）
    if (gameState._soulMarks && gameState._soulMarks.length > 0) {
        const soulRound = getRoundIndex(gameState);
        gameState._soulMarks = gameState._soulMarks.filter(m => soulRound - m.bornAt < COMMANDER_BALANCE_CONFIG.necromancer.balance.soulMarkRounds);
    }
    gameState.tiles.forEach(tile => {
        if (!tile.unit) return;
        const u = tile.unit;

        if (expireMoraleModifiers(u, getRoundIndex(gameState))) spawnMoraleEffect(u);

        // 牧师治愈灵光 — 全局，不区分阵营
        if (u._healingAura > 0) {
            u.heal(Math.round(u.maxHp * COMMANDER_BALANCE_CONFIG.priest.balance.auraHealPct));
            u._healingAura--;
        }

        // 雨天：守城单位每回合回复15%最大生命值（城郭格同样算守城）
        if (isMechanicEnabled(gameState, 'weatherEffects') && getEffectiveWeather(u.tile, u.camp, gameState) === 'rain' && (u.tile.isCity || u.tile.isUrban)) {
            u.heal(Math.round(u.maxHp * COMBAT_BALANCE.weather.rainCityHealPct));
        }

        // 全局每回合倒计时（不区分阵营，因为本函数每回合仅调用一次）
        if (u._shieldTurns > 0) {
            u._shieldTurns--;
            if (u._shieldTurns <= 0 && u._shield > 0) {
                const before = u.activeShield;
                u._shield = 0;
                u._shieldMax = 0;
                enqueueResultFloatText({
                    result: 'shield', before, after: u.activeShield, expired: true,
                    x: tile.x, y: tile.y, q: tile.q, r: tile.r
                }, { gs: gameState });
            }
        }
        if (u.activeSkillDur > 0) {
            u.activeSkillDur--;
            if (u.activeSkillDur <= 0) {
                const cmdCfg = getCommander(u.commander);
                if (cmdCfg && cmdCfg.activeSkill && cmdCfg.activeSkill.onExpire) {
                    cmdCfg.activeSkill.onExpire(u, {
                        gameState, logMessage, spawnFx: spawnCommanderSkillEffect
                    });
                }
            }
        }
        if (u.activeSkillCD > 0) {
            u.activeSkillCD--;
        }
        if (Array.isArray(u._campaignEffects) && u._campaignEffects.length > 0) {
            const previousSpeed = u.getEffectiveSpeed?.() ?? u.remainingMP;
            u._campaignEffects = u._campaignEffects
                .map(effect => effect.duration > 0 ? { ...effect, duration: effect.duration - 1 } : effect)
                .filter(effect => effect.duration == null || effect.duration > 0);
            u.refreshCampaignEffectState?.();
            const nextSpeed = u.getEffectiveSpeed?.() ?? previousSpeed;
            u.remainingMP = Math.max(0, u.remainingMP + nextSpeed - previousSpeed);
        }
        if (!u._campaignNoPassiveRegen && u._rankRegenPct > 0 && u.hp < u.maxHp) {
            u.heal(Math.round(u.maxHp * u._rankRegenPct));
        }
    });
}

// 回合开始收入结算（城市产出 + 村庄产出 + 将领回合开始效果）
export function grantTurnStartIncome(camp, soulRites) {
    const key = _campKey(camp);
    // 被打到 0 HP 的城市仍产出；关卡无产出的目标另由地图显式配置。
    const cities = gameState.tiles.filter(t => t.isCity && t.camp === camp && !t._campaignNoIncome);
    const cityCount = cities.length;

    // 本回合归属本阵营的村庄。先收集不入账：中立的经济门控要对
    // 「城市 + 村庄」的合计毛收入只乘一次，逐项乘会把 $1 的村庄直接抹成 0。
    const villages = collectIncomeVillages(gameState, camp);

    const grossIncome = calcIncome(cityCount) + villages.length * VILLAGE_GOLD;
    // 标准 PVE 的三档难度只改变决策能力，双方收入完全一致。
    // 战役关卡仍保留 aiDifficulty 作为关卡作者可配置的经济倍率。
    const scaledIncome = Math.floor(grossIncome * resolveAiIncomeMultiplier(gameState, key));
    // 中立经济门控：城市与村庄一并按 NEUTRAL_ECONOMY_RATE 折算后才入账。
    // 中立没有取胜目标，它是玩家争夺的资源而不是能左右战局的第三方，
    // 收入只够养住守备队的损耗，攒不出成建制的部队。
    const income = applyNeutralEconomyRate(key, scaledIncome);
    gameState.playerGold[key] += income;

    // 洗牌换将代价已直接在选将阶段计提（初始资金 $4→$1），此处不再重复扣减

    if (income > 0) {
        logMessage(`${camp.name}回合开始，领地产出共计$${income}`);
        // 飘字与金币雨只在毛收入等于实收时按格逐一展示；被门控折算过的阵营
        // 逐格展示会与实际入账对不上，改为在首座城市上显示真实到账数额。
        if (income === grossIncome) {
            cities.forEach((cityTile, i) => {
                const cityValue = i === 0 ? 4 : i === 1 ? 3 : 2;
                gameState.goldTexts.push({
                    x: cityTile.x, y: cityTile.y,
                    value: cityValue, prefix: '+', color: '#ffff00',
                    timeLeft: 1800, lastUpdate: performance.now()
                });
                spawnCoinRain(cityTile.x, cityTile.y, 2);
            });
            for (const vTile of villages) {
                gameState.goldTexts.push({
                    x: vTile.x, y: vTile.y,
                    value: VILLAGE_GOLD, prefix: '+', color: '#ffcc00',
                    timeLeft: 1800, lastUpdate: performance.now()
                });
                spawnCoinRain(vTile.x, vTile.y, 1);
            }
        } else {
            const anchorTile = cities[0] || villages[0];
            if (anchorTile) {
                gameState.goldTexts.push({
                    x: anchorTile.x, y: anchorTile.y,
                    value: income, prefix: '+', color: '#ffff00',
                    timeLeft: 1800, lastUpdate: performance.now()
                });
                spawnCoinRain(anchorTile.x, anchorTile.y, 2);
            }
        }
    }

    tickEngineerBunkerCooldowns(gameState, camp);
    for (const tile of gameState.tiles) {
        const unit = tile.unit;
        if (unit?.camp === camp && unit.commander === 'engineer' && !Number.isFinite(unit._engineerFieldRepairReadyRound)) {
            unit._engineerFieldRepairReadyRound = getRoundIndex(gameState) + Math.max(0, unit._fieldRepairCooldown || 0);
            unit._fieldRepairCooldown = 0;
        }
        const installation = tile.installation;
        if (!tile.isCity || tile.camp !== camp || installation?.type !== 'airfield') continue;
        installation.campKey = _campKey(camp);
        // 新模型以绝对 readyRound 判定；仅把旧倒计时快照一次性迁移为绝对回合。
        for (const key of Object.keys(installation.cooldowns || {})) {
            const remaining = Math.max(0, installation.cooldowns[key] || 0);
            if (remaining > 0 && !Number.isFinite(installation.airCommandReadyRound?.[key])) {
                installation.airCommandReadyRound ||= {};
                installation.airCommandReadyRound[key] = getRoundIndex(gameState) + remaining;
            }
            installation.cooldowns[key] = 0;
        }
    }

    // 将领回合开始效果
    triggerCommanderTurnStart(gameState, camp, soulRites);
    // 尚书屯田特效
    const ministerUnit = gameState.tiles.reduce((f, t) => f || (t.unit && t.unit.commander === 'minister' && t.unit.camp === camp ? t.unit : null), null);
    if (ministerUnit && ministerUnit.tile.isCity) {
        spawnMinisterDominionRing(ministerUnit.tile.x, ministerUnit.tile.y);
        spawnCoinRain(ministerUnit.tile.x, ministerUnit.tile.y, 5);
    }
}

/** 在所属阵营回合开始时按快照结算毒素；新感染单位不会在本次继续传播。
 *  每个单位每回合只处理一次，传播仅限相邻地块不分阵营，避免二次传染。 */
export function resolvePoisonAtTurnStart(camp) {
    const poisonBalance = TACTICAL_CARD_CONFIG.poison.balance;
    const snapshot = gameState.tiles
        .map(tile => tile.unit)
        .filter(unit => unit?.camp === camp && unit._poison && unit.hp > 0);
    const exposures = new Map();
    const processedIds = new Set();
    for (const unit of snapshot) {
        if (!unit.tile || processedIds.has(unit.id)) continue;
        if (unit._poison?.lastResolvedTurnCounter === gameState.turnCounter) continue;
        processedIds.add(unit.id);
        const poison = unit._poison;
        poison.lastResolvedTurnCounter = gameState.turnCounter;
        const originTile = unit.tile;
        if (campaignBlocksAttack(gameState, originTile, unit)) {
            // A pre-existing infection ages normally, but cannot tick or spread through the ward.
            presentCampaignWardBlock(gameState, originTile);
            if (--poison.remainingTicks <= 0) unit._poison = null;
            continue;
        }
        const damage = Math.max(1, Math.round(unit.maxHp * poisonBalance.damageMaxHpPct));
        const damageResult = {};
        const killed = unit.applyDamage(damage, { source: 'true', effect: 'poison', sourceCampKey: poison.sourceCampKey, damageResult });
        if (damageResult.amount > 0) enqueueResultFloatText({
            x: originTile.x, y: originTile.y, q: originTile.q, r: originTile.r,
            result:'damage', amount:damageResult.amount, damageType:damageResult.damageType, isPoison: true, timeLeft: 1000
        });
        logMessage(`☣️ ${unit.camp.name}${unit.config.name}毒发，流失${damage}生命`);
        if (!killed && originTile.unit === unit) {
            for (const [dq, dr] of HEX_NEIGHBORS) {
                const target = gameState.tileMap.get(`${originTile.q + dq},${originTile.r + dr}`)?.unit;
                if (!target || target.hp <= 0 || campaignProtected(gameState,target.tile,target)) continue;
                // Collect one exposure per target; no chain propagation within this turn.
                if (!exposures.has(target.id)) {
                    exposures.set(target.id, {from:originTile, target, sourceCampKey:poison.sourceCampKey});
                }
            }
            poison.remainingTicks -= 1;
            if (poison.remainingTicks <= 0) unit._poison = null;
        }
    }
    let infected=0;
    for (const {from,target,sourceCampKey} of exposures.values()) {
        const to=target.tile;
        if (!to || to.unit!==target || target.hp<=0 || campaignProtected(gameState,to,target)) continue;
        const before=target._poison?.remainingTicks ?? 0;
        const after=poisonBalance.ticks;
        if (after<=before) continue;
        if (target._poison) target._poison.remainingTicks=after;
        else target._poison={
            remainingTicks:after, sourceCampKey,
            infectedAtTurnCounter:gameState.turnCounter, lastResolvedTurnCounter:gameState.turnCounter
        };
        infected++;
        spawnDirectionalParticles(from.x,from.y,to.x,to.y,'#8fd14f',8);
        enqueueResultFloatText({result:'statusApplied',status:'poison',before,after,x:to.x,y:to.y,q:to.q,r:to.r},{gs:gameState});
    }
    return { resolved: snapshot.length, infected };
}

function _resolveFireSeaAtTurnStart(startingCamp) {
    const ticks = [];
    for (const tile of gameState.tiles) {
        const unit = tile.unit;
        if (!unit || unit.hp <= 0 || unit.camp !== startingCamp) continue;
        const fire = getFireSeaState(unit);
        if (!fire) continue;
        const rawDmg = Math.max(1, Math.round(unit.maxHp * FIRE_SEA_CONFIG.hpLossPct));
        const hpBefore = unit.hp;
        const damageResult = {};
        const killed = unit.applyDamage(rawDmg, {
            source: 'effect', effect: 'fireSea', sourceCampKey: fire.sourceCampKey, ignoreShield: true, skipAura: true, damageResult
        });
        if (--fire.roundsRemaining <= 0) unit.fireSea = null;
        const dmg = Math.max(0, hpBefore - unit.hp);
        if (damageResult.amount > 0)
            enqueueResultFloatText({ x: tile.x, y: tile.y, q: tile.q, r: tile.r,
                result:'damage', amount:damageResult.amount, damageType:damageResult.damageType, timeLeft: 900 });
        if (dmg > 0) {
            spawnExplosionParticles(tile.x, tile.y, '#ff6a00', 10);
            logMessage(`🔥 ${unit.camp.name}${unit.config.name}受到【火海】灼烧，受到${dmg}点魔法伤害`);
            ticks.push({ q: tile.q, r: tile.r, x: tile.x, y: tile.y, dmg, resolvedDamage:damageResult.amount,
                damageType:damageResult.damageType, killed });
        }
    }
    return ticks;
}

function _resolveSingleHeavyCannonVolley(tile, unit, impactAt, { markAutoFired = true, logLabel = '回合初自动炮击' } = {}) {
    if (!tile || !unit || !isHeavyCannonDeployed(unit) || unit.hp <= 0) return null;
    if (unit._imprisoned || !isDefenseBuildingOperational(unit)) return null;
    if (unit._campaignCanAct === false || unit._campaignCanAttack === false) return null;

    const candidates = getAttackableTiles(unit, {
        automaticHeavyCannon: true,
        ignoreHeavyCannonAutoFiredLimit: !markAutoFired
    });
    if (candidates.length === 0) return null;

    const targetTile = candidates[Math.floor(gameState.rng.range(0, candidates.length))];
    let isCrit = false;
    let killed = false;
    let dodged = false;
    let wardBlocked = false;
    let dmg = 0;
    const splash = [];

    if (targetTile.unit) {
        const targetUnit = targetTile.unit;
        const attackResult = unit.calculateDamage(targetUnit, HEAVY_CANNON_IMPACT_MS, { showDamageText: false });
        isCrit = attackResult.isCrit;
        dodged = !!attackResult.dodged;
        wardBlocked = !!attackResult.wardBlocked;
        if (!dodged && !wardBlocked) {
            targetUnit._hpBarDelayUntil = impactAt;
            targetUnit._deferImpactFxUntil = impactAt;
            const hpBefore = targetUnit.hp;
            const damageResult = {};
            killed = targetUnit.takeDamage(attackResult.dmg, unit, false, {
                isCrit, impactDelayMs: Math.max(0, impactAt - performance.now()), skipIrisBloodline:true, damageResult
            });
            dmg = Math.max(0, hpBefore - targetUnit.hp);
            if (damageResult.amount > 0 && targetUnit.tile) {
                enqueueResultFloatText({ x: targetTile.x, y: targetTile.y, q: targetTile.q, r: targetTile.r,
                    result:'damage', amount:damageResult.amount, isCrit, timeLeft: 900 });
            }
            if (shouldDamageCityAlongsideGarrison(tile, targetTile, gameState.tileMap)) {
                const cityRes = _resolveGroundNavalSiegeDamage(unit, targetTile);
                if (cityRes.damage > 0) {
                    const cityDamageResult={};
                    damageCityWithFeedback(targetTile,cityRes.damage,gameState,{delayMs:Math.max(0,impactAt-performance.now()),
                        sourceCampKey:_campKey(unit.camp),damageResult:cityDamageResult});
                    const poolTile = getCityPoolTile(targetTile, gameState.tileMap) || targetTile;
                    poolTile._citySiegeDamageRound = getRoundIndex(gameState);
                    if(cityDamageResult.amount>0)enqueueFloatText({
                        x: targetTile.x + 20, y: targetTile.y + 8, q: targetTile.q, r: targetTile.r,
                        value: cityDamageResult.amount, isCityDamage: true, isCrit: cityRes.isCrit, timeLeft: 900
                    });
                }
            }
        }
    } else if (campaignBlocksAttack(gameState, targetTile)
        || campaignBlocksAttack(gameState, getCityPoolTile(targetTile, gameState.tileMap))) {
        wardBlocked = true;
        _showWardCityBlock(targetTile, Math.max(0, impactAt - performance.now()));
    } else {
        const cityRes = _resolveGroundNavalSiegeDamage(unit, targetTile);
        dmg = cityRes.damage;
        isCrit = cityRes.isCrit;
        if (dmg > 0) {
            const cityDamageResult={};
            damageCityWithFeedback(targetTile,dmg,gameState,{delayMs:Math.max(0,impactAt-performance.now()),
                sourceCampKey:_campKey(unit.camp),damageResult:cityDamageResult});
            dmg=cityDamageResult.amount;
            const poolTile = getCityPoolTile(targetTile, gameState.tileMap) || targetTile;
            poolTile._citySiegeDamageRound = getRoundIndex(gameState);
            if(dmg>0)enqueueFloatText({ x: targetTile.x, y: targetTile.y, q: targetTile.q, r: targetTile.r, value: dmg, isCityDamage: true, isCrit, timeLeft: 900 });
        }
    }

    if (!dodged && !wardBlocked) for (const [dq, dr] of HEX_NEIGHBORS) {
        const neighbor = gameState.tileMap.get(`${targetTile.q + dq},${targetTile.r + dr}`);
        const defender = neighbor?.unit;
        if (!defender || defender.hp <= 0 || !canAttack(gameState, unit.camp, defender.camp)
            || !canNeutralAttackTile(gameState, unit, neighbor)) continue;
        const delayMs = Math.max(0, impactAt - performance.now());
        if (campaignProtected(gameState,neighbor,defender)) {
            if (campaignBlocksAttack(gameState,neighbor,defender)) presentCampaignWardBlock(gameState,neighbor,delayMs);
            continue;
        }
        if (defender.rollDodge(gameState)) {
            defender._triggerDodge(gameState, delayMs);
            continue;
        }
        const result = unit._resolveDamage(unit, defender, unit.config.splashPct, 0, false, false, false, 0, 0, true);
        const damage = Math.round(result.dmg);
        if (damage <= 0) continue;
        defender._hpBarDelayUntil = impactAt;
        defender._deferImpactFxUntil = impactAt;
        const damageResult = {};
        const splashKilled = defender.applyDamage(damage, { source: 'ranged', attacker: unit, impactDelayMs: delayMs, damageResult });
        const { q, r, x, y } = neighbor;
        splash.push({ q, r, x, y, unitId: defender.id, killed: splashKilled });
        if (damageResult.amount > 0) enqueueResultFloatText({ q, r, x, y, result:'damage', amount:damageResult.amount, timeLeft:900 });
    }

    if (markAutoFired) unit._heavyCannonAutoFiredThisTurn = true;
    logMessage(`💥 ${unit.camp.name}法国巨炮${logLabel}(${targetTile.q},${targetTile.r})${wardBlocked ? '被护盾格挡' : dodged ? '被闪避' : `造成${dmg}伤害`}`);
    return {
        fromQ: tile.q, fromR: tile.r, toQ: targetTile.q, toR: targetTile.r,
        fromX: tile.x, fromY: tile.y, toX: targetTile.x, toY: targetTile.y,
        dmg, isCrit, killed, dodged, wardBlocked, splash
    };
}

function _resolveFrenchHeavyCannonTurnStartVolley(startingCamp, impactAt) {
    const volleys = [];
    for (const tile of gameState.tiles) {
        const unit = tile.unit;
        if (!unit || unit.camp !== startingCamp) continue;
        const volley = _resolveSingleHeavyCannonVolley(tile, unit, impactAt, {
            markAutoFired: true, logLabel: '回合初自动炮击'
        });
        if (volley) volleys.push(volley);
    }
    return volleys;
}

async function _doEndTurnPhase() {
    const result = withMatchAction('endTurn', () => resolveEndTurnPhase());
    // Story-driven turns can queue a second sequence (e.g. a counterattack
    // starts an intermission). Drain the live tail before advancing camps.
    while (gameState._campaignSequence) await gameState._campaignSequence;
    return result;
}

function resolveEndTurnPhase() {
    const camp = gameState.currentCamp;
    const endingCampKey = _campKey(camp);
    // 必须在下方全场行动力重置前截取；日月天衡只回收刚结束回合阵营的真实闲置行动力。
    const unusedSunMoonMovement = getUnusedMovementCharge(gameState, endingCampKey);
    _endTurnCmdFxList = []; // 本回合将领特效收集
    _rainLightningFx = null;
    const _healingChainDatas = []; // 牧师圣链特效收集
    let oraclePulses = []; // 塞莱斯廷圣国神谕脉冲（isRoundAnchor 内填充，广播时附带）
    let bloodMoonBleeds = null; // 诺克提斯血月·月蚀放血打点（isRoundAnchor 内填充，广播时附带）
    let sunMoonTrigger = null; // 天衡【日月天衡】充能触发数据（下方填充，广播时附带）
    let eagleSupplyEvent = null; // 天鹰【轨道补给】仅在回合初实际获得金币时播放
    let fireSeaTicks = []; // 德国【焦土空袭】火海回合开始灼烧结果
    let heavyCannonVolleys = []; // 法国重炮回合开始自动炮击载荷

    // 包装 spawnFx 引用以收集特效坐标（不直接覆写 import binding）
    const origSpawn = spawnCommanderSkillEffect;
    setSpawnFxRef((x, y, glyph, label) => {
        _endTurnCmdFxList.push({ x, y, glyph: glyph || '🎖️', label: label || '' });
        origSpawn(x, y, glyph, label);
    });

    // 包装 spawnHealingChain 引用以收集治疗链特效
    const origHealingChain = spawnHealingChain;
    setSpawnHealingChainRef((fromX, fromY, toX, toY) => {
        _healingChainDatas.push({ fromX, fromY, toX, toY });
        origHealingChain(fromX, fromY, toX, toY);
    });

    // Unit reset + infantry city heal + 将领回合开始效果
    gameState.tiles.forEach(tile => {
        if (tile.unit) {
            tile.unit.canAct = tile.unit._campaignCanAct !== false
                && (!isMechanicEnabled(gameState, 'morale') || tile.unit.morale !== 0);
            // Newly erected structures are present but have no actions until opened.
            if (!isDefenseBuildingOperational(tile.unit)) tile.unit.canAct = false;
            if (tile.unit._imprisoned) {
                tile.unit.canAct = false;
            }
            tile.unit.movedThisTurn = false;
            tile.unit.moveDistance = 0;
            tile.unit.counterAttackCount = 0;
            tile.unit._timesAttackedThisTurn = 0;
            tile.unit._specializationAttackSpent = false;
            tile.unit._heavyCannonAutoFiredThisTurn = false;
            // 碉堡/岸防炮等固定火力点：射程内没有合法目标时自动标记为不可行动
            if (tile.unit.canAct && (tile.unit._isImmobile || isStaticBattleStructure(tile.unit))
                && getAttackableTiles(tile.unit).length === 0) {
                tile.unit.canAct = false;
            }
            if (tile.unit._irisWatcherMove) {
                tile.unit._irisWatcherMove.debt=0;
                tile.unit._irisWatcherMove.halted=false;
            }
            tile.unit.remainingMP = tile.unit.getEffectiveSpeed?.() ?? tile.unit.config.speed;
            if (tile.unit._imprisoned) tile.unit.remainingMP = 0;
            tile.unit.displaySpeed = tile.unit.remainingMP;
            tile.unit.isNewRecruit = false;
            // 百夫长标记重置
            tile.unit._centurionTriggered = false;
            // 圣骑士至圣斩蓄力跨回合清除并返还誓言
            if (tile.unit.commander === 'paladin' && tile.unit._smiteReady) {
                const refund = tile.unit._smiteCharged ? 2 : 1;
                tile.unit._faith = Math.min(COMMANDER_BALANCE_CONFIG.paladin.balance.faithMax, tile.unit._faith + refund);
                tile.unit._smiteReady = false;
                tile.unit._smiteCharged = false;
                spawnPaladinOrbitBeams(tile.unit.id, tile.x, tile.y, tile.unit._faith);
            }

            // E5：城市/村庄自动回血已移除，改为补员系统（主动按钮）
            // 主动技能持续/冷却倒计时 → 移至回合开始时统一处理
        }
    });

    // 将领回合结束效果（牧师圣疗链式群疗等）—— 在结束方阵营、治疗链特效收集窗口内触发
    triggerCommanderTurnEnd(gameState, camp, _campKey(camp));
    resolveSubmarineTurnEndStealth(gameState, camp);
    for (const tile of gameState.tiles) {
        const unit = tile.unit;
        if (unit?.camp === camp && isStealthGuerrilla(unit) && unit._guerrillaHiddenThroughRound <= getRoundIndex(gameState)) {
            endGuerrillaConcealment(unit);
        }
    }
    emit('turn:ended', { camp, campKey: _campKey(camp), turnCounter: gameState.turnCounter });

    // Turn toggle（三人模式自动跳过已投降阵营；turnCounter 按跨过的席位数推进）
    const roundIndexBeforeAdvance = getRoundIndex(gameState);
    const existingCritOaths=new Set();
    _advanceTurnPointer(camp);
    for (const unit of activateFortificationsFor(gameState,gameState.currentCamp)) {
        unit.canAct = unit._campaignCanAct !== false && !unit._imprisoned && !unit._martyrPrimed
            && (!isMechanicEnabled(gameState,'morale') || unit.morale !== 0)
            && getAttackableTiles(unit).length > 0;
    }
    for (const tile of gameState.tiles) {
        const unit = tile.unit;
        if (unit?.hp>0 && unit._sunMoonOathUntilRound>roundIndexBeforeAdvance) {
            existingCritOaths.add(unit);
        }
        if (unit?._katyushaMoraleUntilTurn && unit._katyushaMoraleUntilTurn <= gameState.turnCounter) {
            unit._katyushaMoraleUntilTurn = 0;
            unit._katyushaMoraleDrop = 0;
            if (unit.camp === gameState.currentCamp && unit.morale > 0 && unit._campaignCanAct !== false
                && !unit._imprisoned && isDefenseBuildingOperational(unit) && !unit._martyrPrimed
                && (!(unit._isImmobile || isStaticBattleStructure(unit)) || getAttackableTiles(unit).length > 0)) {
                unit.canAct = true;
            }
        }
        if (unit?._freeResistanceUntilTurn && unit._freeResistanceUntilTurn <= gameState.turnCounter) {
            const expiredShield = unit._freeResistanceShield || 0;
            unit._freeResistanceUntilTurn = 0;
            unit._freeResistanceShield = 0;
            enqueueResultFloatText({
                result: 'shield', before: unit.activeShield + expiredShield, after: unit.activeShield, expired: true,
                x: tile.x, y: tile.y, q: tile.q, r: tile.r
            }, { gs: gameState });
        }
    }
    const britainStack = getNeverSurrenderStacks(gameState, gameState.currentCamp);
    const priorBritishTurn = { ...gameState, turnCounter: Math.max(0, gameState.turnCounter - getFactionCount(gameState)) };
    if (britainStack > getNeverSurrenderStacks(priorBritishTurn, gameState.currentCamp)) {
        const anchor = gameState.tiles.find(tile => tile.isCity && tile.camp === gameState.currentCamp);
        if (anchor) presentHistoricalPassive('britain', anchor);
    }

    // 天衡【日月天衡】：只结算刚结束回合阵营，不重复回收其他阵营重置后的满行动力。
    sunMoonTrigger = _accrueSunMoonForCamp(endingCampKey, unusedSunMoonMovement);
    if (sunMoonTrigger) {
        for (const unit of getLivingCampUnits(gameState,sunMoonTrigger.campKey)) {
            if (!existingCritOaths.has(unit)) {
                presentCritRateChange(gameState,unit,0,getSunMoonOathCritBonus(unit,gameState));
            }
        }
    }

    clearExpiredSubmarineReveals(gameState);

    // ==== 回合开始：收入结算 ====================
    // 火海与毒素先于收入与所有回合开始治疗结算。
    fireSeaTicks = _resolveFireSeaAtTurnStart(gameState.currentCamp);
    resolvePoisonAtTurnStart(gameState.currentCamp);
    const soulRites = [];
    grantTurnStartIncome(gameState.currentCamp, soulRites);
    // 轨道补给：回合初结算天鹰阵营累计战功，自动拨付等效补给金费
    const supplyAmt = processEagleSupplyAtTurnStart(gameState, _campKey(gameState.currentCamp));
    if (supplyAmt > 0) {
        const supplyCampKey = _campKey(gameState.currentCamp);
        eagleSupplyEvent = {
            kind: 'orbitalSupply',
            presentationEventId: `eagleSupply:${supplyCampKey}:${gameState.turnCounter}`,
            campKey: supplyCampKey,
            goldAwarded: supplyAmt,
            commanders: buildCommanderAnchors(gameState, supplyCampKey),
            cities: buildControlledCityAnchors(gameState, supplyCampKey)
        };
        emit('fx:eagleSynergy', eagleSupplyEvent);
    }
    // 港口维修改为玩家主动付费按钮（见 repairShipAtPort），不再回合开始自动结算。
    for (const tile of gameState.tiles) {
        const unit = tile.unit;
        // 固守回复覆盖整个城郭（中心格与城内格都算驻守城市）
        if (!unit || unit._campaignNoPassiveRegen || unit.camp !== gameState.currentCamp || (!tile.isCity && !tile.isUrban) || unit.hp >= unit.maxHp) continue;
        const cityRegen = unit.getSpecializationAbility?.('cityRegen') || 0;
        if (cityRegen <= 0) continue;
        const amount = unit.heal(Math.round(unit.maxHp * cityRegen));
        if (amount > 0) logMessage(`${unit.camp.name}${unit.config.name}固守城市恢复${amount}HP`);
    }
    // E5：重置新回合阵营的城市/村庄补员标记（含占据的非己方村庄，与补员判定一致）
    for (const t of gameState.tiles) {
        if (t.camp === gameState.currentCamp
            || (t.isVillage && t.unit && t.unit.camp === gameState.currentCamp)) {
            t._reinforcedThisTurn = false;
        }
    }
    // 收集殉道者等将领产生的伤害数字已由通用 floatTexts 捕获取代（broadcastAction 自动 drain）
    // 遭遇战迷雾：过期侦察揭示，然后更新全阵营视野
    // 必须在 turnStart 效果（殉道者自爆等）之后，因为殉道者可能击杀任意阵营单位
    if (gameState.skirmishFog) {
        expireScoutReveals(gameState, camp);
        _updateSkirmishFogAll();
    }

    // 对策卡系统 v2：重置结束回合方的抽牌/用牌计数 + 清除禁锢
    if (endingCampKey !== 'neutral') {
        gameState.playerDrawsThisTurn[endingCampKey] = 0;
        gameState.playerUsesThisTurn[endingCampKey] = 0;
    }
    // 清除结束回合方所有单位的禁锢标记
    for (const tile of gameState.tiles) {
        if (tile.unit && tile.unit.camp === camp) {
            tile.unit._imprisoned = false;
        }
    }
    // 新回合 → 限时效果到期检查 / 天气更新。
    // 以 roundIndex 跨越判定整轮，而不是比较"当前阵营==turnOrder[0]"：
    // 一号位投降被跳过后，旧写法会让天气/发牌/回合上限永远不再触发。
    const isRoundAnchor = getRoundIndex(gameState) > roundIndexBeforeAdvance;
    if (isRoundAnchor) {
        checkTurnLimitVictory();
        if (gameState.gameOver) {
            setSpawnFxRef(origSpawn);
            setSpawnHealingChainRef(origHealingChain);
            broadcastAction('endTurn', {
                cmdFxList: _endTurnCmdFxList.length > 0 ? _endTurnCmdFxList : null,
                healingChains: _healingChainDatas.length > 0 ? _healingChainDatas : null,
                rainLightning: _rainLightningFx,
                heavyCannonVolleys: heavyCannonVolleys.length > 0 ? heavyCannonVolleys : null,
                fireSeaTicks: fireSeaTicks.length > 0 ? fireSeaTicks : null
            });
            return;
        }
        _updateWeather();
        _expireTimedEffects();
        // 重算到期的士气与光环效果，再处理回合初自动行动。
        recalcAllFlankingMorale();
        // 城市脱战自动回复：上一整轮没有挨攻城伤害才回复，HP=0的城市也会慢慢回满。
        for (const tile of gameState.tiles) {
            if (!tile.isCity || tile.hp >= tile.maxHp) continue;
            if (tile._campaignNoAutoRegen || tile._citySiegeDamageRound === roundIndexBeforeAdvance) continue;
            const cityHpBefore = tile.hp;
            tile.hp = Math.min(tile.maxHp, tile.hp + getCityRegenAmount(tile));
            const cityRegenAmount = tile.hp - cityHpBefore;
            if (cityRegenAmount > 0) {
                enqueueFloatText({
                    x: tile.x, y: tile.y, q: tile.q, r: tile.r,
                    value: cityRegenAmount, isCityHeal: true, timeLeft: 1000
                });
            }
            syncCityHpMirrors(tile, gameState.tileMap);
        }
        _resolveRainLightning();
        // 每5回合：全员免费对策卡（第5/10/15…回合发放）
        const roundNum = getRound(gameState);  // 1-indexed 回合数
        if (roundNum % 5 === 0 && gameState.cardDrawPile.length > 0) {
            const cardRecipients = (gameState.turnOrder || []).filter(key => key !== 'neutral');
            for (const key of cardRecipients) {
                const h = gameState.playerHands[key];
                // E3 纵横家合纵：手牌上限覆盖
                const hBonus = _getActiveDiplomatOverride(key)?.handSizeBonus || 0;
                if (!h || h.length >= CARD_SYSTEM_CONFIG.maxHandSize + hBonus) continue;
                if (gameState.cardDrawPile.length === 0) break;
                const card = gameState.cardDrawPile.pop();
                h.push(card);
                const cfg = TACTICAL_CARD_CONFIG[card];
                logMessage(`${gameState.factions?.[key]?.name || key}获得免费对策卡【${cfg?.name || card}】`);
            }
        }
        // E4 空军上校：空军卡改为金币消耗，不再发放燃料

        // 塞莱斯廷圣国【神谕】脉冲：每整轮结算一次
        oraclePulses = [];
        for (const campKey of Object.keys(gameState.factions || {})) {
            if (campKey === 'neutral') continue;
            if (hasCelestineSynergyActive(gameState, campKey)) {
                // 弹着延迟：神罚目标的血条/击杀爆炸（含残影）与光束弹着同刻
                const pulse = resolveOraclePulse(gameState, campKey, {
                    impactFxDelayMs: CELESTINE_ORACLE_PULSE_TIMING.impactMs
                });
                if (pulse) {
                    oraclePulses.push(pulse);
                    // 阶段跃迁时触发 Hero（stageChanged 由 resolveOraclePulse 检测）
                    if (pulse.stageChanged) {
                        emit('fx:celestineOracle', {
                            presentationEventId: 'celestine:' + campKey + ':' + pulse.stage,
                            stage: pulse.stage,
                            campKey,
                            activeRounds: pulse.activeRounds
                        });
                    }
                    if (pulse.smite || pulse.shield) {
                        const statueAnchor = getOracleStatueAnchor(gameState, campKey);
                        emit('fx:celestineOraclePulse', {
                            ...pulse,
                            statueX: statueAnchor?.x,
                            statueY: statueAnchor?.y
                        });
                    }
                }
            }
        }

        // 诺克提斯【血月·月蚀】：血月天气期间每整轮放血一次（神谕脉冲之后结算）。
        if (isBloodMoonWeatherActive(gameState)) {
            const hits = resolveBloodMoonBleed(gameState);
            const rising = !!gameState._bloodMoonRising;
            if (hits.length > 0) {
                bloodMoonBleeds = hits;
                for (const h of hits) {
                    if (h.x == null) continue;
                    gameState.damageTexts.push({
                        x: h.x, y: h.y, value: h.resolvedDamage ?? h.dmg, damageType: MAGIC_DAMAGE,
                        timeLeft: 1000, lastUpdate: performance.now()
                    });
                }
            }
            if (rising || hits.length > 0) {
                const anchor = gameState._bloodMoonAnchor || null;
                emit('fx:noctisBloodMoonBleed', {
                    presentationEventId: `bloodMoon:${getRoundIndex(gameState)}`,
                    rising, hits, anchor,
                    campKey: anchor?.campKey || null
                });
            }
            gameState._bloodMoonRising = false;
        }
    }

    // 用本回合的天气与视野选靶，包括回合初效果造成的视野变化。
    if (gameState.skirmishFog && _campKey(gameState.currentCamp) !== 'neutral') {
        updateFogOfWar(gameState, gameState.currentCamp);
    }
    const heavyStartedAt = performance.now();
    heavyCannonVolleys = withFloatTextImpactTiming(heavyStartedAt, HEAVY_CANNON_IMPACT_MS, () =>
        _resolveFrenchHeavyCannonTurnStartVolley(gameState.currentCamp, heavyStartedAt + HEAVY_CANNON_IMPACT_MS)
    );
    if (heavyCannonVolleys.length > 0) {
        for (const v of heavyCannonVolleys) {
            spawnHeavyCannonShell(v.fromX, v.fromY, v.toX, v.toY, v.isCrit, null, {
                startedAt: heavyStartedAt, dodged: v.dodged, wardBlocked: v.wardBlocked, splash: v.splash
            });
        }
        if (gameState.skirmishFog) _updateSkirmishFogAll();
    }
    recalcAllFlankingMorale();

    // 恢复 commanderInterface 引用
    setSpawnFxRef(origSpawn);
    setSpawnHealingChainRef(origHealingChain);

    // Common end-phase effects
    playSound('turnEnd');
    triggerTurnFlash(gameState.currentCamp.color);
    updateUI();
    logMessage(`轮到${gameState.currentCamp.name}行动`);
    emit('turn:started', { camp: gameState.currentCamp, campKey: _campKey(gameState.currentCamp), turnCounter: gameState.turnCounter });
    updateButtonColors();
    if (gameState.cardTargeting) { gameState.cardTargeting = null; hideTargetingBanner(); }
    clearselection({ preserveInspection: true });
    if (gameState.inspectionTarget) emit('client:inspectionRestored', gameState.selectedTile);
    broadcastAction('endTurn', {
        ...(soulRites.length ? { soulRites } : {}),
        cmdFxList: _endTurnCmdFxList.length > 0 ? _endTurnCmdFxList : null,
        healingChains: _healingChainDatas.length > 0 ? _healingChainDatas : null,
        rainLightning: _rainLightningFx,
        oraclePulses: oraclePulses?.length > 0 ? oraclePulses : null,
        bloodMoonBleeds: bloodMoonBleeds?.length > 0 ? bloodMoonBleeds : null,
        bloodMoonRising: !!gameState._bloodMoonRising || undefined,
        bloodMoonAnchor: gameState._bloodMoonAnchor || undefined,
        sunMoonTrigger: sunMoonTrigger || undefined,
        heavyCannonVolleys: heavyCannonVolleys.length > 0 ? heavyCannonVolleys : null,
        fireSeaTicks: fireSeaTicks.length > 0 ? fireSeaTicks : null,
        eagleSupplyEvent
    });
    // 天衡【日月天衡】充能触发：广播之后播本地 Hero 动画
    if (sunMoonTrigger) {
        emit('fx:tianhengBorrowDay', {
            presentationEventId: `sunMoon:${sunMoonTrigger.campKey}:${getRoundIndex(gameState)}`,
            campKey: sunMoonTrigger.campKey,
            affectedIds: sunMoonTrigger.affectedIds
        });
    }
}

export async function endTurn(options = {}) {
    if (gameState._campaignSequence) return;
    if (gameState._replayMode || gameState.gameOver || _turnProcessing) return;
    // 网络游戏中仅当前回合方可结束回合
    if (isNetworkGame() && !isMyTurn(gameState.currentCamp)) return;
    _turnProcessing = true;

    try {
        const currentFaction = gameState.factions?.[_campKey(gameState.currentCamp)];
        const isAITurn = _campKey(gameState.currentCamp) === 'neutral' ||
            (gameState.gameMode === 'pve' && gameState.currentCamp === gameState.aiOpponentCamp) ||
            (!isNetworkGame() && currentFaction?.controller === 'ai') ||
            (gameState.campaignMode && currentFaction?.controller !== 'human');
        const hasActionable = gameState.tiles.some(t =>
            t.unit && t.unit.camp === gameState.currentCamp && t.unit.canAct && !t.unit.isNewRecruit
        );
        if (hasActionable && !isAITurn && !options.skipConfirmation) {
            const confirmed = await showConfirm(
                `你仍有未行动的部队。\n确定要跳过行动，结束当前回合吗？`
            );
            if (!confirmed) return;
        }

        await _doEndTurnPhase();

        // 遭遇战热座模式：切换玩家时显示过渡遮罩
        const isLocalSkirmish = gameState.skirmishFog && !isNetworkGame() && gameState.gameMode !== 'pve';
        if (isLocalSkirmish) {
            const nextCamp = gameState.currentCamp;
            if (_campKey(nextCamp) !== 'neutral') {
                await _showTurnTransition(nextCamp);
            }
        }

        // 链式处理 AI 回合（对手 AI → 中立 AI），直到人类回合
        for (let i = 0; i < Math.max(3, (gameState.turnOrder?.length || 0) + 1); i++) {
            if (gameState.gameOver) break;

            const currentKey = _campKey(gameState.currentCamp);
            const currentFaction = gameState.factions?.[currentKey];
            const isAIOpponent = currentKey !== 'neutral' && !gameState.aiActing && (
                (gameState.gameMode === 'pve' && gameState.currentCamp === gameState.aiOpponentCamp)
                || (gameState.campaignMode && currentFaction?.controller === 'ai')
                || (isNetworkGame() && currentFaction?.controller === 'ai' && _isNetworkAiDriver())
                || (!isNetworkGame() && currentFaction?.controller === 'ai')
            );
            const isNeutral = currentKey === 'neutral' &&
                !gameState.aiActing && !_neutralAiLock;
            const isScripted = gameState.campaignMode && currentFaction?.controller === 'scripted';

            if (isAIOpponent) {
                // PVE 对手 AI（按难度档分派 Optio / Legatus / Imperator）
                gameState.aiActing = true;
                try {
                    const { processOpponentTurn, getOpponentTurnWatchdogMs } = await import('./ai.js');
                    const watchdogMs = getOpponentTurnWatchdogMs(gameState.currentCamp);
                    await Promise.race([
                        processOpponentTurn(gameState.currentCamp),
                        new Promise((_, reject) => setTimeout(() => reject(new Error('AI_TIMEOUT')), watchdogMs))
                    ]);
                } catch (e) {
                    if (e && e.message === 'AI_TIMEOUT') {
                        logMessage('AI对手超时，强制结束回合');
                    } else {
                        logMessage('AI对手执行出错，跳过回合');
                    }
                    console.warn('AI opponent error:', e);
                } finally {
                    gameState.aiActing = false;
                }
                await new Promise(r => setTimeout(r, 2500));
                if (!gameState.gameOver) await _doEndTurnPhase();

            } else if (isNeutral) {
                await _processNeutralTurn(isLocalSkirmish);

            } else if (isScripted) {
                await new Promise(resolve => setTimeout(resolve, 300));
                if (!gameState.gameOver) await _doEndTurnPhase();

            } else {
                break; // 人类回合
            }
        }
    } finally {
        _turnProcessing = false;
    }
}

// 自动化对局只推进一个阵营回合：复用完整回合结算，但不自动串行接管后续 AI，
// 以便运行器让每个玩家席位都使用同一档人格并逐席记录。
export async function advanceAutomatedTurn() {
    if (gameState.gameOver || _turnProcessing) return false;
    _turnProcessing = true;
    try {
        await _doEndTurnPhase();
        return true;
    } finally {
        _turnProcessing = false;
    }
}

/** 战役可由作者把任意 AI/剧情阵营排在回合队列首位；启动时完整处理该首回合。 */
export async function runCampaignOpeningTurn() {
    if (!gameState.campaignMode || gameState.gameOver || _turnProcessing) return;
    const faction = gameState.factions?.[_campKey(gameState.currentCamp)];
    if (!faction || faction.controller === 'human') return;

    if (faction.controller === 'ai') {
        gameState.aiActing = true;
        try {
            const { processOpponentTurn, getOpponentTurnWatchdogMs } = await import('./ai.js');
            const watchdogMs = getOpponentTurnWatchdogMs(gameState.currentCamp);
            await Promise.race([
                processOpponentTurn(gameState.currentCamp),
                new Promise((_, reject) => setTimeout(() => reject(new Error('AI_TIMEOUT')), watchdogMs))
            ]);
        } catch (error) {
            logMessage(error?.message === 'AI_TIMEOUT' ? 'AI 对手超时，跳过回合' : 'AI 对手执行出错，跳过回合');
            console.warn('Campaign opening AI error:', error);
        } finally {
            gameState.aiActing = false;
        }
    } else {
        await new Promise(resolve => setTimeout(resolve, 300));
    }
    if (!gameState.gameOver) await endTurn({ skipConfirmation: true });
}

// 中立 AI 回合（Claude 防御型人格）：执行 AI 行动后推进回合。
// 调用方负责 _turnProcessing 互斥（endTurn 链 / resumeNeutralTurnIfNeeded）。
async function _processNeutralTurn(isLocalSkirmish) {
    const neutralCamp = campFromKey('neutral', gameState);
    const neutUnits = gameState.tiles.filter(t => t.unit && t.unit.camp === neutralCamp);
    const hasNeutralUnits = neutUnits.some(t => t.unit.canAct);
    const hasNeutralCities = gameState.tiles.some(t => t.isCity && t.camp === neutralCamp && !t.unit);
    if (hasNeutralUnits || hasNeutralCities) {
        // 遭遇战热座：中立 AI 回合也遮罩，防止两边玩家偷看
        let neutralOverlay = null;
        if (isLocalSkirmish) {
            const overlay = document.getElementById('turnTransitionOverlay');
            const text = document.getElementById('turnTransitionText');
            text.textContent = '中立回合';
            text.style.color = '#888';
            overlay.classList.add('show');
            neutralOverlay = overlay;
        }
        _neutralAiLock = true;
        gameState.aiActing = true;
        try {
            const { processNeutralTurn } = await import('./ai.js');
            await Promise.race([
                processNeutralTurn(),
                new Promise((_, reject) => setTimeout(() => reject(new Error('AI_TIMEOUT')), 18000))
            ]);
        } catch (e) {
            if (e && e.message === 'AI_TIMEOUT') {
                logMessage('中立AI超时 强制结束回合');
            } else {
                logMessage('中立AI执行出错 跳过回合');
            }
            console.warn('Neutral AI error:', e);
        } finally {
            gameState.aiActing = false;
            _neutralAiLock = false;
            if (neutralOverlay) neutralOverlay.classList.remove('show');
        }
        notify('本轮行动完毕 即将进入下一轮', 'info');
        logMessage('本轮行动完毕 即将进入下一轮');
        await new Promise(r => setTimeout(r, 2500));
    }
    // 无论如何都要推进回合
    if (!gameState.gameOver) await _doEndTurnPhase();
}

// 本机是否为中立回合驱动方。本地模式恒为真；联机时中立 AI 没有自己的客户端，
// 由回合序上最后一名存活玩家的客户端代理执行（与服务器校验规则一致）。
function _isNeutralDriverClient() {
    if (!isNetworkGame()) return true;
    const surrenderedKeys = gameState.surrenderedCamps.map(_campKey);
    let driverRole = neutralDriverRole({
        turnOrder: gameState.turnOrder,
        roleAssignments: gameState.roleAssignments,
        surrenderedCampKeys: surrenderedKeys
    });
    // 中立驱动方落在 AI 占位席位（无真实客户端）时，由房间驱动端（房主 player1）一并代理，
    // 与服务器对 AI 席位/中立回合的放行规则保持一致。出生席位随机分配后需先翻译到阵营键。
    const driverCampKey = driverRole ? (gameState.roleAssignments?.[driverRole] || driverRole) : driverRole;
    if (driverCampKey && gameState.factions?.[driverCampKey]?.controller === 'ai') driverRole = 'player1';
    return getMyRole() === driverRole;
}

// 中立回合接管兜底：投降把回合直切中立、联机重连/状态同步后落在中立回合时调用。
// 正常结束回合的 AI 链在 endTurn 内部完成；此入口只在“无人驱动”时接手，
// 由 _turnProcessing / aiActing / _neutralAiLock 三重互斥防止与 endTurn 链并跑。
export async function resumeNeutralTurnIfNeeded() {
    if (gameState.gameOver || _turnProcessing) return;
    if (_campKey(gameState.currentCamp) !== 'neutral') return;
    if (gameState.aiActing || _neutralAiLock) return;
    if (!_isNeutralDriverClient()) return;
    _turnProcessing = true;
    try {
        await _processNeutralTurn(false);
    } finally {
        _turnProcessing = false;
    }
}

// 本机是否为联机 AI 席位的驱动端。AI 占位席位没有真实客户端，
// 由房主（player1）客户端代理执行其回合并广播；服务器据此放行。
function _isNetworkAiDriver() {
    return isNetworkGame() && getMyRole() === 'player1';
}

// 联机 AI 席位回合接管兜底：远端动作/状态同步/开局把回合落到 AI 席位时，
// 由驱动端接手执行。与 resumeNeutralTurnIfNeeded 同一套互斥语义，
// 防止与 endTurn 链并跑；连续的 AI 席位与中立回合在此一并推进。
export async function resumeNetworkAiTurnIfNeeded() {
    if (!isNetworkGame() || gameState.gameOver || _turnProcessing) return;
    if (gameState.aiActing || _neutralAiLock) return;
    if (!_isNetworkAiDriver()) return;
    const startKey = _campKey(gameState.currentCamp);
    if (startKey === 'neutral') return; // 中立走 resumeNeutralTurnIfNeeded
    if (gameState.factions?.[startKey]?.controller !== 'ai') return;
    _turnProcessing = true;
    try {
        for (let i = 0; i < Math.max(3, (gameState.turnOrder?.length || 0) + 1); i++) {
            if (gameState.gameOver) break;
            const currentKey = _campKey(gameState.currentCamp);
            if (currentKey === 'neutral') {
                await _processNeutralTurn(false);
                continue;
            }
            if (gameState.factions?.[currentKey]?.controller !== 'ai') break; // 回到真人回合
            gameState.aiActing = true;
            try {
                const { processOpponentTurn, getOpponentTurnWatchdogMs } = await import('./ai.js');
                const watchdogMs = getOpponentTurnWatchdogMs(gameState.currentCamp);
                await Promise.race([
                    processOpponentTurn(gameState.currentCamp),
                    new Promise((_, reject) => setTimeout(() => reject(new Error('AI_TIMEOUT')), watchdogMs))
                ]);
            } catch (e) {
                if (e && e.message === 'AI_TIMEOUT') {
                    logMessage('AI对手超时，强制结束回合');
                } else {
                    logMessage('AI对手执行出错，跳过回合');
                }
                console.warn('Network AI seat error:', e);
            } finally {
                gameState.aiActing = false;
            }
            await new Promise(r => setTimeout(r, 2500));
            if (!gameState.gameOver) await _doEndTurnPhase();
        }
    } finally {
        _turnProcessing = false;
    }
}

// ===== 招募 =====================
export function recruitUnit(type) {
    if (gameState._replayMode) return false;
    if (gameState.campaignMode && !isMechanicEnabled(gameState, 'recruitment')) { notifyRule('本关尚未开放招募', 'info'); return; }
    if (gameState.currentCamp?.canRecruit === false) { notifyRule('该阵营在本关禁止招募', 'info'); return; }
    if (gameState.gameOver) return;
    if (type === 'carrier') { notifyRule('航母暂不开放港口招募', 'info'); return; }
    const config = UNIT_CONFIG[type];
    if (!config) { notifyRule('未知兵种', 'error'); return; }
    const currentPlayerKey = _campKey(gameState.currentCamp);

    if (isUniqueCultureUnit(type)) {
        const expectedUnique = getCultureUniqueUnitType(getActiveCultureId(gameState, gameState.currentCamp));
        if (expectedUnique !== type) {
            notifyRule('当前阵营无法招募该特色兵种', 'error');
            return;
        }
        const capStatus = getUniqueRecruitmentStatus(gameState, gameState.currentCamp, type);
        if (!capStatus.allowed) {
            notifyRule(`已达到${config.name}的在场上限（${capStatus.limit}支）`, 'info');
            return;
        }
    }

    if (!gameState.selectedCityTile) {
        notifyRule('请先选中己方控制的空城市或港口', 'error');
        return;
    }
    const selectedCityTile = gameState.selectedCityTile;
    if (selectedCityTile.camp !== gameState.currentCamp) {
        notifyRule('该地块不属于当前阵营 无法招募', 'error');
        return;
    }
    const navalRecruit = isRegularNavalUnit(type);
    const shoreBatteryRecruit = type === 'shoreBattery';
    const isCitySite = selectedCityTile.isCity && canUnitBeRecruitedAtSite(type, 'city');
    const isPortSite = selectedCityTile.isPort && isWaterTile(selectedCityTile)
        && isPortOperationalFor(selectedCityTile, gameState.currentCamp, gameState)
        && canUnitBeRecruitedAtSite(type, 'port');
    const validRecruitSite = shoreBatteryRecruit
        ? canBuildShoreBatteryAt(selectedCityTile, gameState.currentCamp, gameState)
        : (isCitySite || isPortSite);
    if (!validRecruitSite) {
        notifyRule(navalRecruit
            ? '舰船只能在已启用的己方港口招募'
            : shoreBatteryRecruit
                ? '请选择符合建造条件的己方临海空地'
                : '该兵种无法在此地块招募', 'error');
        return;
    }
    if (!canUnitOccupyTile({ type, config }, selectedCityTile, gameState)) {
        notifyRule(navalRecruit ? '舰船只能在港口招募' : '该兵种无法部署在此地形', 'error');
        return;
    }
    if (isCityDisabled(selectedCityTile)) {
        notifyRule('该城市城防已被攻破 无法招募', 'error');
        return;
    }
    if (selectedCityTile.unit) {
        notifyRule('该地块已有单位驻守', 'error');
        return;
    }
    const discountedBaseCost = getHistoricalRecruitCost(config.cost, gameState, gameState.currentCamp, type);
    let effectiveCost = getCommanderRecruitCost(discountedBaseCost, gameState, gameState.currentCamp);
    if (gameState.playerGold[currentPlayerKey] < effectiveCost) {
        notifyRule('资金不足', 'error');
        return;
    }

    gameState.playerGold[currentPlayerKey] -= effectiveCost;
    const recruitedUnit = new Unit(type, gameState.currentCamp, selectedCityTile, true);
    if (gameState._royalOrder) emit('match:unitRecruited', { unit: recruitedUnit });
    if (getArtilleryCostDiscount(gameState, gameState.currentCamp, type) > 0) presentHistoricalPassive('soviet', selectedCityTile);
    if (shoreBatteryRecruit) {
        setDefenseBuildingBuilt(recruitedUnit,gameState);
        recordShoreBatteryBuilt(gameState, gameState.currentCamp);
        presentFortificationBuilt(selectedCityTile,'shoreBattery');
    }
    triggerRecruitFlash(selectedCityTile.x, selectedCityTile.y);
    spawnRecruitEffect(selectedCityTile.x, selectedCityTile.y);
    logMessage(`${gameState.currentCamp.name}成功招募${config.name}，-$${effectiveCost}`);
    gameState.selectedCityTile = null;

    gameState.goldTexts.push({
        x: selectedCityTile.x, y: selectedCityTile.y,
        value: effectiveCost, prefix: '-', color: '#ff5555', shadowColor: '#661111',
        timeLeft: 1800, lastUpdate: performance.now()
    });
    spawnGoldParticles(selectedCityTile.x, selectedCityTile.y, '#cc5555');
    recalcAllFlankingMorale();
    if (gameState.skirmishFog) _updateSkirmishFogAll();
    updateUI();
    broadcastAction('recruit', { type, x: selectedCityTile.x, y: selectedCityTile.y, q: selectedCityTile.q, r: selectedCityTile.r });
}

// ===== E5 补员系统 =====================

export function reinforceUnit(unit) {
    return withMatchAction('reinforce', () => _reinforceUnit(unit));
}

function _reinforceUnit(unit) {
    if (!unit || !unit.tile) return;
    const free=isFreeReinforcementAtTile(unit,gameState);
    if (!free && gameState.campaignMode && !isMechanicEnabled(gameState, 'reinforcement')) { notifyRule('本关尚未开放补员', 'info'); return; }
    const tile = unit.tile;
    if (unit.camp !== gameState.currentCamp) { notifyRule('只能为己方单位补员', 'error'); return; }
    if (!canReinforceAtTile(unit, gameState)) {
        notifyRule(unit.type === 'us_marine' ? '需在己方城市、占据的村庄或己方已启用的港口补员' : '需在己方城市或占据的村庄补员', 'error');
        return;
    }
    if (tile._reinforcedThisTurn) { notifyRule('该地块本回合已补员', 'error'); return; }
    // aiActing：联机中立回合由驱动方客户端代理 AI 补员，需绕过“非本方回合”拦截；人类点击不受影响
    if (isNetworkGame() && !gameState.aiActing && !isMyTurn(gameState.currentCamp)) { notifyRule('对手回合', 'error'); return; }

    const healAmt = Math.min(Math.floor(unit.maxHp * 0.50), getKmtReinforceDeficit(unit, gameState));
    if (healAmt <= 0) return;
    const costScale = getCulturalReinforceCostScale(gameState, tile, gameState.currentCamp);
    const cost = free ? 0 : getHistoricalCost(computeHealGoldCost(unit.config.cost, healAmt, unit.maxHp, costScale), gameState, unit.camp);
    const currentPlayerKey = _campKey(gameState.currentCamp);
    if (gameState.playerGold[currentPlayerKey] < cost) { notifyRule('资金不足', 'error'); return; }

    const actualHeal = unit.heal(healAmt, { allowReinforce: true });
    if (!free && actualHeal > 0 && costScale < 1) presentHistoricalPassive(tile.isVillage ? 'cpc' : 'kmt', tile);
    if (actualHeal <= 0) { notifyRule('该单位当前无法通过补员恢复生命', 'error'); return; }
    gameState.playerGold[currentPlayerKey] -= cost;
    tile._reinforcedThisTurn = true;
    spawnReinforceEffect(tile.x, tile.y, actualHeal, {paid:!free});
    logMessage(`补充兵员：${unit.config.name} +${actualHeal}HP${free ? '' : '，-$'+cost}`);
    recalcAllFlankingMorale();
    updateUI();
    broadcastAction('reinforce', { unitId: unit.id, healAmt: actualHeal, cost, x: tile.x, y: tile.y });
}

// 港口维修：与「补充兵员」同构的主动付费治疗，面向停靠己方港口的常规舰船。
export function repairShipAtPort(unit) {
    return withMatchAction('repairShip', () => _repairShipAtPort(unit));
}

function _repairShipAtPort(unit) {
    if (!unit || !unit.tile || unit.hp >= unit.maxHp) return;
    const tile = unit.tile;
    if (!canRepairShipAtPort(unit, gameState)) { notifyRule('需在己方港口维修舰船', 'error'); return; }
    if (unit.camp !== gameState.currentCamp) { notifyRule('只能维修己方舰船', 'error'); return; }
    if (tile._reinforcedThisTurn) { notifyRule('该港口本回合已维修', 'error'); return; }
    // 与补员一致：联机中立回合由驱动方代理，人类点击需在本方回合。
    if (isNetworkGame() && !gameState.aiActing && !isMyTurn(gameState.currentCamp)) { notifyRule('对手回合', 'error'); return; }

    const healAmt = Math.min(Math.floor(unit.maxHp * 0.50), unit.maxHp - unit.hp);
    if (healAmt <= 0) return;
    const baseCost = computeHealGoldCost(unit.config.cost, healAmt, unit.maxHp);
    const cost = getHistoricalCost(baseCost, gameState, unit.camp);
    const currentPlayerKey = _campKey(gameState.currentCamp);
    if (gameState.playerGold[currentPlayerKey] < cost) { notifyRule('资金不足', 'error'); return; }

    const actualHeal = unit.heal(healAmt, { allowReinforce: true });
    if (actualHeal <= 0) return;
    if (cost < baseCost) presentHistoricalPassive('usa', tile);
    gameState.playerGold[currentPlayerKey] -= cost;
    tile._reinforcedThisTurn = true;
    spawnReinforceEffect(tile.x, tile.y, actualHeal);
    logMessage(`港口维修：${unit.config.name} +${actualHeal}HP，-$${cost}`);
    updateUI();
    broadcastAction('repairShip', { unitId: unit.id, healAmt: actualHeal, cost, x: tile.x, y: tile.y });
}

// ===== 移动范围计算 =====================

// Check if a tile is in enemy Zone of Control (adjacent to a unit that can
// actually threaten this movement surface).
function _isInEnemyZoC(tile, friendlyCamp, movingUnit = null, ignoreHiddenEnemies = false) {
    const map = gameState.tileMap;
    for (const [dq, dr] of HEX_NEIGHBORS) {
        const neighbor = map.get(`${tile.q + dq},${tile.r + dr}`);
        const enemy = neighbor?.unit;
        if (!enemy || !canAttack(gameState, enemy.camp, friendlyCamp)) continue;
        if (!isUnitVisibleToCamp(enemy, friendlyCamp, gameState)) continue;
        if (ignoreHiddenEnemies
            && getPresentedTileVisibilityState(neighbor, friendlyCamp, gameState) !== 'visible') continue;
        if (!movingUnit
            || isRangedCombatAttack(enemy)
            || canUnitOccupyTile(enemy, tile, gameState)) return true;
    }
    return false;
}

// BFS pathfinding. The fog-safe presentation pass ignores information supplied
// only by unseen units so the range silhouette cannot disclose an ambush.
function _computeMovableTiles(unit, fogSafePreview = false, breachedCity = null) {
    if (unit._campaignCanMove === false) return { tiles: [], parents: new Map() };
    // 无人机：实时检查信号范围，同步士气状态（不刷新其他无人机）
    if (unit._isDrone) {
        const inSignal = isDroneInSignal(gameState, unit);
        if (!fogSafePreview) unit.morale = inSignal ? 2 : 0;
        if (!inSignal) return { tiles: [], parents: new Map() };
    }
    if (unit.morale === 0 || unit._imprisoned || unit._isImmobile || isHeavyCannonDeployed(unit)
        || unit._heavyCannonAutoFiredThisTurn || isPortGuarded(unit, gameState)) {
        return { tiles: [], parents: new Map() };
    }

    const speed = unit.remainingMP;
    const startTile = unit.tile;
    const friendlyCamp = unit.camp;
    const map = gameState.tileMap;
    if (!startTile || !canUnitOccupyTile(unit, startTile, gameState)) {
        return { tiles: [], parents: new Map() };
    }

    // BFS 全程不变的因素在循环前一次性结算：
    // 1) 无人机信号源（天眼本体位置）——避免内层每格全板扫描天眼
    // 2) 停滞者缚足力场源——惰性收集一次（通常0~2个），内层只做距离判定
    const droneSignalTile = unit._isDrone
        ? (_findTianyanUnit(gameState, unit.camp)?.tile || null)
        : null;
    let snareSources = null;
    const getSnareSources = () => {
        if (snareSources === null) snareSources = collectSnareSources(gameState.tiles, friendlyCamp);
        return snareSources;
    };

    // BFS queue: [tile, remainingMP, cameFromZoC]
    const startInZoC = _isInEnemyZoC(startTile, friendlyCamp, unit, fogSafePreview);
    const queue = [{ tile: startTile, remaining: speed, fromZoC: startInZoC }];
    const visited = new Map();
    visited.set(startTile, { remaining: speed, fromZoC: startInZoC, parent: null });
    const result = [];

    let head = 0;
    while (head < queue.length) {
        const { tile: cur, remaining: curRem, fromZoC: curFromZoC } = queue[head++];
        if (cur !== startTile) result.push(cur);

        for (const [dq, dr] of HEX_NEIGHBORS) {
            const neighbor = map.get(`${cur.q + dq},${cur.r + dr}`);
            if (!neighbor) continue;
            if (unit._specializationAttackSpent && neighbor.isCity) continue;
            if (neighbor.unit) {
                const blockerVisible = isUnitVisibleToCamp(neighbor.unit, friendlyCamp, gameState);
                if (blockerVisible && (!fogSafePreview
                    || getPresentedTileVisibilityState(neighbor, friendlyCamp, gameState) === 'visible')) {
                    continue;
                }
            }
            if (isCitySiegeBlocked(neighbor, friendlyCamp, gameState)
                && (!breachedCity || getCityPoolTile(neighbor, map) !== breachedCity)) continue;
            if (unit._isDrone && (!droneSignalTile || hexDistance(droneSignalTile, neighbor) > DRONE_SIGNAL_RANGE)) continue;

            let stepCost = unit._isDrone ? 2 : (TERRAIN_CONFIG[neighbor.terrain]?.stepCost ?? 1);
            if (!unit._isDrone && isLandTravelTile(neighbor)) {
                if (unit.type === 'cpc_guerrilla') {
                    if (stepCost > 1) stepCost = 1;
                } else {
                    stepCost = Math.max(1, stepCost + getCulturalTerrainStepDelta(gameState, friendlyCamp, neighbor.terrain));
                }
            }
            const movementStep = resolveMovementStep(unit, cur, neighbor, gameState, { baseCost: stepCost });
            if (!movementStep.allowed) continue;
            stepCost = movementStep.cost;
            // 雨天泥泞：骑兵步耗+1，末步豁免失效（俄罗斯严冬铁卫豁免weatherEffects）
            const _isMuddyTarget = isMechanicEnabled(gameState, 'weatherEffects') && unit.type === 'cavalry'
                && !hasNegativeWeatherImmunity(gameState, friendlyCamp)
                && getEffectiveWeather(neighbor, friendlyCamp, gameState) === 'rain';
            if (_isMuddyTarget) stepCost += 1;
            // 星移减益区：处于敌方占星者3格内的敌对方额外+1（此处用于敌方 AI 移动计算）
            if (_isMuddyTarget && !fogSafePreview && getCommanderWeatherDebuff(neighbor, friendlyCamp, gameState)) stepCost += 1;
            // 停滞者【缚足】：每层行动消耗+2（力场源已在 BFS 前一次性收集）
            const snareLayers = fogSafePreview ? 0 : snareLayersFromSources(neighbor, getSnareSources());
            if (snareLayers > 0) stepCost += snareLayers * 2;
            if (curRem < 1) continue;
            // 末步豁免失效：泥泞/缚足下若行动力不足全额支付则无法到达
            if ((movementStep.requiresFullCost || _isMuddyTarget || snareLayers > 0)
                && curRem < stepCost) continue;
            let newRem = curRem >= stepCost ? curRem - stepCost : 0;
            if (Number.isFinite(movementStep.transportSpeedCap)) {
                newRem = Math.min(newRem, movementStep.transportSpeedCap);
            }
            // 渡河（无桥梁/浅滩）消耗所有剩余行动力
            if (movementStep.drainRemaining) newRem = 0;

            // Zone of Control: entering a ZoC tile costs all remaining MP (must stop)
            const neighborInZoC = _isInEnemyZoC(neighbor, friendlyCamp, unit, fogSafePreview);
            // Cannot move from one ZoC directly into another (prevents sliding along lines)
            if (curFromZoC && neighborInZoC && cur !== startTile) continue;
            if (neighborInZoC && !curFromZoC) {
                newRem = 0; // enter ZoC → must stop
            }

            const prev = visited.get(neighbor);
            if (prev && prev.remaining >= newRem) continue; // already reached with ≥ MP

            const entry = { remaining: newRem, fromZoC: neighborInZoC, parent: cur };
            visited.set(neighbor, entry);
            queue.push({ tile: neighbor, remaining: newRem, fromZoC: neighborInZoC });
        }
    }

    return { tiles: result, parents: visited };
}

export function getFogSafeMovableTiles(unit) {
    return _computeMovableTiles(unit, true).tiles;
}

export function getMovableTiles(unit) {
    return perfEnabled() ? measure('getMovableTiles', () => _getMovableTiles(unit)) : _getMovableTiles(unit);
}

export function canReachCityAfterBreach(unit, city) {
    return !!unit.canAct && !unit.isNewRecruit && !unit._isDrone
        && unit._campaignCanMove !== false && city.isCity && !city.unit
        && _computeMovableTiles(unit, false, city).tiles.includes(city);
}
function _getMovableTiles(unit) {
    if((unit?._pursuitBusyUntil||0)>performance.now()){
        gameState.moveParents=null;
        gameState._fogSafeMovablePreview=null;
        return [];
    }
    const exact = _computeMovableTiles(unit, false);
    gameState.moveParents = exact.parents;
    if (gameState.skirmishFog && unit?.id != null) {
        gameState._fogSafeMovablePreview = {
            unitId: unit.id,
            tiles: getFogSafeMovableTiles(unit)
        };
    } else {
        gameState._fogSafeMovablePreview = null;
    }
    return exact.tiles;
}

export function getAttackableTiles(unit, { forAiAction = false, automaticHeavyCannon = false, previewHeavyCannon = false, ignoreHeavyCannonAutoFiredLimit = false } = {}) {
    if (unit._campaignCanAttack === false || (unit._pursuitBusyUntil||0)>performance.now()) return [];
    if (unit.type === 'carrier' && isNeutralAi(unit.camp)) return [];
    if (unit.type === 'fr_heavy_cannon' && !previewHeavyCannon
        && (!automaticHeavyCannon || !isHeavyCannonDeployed(unit))) return [];
    // 无人机：实时检查信号范围，同步士气状态（不刷新其他无人机）
    if (unit._isDrone) {
        unit.morale = isDroneInSignal(gameState, unit) ? 2 : 0;
        if (unit.morale === 0) return [];
    }
    if (unit.morale === 0 || !isDefenseBuildingOperational(unit)) return [];
    if (unit.commander === 'martyr' && unit._martyrPrimed) return [];
    if (unit.type === 'carrier' && (!isMechanicEnabled(gameState, 'airCommands')
        || (isMechanicEnabled(gameState, 'weatherEffects') && !hasNegativeWeatherImmunity(gameState, unit.camp)
            && getEffectiveWeather(unit.tile, unit.camp, gameState) === 'fog'))) return [];
    if (unit._heavyCannonAutoFiredThisTurn && !previewHeavyCannon && !ignoreHeavyCannonAutoFiredLimit) return [];
if (unit._specializationAttackSpent) return [];
    let range = unit.getEffectiveRange?.() ?? unit.config.range;
    // 无人机固定射程2
    if (unit._isDrone) range = DRONE_RANGE;
    // 天气射程修正统一由 Unit.getEffectiveRange 结算，避免不同兵种与反击链重复/漏算。
    range = Math.max(1, Math.min(getAttackRangeCap(unit.type), range));
    const startTile = unit.tile;
    const minimumRange = getMinimumAttackRange(unit.type);
    const isRanged = isRangedCombatAttack(unit);
    const surfaceLegal = isRanged || canUnitOccupyTile(unit, startTile, gameState);
    const targets = surfaceLegal ? gameState.tiles.filter(tile => {
        const distance = hexDistance(tile, startTile);
        return distance >= minimumRange && distance <= range
            && (isRanged || (!isBoardWallBetween(gameState,startTile,tile) && !resolveRiverMovement(startTile, tile, gameState).blocked)) && (
            (tile.unit && (!campaignProtected(gameState,tile,tile.unit) || campaignBlocksAttack(gameState,tile,tile.unit))
                && canAttack(gameState, unit.camp, tile.unit.camp)
                && tile.unit._campaignTargetable !== false
                && canUnitTargetUnit(unit, tile.unit, gameState)
                && (isRanged || canUnitAssaultOccupiedTile(unit, tile, gameState)))
            || (isSiegeableCityTile(unit, tile, gameState) && (!tile._campaignStructure || isRanged || isLandTile(tile)))
        ) && canNeutralAttackTile(gameState, unit, tile);
    }) : [];
    // 遭遇战迷雾：只能攻击视野内的敌方单位
    if (gameState.skirmishFog && targets.length) {
        const isVisible = forAiAction ? isVisibleForAction : isTileVisible;
        return targets.filter(tile => isVisible(tile, unit.camp, gameState));
    }
    return targets;
}

// ===== 移动+攻击预演（连招） =====================

/**
 * 假想单位站在 fromTile 上时的合法攻击目标。临时换位后复用
 * getAttackableTiles，保证射程加成（山地炮兵/天气）、上舰形态、
 * 阵营视野过滤等规则永不与真实攻击分叉。fromTile 必须为空地块。
 */
export function getAttackableTilesFrom(unit, fromTile) {
    if (!unit?.tile || !fromTile || fromTile.unit) return [];
    if (fromTile === unit.tile) return getAttackableTiles(unit);
    const realTile = unit.tile;
    const realEmbarked = unit.isEmbarked;
    unit.tile = fromTile;
    if (isEmbarkableLandUnit(unit)) unit.isEmbarked = !isLandTravelTile(fromTile);
    try {
        return getAttackableTiles(unit);
    } finally {
        unit.tile = realTile;
        unit.isEmbarked = realEmbarked;
    }
}

/**
 * 计算「先移动到 B、再攻击 C」的连招预演方案。
 * 只纳入从当前位置无法直接攻击的目标；目标可见性由 getAttackableTiles
 * 内部的阵营视野过滤保证（视野基于移动前的真实局面，不含移动后新开视野）。
 * 每个目标绑定行动力花费最小的落点，同费优先保持更远的攻击距离。
 * 依赖 gameState.movableTiles / moveParents / attackableTiles 已按该单位刷新。
 */
export function computeChainAttackPlans(unit) {
    return perfEnabled() ? measure('computeChainAttackPlans', () => _computeChainAttackPlans(unit)) : _computeChainAttackPlans(unit);
}
function _computeChainAttackPlans(unit) {
    const empty = { tiles: [], plans: new Map() };
    if (!unit?.tile || !unit.canAct || unit.isNewRecruit) return empty;
    // 无人机的攻击合法性依赖信号区并伴随士气副作用，不做假想位评估
    if (unit._isDrone) return empty;
    if (unit._campaignCanAttack === false || unit._campaignCanMove === false) return empty;
    const movable = gameState.movableTiles;
    const parents = gameState.moveParents;
    if (!movable?.length || !(parents instanceof Map)) return empty;

    const directTargets = new Set(gameState.attackableTiles || []);
    const best = new Map(); // targetTile -> { via, cost, dist }
    for (const via of movable) {
        if (via.unit) continue;
        const entry = parents.get(via);
        if (!entry) continue;
        const cost = unit.remainingMP - entry.remaining;
        for (const targetTile of getAttackableTilesFrom(unit, via)) {
            if (directTargets.has(targetTile)) continue;
            const dist = hexDistance(via, targetTile);
            const prev = best.get(targetTile);
            if (!prev || cost < prev.cost || (cost === prev.cost && dist > prev.dist)) {
                best.set(targetTile, { via, cost, dist });
            }
        }
    }
    const plans = new Map();
    for (const [targetTile, choice] of best) plans.set(targetTile, choice.via);
    return { tiles: [...plans.keys()], plans };
}

/** 刷新连招预演状态；传 null 清空。选中、部分移动、乘胜续动后调用。 */
export function refreshChainAttackPlans(unit) {
    const result = unit ? computeChainAttackPlans(unit) : { tiles: [], plans: new Map() };
    gameState.chainAttackTiles = result.tiles;
    gameState.chainAttackPlans = result.plans;
}

export function refreshUnitActionRanges(unit, options) {
    const ready=!!(unit?.tile && unit.tile.unit===unit && unit.hp>0 && unit.canAct
        && !unit.isNewRecruit && unit._campaignCanAct!==false && !gameState.gameOver);
    if(ready && unit.remainingMP>0) {
        gameState.movableTiles=getMovableTiles(unit);
    } else {
        gameState.movableTiles=[];
        gameState.moveParents=null;
        gameState._fogSafeMovablePreview=null;
    }
    gameState.attackableTiles=ready ? getAttackableTiles(unit,options) : [];
    refreshChainAttackPlans(ready && gameState.selectedUnit===unit ? unit : null);
}

// ===== 移动 =====================

// Reconstruct path from BFS parent map
function _reconstructPath(parents, startTile, targetTile) {
    const path = [];
    let cur = targetTile;
    while (cur) {
        path.unshift(cur);
        if (cur === startTile) break;
        const entry = parents.get(cur);
        cur = entry ? entry.parent : null;
    }
    return path;
}

function triggerMovementMine(unit, targetTile, delayMs = 0) {
    // 地雷触发（特效对所有玩家广播）
    if (targetTile._minePlanted) {
        if (targetTile._mineType==='water' && isCampaignBridgeDeckTile(targetTile) && !isWaterborneUnit(unit)) return null;
        const mineCampKey = targetTile._mineCampKey;
        const unitCampKey = _campKey(unit.camp);
        if (mineCampKey !== unitCampKey) {
            const terrainDefense = getTransportBaseDefense(unit,gameState)
                ?? (TERRAIN_CONFIG[targetTile.terrain]?.defenseBonus || 0);
            const moraleDefense = isMechanicEnabled(gameState, 'morale')
                ? (MORALE_CONFIG[unit.morale]?.defBonus || 0)
                : 0;
            // 地雷/水雷非战斗触发：不走克制与暴击浮动，但完整读取单位自身及地形/将领/协同常规防御减伤（不无视护甲），护盾正常吸收。
            const totalDefense = terrainDefense
                + (unit.config.defense || 0)
                + (unit._rankPanelDefenseBonus || 0)
                + moraleDefense
                + getCommanderDefenseBonus(unit)
                + getCommanderAuraDefenseBonus(unit)
                + (unit.getCampaignDefenseBonus?.() || 0)
                + getFellowRobeDefenseBonus(unit, gameState)
                + getIrisNavalMedalDefense(gameState,unit) + getIrisArtilleryDefenseBonus(gameState,unit)
                + getKmtLinkDefenseBonus(unit, gameState, terrainDefense)
                + (hasAureliaOathEffect(unit, gameState) ? AURELIA_OATH_EFFECT.defenseBonusPct : 0);
            const multiplier = Math.max(
                COMBAT_BALANCE.defense.minimumMultiplier,
                1 - Math.min(COMBAT_BALANCE.defense.maximumReduction, applyWatcherDefense(gameState,unit,totalDefense))
            );
            const rawMineDmg = Math.round(100 * multiplier);
            const oldHp = unit.hp;
            if (delayMs > 0) {
                unit._hpBarDelayUntil = performance.now() + delayMs;
                unit._deferImpactFxUntil = unit._hpBarDelayUntil;
            }
            const damageResult = {};
            unit.applyDamage(rawMineDmg, { source: 'effect', effect: 'mine', sourceCampKey: mineCampKey, skipAura: true, impactDelayMs: delayMs, damageResult });
            const mineDmg = Math.max(0, oldHp - unit.hp);
            if (damageResult.amount > 0) enqueueResultFloatText({
                x: targetTile.x, y: targetTile.y, q: targetTile.q, r: targetTile.r,
                result:'damage', amount:damageResult.amount, isCrit: true, timeLeft: 900, delayMs
            });
            const playMine = () => {
                spawnDirectionalParticles(targetTile.x, targetTile.y + 10, targetTile.x, targetTile.y - 50, '#ff4400', 20);
                spawnDirectionalParticles(targetTile.x, targetTile.y + 10, targetTile.x, targetTile.y - 50, '#ffaa00', 12);
                spawnExplosionParticles(targetTile.x, targetTile.y, '#664400', 8);
                triggerScreenShake(6, 250);
                playSound('attack');
            };
            if (delayMs > 0) setTimeout(playMine, delayMs);
            else playMine();
            const mineName = targetTile._mineType === 'water' ? '水雷' : '地雷';
            logMessage(`💣 ${mineName}触发！${unit.camp.name}${unit.config.name}受到${mineDmg}伤害`);
            const result = { q: targetTile.q, r: targetTile.r, x: targetTile.x, y: targetTile.y, dmg: mineDmg, mineType: targetTile._mineType || 'land' };
            targetTile._minePlanted = false;
            targetTile._mineCampKey = null;
            targetTile._mineType = null;
            return result;
        }
    }

    return null;
}

export function moveUnit(unit, targetTile) {
    return withMatchAction('move', () => perfEnabled()
        ? measure('moveUnit', () => _moveUnit(unit, targetTile)) : _moveUnit(unit, targetTile));
}
function _moveUnit(unit, targetTile) {
    if (gameState._replayMode || gameState.gameOver) return;
    if (unit.camp !== gameState.currentCamp) return;
    const legalMoves = unit?.tile ? getMovableTiles(unit) : [];
    gameState.movableTiles = legalMoves;
    if (unit._campaignCanMove === false || unit.isNewRecruit || !unit.canAct || !legalMoves.includes(targetTile)
        || (targetTile.unit && isUnitVisibleToCamp(targetTile.unit, unit.camp, gameState))
        || (unit._specializationAttackSpent && targetTile.isCity)) {
        notifyRule('该单位本回合无法移动', 'error');
        return;
    }

    const fromX = unit.tile.x;
    const fromY = unit.tile.y;
    const fromQ = unit.tile.q;
    const fromR = unit.tile.r;

    // Reconstruct path for step-by-step animation; check hidden stealth ambushes along path
    const startTile = unit.tile;
    const pathTiles = _reconstructPath(gameState.moveParents, startTile, targetTile);
    const requestedDestination = { q: targetTile.q, r: targetTile.r };
    let ambushedBy = null;
    for (let i = 1; i < pathTiles.length; i++) {
        const stepTile = pathTiles[i];
        if (stepTile.unit && !isUnitVisibleToCamp(stepTile.unit, unit.camp, gameState)) {
            ambushedBy = stepTile.unit;
            targetTile = pathTiles[i - 1];
            pathTiles.length = i;
            break;
        }
    }
    if (ambushedBy && targetTile === startTile) {
        if (ambushedBy.type === 'submarine') ambushedBy._submarineAttackExposed = true;
        unit.remainingMP = 0;
        if(unit._irisWatcherMove) unit._irisWatcherMove.halted=true;
        unit.movedThisTurn = true;
        notifyRule('遭遇潜伏敌军！无法进入该地块', 'warn');
        logMessage(`⚠️ ${unit.camp.name}${unit.config.name}遭遇潜伏敌军，停止前进`);
        if (gameState.skirmishFog) _updateSkirmishFogAll();
        updateUI();
        broadcastAction('move', {
            unitId: unit.id, fromQ, fromR, q: fromQ, r: fromR, path: [{ q: fromQ, r: fromR, x: fromX, y: fromY }],
            requestedDestination, ambushed: true
        });
        return;
    }
    let embarkedDuringMove = false;
    let disembarkedDuringMove = false;
    let cursor = targetTile;
    while (cursor && cursor !== startTile) {
        const parent = gameState.moveParents.get(cursor)?.parent || null;
        if (parent) {
            const step=resolveMovementStep(unit,parent,cursor,gameState);
            embarkedDuringMove ||= step.embarking === true;
            disembarkedDuringMove ||= step.disembarking === true;
        }
        cursor = parent;
    }
    const path = pathTiles.map(({ q, r, x, y }) => ({ q, r, x, y }));
    const departureTile = unit.tile;
    unit.tile.unit = null;
    unit.tile = targetTile;
    targetTile.unit = unit;
    unit.movedThisTurn = true;
    unit.moveDistance += path.length - 1;
    unit.startMovePath?.(path);
    playSound('move');
    const marineLanding = unit.type === 'us_marine' && disembarkedDuringMove && isLandTile(targetTile);
    if (marineLanding) emit('fx:marineLanding', { q: targetTile.q, r: targetTile.r, x: targetTile.x, y: targetTile.y, delayMs: unit.movePathDuration || 0 });

    const mpEntry = gameState.moveParents.get(targetTile);
    if (mpEntry) unit.remainingMP = mpEntry.remaining;
    if (ambushedBy) {
        unit.remainingMP = 0;
        if(unit._irisWatcherMove) unit._irisWatcherMove.halted=true;
        notifyRule('遭遇敌军伏兵！行进被迫中止', 'warn');
        logMessage(`⚠️ ${unit.camp.name}${unit.config.name}在(${targetTile.q},${targetTile.r})遭遇伏兵，停止行进`);
    }
    if (isEmbarkableLandUnit(unit)) {
        const atLanding=Math.max(0,(unit.movePathStart || performance.now())+(unit.movePathDuration || 0)-performance.now());
        if (embarkedDuringMove) {
            unit._berserkerQixue = false;
            if (unit.commander === 'paladin' && unit._smiteReady) {
                const refund = unit._smiteCharged ? 2 : 1;
                unit._faith = Math.min(COMMANDER_BALANCE_CONFIG.paladin.balance.faithMax, (unit._faith || 0) + refund);
                unit._smiteReady = false;
                unit._smiteCharged = false;
                spawnPaladinOrbitBeams(unit.id, targetTile.x, targetTile.y, unit._faith);
            }
        }
        applyMovedTransportState(unit,gameState,atLanding,departureTile);
        if (!unit.isEmbarked && unit.commander === 'fallenAngel') {
            unit._fallen = COMMANDER_BALANCE_CONFIG.fallenAngel.balance.blackMoraleLevels.includes(unit.morale);
        }
    }
    clearPortDepartureState(unit, departureTile, targetTile);
    if (unit._isDrone || unit.commander === 'tianyan') refreshDroneSignal(gameState, unit.camp, {
        delayMs: Math.max(0,(unit.movePathStart || performance.now())+(unit.movePathDuration || 0)-performance.now())
    });

    // Simulation vision updates immediately so combat legality/network state
    // stay deterministic. Presentation keeps the old fog until the badge has
    // physically reached its destination, revealing terrain and occupants in
    // one coherent transition instead of flashing an empty tile first.
    if (gameState.skirmishFog) {
        const moveAnimationEndsAt = (unit.movePathStart || performance.now())
            + (unit.movePathDuration || 0);
        beginFogPresentationHold(
            gameState,
            unit.camp,
            Math.max(0, moveAnimationEndsAt - performance.now())
        );
        _updateSkirmishFogAll();
    }

    const _mineTrigger = triggerMovementMine(unit, targetTile);

    if (targetTile.isCity && !unit._isDrone) {
        unit.remainingMP = 0; // entering city ends movement
        if(unit._irisWatcherMove) unit._irisWatcherMove.halted=true;
        if (targetTile.camp !== unit.camp) {
            updateDistrictColor(targetTile, unit.camp, unit);
            _capturedCityOnMove = { q: targetTile.q, r: targetTile.r, campKey: _campKey(unit.camp) };
        }
    }
    if (targetTile.isPort && !unit._isDrone && capturePort(gameState, targetTile, unit)) {
        logMessage(`${unit.camp.name}占领了港口(${targetTile.q},${targetTile.r})`);
    }
    // Build the blue/attack rings only after the mine, city stop and port capture.
    refreshUnitActionRanges(unit,{forAiAction:Boolean(gameState.aiActing)});
    if(unit._isDrone && unit.morale===0) {
        clearselection({preserveInspection:gameState.aiActing});
    } else if(unit.remainingMP<=0 && gameState.attackableTiles.length===0 && unit._royalBadge!=='king') {
        unit.canAct=false;
        clearselection({preserveInspection:gameState.aiActing});
    } else if(unit.remainingMP>0) {
        gameState.selectionTime=performance.now();
    }
    // 尚书进驻城市：触发技能特效
    let _cmdFxForMove = null;
    if (targetTile.isCity && unit.commander === 'minister') {
        spawnMinisterDominionRing(targetTile.x, targetTile.y);
        spawnCommanderSkillEffect(targetTile.x, targetTile.y, '🎖️', '屯田');
        _cmdFxForMove = { x: targetTile.x, y: targetTile.y, glyph: '🎖️', label: '屯田' };
    }
    recalcAllFlankingMorale();
    updateRecruitCostDisplay(); // 尚书驻扎城市时及时刷新折扣
    const rankUpsMove = _pendingRankUps.splice(0);
    broadcastAction('move', {
        unitId: unit.id, fromX, fromY, fromQ, fromR, q: targetTile.q, r: targetTile.r, path, marineLanding,
        ...(ambushedBy ? { requestedDestination, ambushed: true } : {}),
        cmdFx: _cmdFxForMove, rankUps: rankUpsMove.length ? rankUpsMove : null,
        mineTrigger: _mineTrigger, capturedCity: _capturedCityOnMove
    });
    _capturedCityOnMove = null;
    emit('match:unitMoved', { unit, targetTile, fromX, fromY, fromQ, fromR, path });
}

// ===== 攻击 =====================
// 航母俯冲扫射：机炮子弹流在 ~500ms 开火、扫射约 280ms（500 + 12*24）。血条回缩/伤害数字/
// 击杀特效需延迟到子弹流抵达再触发，避免"扣血先于子弹流"。与扫射对策卡（executeAirCommand
// strafe，伤害延迟到动画尾段结算）同一时序取向。时长常量见 rules/attackPresentation.js
// 的 CARRIER_STRAFE_IMPACT_MS（联机重放共用）。
export function attackUnit(attackerUnit, targetUnit, options) {
    if (gameState._replayMode) return false;
    return perfEnabled() ? measure('attackUnit', () => _attackUnit(attackerUnit, targetUnit, options)) : _attackUnit(attackerUnit, targetUnit, options);
}
// One additional magic result on the primary target of a landed attack or
// counter. Splash and individual shells are not separate attacks.
function applyPurpleHeartImpact(attacker,target,tile,impactAt,publish,deferBloodRage) {
    const damage=getIrisPurpleHeartDamage(gameState,attacker,target);
    if(!damage)return false;
    const damageResult={};
    const killed=target.applyDamage(damage,{source:'true',attacker,effect:'irisPurpleHeart',
        impactDelayMs:Math.max(0,impactAt-performance.now()),damageResult,deferBloodRage});
    if(damageResult.amount>0)publish({x:tile.x+25,y:tile.y-17,q:tile.q,r:tile.r,
        value:damageResult.amount,damageType:damageResult.damageType,impactAt,timeLeft:900,purpleHeartImpact:true});
    return killed;
}

function enqueueAttackDamageText(entry, katyusha, shares) {
    if (!katyusha) return enqueueResultFloatText({ ...entry, result:'damage', amount:entry.value },
        { stagger: !Number.isFinite(entry.impactAt) });
    (shares || getKatyushaDamageShares(entry.value)).forEach((value, i) => {
        if (value > 0) enqueueResultFloatText({ ...entry, result:'damage', amount:value, delayMs: KATYUSHA_IMPACT_TIMES[i],
            impactAt:Number.isFinite(entry.impactAt) ? entry.impactAt - KATYUSHA_IMPACT_MS + KATYUSHA_IMPACT_TIMES[i] : undefined
        }, { stagger: false });
    });
}

function applyKatyushaBarrageDamage(attacker, target, damage, startedAt, isCrit = false, splash = false, irisChecked = false) {
    const before = target.hp;
    const initialMorale = target.morale;
    const checkMorale = isMechanicEnabled(gameState, 'morale');
    const damageShares = [0,0,0];
    let killed = false;
    // The barrage counts as one attack against each target, not a fresh roll per rocket.
    if (!irisChecked && target.tryIrisBloodlineDodge(gameState, {
        source:'ranged', attacker, impactDelayMs:Math.max(0, startedAt + KATYUSHA_IMPACT_TIMES[0] - performance.now()),
        durationMs:KATYUSHA_IMPACT_MS-KATYUSHA_IMPACT_TIMES[0]+175
    })) return {killed:false,hpShares:[0,0,0],damageShares,dodged:true};
    const hpShares = getKatyushaDamageShares(damage).map((share, index) => {
        if (!share || killed) return 0;
        const hpBeforeHit = target.hp;
        const impactDelayMs = KATYUSHA_IMPACT_TIMES[index];
        const damageResult = {};
        target._deferImpactFxUntil = startedAt + impactDelayMs;
        killed = splash
            ? target.applyDamage(share, { source: 'ranged', attacker, impactDelayMs, skipIrisBloodline:true, damageResult })
            : target.takeDamage(share, attacker, false, { isCrit, impactDelayMs, skipIrisBloodline:true, damageResult });
        damageShares[index] = damageResult.amount;
        if (!killed && checkMorale && target.morale > 0 && gameState.rng.chance(splash ? 0.10 : 0.20)) {
            const active = target._katyushaMoraleUntilTurn > gameState.turnCounter;
            target._katyushaMoraleDrop = (active ? target._katyushaMoraleDrop : 0) + 1;
            target._katyushaMoraleUntilTurn = getFreeResistanceTurnDeadline(gameState, target.camp);
            logMessage(target.morale === 0
                ? `💥 ${target.camp.name}${target.config.name}遭到【火力覆盖】震慑，陷入混乱`
                : `💥 ${target.camp.name}${target.config.name}遭到【火力覆盖】震慑，士气下降`);
        }
        return hpBeforeHit - target.hp;
    });
    stageKatyushaHealth(target, before, target.hp, startedAt, hpShares);
    if (!killed && target.morale !== initialMorale) spawnMoraleEffect(target);
    return { killed, hpShares, damageShares };
}

function resolveKatyushaSplash(attacker, center, startedAt, isCounter = false) {
    const hits = [];
    for (const [dq, dr] of HEX_NEIGHBORS) {
        const tile = gameState.tileMap.get(`${center.q + dq},${center.r + dr}`);
        const target = tile?.unit;
        if (!isCounter && tile?._campaignStructure) { damageCampaignStructure(gameState,tile,attacker.getEffectiveAttack()*attacker.config.splashPct,{kind:'area',attacker}); continue; }
        if (!target || target.hp <= 0 || !canAttack(gameState, attacker.camp, target.camp)
            || (!isCounter && !canNeutralAttackTile(gameState, attacker, tile))) continue;
        if (campaignProtected(gameState,tile,target)) {
            if (campaignBlocksAttack(gameState,tile,target)) presentCampaignWardBlock(gameState,tile,KATYUSHA_IMPACT_MS);
            continue;
        }
        if (target.rollDodge(gameState)) {
            target._triggerDodge(gameState, KATYUSHA_IMPACT_MS);
            continue;
        }
        const result = attacker._resolveDamage(attacker, target, attacker.config.splashPct, 0,
            false, isCounter, false, 0, 0, true);
        const damage = Math.round(result.dmg);
        if (damage <= 0) continue;
        const { killed, hpShares, damageShares, dodged } = applyKatyushaBarrageDamage(attacker, target, damage, startedAt, false, true);
        if (dodged) continue;
        const { q, r, x, y } = tile;
        enqueueAttackDamageText({ q, r, x, y, timeLeft: 900 }, true, damageShares);
        hits.push({ q, r, x, y, damage, killed, unitId: target.id, hpShares });
    }
    return hits;
}

function _attackUnit(attackerUnit, targetUnit, options) {
    if (gameState.gameOver) return;
    if (attackerUnit.camp !== gameState.currentCamp) return;
    const wardBlocked = campaignBlocksAttack(gameState, targetUnit?.tile, targetUnit);
    if (targetUnit && !wardBlocked && campaignProtected(gameState, targetUnit.tile, targetUnit)) return false;
    if (attackerUnit._campaignCanAttack === false || targetUnit._campaignTargetable === false) {
        notifyRule('当前剧情状态不允许攻击该目标', 'error');
        return;
    }
    if (!canAttack(gameState, attackerUnit.camp, targetUnit.camp)) {
        notifyRule('不能攻击自身或盟军单位', 'error');
        return;
    }
    if (attackerUnit._isDrone) refreshDroneSignal(gameState, attackerUnit.camp);
    const legalTargets = attackerUnit?.tile ? getAttackableTiles(attackerUnit, options) : [];
    if (!options?.forAiAction) gameState.attackableTiles = legalTargets;
    if (!attackerUnit.canAct || !legalTargets.includes(targetUnit.tile)) {
        notifyRule('无法攻击：超出射程或单位已行动', 'error');
        return;
    }
    if (attackerUnit.type === 'submarine') {
        attackerUnit._submarineChargedAttack = attackerUnit._rank >= 1 && attackerUnit._submarineAttackExposed !== true;
        markSubmarineAttackExposed(attackerUnit, gameState);
    }

    const attackerStartTile = attackerUnit.tile;
    const holdPosition = options?.holdPosition || isNeutralAi(attackerUnit.camp);
    const fromX = attackerStartTile.x, fromY = attackerStartTile.y;
    const toX = targetUnit.tile.x, toY = targetUnit.tile.y;
    const primaryTargetTile = targetUnit.tile;
    const _hasSmite = isSmiteArmed(attackerUnit);
    const _smiteLabel = _hasSmite ? (attackerUnit._smiteCharged ? '至圣斩·誓约' : '至圣斩') : '';
    const qixueActive = isQixueArmed(attackerUnit);
    const qixueAttackCamp = attackerUnit.camp;
    const impactSpec = { fromX, fromY, x: toX, y: toY, q: primaryTargetTile.q, r: primaryTargetTile.r,
        sourceId: attackerUnit.id, sourceUnit: attackerUnit, targetId: targetUnit.id, charged: !!attackerUnit._smiteCharged };
    const attackBoard = gameState.tiles;

    // 战役模式才允许攻击触发外交变更（标准对局外交关系固定）
    if (gameState.campaignMode) {
        const relationBeforeAttack = getRelation(gameState, attackerUnit.camp, targetUnit.camp);
        if (relationBeforeAttack === 'neutral') {
            const change = setRelation(gameState, attackerUnit.camp, targetUnit.camp, 'enemy');
            if (change) {
                clearselection({ preserveInspection: gameState.aiActing });
                emit('match:diplomacyChanged', { ...change, reason: 'provokedByAttack' });
            }
        }
    }
    emit('match:combatStarted', {
        attackerId: attackerUnit.id, defenderId: targetUnit.id,
        attackerCamp: attackerUnit.camp, defenderCamp: targetUnit.camp
    });
    gameState._pendingAureliaOathEvents = [];
    gameState._pendingEagleSynergyEvents = [];

    const _executeAttack = () => withMatchAction('attack', () => withCampaignCombatAction(gameState,'attack',() => {
    const isCarrierStrafe = attackerUnit.type === 'carrier';

    // 包装 spawnFx 引用以捕获将领特效的 glyph/label
    const _atkOrigSpawn = spawnCommanderSkillEffect;
    let _atkCmdFxCapture = null;
    setSpawnFxRef((x, y, glyph, label) => {
        _atkCmdFxCapture = { x, y, glyph: glyph || '🎖️', label: label || '' };
        _atkOrigSpawn(x, y, glyph, label);
    });

    // 捕获至圣斩特效数据用于联机广播
    const _atkOrigGoldenBeam = spawnGoldenBeam;
    const _goldenBeamDatas = [];
    setSpawnGoldenBeamRef((x, y) => {
        _goldenBeamDatas.push({ x, y });
        _atkOrigGoldenBeam(x, y);
    });

    const _atkOrigBeamProjectiles = spawnPaladinBeamProjectiles;
    setSpawnBeamProjectilesRef((fromX, fromY, toX, toY, count) => {
        _atkOrigBeamProjectiles(fromX, fromY, toX, toY, count);
    });
    _killerMoraleChanged = false;
    // 鱼雷飞行需要时间：伤害数字/血条/爆炸统一延迟到弹体抵达时刻
    const attackPresentation = classifyAttackPresentation(attackerUnit);
    const isKatyusha = attackerUnit.type === 'ru_katyusha';
    const barrageStartedAt = performance.now();
    const _torpedoMs = attackPresentation === ATTACK_PRESENTATION.FIRE_TORPEDO
        ? getTorpedoFlightMs(fromX, fromY, toX, toY) : 0;
    // 航母扫射与鱼雷同理：把血条/伤害数字/击杀特效延迟到子弹流抵达。
    const _airStrafeMs = attackPresentation === ATTACK_PRESENTATION.FIRE_AIR_STRAFE
        ? CARRIER_STRAFE_IMPACT_MS : 0;
    const culturalImpactMs = attackerUnit.type === 'fr_heavy_cannon' ? HEAVY_CANNON_IMPACT_MS
        : attackerUnit.type === 'ru_katyusha' ? KATYUSHA_IMPACT_MS : 0;
    const nativeImpactMs = _torpedoMs || _airStrafeMs || culturalImpactMs
        || (attackerUnit.type === 'cpc_guerrilla' && !attackerUnit.isEmbarked ? CULTURE_STRIKE_TIMING.normalBullet
            : attackerUnit.type === 'us_marine' ? DRONE_PROJECTILE_IMPACT_MS : 0);
    const nativeContact = _nativeAttackImpactDelay(attackerUnit, primaryTargetTile, attackPresentation);
    const qixueRelease = qixueActive ? (attackPresentation === ATTACK_PRESENTATION.ASSAULT ? COMMANDER_WINDUP_MS - nativeContact : COMMANDER_WINDUP_MS) : 0;
    const pursuitCandidate = !isCarrierStrafe && attackerUnit.commander === 'centurion' && !attackerUnit._centurionTriggered;
    let pursuitContactMs = null, pursuitRelease = 0, pursuitAttackResult = null, pursuitKillResult = null;
    let _impactVisualMs = qixueActive ? qixueRelease + nativeContact : pursuitCandidate ? nativeContact : nativeImpactMs;
    const pursuitNumbers=[];
    const pursuitBloodRage=[];
    const incomingNumber=(entry,katyusha,shares)=>{
        if(pursuitCandidate) pursuitNumbers.push({entry,katyusha,shares});
        else enqueueAttackDamageText(entry,katyusha,shares);
    };
    const armPursuitPresentation = () => {
        pursuitRelease = COMMANDER_PURSUIT_RELEASE_MS;
        pursuitContactMs = pursuitRelease + nativeContact;
        _impactVisualMs = pursuitContactMs;
        const at = barrageStartedAt + pursuitContactMs;
        const busyUntil=at+COMMANDER_CONTACT_HOLD_MS;
        attackerUnit._pursuitBusyUntil=busyUntil;
        setTimeout(()=>{
            if(attackerUnit._pursuitBusyUntil!==busyUntil)return;
            delete attackerUnit._pursuitBusyUntil;
            if(gameState.tiles!==attackBoard || gameState.gameOver || attackerUnit.hp<=0)return;
            if(gameState.selectedUnit===attackerUnit)refreshUnitActionRanges(attackerUnit);
            emit('match:unitActionBudgetChanged',{unit:attackerUnit});
        },Math.max(0,busyUntil-performance.now()+1));
        const targets=[targetUnit,...specializationSplashResults.map(hit=>gameState.tileMap.get(hit.q+','+hit.r)?.unit)].filter(Boolean);
        for(const target of targets){
            target._hpBarDelayUntil=Math.max(target._hpBarDelayUntil||0,at);
            target._deferImpactFxUntil=Math.max(target._deferImpactFxUntil||0,at);
        }
        presentCommanderWindup('pursuit', { ...impactSpec, at:barrageStartedAt });
        presentCommanderContact('pursuit', { ...impactSpec, at, pursuitReleaseMs:0 });
        for(const ghost of gameState.unitDeathGhosts || []){
            if(ghost.unit===targetUnit)ghost.until=Math.max(ghost.until,at+COMMANDER_CONTACT_HOLD_MS);
        }
    };
    const onCurrentBoard = fn => () => { if (gameState.tiles === attackBoard) fn(); };
    // 飞行类攻击的击杀伴随特效（士气上升/斩将全军鼓舞等）统一延迟到弹着爆炸时刻
    const _deferImpactFx = (fn) => _impactVisualMs > 0 ? setTimeout(fn, _impactVisualMs) : fn();
    const ambush = isStealthGuerrilla(attackerUnit);
    const dodgeTiming = wardBlocked ? nativeContact + qixueRelease : isKatyusha
        ? qixueRelease + KATYUSHA_IMPACT_TIMES[0] : _impactVisualMs || nativeContact;
    const attackResult = attackerUnit.calculateDamage(targetUnit, dodgeTiming, {
        showDamageText: false,
        dodgeDurationMs:isKatyusha ? KATYUSHA_IMPACT_MS-KATYUSHA_IMPACT_TIMES[0]+175
            : _torpedoMs ? 680 : isCarrierStrafe ? 500 : undefined,
        damageMultiplier: ambush ? 1 + GUERRILLA_CONCEALMENT_CONFIG.ambushDamagePct : 1
    });
    if (ambush) endGuerrillaConcealment(attackerUnit);
    attackerUnit._banzaiFollowupTurn = null;
    attackerUnit._submarineChargedAttack = false;
    const attackDodged = !!attackResult.dodged;
    const attackPrevented = attackDodged || attackResult.wardBlocked === true;
    _attackDmg = attackResult.dmg; _attackIsCrit = attackResult.isCrit;
    if (!attackPrevented && attackResult.isCrit) attackerUnit.addXP(2);
    if (!attackPrevented && attackResult.dmg > 0) attackerUnit.addXP(1);
    // 诺克提斯【血潮】：本阵营对敌命中的「暴击伤害」（浮动超 1.00 部分）累计充能血月。
    // 攻击方为激活的诺克提斯阵营且目标敌对时才计；魔法伤害/平砍（floatMult≤1）天然记 0。
    if (!attackPrevented) {
        accrueBloodTideFromHit(gameState, {
            attacker: attackerUnit, target: targetUnit,
            dealt: Math.round(attackResult.dmg || 0), floatMult: attackResult.floatMult
        });
    }
    if (!attackPrevented && isCarrierStrafe && attackerUnit.commander === 'colonel' && !areCommanderMechanicsSuppressed(attackerUnit)) {
        const carrierCampKey = _campKey(attackerUnit.camp);
        if (!gameState._colonelAirStacks) gameState._colonelAirStacks = {};
        gameState._colonelAirStacks[carrierCampKey] = Math.min(
            COLONEL_AIR_MAX_STACKS,
            (gameState._colonelAirStacks[carrierCampKey] || 0) + 1
        );
    }
    const attackSound = () => {
        if (pursuitRelease) { playSound('crit'); return; }
        const soundPresentation = classifyAttackPresentation(attackerUnit);
        // 鱼雷发射阶段保持安静，explosion 只在弹体抵达目标时播放。
        if (soundPresentation !== ATTACK_PRESENTATION.FIRE_TORPEDO && attackerUnit.type !== 'fr_heavy_cannon'
            && !isKatyusha && attackerUnit.type !== 'cpc_guerrilla') {
            playSound(soundPresentation === ATTACK_PRESENTATION.FIRE_AIR_STRAFE
                ? 'airstrike'
                : soundPresentation === ATTACK_PRESENTATION.FIRE_TRACER
                ? 'machinegun'
                : soundPresentation === ATTACK_PRESENTATION.FIRE_CANNON
                    ? 'cannon'
                    : (attackResult.isCrit ? 'crit' : 'attack'));
        }
    };
    if (!_hasSmite && !pursuitCandidate) {
        if (qixueRelease) setTimeout(onCurrentBoard(attackSound), attackPresentation === ATTACK_PRESENTATION.ASSAULT ? _impactVisualMs : qixueRelease);
        else attackSound();
    }
    const isCrit = attackResult.isCrit;

    // 核心状态修改：扣血、击杀判定（先于视觉效果，保证广播时状态正确）
    // 无飞行时长的攻击清空遗留延迟标记，避免上一发鱼雷/弹流的时刻污染本次即时结算
    targetUnit._hpBarDelayUntil = (!attackPrevented && _impactVisualMs > 0) ? performance.now() + _impactVisualMs : 0;
    targetUnit._deferImpactFxUntil = (!attackPrevented && _impactVisualMs > 0) ? performance.now() + _impactVisualMs : 0;
    let isTargetDead = false;
    let hpDamageDealt = 0;
    let cityDamage = 0;
    let cityDamageIsCrit = false;
    const specializationSplashResults = [];
    let katyushaHpShares = null;
    let katyushaCounterHpShares = null;
    let katyushaCounterSplash = [];
    let extraSalvoResult = null;
    const qixueSplashResults = [];
    let qixueImpactMs = 0;
    let supportSplashEligible = false;
    let counterDodged = false, counterWardBlocked = false;
    let marineCounterDodged = false;
    let katyushaCounterDodged = false;
    let marineCounterWardBlocked = false, katyushaCounterWardBlocked = false;
    let ambushFx = null;

    if (qixueActive) {
        presentCommanderWindup('qixue', { ...impactSpec, at: barrageStartedAt });
        if (!attackPrevented) presentCommanderContact('qixue', { ...impactSpec, at: barrageStartedAt + _impactVisualMs });
    }
    if (!attackPrevented) {
        const hpBeforeDmg = targetUnit.hp;
        const damageResult = {};
        let barrageDamage;
        const strongholdImpactMs = _impactVisualMs || (attackPresentation === ATTACK_PRESENTATION.FIRE_CANNON
            ? getProjectileFlightMs(fromX, fromY, toX, toY)
            : attackPresentation === ATTACK_PRESENTATION.FIRE_TRACER ? DRONE_PROJECTILE_IMPACT_MS : 0);
        if (isKatyusha) {
            const barrage = applyKatyushaBarrageDamage(attackerUnit, targetUnit, attackResult.dmg, barrageStartedAt + qixueRelease, isCrit, false, true);
            isTargetDead = barrage.killed;
            katyushaHpShares = barrage.hpShares;
            barrageDamage = barrage.damageShares;
            damageResult.amount = barrageDamage.reduce((sum, damage) => sum + damage, 0);
        } else {
            isTargetDead = targetUnit.takeDamage(attackResult.dmg, attackerUnit, false, {
                isCrit: attackResult.isCrit, impactDelayMs: strongholdImpactMs, skipIrisBloodline:true, damageResult,
                deferBloodRage:pursuitCandidate ? publish=>pursuitBloodRage.push(publish) : undefined
            });
        }
        // takeDamage → applyDamage 内部已入列蓝色护盾数字；在此补入白色血量伤害数字
        hpDamageDealt = Math.max(0, hpBeforeDmg - targetUnit.hp);
        if (targetUnit._campaignHpLossCapRatio || hasIrisBloodline(targetUnit)) _attackDmg = hpDamageDealt;
        const primaryNumber = damageResult.amount > 0 && targetUnit.tile ? {
                x: targetUnit.tile.x, y: targetUnit.tile.y,
                q: targetUnit.tile.q, r: targetUnit.tile.r,
                value: damageResult.amount, isCrit: attackResult.isCrit, timeLeft: 900,
                delayMs: targetUnit._campaignHpLossCapRatio ? strongholdImpactMs : _impactVisualMs
        } : null;
        let purpleNumber;
        const contactAt = barrageStartedAt + qixueRelease + nativeContact;
        if (!isTargetDead && targetUnit.tile===primaryTargetTile) {
            isTargetDead=applyPurpleHeartImpact(attackerUnit,targetUnit,primaryTargetTile,contactAt,
                entry=>{purpleNumber=entry;},pursuitCandidate ? publish=>pursuitBloodRage.push(publish) : undefined);
            hpDamageDealt=Math.max(0,hpBeforeDmg-targetUnit.hp);
        }
        if (primaryNumber) incomingNumber(purpleNumber ? {...primaryNumber,impactAt:contactAt} : primaryNumber,isKatyusha,barrageDamage);
        if (purpleNumber) incomingNumber(purpleNumber,false);
        if (shouldDamageCityAlongsideGarrison(attackerUnit.tile, primaryTargetTile, gameState.tileMap)) {
            // 同一次攻击分别结算驻军与城市：城市重新掷浮动/暴击，只走攻击方火力与
            // 攻城增伤管线，不读取驻军兵种、地形、单位防御或城防庇护。
            const cityResult = _resolveGroundNavalSiegeDamage(attackerUnit, primaryTargetTile, { qixue: qixueActive });
            cityDamage = cityResult.damage;
            cityDamageIsCrit = cityResult.isCrit;
            if (cityDamage > 0) {
                const cityPoolBefore = getCityPoolTile(primaryTargetTile, gameState.tileMap);
                const cityPoolHpBefore = Math.max(0, cityPoolBefore?.hp || 0);
                const cityDamageResult={};
                damageCityWithFeedback(primaryTargetTile,cityDamage,gameState,{delayMs:strongholdImpactMs,
                    sourceCampKey:_campKey(attackerUnit.camp),air:attackerUnit.type==='carrier',damageResult:cityDamageResult});
                cityDamage=cityDamageResult.amount;
                const cityPoolTile = getCityPoolTile(primaryTargetTile, gameState.tileMap);
                if (cityPoolTile) cityPoolTile._citySiegeDamageRound = getRoundIndex(gameState);
                if (isKatyusha && cityPoolTile) stageKatyushaHealth(cityPoolTile, cityPoolHpBefore, cityPoolTile.hp, barrageStartedAt);
                // 鹰链：要塞单位（驻军/岸防炮等）顺带造成的城市结构伤害按血池剩余截断计入
                if (isEagleAirAttacker(attackerUnit) || isEagleFortressAttacker(attackerUnit)) {
                    creditEagleSynergyDamage(_campKey(attackerUnit.camp), Math.min(cityDamage, cityPoolHpBefore));
                }
                // 同步登记（含弹着延迟），同地块错峰由浮字队列接管，广播快照可完整捕获
                if (cityPoolTile?.hp < cityPoolHpBefore) incomingNumber({
                    x: toX + 20, y: toY + 8, q: primaryTargetTile.q, r: primaryTargetTile.r,
                    value: cityDamage,
                    isCityDamage: true, isCrit: cityDamageIsCrit,
                    timeLeft: 900, delayMs: _impactVisualMs
                }, isKatyusha);
            }
        }
        if (!isTargetDead && attackerUnit.specializationKey === 'fleetCruiser'
            && targetUnit.config?.movementDomain === 'naval' && !targetUnit.isEmbarked) {
            const chance = attackerUnit.getSpecializationAbility('extraSalvo') || 0;
            if (chance > 0 && gameState.rng.chance(chance)) {
                const salvoResult = attackerUnit.calculateDamage(targetUnit, 140+nativeContact, { baseMulti: 0.5, showDamageText: false });
                const damage = salvoResult.dodged || salvoResult.wardBlocked ? 0 : Math.max(1, Math.round(salvoResult.dmg));
                const damageResult = {};
                const killed = damage > 0
                    ? targetUnit.applyDamage(damage, { source: 'ranged', attacker: attackerUnit, isCrit: salvoResult.isCrit, skipIrisBloodline:true, damageResult })
                    : false;
                extraSalvoResult = { q: targetUnit.tile.q, r: targetUnit.tile.r, damage, killed, isCrit: !!salvoResult.isCrit };
                isTargetDead ||= killed;
                if (damageResult.amount > 0) {
                    enqueueResultFloatText({
                        x: toX, y: toY, q: targetUnit.tile.q, r: targetUnit.tile.r,
                        result:'damage', amount:damageResult.amount, isCrit: salvoResult.isCrit, timeLeft: 900
                    });
                }
            }
        }
        const culturalSplash = attackerUnit.config?.splashPct || 0;
        const supportSplashChance = attackerUnit.getSpecializationAbility('shoreSplashChance') || 0;
        supportSplashEligible = attackerUnit.specializationKey === 'supportCruiser'
            && isStrongpointTarget(targetUnit)
            && isLandTile(targetUnit.tile)
            && supportSplashChance > 0
            && gameState.rng.chance(supportSplashChance);
        const splashMultiplier = culturalSplash > 0 ? culturalSplash : supportSplashEligible ? 0.30 : 0;
        if (isKatyusha) {
            specializationSplashResults.push(...resolveKatyushaSplash(attackerUnit, primaryTargetTile, barrageStartedAt));
        } else if (splashMultiplier > 0) {
            let remainingSplashDamage = Math.max(0, Math.round(attackResult.dmg));
            for (const [dq, dr] of HEX_NEIGHBORS) {
                if (remainingSplashDamage <= 0) break;
                const splashTile = gameState.tileMap.get(`${primaryTargetTile.q + dq},${primaryTargetTile.r + dr}`);
                const splashUnit = splashTile?.unit;
                if (splashTile?._campaignStructure) {
                    remainingSplashDamage-=damageCampaignStructure(gameState,splashTile,Math.min(remainingSplashDamage,attackerUnit.getEffectiveAttack()*splashMultiplier),{kind:'area',attacker:attackerUnit});
                    continue;
                }
                if (!splashUnit || !canAttack(gameState, attackerUnit.camp, splashUnit.camp) || splashUnit.hp <= 0
                    || !canNeutralAttackTile(gameState, attackerUnit, splashTile)) continue;
                if (campaignProtected(gameState,splashTile,splashUnit)) {
                    if (campaignBlocksAttack(gameState,splashTile,splashUnit)) presentCampaignWardBlock(gameState,splashTile,culturalImpactMs);
                    continue;
                }
                if (splashUnit.rollDodge(gameState)) {
                    splashUnit._triggerDodge(gameState, culturalImpactMs);
                    continue;
                }
                const resolved = attackerUnit._resolveDamage(
                    attackerUnit, splashUnit, splashMultiplier, 0,
                    false, false, false, 0, 0, true
                );
                const damage = Math.max(1, Math.min(remainingSplashDamage, Math.round(resolved.dmg)));
                const damageResult = {};
                if (culturalImpactMs) {
                    splashUnit._hpBarDelayUntil = performance.now() + culturalImpactMs;
                    splashUnit._deferImpactFxUntil = splashUnit._hpBarDelayUntil;
                }
                const killed = splashUnit.applyDamage(damage, {
                    source: 'ranged', attacker: attackerUnit,
                    impactDelayMs: culturalImpactMs, damageResult
                });
                remainingSplashDamage -= damage;
                specializationSplashResults.push({
                    q: splashTile.q, r: splashTile.r, x: splashTile.x, y: splashTile.y,
                    damage, killed, unitId: splashUnit.id
                });
                if (damageResult.amount > 0) incomingNumber({
                    x: splashTile.x, y: splashTile.y, q: splashTile.q, r: splashTile.r,
                    value: damageResult.amount, timeLeft: 900, delayMs: culturalImpactMs
                }, false);
            }
        }
        if (qixueActive) {
            qixueImpactMs = strongholdImpactMs;
            qixueSplashResults.push(...resolveQixueFan(attackerUnit,attackerStartTile,primaryTargetTile,qixueImpactMs,qixueAttackCamp));
            attackerUnit._berserkerQixue = false;
        }
    } else if (qixueActive) {
        attackerUnit._berserkerQixue = false;
    }

    if (ambush) {
        const target = targetUnit.config.name;
        logMessage(wardBlocked
            ? `⚡ ${attackerUnit.camp.name}游击纵队发动【奇袭】，但被护盾格挡，行踪暴露`
            : attackDodged
            ? `⚡ ${attackerUnit.camp.name}游击纵队发动【奇袭】，但被${target}闪避，行踪暴露`
            : `⚡ ${attackerUnit.camp.name}游击纵队发动【奇袭】，对${target}造成${hpDamageDealt}伤害`);
    }

    // Final primary outcome is already known, including ward, shields,
    // rescue, multi-shell kill and scripted boss phase intercepts. The
    // native Centurion hooks run once; only a real proc gets a windup.
    if(pursuitCandidate) {
        if(!attackPrevented) {
            if(isTargetDead) pursuitKillResult=triggerCommanderOnKill(attackerUnit,targetUnit);
            else pursuitAttackResult=triggerCommanderOnAttackEx(attackerUnit,targetUnit,
                attackResult.dmg,attackResult.isCrit,false);
        }
        if(pursuitKillResult?.canActAgain || pursuitAttackResult?.canActAgain)armPursuitPresentation();
        for (const publish of pursuitBloodRage) publish(pursuitRelease);
        for(const {entry,katyusha,shares} of pursuitNumbers)
            enqueueAttackDamageText({...entry,delayMs:pursuitRelease+(entry.delayMs||0),
                impactAt:Number.isFinite(entry.impactAt) ? entry.impactAt+pursuitRelease : undefined},katyusha,shares);
        if(pursuitRelease) setTimeout(onCurrentBoard(attackSound),
            attackPresentation===ATTACK_PRESENTATION.ASSAULT ? pursuitContactMs : pursuitRelease);
        else attackSound();
    }
    const attackRelease=qixueRelease || pursuitRelease;
    let atkCmdResult = null, ctrCmdResult = null;
    try {
        const attackFx = () => {
        if (attackPresentation === ATTACK_PRESENTATION.FIRE_TORPEDO) {
            spawnTorpedo(fromX, fromY, toX, toY, isCrit, null, {noImpact:attackPrevented});
        } else if (attackPresentation === ATTACK_PRESENTATION.FIRE_AIR_STRAFE) {
            const carrierAntiAir = wardBlocked ? 1 : Math.min(COMBAT_BALANCE.defense.maximumReduction, attackResult.antiAir || 0);
            spawnAirstrikeEffect(toX, toY, [{ q: targetUnit.tile.q, r: targetUnit.tile.r, dmg: attackResult.dmg }], 'diveStrafe', targetUnit.tile.q, targetUnit.tile.r, null, null, attackerUnit.camp, performance.now(), { antiAir: carrierAntiAir });
            setTimeout(() => {
                playSound('machinegun');
                for (let i = 0; i < 12; i++) {
                    setTimeout(() => {
                        const muzzle = getDiveStrafeMuzzlePosition(toX, toY, 500 + i * 24);
                        spawnStrafeTracer(muzzle.x, muzzle.y, toX, toY);
                    }, i * 24);
                }
            }, 500);
            if (!attackPrevented) {
                setTimeout(onCurrentBoard(() => {
                    if (isCrit) {
                        const muzzle = getDiveStrafeMuzzlePosition(toX, toY, CARRIER_STRAFE_IMPACT_MS - 100);
                        triggerPhysicalCriticalImpact(toX, toY, muzzle.x, muzzle.y, 'shot');
                    }
                    triggerScreenShake(isCrit ? 6 : 3, isCrit ? 200 : 120);
                }), CARRIER_STRAFE_IMPACT_MS);
            }
        } else if (attackPresentation === ATTACK_PRESENTATION.FIRE_CANNON) {
            const impact = attackPrevented ? null : () => {
                if (!isCrit) triggerAttackFlash(toX, toY, false);
                triggerRecoil(fromX, fromY, toX, toY);
                spawnDirectionalParticles(fromX, fromY, toX, toY, '#ff8844', isCrit ? 8 : 4);
                triggerScreenShake(isCrit ? 6 : 3, isCrit ? 200 : 120);
            };
            if (attackerUnit.type === 'ru_katyusha') {
                spawnKatyushaBarrage(fromX, fromY, toX, toY, isCrit, impact, {
                    startedAt: barrageStartedAt + attackRelease, splash: specializationSplashResults,
                    dodged: attackDodged, wardBlocked, muteFire: Boolean(pursuitRelease)
                });
            } else if (attackerUnit.type === 'fr_heavy_cannon') {
                spawnHeavyCannonShell(fromX, fromY, toX, toY, isCrit, null, {
                    dodged: attackDodged, wardBlocked, splash: specializationSplashResults, muteFire: Boolean(pursuitRelease)
                });
            } else {
                // 巡洋舰平时单发单响；制海型追加齐射 / 支援型溅射触发时，
                // 由下方各自分支补第二发炮弹 + 第二声开炮，视觉与音效统一。
                spawnProjectile(fromX, fromY, toX, toY, isCrit, impact, {noImpact:attackPrevented});
            }
        } else if (attackPresentation === ATTACK_PRESENTATION.FIRE_TRACER) {
            if (attackerUnit.type === 'cpc_guerrilla' && attackerUnit.isEmbarked && !pursuitRelease) playSound('guerrillaShot');
            (attackerUnit.type === 'cpc_guerrilla' && !attackerUnit.isEmbarked ? spawnGuerrillaBullet : spawnDroneProjectile)(fromX, fromY, toX, toY, isCrit, attackPrevented ? null : () => {
                if (!isCrit) triggerAttackFlash(toX, toY, false);
                spawnDirectionalParticles(fromX, fromY, toX, toY, '#ff8844', isCrit ? 4 : 2);
                // 无人机普攻不震屏，更贴合枪弹手感
            }, { muteFire: Boolean(pursuitRelease), noImpact:attackPrevented });
        } else if (!attackPrevented && !ambush && !qixueActive && !_hasSmite) {
            const slash=()=>{
                // Pursuit owns its bespoke contact cut and delayed rupture.
                if (!pursuitRelease || !isCrit) presentAssaultImpact(toX, toY, fromX, fromY, isCrit, {
                    at: isCrit && !isTargetDead ? barrageStartedAt + nativeContact : undefined
                });
                triggerScreenShake(isCrit ? 6 : 3, isCrit ? 200 : 120);
            };
            if(pursuitRelease && nativeContact) setTimeout(onCurrentBoard(slash),nativeContact);
            else slash();
        }
        };
        if (attackRelease) setTimeout(onCurrentBoard(attackFx), attackRelease);
        else attackFx();
        if (!attackPrevented && extraSalvoResult) {
            setTimeout(() => {
                playSound('cannon');
                spawnProjectile(fromX, fromY, toX, toY, false);
            }, 140 + pursuitRelease);
        }
        // 支援型巡洋舰溅射触发 → 第二发炮弹 + 第二声开炮
        if (!attackPrevented && supportSplashEligible && specializationSplashResults.length > 0) {
            setTimeout(() => {
                playSound('cannon');
                spawnProjectile(fromX, fromY, toX, toY, false);
            }, 140 + pursuitRelease);
        }
        if (attackerUnit.type !== 'fr_heavy_cannon' && !isKatyusha) {
            for (const splash of specializationSplashResults) {
                spawnDirectionalParticles(toX, toY, splash.x, splash.y, '#ffb35c', 8);
                spawnExplosionParticles(splash.x, splash.y, '#ff8a3d', 8);
            }
        }
        if (!attackPrevented && qixueActive) {
            emit('fx:qixueSlash', {
                fromX, fromY, fromQ: attackerStartTile.q, fromR: attackerStartTile.r,
                x: toX, y: toY, q: primaryTargetTile.q, r: primaryTargetTile.r,
                isCrit, berserkerSplash: qixueSplashResults, qixueImpactMs,
                qixueImpactAt: barrageStartedAt + qixueImpactMs, qixueHpDamage: hpDamageDealt
            });
        }
        // A lethal Qixue still shows its native lunge before its capture path.
        if (!ambush && attackPresentation === ATTACK_PRESENTATION.ASSAULT && (!_hasSmite && (!isTargetDead || ((qixueActive || pursuitRelease) && !attackPrevented)))) {
            triggerCharge(attackerUnit.id, fromX, fromY, toX, toY, { delayMs: attackRelease, startAt: barrageStartedAt });
            if ((qixueActive || pursuitRelease) && !attackPrevented) holdChargeAtPeak(attackerUnit.id, COMMANDER_CONTACT_HOLD_MS);
        }
        if (!ambush && wardBlocked) {
            logMessage(`${targetUnit.camp.name}的护盾格挡了${attackerUnit.camp.name}${attackerUnit.config.name}的攻击`);
        } else if (!ambush && attackDodged) {
            logMessage(`${targetUnit.camp.name}的${targetUnit.config.name}闪避了${attackerUnit.camp.name}${attackerUnit.config.name}的攻击`);
        } else if (!ambush) {
            const reportedDamage = targetUnit._campaignHpLossCapRatio ? hpDamageDealt : attackResult.dmg;
            logMessage(`${attackerUnit.camp.name}的${attackerUnit.config.name}攻击造成${Math.round(reportedDamage)}伤害${attackResult.isCrit ? '（强击）' : ''}`);
        }

        // 将领攻击效果（吸血鬼嗜血、谋士攻心等）—— 视觉特效由 commander 钩子自行触发
        _atkCmdFxCapture = null;
        atkCmdResult = pursuitCandidate ? pursuitAttackResult : (isDodgedFix => isDodgedFix ? null : (isCarrierStrafe
            ? null
            : triggerCommanderOnAttackEx(attackerUnit, targetUnit, attackResult.dmg, attackResult.isCrit, isTargetDead)))(attackPrevented);
        // A committed eligible attack spends the charge even without a hit.
        // No magic damage or contact flash is introduced for a dodge/ward block.
        if (_hasSmite && attackerUnit._smiteReady) {
            consumePreparedSmite(attackerUnit,{gameState,spawnOrbitBeams:spawnPaladinOrbitBeams});
        }
        if (atkCmdResult) {
            if (atkCmdResult.healAmt) {
                _healAmtRemote = atkCmdResult.healAmt; _healX = attackerUnit.tile.x; _healY = attackerUnit.tile.y;
            }
            if (atkCmdResult.moraleDropped) {
                spawnMoraleEffect(targetUnit);
                _moraleFxUnitId = targetUnit.id;
            }
            if (atkCmdResult.smiteDmg) {
                // Ordinary and magic damage commit here, on the same frame as the bolt.
                const damageResult = {};
                const smiteKilled = targetUnit.applyDamage(atkCmdResult.smiteDmg, { source: 'true', attacker: attackerUnit, damageResult });
                targetUnit._hpBarDelayUntil = 0;
                targetUnit.displayHp = targetUnit.hp;
                if (smiteKilled) isTargetDead = true;
                _smiteDmgRemote = atkCmdResult.smiteDmg;
                if (damageResult.amount > 0) enqueueResultFloatText({
                    x: toX + 12, y: toY - 12, q: primaryTargetTile.q, r: primaryTargetTile.r,
                    result:'damage', amount:damageResult.amount, damageType:damageResult.damageType, timeLeft: 1200
                }, { stagger: false });
                playSound('lightning');
                triggerAttackFlash(toX, toY, true);
                triggerScreenShake(impactSpec.charged ? 12 : 9, 255);
                presentCommanderContact('smite', impactSpec);
            }
        }
        _cmdFxData = _atkCmdFxCapture;

        const targetConverted = !!atkCmdResult?.converted;
        const ambushBlockedCounter = ambush && GUERRILLA_CONCEALMENT_CONFIG.ambushNoCounter === true;
        let movementOnlyContinuation = false;
        if (!isTargetDead && !targetConverted && !ambushBlockedCounter) {
            // 连续承受攻击经验：第x次受击奖励(x-1)点经验
            if (!wardBlocked) {
                targetUnit._timesAttackedThisTurn = (targetUnit._timesAttackedThisTurn || 0) + 1;
                const enduranceXp = targetUnit._timesAttackedThisTurn - 1;
                if (enduranceXp > 0) targetUnit.addXP(enduranceXp);
            }

            const counterPresentation = classifyAttackPresentation(targetUnit);
            const isKatyushaCounter = targetUnit.type === 'ru_katyusha';
            const counterLead = qixueActive ? _impactVisualMs + COMMANDER_CONTACT_HOLD_MS
                : pursuitContactMs !== null ? pursuitContactMs + COMMANDER_CONTACT_HOLD_MS : 0;
            const counterStartedAt = performance.now() + counterLead;
            const nativeCounterMs = counterPresentation === ATTACK_PRESENTATION.FIRE_TORPEDO
                ? getTorpedoFlightMs(targetUnit.tile.x, targetUnit.tile.y, attackerUnit.tile.x, attackerUnit.tile.y)
                : targetUnit.type === 'fr_heavy_cannon' ? HEAVY_CANNON_IMPACT_MS
                : isKatyushaCounter ? KATYUSHA_IMPACT_MS
                : targetUnit.type === 'us_marine' ? DRONE_PROJECTILE_IMPACT_MS : 0;
            const counterImpactMs = nativeCounterMs + counterLead;
            const counterDodgeAt = counterLead + (isKatyushaCounter ? KATYUSHA_IMPACT_TIMES[0]
                : nativeCounterMs || _nativeAttackImpactDelay(targetUnit, attackerUnit.tile, counterPresentation));
            const counterResult = targetUnit.calculateCounterDamage(attackerUnit, counterDodgeAt, {
                showDamageText: false,
                dodgeDurationMs:isKatyushaCounter ? KATYUSHA_IMPACT_MS-KATYUSHA_IMPACT_TIMES[0]+175
                    : counterPresentation === ATTACK_PRESENTATION.FIRE_TORPEDO ? 680 : undefined
            });
            counterDodged = counterResult.dodged === true;
            counterWardBlocked = counterResult.wardBlocked === true;
            _counterDmg = counterResult.dmg;
            _counterX = attackerUnit.tile.x; _counterY = attackerUnit.tile.y;
            marineCounterDodged = targetUnit.type === 'us_marine' && counterResult.dodged === true;
            marineCounterWardBlocked = targetUnit.type === 'us_marine' && counterWardBlocked;
            if (marineCounterDodged || marineCounterWardBlocked) {
                const cx=_counterX,cy=_counterY;
                const shoot=()=>{playSound('machinegun');spawnDroneProjectile(toX,toY,cx,cy,false,null,{noImpact:true});};
                if(counterLead) setTimeout(onCurrentBoard(shoot),counterLead); else shoot();
            }
            if ((counterDodged || counterWardBlocked) && !marineCounterDodged && !marineCounterWardBlocked && !isKatyushaCounter) {
                _counterIsRanged = counterPresentation !== ATTACK_PRESENTATION.ASSAULT;
                const cx=_counterX,cy=_counterY;
                const miss=()=>{
                    if (counterPresentation === ATTACK_PRESENTATION.ASSAULT) {
                        triggerCharge(targetUnit.id,toX,toY,cx,cy);
                    } else if (counterPresentation === ATTACK_PRESENTATION.FIRE_TORPEDO) {
                        spawnTorpedo(toX,toY,cx,cy,false,null,{noImpact:true});
                    } else if (targetUnit.type === 'fr_heavy_cannon') {
                        spawnHeavyCannonShell(toX,toY,cx,cy,false,null,{dodged:true,areaImpact:false});
                    } else if (counterPresentation === ATTACK_PRESENTATION.FIRE_TRACER) {
                        const shoot=targetUnit.type === 'cpc_guerrilla' && !targetUnit.isEmbarked
                            ? spawnGuerrillaBullet : spawnDroneProjectile;
                        shoot(toX,toY,cx,cy,false,null,{noImpact:true});
                    } else {
                        playSound('cannon');spawnProjectile(toX,toY,cx,cy,false,null,{noImpact:true});
                    }
                };
                if(counterLead) setTimeout(onCurrentBoard(miss),counterLead); else miss();
            }
            katyushaCounterDodged = isKatyushaCounter && counterResult.dodged === true;
            katyushaCounterWardBlocked = isKatyushaCounter && counterWardBlocked;
            if (katyushaCounterDodged || katyushaCounterWardBlocked) {
                spawnKatyushaBarrage(toX, toY, _counterX, _counterY, false, null, { startedAt: counterStartedAt,
                    dodged: katyushaCounterDodged, wardBlocked: katyushaCounterWardBlocked });
            }
            if (!counterResult.dodged && counterResult.dmg > 0) {
                targetUnit.addXP(1);
                if (counterResult.isCrit) targetUnit.addXP(2);
                if (counterImpactMs > 0) {
                    attackerUnit._hpBarDelayUntil = performance.now() + counterImpactMs;
                    attackerUnit._deferImpactFxUntil = attackerUnit._hpBarDelayUntil;
                }
                const strongholdImpactMs = counterLead + (nativeCounterMs || (counterPresentation === ATTACK_PRESENTATION.FIRE_CANNON
                    ? getProjectileFlightMs(toX, toY, _counterX, _counterY)
                    : counterPresentation === ATTACK_PRESENTATION.FIRE_TRACER
                        ? (targetUnit.type === 'cpc_guerrilla' ? CULTURE_STRIKE_TIMING.normalBullet : DRONE_PROJECTILE_IMPACT_MS) : 0));
                const hpBeforeCounter = attackerUnit.hp;
                let counterNumber, counterShares, purpleNumber;
                const contactAt = counterStartedAt + _nativeAttackImpactDelay(targetUnit, attackerStartTile, counterPresentation);
                if (isKatyushaCounter) {
                    const barrage = applyKatyushaBarrageDamage(targetUnit, attackerUnit, counterResult.dmg, counterStartedAt, counterResult.isCrit, false, true);
                    katyushaCounterHpShares = barrage.hpShares;
                    katyushaCounterSplash = resolveKatyushaSplash(targetUnit, attackerStartTile, counterStartedAt, true);
                    counterNumber = {
                        x: _counterX, y: _counterY, q: attackerStartTile.q, r: attackerStartTile.r,
                        value: hpBeforeCounter - attackerUnit.hp, isCrit: counterResult.isCrit, timeLeft: 900
                    };
                    counterShares=barrage.damageShares;
                } else {
                    const damageResult = {};
                    attackerUnit.takeDamage(counterResult.dmg, targetUnit, false, {
                        isCrit: counterResult.isCrit, impactDelayMs: strongholdImpactMs, skipIrisBloodline:true, damageResult
                    });
                    if (damageResult.amount > 0) counterNumber = {
                        x: _counterX, y: _counterY, q: attackerStartTile.q, r: attackerStartTile.r,
                        value:damageResult.amount, isCrit:counterResult.isCrit, timeLeft:750,
                        delayMs: attackerUnit._campaignHpLossCapRatio || hasIrisBloodline(attackerUnit)
                            ? strongholdImpactMs : counterImpactMs
                    };
                }
                if (attackerUnit.tile===attackerStartTile) {
                    applyPurpleHeartImpact(targetUnit,attackerUnit,attackerStartTile,contactAt,
                        entry=>{purpleNumber=entry;});
                }
                if (counterNumber) enqueueAttackDamageText(purpleNumber ? {...counterNumber,impactAt:contactAt} : counterNumber,
                    isKatyushaCounter,counterShares);
                if (purpleNumber) enqueueAttackDamageText(purpleNumber,false);
                if (attackerUnit._campaignHpLossCapRatio || hasIrisBloodline(attackerUnit)) {
                    _counterDmg = Math.max(0, hpBeforeCounter - attackerUnit.hp);
                    targetUnit.reportCounterDamage(attackerStartTile, _counterDmg, counterResult.isCrit,
                        strongholdImpactMs, false);
                }
                // 远程反击复用原有炮弹与曳光弹表现。
                _counterIsCrit = counterResult.isCrit;
                _counterIsRanged = counterPresentation !== ATTACK_PRESENTATION.ASSAULT;
                if (_counterIsRanged) {
                    const _cfx = targetUnit.tile.x, _cfy = targetUnit.tile.y;
                    const counterX = _counterX, counterY = _counterY;
                    const showCounter = () => {
                    if (counterPresentation === ATTACK_PRESENTATION.FIRE_TORPEDO) {
                        spawnTorpedo(_cfx, _cfy, counterX, counterY, counterResult.isCrit);
                    } else if (counterPresentation === ATTACK_PRESENTATION.FIRE_TRACER) {
                        if (targetUnit.type !== 'cpc_guerrilla') playSound('machinegun');
                        else if (targetUnit.isEmbarked) playSound('guerrillaShot');
                        (targetUnit.type === 'cpc_guerrilla' && !targetUnit.isEmbarked ? spawnGuerrillaBullet : spawnDroneProjectile)(_cfx, _cfy, counterX, counterY, counterResult.isCrit, () => {
                            if (!counterResult.isCrit) triggerAttackFlash(counterX, counterY, false);
                            spawnDirectionalParticles(_cfx, _cfy, counterX, counterY, '#ff8844', counterResult.isCrit ? 8 : 4);
                            triggerScreenShake(counterResult.isCrit ? 6 : 3, counterResult.isCrit ? 200 : 120);
                        });
                    } else if (targetUnit.type === 'fr_heavy_cannon') {
                        spawnHeavyCannonShell(_cfx, _cfy, counterX, counterY, counterResult.isCrit, null, { areaImpact: false });
                    } else if (isKatyushaCounter) {
                        spawnKatyushaBarrage(_cfx, _cfy, counterX, counterY, counterResult.isCrit, null, { startedAt: counterStartedAt, splash: katyushaCounterSplash });
                    } else {
                        playSound('cannon');
                        const counterImpact = () => {
                            if (!counterResult.isCrit) triggerAttackFlash(counterX, counterY, false);
                            triggerRecoil(_cfx, _cfy, counterX, counterY);
                            spawnDirectionalParticles(_cfx, _cfy, counterX, counterY, '#ff8844', counterResult.isCrit ? 8 : 4);
                            triggerScreenShake(counterResult.isCrit ? 6 : 3, counterResult.isCrit ? 200 : 120);
                        };
                        spawnProjectile(_cfx, _cfy, counterX, counterY, counterResult.isCrit, counterImpact);
                    }
                    };
                    if (counterLead) setTimeout(onCurrentBoard(showCounter), counterLead);
                    else showCounter();
                } else if (counterResult.isCrit) {
                    triggerPhysicalCriticalImpact(_counterX, _counterY, toX, toY, 'assault', counterStartedAt + 35);
                }
                _atkCmdFxCapture = null;
                ctrCmdResult = triggerCommanderOnCounterAttack(attackerUnit, targetUnit, counterResult.dmg);
                if (ctrCmdResult?.moraleDropped) {
                    spawnMoraleEffect(attackerUnit);
                    _ctrMoraleFxUnitId = attackerUnit.id;
                }
                _ctrCmdFxData = _atkCmdFxCapture;
            }
            if (atkCmdResult?.canActAgain) applyIrisSecondAction(gameState, attackerUnit);
            else {
                const canLightCavalryWithdraw = attackerUnit.specializationKey === 'lightCavalry' && attackerUnit.remainingMP > 0;
                attackerUnit.canAct = canLightCavalryWithdraw;
                if (canLightCavalryWithdraw) {
                    attackerUnit._specializationAttackSpent = true;
                    movementOnlyContinuation = true;
                }
            }
        } else if (!isTargetDead) {
            // 攻心感化后的目标已改投同阵营，本次攻击不触发反击。
            attackerUnit.canAct = false;
        } else {
            const targetTile = targetUnit.tile;
            if (!holdPosition && !isRangedCombatAttack(attackerUnit)
                && !attackerUnit._imprisoned && !attackerUnit._isImmobile
                && canUnitAssaultOccupiedTile(attackerUnit, targetTile, gameState)
                && canUnitOccupyTile(attackerUnit, targetTile, gameState)
                && !isCitySiegeBlocked(targetTile, attackerUnit.camp, gameState)) {
                attackerUnit.tile.unit = null;
                attackerUnit.tile = targetTile;
                if (isCampaignBridgeDeckTile(targetTile) && isEmbarkableLandUnit(attackerUnit)) attackerUnit.isEmbarked=false;
                targetTile.unit = attackerUnit;
                attackerUnit.moveDistance++;
                attackerUnit.startMovePath?.([{ x: fromX, y: fromY }, { x: toX, y: toY }],
                    qixueActive || pursuitCandidate ? { delayMs: _impactVisualMs + COMMANDER_CONTACT_HOLD_MS }
                        : attackerUnit.type === 'us_marine' ? { delayMs: DRONE_PROJECTILE_IMPACT_MS } : undefined);
                if (targetTile.isCity) { updateDistrictColor(targetTile, attackerUnit.camp, attackerUnit); _cityCapturedInAttack = true; }
                if (targetTile.isPort && capturePort(gameState, targetTile, attackerUnit)) {
                    logMessage(`${attackerUnit.camp.name}占领了港口(${targetTile.q},${targetTile.r})`);
                }
                if (targetTile.isCity && attackerUnit.commander === 'minister') {
                    spawnCommanderSkillEffect(targetTile.x, targetTile.y, '🎖️', '屯田');
                    _cmdFxExtra = { x: targetTile.x, y: targetTile.y, glyph: '🎖️', label: '屯田' };
                }
            }
            if (targetUnit.isCommanderUnit ?? Boolean(targetUnit.commander)) {
                // 空军上校阵亡 → 禁用对应玩家的空军卡
                if (targetUnit.commander === 'colonel') {
                    const defKey = _campKey(targetUnit.camp);
                    if (gameState._colonelDeployed) gameState._colonelDeployed[defKey] = false;
                }
                const killerKey = _campKey(attackerUnit.camp);
                if (killerKey !== 'neutral') {
                    gameState.factionMoraleBoost[killerKey] = getRoundIndex(gameState) + 2;
                    const _boostedUnits = [];
                    for (const tile of gameState.tiles) {
                        const u = tile.unit;
                        if (u?.camp === attackerUnit.camp && raiseBaseMorale(u, getRoundIndex(gameState) + 2)) _boostedUnits.push(u);
                    }
                    _deferImpactFx(() => {
                        for (const u of _boostedUnits) spawnMoraleEffect(u);
                        triggerFactionMoraleFlash('#ffd700');
                    });
                    logMessage(`⚔ ${attackerUnit.camp.name}斩杀敌方将领，全军士气+1！`);
                }
            }
            if (getBaseMorale(attackerUnit) !== 0) {
                // 普通击杀 50%概率触发士气上升（底层机制微调）
                if (gameState.rng.range(0, 1) < 0.5) {
                    // morale setter 自动 triggerCommanderOnMoraleChange
                    _killedThisAttack = attackerUnit;
                    _killerMoraleChanged = raiseBaseMorale(attackerUnit, getRoundIndex(gameState) + 2);
                }
            }
            _atkCmdFxCapture = null;
            const killResult = isCarrierStrafe ? null : pursuitCandidate ? pursuitKillResult
                : triggerCommanderOnKill(attackerUnit, targetUnit);
            const specializationKillHeal = attackerUnit.getSpecializationAbility?.('killHeal') || 0;
            if (specializationKillHeal > 0) attackerUnit.heal(Math.round(attackerUnit.maxHp * specializationKillHeal));
            const canActAgain = (killResult && killResult.canActAgain) || (atkCmdResult && atkCmdResult.canActAgain);
            if (canActAgain) applyIrisSecondAction(gameState, attackerUnit);
            const ambushKillRefund = ambush && !attackPrevented ? (GUERRILLA_CONCEALMENT_CONFIG.ambushKillMovementRefund || 0) : 0;
            if (!canActAgain) {
                if (ambushKillRefund > 0) {
                    attackerUnit.remainingMP = Math.max(0, attackerUnit.remainingMP || 0) + ambushKillRefund;
                    attackerUnit.canAct = true;
                    attackerUnit._specializationAttackSpent = true;
                    movementOnlyContinuation = true;
                    logMessage(`💨 ${attackerUnit.camp.name}游击纵队【奇袭】得手，获得${ambushKillRefund}点撤离行动力`);
                } else {
                    attackerUnit.canAct = false;
                }
            } else if (!pursuitCandidate) {
                _deferImpactFx(() => {
                    spawnGoldenFlame(fromX, fromY);
                    spawnVictoryRipple(fromX, fromY);
                });
            }
            if (_atkCmdFxCapture && !_cmdFxData) _cmdFxData = _atkCmdFxCapture;
            const rankExtra = [0, 2, 5, 12, 20];
            const killXp = 3 + (rankExtra[targetUnit._rank] || 0);
            const bonusXp = (targetUnit.isCommanderUnit ?? Boolean(targetUnit.commander)) ? 10 : 0;
            attackerUnit.addXP(killXp + bonusXp);
        }

        if ((movementOnlyContinuation || pursuitRelease) && attackerUnit.hp > 0 && attackerUnit.canAct
            && attackerUnit.tile?.unit === attackerUnit) {
            const { x, y, q, r } = attackerUnit.tile;
            enqueueResultFloatText({
                result:movementOnlyContinuation ? 'continueMoving' : 'actAgain', x, y, q, r,
                delayMs: Math.max(0, barrageStartedAt + _impactVisualMs + COMMANDER_CONTACT_HOLD_MS - performance.now())
            }, { gs:gameState });
        }

        // 恢复所有捕获引用
        setSpawnFxRef(_atkOrigSpawn);
        setSpawnGoldenBeamRef(_atkOrigGoldenBeam);
        setSpawnBeamProjectilesRef(_atkOrigBeamProjectiles);

        if (attackerUnit.canAct && attackerUnit.remainingMP > 0) {
            gameState.attackableTiles = getAttackableTiles(attackerUnit);
            gameState.movableTiles = getMovableTiles(attackerUnit);
            gameState.selectionTime = performance.now();
            refreshChainAttackPlans(gameState.selectedUnit === attackerUnit ? attackerUnit : null);
        } else {
            gameState.attackableTiles = [];
            refreshChainAttackPlans(null);
        }
        if (ambush) {
            const retreatMp = (isTargetDead && !attackPrevented)
                ? (GUERRILLA_CONCEALMENT_CONFIG.ambushKillMovementRefund || 0)
                : 0;
            ambushFx = {
                fromX, fromY, fromQ: attackerStartTile.q, fromR: attackerStartTile.r,
                x: toX, y: toY, q: primaryTargetTile.q, r: primaryTargetTile.r,
                dodged: attackDodged, wardBlocked, killed: isTargetDead && !attackPrevented, retreatMp
            };
            emit('fx:guerrillaAmbush', ambushFx);
        }
        recalcAllFlankingMorale();
        if (gameState.skirmishFog) _updateSkirmishFogAll();
        if (_killedThisAttack && _killerMoraleChanged) {
            // 击杀方士气上升特效延迟到弹着爆炸；广播字段仍同步填写供远端重放
            const _killerUnit = _killedThisAttack;
            _deferImpactFx(() => spawnMoraleEffect(_killerUnit));
            _killerMoraleChanged = false;
            _moraleFxUnitId = _killerUnit.id;
        }
        _killedThisAttack = null;
        updateRecruitCostDisplay();
    } finally {
        // 无论视觉效果是否出错，确保联机同步一定执行
        const rankUps = _pendingRankUps.splice(0);
        const aureliaOathEvents = Array.isArray(gameState._pendingAureliaOathEvents)
            ? gameState._pendingAureliaOathEvents.splice(0)
            : [];
        const eagleSynergyEvents = Array.isArray(gameState._pendingEagleSynergyEvents)
            ? gameState._pendingEagleSynergyEvents.splice(0)
            : [];
        broadcastAction('attack', {
            x: toX, y: toY,
            q: targetUnit.tile.q, r: targetUnit.tile.r,
            fromX, fromY,
            fromQ: attackerStartTile.q, fromR: attackerStartTile.r,
            attackerUnitId: attackerUnit.id,
            targetUnitId: targetUnit.id,
            attackerType: attackerUnit.type,
            attackerIsDrone: !!attackerUnit._isDrone,
            ambushFx,
            isCrit: attackResult.isCrit,
            dodged: attackDodged,
            ...(wardBlocked && {wardBlocked}),
            killed: isTargetDead,
            cityCaptured: _cityCapturedInAttack || false,
            moraleFxUnitId: _moraleFxUnitId || null,
            cmdFxData: _cmdFxData || null,
            ctrCmdFxData: _ctrCmdFxData || null,
            attackDmg: _attackDmg, attackIsCrit: _attackIsCrit,
            cityDamage,
            cityDamageIsCrit,
            cityHpAfter: cityDamage > 0
                ? (getCityPoolTile(primaryTargetTile, gameState.tileMap)?.hp ?? null)
                : null,
            counterDmg: _counterDmg, counterX: _counterX, counterY: _counterY,
            counterIsRanged: _counterIsRanged, counterIsCrit: _counterIsCrit,
            counterDodged, marineCounterDodged,
            ...(counterWardBlocked && {counterWardBlocked, marineCounterWardBlocked, katyushaCounterWardBlocked}),
            katyushaCounterDodged,
            counterType: targetUnit.type,
            counterIsDrone: !!targetUnit._isDrone,
            counterUsesDroneProjectile: !!(targetUnit._isDrone || targetUnit.type === 'mgNest'),
            healAmt: _healAmtRemote, healX: _healX, healY: _healY,
            smiteDmg: _smiteDmgRemote,
            ...(_smiteDmgRemote ? { smiteWindupMs: COMMANDER_WINDUP_MS } : {}),
            ...(pursuitContactMs !== null ? { pursuitContactMs, pursuitReleaseMs: COMMANDER_PURSUIT_RELEASE_MS } : {}),
            ...(qixueRelease ? { qixueReleaseMs: qixueRelease, qixueWindupMs: COMMANDER_WINDUP_MS } : {}),
            goldenBeamDatas: _goldenBeamDatas.length ? _goldenBeamDatas : null,
            smiteLabel: _smiteLabel || null,
            cmdFxExtra: _cmdFxExtra || null,
            rankUps: rankUps.length ? rankUps : null,
            bloodDrain: attackerUnit.type !== 'carrier' && attackerUnit.commander === 'vampire' ? {
                toX, toY,
                fromX: (isTargetDead && !holdPosition && attackerUnit.type !== 'archer') ? toX : fromX,
                fromY: (isTargetDead && !holdPosition && attackerUnit.type !== 'archer') ? toY : fromY
            } : null,
            purpleLightning: (atkCmdResult?.moraleDropped || atkCmdResult?.converted || ctrCmdResult?.moraleDropped || ctrCmdResult?.converted) ? {
                x: atkCmdResult?.moraleDropped || atkCmdResult?.converted ? toX : attackerUnit.tile.x,
                y: atkCmdResult?.moraleDropped || atkCmdResult?.converted ? toY : attackerUnit.tile.y,
                converted: atkCmdResult?.converted || ctrCmdResult?.converted || false,
                isCtr: !!(ctrCmdResult?.moraleDropped || ctrCmdResult?.converted) && !atkCmdResult?.moraleDropped && !atkCmdResult?.converted
            } : null,
            ctrBloodDrain: (ctrCmdResult && targetUnit.commander === 'vampire') ? { toX: attackerUnit.tile.x, toY: attackerUnit.tile.y, fromX: targetUnit.tile.x, fromY: targetUnit.tile.y } : null,
            ctrMoraleFxUnitId: _ctrMoraleFxUnitId || null,
            specializationSplashResults: specializationSplashResults.length ? specializationSplashResults : null,
            katyushaHpShares,
            katyushaCounterHpShares,
            katyushaCounterSplash: katyushaCounterSplash.length ? katyushaCounterSplash : null,
            extraSalvoResult,
            berserkerQixue: qixueActive,
            ...(qixueActive && { qixueHpDamage: hpDamageDealt }),
            ...(qixueImpactMs ? { qixueImpactMs } : {}),
            berserkerSplash: qixueSplashResults.length ? qixueSplashResults : null,
            aureliaOathEvents: aureliaOathEvents.length ? aureliaOathEvents : null,
            eagleSynergyEvents: eagleSynergyEvents.length ? eagleSynergyEvents : null,
            antiAir: attackPresentation === ATTACK_PRESENTATION.FIRE_AIR_STRAFE
                ? Math.min(COMBAT_BALANCE.defense.maximumReduction, attackResult.antiAir || 0)
                : null
        });
        emit('match:combatResolved', {
            attackerId: attackerUnit.id,
            defenderId: targetUnit.id,
            attackerCamp: attackerUnit.camp,
            defenderCamp: targetUnit.camp,
            damage: _attackDmg,
            counterDamage: _counterDmg,
            killedIds: isTargetDead ? [targetUnit.id] : []
        });
        _cityCapturedInAttack = false;
        _moraleFxUnitId = null;
        _ctrMoraleFxUnitId = null;
        _cmdFxData = null;
        _ctrCmdFxData = null;
        _cmdFxExtra = null;
        _attackDmg = 0; _attackIsCrit = false;
        _counterDmg = 0; _counterIsRanged = false; _counterIsCrit = false; _healAmtRemote = 0; _smiteDmgRemote = 0;
    }
    }));

    if (_hasSmite) {
        const start = performance.now();
        presentCommanderWindup('smite', { ...impactSpec, at: start });
        if (classifyAttackPresentation(attackerUnit) === ATTACK_PRESENTATION.ASSAULT) {
            triggerCharge(attackerUnit.id, fromX, fromY, toX, toY, { startAt: start, delayMs: COMMANDER_WINDUP_MS - 35 });
            holdChargeAtPeak(attackerUnit.id, COMMANDER_CONTACT_HOLD_MS);
        }
        attackerUnit.canAct = false;
        setTimeout(() => {
            if (gameState.tiles !== attackBoard || gameState.gameOver || gameState.currentCamp !== attackerUnit.camp
                || attackerUnit.tile?.unit !== attackerUnit || targetUnit.tile?.unit !== targetUnit) return;
            _executeAttack();
        }, COMMANDER_WINDUP_MS);
    } else {
        _executeAttack();
    }
}

// ===== 城市占领 =====================
// 强制播放行政区渐变动画（用于远端同步，跳过 camp 相等检查）
export function forceDistrictFade(cityTile, camp) {
    if (!cityTile || !cityTile.isCity) return;
    const districtId = cityTile.districtId;
    gameState.tiles.forEach(tile => {
        if (tile.districtId === districtId && tile.camp === camp) {
            tile.startColor = tile.currentColor;
            tile.targetColor = camp.color;
            tile.fadeDuration = 1500;
            tile.fadeStartTime = performance.now();
        }
    });
}

export function updateDistrictColor(cityTile, camp, attackerUnit = null) {
    if (!cityTile.isCity) return;
    if (cityTile.camp === camp) return;
    if (campaignProtected(gameState,cityTile)) return;

    const oldCamp = cityTile.camp;

    cityTile.setCampWithFade(camp);
    if (cityTile.installation) cityTile.installation.campKey = _campKey(camp);
    const nextMaxHp = cityTile._campaignMaxHp ?? getCityMaxHp(cityTile.cityRadius ?? 0, gameState, camp);
    if (Number.isFinite(nextMaxHp) && nextMaxHp > 0 && nextMaxHp !== cityTile.maxHp) {
        const hpRatio = cityTile.maxHp > 0 ? (cityTile.hp / cityTile.maxHp) : 0;
        cityTile.maxHp = nextMaxHp;
        cityTile.hp = Math.max(0, Math.min(nextMaxHp, Math.round(nextMaxHp * hpRatio)));
        syncCityHpMirrors(cityTile, gameState.tileMap);
    }

    logMessage(`${camp.name}攻占了${oldCamp.name}的城市(${cityTile.q},${cityTile.r})`);

    const districtId = cityTile.districtId;
    gameState.tiles.forEach(tile => {
        if (tile.districtId === districtId) {
            if (tile.isPort && tile._portCapturedIndependent) return;
            tile.setCampWithFade(camp);
        }
    });

    const landTiles = gameState.tiles.filter(isLandTile);
    const landTileMap = new Map(landTiles.map(tile => [`${tile.q},${tile.r}`, tile]));
    gameState.campBorderEdges = computeCampBorders(landTiles, landTileMap);
    gameState.districtBorderEdges = computeDistrictBorders(landTiles, landTileMap);
    logMessage(`${camp.name}占领的(${cityTile.q},${cityTile.r})城市所属行政区已归属${camp.name}`);
    const standardMap = getStandardMap(gameState.isThreePlayer ? 3 : 2, gameState.standardMapId);
    const fortification = cityTile.fieldFortification;
    if (!gameState.campaignMode && standardMap?.familyId === 'crown-ring'
        && fortification?.campKey === _campKey(oldCamp)
        && standardMap.board.fortifications.some(({ q, r, type }) =>
            q === cityTile.q && r === cityTile.r && type === fortification.type)) {
        fortification.campKey = _campKey(camp);
    }
    const transferredCarriers = syncStandardMapCarrierControl(gameState, standardMap, districtId, camp);
    if (transferredCarriers.length > 0) {
        logMessage(`【中央航母】随中央港口行政区向${camp.name}易帜`);
        notify(`中央航母已归属${camp.name}`, 'info');
    }
    // 城防联动：绑定该城的驻防单位（如离岛要塞炮）随城易主
    const linkedGarrisons = syncCityLinkedGarrisons(gameState, cityTile, camp);
    if (linkedGarrisons.length > 0) {
        logMessage(`【城防易帜】${linkedGarrisons.length}门要塞炮随(${cityTile.q},${cityTile.r})城市易主，归属${camp.name}`);
        notify(`要塞炮已归属${camp.name}`, 'info');
    }
    if (attackerUnit) attackerUnit.addXP(5);
    invalidateBoard();
    emit('match:cityCaptured', { cityTile, camp, campKey: _campKey(camp), attackerUnit });
    checkVictory();
}

// 谋士攻心等将领钩子改变城市驻军阵营时，经由此注入走完整占城流程
// （行政区易色/边界重算/中央航母控制/城防联动/胜负判定）。
setCityCaptureRef(updateDistrictColor);

// ===== 胜利检测 =====================
function checkVictory() {
    if (gameState.gameOver) return;
    // 战役由 ObjectiveManager/关卡控制器裁决，常规行政区歼灭不能提前截断剧情阶段。
    if (gameState.campaignMode) return;
    const playerKeys = getActivePlayerKeys(gameState);
    const districtMap = new Map(playerKeys.map(key => [key, new Set()]));
    // 有效控制点只看陆地行政区；独立占领的港口（isPort 水面块）不能维持阵营存续。
    for (const tile of gameState.tiles) {
        if (!isLandTile(tile)) continue;
        districtMap.get(_campKey(tile.camp))?.add(tile.districtId);
    }
    const neutral = campFromKey('neutral', gameState);

    if (playerKeys.length > 2) {
        for (const key of playerKeys) {
            const camp = campFromKey(key, gameState);
            if (districtMap.get(key).size !== 0 || hasFactionSurrendered(gameState, camp)) continue;
            gameState.surrenderedCamps.push(camp);
            restoreSurrenderedPorts(gameState, camp);
            let remainingUnits = 0;
            for (const tile of gameState.tiles) {
                if (tile.unit?.camp !== camp) continue;
                tile.unit.camp = neutral;
                remainingUnits++;
            }
            logMessage(`${camp.name}失去所有行政区，已被淘汰！剩余${remainingUnits}支部队移交中立AI`);
            notify(`${camp.name}已战败`, 'info');
        }
        const alive = getSurvivingPlayerKeys(gameState)
            .filter(key => districtMap.get(key)?.size > 0)
            .map(key => campFromKey(key, gameState));
        if (alive.length <= 1) {
            gameState.gameOver = true;
            gameState.victoryCamp = alive[0] || neutral;
            logMessage(`${gameState.victoryCamp.name}获得最终胜利`);
            setTimeout(() => triggerVictoryEffect(), 1500);
        }
        return;
    }

    const defeatedKey = playerKeys.find(key => districtMap.get(key).size === 0);
    if (!defeatedKey) return;
    const winnerKey = playerKeys.find(key => key !== defeatedKey);
    const defeated = campFromKey(defeatedKey, gameState);
    const winner = campFromKey(winnerKey, gameState);
    gameState.gameOver = true;
    gameState.victoryCamp = winner;
    logMessage(`${defeated.name}失去所有行政区，${winner.name}胜利`);
    if (!gameState._trainingMode) setTimeout(() => triggerVictoryEffect(), 1500);
}

// ===== 回合限制胜利检测 =====================
function checkTurnLimitVictory() {
    if (gameState.campaignMode) return;
    if (gameState.gameOver) return;

    const roundNum = getRound(gameState);
    const limitRound = gameState.isThreePlayer ? 26 : 19;
    if (roundNum < limitRound) return;

    // 统计各非中立阵营控制的城市数
    const cityCounts = {};
    for (const tile of gameState.tiles) {
        if (tile.isCity && _campKey(tile.camp) !== 'neutral') {
            const key = _campKey(tile.camp);
            cityCounts[key] = (cityCounts[key] || 0) + 1;
        }
    }

    const players = (gameState.turnOrder || []).filter(key => key !== 'neutral')
        .map(key => campFromKey(key, gameState))
        .filter(camp => !gameState.surrenderedCamps.includes(camp));

    const maxCities = Math.max(...players.map(c => cityCounts[_campKey(c)] || 0));
    const leaders = players.filter(c => (cityCounts[_campKey(c)] || 0) === maxCities);

    if (leaders.length === 1) {
        gameState.gameOver = true;
        gameState.victoryCamp = leaders[0];
        logMessage(`回合限制到达（第${roundNum}回合）！${leaders[0].name}控制最多城市（${maxCities}座），获得胜利`);
        setTimeout(() => triggerVictoryEffect(), 1500);
    } else {
        gameState.gameOver = true;
        gameState.victoryCamp = 'draw';
        const tieCounts = leaders.map(c => `${c.name}${cityCounts[_campKey(c)] || 0}座`).join('、');
        logMessage(`回合限制到达（第${roundNum}回合）！${tieCounts}，平局`);
        setTimeout(() => triggerVictoryEffect(), 1500);
    }
}

export function triggerVictoryEffect() {
    const overlay = document.getElementById('victoryOverlay');
    const panel = document.getElementById('victoryPanel');
    const gameOverText = document.getElementById('gameOverText');
    const victoryCampText = document.getElementById('victoryCampText');
    const viewBoardBtn = document.getElementById('viewFullBoardBtn');
    const gameOverSub = document.getElementById('gameOverSub');
    const victoryFlag = document.getElementById('victoryFlagPreview');

    playSound('victory');
    spawnConfetti(150);

    document.body.style.pointerEvents = 'none';

    // 遭遇战模式：保存完整棋盘快照，显示"查看完整棋局"按钮
    if (gameState.skirmishFog) {
        gameState._victoryBoardSnapshot = serializeState();
        if (viewBoardBtn) viewBoardBtn.style.display = '';
    } else {
        if (viewBoardBtn) viewBoardBtn.style.display = 'none';
    }

    const vc = gameState.victoryCamp;
    if (gameOverSub) gameOverSub.textContent = '对局结束';
    gameOverText.textContent = '游戏结束';
    if (vc === 'draw') {
        setResultFlagPreview(victoryFlag, null);
        victoryCampText.textContent = '平局';
        victoryCampText.style.color = '#e6c560';
        victoryCampText.style.textShadow = '0 0 24px rgba(230,197,96,0.55), 0 0 50px rgba(200,160,60,0.25)';
    } else {
        const winner = vc && typeof vc === 'object' ? vc : campFromKey(String(vc || 'neutral'), gameState);
        setResultFlagPreview(victoryFlag, winner);
        victoryCampText.textContent = `${winner?.name || '中立'}胜利`;
        victoryCampText.style.color = winner?.color || '#aaaaaa';
        victoryCampText.style.textShadow = `0 0 24px ${winner?.color || 'rgba(180,180,180,0.55)'}`;
    }

    if (typeof gsap !== 'undefined') {
        const tl = gsap.timeline();
        tl.set(panel, { opacity: 0, scale: 0.9, y: 20 });
        tl.set(gameOverText, { opacity: 0, y: 16 });
        tl.set(victoryCampText, { opacity: 0, y: 12 });
        overlay.classList.add('show');
        tl.to(panel, { opacity: 1, scale: 1, y: 0, duration: 0.5, ease: 'power2.out' });
        tl.to(gameOverText, { opacity: 1, y: 0, duration: 0.6, ease: 'power2.out' }, '-=0.2');
        tl.to(victoryCampText, { opacity: 1, y: 0, duration: 0.5, ease: 'back.out(1.4)' }, '-=0.15');
    } else {
        gameOverText.style.color = '#e6c560';
        gameOverText.style.fontSize = '52px';
        victoryCampText.style.fontSize = '40px';
        overlay.classList.add('show');
    }
}

// ===== 投降 / 退出（PVE / 观战） =====================
async function handleSurrender() {
    if (gameState.gameOver) return;

    // PVE 模式：退出回到大厅
    if (gameState.gameMode === 'pve') {
        const confirmed = await showConfirm('确定要退出当前游戏吗？\n进度将不会保存。');
        if (!confirmed) return;
        if (gameState.campaignMode && gameState.campaignId === 'iris-blood') {
            emit('campaign:returnToAtlas');
            return;
        }
        const fromEditor = gameState.campaignId === '__editor__';
        if (gameState.campaignMode) stopCampaignRuntime();
        gameState.gameOver = true;
        resetGameState();
        const gameWrapper = document.getElementById('gameWrapper');
        if (gameWrapper) gameWrapper.style.display = 'none';
        if (fromEditor) {
            // 编辑器测试 → 返回编辑器
            const editor = await import('../campaign/editor/editor.js');
            editor.reopenEditorAfterPlaytest();
        } else {
            const lobby = document.getElementById('lobbyOverlay');
            if (lobby) lobby.style.display = '';
            const lobbyHome = document.getElementById('lobbyHome');
            if (lobbyHome) lobbyHome.style.display = '';
            const multiplayerLobby = document.getElementById('multiplayerLobby');
            if (multiplayerLobby) multiplayerLobby.style.display = 'none';
            const roomWaiting = document.getElementById('roomWaiting');
            if (roomWaiting) roomWaiting.style.display = 'none';
            const lobbyReady = document.getElementById('lobbyReady');
            if (lobbyReady) lobbyReady.style.display = 'none';
        }
        return;
    }

    // 联机：根据角色判断投降方；本地热座：弹出阵营选择器
    const myRole = getMyRole();
    let surrenderCamp;
    if (isNetworkGame()) {
        surrenderCamp = getRoleCamp(gameState, myRole) || gameState.currentCamp;
    } else if (gameState.gameMode === 'pve') {
        // PVE 走上方退出分支，不会到达此处
        return;
    } else {
        // 热座 / 本地共享屏幕：让用户选择要投降的阵营
        const activeCamps = (gameState.turnOrder || getFactionKeys(gameState))
            .filter(key => key !== 'neutral')
            .map(key => campFromKey(key, gameState))
            .filter(Boolean)
            .filter(camp => !gameState.surrenderedCamps.includes(camp));
        surrenderCamp = await _showCampPicker('选择要投降的阵营：', activeCamps);
        if (!surrenderCamp) return;
    }

    // 三人模式中已投降玩家：按钮变为"退出"，点击后退出至大厅
    if (gameState.isThreePlayer && gameState.surrenderedCamps.includes(surrenderCamp)) {
        leaveRoom();
        document.getElementById('gameWrapper').style.display = 'none';
        document.getElementById('opponentTurnBanner').style.display = 'none';
        document.getElementById('networkIndicator').style.display = 'none';
        document.body.style.pointerEvents = '';
        const lobby = document.getElementById('lobbyOverlay');
        lobby.style.display = '';
        document.getElementById('lobbyHome').style.display = 'none';
        document.getElementById('multiplayerLobby').style.display = '';
        document.getElementById('roomWaiting').style.display = 'none';
        document.getElementById('lobbyReady').style.display = 'none';
        document.getElementById('connectionBar').classList.add('visible');
        document.getElementById('lobbyStatus').textContent = '';
        listRooms();
        resetGameState();
        return;
    }

    // 只按稳定阵营 ID 与投降记录判断存活者；领地会在投降后转为中立，不能反过来参与胜者身份计算。
    const survivingKeys = getSurvivingPlayerKeys(gameState, surrenderCamp);
    const victoryCamp = survivingKeys.length === 1 ? campFromKey(survivingKeys[0], gameState) : null;

    if (gameState.isThreePlayer && victoryCamp === null) {
        // 三人投降：城市、行政区、部队全部归属中立AI
        const confirmed = await showConfirm(
            `确定要投降吗？\n${surrenderCamp.name}将退出战斗，领土与部队归属中立AI。`
        );
        if (!confirmed) return;
        logMessage(`${surrenderCamp.name}选择投降，领土与部队归属中立！`);
        _applyEliminationSurrender(surrenderCamp);
        // 投降方显示观战横幅
        const banner = document.getElementById('opponentTurnBanner');
        if (banner && isNetworkGame()) {
            const myCamp = getRoleCamp(gameState, myRole);
            if (myCamp === surrenderCamp) {
                banner.innerHTML = '<span>👁</span><span>您已战败，观战中</span>';
                banner.classList.add('visible');
            }
        }
        checkVictory();
        updateUI();
        updateButtonColors();
        _markSurrenderPending(surrenderCamp);
        broadcastAction('surrender');
        // 己方回合投降：走标准回合相位交接（下家获得回合开始结算，整轮锚点正常推进），
        // 相位内部会再广播一条 endTurn；不能裸跳指针，否则交接方缺一次收入/维修/毒素结算。
        if (!gameState.gameOver && gameState.currentCamp === surrenderCamp) {
            await _endTurnAfterSurrender();
        }
        // 投降可能把回合直接切到中立（未经过 endTurn 的 AI 链）：
        // 本地由本机立即接管；联机时非驱动方此调用为空操作，驱动方在收到广播后接管
        if (!gameState.gameOver && _campKey(gameState.currentCamp) === 'neutral') {
            resumeNeutralTurnIfNeeded().catch(e => console.warn('Neutral resume error:', e));
        }
        return;
    }

    const confirmed = await showConfirm(
        `确定要投降吗？\n${surrenderCamp.name}将立即战败，${victoryCamp.name}获得胜利。`
    );
    if (!confirmed) return;

    logMessage(`${surrenderCamp.name}选择投降，${victoryCamp.name}获得最终胜利！`);

    _applyFinalSurrender(surrenderCamp, victoryCamp);

    setTimeout(() => triggerVictoryEffect(), 1500);
    updateUI();
    updateButtonColors();
    _markSurrenderPending(surrenderCamp);
    broadcastAction('surrender');
}

// ===== 投降落地与联机重放 =====================
// 淘汰式投降（还有两名以上对手）：记录投降、归还港口、领土与部队移交中立。幂等。
function _applyEliminationSurrender(surrenderCamp) {
    if (!hasFactionSurrendered(gameState, surrenderCamp)) gameState.surrenderedCamps.push(surrenderCamp);
    const neutralCamp = campFromKey('neutral', gameState);
    restoreSurrenderedPorts(gameState, surrenderCamp);
    for (const tile of gameState.tiles) {
        if (tile.camp === surrenderCamp) tile.setCampWithFade(neutralCamp);
        if (tile.unit && tile.unit.camp === surrenderCamp) {
            tile.unit.camp = neutralCamp;
        }
    }
}

// 终局式投降（仅剩一名对手）：直接判负。幂等。
function _applyFinalSurrender(surrenderCamp, victoryCamp) {
    if (!hasFactionSurrendered(gameState, surrenderCamp)) gameState.surrenderedCamps.push(surrenderCamp);
    restoreSurrenderedPorts(gameState, surrenderCamp);
    gameState.gameOver = true;
    gameState.victoryCamp = victoryCamp;
}

// 己方回合投降后的回合交接：复用标准回合相位并保持 _turnProcessing 互斥。
async function _endTurnAfterSurrender() {
    if (_turnProcessing) return;
    _turnProcessing = true;
    try {
        await _doEndTurnPhase();
    } finally {
        _turnProcessing = false;
    }
}

// 联机：投降动作可能与并发动作竞争 revision 而被服务端拒绝（客户端队列随即清空）。
// 记录"本地待确认投降"，由 main.js 在每次远端快照落地后调用 reconcile 重放，直到快照收录为止。
function _markSurrenderPending(surrenderCamp) {
    if (!isNetworkGame()) return;
    gameState._localSurrenderPendingKey = _campKey(surrenderCamp);
    gameState._localSurrenderRetries = 0;
}

export async function reconcilePendingSurrender() {
    const key = gameState._localSurrenderPendingKey;
    if (!key || !isNetworkGame()) return;
    if ((gameState.surrenderedCamps || []).some(camp => _campKey(camp) === key)) {
        gameState._localSurrenderPendingKey = null;
        return;
    }
    if ((gameState._localSurrenderRetries || 0) >= 5) {
        gameState._localSurrenderPendingKey = null;
        notify('投降同步失败，请重新点击投降', 'error');
        return;
    }
    gameState._localSurrenderRetries = (gameState._localSurrenderRetries || 0) + 1;
    const surrenderCamp = campFromKey(key, gameState);
    if (!surrenderCamp) { gameState._localSurrenderPendingKey = null; return; }
    logMessage(`${surrenderCamp.name}的投降与对局进度冲突，正在重放`);
    const survivingKeys = getSurvivingPlayerKeys(gameState, surrenderCamp);
    if (survivingKeys.length === 1) {
        _applyFinalSurrender(surrenderCamp, campFromKey(survivingKeys[0], gameState));
        setTimeout(() => triggerVictoryEffect(), 1500);
    } else {
        _applyEliminationSurrender(surrenderCamp);
        checkVictory();
    }
    updateUI();
    updateButtonColors();
    broadcastAction('surrender');
    if (!gameState.gameOver && gameState.currentCamp === surrenderCamp) {
        await _endTurnAfterSurrender();
    }
    if (!gameState.gameOver && _campKey(gameState.currentCamp) === 'neutral') {
        resumeNeutralTurnIfNeeded().catch(e => console.warn('Neutral resume error:', e));
    }
}

// ==== E4 空军上校：航程 + 防空火力 目标约束 =====================
export const COLONEL_AIR_RANGE = COLONEL_CARD_DATA.range;
export const ANTIAIR_RADIUS = ANTI_AIR_RADIUS;

// 找到某阵营在场的上校单位（无则 null）
export function getColonelUnit(camp) {
    for (const t of gameState.tiles) {
        if (t.unit && t.unit.commander === 'colonel' && campToKey(t.unit.camp) === campToKey(camp) && t.unit.hp > 0) return t.unit;
    }
    return null;
}

// 兼容旧导入；实现来自 rules/antiAir.js 的单一规则源。
export const isAntiAirUnit = isAntiAirUnitRule;

// 兼容旧调用名；返回目标地块受到的敌方防空减伤百分比，而非“层数”。
export function getAALayers(tile, camp, tileMap, state = gameState) {
    return getAntiAirReduction(tile, camp, tileMap, { state });
}

// ==== 通用防空接口 =====================
// 接口1：对空防御——所有空袭伤害卡（俯冲扫射/地毯轰炸/空袭）共用
// 各防空来源按自身百分比累加，并与通用减伤共同遵守 85% 上限。
export function applyAADefense(dmg, tile, camp, tileMap, state = gameState) {
    const aa = getAALayers(tile, camp, tileMap, state);
    if (aa > 0) return Math.round(dmg * (1 - Math.min(COMBAT_BALANCE.defense.maximumReduction, aa)));
    return dmg;
}

// 接口2：空降减血——所有空降/空运卡（空降步兵/上校空运）共用
// 按累计防空百分比扣除最大生命值（不低于 1 HP），最高 85% 上限，保持生命上限不变。
export function applyAADropHP(unit, tile, camp, tileMap, state = gameState) {
    const aa = getAntiAirReduction(tile, camp, tileMap, { state, airspace: true });
    if (aa > 0) {
        const capped = Math.min(COMBAT_BALANCE.defense.maximumReduction, aa);
        const hpLoss = Math.round(unit.maxHp * capped);
        unit.hp = Math.max(1, unit.hp - hpLoss);
        unit.displayHp = unit.hp;
        return hpLoss;
    }
    return 0;
}

// 目标地块是否超出上校航程（硬限制）。防空火力不在此阻挡——它只降低伤害(见 _resolveDamage)。
// 无上校在场时不做限制（理论上没有空军卡可用）
export function isColonelTargetBlocked(tile, camp) {
    const colonel = getColonelUnit(camp);
    if (!colonel || !colonel.tile || !tile) return false;
    return hexDistance(colonel.tile, tile) > COLONEL_AIR_RANGE;
}

// ==== 对策卡系统 =====================

export function cancelCardTargeting() {
    gameState.cardTargeting = null;
    gameState._airliftTarget = null; // E4: 空运取消时清理
    hideTargetingBanner();
}

// 上校空军卡击杀效果：攻击者士气+1（含视觉特效）、经验（含目标等级加成）、击杀将领时全军士气+1
export function reapColonelKill(colonel, targetUnit) {
    if (!colonel || !targetUnit) return;
    if (raiseBaseMorale(colonel, getRoundIndex(gameState) + 2)) {
        spawnMoraleEffect(colonel); // 士气上升视觉特效
    }
    // 击杀经验：基础3 + 目标等级加成（与普攻击杀一致）+ 将领额外10
    const rankExtra = [0, 2, 5, 12, 20];
    const rankBonus = rankExtra[targetUnit._rank] || 0;
    const cmdBonus = (targetUnit.isCommanderUnit ?? Boolean(targetUnit.commander)) ? 10 : 0;
    colonel.addXP(3 + rankBonus + cmdBonus);
}


export function executeDroneDeploy(tianyanUnit, targetTile) {
    if (!tianyanUnit || tianyanUnit.commander !== 'tianyan' || areCommanderMechanicsSuppressed(tianyanUnit) || tianyanUnit.hp <= 0) {
        notifyRule('当前无法部署天眼哨机', 'error');
        return null;
    }
    if (tianyanUnit.camp !== gameState.currentCamp) {
        notifyRule('当前不是你的回合', 'error');
        return null;
    }
    const targetingPreview = resolveTargetingPreview(gameState, {
        cardId: 'drone_deploy',
        targeting: 'emptyTile'
    }, { myCamp: tianyanUnit.camp, hoveredTile: targetTile, isTileVisible: isVisibleForAction });
    if (!isResolvedTargetingCandidate(targetingPreview, targetTile)) {
        notifyRule('该位置无法部署', 'error');
        return null;
    }

    const drone = deployDrone(tianyanUnit, targetTile, {
        gameState,
        Unit,
        logMessage
    });
    if (!drone) return null;

    refreshDroneSignal(gameState, tianyanUnit.camp);
    if (gameState.skirmishFog) updateFogOfWar(gameState, tianyanUnit.camp);
    recalcAllFlankingMorale();
    updateRecruitCostDisplay();
    updateUI();
    broadcastAction('droneDeploy', {
        unitId: drone.id,
        commanderUnitId: tianyanUnit.id,
        x: targetTile.x,
        y: targetTile.y,
        q: targetTile.q,
        r: targetTile.r
    });
    return drone;
}

export function executeEngineerTrench(engineerUnit) {
    if (areCommanderMechanicsSuppressed(engineerUnit) || !isLandDeploymentTile(engineerUnit?.tile)) {
        notifyRule('水域地块无法修筑工事', 'error');
        return false;
    }
    const result = digEngineerTrench(engineerUnit, { gameState, logMessage });
    if (!result.ok) {
        notifyRule(result.message, 'error');
        return false;
    }

    invalidateBoard();
    presentFortificationBuilt(result.tile,'trench');
    recalcAllFlankingMorale();
    updateUI();
    broadcastAction('engineerTrench', {
        unitId: engineerUnit.id,
        q: result.tile.q,
        r: result.tile.r
    });
    return true;
}

export function executeEngineerFlak(engineerUnit) {
    if (areCommanderMechanicsSuppressed(engineerUnit) || !isLandDeploymentTile(engineerUnit?.tile)) {
        notifyRule('水域地块无法修筑工事', 'error');
        return false;
    }
    const result = digEngineerFlak(engineerUnit, { gameState, logMessage });
    if (!result.ok) {
        notifyRule(result.message, 'error');
        return false;
    }

    invalidateBoard();
    presentFortificationBuilt(result.tile,'flak');
    recalcAllFlankingMorale();
    updateUI();
    broadcastAction('engineerFlak', {
        unitId: engineerUnit.id,
        q: result.tile.q,
        r: result.tile.r
    });
    return true;
}

export function executeEngineerBunkerConstruction(engineerUnit, targetTile) {
    if (areCommanderMechanicsSuppressed(engineerUnit) || !isLandDeploymentTile(engineerUnit?.tile)) {
        notifyRule('水域地块无法修筑工事', 'error');
        return false;
    }
    const targetingPreview = resolveTargetingPreview(gameState, {
        cardId: 'engineer_bunker',
        targeting: 'emptyTile',
        engineerUnitId: engineerUnit?.id
    }, { myCamp: engineerUnit?.camp, hoveredTile: targetTile, isTileVisible: isVisibleForAction });
    if (!isResolvedTargetingCandidate(targetingPreview, targetTile)) {
        notifyRule('无法建造在该位置', 'error');
        return false;
    }
    const result = beginEngineerBunkerConstruction(engineerUnit, targetTile, { gameState, logMessage, Unit });
    if (!result.ok) {
        notifyRule(result.message, 'error');
        return false;
    }

    spawnRecruitEffect(targetTile.x, targetTile.y);
    triggerRecruitFlash(targetTile.x, targetTile.y);
    presentFortificationBuilt(targetTile,'bunker');
    recalcAllFlankingMorale();
    updateUI();
    broadcastAction('engineerBunkerStart', {
        unitId: engineerUnit.id,
        builtUnitId: result.bunker.id,
        readyRound: result.bunker._fortificationReadyRound,
        q: targetTile.q,
        r: targetTile.r
    });
    return true;
}

function presentFortificationBuilt(tile,kind) {
    enqueueResultFloatText({result:'fortificationBuilt',name:CONSTRUCTION_CONFIG[kind].name,
        x:tile.x,y:tile.y,q:tile.q,r:tile.r}, {gs:gameState});
}

export function executeConstructionAt(kind, targetTile, { builder = null, consumeBuilderAction = false } = {}) {
    const camp = gameState.currentCamp;
    const fieldKind = kind === 'trench' || kind === 'flak';
    const legal = fieldKind
        ? canBuildFieldFortificationAt(targetTile, kind, camp, gameState)
        : kind === 'bunker'
            ? canBuildBunkerAt(camp, targetTile, gameState)
            : kind === 'shoreBattery' && canBuildShoreBatteryAt(targetTile, camp, gameState);
    if (!legal) {
        notifyRule('无法在该位置建造所选工事', 'error');
        return false;
    }

    const supportingEngineer = builder?.commander === 'engineer'
        ? builder
        : findConstructionEngineer(gameState, camp);
    const campKey = _campKey(camp);
    const cost = constructionCost(kind, supportingEngineer, targetTile, gameState);
    if ((gameState.playerGold[campKey] || 0) < cost) {
        notifyRule('金币不足', 'error');
        return false;
    }
    gameState.playerGold[campKey] -= cost;

    let builtUnit = null;
    if (fieldKind) {
        installFieldFortification(targetTile,kind,camp,gameState);
        invalidateBoard();
    } else {
        const unitType = kind === 'bunker' ? 'mgNest' : kind;
        builtUnit = setDefenseBuildingBuilt(new Unit(unitType,camp,targetTile,false),gameState);
        if (kind === 'shoreBattery') recordShoreBatteryBuilt(gameState, camp);
        triggerRecruitFlash(targetTile.x, targetTile.y);
        spawnRecruitEffect(targetTile.x, targetTile.y);
    }

    if (consumeBuilderAction && builder) {
        builder.remainingMP = 0;
        builder.canAct = false;
    }
    recalcAllFlankingMorale();
    if (gameState.skirmishFog) _updateSkirmishFogAll();
    updateUI();
    logMessage(`${camp.name}修建【${CONSTRUCTION_CONFIG[kind].name}】`);
    presentFortificationBuilt(targetTile,kind);
    broadcastAction('buildFortification', {
        kind,
        builderUnitId: builder?.id || null,
        unitId: builtUnit?.id || null,
        q: targetTile.q,
        r: targetTile.r,
        cost,
        engineerDiscount: supportingEngineer?.commander === 'engineer',
        immediate: true,
        readyRound: builtUnit?._fortificationReadyRound ?? targetTile.fieldFortification?.operationalFromRound ?? null
    });
    return true;
}

export function executeFieldConstruction(unit, kind) {
    if (!canBuildFieldFortification(unit, kind, gameState)) {
        notifyRule('当前地块不能修建该工事', 'error');
        return false;
    }
    return executeConstructionAt(kind, unit.tile, { builder: unit, consumeBuilderAction: true });
}

export function executeBunkerConstruction(unit, targetTile) {
    return executeConstructionAt('bunker', targetTile, { builder: unit, consumeBuilderAction: true });
}

export function executeShoreBatteryConstruction(targetTile) {
    return executeConstructionAt('shoreBattery', targetTile);
}

export function executeAirfieldConstruction(cityTile) {
    const camp = gameState.currentCamp;
    if (!canBuildAirfieldAt(cityTile, camp, gameState)) {
        notifyRule('当前城市不能建设机场', 'error');
        return false;
    }
    const campKey = _campKey(camp);
    const cost = constructionCost('airfield', null, cityTile, gameState);
    if ((gameState.playerGold[campKey] || 0) < cost) {
        notifyRule('金币不足', 'error');
        return false;
    }
    gameState.playerGold[campKey] -= cost;
    cityTile.installation = {
        type: 'airfield', campKey, status: 'ready',
        operationalFromRound: nextFortificationRound(gameState),
        airCommandReadyRound: {}, cooldowns: {}
    };
    invalidateBoard();
    presentFortificationBuilt(cityTile,'airfield');
    updateUI();
    broadcastAction('buildAirfield', {
        q: cityTile.q, r: cityTile.r, cost,
        readyRound: cityTile.installation.operationalFromRound
    });
    return true;
}

export function executeFieldRepair(engineer, target) {
    return withMatchAction('fieldRepair', () => _executeFieldRepair(engineer, target));
}

function _executeFieldRepair(engineer, target) {
    if (!canFieldRepair(engineer, target, gameState)) {
        notifyRule('没有可抢修的建筑目标', 'error');
        return false;
    }
    const campKey = _campKey(engineer.camp);
    const cost = constructionCost('fieldRepair', engineer, null, gameState);
    if ((gameState.playerGold[campKey] || 0) < cost) {
        notifyRule('金币不足', 'error');
        return false;
    }
    gameState.playerGold[campKey] -= cost;
    const amount = target.heal(Math.round(target.maxHp * CONSTRUCTION_CONFIG.fieldRepair.healPct), {structureRepair:true});
    target._fieldRepairedAtTurn = gameState.turnCounter;
    engineer._fieldRepairCooldown = 0;
    engineer._engineerFieldRepairReadyRound = getRoundIndex(gameState) + CONSTRUCTION_CONFIG.fieldRepair.cooldown + 1;
    engineer.remainingMP = 0;
    engineer.canAct = false;
    updateUI();
    broadcastAction('fieldRepair', {
        unitId: engineer.id, targetId: target.id, amount, cost,
        readyRound: engineer._engineerFieldRepairReadyRound
    });
    return true;
}

function _getAirfieldStatsAttacker(launcherTile, airCampKey, colonel = getAirfieldColonel(launcherTile)) {
    if (colonel) return colonel;
    return {
        id: `airfield:${launcherTile.q},${launcherTile.r}:${airCampKey}`,
        type: 'airfield',
        camp: launcherTile.camp,
        tile: launcherTile,
        commander: null,
        isVirtualAirfield: true
    };
}

function _resolveAirCommandDamage(basePower, multiplier, target, launcherTile, {
    missingHpBonus = false, allowAntiAirPierce = true, estimate = false, airDefenseTiles = gameState.tileMap, kind
} = {}) {
    if (campaignBlocksAttack(gameState, target?.tile, target)) {
        return { damage: 0, isCrit: false, antiAir: 1, wardBlocked: true };
    }
    if (!estimate && target?.rollDodge?.(gameState)) {
        return { damage: 0, isCrit: false, antiAir: 0, dodged: true };
    }
    const colonel = getAirfieldColonel(launcherTile);
    const commanderAttackBonus = getMountedCommanderAirAttackBonus(launcherTile.unit, basePower);
    const campKey = _campKey(launcherTile.camp);
    const stacks = Math.min(COLONEL_AIR_MAX_STACKS, gameState._colonelAirStacks?.[campKey] || 0);
    const airBonus = colonel ? COLONEL_AIR_DAMAGE_BONUS + stacks * COLONEL_AIR_STACK_BONUS : 0;
    const neverSurrenderAtk = getNeverSurrenderAttackBonus(gameState, launcherTile.camp);
    const missingBonus = missingHpBonus
        ? getStrafeMissingHpAttack(target)
        : 0;
    const power = basePower + commanderAttackBonus + missingBonus;
    const airAttacker = launcherTile.unit || _getAirfieldStatsAttacker(launcherTile, campKey, null);
    const resolved = target._resolveDamage(
        airAttacker,
        target,
        multiplier,
        airBonus + neverSurrenderAtk + getIrisAirDamageBonus(gameState, launcherTile.camp, kind),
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
            floatOverride: estimate ? 1 : null,
            narrowFloat: !estimate && !launcherTile.unit,
            airDefenseTiles,
            antiAirFlatPierce: colonel && allowAntiAirPierce ? COLONEL_ANTI_AIR_PIERCE : 0,
            ordinaryIgnoreDef: isStrongpointTarget(target) ? 0.25 : 0
        }
    );
    return {
        damage: Math.max(1, Math.round(resolved.dmg)),
        isCrit: !!launcherTile.unit && resolved.isCrit,
        antiAir: resolved.antiAir,
        dodged: false
    };
}

/** 对可见单位估算空军伤害，沿用实战防御计算且不消耗本局随机数。 */
export function estimateAirCommandDamage(kind, launcher, target, multiplier, airDefenseTiles) {
    return _resolveAirCommandDamage(AIRFIELD_BASE_POWER, multiplier ?? AIR_COMMAND_CONFIG[kind].multiplier, target, launcher, {
        missingHpBonus: kind === 'strafe', allowAntiAirPierce: kind !== 'stukaDiveBomb', estimate: true, airDefenseTiles, kind
    }).damage;
}

/**
 * 地面/海军部队对无驻军但HP>0的敌方/中立城市造成攻城伤害。
 * 城市不是有克制行列的兵种，不复用 calculateDamage/COUNTER_RELATION——
 * 与 _resolveAirCommandDamage 同样的"独立简化伤害入口"思路。
 * 炮兵/军舰/岸防炮的火炮攻城修正（cannonSiegeDamageBonus）与海陆互攻减半
 * （crossDomainBonus）同层相加：军舰基础型号两者抵消回到基准效率，专精出
 * 攻陆加成的支援型巡洋舰则会叠加超出基准，让舰船与炮兵都能担当攻城手段。
 * 同一火炮加成在标准战斗管线中已对要塞单位（城市驻军/碉堡/岸防炮）并入②增伤乘区。
 */
function _resolveGroundNavalSiegeDamage(attacker, targetTile, { qixue = false, multiplier = 1 } = {}) {
    const crossDomainBonus = getCrossDomainDamageBonus(attacker, { tile: targetTile });
    const cannonSiegeBonus = isCannonSiegeTargetTile(targetTile, gameState.tileMap)
        ? getCannonSiegeDamageBonus(attacker) : 0;
    const fortificationBonus = isStrongpointTarget({ tile: targetTile })
        ? (attacker.getSpecializationAbility('fortificationDamage') || 0) : 0;
    const landDamageBonus = attacker.getSpecializationAbility('landDamage') || 0;
    const cmdDamageBonus = areCommanderMechanicsSuppressed(attacker) ? 0 : getCommanderDamageBonusPct(attacker);
    const damageBonus = crossDomainBonus + cannonSiegeBonus + fortificationBonus + landDamageBonus + cmdDamageBonus
        + getKmtLinkDamageBonus(attacker, gameState) + (qixue ? QIXUE_BALANCE.qixueDamageBonus : 0);
    const floatMult = attacker._calcFloat(false, false,
        (attacker._rankCritBonus || 0) + getIrisArtilleryCritBonus(gameState,attacker) + (qixue ? QIXUE_BALANCE.qixueCritBonus : 0));
    // 空城无驻军、无城墙固定减伤：城市HP自身即是缓冲，伤害不再走额外防御乘区。
    return {
        damage: calculateCityStructureDamage(attacker.getEffectiveAttack() * multiplier, damageBonus, floatMult),
        isCrit: floatMult > COMBAT_BALANCE.float.attack.critThreshold
    };
}

/** 轰炸命中无驻军的敌方/中立城市：结构照抄 _resolveAirCommandDamage；空城无城墙固定减伤，只剩防空覆盖。 */
function _resolveCityBombingSiegeDamage(basePower, multiplier, targetTile, launcherTile, { antiAirBypassPct = 0, allowAntiAirPierce = true, kind } = {}) {
    const colonel = getAirfieldColonel(launcherTile);
    const commanderAttackBonus = getMountedCommanderAirAttackBonus(launcherTile.unit, basePower);
    const campKey = _campKey(launcherTile.camp);
    const stacks = Math.min(COLONEL_AIR_MAX_STACKS, gameState._colonelAirStacks?.[campKey] || 0);
    const airBonus = colonel ? COLONEL_AIR_DAMAGE_BONUS + stacks * COLONEL_AIR_STACK_BONUS : 0;
    const neverSurrenderAtk = getNeverSurrenderAttackBonus(gameState, launcherTile.camp);
    const power = basePower + commanderAttackBonus;
    const floatMultiplier = launcherTile.unit
        ? gameState.rng.range(COMBAT_BALANCE.float.attack.min, COMBAT_BALANCE.float.attack.max)
        : gameState.rng.range(0.95, 1.05);
    let antiAir = getAntiAirReduction(targetTile, launcherTile.camp, gameState.tileMap, {
        state: gameState,
        bypassPct: antiAirBypassPct
    });
    if (allowAntiAirPierce && colonel) antiAir = Math.max(0, antiAir - COLONEL_ANTI_AIR_PIERCE);
    const reduction = Math.min(COMBAT_BALANCE.defense.maximumReduction, antiAir);
    return {
        damage: Math.max(1, Math.round(power * multiplier
            * (1 + airBonus + neverSurrenderAtk + getKmtLinkDamageBonus(launcherTile.unit, gameState) + getIrisAirDamageBonus(gameState, launcherTile.camp, kind)) * floatMultiplier * (1 - reduction))),
        isCrit: !!launcherTile.unit && floatMultiplier > COMBAT_BALANCE.float.attack.critThreshold,
        antiAir: reduction
    };
}

/**
 * 航母舰载机扫射无驻军城市：与 Unit.calculateDamage 的航母分支同一伤害管线
 * （挂载将领攻击修正、上校叠层、军衔加成、奥蕾莉亚誓约、防空减免），只是目标
 * 换成城市血池——空城无驻军防御/地形乘区，与 _resolveCityBombingSiegeDamage 一致。
 */
function _resolveCarrierCityStrafeDamage(carrierUnit, targetTile) {
    const colonelActive = carrierUnit.commander === 'colonel' && !areCommanderMechanicsSuppressed(carrierUnit);
    const campKey = _campKey(carrierUnit.camp);
    const stacks = colonelActive
        ? Math.min(COLONEL_AIR_MAX_STACKS, gameState._colonelAirStacks?.[campKey] || 0)
        : 0;
    const colonelBonus = colonelActive ? COLONEL_AIR_DAMAGE_BONUS + stacks * COLONEL_AIR_STACK_BONUS : 0;
    const carrierRankBonus = carrierUnit._unbranchedRankReward?.damageBonus || 0;
    const aureliaOathBonus = hasAureliaOathEffect(carrierUnit, gameState) ? AURELIA_OATH_EFFECT.attackBonusPct : 0;
    const commanderAttackBonus = getMountedCommanderAirAttackBonus(carrierUnit, carrierUnit.config.attack);
    const power = carrierUnit.config.attack + (carrierUnit._rankPanelAttackBonus || 0) + commanderAttackBonus;
    const floatMult = colonelActive || carrierUnit._rank >= 4
        ? carrierUnit._calcFloat(false, false, carrierUnit._rankCritBonus || 0)
        : gameState.rng.range(0.95, 1.05);
    let antiAir = getAntiAirReduction(targetTile, carrierUnit.camp, gameState.tileMap, { state: gameState });
    if (colonelActive) antiAir = Math.max(0, antiAir - COLONEL_ANTI_AIR_PIERCE);
    const cappedAntiAir = Math.min(COMBAT_BALANCE.defense.maximumReduction, antiAir);
    const defenseMulti = Math.max(
        COMBAT_BALANCE.defense.minimumMultiplier,
        1 - cappedAntiAir
    );
    return {
        damage: Math.max(1, Math.round(power * (1 + carrierRankBonus + colonelBonus + aureliaOathBonus
            + getIrisAirDamageBonus(gameState, carrierUnit.camp, 'strafe')
            + getKmtLinkDamageBonus(carrierUnit, gameState)) * floatMult * defenseMulti)),
        isCrit: floatMult > COMBAT_BALANCE.float.attack.critThreshold,
        antiAir: cappedAntiAir
    };
}

function _creditCarrierStrafeStack(attacker) {
    if (attacker.commander !== 'colonel' || areCommanderMechanicsSuppressed(attacker)) return;
    const key = _campKey(attacker.camp);
    gameState._colonelAirStacks ||= {};
    gameState._colonelAirStacks[key] = Math.min(COLONEL_AIR_MAX_STACKS, (gameState._colonelAirStacks[key] || 0) + 1);
}

const QIXUE_BALANCE = COMMANDER_BALANCE_CONFIG.berserker.balance;

function resolveQixueFan(attacker, from, target, impactMs, camp = attacker.camp) {
    const hits=[];
    const structures=[...qixueStructureTargets(gameState,attacker,from,target)];
    const note=(tile,dmg,isCrit,extra={},hpDamage=dmg,resolvedDamage=hpDamage)=>{
        hits.push({q:tile.q,r:tile.r,x:tile.x,y:tile.y,dmg,isCrit,hpDamage,resolvedDamage,...extra});
        if(resolvedDamage>0)enqueueResultFloatText({q:tile.q,r:tile.r,x:tile.x,y:tile.y,result:'damage',amount:resolvedDamage,isCrit,
            isCityDamage:!!extra.structure,timeLeft:900,delayMs:impactMs});
    };
    for(const {tile,pool,multiplier} of structures) {
        if(pool)continue; // keep the original per-unit combat roll order
        const power=attacker.getEffectiveAttack()*(1+QIXUE_BALANCE.qixueDamageBonus)*multiplier;
        const dmg=damageCampaignStructure(gameState,tile,power,{kind:'area',attacker});
        if(dmg)note(tile,dmg,false,{structure:true},dmg,Math.max(1,Math.round(power)));
    }
    for(const {tile,unit,multiplier} of qixueTargets(gameState,attacker,from,target,camp)) {
        if (campaignProtected(gameState,tile,unit)) {
            if(campaignBlocksAttack(gameState,tile,unit))presentCampaignWardBlock(gameState,tile,impactMs);
            continue;
        }
        const resolved=attacker._resolveDamage(attacker,unit,multiplier);
        const damage=Math.round(resolved.dmg);
        if(damage<=0)continue;
        if(impactMs) {
            unit._hpBarDelayUntil=performance.now()+impactMs;
            unit._deferImpactFxUntil=unit._hpBarDelayUntil;
        }
        const before=unit.hp;
        const damageResult = {};
        const killed=unit.applyDamage(damage,{source:'ranged',attacker,impactDelayMs:impactMs,damageResult});
        note(tile,damage,resolved.isCrit,{unitId:unit.id,killed},before-unit.hp,damageResult.amount);
        logMessage('狂战士【泣血】溅射对'+unit.camp.name+unit.config.name+'造成'+damage+'伤害');
    }
    for(const {tile,pool,multiplier} of structures) {
        if(!pool||pool.hp<=0)continue;
        if(campaignProtected(gameState,tile)||campaignProtected(gameState,pool)) {
            if(campaignBlocksAttack(gameState,tile)||campaignBlocksAttack(gameState,pool))_showWardCityBlock(tile,impactMs);
            continue;
        }
        const before=pool.hp;
        const hit=_resolveGroundNavalSiegeDamage(attacker,tile,{qixue:true,multiplier});
        const cityDamageResult={};
        damageCityWithFeedback(tile,hit.damage,gameState,{delayMs:impactMs,sourceCampKey:_campKey(camp),damageResult:cityDamageResult});
        if(pool.hp<before) {
            pool._citySiegeDamageRound=getRoundIndex(gameState);
            note(tile,before-pool.hp,hit.isCrit,{structure:true},before-pool.hp,cityDamageResult.amount);
        }
    }
    return hits;
}

/** 攻城：对无驻军的敌方/中立城市地块扣HP；近战单位在磨到0后就地跟进占领。 */
export function attackCityTile(attackerUnit, targetTile, options) {
    return withMatchAction('attack', () => withCampaignCombatAction(gameState,'attack',() => perfEnabled()
        ? measure('attackCityTile', () => _attackCityTile(attackerUnit, targetTile, options))
        : _attackCityTile(attackerUnit, targetTile, options)));
}
function _attackCityTile(attackerUnit, targetTile, options) {
    if (attackerUnit._campaignCanAttack === false) return false;
    if (gameState._replayMode || gameState.gameOver || attackerUnit.camp !== gameState.currentCamp) return false;
    if (!attackerUnit.canAct || !getAttackableTiles(attackerUnit, options).includes(targetTile)) {
        notifyRule('无法攻城：超出射程或单位已行动', 'error');
        return false;
    }

    const siegeOrigin = attackerUnit.tile;
    const fromX = siegeOrigin.x, fromY = siegeOrigin.y;
    attackerUnit._banzaiFollowupTurn = null;
    const toX = targetTile.x, toY = targetTile.y;
    const qixueActive = isQixueArmed(attackerUnit);
    const qixueImpactMs = qixueActive ? _qixueSiegeImpactDelay(attackerUnit,targetTile) : 0;
    const qixueFan = () => {
        if(!qixueActive)return null;
        const hits=resolveQixueFan(attackerUnit,attackerUnit.tile,targetTile,qixueImpactMs);
        attackerUnit._berserkerQixue=false;
        return hits;
    };
    if (targetTile._campaignStructure) {
        // Snapshot the tower's own flak before a lethal strike removes it.
        const carrierHit = attackerUnit.type === 'carrier' ? _resolveCarrierCityStrafeDamage(attackerUnit, targetTile) : null;
        const aaSources = carrierHit ? _collectAirStrikeAaSources([targetTile], attackerUnit.camp) : null;
        const roll = qixueActive
            ? attackerUnit._calcFloat(false,false,(attackerUnit._rankCritBonus||0)+QIXUE_BALANCE.qixueCritBonus) : 1;
        const power = carrierHit?.damage ?? (attackerUnit.getEffectiveAttack()*roll*(qixueActive?1+QIXUE_BALANCE.qixueDamageBonus:1));
        const isCrit = carrierHit?.isCrit ?? (qixueActive && roll>COMBAT_BALANCE.float.attack.critThreshold);
        const dealt = damageCampaignStructure(gameState,targetTile,power,{attacker:attackerUnit,kind:carrierHit?'air':'attack'});
        if (!dealt) return false;
        if (carrierHit) _creditCarrierStrafeStack(attackerUnit);
        const barrageStartedAt = performance.now();
        const isKatyusha = attackerUnit.type === 'ru_katyusha';
        const katyushaSplash = isKatyusha ? resolveKatyushaSplash(attackerUnit, targetTile, barrageStartedAt) : null;
        const qixueSplash=qixueFan();
        attackerUnit.canAct = false;
        attackerUnit.addXP(1);
        enqueueAttackDamageText({
            x: toX, y: toY, q: targetTile.q, r: targetTile.r,
            value: Math.max(1,Math.round(power)), isCrit, isCityDamage: true, timeLeft: 900,
            delayMs: qixueActive ? qixueImpactMs : _siegeImpactDelay(attackerUnit)
        }, isKatyusha);
        _presentSiegeAttack(attackerUnit, targetTile, {
            ...carrierHit, aaSources, structure: true, damage: dealt, isCrit, barrageStartedAt, katyushaSplash, qixueSplash, qixueImpactMs
        });
        updateUI();
        return true;
    }
    const poolTile = getCityPoolTile(targetTile, gameState.tileMap) || targetTile;
    if (campaignBlocksAttack(gameState,targetTile) || campaignBlocksAttack(gameState,poolTile)) {
        if(qixueActive)attackerUnit._berserkerQixue=false;
        _presentWardSiegeBlock(attackerUnit, targetTile, _nativeAttackImpactDelay(attackerUnit, targetTile));
        attackerUnit.canAct = false;
        updateUI();
        broadcastAction('attack', {
            isCitySiege: true, wardBlocked: true, attackerUnitId: attackerUnit.id,
            attackerType: attackerUnit.type, attackerIsDrone: !!attackerUnit._isDrone,
            fromX, fromY, fromQ: siegeOrigin.q, fromR: siegeOrigin.r,
            q: targetTile.q, r: targetTile.r, x: targetTile.x, y: targetTile.y,
            damage: 0, isCrit: false, cityHpAfter: targetTile.hp, cityCaptured: false,
            antiAir: attackerUnit.type === 'carrier' ? 1 : null
        });
        return true;
    }
    // 航母舰载机走独立的空军式伤害管线（挂载将领/上校/誓约加成 + 防空减免），
    // 与地面/海军攻城的结构伤害公式分开。
    const isCarrierStrafe = attackerUnit.type === 'carrier';
    const result = isCarrierStrafe
        ? _resolveCarrierCityStrafeDamage(attackerUnit, targetTile)
        : _resolveGroundNavalSiegeDamage(attackerUnit, targetTile, {qixue:qixueActive});
    if (isCarrierStrafe) _creditCarrierStrafeStack(attackerUnit);
    // 共享血池：攻击城内任意地块都扣同一池HP，并把脱战计时记在血池宿主（中心格）上。
    const poolHpBeforeSiege = Math.max(0, poolTile.hp || 0);
    const barrageStartedAt = performance.now();
    const cityDamageResult={};
    damageCityWithFeedback(targetTile,result.damage,gameState,{
        delayMs:qixueActive?qixueImpactMs:_nativeAttackImpactDelay(attackerUnit,targetTile),
        sourceCampKey:_campKey(attackerUnit.camp),air:isCarrierStrafe?'strafe':false,damageResult:cityDamageResult
    });
    result.damage=cityDamageResult.amount;
    const isKatyusha = attackerUnit.type === 'ru_katyusha';
    let katyushaSplash = null;
    if (isKatyusha) {
        stageKatyushaHealth(poolTile, poolHpBeforeSiege, poolTile.hp, barrageStartedAt);
        katyushaSplash = resolveKatyushaSplash(attackerUnit, targetTile, barrageStartedAt);
    }
    poolTile._citySiegeDamageRound = getRoundIndex(gameState);
    // 鹰链：航母舰载机（空军）与要塞单位的攻城结构伤害按血池剩余截断计入
    if (isEagleAirAttacker(attackerUnit) || isEagleFortressAttacker(attackerUnit)) {
        creditEagleSynergyDamage(_campKey(attackerUnit.camp), Math.min(result.damage, poolHpBeforeSiege));
    }

    const impactDelay = qixueActive ? qixueImpactMs : _siegeImpactDelay(attackerUnit);
    const qixueSplash=qixueFan();
    if(poolTile.hp<poolHpBeforeSiege) enqueueAttackDamageText({
        x: toX, y: toY, q: targetTile.q, r: targetTile.r,
        value: result.damage, isCrit: result.isCrit, isCityDamage: true,
        timeLeft: 900, delayMs: impactDelay
    }, isKatyusha);
    _presentSiegeAttack(attackerUnit, targetTile, { ...result, barrageStartedAt, katyushaSplash, qixueSplash, qixueImpactMs });

    let cityCaptured = false;
    const isAssault = !isRangedCombatAttack(attackerUnit);
    if (isAssault && !attackerUnit._imprisoned && !attackerUnit._isImmobile
        && targetTile.hp <= 0 && canUnitOccupyTile(attackerUnit, targetTile, gameState)) {
        attackerUnit.tile.unit = null;
        attackerUnit.tile = targetTile;
        targetTile.unit = attackerUnit;
        attackerUnit.moveDistance++;
        attackerUnit.startMovePath?.([{ x: fromX, y: fromY }, { x: targetTile.x, y: targetTile.y }],
            qixueActive ? { delayMs: impactDelay + COMMANDER_CONTACT_HOLD_MS }
                : attackerUnit.type === 'us_marine' ? { delayMs: impactDelay } : undefined);
        // 破城跟进：进入城郭格只是巷战进驻，只有踏上城市中心格才算夺取城市（区划变色）。
        if (targetTile.isCity) {
            updateDistrictColor(targetTile, attackerUnit.camp, attackerUnit);
            cityCaptured = true;
        }
    }
    attackerUnit.canAct = false;
    attackerUnit.addXP(1);

    recalcAllFlankingMorale();
    updateUI();
    const siegeEagleSynergyEvents = Array.isArray(gameState._pendingEagleSynergyEvents)
        ? gameState._pendingEagleSynergyEvents.splice(0)
        : [];
    broadcastAction('attack', {
        isCitySiege: true,
        attackerUnitId: attackerUnit.id,
        attackerType: attackerUnit.type,
        attackerIsDrone: !!attackerUnit._isDrone,
        fromX, fromY, fromQ: siegeOrigin.q, fromR: siegeOrigin.r,
        q: targetTile.q, r: targetTile.r,
        x: targetTile.x, y: targetTile.y,
        damage: result.damage, isCrit: result.isCrit,
        ...(qixueActive && {berserkerQixue:true,berserkerSplash:qixueSplash,qixueImpactMs,qixueWindupMs:COMMANDER_WINDUP_MS}),
        cityHpAfter: targetTile.hp, cityCaptured,
        specializationSplashResults: katyushaSplash?.length ? katyushaSplash : null,
        eagleSynergyEvents: siegeEagleSynergyEvents.length ? siegeEagleSynergyEvents : null,
        antiAir: isCarrierStrafe ? (result.antiAir || 0) : null
    });
    return true;
}

function _qixueSiegeImpactDelay(attacker,target) {
    const presentation=classifyAttackPresentation(attacker);
    return presentation===ATTACK_PRESENTATION.ASSAULT ? COMMANDER_WINDUP_MS : COMMANDER_WINDUP_MS + _nativeAttackImpactDelay(attacker,target,presentation);
}

function _siegeImpactDelay(attackerUnit) {
    return attackerUnit.type === 'carrier' ? CARRIER_STRAFE_IMPACT_MS
        : attackerUnit.type === 'fr_heavy_cannon' ? HEAVY_CANNON_IMPACT_MS
        : attackerUnit.type === 'ru_katyusha' ? KATYUSHA_IMPACT_MS
        : attackerUnit.type === 'us_marine' ? DRONE_PROJECTILE_IMPACT_MS
        : 0;
}

// Contact time for the same native attack presentation, even on a block or miss.
function _nativeAttackImpactDelay(unit, target, presentation = classifyAttackPresentation(unit)) {
    const special = _siegeImpactDelay(unit);
    if (special) return special;
    const { x, y } = unit.tile;
    if (presentation === ATTACK_PRESENTATION.FIRE_CANNON) return getProjectileFlightMs(x, y, target.x, target.y);
    if (presentation === ATTACK_PRESENTATION.FIRE_TORPEDO) return getTorpedoFlightMs(x, y, target.x, target.y);
    if (presentation === ATTACK_PRESENTATION.FIRE_TRACER) return unit.type === 'cpc_guerrilla' && !unit.isEmbarked
        ? CULTURE_STRIKE_TIMING.normalBullet : DRONE_PROJECTILE_IMPACT_MS;
    return 35; // native lunge reaches its apex at .22 × 160 ms
}

function _showWardCityBlock(targetTile, delayMs, options) {
    presentCampaignWardBlock(gameState, targetTile, delayMs,options);
    logMessage('城防护盾格挡了本次攻击。');
}

function _presentWardSiegeBlock(unit, targetTile, delayMs) {
    _presentSiegeAttack(unit, targetTile, { damage: 0, wardBlocked: true, antiAir: 1 });
    _showWardCityBlock(targetTile, delayMs,{air:unit.type==='carrier'?'strafe':false});
}

// Only presentation is shared. A tower is never occupied, so even its
// last hit must lunge and return; a fallen city instead uses the capture path.
function _presentSiegeAttack(attackerUnit, targetTile, {
    damage, isCrit = false, antiAir, aaSources, barrageStartedAt, katyushaSplash, structure = false, qixueSplash = null, qixueImpactMs = 0, wardBlocked = false
}) {
    const { x: fromX, y: fromY, q: fromQ, r: fromR } = attackerUnit.tile;
    const { x: toX, y: toY, q, r } = targetTile;
    const attackPresentation = classifyAttackPresentation(attackerUnit);
    const isKatyusha = attackerUnit.type === 'ru_katyusha';
    const visualBoard = gameState.tiles;
    const showAttack = () => {
    if (attackPresentation === ATTACK_PRESENTATION.FIRE_AIR_STRAFE) {
        const siegeAaSources = aaSources ?? _collectAirStrikeAaSources([targetTile], attackerUnit.camp);
        playSound('airstrike');
        spawnAirstrikeEffect(toX, toY, [{ q: targetTile.q, r: targetTile.r, dmg: damage, ...(wardBlocked && { wardBlocked }) }], 'diveStrafe', targetTile.q, targetTile.r, null, null, attackerUnit.camp, performance.now(), { antiAir, aaSources: siegeAaSources });
        setTimeout(() => {
            playSound('machinegun');
            for (let i = 0; i < 12; i++) {
                setTimeout(() => {
                    const muzzle = getDiveStrafeMuzzlePosition(toX, toY, 500 + i * 24);
                    spawnStrafeTracer(muzzle.x, muzzle.y, toX, toY);
                }, i * 24);
            }
        }, 500);
        if (!wardBlocked) setTimeout(() => {
            if (gameState.tiles !== visualBoard) return;
            if (isCrit) {
                const muzzle = getDiveStrafeMuzzlePosition(toX, toY, CARRIER_STRAFE_IMPACT_MS - 100);
                triggerPhysicalCriticalImpact(toX, toY, muzzle.x, muzzle.y, 'shot');
            }
            triggerScreenShake(isCrit ? 6 : 3, isCrit ? 200 : 120);
        }, CARRIER_STRAFE_IMPACT_MS);
        return;
    }
    if (attackPresentation !== ATTACK_PRESENTATION.FIRE_TORPEDO
        && attackerUnit.type !== 'fr_heavy_cannon' && attackerUnit.type !== 'ru_katyusha'
        && attackerUnit.type !== 'cpc_guerrilla') {
        playSound(attackPresentation === ATTACK_PRESENTATION.FIRE_TRACER
            ? 'machinegun'
            : attackPresentation === ATTACK_PRESENTATION.FIRE_CANNON
                ? 'cannon'
                : (isCrit ? 'crit' : 'attack'));
    }
    if (attackPresentation === ATTACK_PRESENTATION.FIRE_TORPEDO) {
        spawnTorpedo(fromX, fromY, toX, toY, isCrit, null, {noImpact:wardBlocked});
    } else if (attackPresentation === ATTACK_PRESENTATION.FIRE_CANNON) {
        const impact = wardBlocked ? null : () => {
            if (!isCrit) triggerAttackFlash(toX, toY, false);
            triggerRecoil(fromX, fromY, toX, toY);
            spawnDirectionalParticles(fromX, fromY, toX, toY, '#ff8844', isCrit ? 8 : 4);
            triggerScreenShake(isCrit ? 6 : 3, isCrit ? 200 : 120);
        };
        if (attackerUnit.type === 'fr_heavy_cannon') spawnHeavyCannonShell(fromX, fromY, toX, toY, isCrit, null, { wardBlocked });
        else if (isKatyusha) spawnKatyushaBarrage(fromX, fromY, toX, toY, isCrit, impact, { startedAt: barrageStartedAt, splash: katyushaSplash, wardBlocked });
        else spawnProjectile(fromX, fromY, toX, toY, isCrit, impact, {noImpact:wardBlocked});
    } else if (attackPresentation === ATTACK_PRESENTATION.FIRE_TRACER) {
        if (attackerUnit.type === 'cpc_guerrilla' && attackerUnit.isEmbarked) playSound('guerrillaShot');
        (attackerUnit.type === 'cpc_guerrilla' && !attackerUnit.isEmbarked ? spawnGuerrillaBullet : spawnDroneProjectile)(fromX, fromY, toX, toY, isCrit, wardBlocked ? null : () => {
            if (!isCrit) triggerAttackFlash(toX, toY, false);
            spawnDirectionalParticles(fromX, fromY, toX, toY, '#ff8844', isCrit ? 4 : 2);
        }, {noImpact:wardBlocked});
    } else {
        // A blocked melee assault lunges and returns but never draws the strike.
        if (!wardBlocked && !qixueSplash) {
            presentAssaultImpact(toX, toY, fromX, fromY, isCrit, {
                at: isCrit && (structure || targetTile.hp > 0) ? performance.now() + 35 : undefined
            });
            triggerScreenShake(isCrit ? 6 : 3, isCrit ? 200 : 120);
        }
        if (wardBlocked || structure || targetTile.hp > 0 || qixueSplash) {
            triggerCharge(attackerUnit.id, fromX, fromY, toX, toY);
            if (qixueSplash) holdChargeAtPeak(attackerUnit.id, COMMANDER_CONTACT_HOLD_MS);
        }
    }
    };
    if (!qixueSplash) { showAttack(); return; }
    const at = performance.now();
    const release = attackPresentation === ATTACK_PRESENTATION.ASSAULT ? COMMANDER_WINDUP_MS - 35 : COMMANDER_WINDUP_MS;
    const spec = { fromX, fromY, x: toX, y: toY, q, r, sourceId: attackerUnit.id, sourceUnit: attackerUnit };
    presentCommanderWindup('qixue', { ...spec, at });
    presentCommanderContact('qixue', { ...spec, at: at + qixueImpactMs });
    setTimeout(() => { if (gameState.tiles === visualBoard) showAttack(); }, release);
    emit('fx:qixueSlash', {
        fromX, fromY, fromQ, fromR, x: toX, y: toY, q, r, isCrit,
        isCitySiege: true, berserkerSplash: qixueSplash, qixueImpactMs, qixueImpactAt: at + qixueImpactMs
    });
}

function _collectAirStrikeAaSources(tiles, attackingCamp, { airspace = false } = {}) {
    const seen = new Set();
    const sources = [];
    for (const tile of tiles || []) {
        if (!tile) continue;
        const cov = resolveAntiAirCoverage(tile, attackingCamp, gameState.tileMap, {
            state: gameState,
            includeSources: true,
            airspace
        });
        for (const src of cov.sources || []) {
            if (!src?.tileKey || seen.has(src.tileKey)) continue;
            seen.add(src.tileKey);
            sources.push({ q: src.q, r: src.r });
        }
    }
    return sources;
}

function scheduleAirdropLanding(tile, landAt, {onLand,signal} = {}) {
    const {x,y,q,r,unit}=tile;
    unit._airdropLandAt=landAt;
    unit._airdropWaiting=false;
    setTimeout(() => {
        const currentTile=gameState.tileMap.get(q+','+r), currentUnit=currentTile?.unit;
        if (currentUnit?.id!==unit.id || currentUnit._airdropLandAt!==landAt) return;
        delete currentUnit._airdropLandAt;
        if (signal?.aborted || currentUnit.hp<=0) return;
        onLand?.(currentTile,currentUnit);
        spawnRecruitEffect(x,y);
        triggerRecruitFlash(x,y);
    },Math.max(0,Math.ceil(landAt-performance.now())));
}

export function startAirdropPresentation(tile, { delayMs = 0, onLand, aaSources = null } = {}) {
    const {x,y,q,r,unit}=tile;
    const startTime=performance.now()+delayMs;
    scheduleAirdropLanding(tile,startTime+AIRDROP_LANDING_MS,{onLand});
    spawnAirstrikeEffect(x,y,[],'airdrop',q,r,null,null,unit.camp,startTime,aaSources?{aaSources}:null);
    if(delayMs)setTimeout(()=>playSound('airstrike'),delayMs);
    else playSound('airstrike');
}

function applyAirdropAntiAir(unit,tile,pierce=0) {
    const raw=getAntiAirReduction(tile,unit.camp,gameState.tileMap,{state:gameState,airspace:true});
    // Native air-command landing rule: only AA counts and at least 1 HP survives.
    const reduction=Math.min(COMBAT_BALANCE.defense.maximumReduction,Math.max(0,raw-pierce));
    const loss=Math.round(unit.maxHp*reduction);
    if(loss>0)unit.hp=unit.displayHp=Math.max(1,unit.hp-loss);
    return {reduction,loss};
}

// The campaign owns placement and turn sequencing. Share native deployment
// concealment, landing effects and AA; one aircraft releases each row in order.
export function presentCampaignAirdrops(tiles,camp,{signal}={}) {
    if(!gameState.campaignMode||gameState.gameOver||gameState._replayMode||signal?.aborted)return 0;
    const rows=new Map();
    for(const tile of new Set(tiles)) {
        if(gameState.tileMap.get(tile.q+','+tile.r)!==tile||tile.unit?.camp!==camp||tile.unit.hp<=0)continue;
        if(!rows.has(tile.r))rows.set(tile.r,[]);
        rows.get(tile.r).push(tile);
    }
    const startedAt=performance.now();
    let duration=0;
    for(const row of rows.values()) {
        const pass=createAirdropPass(row), results=[];
        const aaSources=_collectAirStrikeAaSources(row,camp,{airspace:true});
        for(const stop of pass.stops) {
            const tile=gameState.tileMap.get(stop.q+','+stop.r), unit=tile.unit, before=unit.hp;
            const {reduction}=applyAirdropAntiAir(unit,tile), damage=before-unit.hp;
            scheduleAirdropLanding(tile,startedAt+stop.dropAtMs+pass.dropMs,{signal,onLand:()=>{
                if(damage) {
                    enqueueFloatText({kind:'damage',q:tile.q,r:tile.r,x:tile.x,y:tile.y,value:damage,timeLeft:850},{gs:gameState});
                    presentBloodRageHpChange(gameState,unit,before,{afterHeal:true});
                }
            }});
            results.push({q:tile.q,r:tile.r,unitId:unit.id,hp:unit.hp,aaDamage:damage,antiAir:reduction});
        }
        duration=Math.max(duration,pass.duration);
        const anchor=row[0];
        spawnAirstrikeEffect(anchor.x,anchor.y,results,'airdrop',anchor.q,anchor.r,null,null,camp,startedAt,{aaSources,airdropPass:pass});
    }
    if(duration)playSound('airstrike');
    return duration;
}

export function executeAirCommand(kind, launcherTile, targetTile, { aiPhase = null } = {}) {
    return withMatchAction('airCommand', () => withCampaignCombatAction(gameState,'air',() => perfEnabled()
        ? measure('executeAirCommand', () => _executeAirCommand(kind, launcherTile, targetTile, aiPhase))
        : _executeAirCommand(kind, launcherTile, targetTile, aiPhase)));
}
/** An authored one-shot sortie may arrive out of turn and from off-map.
 *  It uses native payloads/AA, but cannot spend a real airport's cooldown or gold. */
export function executeCampaignBombardment(launcherTile,targetTiles,{bomberWedge=null}={}) {
    if (!gameState.campaignMode || gameState.gameOver || gameState._replayMode
        || !isMechanicEnabled(gameState, 'airCommands')
        || launcherTile?.installation?.type !== 'airfield'
        || !isAirfieldOperational(launcherTile.installation)
        || !gameState._campaignCombat?.authorizeBombardment?.(launcherTile)) return 0;
    const at = performance.now();
    return withCampaignCombatAction(gameState,'air',() =>
        [...new Set(targetTiles.filter(Boolean))].slice(0,3).filter(targetTile =>
            withMatchAction('airCommand',() => _executeAirCommand('bombing',launcherTile,targetTile,null,at,bomberWedge?.get(targetTile)))
        ).length);
}

function _executeAirCommand(kind, launcherTile, targetTile, aiPhase, campaignStartedAt = null, bomberWing = null) {
    if (gameState._replayMode) return false;
    const scripted = campaignStartedAt !== null;
    const config = AIR_COMMAND_CONFIG[kind];
    const availability = scripted ? {available:true} : getAirCommandAvailability(kind, launcherTile, gameState);
    if (gameState.gameOver || !config || !availability.available || !isPlayableBoardTile(launcherTile) || !isPlayableBoardTile(targetTile)
        || gameState.tileMap.get(`${launcherTile.q},${launcherTile.r}`) !== launcherTile
        || gameState.tileMap.get(`${targetTile.q},${targetTile.r}`) !== targetTile
        || (!scripted && (hexDistance(launcherTile, targetTile) > getAirCommandRange(launcherTile)
            || (kind !== 'recon' && !isVisibleForAction(targetTile, launcherTile.camp, gameState))))) {
        notifyRule(availability.reason || '空军指令不可用', 'error');
        return false;
    }

    const results = [];
    const commandCost = scripted ? 0 : getAirCommandCost(kind, launcherTile, gameState);
    let destroyedFortification = null;
    let strikeAntiAir = 0;
    let aaSources = [];
    const towerCamp = _campKey(launcherTile.camp);
    const canStrikeStructure = tile=>canTargetCampaignStructure(gameState,tile,null,'air',towerCamp);
    // Unoccupied structures use the same anti-air and commander modifiers as
    // unoccupied cities, including the half-strength outer bombing ring.
    const addStructureHit = (tile, multiplier) => {
        const hit = _resolveCityBombingSiegeDamage(AIRFIELD_BASE_POWER, multiplier, tile, launcherTile,
            { kind, allowAntiAirPierce: kind !== 'stukaDiveBomb' });
        results.push({ q: tile.q, r: tile.r, damage: hit.damage, isCrit: hit.isCrit, isCampaignStructure: true });
        return hit.antiAir;
    };
    const wardBlocked = tile => campaignBlocksAttack(gameState, tile, tile.unit)
        && canAttack(gameState, launcherTile.camp, tile.unit?.camp || tile.camp)
        && tile.unit?._campaignTargetable !== false;
    const addWardBlock = tile => {
        strikeAntiAir = 1;
        results.push({ q:tile.q, r:tile.r, unitId:tile.unit?.id,
            damage:0, isCrit:false, wardBlocked:true });
    };
    if ((kind === 'strafe' || kind === 'stukaDiveBomb')
        && !canStrikeStructure(targetTile) && !canTargetWithSingleAirCommand(targetTile, launcherTile.camp, gameState)) return false;
    if (kind === 'strafe') {
        aaSources = _collectAirStrikeAaSources([targetTile], launcherTile.camp);
        const target = targetTile.unit;
        if (canStrikeStructure(targetTile)) strikeAntiAir = addStructureHit(targetTile, 1);
        else if (wardBlocked(targetTile)) addWardBlock(targetTile);
        else if (target) {
            const result = _resolveAirCommandDamage(AIRFIELD_BASE_POWER, 1, target, launcherTile, { missingHpBonus: true, kind });
            strikeAntiAir = Math.min(COMBAT_BALANCE.defense.maximumReduction, result.antiAir || 0);
            results.push({ q: targetTile.q, r: targetTile.r, unitId: target.id, damage: result.damage, killed: false, isCrit: result.isCrit, dodged: !!result.dodged });
        } else if ((targetTile.isCity || targetTile.isUrban) && targetTile.hp > 0 && canAttack(gameState, launcherTile.camp, targetTile.camp)) {
            // 扫射无驻军但HP>0的敌方/中立城市：与轰炸同一城市结构管线，削减城市HP
            const result = _resolveCityBombingSiegeDamage(AIRFIELD_BASE_POWER, 1, targetTile, launcherTile, { kind });
            strikeAntiAir = Math.min(COMBAT_BALANCE.defense.maximumReduction, result.antiAir || 0);
            results.push({ q: targetTile.q, r: targetTile.r, damage: result.damage, killed: false, isCrit: result.isCrit, isCitySiege: true });
        } else {
            const colonel = getAirfieldColonel(launcherTile);
            let rawAntiAir = getAntiAirReduction(targetTile, launcherTile.camp, gameState.tileMap, { state: gameState });
            if (colonel) rawAntiAir = Math.max(0, rawAntiAir - COLONEL_ANTI_AIR_PIERCE);
            strikeAntiAir = Math.min(COMBAT_BALANCE.defense.maximumReduction, rawAntiAir || 0);
            results.push({ q: targetTile.q, r: targetTile.r, damage: 0, killed: false, isCrit: false, isEmptyStrike: true });
        }
        // 复用上校扫射动画：战机俯冲 + 机炮扫射曳光弹（除烧牌部分外）
        playSound('airstrike');
        spawnAirstrikeEffect(targetTile.x, targetTile.y, results, 'diveStrafe', targetTile.q, targetTile.r, null, null, launcherTile.camp, performance.now(), { antiAir: strikeAntiAir, aaSources });
        setTimeout(() => {
            playSound('machinegun');
            const tx = targetTile.x, ty = targetTile.y;
            for (let i = 0; i < 20; i++) {
                setTimeout(() => {
                    const muzzle = getDiveStrafeMuzzlePosition(tx, ty, 600 + i * 20);
                    spawnStrafeTracer(muzzle.x, muzzle.y, tx, ty);
                }, i * 20);
            }
        }, 600);
    } else if (kind === 'bombing') {
        const colonel = getAirfieldColonel(launcherTile);
        let maxRawAntiAir = getAntiAirReduction(targetTile, launcherTile.camp, gameState.tileMap, { state: gameState });
        if (colonel) maxRawAntiAir = Math.max(0, maxRawAntiAir - COLONEL_ANTI_AIR_PIERCE);
        const affected = getTargetingAreaTiles(gameState, targetTile);
        aaSources = _collectAirStrikeAaSources(affected, launcherTile.camp);
        for (let index = 0; index < affected.length; index++) {
            const tile = affected[index];
            const target = tile.unit;
            if (canStrikeStructure(tile)) maxRawAntiAir = Math.max(maxRawAntiAir, addStructureHit(tile, index === 0 ? 1 : .5));
            else if (wardBlocked(tile)) addWardBlock(tile);
            else if (campaignProtected(gameState,tile,target)) continue;
            else if (target) {
                if (!canAttack(gameState, launcherTile.camp, target.camp) || target._campaignTargetable === false) continue;
                const result = _resolveAirCommandDamage(AIRFIELD_BASE_POWER, index === 0 ? 1 : 0.5, target, launcherTile, { kind });
                maxRawAntiAir = Math.max(maxRawAntiAir, result.antiAir || 0);
                results.push({ q: tile.q, r: tile.r, unitId: target.id, damage: result.damage, killed: false, isCrit: result.isCrit, dodged: !!result.dodged });
            } else if ((tile.isCity || tile.isUrban) && tile.hp > 0 && canAttack(gameState, launcherTile.camp, tile.camp)) {
                const result = _resolveCityBombingSiegeDamage(AIRFIELD_BASE_POWER, index === 0 ? 1 : 0.5, tile, launcherTile, { kind });
                maxRawAntiAir = Math.max(maxRawAntiAir, result.antiAir || 0);
                results.push({ q: tile.q, r: tile.r, damage: result.damage, isCrit: result.isCrit, isCitySiege: true });
            }
        }
        if (results.length === 0) {
            results.push({ q: targetTile.q, r: targetTile.r, damage: 0, killed: false, isCrit: false, isEmptyStrike: true });
        }
        strikeAntiAir = Math.max(strikeAntiAir, Math.min(COMBAT_BALANCE.defense.maximumReduction, maxRawAntiAir));
        const engineerProtectedAirfield = targetTile.isCity
            && targetTile.installation?.type === 'airfield'
            && isAirfieldOperational(targetTile.installation)
            && targetTile.unit?.commander === 'engineer'
            && targetTile.unit.camp === targetTile.camp;
        if (!engineerProtectedAirfield && !campaignProtected(gameState,targetTile) && targetTile.fortification && gameState.rng.chance(0.30)) {
            destroyedFortification = targetTile.fieldFortification?.type || targetTile.fortification;
            targetTile.fortification = null;
            targetTile.fieldFortification = null;
            invalidateBoard();
        }
        spawnAirstrikeEffect(targetTile.x, targetTile.y, results, 'carpetBomb', targetTile.q, targetTile.r, null, null, launcherTile.camp, campaignStartedAt ?? performance.now(), { antiAir: strikeAntiAir, aaSources, bomberWing });
        playSound('airstrike');
    } else if (kind === 'stukaDiveBomb') {
        aaSources = _collectAirStrikeAaSources([targetTile], launcherTile.camp);
        const target = targetTile.unit;
        if (canStrikeStructure(targetTile)) strikeAntiAir = addStructureHit(targetTile, config.multiplier);
        else if (wardBlocked(targetTile)) addWardBlock(targetTile);
        else if (target) {
            const result = _resolveAirCommandDamage(AIRFIELD_BASE_POWER, config.multiplier, target, launcherTile, { allowAntiAirPierce: false, kind });
            strikeAntiAir = Math.min(COMBAT_BALANCE.defense.maximumReduction, result.antiAir || 0);
            results.push({ q: targetTile.q, r: targetTile.r, unitId: target.id, damage: result.damage, killed: false, isCrit: result.isCrit, dodged: !!result.dodged });
        } else if ((targetTile.isCity || targetTile.isUrban) && targetTile.hp > 0 && canAttack(gameState, launcherTile.camp, targetTile.camp)) {
            const result = _resolveCityBombingSiegeDamage(AIRFIELD_BASE_POWER, config.multiplier, targetTile, launcherTile, { allowAntiAirPierce: false, kind });
            strikeAntiAir = Math.min(COMBAT_BALANCE.defense.maximumReduction, result.antiAir || 0);
            results.push({ q: targetTile.q, r: targetTile.r, damage: result.damage, killed: false, isCrit: result.isCrit, isCitySiege: true });
        } else {
            const rawAntiAir = getAntiAirReduction(targetTile, launcherTile.camp, gameState.tileMap, { state: gameState });
            strikeAntiAir = Math.min(COMBAT_BALANCE.defense.maximumReduction, rawAntiAir || 0);
            results.push({ q: targetTile.q, r: targetTile.r, damage: 0, killed: false, isCrit: false, isEmptyStrike: true });
        }
        playSound('airstrike');
        playStukaStrafe(targetTile, results, launcherTile.camp, { antiAir: strikeAntiAir, aaSources });
    } else if (kind === 'airdrop') {
        if (!canAirCommandAirdropAt(targetTile) || !isVisibleForAction(targetTile, launcherTile.camp, gameState)) return false;
        aaSources = _collectAirStrikeAaSources([targetTile], launcherTile.camp, { airspace: true });
        const colonel = getAirfieldColonel(launcherTile);
        const unit = new Unit('infantry', launcherTile.camp, targetTile, true);
        const {reduction:landingReduction,loss:hpLoss}=applyAirdropAntiAir(unit,targetTile,colonel?COLONEL_ANTI_AIR_PIERCE:0);
        strikeAntiAir=landingReduction;
        unit.canAct = false;
        unit.remainingMP = 0;
        results.push({ q: targetTile.q, r: targetTile.r, unitId: unit.id, hp: unit.hp, aaDamage: hpLoss, antiAir: landingReduction });
        startAirdropPresentation(targetTile, { aaSources });
    } else if (kind === 'recon') {
        if (!gameState.skirmishFog || gameState.campaignMode) return false;
        const antiAir = getAntiAirReduction(targetTile, launcherTile.camp, gameState.tileMap, { state: gameState });
        const radius = antiAir <= 0.25 ? 2 : 1;
        const duration = antiAir >= 0.50 ? 1 : 2;
        const reconRevealMs = AIRSTRIKE_TARGET_PROGRESS * AIRSTRIKE_FLIGHT.durationMs;
        beginFogPresentationHold(gameState, launcherTile.camp, reconRevealMs);
        applyScoutReveal(gameState, launcherTile.camp, targetTile.q, targetTile.r, radius, duration);
        markSubmarinesRevealedInArea(gameState, launcherTile.camp, targetTile, 0, duration);
        updateFogOfWar(gameState, launcherTile.camp);
        spawnAirstrikeEffect(targetTile.x, targetTile.y, [], 'recon', targetTile.q, targetTile.r, null, null, launcherTile.camp, performance.now(), { antiAir });
        playSound('airstrike');
        results.push({ q: targetTile.q, r: targetTile.r, radius, duration });
    } else {
        return false;
    }

    const airCampKey = _campKey(launcherTile.camp);
    const colonel = getAirfieldColonel(launcherTile);
    const statsAttacker = _getAirfieldStatsAttacker(launcherTile, airCampKey, colonel);

    const impactDelay = AIR_COMMAND_IMPACT_DELAY_MS[kind];
    const fireSeaCoords = [];
    const detonatedMines = [];
    const startedAt = campaignStartedAt ?? performance.now();
    const impactAt = startedAt + (impactDelay || 0);
    if (Number.isFinite(impactDelay)) {
        gameState._pendingEagleSynergyEvents = [];
        withFloatTextImpactTiming(startedAt, impactDelay, () => {
            for (const hit of results) {
                const tile = gameState.tileMap.get(`${hit.q},${hit.r}`);
                hit.resolvedDamage=0;
                if (hit.isCampaignStructure) {
                    hit.hpDamage=damageCampaignStructure(gameState,tile,hit.damage,{kind:'air',sourceCampKey:airCampKey});
                    if(hit.hpDamage>0)hit.resolvedDamage=Math.max(1,Math.round(hit.damage));
                } else if (hit.wardBlocked) {
                    const air=kind==='strafe'?'strafe':'bomb';
                    if (tile.unit) presentCampaignWardBlock(gameState, tile, impactDelay,{air});
                    else _showWardCityBlock(tile, impactDelay,{air});
                    hit.hpDamage=0;
                } else if (campaignProtected(gameState,tile,tile.unit)) {
                    hit.hpDamage=0;
                } else if (hit.dodged) {
                    tile.unit?._triggerDodge?.(gameState, impactDelay);
                } else if (hit.isCitySiege) {
                    const pool = getCityPoolTile(tile, gameState.tileMap) || tile;
                    const before = pool.hp;
                    const cityDamageResult={};
                    damageCityWithFeedback(tile,hit.damage,gameState,{delayMs:impactDelay, sourceCampKey:airCampKey,
                        air:kind==='strafe'?'strafe':'bomb',damageResult:cityDamageResult});
                    pool._citySiegeDamageRound = getRoundIndex(gameState);
                    hit.hpDamage = before - pool.hp;
                    if(hit.hpDamage>0)hit.resolvedDamage=Math.max(0,Math.round(cityDamageResult.amount));
                    creditEagleSynergyDamage(airCampKey, hit.hpDamage);
                } else if (tile.unit?.id === hit.unitId && tile.unit) {
                    const unit = tile.unit;
                    unit._hpBarDelayUntil = impactAt;
                    unit._deferImpactFxUntil = impactAt;
                    const before = unit.hp;
                    const damageResult = {};
                    hit.killed = unit.applyDamage(hit.damage, {
                        source: 'ranged', attacker: statsAttacker, sourceCampKey: airCampKey, eagleAirForceCampKey: airCampKey, isCrit: hit.isCrit,
                        impactDelayMs: Math.max(0, impactAt - performance.now()),
                        eagleDeferred: false, wardAir:kind==='strafe'?'strafe':'bomb',damageResult
                    });
                    hit.hpDamage = Math.max(0, before - unit.hp);
                    hit.resolvedDamage=damageResult.amount;
                    hit.dodged = damageResult.dodged === true;
                    if (!hit.killed && !hit.dodged && (!damageResult.wardAbsorbed || hit.resolvedDamage>0)
                        && tile === targetTile && (kind === 'bombing' || kind === 'stukaDiveBomb')) {
                        const before=-getFireSeaDefenseReduction(unit);
                        if (applyFireSeaToUnit(unit,launcherTile.camp,gameState)) {
                            unit._fireSeaVisualDelayUntil = impactAt;
                            fireSeaCoords.push({ q: tile.q, r: tile.r, unitId: unit.id });
                            // The damage number owns the first impact slot. A
                            // refresh only renews duration, not the penalty.
                            const after=-getFireSeaDefenseReduction(unit);
                            if (after<before) {
                                const {x,y,q,r}=tile;
                                enqueueResultFloatText({result:'statReduced',stat:'defense',before,after,x,y,q,r,
                                    afterImpactMs:FLOAT_TEXT_GAP_MS},{gs:gameState,stagger:false});
                            }
                        }
                    }
                } else {
                    hit.hpDamage = 0;
                }
            }
            // 轰炸（覆盖7格）、扫射、斯图卡命中时，引爆打击范围内所有非己方布设的地雷/水雷
            const strikeTiles = kind === 'bombing'
                ? getTargetingAreaTiles(gameState, targetTile)
                : (kind === 'strafe' || kind === 'stukaDiveBomb')
                    ? [targetTile]
                    : [];
            for (const tile of strikeTiles) {
                if (!tile?._minePlanted || tile._mineCampKey === airCampKey) continue;
                const mineType = tile._mineType || 'land';
                detonatedMines.push({ q: tile.q, r: tile.r, mineType, mineCampKey: tile._mineCampKey || null });
                tile._minePlanted = false;
                tile._mineCampKey = null;
                tile._mineType = null;
                const mineName = mineType === 'water' ? '水雷' : '地雷';
                logMessage(`💥 ${launcherTile.camp.name}【${config.name}】引爆了(${tile.q},${tile.r})的${mineName}！`);
            }
            if (detonatedMines.length > 0) invalidateBoard();
            const texts = buildAirCommandDamageTexts(results, gameState.tileMap, startedAt);
            for (const entry of texts) enqueueResultFloatText({ ...entry, result:'damage', amount:entry.value });
        });
        const untilImpact = scripted ? Math.max(0, impactAt - performance.now()) : impactDelay;
        playAirCommandImpact(kind, results, gameState.tileMap, untilImpact, { detonatedMines });
        if (gameState.skirmishFog) _updateSkirmishFogAll();
    }

    if (!scripted) markAirCommandUsed(kind, launcherTile, gameState);
    if (colonel && !scripted) {
        gameState._colonelAirStacks ||= {};
        gameState._colonelAirStacks[airCampKey] = Math.min(COLONEL_AIR_MAX_STACKS, (gameState._colonelAirStacks[airCampKey] || 0) + 1);
    }
    if (kind === 'airdrop') {
        if (targetTile.isCity && targetTile.camp !== launcherTile.camp) {
            updateDistrictColor(targetTile, launcherTile.camp, targetTile.unit);
        }
        if (gameState.skirmishFog) _updateSkirmishFogAll();
    }
    if (gameState.gameOver) updateButtonColors();
    recalcAllFlankingMorale();
    updateUI();
    broadcastAction('airCommand', {
        kind,
        ...(aiPhase ? { aiPhase } : {}),
        ...(scripted ? { scripted: true } : {}),
        launcherQ: launcherTile.q,
        launcherR: launcherTile.r,
        targetQ: targetTile.q,
        targetR: targetTile.r,
        sourceUnitId: statsAttacker.id,
        sourceUnitType: statsAttacker.type,
        ...(colonel ? { colonelId: colonel.id, colonelCommander: colonel.commander || 'colonel' } : {}),
        cost: commandCost,
        readyRound: launcherTile.installation?.airCommandReadyRound?.[kind] ?? 0,
        destroyedFortification,
        fireSeaCoords,
        detonatedMines,
        eagleSynergyEvents: Number.isFinite(impactDelay) ? gameState._pendingEagleSynergyEvents.splice(0) : [],
        antiAir: strikeAntiAir,
        aaSources,
        results
    }, airCampKey);
    emit('match:airCommandResolved',{kind,camp:launcherTile.camp,launcherTile,targetTile,scripted,startedAt,
        cost:commandCost,strikeAntiAir,aaSources,results});
    return true;
}

// 无人机自杀式袭击
export function executeDroneSuicide(droneUnit, targetTile) {
    return withMatchAction('droneSuicide', () => _executeDroneSuicide(droneUnit, targetTile));
}

function _executeDroneSuicide(droneUnit, targetTile) {
    if (!droneUnit || !droneUnit._isDrone || !canNeutralAttackTile(gameState, droneUnit, targetTile)) return false;
    refreshDroneSignal(gameState, droneUnit.camp);
    if (droneUnit.morale === 0) {
        notifyRule('哨机当前无法行动', 'error');
        return false;
    }
    const targetingPreview = resolveTargetingPreview(gameState, {
        cardId: 'drone_suicide',
        targeting: 'anyTileGlobal',
        droneId: droneUnit.id
    }, { myCamp: droneUnit.camp, hoveredTile: targetTile, isTileVisible: isVisibleForAction });
    if (!isResolvedTargetingCandidate(targetingPreview, targetTile)) {
        notifyRule('无法对该目标释放自爆', 'error');
        return false;
    }
    const fromTile = droneUnit.tile;
    gameState._pendingEagleSynergyEvents = [];

    const results = [];
    const dCampKey = _campKey(droneUnit.camp);
    const applySuicideDamage = (tile, multiplier) => {
        if (!canNeutralAttackTile(gameState, droneUnit, tile)) return null;
        if (campaignBlocksAttack(gameState,tile,tile.unit)
            && canAttack(gameState, droneUnit.camp, tile.unit?.camp || tile.camp)) {
            const duration = Math.min(400, 180 + Math.hypot(targetTile.x-fromTile.x, targetTile.y-fromTile.y) * .35);
            if (tile.unit) presentCampaignWardBlock(gameState,tile,duration);
            else _showWardCityBlock(tile,duration);
            return null;
        }
        if (tile.unit && tile.unit.camp !== droneUnit.camp) {
            const baseResult = droneUnit._resolveDamage(droneUnit,tile.unit,1,
                getIrisAirDamageBonus(gameState,droneUnit.camp,'drone'),false,false,true);
            const dmg = Math.round(baseResult.dmg * multiplier);
            if (dmg <= 0) return null;
            const damageResult = {};
            const killed = tile.unit.applyDamage(dmg, { source: 'ranged', attacker: droneUnit, damageResult });
            if (damageResult.amount > 0) enqueueResultFloatText({
                x: tile.x, y: tile.y, q: tile.q, r: tile.r,
                result:'damage', amount:damageResult.amount, isCrit: baseResult.isCrit, timeLeft: 900
            });
            const result = { q: tile.q, r: tile.r, x: tile.x, y: tile.y, dmg, killed, isCrit: baseResult.isCrit };
            results.push(result);
            return result;
        }
        // 无驻军但HP>0的敌方/中立城市：自爆冲击削减城市结构HP，与攻城同一血池管线
        // （空城无防御乘区；无人机无攻城增伤来源，火力×独立浮动×自爆倍率直接结算）。
        if (!tile.unit && (tile.isCity || tile.isUrban) && (Number(tile.hp) || 0) > 0
            && canAttack(gameState, droneUnit.camp, tile.camp)) {
            const poolTile = getCityPoolTile(tile, gameState.tileMap) || tile;
            const poolHpBefore = Math.max(0, poolTile.hp || 0);
            if (poolHpBefore <= 0) return null;
            const floatMult = droneUnit._calcFloat(false, false, droneUnit._rankCritBonus || 0);
            const dmg = Math.round(calculateCityStructureDamage(
                droneUnit.getEffectiveAttack(), getKmtLinkDamageBonus(droneUnit, gameState) + getIrisAirDamageBonus(gameState,droneUnit.camp,'drone'), floatMult) * multiplier);
            if (dmg <= 0) return null;
            const cityDamageResult={};
            damageCityWithFeedback(tile,dmg,gameState,{sourceCampKey:dCampKey,air:'bomb',damageResult:cityDamageResult});
            poolTile._citySiegeDamageRound = getRoundIndex(gameState);
            // 鹰链：无人机是空军资产，结构伤害按血池剩余截断计入（与航母攻城一致）
            if (isEagleAirAttacker(droneUnit)) {
                creditEagleSynergyDamage(dCampKey, Math.min(dmg, poolHpBefore));
            }
            const isCrit = floatMult > COMBAT_BALANCE.float.attack.critThreshold;
            if(cityDamageResult.amount>0)enqueueFloatText({
                x: tile.x, y: tile.y, q: tile.q, r: tile.r,
                value: cityDamageResult.amount, isCrit, isCityDamage: true, timeLeft: 900
            });
            const result = { q: tile.q, r: tile.r, x: tile.x, y: tile.y, dmg, killed: false, isCrit, isCitySiege: true };
            results.push(result);
            return result;
        }
        return null;
    };

    // 主目标
    const mainText = applySuicideDamage(targetTile, 3);

    // 穿刺目标（身后1格左右2个）
    const piercingTiles = getSuicidePiercingTiles(gameState, fromTile, targetTile);
    for (const pt of piercingTiles) {
        applySuicideDamage(pt, 1.5);
    }

    // 视觉效果：无人机棋子飞向目标
    spawnDroneDive(fromTile.x, fromTile.y, targetTile.x, targetTile.y, dCampKey);

    const pierceTexts = results.filter(r => !(r.q === targetTile.q && r.r === targetTile.r));
    logMessage(`✈️💥 无人机自爆对主目标造成${mainText ? mainText.dmg : 0}伤害，穿刺造成${pierceTexts.length ? pierceTexts.map(r => r.dmg).join('/') : 0}伤害`);

    // 消耗全部行动力并坠毁
    droneUnit.remainingMP = 0;
    droneUnit.canAct = false;
    droneUnit.hp = 0;
    droneUnit.destroy(null);
    clearselection({ preserveInspection: gameState.aiActing });
    recalcAllFlankingMorale();
    if (gameState.skirmishFog) _updateSkirmishFogAll();
    updateRecruitCostDisplay();
    updateUI();
    const suicideEagleSynergyEvents = Array.isArray(gameState._pendingEagleSynergyEvents)
        ? gameState._pendingEagleSynergyEvents.splice(0)
        : [];
    broadcastAction('droneSuicide', {
        fromX: fromTile.x,
        fromY: fromTile.y,
        x: targetTile.x,
        y: targetTile.y,
        q: targetTile.q,
        r: targetTile.r,
        campKey: dCampKey,
        unitId: droneUnit.id,
        results,
        eagleSynergyEvents: suicideEagleSynergyEvents.length ? suicideEagleSynergyEvents : null
    });
    return true;
}

function endGuerrillaConcealment(unit) {
    unit._guerrillaHiddenThroughRound = null;
    unit._guerrillaReadyRound = getRoundIndex(gameState) + GUERRILLA_CONCEALMENT_CONFIG.cooldown + 1;
}

export function getRiverGateSwitchMessage(state = gameState) {
    return getRiverGateOpenLane(state) === 'north'
        ? '中央水闸开启北桥，南侧河段涨水封渡。'
        : '中央水闸开启南渡口，北侧河段涨水封渡。';
}

export function executeRiverGateSwitch(tile) {
    if (!switchRiverGate(gameState, tile)) return false;
    const selected = gameState.selectedUnit;
    if (selected) {
        gameState.movableTiles = getMovableTiles(selected);
        gameState.attackableTiles = getAttackableTiles(selected);
        refreshChainAttackPlans(selected);
    }
    const openLane = getRiverGateOpenLane(gameState);
    playSound('commanderSkill');
    logMessage(`🌊 ${getRiverGateSwitchMessage()}`);
    invalidateBoard();
    updateUI();
    broadcastAction('riverGateSwitch', {
        q: tile.q, r: tile.r, x: tile.x, y: tile.y,
        openLane
    });
    return true;
}

export function executeHeavyCannonStance(unit) {
    if (getHeavyCannonStanceBlock(unit, gameState)
        || (isNetworkGame() && !gameState.aiActing && !isMyTurn(unit.camp))) return false;
    unit._heavyCannonDeployed = !isHeavyCannonDeployed(unit);
    unit._heavyCannonStanceReadyRound = getRoundIndex(gameState) + HEAVY_CANNON_STANCE.cooldownRounds + 1;
    unit.displaySpeed = unit.getEffectiveSpeed();
    unit.remainingMP = unit.movedThisTurn || unit._heavyCannonAutoFiredThisTurn ? 0 : unit.displaySpeed;
    if (unit.remainingMP > 0) unit.canAct = true;
    const label = unit._heavyCannonDeployed ? '架设部署' : '机动收起';
    spawnCommanderSkillEffect(unit.tile.x, unit.tile.y, '⚙️', label);
    if (gameState.selectedUnit === unit) {
        gameState.movableTiles = getMovableTiles(unit);
        gameState.attackableTiles = getAttackableTiles(unit);
        refreshChainAttackPlans(unit);
    }
    updateUI();
    broadcastAction('heavyCannonStance', { q: unit.tile.q, r: unit.tile.r, label });
    return true;
}

export function executeCultureStrike(unit, targetTile) {
    return withMatchAction('cultureStrike', () => {
        if (gameState._replayMode || gameState.gameOver || !isCultureStrikeTurn(unit, gameState)) return false;
        const plan = planCultureStrike(unit, targetTile, gameState, { commit: true });
        if (!plan) return false;

        const timing = CULTURE_STRIKE_TIMING;
        const config = CULTURE_STRIKES[unit.type];
        const isChain = plan.kind === 'samuraiChain';
        const impactDelay = isChain ? timing.charge + plan.hits.length * timing.cut + timing.exit + timing.hold
            : timing.lock + (plan.path.length - 1) * timing.bulletPerHex;
        if (isStealthGuerrilla(unit)) endGuerrillaConcealment(unit);
        if (isChain) {
            unit._banzaiReadyRound = getRoundIndex(gameState) + config.cooldown + 1;
            unit._banzaiFollowupTurn = null;
        } else {
            unit._guerrillaReadyRound = getRoundIndex(gameState) + config.cooldown + 1;
        }
        unit.canAct = false;
        unit.remainingMP = 0;
        const startedAt = performance.now();
        // All strikes read the caster's pre-settlement attack and modifiers.
        const spendsQixue=isQixueArmed(unit);
        let pierced = 0;
        const attacks = plan.hits.map(({ tile, multiplier }) => {
            const target = tile.unit;
            const delayMs = isChain ? impactDelay : timing.lock + hexDistance(plan.origin, tile) * timing.bulletPerHex;
            const baseMulti = isChain ? multiplier : config.multiplier * config.retention ** pierced;
            const attack = withFloatTextImpactTiming(startedAt, delayMs, () => unit.calculateDamage(target, delayMs, {
                baseMulti, showDamageText: false
            }));
            if (!isChain && !attack.dodged && !attack.wardBlocked) pierced++;
            return { tile, target, delayMs, attack, multiplier: baseMulti };
        });
        // This resolved order already read Qixue's damage boost. Its own
        // trajectory still owns the footprint; do not add a second strike.
        if (spendsQixue) unit._berserkerQixue=false;
        let xp = 0;
        const results = attacks.map(({ tile, target, delayMs, attack, multiplier }) => withFloatTextImpactTiming(startedAt, delayMs, () => {
            let dmg = 0, killed = false;
            if (!attack.dodged && !attack.wardBlocked && target.hp > 0) {
                const before = target.hp;
                const damageResult = {};
                target._hpBarDelayUntil = startedAt + delayMs;
                target._deferImpactFxUntil = startedAt + delayMs;
                killed = target.takeDamage(attack.dmg, unit, false, {
                    isCrit: attack.isCrit, impactDelayMs: delayMs, skipIrisBloodline:true, damageResult
                });
                dmg = Math.max(0, before - target.hp);
                xp += (attack.isCrit ? 3 : 1) + (killed ? 3 + ([0, 2, 5, 12, 20][target._rank] || 0) : 0);
                if (damageResult.amount > 0) enqueueResultFloatText({ q: tile.q, r: tile.r, x: tile.x, y: tile.y, result:'damage', amount:damageResult.amount,
                    isCrit: attack.isCrit, timeLeft: 900, delayMs });
            }
            return { q: tile.q, r: tile.r, unitId: target.id, dmg, killed, delayMs, multiplier,
                dodged: Boolean(attack.dodged), ...(attack.wardBlocked && {wardBlocked:true}) };
        }));
        if (xp > 0 && unit.hp > 0) unit.addXP(xp);

        if (plan.landing && unit.hp > 0) {
            const { origin, landing } = plan;
            origin.unit = null;
            landing.unit = unit;
            unit.tile = landing;
            unit.movePath = null;
            unit.movedThisTurn = true;
            unit.moveDistance += plan.path.slice(1).reduce((total, tile, i) =>
                total + hexDistance(plan.path[i], tile), 0);
            applyMovedTransportState(unit,gameState,Math.max(0,startedAt+impactDelay-timing.hold-performance.now()),origin);
            if (unit.isEmbarked) unit._berserkerQixue = false;
            clearPortDepartureState(unit, origin, landing);
            if (landing.isCity && landing.camp !== unit.camp) updateDistrictColor(landing, unit.camp, unit);
            if (landing.isPort) capturePort(gameState, landing, unit);
            if (unit.commander === 'tianyan') refreshDroneSignal(gameState, unit.camp);
            if (gameState.skirmishFog) beginFogPresentationHold(gameState, unit.camp, impactDelay - timing.hold);
        }
        const effect = {
            kind: plan.kind, unitId: unit.id, campKey: _campKey(unit.camp), impactDelay,
            path: plan.path.map(({ q, r }) => ({ q, r })), results
        };
        presentCultureStrike(gameState, effect, startedAt);
        if (plan.landing && unit.tile === plan.landing && unit.hp > 0) {
            const landingDelay = impactDelay - timing.hold;
            const mine = triggerMovementMine(unit, plan.landing, Math.max(0, startedAt + landingDelay - performance.now()));
            if (mine) effect.landingMine = { ...mine, unitId: unit.id, killed: unit.hp <= 0, delayMs: landingDelay };
        }
        recalcAllFlankingMorale();
        if (gameState.skirmishFog) _updateSkirmishFogAll();
        logMessage(`${unit.camp.name}${unit.config.name}发动【${config.name}】，命中${results.filter(hit => !hit.dodged && !hit.wardBlocked).length}个目标`);
        clearselection({ preserveInspection: gameState.aiActing });
        updateUI();
        broadcastAction('cultureStrike', effect);
        return true;
    });
}

// 天衡【日月天衡】：回收刚结束回合阵营的真实剩余行动力，满阈值自动释放。
function _accrueSunMoonForCamp(campKey, totalRemaining) {
    if (!campKey || campKey === 'neutral' || !hasTianhengSynergyActive(gameState, campKey)) {
        return null;
    }
    const affectedIds = accrueSunMoonCharge(gameState, campKey, totalRemaining, (unit, before, after) => {
        if (!unit.tile) return;
        const {x,y,q,r}=unit.tile;
        enqueueResultFloatText({result:'shield', before, after, x,y,q,r}, {gs:gameState});
    });
    if (affectedIds.length === 0) return null;
    logMessage(`${gameState.factions?.[campKey]?.name || campKey}的天衡协同【日月天衡】充能已满——全军40点护盾+士气提升+暴击率提升+全图视野`);
    return { campKey, affectedIds };
}

// 战术对策卡烧牌动画时长：VFX 与伤害数字统一在动画结束后播放，便于远端按同一节奏重放。
export const BURN_MS = 1600;

export function executeTacticalCard(cardId, targetTile, _fromX = 0, _fromY = 0) {
    return withMatchAction('tacticalCard', () => _executeTacticalCard(cardId, targetTile, _fromX, _fromY));
}

function _executeTacticalCard(cardId, targetTile, _fromX = 0, _fromY = 0) {
    if (gameState._replayMode) return;
    if (gameState.campaignMode && !isMechanicEnabled(gameState, 'tacticalCards')) { notifyRule('本关尚未开放对策卡', 'info'); return; }
    // E4 空运第二段：直接执行空运（跳过正常卡牌验证）
    if (cardId === 'airlift_dest') {
        _executeAirliftDest(targetTile);
        return;
    }
    const cfg = TACTICAL_CARD_CONFIG[cardId] || COLONEL_CARDS[cardId];
    if (!cfg) return;
    let committedActionId = null;
    const withCardCause = callback => withMatchActionCause(gameState, committedActionId, callback);
    const delayedDamageText=(tile,amount,delayMs,flags={})=>{
        const record=enqueueResultFloatText({x:tile.x,y:tile.y,q:tile.q,r:tile.r,result:'damage',amount,...flags},
            {broadcast:false});
        recordDeferredDamageText(gameState,committedActionId,record,delayMs);
    };
    const structureTimeline = steps => {
        const queue = gameState._campaignCombat?.queueStructureImpacts;
        if (queue) queue(steps);
        else for (const {at,run} of steps) setTimeout(run,at);
    };

    // 联机下人类操作按本机角色定阵营；AI 代理执行（aiActing，含联机 AI 占位席位）时
    // 必须按当前行动阵营结算，否则目标校验、手牌、金币全部落到驱动端房主阵营上。
    const myCamp = isNetworkGame() && !gameState.aiActing ? getRoleCamp(gameState, getMyRole()) : gameState.currentCamp;
    const campKey = _campKey(myCamp);

    // 天衡【日月天衡】已改为充能制被动（回合末回收行动力自动触发），无卡牌结算。

    // 候选集合是渲染、点击与执行终检的共同真源；执行层仍在扣牌/扣金前复核一次。
    const activeTargeting = gameState.cardTargeting?.cardId === cardId
        ? gameState.cardTargeting
        : null;
    const targetingPreview = resolveTargetingPreview(gameState, {
        ...(activeTargeting || {}),
        cardId,
        targeting: cfg.targeting
    }, {
        myCamp,
        hoveredTile: targetTile,
        isTileVisible: isVisibleForAction
    });
    if (!isResolvedTargetingCandidate(targetingPreview, targetTile)) {
        if (targetingPreview.air?.grounded) notifyRule('雾天停飞，无法使用空军卡', 'error');
        else notifyRule('无效目标');
        return;
    }

    // validate hand + capture card position for burn anim
    const hand = gameState.playerHands[campKey];
    const ct = gameState.cardTargeting;
    // 支持手牌中既有字符串 'cardId' 也有对象 { id: 'cardId', _copy: true }
    const idx = (ct && ct.handIndex != null && ct.handIndex < hand.length)
        ? (hand[ct.handIndex] === cardId || (typeof hand[ct.handIndex] === 'object' && hand[ct.handIndex].id === cardId) ? ct.handIndex : -1)
        : hand.findIndex(c => c === cardId || (typeof c === 'object' && c.id === cardId));
    if (idx === -1) { notifyRule('手牌中没有该卡'); return; }
    const nBefore = hand.length;
    const fromI = nBefore - 1 - idx;
    const cardEntry = hand[idx];
    const isCopyCard = typeof cardEntry === 'object' && cardEntry._copy;
    const deployCommanderId = cardId === 'commanderDeploy' && typeof cardEntry === 'object'
        ? cardEntry.commanderId || null
        : null;

    // E3 纵横家合纵：用卡次数上限覆盖
    const useBonus = _getActiveDiplomatOverride(campKey)?.useBonus || 0;
    if (gameState.playerUsesThisTurn[campKey] >= CARD_SYSTEM_CONFIG.maxUsesPerTurn + useBonus) {
        notifyRule('本回合已达到使用上限', 'error'); return;
    }

    // E4 空军上校：空军卡检查（金币/部署/雾天停飞）
    const isColonelCard = cardId === 'diveStrafe' || cardId === 'carpetBomb' || cardId === 'airlift';
    const isAirCard = isColonelCard || cardId === 'airdrop';
    if (isColonelCard) {
        // 部署前禁用
        if (!gameState._colonelDeployed || !gameState._colonelDeployed[campKey]) {
            notifyRule('请先部署空军上校', 'error'); cancelCardTargeting(); return;
        }
        // 金币不足
        const goldCost = COLONEL_CARD_GOLD[cardId] || 0;
        if ((gameState.playerGold[campKey] || 0) < goldCost) {
            notifyRule('金币不足', 'error'); cancelCardTargeting(); return;
        }
        // 空运两段式：金币延迟到第二段（选定目的地）才扣，避免取消白扣
        if (cardId !== 'airlift') {
            gameState.playerGold[campKey] -= goldCost;
            logMessage(`空军上校消耗$${goldCost}`);
        }
    }
    // 雾天停飞（所有空军卡）
    if (isAirCard && isMechanicEnabled(gameState, 'weatherEffects') && !hasNegativeWeatherImmunity(gameState, myCamp)
        && getEffectiveWeather(targetTile, myCamp, gameState) === 'fog') {
        notifyRule('雾天停飞，无法使用空军卡', 'error');
        if (isColonelCard) cancelCardTargeting();
        return;
    }

    // for damage/spawn/shield cards: save state, undo visual, re-apply after burn
    const isDelayedCard = getCardMeta(cardId).delayed;
    let _savedHPs = null;
    let _shieldSaved = null;
    const targetShieldBefore = targetTile.unit?.activeShield ?? 0;
    if (isDelayedCard) {
        _savedHPs = [];
        if (cardId === 'lightning' && targetTile.unit) {
            _savedHPs.push({ tile: targetTile, hp: targetTile.unit.hp });
        } else if (cardId === 'orbitalStrike') {
            const dirs = [[0,0],[1,0],[1,-1],[0,-1],[-1,0],[-1,1],[0,1]];
            for (const [dq, dr] of dirs) {
                const ht = gameState.tileMap.get(`${targetTile.q + dq},${targetTile.r + dr}`);
                if (ht && ht.unit) _savedHPs.push({ tile: ht, hp: ht.unit.hp, shield: ht.unit._shield });
                // 天基打击也影响无驻军的城市/城郭格：保存城市血池HP用于回滚
                if (ht && !ht.unit && (ht.isCity || ht.isUrban) && (Number(ht.hp) || 0) > 0) {
                    const poolTile = getCityPoolTile(ht, gameState.tileMap) || ht;
                    _savedHPs.push({ tile: poolTile, hp: poolTile.hp, isCityPool: true });
                }
            }
        } else if (cardId === 'shield' && targetTile.unit) {
            const u = targetTile.unit;
            _shieldSaved = { unit: u, shield: u._shield, shieldMax: u._shieldMax, shieldTurns: u._shieldTurns };
        }
    }

    // execute
    const helpers = { getCommander, Unit, getMyCamp: () => myCamp, deployCommanderId, spawnOrbitBeams: spawnPaladinOrbitBeams, getAALayers, hexDistance, applyAADefense, applyAADropHP, healDelayMs: BURN_MS };
    let result;
    // E4 上校空军卡使用 COLONEL_CARDS 而非 TACTICAL_CARD_CONFIG
    if (isColonelCard) {
        const colCfg = COLONEL_CARDS[cardId];
        if (colCfg) result = colCfg.execute(targetTile, gameState, helpers);
    } else {
        result = cfg.execute(targetTile, gameState, helpers);
    }

    // E4 空军上校：伤害与将领本人攻击力挂钩，走三大乘区
    if (isColonelCard && (cardId === 'diveStrafe' || cardId === 'carpetBomb') && result) {
        let _colUnit = null;
        for (const _t of gameState.tiles) {
            if (_t.unit && _t.unit.commander === 'colonel' && _t.unit.camp === myCamp && _t.unit.hp > 0) {
                _colUnit = _t.unit; break;
            }
        }
        if (_colUnit) {
            // 通用空军增伤：每使用1张卡+5%（②增伤乘区，上限6层）
            if (gameState._colonelAirStacks) {
                if (gameState._colonelAirStacks[campKey] == null) gameState._colonelAirStacks[campKey] = 0;
                if (gameState._colonelAirStacks[campKey] < COLONEL_CARD_DATA.maxAirDamageStacks) {
                    gameState._colonelAirStacks[campKey]++;
                    logMessage(`✈️ 空军熟练度+1，当前增伤+${Math.round(gameState._colonelAirStacks[campKey] * COLONEL_CARD_DATA.airDamagePerStack * 100)}%/上限${Math.round(COLONEL_CARD_DATA.maxAirDamageStacks * COLONEL_CARD_DATA.airDamagePerStack * 100)}%`);
                }
            }
            const _stacks = gameState._colonelAirStacks?.[campKey] || 0;
            const airBonus = COLONEL_CARD_DATA.airDamagePerStack * Math.min(_stacks, COLONEL_CARD_DATA.maxAirDamageStacks)
                + getIrisAirDamageBonus(gameState,myCamp,cardId);
            if (cardId === 'diveStrafe' && targetTile && targetTile.unit && !result.wardBlocked) {
                const _missingHpBonus = getStrafeMissingHpAttack(targetTile.unit);
                const _calc = _colUnit._resolveDamage(_colUnit, targetTile.unit, 1.0, airBonus, false, false, true, 0, _missingHpBonus);
                result.dmg = Math.round(_calc.dmg);
                result.isCrit = _calc.isCrit;
                result.antiAir = Math.min(COMBAT_BALANCE.defense.maximumReduction, _calc.antiAir || 0);
                if (_missingHpBonus > 0) logMessage(`残血加攻：攻击力+${_missingHpBonus}`);
            } else if (cardId === 'carpetBomb' && result.results) {
                let maxAntiAir = getAALayers(targetTile, myCamp, gameState.tileMap);
                for (const _r of result.results) {
                    const _ht = gameState.tileMap ? gameState.tileMap.get(`${_r.q},${_r.r}`) : null;
                    if (_ht && _ht.unit) {
                        const _isCenter = _r.q === targetTile.q && _r.r === targetTile.r;
                        const balance = COLONEL_CARD_DATA.carpetBomb.balance;
                        const _ignoreDef = isStrongpointTarget(_ht.unit) ? balance.ignoreDefense : 0;
                        const _calc = _colUnit._resolveDamage(_colUnit, _ht.unit, 1.0, airBonus, false, false, true, _ignoreDef);
                        _r.dmg = _isCenter ? Math.round(_calc.dmg) : Math.round(_calc.dmg * (balance.splashMultiplier / balance.centerMultiplier));
                        _r.isCrit = _calc.isCrit;
                        maxAntiAir = Math.max(maxAntiAir, _calc.antiAir || 0);
                    }
                }
                result.antiAir = Math.min(COMBAT_BALANCE.defense.maximumReduction, maxAntiAir);
            }
        }
    }

    // E4 空运第一段：选单位后进入第二段选目的地
    if (cardId === 'airlift' && targetTile && targetTile.unit) {
        gameState._airliftTarget = { unitId: targetTile.unit.id };
        showTargetingBanner('请选择目标');
        gameState.cardTargeting = { cardId: 'airlift_dest', targeting: 'emptyTile', handIndex: idx, startedAt: performance.now() };
        updateUI();
        return;
    }

    gameState.cardTargeting = null;
    hideTargetingBanner();

    function _executeAirliftDest(targetTile) {
    if (!gameState._airliftTarget) { notifyRule('请先选择空运单位', 'error'); return; }
    // 联机下人类操作按本机角色定阵营；AI 代理执行（aiActing，含联机 AI 占位席位）时
    // 必须按当前行动阵营结算，否则目标校验、手牌、金币全部落到驱动端房主阵营上。
    const myCamp = isNetworkGame() && !gameState.aiActing ? getRoleCamp(gameState, getMyRole()) : gameState.currentCamp;
    const aCampKey = _campKey(myCamp);
    const airUnit = gameState.tiles.reduce((f, t) => f || (t.unit?.id === gameState._airliftTarget.unitId ? t.unit : null), null);
    if (!airUnit || !airUnit.tile) { notifyRule('空运单位已不存在', 'error'); gameState._airliftTarget = null; gameState.cardTargeting = null; hideTargetingBanner(); updateUI(); return; }
    const destinationPreview = resolveTargetingPreview(gameState, {
        cardId: 'airlift_dest',
        targeting: 'emptyTile'
    }, { myCamp, hoveredTile: targetTile, isTileVisible });
    if (!isResolvedTargetingCandidate(destinationPreview, targetTile)) {
        if (destinationPreview.air?.grounded) notifyRule('雾天停飞，无法使用空运', 'error');
        else notifyRule('空运目的地无效、不可见或超出上校航程', 'error');
        return;
    }
    // 扣金币 + 计入本回合用卡次数（空军卡不消耗手牌，故在此统一结算）
    const aGoldCost = COLONEL_CARD_GOLD.airlift || 0;
    if ((gameState.playerGold[aCampKey] || 0) < aGoldCost) {
        notifyRule('金币不足', 'error');
        return;
    }
    const aUseBonus = _getActiveDiplomatOverride(aCampKey)?.useBonus || 0;
    if ((gameState.playerUsesThisTurn[aCampKey] || 0) >= CARD_SYSTEM_CONFIG.maxUsesPerTurn + aUseBonus) {
        notifyRule('本回合已达到使用上限', 'error');
        return;
    }
    gameState.playerGold[aCampKey] = (gameState.playerGold[aCampKey] || 0) - aGoldCost;
    gameState.playerUsesThisTurn[aCampKey] = (gameState.playerUsesThisTurn[aCampKey] || 0) + 1;
    logMessage(`空军上校消耗$${aGoldCost}`);
    // 上校空军卡叠层
    if (gameState._colonelAirStacks) {
        if (gameState._colonelAirStacks[aCampKey] == null) gameState._colonelAirStacks[aCampKey] = 0;
        if (gameState._colonelAirStacks[aCampKey] < COLONEL_CARD_DATA.maxAirDamageStacks) {
            gameState._colonelAirStacks[aCampKey]++;
            logMessage(`✈️ 空军熟练度+1，当前增伤+${Math.round(gameState._colonelAirStacks[aCampKey] * COLONEL_CARD_DATA.airDamagePerStack * 100)}%/上限${Math.round(COLONEL_CARD_DATA.maxAirDamageStacks * COLONEL_CARD_DATA.airDamagePerStack * 100)}%`);
        }
    }
    const fromTile = airUnit.tile;
    fromTile.unit = null;
    targetTile.unit = airUnit;
    airUnit.tile = targetTile;
    airUnit.remainingMP = 0;
    airUnit.canAct = false;
    const beforeAirliftHp = airUnit.hp;
    const hpLoss = Math.min(Math.round(airUnit.hp * 0.20), Math.round(airUnit.maxHp * 0.40));
    if (hpLoss > 0) airUnit.applyDamage(hpLoss, { source: 'true', minHp: 1, deferBloodRage:()=>{} });
    // 通用防空接口：空运落入防空区 → 按防空百分比扣减最大生命值（85% 上限，不低于 1 HP）
    const aaLoss = applyAADropHP(airUnit, targetTile, myCamp, gameState.tileMap);
    if (aaLoss > 0) logMessage(`🪂 空运落入防空火力：损失${aaLoss}点生命值（${airUnit.hp}/${airUnit.maxHp}）`);
    // 空运动画：运输机自起点飞抵终点上空 → 降落伞投放 → 单位落地时才现身
    airUnit._airliftLandAt = spawnAirliftEffect(fromTile.x, fromTile.y, targetTile.x, targetTile.y, { color: airUnit.camp.color, q: targetTile.q, r: targetTile.r });
    presentBloodRageHpChange(gameState,airUnit,beforeAirliftHp,
        {delayMs:Math.max(0,airUnit._airliftLandAt-performance.now())});
    logMessage(`🪂【空运】${airUnit.camp.name}${airUnit.config.name}传送至(${targetTile.q},${targetTile.r})`);
    gameState._airliftTarget = null;
    gameState.cardTargeting = null;
    hideTargetingBanner();
    updateUI();
    // 空降城市 → 占领
    if (targetTile.isCity && targetTile.camp !== myCamp) {
        updateDistrictColor(targetTile, myCamp, airUnit);
        spawnExplosionParticles(targetTile.x, targetTile.y, '#ffd700', 12);
    }
    recalcAllFlankingMorale();
    if (gameState.skirmishFog) _updateSkirmishFogAll();
    broadcastAction('tacticalCard', { cardId: 'airlift', unitId: airUnit.id, x: targetTile.x, y: targetTile.y, q: targetTile.q, r: targetTile.r, fromX: fromTile.x, fromY: fromTile.y });
}

    // 侦察卡：立即揭示目标区域
    if (cardId === 'scout' && result.scoutQ != null) {
        applyScoutReveal(gameState, myCamp, result.scoutQ, result.scoutR);
        const scoutTile = gameState.tileMap.get(`${result.scoutQ},${result.scoutR}`);
        if (scoutTile) markSubmarinesRevealedInArea(gameState, myCamp, scoutTile, 1, 2);
        updateFogOfWar(gameState, myCamp);
        logMessage(`${myCamp.name}使用了【侦察】卡，揭示了目标区域`);
    }

    // undo visual: restore shield to pre-execute values
    if (_shieldSaved && _shieldSaved.unit) {
        _shieldSaved.unit._shield = _shieldSaved.shield;
        _shieldSaved.unit._shieldMax = _shieldSaved.shieldMax;
        _shieldSaved.unit._shieldTurns = _shieldSaved.shieldTurns;
    }
    // restore HP/shield for damage cards — re-apply in setTimeout
    if (_savedHPs) {
        for (const s of _savedHPs) {
            if (s.isCityPool) {
                s.tile.hp = s.hp;
            } else if (s.tile.unit) {
                s.tile.unit.hp = s.hp;
                if (s.shield !== undefined) s.tile.unit._shield = s.shield;
            }
        }
    }

    // remove from hand（空军上校专属卡为金币门控、可复用 → 保留手牌、不进弃牌堆）
    if (!isColonelCard) {
        hand.splice(idx, 1);
        // discard（noDiscard 卡与复制卡不进弃牌堆；标记见 rules/cards.js CARD_FLAGS）
        if (!getCardMeta(cardId).noDiscard && !isCopyCard) {
            gameState.cardDiscardPile.push(cardId);
        }
    }
    gameState.playerUsesThisTurn[campKey]++;
    // 发射卡牌使用事件（供教程/战役触发器/UI 响应）
    const targetUnitId = targetTile?.unit?.id || null;
    emit('input:cardUsed', { cardId, targetUnitId, targetTile });

    const x = targetTile.x, y = targetTile.y;
    let forceMarchVolleys = null;

    // Area cards omit warded targets from damage results. Still present their impacts.
    if (gameState._campaignCombat && (cardId === 'orbitalStrike' || cardId === 'carpetBomb')) {
        const delay = BURN_MS + (cardId === 'carpetBomb' ? 1400 : ORBITAL_STRIKE_TICK_DELAYS_MS[0]);
        for (const tile of getTargetingAreaTiles(gameState, targetTile)) {
            if (!campaignBlocksAttack(gameState, tile, tile.unit)) continue;
            if (tile.unit) presentCampaignWardBlock(gameState, tile, delay);
            else if (cardId === 'orbitalStrike' && (tile.isCity || tile.isUrban)) _showWardCityBlock(tile, delay);
        }
    }
    // VFX + 视觉反馈延迟至烧牌动画结束后播放（与远端同步）
    switch (cardId) {
        case 'heal': {
            const healAmt = result.healAmt;
            if (healAmt > 0) targetTile.unit._hpBarDelayUntil = performance.now() + BURN_MS;
            logMessage(`💚【疗愈】${targetTile.unit.camp.name}${targetTile.unit.config.name}回复${healAmt}生命值${result.purifiedPoison ? '并解除中毒' : ''}`);
            if (result.purifiedPoison) enqueueResultFloatText({
                result:'statusRemoved',status:'poison',x,y,q:targetTile.q,r:targetTile.r,delayMs:BURN_MS
            });
            setTimeout(() => {
                if (healAmt > 0) {
                    spawnHealParticles(x, y);
                    triggerHealFlash(x, y);
                }
            }, BURN_MS);
            break;
        }
        case 'lightning': {
            const dmg = result.dmg;
            if (result.isCampaignStructure) {
                const tower = targetTile._campaignStructure;
                structureTimeline([{at:BURN_MS,run:()=>withCardCause(()=>
                    withCampaignCombatAction(gameState,'card',() => {
                        const dealt = tower && targetTile._campaignStructure === tower
                            ? damageCampaignStructure(gameState,targetTile,dmg,{kind:'card',sourceCampKey:campKey}) : 0;
                        if (dealt) {
                            logMessage(`⚡【雷击】对${tower.name}造成${dealt}魔法伤害`);
                            delayedDamageText(targetTile,Math.max(1,Math.round(dmg)),BURN_MS,{damageType:MAGIC_DAMAGE,timeLeft:1000});
                        }
                        spawnLightningStrike(x,y);
                        triggerScreenShake(10,350);
                        playSound('lightning');
                    })
                )}]);
                break;
            }
            if (result.wardBlocked) {
                presentCampaignWardBlock(gameState, targetTile, BURN_MS);
                setTimeout(() => {
                    spawnLightningStrike(x, y);
                    triggerScreenShake(10, 350);
                    playSound('lightning');
                }, BURN_MS);
                break;
            }
            logMessage(`⚡【雷击】对${targetTile.unit.camp.name}${targetTile.unit.config.name}造成${dmg}魔法伤害`);
            setTimeout(() => withCardCause(() => {
                // 统一伤害入口：雷击为魔法伤害（绕过护盾），击杀清理/殉道锁定由 applyDamage 处理。
                // 捕获抑制：弹着时刻产生的跳字（临终迸发/殉道等）由远端重放同一结算自行推导
                setFloatTextCaptureSuppressed(true);
                try {
                    if (_savedHPs && _savedHPs[0] && targetTile.unit) {
                        const victim = targetTile.unit;
                        const dc = victim.camp;
                        const damageResult={};
                        const killed = victim.applyDamage(dmg, { source: 'true', sourceCampKey: campKey, damageResult });
                        delayedDamageText(targetTile,damageResult.amount,BURN_MS,{damageType:damageResult.damageType,timeLeft:1000});
                        if (killed) {
                            const dck = _campKey(dc);
                            gameState.killCount[dck]++;
                            logMessage(`${dc.name}${victim.config.name}被雷击消灭`);
                        }
                    }
                } finally {
                    setFloatTextCaptureSuppressed(false);
                }
                spawnLightningStrike(x, y);
                triggerScreenShake(10, 350);
                playSound('lightning');
            }), BURN_MS);
            break;
        }
        case 'mgNest': {
            logMessage(`${myCamp.name}在(${targetTile.q},${targetTile.r})部署了碉堡`);
            spawnRecruitEffect(x,y);
            triggerRecruitFlash(x,y);
            presentFortificationBuilt(targetTile,'bunker');
            break;
        }
        case 'imprison': {
            logMessage(`🔗【禁锢】${targetTile.unit.camp.name}${targetTile.unit.config.name}下回合无法移动`);
            setTimeout(() => {
                spawnCommanderSkillEffect(x, y, '🔗', '禁锢');
            }, BURN_MS);
            break;
        }
        case 'forceMarch': {
            const fmStartedAt = performance.now();
            const fmImpactAt = fmStartedAt + BURN_MS + HEAVY_CANNON_IMPACT_MS;
            const fmVolley = isHeavyCannonDeployed(targetTile.unit)
                ? withFloatTextImpactTiming(fmStartedAt, BURN_MS + HEAVY_CANNON_IMPACT_MS, () =>
                    _resolveSingleHeavyCannonVolley(targetTile, targetTile.unit, fmImpactAt, {
                        markAutoFired: false, logLabel: '强行军额外炮击'
                    })
                )
                : null;
            if (fmVolley) forceMarchVolleys = [fmVolley];
            const marcher = targetTile.unit;
            const extendsRetreat = marcher._specializationAttackSpent && marcher._campaignCanMove !== false
                && !marcher._isImmobile && marcher.remainingMP > 0;
            if ((result.regainsAction || extendsRetreat) && !marcher._imprisoned && !marcher._campaignImprisoned
                && marcher._campaignCanAct !== false && marcher.morale > 0 && marcher.hp > 0) {
                const movementOnly = marcher._specializationAttackSpent || marcher._campaignCanAttack === false;
                if (!movementOnly || (marcher._campaignCanMove !== false && !marcher._isImmobile)) {
                    enqueueResultFloatText({
                        result: movementOnly ? 'continueMoving' : 'actAgain', x, y,
                        q:targetTile.q, r:targetTile.r, delayMs:BURN_MS
                    }, { gs:gameState });
                }
            }
            logMessage(`🏃【强行军】${targetTile.unit.camp.name}${targetTile.unit.config.name}回复2点行动力并可再次行动`);
            setTimeout(() => {
                if (fmVolley) {
                    spawnHeavyCannonShell(fmVolley.fromX, fmVolley.fromY, fmVolley.toX, fmVolley.toY, fmVolley.isCrit, null, {
                        dodged: fmVolley.dodged, wardBlocked: fmVolley.wardBlocked, splash: fmVolley.splash
                    });
                }
            }, BURN_MS);
            break;
        }
        case 'orbitalStrike': {
            const oResults = result.results || [];
            const originalStructures = new Map(oResults.filter(r=>r.isCampaignStructure)
                .map(r=>[r,gameState.tileMap.get(`${r.q},${r.r}`)?._campaignStructure]));
            logMessage(`🛰️【天基打击】天基平台对(${targetTile.q},${targetTile.r})及周边实施轨道光束打击`);
            const orbitalFinalTickIndex = ORBITAL_STRIKE_TICK_DELAYS_MS.length - 1;
            const orbitalEvasions = new Map();
            const ORBITAL_STRIKE_START_DELAY_MS = BURN_MS;
            // 两段蓄力：光束压制三段小额伤害（12%×3），光环落地引爆主伤害（64%）。
            // 节拍与 effects.js 轨道光束相位共用 ORBITAL_STRIKE_TICK_DELAYS_MS。
            const applyOrbitalTick = (tickIndex, isFinal) => {
                // 捕获抑制：弹着时刻产生的跳字（护盾吸收/灵光/临终迸发）由远端重放自行推导
                setFloatTextCaptureSuppressed(true);
                try {
                for (const r of oResults) {
                    const tile = gameState.tileMap.get(`${r.q},${r.r}`);
                    if (!tile) continue;
                    const tickDmg = r.ticks?.[tickIndex] || 0;
                    if (tickDmg <= 0) continue;
                    const textAt=ORBITAL_STRIKE_START_DELAY_MS+ORBITAL_STRIKE_TICK_DELAYS_MS[tickIndex];
                    const flags={isCrit:isFinal,timeLeft:isFinal?1000:800};
                    if (r.isCampaignStructure) {
                        const original = originalStructures.get(r);
                        if (!original || tile._campaignStructure !== original) continue;
                        const value = damageCampaignStructure(gameState,tile,tickDmg,{kind:'card',sourceCampKey:campKey});
                        if (!value) continue;
                        delayedDamageText(tile,Math.max(1,Math.round(tickDmg)),textAt,{...flags,isCityDamage:true});
                    } else if (tile.unit) {
                        // 统一伤害入口：天基打击按远程攻击结算（护盾正常吸收）
                        const victim = tile.unit;
                        const dc = victim.camp;
                        if (!orbitalEvasions.has(victim.id)) {
                            orbitalEvasions.set(victim.id, Boolean(victim.tryIrisBloodlineDodge(gameState,{
                                source:'ranged',sourceCampKey:campKey,
                                durationMs:ORBITAL_STRIKE_TICK_DELAYS_MS[orbitalFinalTickIndex]-ORBITAL_STRIKE_TICK_DELAYS_MS[tickIndex]+250
                            })));
                        }
                        const damageResult={};
                        const killed = !orbitalEvasions.get(victim.id) && victim.applyDamage(tickDmg, {
                            source:'ranged',sourceCampKey:campKey,skipIrisBloodline:true,damageResult
                        });
                        delayedDamageText(tile,damageResult.amount,textAt,flags);
                        if (killed) {
                            const dck = _campKey(dc);
                            gameState.killCount[dck] = (gameState.killCount[dck] || 0) + 1;
                        }
                    }
                    // 无驻军的城市/城郭格：天基光束削减城市结构HP（仅在最终段光环引爆时结算）
                    if (r.isCitySiege && isFinal && !tile.unit
                        && (tile.isCity || tile.isUrban) && (Number(tile.hp) || 0) > 0) {
                        const pool=getCityPoolTile(tile,gameState.tileMap)||tile, before=pool.hp;
                        const cityDamageResult={};
                        if(damageCityWithFeedback(tile,r.dmg,gameState,{broadcast:false,sourceCampKey:campKey,damageResult:cityDamageResult,
                            onDisabled:(entry,beat)=>recordDeferredResultFloatText(gameState,committedActionId,entry,textAt+beat)
                        })<before)
                            delayedDamageText(tile,cityDamageResult.amount,textAt,{...flags,isCityDamage:true});
                    }
                    spawnExplosionParticles(tile.x, tile.y, isFinal ? '#7fd0ff' : '#9fe0ff', isFinal ? 18 : 5);
                    if (isFinal) {
                        spawnExplosionParticles(tile.x, tile.y, '#eaf7ff', 12);
                        triggerAttackFlash(tile.x, tile.y, true);
                    }
                }
                } finally {
                    setFloatTextCaptureSuppressed(false);
                }
                triggerScreenShake(isFinal ? 14 : 3, isFinal ? 500 : 180);
            };
            const beginOrbitalBeam = () => {
                spawnOrbitalBeam(x,y);
                playSound('lightning');
            };
            const resolveTick = tickIndex => withCardCause(() => {
                const isFinal = tickIndex === orbitalFinalTickIndex;
                if (isFinal) playSound('explosion');
                if (originalStructures.size) withCampaignCombatAction(gameState,'card',()=>applyOrbitalTick(tickIndex,isFinal));
                else applyOrbitalTick(tickIndex,isFinal);
            });
            if (originalStructures.size) {
                structureTimeline([{at:ORBITAL_STRIKE_START_DELAY_MS,run:beginOrbitalBeam},
                    ...ORBITAL_STRIKE_TICK_DELAYS_MS.map((tickAt,index)=>({
                        at:ORBITAL_STRIKE_START_DELAY_MS+tickAt,run:()=>resolveTick(index)
                    }))]);
            } else {
                setTimeout(() => {
                    beginOrbitalBeam();
                    ORBITAL_STRIKE_TICK_DELAYS_MS.forEach((tickAt,index)=>setTimeout(()=>resolveTick(index),tickAt));
                },ORBITAL_STRIKE_START_DELAY_MS);
            }
            break;
        }
        case 'diveStrafe': {
            // 俯冲扫射：单发伤害
            if (result.wardBlocked) presentCampaignWardBlock(gameState, targetTile, BURN_MS + 1000);
            else {
                logMessage(`💥【扫射】对${targetTile.camp?.name}${targetTile.unit?.config?.name}造成${result.dmg}伤害`);
            }
            const aaSources = _collectAirStrikeAaSources([targetTile], myCamp);
            setTimeout(() => {
                spawnAirstrikeEffect(x, y, [{ q: targetTile.q, r: targetTile.r, dmg: result.dmg }], 'diveStrafe', targetTile.q, targetTile.r, null, null, myCamp, performance.now(), { antiAir: result.antiAir, aaSources });
                playSound('airstrike');
                // 单条弹道持续射出~5发追踪曳光弹，每发单独计算飞机位置
                setTimeout(() => {
                    playSound('machinegun');
                    const tx = targetTile.x, ty = targetTile.y;
                    for (let i = 0; i < 20; i++) {
                        setTimeout(() => {
                            const muzzle = getDiveStrafeMuzzlePosition(tx, ty, 600 + i * 20);
                            spawnStrafeTracer(muzzle.x, muzzle.y, tx, ty);
                        }, i * 20);
                    }
                }, 600);
                setTimeout(() => withCardCause(() => {
                    // 捕获抑制：弹着时刻产生的跳字（护盾吸收/灵光/临终迸发）由远端重放自行推导
                    setFloatTextCaptureSuppressed(true);
                    try {
                    if (targetTile.unit && !result.wardBlocked && !campaignProtected(gameState, targetTile, targetTile.unit)) {
                        // result.dmg 已在 execute() 走完标准管线（含防御），此处直接结算；source 'air' 不触发铁卫转移
                        const colonel = gameState.tiles.reduce((f, t) => f || (t.unit && t.unit.commander === 'colonel' && t.unit.camp === myCamp && t.unit.hp > 0 ? t.unit : null), null);
                        const targetUnit = targetTile.unit;
                        const damageResult={};
                        const killed = targetUnit.applyDamage(result.dmg, { source: 'air', attacker: colonel, sourceCampKey: campKey, eagleAirForceCampKey: campKey, damageResult });
                        delayedDamageText(targetTile,damageResult.amount,BURN_MS+1000,{timeLeft:900});
                        if (colonel) {
                            // 命中经验（与普攻一致）：基础 1 XP + 暴击额外 2 XP
                            if (result.dmg > 0) {
                                colonel.addXP(1);
                                if (result.isCrit) colonel.addXP(2);
                            }
                            // 击杀：士气+1 + 击杀经验
                            if (killed) reapColonelKill(colonel, targetUnit);
                            // 将领钩子（上校当前未实现 onAttack/onKill，供未来扩展）
                            triggerCommanderOnAttack(colonel, targetUnit, result.dmg, result.isCrit);
                            if (killed) triggerCommanderOnKill(colonel, targetUnit);
                        }
                    }
                    } finally {
                        setFloatTextCaptureSuppressed(false);
                    }
                    spawnExplosionParticles(x, y, '#ff4400', 20);
                    spawnExplosionParticles(x, y, '#ffaa00', 12);
                    spawnExplosionParticles(x, y, '#886644', 8);
                    triggerAttackFlash(x, y, true);
                    triggerScreenShake(10, 400);
                }), 1000);
            }, BURN_MS);
            break;
        }
        case 'carpetBomb': {
            const cResults = result.results || [];
            logMessage(`💣【轰炸】对目标区域造成范围伤害`);
            const aaSources = _collectAirStrikeAaSources(getTargetingAreaTiles(gameState, targetTile), myCamp);
            setTimeout(() => {
                spawnAirstrikeEffect(x, y, cResults, 'carpetBomb', targetTile.q, targetTile.r, null, null, myCamp, performance.now(), { antiAir: result.antiAir, aaSources });
                playSound('airstrike');
                setTimeout(() => withCardCause(() => {
                    playSound('explosion');
                    // 捕获抑制：弹着时刻产生的跳字（护盾吸收/灵光/临终迸发）由远端重放自行推导
                    setFloatTextCaptureSuppressed(true);
                    try {
                    const colonel = gameState.tiles.reduce((f, t) => f || (t.unit && t.unit.commander === 'colonel' && t.unit.camp === myCamp && t.unit.hp > 0 ? t.unit : null), null);
                    for (const r of cResults) {
                        const tile = gameState.tileMap.get(`${r.q},${r.r}`);
                        if (!tile) continue;
                        const _isCenterTile = tile === targetTile || (tile.q === targetTile.q && tile.r === targetTile.r);
                        if (_isCenterTile) {
                            spawnExplosionParticles(tile.x, tile.y, '#ff2200', 28);
                            spawnExplosionParticles(tile.x, tile.y, '#ff8800', 16);
                            spawnExplosionParticles(tile.x, tile.y, '#886644', 10);
                            triggerAttackFlash(tile.x, tile.y, true);
                        } else {
                            spawnExplosionParticles(tile.x, tile.y, '#ff6600', 14);
                            spawnExplosionParticles(tile.x, tile.y, '#ffaa00', 8);
                            spawnExplosionParticles(tile.x, tile.y, '#886644', 5);
                        }
                        // 仅对有单位的地块结算伤害并显示伤害数字（空地不显示）；dmg 已走完管线
                        if (tile.unit && !campaignProtected(gameState, tile, tile.unit)) {
                            const _target = tile.unit;
                            const damageResult={};
                            const _killed = _target.applyDamage(r.dmg, { source: 'air', attacker: colonel, sourceCampKey: campKey, eagleAirForceCampKey: campKey, damageResult });
                            delayedDamageText(tile,damageResult.amount,BURN_MS+1400,{timeLeft:900});
                            if (colonel) {
                                // AOE 命中经验：每击中一个存活单位 1 XP（AOE 效率已由范围体现，不另加暴击加成）
                                if (r.dmg > 0) colonel.addXP(1);
                                // 击杀：士气+1 + 击杀经验（含目标等级加成）
                                if (_killed) reapColonelKill(colonel, _target);
                                // 将领钩子（上校当前未实现 onAttack/onKill，供未来扩展）
                                triggerCommanderOnAttack(colonel, _target, r.dmg, r.isCrit || false);
                                if (_killed) triggerCommanderOnKill(colonel, _target);
                            }
                        }
                    }
                    } finally {
                        setFloatTextCaptureSuppressed(false);
                    }
                    triggerScreenShake(8, 400);
                }), 1400);
            }, BURN_MS);
            break;
        }
        // 注：'airlift' 为两段式，第一段已在上方 early-return，不会进入本 switch
        case 'airdrop': {
            const aaDamageText = result.aaDamage > 0 ? `（遭防空火力拦截，损失${result.aaDamage}点生命值）` : '';
            logMessage(`🪂【空降】${myCamp.name}在(${targetTile.q},${targetTile.r})空降了步兵${aaDamageText}`);
            startAirdropPresentation(targetTile, {
                delayMs: BURN_MS,
                onLand: (tile, unit) => withCardCause(() => {
                    if (tile.isCity && tile.camp !== myCamp) {
                        updateDistrictColor(tile, myCamp, unit);
                        spawnExplosionParticles(x, y, '#ffd700', 12);
                        spawnGoldParticles(x, y);
                    }
                })
            });
            break;
        }
        case 'shield': {
            // Keep the delayed branch's existing 50-point shield and 3-round duration.
            const shieldAmt = _shieldSaved ? 50 : result.shieldAmount;
            const after = _shieldSaved ? targetShieldBefore + shieldAmt : targetTile.unit.activeShield;
            logMessage(`🛡️【护盾】${targetTile.unit.camp.name}${targetTile.unit.config.name}获得${shieldAmt}点护盾`);
            enqueueResultFloatText({
                result: 'shield', before: targetShieldBefore, after,
                x, y, q: targetTile.q, r: targetTile.r, delayMs: BURN_MS
            });
            setTimeout(() => withCardCause(() => {
                if (_shieldSaved && _shieldSaved.unit) {
                    _shieldSaved.unit._shield += shieldAmt;
                    _shieldSaved.unit._shieldMax = Math.max(_shieldSaved.unit._shieldMax, _shieldSaved.unit._shield);
                    _shieldSaved.unit._shieldTurns = 3;
                }
            }), BURN_MS);
            break;
        }
        case 'landmine': {
            const mineName = result.mineType === 'water' ? '水雷' : '地雷';
            const canSeeMine = gameState.omniscientView === true || campToKey(getViewingCamp()) === campKey;
            logMessage(canSeeMine
                ? `💣【${mineName}】${myCamp.name}在(${targetTile.q},${targetTile.r})完成布设`
                : `💣 ${myCamp.name}使用了【${TACTICAL_CARD_CONFIG.landmine?.name || '地雷/水雷'}】`);
            if (canSeeMine) {
                setTimeout(() => {
                    spawnCommanderSkillEffect(x, y, result.mineType === 'water' ? '⚓' : '💣', mineName);
                }, BURN_MS);
            }
            break;
        }
        case 'poison': {
            if (result.wardBlocked) {
                presentCampaignWardBlock(gameState, targetTile, BURN_MS);
                break;
            }
            if (result.poisoned) {
                logMessage(`☣️【投毒】${targetTile.unit.camp.name}${targetTile.unit.config.name}已中毒`);
                enqueueResultFloatText({
                    result:'statusApplied',status:'poison',before:0,after:targetTile.unit._poison?.remainingTicks ?? 0,
                    x,y,q:targetTile.q,r:targetTile.r,delayMs:BURN_MS
                });
                setTimeout(() => spawnExplosionParticles(x,y,'#6ea52c',14), BURN_MS);
            }
            break;
        }
        case 'commanderDeploy': {
            const cmdCfg = getCommander(result.commander);
            logMessage(`${myCamp.name}【${cmdCfg?.name || result.commander}】部署到${targetTile.unit.config.name}`);
            if (result.deployed && result.commander === 'ironGuard') {
                enqueueResultFloatText({
                    result: 'shield', before: targetShieldBefore, after: targetTile.unit.activeShield,
                    x, y, q: targetTile.q, r: targetTile.r, delayMs: BURN_MS
                });
            }
            if (isNetworkGame()) {
                syncCommanderState(
                    gameState.commanderPoolP1, gameState.commanderPoolP2,
                    gameState.commanderP1, gameState.commanderP2,
                    gameState.commanderP1Confirmed, gameState.commanderP2Confirmed,
                    gameState.commanderP1Deployed, gameState.commanderP2Deployed,
                    gameState.commanderPhase,
                    _campKey(myCamp) === 'player1' ? targetTile.unit.id : null,
                    _campKey(myCamp) === 'player2' ? targetTile.unit.id : null,
                    gameState.commanderPoolP3, gameState.commanderP3,
                    gameState.commanderP3Confirmed, gameState.commanderP3Deployed,
                    _campKey(myCamp) === 'player3' ? targetTile.unit.id : null,
                    { campKey, unitId: targetTile.unit.id, commanderId: result.commander }
                );
            }
            setTimeout(() => {
                spawnCommanderSkillEffect(x, y);
                if (result.commander === 'minister' && targetTile.isCity) {
                    spawnMinisterDominionRing(x, y);
                }
                playSound('recruit');
            }, BURN_MS);
            break;
        }
    }

    // 塞莱斯廷圣国：将领部署后若该阵营的神谕协同刚激活，立即触发首次脉冲（不等整轮锚点）
    if (cardId === 'commanderDeploy' && !gameState._celestineOracle?.[campKey]
        && hasCelestineSynergyActive(gameState, campKey)) {
        const pulse = resolveOraclePulse(gameState, campKey, {
            impactFxDelayMs: CELESTINE_ORACLE_PULSE_TIMING.impactMs
        });
        if (pulse) {
            if (pulse.stageChanged) {
                emit('fx:celestineOracle', {
                    presentationEventId: 'celestine:' + campKey + ':' + pulse.stage,
                    stage: pulse.stage,
                    campKey,
                    activeRounds: pulse.activeRounds
                });
            }
            if (pulse.smite || pulse.shield) {
                const statueAnchor = getOracleStatueAnchor(gameState, campKey);
                emit('fx:celestineOraclePulse', {
                    ...pulse,
                    statueX: statueAnchor?.x,
                    statueY: statueAnchor?.y
                });
            }
        }
    }

    gameState.cardStackExpanded = false;
    recalcAllFlankingMorale();
    if (gameState.skirmishFog) _updateSkirmishFogAll();
    updateUI();
    // 烧牌动画 — 人类玩家从手牌飞到中央；AI/中立/远端在中央直接出现
    const isAI = gameState.gameMode === 'pve' && gameState.currentCamp === gameState.aiOpponentCamp;
    const isHumanLocal = !isAI && _campKey(gameState.currentCamp) !== 'neutral';
    // 部署将领的烧牌动画显示所选将领名（遭遇战模式下不广播将领名）
    const burnDisplayName = (cardId === 'commanderDeploy' && result.commander && !gameState.skirmishFog)
        ? (COMMANDER_CONFIG[result.commander]?.name || null) : null;
    // E3 纵横家连横：对方用卡后尝试复制（必须在 broadcastAction 之前执行，确保序列化状态含拷贝）
    if (gameState.tileMap && gameState._cardOverrides && !isCopyCard) {
        for (const [ck, co] of Object.entries(gameState._cardOverrides)) {
            if (!co) continue;
            const dipCamp = campFromKey(ck, gameState);
            if (!dipCamp || dipCamp === gameState.currentCamp) continue;
            for (const t of gameState.tiles) {
                if (!t.unit || t.unit.commander !== 'diplomat' || areCommanderMechanicsSuppressed(t.unit) || t.unit.camp !== dipCamp || t.unit.hp <= 0) continue;
                if (!isLandTile(t)) continue;
                if (t.camp === dipCamp) continue;
                if (!gameState.rng.chance(0.50)) continue;
                const hand = gameState.playerHands[ck] || [];
                const hBonus = co.handSizeBonus || 0;
                if (hand.length >= CARD_SYSTEM_CONFIG.maxHandSize + hBonus) continue;
                // 连横不可复制的卡（部署将领/空军专属/阵营协同奖励与王牌；标记见 rules/cards.js CARD_FLAGS）
                if (getCardMeta(cardId).noCopy) continue;
                hand.push({ id: cardId, _copy: true });
                logMessage(`纵横家【连横】：${gameState.factions?.[ck]?.name || ck}获得【${TACTICAL_CARD_CONFIG[cardId]?.name || cardId}】的复制`);
                const hideMineCopyOrigin = cardId === 'landmine'
                    && gameState.omniscientView !== true
                    && campToKey(getViewingCamp()) !== campKey;
                spawnCardCopyEffect(
                    hideMineCopyOrigin ? 500 : targetTile.x,
                    hideMineCopyOrigin ? 375 : targetTile.y,
                    500, 375, cardId
                );
                enqueueResultFloatText({result:'cardGained',x:t.x,y:t.y,q:t.q,r:t.r}, {gs:gameState});
                break;
            }
        }
    }

    spawnCardUseEffect(cardId, 500, 375, isHumanLocal, _fromX || 900, _fromY || 600, burnDisplayName);
    // E4 空军上校：diveStrafe/carpetBomb 伤害在本地 setTimeout 内结算，广播时状态尚未含伤害，
    // 故携带 result 供远端在自己的 setTimeout 内同样结算（对齐 lightning 的延迟结算模式）
    const carpetBombResults = (cardId === 'carpetBomb') ? (result.results || []).map(r => ({ q: r.q, r: r.r, dmg: r.dmg, isCrit: r.isCrit })) : null;
    // 天基打击同理：伤害在本地 setTimeout 内结算，广播时状态尚未含伤害，携带结果供远端重放
    const orbitalStrikeResults = (cardId === 'orbitalStrike') ? (result.results || []).map(r => ({ q: r.q, r: r.r, dmg: r.dmg, ticks: r.ticks, isCitySiege: r.isCitySiege })) : null;
    const recordedAction = broadcastAction('tacticalCard', { cardId, x, y, q: targetTile.q, r: targetTile.r, dmg: result.dmg, isCrit: result.isCrit, deployed: result.deployed, commander: result.commander, healAmt: result.healAmt, purifiedPoison: result.purifiedPoison, poisoned: result.poisoned, mineType: result.mineType, imprisoned: result.imprisoned, killedTiles: result.killedTiles, carpetBombResults, orbitalStrikeResults, heavyCannonVolleys: forceMarchVolleys, burnDisplayName, scoutQ: result.scoutQ, scoutR: result.scoutR, antiAir: result.antiAir ?? null,
        damageResolvedAtImpact:['lightning','orbitalStrike','diveStrafe','carpetBomb'].includes(cardId) || undefined,
        damageSourceCampKey:campKey, ...(result.wardBlocked && {wardBlocked:true}) });
    committedActionId = recordedAction?.actionId || null;
}
import { CULTURE_STRIKES, CULTURE_STRIKE_TIMING, isCultureStrikeTurn, planCultureStrike } from '../rules/cultureStrike.js';
import { presentCultureStrike } from './cultureStrikeFx.js';
