import { COMMANDER_WINDUP_MS, COMMANDER_GATHER_MS, COMMANDER_PURSUIT_GATHER_MS, COMMANDER_PURSUIT_RELEASE_MS, COMMANDER_CONTACT_HOLD_MS, presentCommanderWindup, presentCommanderContact } from './commanderImpactFx.js';
import { loadSettings, saveSettings, settings, initCanvas, canvas, LOGICAL_W, LOGICAL_H, invalidateBoard } from './config.js';
import { getCanvasPixelRatio, resizeBoardCanvas } from './canvasRuntime.js';
import { getBoardCamera } from './boardCamera.js';
import { allCommanders as COMMANDER_CONFIG, shuffleAndSplitPool } from '../commander/index.js';
import { gameState, updateUI, setOnUIUpdate, logMessage, applyRemoteState, notify, dismissToast, resetGameState, serializeState, updateButtonColors, getViewingCamp, configureSkirmishState } from './state.js';
import { setGameStateRef as setHexTileGameStateRef } from './HexTile.js';
import { setLogMessageRef, setGameStateRef, setIsNetworkGameRef } from './Unit.js';
import { setLogMessageRef as setCiLogRef, setGameStateRef as setCiGameRef, setSpawnFxRef, setSpawnGoldenBeamRef, setSpawnOrbitBeamsRef, setClearOrbitBeamsRef, setSpawnBeamProjectilesRef, setSpawnHealingChainRef, setSpawnBloodDrainRef, setSpawnGongxinRippleRef, getCommander } from './commanderInterface.js';
import { initMap, grantTurnStartIncome, triggerVictoryEffect, showInfo, updateDistrictColor, forceDistrictFade, resetConfirmActive, rebindGameEvents, setOnFogUpdated, reapColonelKill, reconcilePendingSurrender, startAirdropPresentation, getRiverGateSwitchMessage, setReplayEndTurnHandler, BURN_MS } from './gameLogic.js';
import { renderGame, drawCardCanvas, isHumanTurnForInteractionHints, getTerrainPaintBounds, getReliefTerrain, renderTerrainSnapshot } from './renderer.js';
import { isBattlefieldCovered } from '../campaign/content/irisBlood/theatreCoverage.js';
import { initInput, initKeyboard, initSettingsPanel, rebindInputEvents, rebindKeyboardEvents, syncBoardActionBar } from './input.js';
import { connectToServer, setNetworkCallbacks, getMyRole, getMatchSeed, sendMessage, isNetworkGame, syncCommanderState, createRoom, joinRoom, listRooms, leaveRoom, sendReady, sendUnready, sendAddAi, sendRemoveAi, manualReconnect, sendChatMessage, roleToCamp } from './network.js';
import { COMMANDER_REROLL_COST } from './config.js';
import { COMMANDER_DRAFT } from '../rules/constants.js';
import { applyHistoricalNeutralAppearance } from '../rules/historicalNeutral.js';
import { STANDARD_MAP_FAMILIES } from '../rules/standardMaps.js';
import { selectCommander, selectCommanderPair } from '../ai/doctrine.js';
// 等待室「添加 AI」的人格选项直接从人格脚本 meta 派生（轻量，不经过 js/ai.js 战斗执行层）。
import { meta as optioMeta } from '../ai/optio.js';
import { meta as legatusMeta } from '../ai/legatus.js';
import { meta as hybridMeta } from '../ai/hybrid.js';
import { ORBITAL_STRIKE_TICK_DELAYS_MS } from '../rules/cards.js';
import { getCityPoolTile } from '../rules/citySiege.js';
import { damageCityWithFeedback } from './cityDamageFeedback.js';
import { getSpecialization } from '../rules/units.js';
import { MAGIC_DAMAGE, isMagicDamageFloat } from '../rules/damageTypes.js';
import { preloadPortraits, reloadPortraits } from './portraitLoader.js';
import {
    triggerTurnFlash, screenShake,
    triggerAttackFlash, triggerRecruitFlash, triggerHealFlash,
    spawnExplosionParticles, spawnDirectionalParticles, spawnGoldParticles,
    spawnRecruitEffect,
    triggerScreenShake, spawnMoraleEffect, spawnCommanderSkillEffect,
    spawnGuerrillaBullet, spawnProjectile, spawnTorpedo, getTorpedoFlightMs, spawnDroneProjectile, DRONE_PROJECTILE_IMPACT_MS, spawnStrafeTracer, spawnDroneSuicideFlak, spawnDroneDive, triggerRecoil, triggerCharge, holdChargeAtPeak,
    spawnBloodDrain, spawnGongxinRipple, spawnLightningStrike, spawnOrbitalBeam,
    spawnOrbitalImpact, shakeOrbitalImpact, orbitalDamageStyle,
    spawnMinisterDominionRing,
    spawnCardUseEffect,
    spawnGoldenBeam, spawnPaladinOrbitBeams, spawnPaladinBeamProjectiles, clearPaladinOrbitBeams,
    spawnHealingChain,
    presentAssaultImpact, triggerPhysicalCriticalImpact, hasPendingBattleImpact,
    spawnAirstrikeEffect, spawnAirliftEffect, playAirCommandImpact, playStukaStrafe,
    spawnHealParticles,
    spawnReinforceEffect,
    clearTransientEffects,
    HEAVY_CANNON_IMPACT_MS, KATYUSHA_IMPACT_MS, KATYUSHA_IMPACT_TIMES, stageKatyushaHealth, spawnHeavyCannonShell, spawnKatyushaBarrage, spawnBanzaiDash
} from './effects.js';
import { beginFogPresentationHold, isTileVisible, updateAllFogOfWar } from './fogOfWar.js';
import { HexTile, computeCampBorders, computeDistrictBorders } from './HexTile.js';
import { Unit } from './Unit.js';
import './unitPresentationAdapter.js';
import { playSound, initAudio, setMuted, startBattleBGM, stopBattleBGM, stopLobbyBGM } from './audio.js';
import { loadCommanderFx } from './commanderFx.js';
import { emit, on } from './eventBus.js';
import { enqueueResultFloatText, replayFloatTexts, setFloatTextsSuppressed, setFloatTextCaptureSuppressed } from './floatTexts.js';
import { createHeroCarousel } from './heroCarousel.js';
import { createPreparationController } from './preparationController.js';
import { initChat, updateChatAvailability, initEmblemChatClicks, addChatMessage, openChat, isChatViewing } from './chatController.js';
import { createCampaignController, setCampaignControllerRef } from './campaignController.js';
import { irisLobbyUrl, requestedIrisStage } from '../campaign/irisRoute.js';
import { applyIrisOpeningMedals } from '../rules/irisBloodMedals.js';
import { isScenarioUnlocked, readProgress } from '../campaign/progress.js';
import './visualEventBridge.js';
import './cheat.js';
import { FACTION_PALETTE, PLAYER_FACTION_COLOR_KEYS, assignAiFactionColors, campToKey, getFlagColors, isPlayerFactionColor } from '../rules/camps.js';
import {
    campFromKey, getRoleCamp, setPlayerFactionColor, setPlayerFactionFlagEmoji, setPlayerFactionFlagPreset,
    setPlayerFactionName, getStandardFactionName, factionNameCharacters, MAX_FACTION_NAME_LENGTH,
    getViewingCampKey, getFlagPresetColor, ensureCultureFactionPresets, resetCulturePresetsToCustomFlags, normalizeFlagPresetUrl, FLAG_PRESETS, STANDARD_FLAG_EMOJIS
} from '../rules/diplomacy.js';
import {
    FACTION_RULE_MODES, isCultureSystemEnabled, isFactionSynergyRuleActive, normalizeFactionRuleMode
} from '../rules/cultures.js';
import { FACTION_RULE_MODE_LABELS } from '../rules/factionLabels.js';
import { rollFactionTurnOrder } from '../rules/turns.js';
import { downloadCurrentMatchLog, downloadCurrentMatchReview, getCurrentMatchLog, recordCommittedAction, recordDeferredDamageText, recordDeferredResultFloatText, resolvePendingLocalAction, startMatchRecording } from './matchRecorder.js';
import { createReplaySession } from './matchReplay.js';
import { initMatchStatsPanel } from './matchStatsView.js';
import { AIRSTRIKE_FLIGHT, AIRSTRIKE_TARGET_PROGRESS, ATTACK_PRESENTATION, CARRIER_STRAFE_IMPACT_MS, classifyAttackPresentation, getDiveStrafeMuzzlePosition } from '../rules/attackPresentation.js';
import { createFlagPreview } from './flagRenderer.js';
import { resolveCampaignLeader } from '../campaign/runtime/storyCommanders.js';
import { NPC_DIALOGUE_PORTRAITS } from '../campaign/portraits.js';
import { renderResultFlagPreviews } from './resultFlagPreview.js';
import {
    ensurePlayerProfileReady, waitForPlayerProfileWrites, playerProfileReadFailed,
    readStandardFlagPreferences,
    writeStandardFlagPreference
} from './playerProfile.js';
import {
    RENDERER_BACKEND,
    PixiBattlefieldRenderer,
    battlefieldSnapshotToPixi,
    buildBattlefieldOverlaySnapshot,
    createBattlefieldRenderer,
    shouldSyncBattlefieldSnapshot
} from './rendering/index.js';
import { battlefieldDelegation, setBattlefieldDelegation } from './rendering/delegation.js';
import { measure, perfEnabled, recordPerfSample } from './perf.js';
import {
    AIR_COMMAND_IMPACT_DELAY_MS
} from '../rules/airCommands.js';
import { getCommanderFactionSynergy } from '../rules/factionSynergies.js';
import { serverWebSocketUrl } from './runtimeConfig.js';
import { getOracleStatueAnchor, CELESTINE_ORACLE_PULSE_TIMING } from '../rules/celestine.js';
import { resolveBorrowDay } from '../rules/tianheng.js';

const TURN_ORDER_REVEAL_DURATION_MS = 5000;
const TURN_ORDER_COUNTDOWN_DELAY_MS = 2000;
let _factionRevealTimer = null;
let _factionRevealCountdownTimers = [];
let _factionRevealAnimationFrame = null;

function _readSavedFlagCustomizations() {
    return readStandardFlagPreferences();
}

function _saveFlagCustomization(factionKey, preferenceKey = factionKey) {
    const faction = gameState.factions?.[factionKey];
    if (!faction) return;
    writeStandardFlagPreference(preferenceKey, {
        colorId: faction.colorId, emoji: faction.flagEmoji, preset: faction.flagPreset || null,
        name: faction.customName || ''
    });
}

function _savedFlagEmojisFromState() {
    return Object.fromEntries(['player1', 'player2', 'player3']
        .filter(key => gameState.factions?.[key]?.flagEmoji)
        .map(key => [key, gameState.factions[key].flagEmoji]));
}

function _savedFlagPresetsFromState() {
    return Object.fromEntries(Object.entries(gameState.factions || {})
        .filter(([, faction]) => faction.flagPreset)
        .map(([key, faction]) => [key, faction.flagPreset]));
}

function _savedFactionNamesFromState() {
    return Object.fromEntries(Object.entries(gameState.factions || {})
        .filter(([, faction]) => faction.customName)
        .map(([key, faction]) => [key, faction.customName]));
}

function _applySavedFlagCustomizations(factionKeys, preferenceKey = null) {
    const saved = _readSavedFlagCustomizations();
    const cultureMode = isCultureSystemEnabled(gameState);
    const synergyMode = isFactionSynergyRuleActive(gameState);
    let changed = false;
    for (const factionKey of factionKeys) {
        const entry = saved[preferenceKey || factionKey] || saved[factionKey];
        if (!entry || typeof entry !== 'object') continue;
        if (!cultureMode) {
            if (setPlayerFactionColor(gameState, factionKey, entry.colorId)) changed = true;
            if (setPlayerFactionFlagEmoji(gameState, factionKey, entry.emoji)) changed = true;
            if (setPlayerFactionName(gameState, factionKey, entry.name)) changed = true;
        }
        if (!synergyMode) {
            const preset = normalizeFlagPresetUrl(entry.preset);
            const presetColor = getFlagPresetColor(preset);
            const alreadyLocked = Object.entries(gameState.factions || {}).some(([key, faction]) =>
                key !== factionKey && faction.active !== false && faction.controller !== 'ai'
                && getFlagPresetColor(faction.flagPreset) === presetColor);
            if (presetColor && !alreadyLocked && setPlayerFactionFlagPreset(gameState, factionKey, preset)) changed = true;
        }
        if (gameState.factions?.[factionKey]?.colorId) {
            gameState.factionColorSelections[factionKey] = gameState.factions[factionKey].colorId;
        }
    }
    return changed;
}

function _applyFactionRuleDefaults({ randomizeAi = false, includeAi = true } = {}) {
    if (isCultureSystemEnabled(gameState)) {
        ensureCultureFactionPresets(gameState, { randomizeAi, includeAi });
    } else if (isFactionSynergyRuleActive(gameState)) {
        resetCulturePresetsToCustomFlags(gameState);
    }
    for (const key of ['player1', 'player2', 'player3']) {
        if (gameState.factions?.[key]?.colorId) {
            gameState.factionColorSelections[key] = gameState.factions[key].colorId;
        }
    }
}

const irisStageId = requestedIrisStage(new URL(location.href));
if (['iris-01', 'iris-10', 'iris-14', 'iris-16'].includes(irisStageId)) document.documentElement.dataset.irisStage = irisStageId;
await ensurePlayerProfileReady();
loadSettings();
initCanvas();
initAudio();
setHexTileGameStateRef(gameState);
setLogMessageRef(logMessage);
setGameStateRef(gameState);
setIsNetworkGameRef(isNetworkGame);
setCiLogRef(logMessage);
setCiGameRef(() => gameState);
setSpawnFxRef(spawnCommanderSkillEffect);
setSpawnGoldenBeamRef(spawnGoldenBeam);
setSpawnOrbitBeamsRef(spawnPaladinOrbitBeams);
setClearOrbitBeamsRef(clearPaladinOrbitBeams);
setSpawnBeamProjectilesRef(spawnPaladinBeamProjectiles);
setSpawnHealingChainRef(spawnHealingChain);

// 战场渲染边界保持后端中立；当前注册 PixiJS，Canvas 只承担混合模式
// 的辅助图层与离屏纹理，不再作为可独立运行的完整战场后端。
const _canvasWrapper = document.getElementById('canvasWrapper');
const _battlefieldStage = document.getElementById('canvasStage');
let _battlefieldRenderer = null;
let _battlefieldRendererGeneration = 0;
let _battlefieldSnapshot = null;
let _battlefieldSnapshotCheckedAt = -Infinity;
let _battlefieldFrameId = 0;
let _battlefieldLastFrameAt = performance.now();
// Pixi 地形贴图：Canvas 用同一套地形代码画进离屏画布，Pixi 仅作为纹理显示。
// 双缓冲：占领渐变把终态画进背面画布并一次性上传，随后由 GPU 对两张静态
// 纹理做 alpha 交叉淡化——渐变期间零全图重画、零纹理上传。
const _terrainCanvases = [null, null];
let _terrainGeometry = null;
let _uploadedRelief = null;
const MAX_EXTENDED_TERRAIN_TEXTURE_EDGE = 4096;
let _terrainFrontIndex = 0;
let _terrainTextureDirty = true;
// 非空时：下一次贴图同步渲染渐变终态并启动 GPU 交叉淡化，而非全量重画。
let _terrainPendingFade = null;
let _boardDisplayScale = 1;
let _boardResolutionRenderer = null;

const DEFAULT_BATTLEFIELD_BACKEND = RENDERER_BACKEND.PIXI_WEBGL;
const BATTLEFIELD_BACKEND_INTEGRATIONS = new Map([
    [RENDERER_BACKEND.PIXI_WEBGL, Object.freeze({
        delegation: Object.freeze({ interactionHints: true, terrain: true }),
        getCanvas: renderer => renderer?.canvas || null,
        canvasClassName: 'battlefield-pixi-canvas',
        createScene: (snapshot, context) => battlefieldSnapshotToPixi(snapshot, {
            overlayOnly: true,
            includeUnits: false,
            showGrid: context.showGrid,
            performanceProfile: context.performanceProfile
        }),
        syncTerrain: (renderer, source, scale, bounds) => renderer.syncTerrainTexture(source, scale, bounds),
        crossfadeTerrain: (renderer, source, scale, durationMs, now, bounds) => (
            typeof renderer.beginTerrainCrossfade === 'function'
                ? renderer.beginTerrainCrossfade(source, scale, durationMs, now, bounds)
                : false
        )
    })]
]);

function _battlefieldIntegration(boundary = _battlefieldRenderer) {
    return BATTLEFIELD_BACKEND_INTEGRATIONS.get(boundary?.backend) || null;
}

function _syncBattlefieldRendererDom(boundary = _battlefieldRenderer) {
    const backend = boundary?.backend || '';
    if (_battlefieldStage) _battlefieldStage.dataset.renderBackend = backend;
    const integration = _battlefieldIntegration(boundary);
    const backendCanvas = integration?.getCanvas(boundary?.renderer) || null;
    const delegation = integration?.delegation || {};
    const terrainDelegated = Boolean(delegation.terrain);
    if (backendCanvas && integration?.canvasClassName) {
        backendCanvas.classList?.add(integration.canvasClassName);
    }
    setBattlefieldDelegation(delegation);
    // 地形模式下 Pixi canvas 在 Canvas canvas 之下
    if (terrainDelegated && backendCanvas) {
        backendCanvas.style.zIndex = '0';
        canvas.style.zIndex = '2';
        canvas.style.position = 'absolute';
        canvas.style.inset = '0';
    } else if (backendCanvas) {
        backendCanvas.style.zIndex = '2';
        canvas.style.zIndex = '1';
        canvas.style.position = '';
        canvas.style.inset = '';
    } else {
        canvas.style.zIndex = '1';
        canvas.style.position = '';
        canvas.style.inset = '';
    }
}

async function _replaceBattlefieldRenderer() {
    const generation = ++_battlefieldRendererGeneration;
    const previous = _battlefieldRenderer;

    const boundary = createBattlefieldRenderer({
        preferredBackend: DEFAULT_BATTLEFIELD_BACKEND,
        performanceProfile: settings.performanceProfile || 'auto',
        reducedMotion: settings.reducedMotion ? true : undefined,
        rendererFactories: new Map([
            [RENDERER_BACKEND.PIXI_WEBGL, ({ capabilities }) => new PixiBattlefieldRenderer({
                capabilities,
                performanceProfile: settings.performanceProfile || 'auto',
                reducedMotion: settings.reducedMotion ? true : undefined,
                onContextLost: error => console.warn('[渲染] 图形上下文已丢失，等待浏览器恢复:', error),
                onContextRestored: () => {
                    _battlefieldSnapshot = null;
                    _battlefieldSnapshotCheckedAt = -Infinity;
                    _terrainTextureDirty = true;
                },
                onNotificationError: error => console.error('[渲染] 上下文通知失败:', error)
            })]
        ]),
        onBackendFailure: record => {
            console.error(`[渲染] 后端 ${record.backend} 不可用 (${record.reason})`, record.error || '');
        }
    });

    try {
        await boundary.initialize(_battlefieldStage, {
            width: LOGICAL_W,
            height: LOGICAL_H,
            devicePixelRatio: window.devicePixelRatio || 1,
            backgroundAlpha: 0
        });
    } catch (error) {
        boundary.destroy();
        if (previous) {
            console.error('[渲染] 新后端初始化失败，保留当前后端:', error);
            return false;
        }
        throw new Error('战场渲染后端初始化失败', { cause: error });
    }
    if (generation !== _battlefieldRendererGeneration) {
        boundary.destroy();
        return;
    }
    _battlefieldRenderer = boundary;
    previous?.destroy();
    _battlefieldSnapshot = null;
    _battlefieldSnapshotCheckedAt = -Infinity;
    _terrainTextureDirty = true;
    _terrainPendingFade = null;
    _syncBattlefieldRendererDom(boundary);
    return true;
}

function _syncBattlefieldScene(now) {
    const integration = _battlefieldIntegration();
    if (!_battlefieldRenderer || !integration?.createScene) return;
    if (now - _battlefieldSnapshotCheckedAt < 50) return;
    _battlefieldSnapshotCheckedAt = now;
    try {
        const makeSnapshot = () => buildBattlefieldOverlaySnapshot(gameState, {
            viewingCamp: getViewingCamp(),
            humanTurn: isHumanTurnForInteractionHints()
        });
        const next = perfEnabled() ? measure('buildBattlefieldOverlaySnapshot', makeSnapshot) : makeSnapshot();
        const sceneChanged = shouldSyncBattlefieldSnapshot(_battlefieldSnapshot, next);
        // 地形贴图只在地形相关状态（占领变色/地表/工事/城镇）变化时重画。
        // hover/选中/单位移动等交互变化不再触发全图重画 + GPU 纹理上传。
        if (_battlefieldSnapshot?.terrainSignature !== next.terrainSignature) {
            // 占领变色自带 1.5s 地块渐变：不再按 50ms 节拍整幅重画，改为
            // 渲染一次终态贴图并交给 GPU 交叉淡化（见 _syncBackendTerrainTexture）。
            const fadeMs = _maxSurfaceTransitionRemainingMs(next.terrainTiles, now);
            if (fadeMs > 0) _terrainPendingFade = { durationMs: fadeMs };
            else _terrainTextureDirty = true;
        }
        // 地形走 Canvas 快照贴图（见 _syncBackendTerrainTexture），后端场景
        // 恒为叠加层：只承载交互提示，绝不自绘平面色块地形。
        if (sceneChanged) {
            _battlefieldRenderer.syncScene(integration.createScene(next, {
                showGrid: settings.showGrid !== false,
                performanceProfile: _battlefieldRenderer.policy?.profile || 'balanced'
            }));
        }
        _battlefieldSnapshot = next;
    } catch (error) {
        console.error('[渲染] 后端场景同步失败:', error);
    }
}

// 快照地块上仍在进行中的地表渐变的最长剩余时长（ms），无渐变返回 0。
function _maxSurfaceTransitionRemainingMs(tiles, now) {
    let max = 0;
    for (const tile of tiles) {
        const transition = tile.surface?.transition;
        if (!transition) continue;
        const remaining = transition.startedAtMs + transition.durationMs - now;
        if (remaining > max) max = remaining;
    }
    return max;
}

function _ensureTerrainCanvas(index, width, height) {
    const previous = _terrainCanvases[index];
    if (previous?.width === width && previous.height === height) return previous;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    _terrainCanvases[index] = canvas;
    return canvas;
}

// 地形贴图同步：委托生效时把 Canvas 地形画进离屏画布，交给注册后端显示。
// 依赖 renderGame() 已在本帧执行（材质层缓存已同步）。
function _syncBackendTerrainTexture(now) {
    const integration = _battlefieldIntegration();
    const renderer = _battlefieldRenderer?.renderer;
    if (!integration?.syncTerrain || !battlefieldDelegation.terrain || !renderer) return;
    const pendingFade = _terrainPendingFade;
    _terrainPendingFade = null;
    // Artwork can finish loading without a gameplay signature change.
    const relief = getReliefTerrain();
    if (!_terrainTextureDirty && !pendingFade && _uploadedRelief === relief) return;
    try {
        const bounds = getTerrainPaintBounds();
        const worldWidth = bounds.right - bounds.left, worldHeight = bounds.bottom - bounds.top;
        const extended = worldWidth > LOGICAL_W || worldHeight > LOGICAL_H;
        // Keep an oversized board within a practical texture budget, even
        // on high-DPR desktops. The visible Canvas/Pixi viewport still uses
        // the device's normal resolution.
        // Keep the illustration sharp through the board camera's 3x zoom.
        const density = relief ? Math.max(3, getCanvasPixelRatio()) : getCanvasPixelRatio();
        const ratio = extended || relief
            ? Math.min(density, MAX_EXTENDED_TERRAIN_TEXTURE_EDGE / Math.max(worldWidth, worldHeight))
            : density;
        const size = extended ? value => Math.min(MAX_EXTENDED_TERRAIN_TEXTURE_EDGE, Math.ceil(value)) : Math.round;
        const width = size(worldWidth * ratio), height = size(worldHeight * ratio);
        const geometry = [bounds.left, bounds.top, width, height, ratio].join(':');
        const redraw = _terrainTextureDirty || geometry !== _terrainGeometry;
        _terrainTextureDirty = false;
        _terrainGeometry = geometry;
        const options = { finalizeFades: true, bounds };
        if (!redraw && pendingFade && integration.crossfadeTerrain) {
            // 渐变终态画进背面画布 → 一次上传 → GPU alpha 淡入。正面画布
            // 支撑的旧纹理在渐变期间原样保留，淡化结束后由渲染器接管为新基底。
            const backIndex = 1 - _terrainFrontIndex;
            const back = _ensureTerrainCanvas(backIndex, width, height);
            renderTerrainSnapshot(back.getContext('2d'), now, ratio, options);
            integration.crossfadeTerrain(renderer, back, 1 / ratio, pendingFade.durationMs, now, bounds);
            _terrainFrontIndex = backIndex;
        } else {
            const front = _ensureTerrainCanvas(_terrainFrontIndex, width, height);
            renderTerrainSnapshot(front.getContext('2d'), now, ratio, options);
            integration.syncTerrain(renderer, front, 1 / ratio, bounds);
        }
        _uploadedRelief = relief;
    } catch (error) {
        console.error('[渲染] 后端地形贴图同步失败:', error);
    }
}

await _replaceBattlefieldRenderer();

window.addEventListener('battlefield-renderer-settings-changed', event => {
    const changed = event.detail?.changed;
    invalidateBoard();
    if (changed === 'showGrid') {
        _battlefieldSnapshot = null;
        _battlefieldSnapshotCheckedAt = -Infinity;
        return;
    }
    void _replaceBattlefieldRenderer();
});
	// 编辑器测试中的关卡配置；非空时结算面板的重试/返回路由到编辑器而非战役大厅。
	let _playtestConfig = null;
	const _campaignController = createCampaignController({
		onRetry: () => _playtestConfig ? startScenarioFromConfig(_playtestConfig) : startScenario(_currentChronicleId, _currentScenarioId),
		onReturn: options => _playtestConfig ? returnToEditorFromPlaytest() : returnToCampaignLobby(options)
	});
	setCampaignControllerRef(_campaignController);

// 将领专属视觉特效 ref 注入（供 commander 钩子通过 helpers 调用；headless 不注入即 no-op）
setSpawnBloodDrainRef(spawnBloodDrain);
setSpawnGongxinRippleRef(spawnGongxinRipple);

// ==== 自适应布局 ====
function fitCanvas() {
    const cw = _canvasWrapper.clientWidth;
    const ch = _canvasWrapper.clientHeight;
    if (cw <= 0 || ch <= 0) return;
    const scale = Math.min(cw / LOGICAL_W, ch / LOGICAL_H);
    const width = Math.floor(LOGICAL_W * scale);
    const height = Math.floor(LOGICAL_H * scale);
    _boardDisplayScale = Math.max(width / LOGICAL_W, height / LOGICAL_H);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    if (_battlefieldStage) {
        _battlefieldStage.style.width = canvas.style.width;
        _battlefieldStage.style.height = canvas.style.height;
    }
}

function syncBoardResolution(renderer) {
    // Browser zoom changes DPR and can change the CSS fit at the same time.
    const pixelRatio = Math.max(1, _boardDisplayScale * (window.devicePixelRatio || 1));
    const densityChanged = pixelRatio !== getCanvasPixelRatio();
    if (!densityChanged && _boardResolutionRenderer === renderer) return;

    renderer.resize({ width: LOGICAL_W, height: LOGICAL_H, displayPixelRatio: pixelRatio });
    _boardResolutionRenderer = renderer;
    if (densityChanged) {
        resizeBoardCanvas(pixelRatio);
        _terrainTextureDirty = true;
        _terrainPendingFade = null;
    }
}

new ResizeObserver(fitCanvas).observe(_canvasWrapper);

// 刷新保护：游戏进行中误触 F5 / Ctrl+R 时弹出浏览器确认对话框
window.addEventListener('beforeunload', (e) => {
    if (
        gameState &&
        !gameState._replayMode &&
        !gameState.gameOver &&
        gameState.commanderPhase === 'done' &&
        document.getElementById('gameWrapper').style.display !== 'none'
    ) {
        e.preventDefault();
        e.returnValue = ''; // 兼容旧浏览器
    }
});

// Initial fit is called in startGame after gameWrapper becomes visible

function _resetBattlefieldPresentationCaches() {
    _battlefieldSnapshot = null;
    _battlefieldSnapshotCheckedAt = -Infinity;
    _terrainTextureDirty = true;
    _terrainPendingFade = null;
}

// ==== 游戏循环 ===================
const gameWrapper = document.getElementById('gameWrapper');
let _lastMeasuredFrameAt = null;
const COVERED_BOARD_PAINT_INTERVAL_MS = 1000 / 6;
let _lastCoveredBoardPaintAt = -Infinity;
if (perfEnabled()) {
    document.addEventListener('visibilitychange', () => { _lastMeasuredFrameAt = null; });
}
function gameLoop() {
    try {
        const now = performance.now();
        const deltaMs = Math.min(50, Math.max(0, now - _battlefieldLastFrameAt));
        _battlefieldLastFrameAt = now;
        if (gameWrapper.style.display !== 'none') {
            if (perfEnabled() && !document.hidden) {
                if (_lastMeasuredFrameAt !== null) recordPerfSample('frameInterval', now - _lastMeasuredFrameAt);
                _lastMeasuredFrameAt = now;
            } else {
                _lastMeasuredFrameAt = null;
            }
            const renderer = _battlefieldRenderer;
            const covered = gameState.campaignMode && isBattlefieldCovered();
            if (!covered) _lastCoveredBoardPaintAt = -Infinity;
            // Invisible paint should not contend with portrait changes and
            // clicks. Keep a low-rate upkeep frame for visual housekeeping,
            // but process native projectiles/deaths without throttling.
            const waitForCoveredPaint = covered && now - _lastCoveredBoardPaintAt < COVERED_BOARD_PAINT_INTERVAL_MS
                && !gameState.unitDeathGhosts?.length && !hasPendingBattleImpact();
            if (renderer && !waitForCoveredPaint) {
                if (covered) _lastCoveredBoardPaintAt = now;
                syncBoardResolution(renderer);
                // 混合渲染：Canvas 保留辅助图层，已注册后端承担委托给它的图层。
                renderGame();
                _syncBattlefieldScene(now);
                _syncBackendTerrainTexture(now);
                try {
                    const camera = getBoardCamera(gameState);
                    const origin = camera?.project(0, 0);
                    renderer.renderer?.setBoardView?.(camera?.view.zoom ?? 1,
                        (origin?.x ?? 0) + screenShake.x, (origin?.y ?? 0) + screenShake.y);
                    renderer.render({ nowMs: now, deltaMs, frameId: ++_battlefieldFrameId });
                } catch (error) {
                    console.error('[渲染] 后端帧渲染失败:', error);
                }
            }
            if (!waitForCoveredPaint) {
                syncBoardActionBar();
                if (perfEnabled()) measure('drawCardCanvas', () => drawCardCanvas(now));
                else drawCardCanvas(now);
                if (_campFlagAnimationStarted) _renderCampFlagPreviews(now);
            }
        } else _lastMeasuredFrameAt = null;
        renderResultFlagPreviews(now);
    } catch (error) {
        console.error('[gameLoop] 帧执行异常:', error);
    } finally {
        requestAnimationFrame(gameLoop);
    }
}
requestAnimationFrame(gameLoop);

// 标准大厅可选任意将领；独立战役只在取得关卡后预载参演立绘。
if (irisStageId === null) preloadPortraits();

// 首屏立绘就绪信号：首图加载完成/失败/无图均 resolve，用于延后撤下加载遮罩
let _heroReadyResolve;
const _heroReadyPromise = new Promise(res => { _heroReadyResolve = res; });
function _signalHeroReady() { if (_heroReadyResolve) { _heroReadyResolve(); _heroReadyResolve = null; } }
const _heroCarousel = createHeroCarousel({ onReady: _signalHeroReady });
const _startHeroCarousel = () => _heroCarousel.start();
const _stopHeroCarousel = () => _heroCarousel.stop();

// 首屏立绘就绪后再撤下加载遮罩（避免露出空图占位）；最长兜底 4s 防图片异常卡住
let _loadingDismissed = false;
function _dismissLoadingWhenReady() {
    if (_loadingDismissed) return;
    _loadingDismissed = true;
    Promise.race([_heroReadyPromise, new Promise(res => setTimeout(res, 4000))])
        .then(() => document.getElementById('loadingOverlay').classList.add('hidden'));
}

// 启动首页将领立绘轮播（异步：内部会预检立绘存在性，失败静默跳过）
if (irisStageId === null) requestAnimationFrame(() => { _startHeroCarousel().catch(err => { console.warn('[轮播] 启动失败:', err); _signalHeroReady(); }); });

// 初始化聊天系统（事件绑定，仅一次）
initChat();

// ==== 大厅 UI ===================
const lobbyOverlay      = document.getElementById('lobbyOverlay');
const lobbyHomeContent  = document.getElementById('lobbyHomeContent');
const mpLobbyContent    = document.getElementById('multiplayerLobbyContent');
const roomWaitContent   = document.getElementById('roomWaitingContent');
const lobbyReadyContent = document.getElementById('lobbyReadyContent');
const roomIdValue       = document.getElementById('roomIdValue');
const roomWaitingText   = document.getElementById('roomWaitingText');
const roomList          = document.getElementById('roomList');
const roomListEmpty     = document.getElementById('roomListEmpty');
const readyBtn          = document.getElementById('readyBtn');
const lobbyStatus       = document.getElementById('lobbyStatus');
const connectionBar     = document.getElementById('connectionBar');
const connectionLabel   = document.getElementById('connectionLabel');
const connectionDot     = connectionBar.querySelector('.connection-dot');
const reconnectBtn      = document.getElementById('reconnectBtn');
let _activeLobbyView    = null;

function _detectServerLocation() {
    const hn = location.hostname;
    const isLocal = hn === 'localhost' || hn === '127.0.0.1' || hn === '::1' ||
        /^192\.168\./.test(hn) || /^10\./.test(hn) || /^172\.(1[6-9]|2\d|3[01])\./.test(hn);
    return isLocal ? '内网穿透' : 'Frost Rain · 云端';
}

function setConnectionState(state) {
    // state: 'disconnected' | 'connecting' | 'connected'
    connectionDot.className = 'connection-dot ' + state;
    connectionBar.className = 'connection-bar visible ' + state;
    switch (state) {
        case 'connecting': connectionLabel.textContent = '连接中...'; break;
        case 'connected':  connectionLabel.textContent = '服务器已连接'; break;
        default:           connectionLabel.textContent = '未连接'; break;
    }
    document.getElementById('serverLocation').textContent = _detectServerLocation();
    // 重连成功后隐藏按钮
    if (state === 'connected') reconnectBtn.style.display = 'none';
}

// The independent campaign must not open the multiplayer socket or let its
// asynchronous connection callbacks restore the home screen over a battle.
if (irisStageId === null) {
    connectionBar.classList.add('visible');
    setConnectionState('connecting');
    connectToServer(serverWebSocketUrl()).then(() => {
        setConnectionState('connected');
        setNetworkCallbacks({
            onDisconnected: () => setConnectionState('disconnected'),
            onReconnecting: (n) => { setConnectionState('connecting'); connectionLabel.textContent = '重连中...'; },
            onReconnectFailed: () => { setConnectionState('disconnected'); connectionLabel.textContent = '连接断开，正在自动重连'; },
            onSocketReconnected: () => setConnectionState('connected')
        });
        // 连接成功 → 首屏立绘就绪后撤下加载遮罩、展示主页
        _dismissLoadingWhenReady();
        showHome();
    }).catch(() => {
        setConnectionState('disconnected');
        // 连接失败 → 仍展示主页（本地/PVE 模式不需要服务器）
        _dismissLoadingWhenReady();
        showHome('服务器未连接，您仍可进行本地游戏');
    });
}

// 手动重连按钮
reconnectBtn.addEventListener('click', () => {
    reconnectBtn.style.display = 'none';
    setConnectionState('connecting');
    manualReconnect();
});

function setStatus(msg, isError = false) {
    lobbyStatus.textContent = msg;
    lobbyStatus.style.color = isError ? '#ff6666' : '#ffdd88';
}

function _switchLobbyView(viewId, anim = true) {
    const target = document.getElementById(viewId);
    if (!target || _activeLobbyView === viewId) return;

    const leftPanel = document.getElementById('lobbyLeftPanel');
    leftPanel?.classList.toggle('solo-active', viewId === 'soloLobbyContent');

    const oldEl = _activeLobbyView ? document.getElementById(_activeLobbyView) : null;
    const prevView = _activeLobbyView;
    _activeLobbyView = viewId;

    if (!anim || typeof gsap === 'undefined' || !oldEl) {
        document.querySelectorAll('.lobby-view').forEach(v => { v.classList.remove('active'); v.style.display = 'none'; });
        target.style.display = '';
        target.classList.add('active');
        return;
    }

    // 记录旧视图高度并锁定，防止新视图撑高面板导致跳变
    const oldHeight = leftPanel.offsetHeight;
    leftPanel.style.minHeight = oldHeight + 'px';

    // 旧视图立即脱离文档流，防止双视图叠加影响布局
    oldEl.style.position = 'absolute';
    oldEl.style.inset = '8px 0 8px 4px';
    oldEl.style.pointerEvents = 'none';

    const tl = gsap.timeline();
    tl.to(oldEl, { opacity: 0, x: -16, duration: 0.22, ease: 'power2.in', onComplete: () => {
        oldEl.style.display = 'none';
        oldEl.style.position = '';
        oldEl.style.inset = '';
        oldEl.style.pointerEvents = '';
        oldEl.classList.remove('active');
        leftPanel.style.minHeight = '';
    }});
    tl.fromTo(target, { opacity: 0, x: 16 }, { opacity: 1, x: 0, duration: 0.28, ease: 'power2.out', onStart: () => {
        target.style.display = '';
        target.classList.add('active');
    }}, '-=0.08');
}

let _bgmPlayHandler = null;
let _bgmLastPlayed = 0;
const BGM_COOLDOWN = 25000;

function showHome(msg) {
    document.getElementById('lobbyOverlay').style.display = '';
    updateChatAvailability();
    _switchLobbyView('lobbyHomeContent');
    connectionBar.classList.add('visible');
    if (msg) setStatus(msg, true);
    stopBattleBGM();

    if (_bgmPlayHandler) {
        document.removeEventListener('click', _bgmPlayHandler);
        document.removeEventListener('touchstart', _bgmPlayHandler);
        _bgmPlayHandler = null;
    }

    if (Howler.ctx && Howler.ctx.state === 'running') {
        if (Date.now() - _bgmLastPlayed > BGM_COOLDOWN) {
            _bgmLastPlayed = Date.now();
            playSound('lobby_bgm');
        }
        return;
    }

    _bgmPlayHandler = () => {
        document.removeEventListener('click', _bgmPlayHandler);
        document.removeEventListener('touchstart', _bgmPlayHandler);
        _bgmPlayHandler = null;
        _bgmLastPlayed = Date.now();

        const play = () => { playSound('lobby_bgm'); };
        if (Howler.ctx && Howler.ctx.state === 'suspended') {
            Howler.ctx.resume().then(play).catch(play);
        } else {
            play();
        }
    };
    document.addEventListener('click', _bgmPlayHandler);
    document.addEventListener('touchstart', _bgmPlayHandler);
}

on('campaign:returnToAtlas', returnToCampaignLobby);

async function returnToCampaignLobby({ fromEpilogue = false, reducedMotion = false } = {}) {
    if (fromEpilogue) {
        // Replace the outgoing card's black frame before stopping its timeline.
        const cover = document.createElement('div');
        cover.setAttribute('aria-hidden', 'true');
        cover.style.cssText = 'position:fixed;inset:0;z-index:2147483646;background:#000';
        document.body.append(cover);
    }
    _campaignController.stop();
    resetGameState();
    _deploymentStarted = false;
    document.body.style.pointerEvents = '';
    stopBattleBGM();
    await waitForPlayerProfileWrites();
    const transition = fromEpilogue ? (reducedMotion ? '#epilogue-still' : '#epilogue-return') : '';
    location.replace(irisLobbyUrl + transition);
}

function showMultiplayerLobby() {
    _switchLobbyView('multiplayerLobbyContent');
    connectionBar.classList.add('visible');
    setStatus('');
}

// 等待室席位（roomUpdate 下发）：[{ role, kind: 'human'|'ai', difficultyId? }]
let _roomSlots = [];
let _roomMaxPlayers = 2;

// 等待室「添加 AI」的人格阶梯（id 与 PVE 难度档一致：easy/medium/hard）
const _AI_SEAT_CHOICES = [optioMeta, legatusMeta, hybridMeta].map(meta => ({
    id: meta.difficultyId,
    title: meta.name
}));

function _aiSeatDifficultyLabel(difficultyId) {
    return { easy: '简单', medium: '中等', hard: '困难' }[difficultyId] || '';
}

function showRoomWaiting(roomId, maxPlayers = 2, playerCount = 1) {
    _switchLobbyView('roomWaitingContent');
    connectionBar.classList.add('visible');
    roomIdValue.textContent = roomId;
    _roomMaxPlayers = maxPlayers || 2;
    _roomSlots = [];
    const countEl = document.getElementById('roomWaitingCount');
    if (countEl) countEl.textContent = '';
    _opponentCount = (playerCount || 1) - 1;
    _readyCount = 0;
    // 房间满（真人 + AI 占位）才允许准备，roomUpdate 到达后按席位刷新
    readyBtn.disabled = true;
    _updateRoomWaitingCount();
    setStatus('');
}

function _updateRoomWaitingCount() {
    const maxP = _roomMaxPlayers || (gameState.isThreePlayer ? 3 : 2);
    const total = _roomSlots.length || ((_opponentCount || 0) + 1);
    const countEl = document.getElementById('roomWaitingCount');
    if (countEl) countEl.textContent = '';
    if (total >= maxP) {
        roomWaitingText.textContent = `房间满(${_readyCount}/${maxP}人已准备)`;
        readyBtn.disabled = false;
    } else {
        roomWaitingText.textContent = `等待对手加入...(${total}/${maxP})`;
        readyBtn.disabled = true;
    }
}

// 等待室槽位列表：真人 / AI 占位 / 空位。仅三人房渲染（双人房无 AI 占位）；
// 房主（player1）可在空位添加 AI、移除已占位的 AI。
function _renderRoomSlots() {
    const listEl = document.getElementById('roomSlotList');
    if (!listEl) return;
    listEl.innerHTML = '';
    const maxP = _roomMaxPlayers || 2;
    if (maxP < 3) return;
    const myRole = getMyRole();
    const isHost = myRole === 'player1';
    const byRole = new Map(_roomSlots.map(slot => [slot.role, slot]));
    for (let i = 1; i <= maxP; i++) {
        const role = `player${i}`;
        const slot = byRole.get(role);
        const el = document.createElement('div');
        if (slot && slot.kind === 'ai') {
            const choice = _AI_SEAT_CHOICES.find(c => c.id === slot.difficultyId);
            el.className = 'rw-slot ai';
            el.innerHTML = `<span class="rw-slot-tag">AI</span><span class="rw-slot-name">${choice?.title || 'AI'}</span><span class="rw-slot-diff">${_aiSeatDifficultyLabel(slot.difficultyId)}</span>`;
            if (isHost) {
                const removeBtn = document.createElement('button');
                removeBtn.className = 'rw-slot-remove';
                removeBtn.textContent = '✕';
                removeBtn.title = '移除 AI';
                removeBtn.addEventListener('click', () => sendRemoveAi(role));
                el.appendChild(removeBtn);
            }
        } else if (slot) {
            el.className = 'rw-slot' + (role === myRole ? ' self' : '');
            const tag = role === myRole ? '我' : (role === 'player1' ? '房主' : '玩家');
            el.innerHTML = `<span class="rw-slot-tag">${tag}</span><span class="rw-slot-name">席位 ${i}</span>`;
        } else {
            el.className = 'rw-slot empty';
            if (isHost) {
                const addBtn = document.createElement('button');
                addBtn.className = 'rw-slot-add-btn';
                addBtn.textContent = '＋ 添加 AI';
                addBtn.addEventListener('click', () => _showAiSlotPicker(el));
                el.appendChild(addBtn);
            } else {
                el.textContent = '等待玩家加入...';
            }
        }
        listEl.appendChild(el);
    }
}

// 空位上展开三档 AI 人格选项；选定后由服务器 roomUpdate 广播统一重渲染
function _showAiSlotPicker(slotEl) {
    slotEl.innerHTML = '';
    const picker = document.createElement('div');
    picker.className = 'rw-slot-ai-picker';
    for (const choice of _AI_SEAT_CHOICES) {
        const btn = document.createElement('button');
        btn.className = 'rw-slot-ai-option';
        btn.textContent = `${choice.title} · ${_aiSeatDifficultyLabel(choice.id)}`;
        btn.addEventListener('click', () => sendAddAi(choice.id));
        picker.appendChild(btn);
    }
    slotEl.appendChild(picker);
}

// 三人模式：检查本地玩家是否已投降，显示观战横幅
function _checkSpectatorBanner() {
    if (!gameState.isThreePlayer || !isNetworkGame()) return;
    const role = getMyRole();
    if (!role) return;
    const myCamp = roleToCamp(role);
    if (!myCamp) return;
    const banner = document.getElementById('opponentTurnBanner');
    if (!banner) return;
    if (gameState.surrenderedCamps.includes(myCamp)) {
        banner.innerHTML = '<span>👁</span><span>您已战败，观战中</span>';
        banner.classList.add('visible');
    }
}

// ==== 进入选将。阵营颜色在选将页选择，掷骰只决定行动顺序。 ----
function showFactionReveal(role) {
    // 清除胜利遮罩残留（GSAP inline style）
    const vo = document.getElementById('victoryOverlay');
    vo.classList.remove('show');
    vo.style.opacity = '';
    vo.style.backgroundColor = '';
    document.body.style.pointerEvents = '';

    if (isNetworkGame()) beginNetworkCommanderFlow(role);
    else if (gameState._trainingMode) beginTrainingCommanderPhase('player1');
    else if (gameState.gameMode === 'pve') beginPVECommanderPhase('player1');
    else beginCommanderPhase();
}

function _revealTurnOrder(onComplete) {
    if (gameState.gameMode === 'pve' && !isNetworkGame() && isCultureSystemEnabled(gameState)) {
        _applyFactionRuleDefaults({ randomizeAi: true });
    }
    _assignAutomaticFactionColors();
    if (!isNetworkGame()) rollFactionTurnOrder(gameState, gameState.rng);
    const neutral = applyHistoricalNeutralAppearance(gameState);
    const overlay = document.getElementById('factionReveal');
    const flags = document.getElementById('factionRevealFlags');
    const players = (gameState.turnOrder || []).filter(key => key !== 'neutral');
    if (!overlay || !flags || players.length === 0) {
        onComplete();
        return;
    }
    if (_factionRevealTimer) window.clearTimeout(_factionRevealTimer);
    _factionRevealCountdownTimers.forEach(timer => window.clearTimeout(timer));
    _factionRevealCountdownTimers = [];
    if (_factionRevealAnimationFrame) window.cancelAnimationFrame(_factionRevealAnimationFrame);
    _factionRevealAnimationFrame = null;
    flags.replaceChildren();
    const previews = [];
    const revealKeys = neutral ? [...players, 'neutral'] : players;
    revealKeys.forEach((key, index) => {
        const faction = gameState.factions?.[key] || {};
        const card = document.createElement('div');
        card.className = 'faction-reveal-flag';
        card.style.setProperty('--reveal-delay', `${360 + index * 520}ms`);

        const canvas = document.createElement('canvas');
        canvas.className = 'faction-reveal-flag-canvas';
        canvas.width = 224;
        canvas.height = 160;
        canvas.setAttribute('aria-hidden', 'true');
        const preview = createFlagPreview(canvas);
        preview.setFaction(faction);
        previews.push(preview);

        const name = document.createElement('div');
        name.className = 'faction-reveal-name';
        name.textContent = faction.name || key;
        name.translate = !faction.customName;
        card.append(canvas, name);
        flags.appendChild(card);
        requestAnimationFrame(() => card.classList.add('reveal'));
    });
    const renderFlagPreviews = (now) => {
        previews.forEach(preview => preview.render(now));
        _factionRevealAnimationFrame = window.requestAnimationFrame(renderFlagPreviews);
    };
    _factionRevealAnimationFrame = window.requestAnimationFrame(renderFlagPreviews);

    const countdown = document.getElementById('factionRevealCountdown');
    const countdownNumber = document.getElementById('factionRevealCountdownNumber');
    countdown?.classList.remove('show');
    countdownNumber?.classList.remove('pulse');
    [3, 2, 1].forEach((number, index) => {
        const timer = window.setTimeout(() => {
            if (!countdown || !countdownNumber) return;
            countdownNumber.textContent = String(number);
            countdown.classList.add('show');
            countdownNumber.classList.remove('pulse');
            void countdownNumber.offsetWidth;
            countdownNumber.classList.add('pulse');
            playSound('countdown');
        }, TURN_ORDER_COUNTDOWN_DELAY_MS + index * 1000);
        _factionRevealCountdownTimers.push(timer);
    });
    overlay.classList.add('show');
    _factionRevealTimer = window.setTimeout(() => {
        _factionRevealTimer = null;
        _factionRevealCountdownTimers = [];
        try {
            // 保持准备遮罩覆盖，在其下同步建图并完成首回合初始化，避免露出空棋盘。
            onComplete();
        } finally {
            overlay.classList.remove('show');
            countdown?.classList.remove('show');
            countdownNumber?.classList.remove('pulse');
            if (_factionRevealAnimationFrame) window.cancelAnimationFrame(_factionRevealAnimationFrame);
            _factionRevealAnimationFrame = null;
        }
    }, TURN_ORDER_REVEAL_DURATION_MS);
}

// ==== 准备按钮 ----
document.getElementById('lobbyReadyBtn').addEventListener('click', () => {
    sendMessage({ type: 'rematch' });
    document.getElementById('lobbyReadyBtn').disabled = true;
    document.getElementById('lobbyReadyBtn').textContent = '已准备';
    document.getElementById('lobbyReadyStatus').textContent = '等待对手准备...';
});

// ==== 再来一局 ----
document.getElementById('rematchBtn').addEventListener('click', () => {
    document.getElementById('backToVictoryBtn').style.display = 'none';
    if (isNetworkGame()) {
        document.getElementById('rematchStatus').textContent = '等待对手确认...';
        sendMessage({ type: 'rematch' });
    } else if (gameState.gameMode === 'pve') {
        // PVE 模式：清除胜利遮罩，保留稳定人类席位后重新选将
        const overlay = document.getElementById('victoryOverlay');
        overlay.classList.remove('show');
        overlay.style.opacity = '';
        overlay.style.backgroundColor = '';
        document.body.style.pointerEvents = '';
        gameState.aiOpponentCamp = null;
        beginPVECommanderPhase('player1');
    } else {
        // 本地模式：清除胜利遮罩，重新走骰子→选将→部署→对局
        const overlay = document.getElementById('victoryOverlay');
        overlay.classList.remove('show');
        overlay.style.opacity = '';
        overlay.style.backgroundColor = '';
        document.body.style.pointerEvents = '';
        showFactionReveal('player1');
    }
});

document.getElementById('exportMatchLogBtn')?.addEventListener('click', () => {
    if (!gameState.campaignMode && !downloadCurrentMatchReview(gameState)) notify('当前没有可导出的对局日志', 'error');
});
document.getElementById('exportFullMatchLogBtn')?.addEventListener('click', () => {
    if (!gameState.campaignMode && !downloadCurrentMatchLog(gameState)) notify('当前没有可导出的对局日志', 'error');
});

const matchStatsPanel = initMatchStatsPanel({
    getLog: getCurrentMatchLog,
    onMissing: () => notify('当前没有可统计的对局日志', 'error'),
    onReplay: log => startMatchReplay(log)
});
for (const buttonId of ['matchStatsBtn', 'campaignMatchStatsBtn']) {
    document.getElementById(buttonId)?.addEventListener('click', () => matchStatsPanel.open());
}

const lobbyImportMatchBtn = document.getElementById('lobbyImportMatchBtn');
const lobbyImportMatchInput = document.getElementById('lobbyImportMatchInput');
lobbyImportMatchBtn?.addEventListener('click', () => lobbyImportMatchInput?.click());
lobbyImportMatchInput?.addEventListener('change', async () => {
    const file = lobbyImportMatchInput.files?.[0];
    if (!file) return;
    try {
        const documentData = JSON.parse(await file.text());
        const supportedSchemas = new Set(['blades-of-hex.match-review', 'blades-of-hex.match-log']);
        if (!supportedSchemas.has(documentData?.schema)) {
            notify('不支持的对局日志格式，请选择复盘索引或完整日志', 'error');
            return;
        }
        if (documentData.schema === 'blades-of-hex.match-review'
            && (!documentData.overview || !Array.isArray(documentData.controlTimeline))) {
            notify('复盘索引缺少统计字段，文件可能不完整', 'error');
            return;
        }
        if (documentData.schema === 'blades-of-hex.match-log' && !Array.isArray(documentData.timeline)) {
            notify('完整日志缺少 timeline，文件可能不完整', 'error');
            return;
        }
        matchStatsPanel.open(documentData, {
            sourceLabel: documentData.schema === 'blades-of-hex.match-review'
                ? '导入轻量索引'
                : '导入完整日志'
        });
    } catch (error) {
        console.warn('[matchStats] 导入对局日志失败:', error);
        notify('无法读取 JSON，请确认文件内容完整且格式正确', 'error');
    } finally {
        lobbyImportMatchInput.value = '';
    }
});

// ==== 胜利界面退出 ----
document.getElementById('exitToLobbyBtn').addEventListener('click', () => {
    const vo = document.getElementById('victoryOverlay');
    vo.classList.remove('show');
    vo.style.opacity = '';
    vo.style.backgroundColor = '';
    document.body.style.pointerEvents = '';
    if (gameState.campaignId === 'iris-blood') {
        void returnToCampaignLobby();
        return;
    }
    const fromEditor = gameState.campaignId === '__editor__';
    if (gameState.campaignMode) _campaignController.stop();
    resetGameState();
    updateChatAvailability();
    document.getElementById('gameWrapper').style.display = 'none';
    document.getElementById('backToVictoryBtn').style.display = 'none';
    if (fromEditor) {
        // 编辑器测试 → 返回编辑器
        import('../campaign/editor/editor.js').then(m => m.reopenEditorAfterPlaytest());
    } else {
        const lobby = document.getElementById('lobbyOverlay');
        lobby.style.display = '';
        showHome();
    }
});

// ==== 查看完整棋局（遭遇战模式） ----
document.getElementById('viewFullBoardBtn').addEventListener('click', () => {
    const vo = document.getElementById('victoryOverlay');
    vo.classList.remove('show');
    gameState.skirmishFog = false;
    document.body.style.pointerEvents = '';
    document.getElementById('backToVictoryBtn').style.display = '';
    invalidateBoard();
});

// ==== 从完整棋局返回结算界面 ----
document.getElementById('backToVictoryBtn').addEventListener('click', () => {
    document.getElementById('backToVictoryBtn').style.display = 'none';
    gameState.skirmishFog = true;
    document.body.style.pointerEvents = 'none';
    const vo = document.getElementById('victoryOverlay');
    vo.classList.add('show');
    vo.style.opacity = '1';
    invalidateBoard();
});

// ==== 准备弹窗 =====================
const _preparationController = createPreparationController({
    beginCommanderPhase,
    beginPVECommanderPhase,
    beginTrainingCommanderPhase,
    prewarmCommanderFlag: _prewarmCommanderFlagPreview,
    showMultiplayerLobby,
    setStatus,
    switchLobbyView: _switchLobbyView
});
_preparationController.init();

// ==== 单人游戏二级菜单：染血的鸢尾花 / 标准对局 / 训练场 ====
function showSoloMenu() {
    _switchLobbyView('soloLobbyContent');
    connectionBar.classList.add('visible');
}
document.getElementById('soloGameBtn').addEventListener('click', showSoloMenu);
document.getElementById('soloBackBtn').addEventListener('click', () => showHome());

document.getElementById('campaignBtn').addEventListener('click', () => location.assign(irisLobbyUrl));

// ==== 战役编辑器（大厅第三入口；模块按需加载） ====
document.getElementById('editorBtn').addEventListener('click', async () => {
    let editor;
    try {
        editor = await import('../campaign/editor/editor.js');
    } catch (err) {
        console.error('[editor] 编辑器加载失败', err);
        setStatus('编辑器加载失败，请刷新后重试', true);
        return;
    }
    editor.initEditor({
        onPlaytest: (config) => startScenarioFromConfig(config),
        onBack: () => {
            document.getElementById('lobbyOverlay').style.display = '';
            showHome();
            _startHeroCarousel().catch(err => console.warn('[轮播] 恢复失败:', err));
        }
    });
    _stopHeroCarousel();
    document.getElementById('lobbyOverlay').style.display = 'none';
    editor.openEditor();
});


// ==== 多人游戏 → 直接连接服务器进大厅 ====



document.getElementById('multiplayerBtn').addEventListener('click', () => {
    if (isNetworkGame() || connectionDot.classList.contains('connected')) {
        registerNetworkCallbacks();
        showMultiplayerLobby();
        listRooms();
        return;
    }
    setConnectionState('connecting');
    registerNetworkCallbacks();
    connectToServer(serverWebSocketUrl()).then(() => {
        setConnectionState('connected');
        showMultiplayerLobby();
        listRooms();
    }).catch(err => {
        setConnectionState('disconnected');
        console.error('WebSocket 连接失败:', err);
        showHome(`连接失败：${err.message}（请确认服务器已启动）`);
    });
});

// ==== 大厅静音按钮 ====
const lobbyMuteBtn = document.getElementById('lobbyMuteBtn');

function _syncMuteBtn(muted) {
    lobbyMuteBtn.textContent = muted ? '🔇' : '🔊';
    lobbyMuteBtn.classList.toggle('muted', muted);
    lobbyMuteBtn.title = muted ? '解除全局静音' : '开启全局静音';
    lobbyMuteBtn.setAttribute('aria-pressed', String(muted));
}

on('audio:muteChanged', _syncMuteBtn);
_syncMuteBtn(!settings.soundEnabled);
lobbyMuteBtn.addEventListener('click', () => {
    setMuted(settings.soundEnabled);
    saveSettings();
});

// ==== 聊天系统状态变量（必须在 showHome() 前初始化，避免 TDZ 错误） =====
function beginTrainingMatch() {
    _stopHeroCarousel();
    document.getElementById('lobbyOverlay').style.display = 'none';
    _deploymentStarted = false;
    const commanderP1 = gameState.commanderP1;
    const commanderP2 = gameState.commanderP2;
    const commanderP1Secondary = gameState.commanderP1Secondary;
    const commanderP2Secondary = gameState.commanderP2Secondary;
    const commanderP3 = gameState.commanderP3;
    const commanderP3Secondary = gameState.commanderP3Secondary;
    const savedFog = gameState.skirmishFog;
    const savedDoubleCommanderMode = gameState.doubleCommanderMode;
    const savedFactionRuleMode = normalizeFactionRuleMode(gameState.factionRuleMode);
    const savedThreePlayer = gameState.isThreePlayer;
    const savedStandardMapId = gameState.standardMapId;
    const savedColors = { ...(gameState.factionColorSelections || {}) };
    const savedFlagEmojis = _savedFlagEmojisFromState();
    const savedFlagPresets = _savedFlagPresetsFromState();
    const savedFactionNames = _savedFactionNamesFromState();
    const savedOrder = [...(gameState.turnOrder || [])];
    const savedRolls = { ...(gameState.turnOrderRolls || {}) };
    const savedAssignments = { ...(gameState.roleAssignments || {}) };
    resetGameState();
    // 训练场统一为同设备本地热座：玩家操作所有席位演习，无 AI 接管（单/双将、双人/三人一致）。
    gameState.gameMode = 'training';
    gameState.isThreePlayer = savedThreePlayer;
    gameState.skirmishFog = savedFog;
    gameState.doubleCommanderMode = savedDoubleCommanderMode;
    gameState.factionRuleMode = savedFactionRuleMode;
    gameState.standardMapId = savedStandardMapId;
    configureSkirmishState({
        playerCount: savedThreePlayer ? 3 : 2,
        colors: savedColors,
        flagEmojis: savedFlagEmojis,
        flagPresets: savedFlagPresets,
        factionNames: savedFactionNames,
        controllers: savedThreePlayer
            ? { player1: 'human', player2: 'human', player3: 'human' }
            : { player1: 'human', player2: 'human' }
    });
    if (savedOrder.length) gameState.turnOrder = savedOrder;
    gameState.turnOrderRolls = savedRolls;
    if (Object.keys(savedAssignments).length) gameState.roleAssignments = savedAssignments;
    gameState.aiOpponentCamp = null;
    gameState.aiDifficulty = 1.0;
    gameState._trainingMode = true;
    gameState.commanderPhase = 'done';
    gameState.commanderP1 = commanderP1;
    gameState.commanderP2 = commanderP2;
    gameState.commanderP1Secondary = commanderP1Secondary;
    gameState.commanderP2Secondary = commanderP2Secondary;
    gameState.commanderP3 = commanderP3;
    gameState.commanderP3Secondary = commanderP3Secondary;
    gameState.commanderP1Confirmed = !!commanderP1;
    gameState.commanderP2Confirmed = !!commanderP2;
    gameState.commanderP1SecondaryConfirmed = !!commanderP1Secondary;
    gameState.commanderP2SecondaryConfirmed = !!commanderP2Secondary;
    gameState.commanderP3Confirmed = !!commanderP3;
    gameState.commanderP3SecondaryConfirmed = !!commanderP3Secondary;
    gameState.commanderP1Deployed = false;
    gameState.commanderP2Deployed = false;
    gameState.commanderP1SecondaryDeployed = false;
    gameState.commanderP2SecondaryDeployed = false;
    gameState.commanderP3Deployed = false;
    gameState.commanderP3SecondaryDeployed = false;
    applyTopbarLayout();
    // 准备遮罩仍覆盖时预先加载棋盘，移除遮罩后直接进入训练场。
    _deploymentStarted = true;
    loadCommanderFx(gameState).catch(err => console.warn('[commanderFx] 加载失败:', err));
    preloadPortraits();
    initMap();
    initInput();
	rebindGameEvents();
    initKeyboard();
    initSettingsPanel();
    setOnFogUpdated(updateCampEmblems);
    updateCampEmblems();
    _initCampFlagPreviews();
    updateChatAvailability();
    initEmblemChatClicks();
    const firstCamp = campFromKey(gameState.turnOrder?.[0], gameState) || campFromKey('player1', gameState);
    gameState.currentCamp = firstCamp;
    grantTurnStartIncome(firstCamp);
    updateUI();
    updateButtonColors();
    renderGame();
    const overlay = document.getElementById('commanderOverlay');
    overlay.classList.remove('show');
    document.getElementById('gameWrapper').style.display = '';
    startBattleBGM();
    playSound('turnEnd');
}

// ==== 固定剧本教程 ==========================================================
// 跳过选将与部署：仍沿用 PVE 的本地操作权限和胜利结算，但 AI 由教程脚本接管。

// ==== 单人战役：通用关卡启动（懒加载关卡内容 → 建图 → 交由通用控制器驱动）====
let _currentChronicleId = null;
let _currentScenarioId = null;

export async function startScenario(chronicleId, scenarioId) {
    const { getChronicle, loadScenario } = await import('../campaign/catalog.js');
    const chronicle = getChronicle(chronicleId);
    if (!chronicle || !isScenarioUnlocked(chronicle.scenarios, scenarioId, readProgress(chronicle.storageKey))) {
        return false;
    }
    const scenario = await loadScenario(chronicleId, scenarioId);
    if (!scenario) return false;
    if (chronicleId === 'iris-blood') preloadPortraits(scenario.portraits);
    const { ids: medals, borrowed } = chronicleId === 'iris-blood'
        ? (await import('../campaign/content/irisBlood/medals.js')).readIrisSortie(scenarioId)
        : { ids: [], borrowed: false };
    // Share the atlas artwork without loading the atlas or its SVGs for other modes.
    if (medals.length) (await import('../campaign/irisMedalArt.js')).mountIrisMedalArt();
    _currentChronicleId = chronicleId;
    _currentScenarioId = scenarioId;
    _playtestConfig = null;
    // Trial medals use the usual rules, but a trial cannot record a campaign clear.
    // Do not mutate the cached scenario: a later normal run must still be saveable.
    const reviewOnly = chronicle.scenarios.find(meta => meta.id === scenarioId)?.reviewOnly === true;
    _launchScenario(borrowed || reviewOnly ? { ...scenario, storageKey: '' } : scenario, medals, borrowed || reviewOnly);
    return true;
}

// 编辑器测试：配置直接包装为 scenario 启动，跳过选将与倒计时，不写通关进度。
async function startScenarioFromConfig(config) {
	let scenario;
	try {
		const { scenarioFromConfig } = await import('../campaign/runtime/scenarioFromConfig.js');
		// 保留编辑器当前快照，并用另一份副本编译运行时，避免运行时字段回写到下次试玩。
		_playtestConfig = structuredClone(config);
		scenario = scenarioFromConfig(structuredClone(_playtestConfig), { storageKey: '' });
	} catch (err) {
		console.error('[editor] 试玩关卡构建失败', err);
		return;
	}
	document.getElementById('editorOverlay').style.display = 'none';
	_launchScenario(scenario);
}

function returnToEditorFromPlaytest() {
	_campaignController.stop();
	resetGameState();
	_deploymentStarted = false;
	document.body.style.pointerEvents = '';
	stopBattleBGM();
	document.getElementById('gameWrapper').style.display = 'none';
	import('../campaign/editor/editor.js').then(m => m.reopenEditorAfterPlaytest());
}

function _launchScenario(scenario, medals = [], irisTrial = false) {
	_campaignController.stop();
	_stopHeroCarousel();
	_deploymentStarted = true;
	resetGameState();
	gameState.gameMode = 'pve';
	gameState.campaignMode = true;
	gameState.campaignId = _playtestConfig ? '__editor__' : _currentChronicleId;
	gameState.scenarioId = scenario.id;
	gameState._irisTrial = irisTrial;
	gameState.scenarioDisplayId = scenario.displayId || (scenario.id || '').toUpperCase();
	gameState.scenarioTitle = scenario.title || '';
	gameState.campaignPhase = scenario.initialStep;
		gameState._campaignIntro = scenario.intro || {};
	// tutorialMode 默认 false；需要锁定操作时在触发器 showStep 中设 lock: true。
	gameState.isThreePlayer = false;
	gameState.skirmishFog = false;
	gameState.doubleCommanderMode = false;
	// 配置关卡会在 buildBattlefield 中按阵营配置设置 AI 阵营；不在这里覆盖，
	// 否则自定义阵营和作者设定的回合顺序会被硬编码的 player2 破坏。
	gameState.aiOpponentCamp = null;
	gameState.aiDifficulty = scenario.aiDifficulty ?? 1.0;
	gameState.commanderPhase = 'done';

	_campaignController.loadScenarioRuntime(scenario);

	document.getElementById('networkIndicator').style.display = 'none';
	document.getElementById('lobbyOverlay').style.display = 'none';
	document.getElementById('gameWrapper').style.display = '';
	document.getElementById('backToVictoryBtn').style.display = 'none';
	document.body.style.pointerEvents = '';
	const victoryOverlay = document.getElementById('victoryOverlay');
	victoryOverlay.classList.remove('show');
	victoryOverlay.style.opacity = '';
	victoryOverlay.style.backgroundColor = '';
	dismissToast();
	applyTopbarLayout();
	fitCanvas();
	stopLobbyBGM();
	stopBattleBGM();

	// 在遮罩后预先加载棋盘，避免玩家点击后才看到空棋盘
	_resetBattlefieldPresentationCaches();
	gameState.rng.setState(scenario.seed);
	// 配置关卡自带棋盘（半径/城市/区划由配置决定），跳过标准建图。
	if (!scenario.buildsOwnBoard) initMap();
	scenario.buildBattlefield();
	if (gameState.campaignId === 'iris-blood') applyIrisOpeningMedals(gameState, medals);
	// 手写与配置战役都在战场完全构建后重建记录基线，避免把脚本布置误记成玩家行动。
	startMatchRecording(gameState);
	loadCommanderFx(gameState).catch(err => console.warn('[campaign] 将领特效加载失败:', err));
	initInput();
	rebindGameEvents();
	initKeyboard();
	initSettingsPanel();
	setOnFogUpdated(updateCampEmblems);
	updateCampEmblems();
	_initCampFlagPreviews();
	updateChatAvailability();
	initEmblemChatClicks();
	// 配置关卡：初始金币以配置为准，不叠加首回合收入（编辑器所见即所得）。
	if (!scenario.buildsOwnBoard) grantTurnStartIncome(gameState.currentCamp);
	updateUI();
	updateButtonColors();
	renderGame();

	_campaignController.start(() => {
		startBattleBGM(scenario.battleBgm);
		playSound('turnEnd');
	});
}
// 初始化大厅：设置 _activeLobbyView、注册 BGM 交互监听、同步静音按钮
// 延迟到连接完成后执行，避免连接完成前闪出主页
// showHome();  // 移至 connectToServer 完成后

// ==== 将领选择流程 =====================
let _commanderPending = null;
let _commanderTransitioning = false; // 防止移动端双击重复触发

const _commanderSlots = {
    player1: { primary: 'commanderP1', secondary: 'commanderP1Secondary', primaryConfirmed: 'commanderP1Confirmed', secondaryConfirmed: 'commanderP1SecondaryConfirmed' },
    player2: { primary: 'commanderP2', secondary: 'commanderP2Secondary', primaryConfirmed: 'commanderP2Confirmed', secondaryConfirmed: 'commanderP2SecondaryConfirmed' },
    player3: { primary: 'commanderP3', secondary: 'commanderP3Secondary', primaryConfirmed: 'commanderP3Confirmed', secondaryConfirmed: 'commanderP3SecondaryConfirmed' }
};

function _isCommanderSelectionComplete(forPlayer) {
    const slots = _commanderSlots[forPlayer];
    return !!(gameState[slots.primary] && (!gameState.doubleCommanderMode || gameState[slots.secondary]));
}

function _selectCommander(forPlayer, commanderId) {
    const slots = _commanderSlots[forPlayer];
    if (!gameState[slots.primary]) {
        gameState[slots.primary] = commanderId;
        gameState[slots.primaryConfirmed] = !gameState.doubleCommanderMode;
        return { selectionNumber: 1, complete: !gameState.doubleCommanderMode };
    }
    if (gameState.doubleCommanderMode && !gameState[slots.secondary] && gameState[slots.primary] !== commanderId) {
        gameState[slots.secondary] = commanderId;
        gameState[slots.primaryConfirmed] = true;
        gameState[slots.secondaryConfirmed] = true;
        return { selectionNumber: 2, complete: true };
    }
    return { selectionNumber: 0, complete: _isCommanderSelectionComplete(forPlayer) };
}

function beginCommanderPhase() {
    _stopHeroCarousel();
    document.getElementById('lobbyOverlay').style.display = 'none';
    _deploymentStarted = false;
    const savedMode = gameState.gameMode;
    const savedFog = gameState.skirmishFog;
    const savedDoubleCommanderMode = gameState.doubleCommanderMode;
    const savedFactionRuleMode = normalizeFactionRuleMode(gameState.factionRuleMode);
    const savedThreePlayer = gameState.isThreePlayer;
    const savedStandardMapId = gameState.standardMapId;
    resetGameState();
    gameState.gameMode = savedMode;
    gameState.skirmishFog = savedFog;
    gameState.doubleCommanderMode = savedDoubleCommanderMode;
    gameState.factionRuleMode = savedFactionRuleMode;
    gameState.standardMapId = savedStandardMapId;
    configureSkirmishState({
        playerCount: savedThreePlayer ? 3 : 2,
        controllers: { player1: 'human', player2: 'human', player3: 'human' }
    });
    _applySavedFlagCustomizations(savedThreePlayer ? ['player1', 'player2', 'player3'] : ['player1', 'player2']);
    _applyFactionRuleDefaults({ randomizeAi: false });
    _commanderTransitioning = false;
    const pool = shuffleAndSplitPool(savedThreePlayer, savedDoubleCommanderMode ? COMMANDER_DRAFT.dualCandidatesPerPlayer : COMMANDER_DRAFT.candidatesPerPlayer, gameState.rng);
    gameState.commanderPoolP1 = pool.p1;
    gameState.commanderPoolP2 = pool.p2;
    if (savedThreePlayer) gameState.commanderPoolP3 = pool.p3 || [];
    gameState.commanderPhase = 'selection';
    _showCommanderSelection('player1');
}

// 训练场选将：玩家为所有席位自选将领（自选面板，无 AI 接管）。
function beginTrainingCommanderPhase(humanRole) {
    _stopHeroCarousel();
    document.getElementById('lobbyOverlay').style.display = 'none';
    _deploymentStarted = false;
    const savedFog = gameState.skirmishFog;
    const savedDoubleCommanderMode = gameState.doubleCommanderMode;
    const savedFactionRuleMode = normalizeFactionRuleMode(gameState.factionRuleMode);
    const savedThreePlayer = gameState.isThreePlayer;
    const savedDiff = gameState.aiDifficulty;
    const savedStandardMapId = gameState.standardMapId;
    resetGameState();
    gameState.gameMode = 'training';
    gameState.isThreePlayer = savedThreePlayer;
    gameState.skirmishFog = savedFog;
    gameState.doubleCommanderMode = savedDoubleCommanderMode;
    gameState.factionRuleMode = savedFactionRuleMode;
    gameState.aiDifficulty = savedDiff;
    gameState.standardMapId = savedStandardMapId;
    configureSkirmishState({
        playerCount: savedThreePlayer ? 3 : 2,
        controllers: savedThreePlayer
            ? { player1: 'human', player2: 'human', player3: 'human' }
            : { player1: 'human', player2: 'human' }
    });
    _applySavedFlagCustomizations(savedThreePlayer ? ['player1', 'player2', 'player3'] : ['player1', 'player2']);
    _applyFactionRuleDefaults({ randomizeAi: false });
    // 训练场恒为本地热座演习：玩家为所有席位自选将领，无 AI 接管。
    gameState.aiOpponentCamp = null;
    gameState._trainingMode = true;
    _commanderTransitioning = false;
    // 训练场无论单/双将、双人/三人，一律使用自选将领面板（展示全部将领，玩家为每个席位挑选）。
    const allKeys = Object.keys(COMMANDER_CONFIG);
    gameState.commanderPoolP1 = allKeys;
    gameState.commanderPoolP2 = [];
    gameState.commanderPhase = 'selection';
    _pveHumanRole = 'player1';
    _showTrainingCommanderSelection('player1');
}

function beginPVECommanderPhase(humanRole) {
    _stopHeroCarousel();
    document.getElementById('lobbyOverlay').style.display = 'none';
    // 再来一局时不能让上一局的画布继续作为“已开局”信号留在选将层下方。
    document.getElementById('gameWrapper').style.display = 'none';
    _deploymentStarted = false;
    const savedFog = gameState.skirmishFog;
    const savedDoubleCommanderMode = gameState.doubleCommanderMode;
    const savedFactionRuleMode = normalizeFactionRuleMode(gameState.factionRuleMode);
    const savedDiff = gameState.aiDifficulty;
    const savedStandardMapId = gameState.standardMapId;
    resetGameState();
    // 保持 PVE 模式状态（resetGameState 会清掉，重新设置）
    gameState.gameMode = 'pve';
    gameState.skirmishFog = savedFog;
    gameState.doubleCommanderMode = savedDoubleCommanderMode;
    gameState.factionRuleMode = savedFactionRuleMode;
    gameState.aiDifficulty = savedDiff;
    gameState.standardMapId = savedStandardMapId;
    configureSkirmishState({ playerCount: 2, controllers: { player1: 'human', player2: 'ai' } });
    _applySavedFlagCustomizations(['player1']);
    _applyFactionRuleDefaults({ randomizeAi: true, includeAi: false });
    gameState.aiOpponentCamp = campFromKey('player2', gameState);
    _commanderTransitioning = false;
    const pool = shuffleAndSplitPool(false, savedDoubleCommanderMode ? COMMANDER_DRAFT.dualCandidatesPerPlayer : COMMANDER_DRAFT.candidatesPerPlayer, gameState.rng);
    gameState.commanderPoolP1 = pool.p1;
    gameState.commanderPoolP2 = pool.p2;
    gameState.commanderPhase = 'selection';

    // 玩家身份固定为第一席位；阵营色与先后手分别在选将页和掷骰阶段决定。
    _pveHumanRole = 'player1';
    _showCommanderSelection('player1');
}

let _pveHumanRole = null;

function _pickAiCommanders(forPlayer) {
    const pool = _forPlayerPool(forPlayer);
    const options = { rng: gameState.rng, preferSynergy: isFactionSynergyRuleActive(gameState) };
    const picks = gameState.doubleCommanderMode
        ? selectCommanderPair(pool, options)
        : [selectCommander(pool, options)];
    for (const commanderId of picks) {
        if (commanderId) _selectCommander(forPlayer, commanderId);
    }
}

function _forPlayerCampName(forPlayer) {
    const faction = gameState.factions?.[forPlayer] || campFromKey(forPlayer, gameState);
    const colors = getFlagColors(faction?.colorId || faction?.color);
    return { name: faction?.name || forPlayer, color: colors.main, faction };
}

let _commanderFlagPreview = null;
let _commanderFlagAnimationStarted = false;
let _commanderFlagPreviewPending = false;
let _commanderHeaderFactionKey = 'player1';

function _prewarmCommanderFlagPreview() {
    if (_commanderFlagPreview) return;
    let attempts = 0;
    const warmWhenIdle = deadline => {
        if (_commanderFlagPreview || _commanderFlagPreviewPending || _activeLobbyView !== 'prepContent'
            || lobbyOverlay.style.display === 'none') return;
        if (deadline.timeRemaining() >= 8) {
            _ensureCommanderFlagPreview();
        } else if (++attempts < 3) {
            requestAnimationFrame(() => window.requestIdleCallback(warmWhenIdle));
        }
    };
    window.requestIdleCallback?.(warmWhenIdle);
}

function _ensureCommanderFlagPreview() {
    if (_commanderFlagPreview) return _commanderFlagPreview;
    const canvas = document.getElementById('commanderFlagCanvas');
    try {
        _commanderFlagPreview = createFlagPreview(canvas);
        if (!_commanderFlagAnimationStarted) {
            _commanderFlagAnimationStarted = true;
            const overlay = document.getElementById('commanderOverlay');
            const still = document.getElementById('commanderFlagStill');
            const animate = now => {
                if (overlay.classList.contains('show')) {
                    const ready = _commanderFlagPreview.render(now);
                    const hideStill = ready || !still.hasAttribute('src');
                    if (still.hidden !== hideStill) still.hidden = hideStill;
                }
                requestAnimationFrame(animate);
            };
            requestAnimationFrame(animate);
        }
    } catch (error) {
        console.warn('[commander] WebGL2 旗帜预览不可用:', error);
    }
    return _commanderFlagPreview;
}

function _setCommanderFlag(faction) {
    const still = document.getElementById('commanderFlagStill');
    const url = faction?.flagUrl;
    if (still.getAttribute('src') !== (url || null)) {
        if (url) still.src = url;
        else still.removeAttribute('src');
        still.hidden = !url;
    }
    if (_commanderFlagPreview) {
        _commanderFlagPreview.setFaction(faction);
        return;
    }
    if (_commanderFlagPreviewPending) return;
    _commanderFlagPreviewPending = true;
    // Allow the selection overlay to paint before a cold WebGL context is created.
    requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(() => {
        _commanderFlagPreviewPending = false;
        if (document.getElementById('commanderOverlay').classList.contains('show')) {
            _ensureCommanderFlagPreview()?.setFaction(gameState.factions?.[_commanderHeaderFactionKey]);
        }
    }, 0)));
}

// ── 顶部阵营信息卡旗帜预览 ──────────────────────────────

let _campFlagPreviews = { p1: null, p2: null, p3: null };
let _campFlagAnimationStarted = false;

function _initCampFlagPreviews() {
    const sync = () => {
        _updateCampFlagPreviews();
        _syncCampFlagVisibility();
    };
    setOnUIUpdate(sync);
    sync();
}

function _ensureCampFlagPreviews() {
    const canvasIds = { p1: 'campFlagPreview1', p2: 'campFlagPreview2', p3: 'campFlagPreview3' };
    let anyNew = false;
    for (const [key, id] of Object.entries(canvasIds)) {
        if (_campFlagPreviews[key]) continue;
        const canvas = document.getElementById(id);
        if (!canvas) continue;
        try {
            _campFlagPreviews[key] = createFlagPreview(canvas, { fitCard: true });
            anyNew = true;
        } catch (error) {
            console.warn(`[campFlag] WebGL2 旗帜预览不可用 (${key}):`, error);
        }
    }
    if (anyNew && !_campFlagAnimationStarted) {
        _campFlagAnimationStarted = true;
    }
}

function _updateCampFlagPreviews() {
    if (!gameState) return;
    _ensureCampFlagPreviews();
    // 标准模式：player1/p2/p3 对应三张阵营卡
    // 战役模式：本地阵营数据映射到 campCard1（右卡替换为战役信息栏）
    const localKey = getViewingCampKey(gameState);
    const campKeys = gameState.campaignMode
        ? [[localKey, 'p1']]
        : [['player1', 'p1'], ['player2', 'p2'], ['player3', 'p3']];
    for (const [gameKey, previewKey] of campKeys) {
        const preview = _campFlagPreviews[previewKey];
        if (!preview) continue;
        const faction = campFromKey(gameKey, gameState);
        if (faction) preview.setFaction(faction);
    }
}

function _renderCampFlagPreviews(now) {
    for (const preview of Object.values(_campFlagPreviews)) {
        if (preview) preview.render(now);
    }
}

function _syncCampFlagVisibility() {
    const cards = [
        { cardId: 'campCard1', gameKey: 'player1' },
        { cardId: 'campCard2', gameKey: 'player2' },
        { cardId: 'campCard3', gameKey: 'player3' },
    ];
    for (const { cardId, gameKey } of cards) {
        const card = document.getElementById(cardId);
        const canvas = card?.querySelector('.camp-flag-preview');
        if (!canvas) continue;
        // 战役模式：campCard1 展示本地阵营旗帜，其余隐藏；
        // 标准对局（本地/联机/遭遇战/训练）：全部展示
        if (gameState.campaignMode) {
            canvas.style.display = cardId === 'campCard1' ? '' : 'none';
        } else {
            canvas.style.display = '';
        }
    }
}

function _canShowCampFlagCards() {
    if (!gameState) return false;
    const overlay = document.getElementById('commanderOverlay');
    if (overlay?.classList.contains('show')) return false;  // 选将界面由 commanderFlagCanvas 展示
    // 游戏进行中且地图已初始化
    return !!gameState.currentCamp;
}

function _canChooseFactionColor(forPlayer, locked = false) {
    if (locked || _isCommanderSelectionComplete(forPlayer)) return false;
    if (isNetworkGame()) {
        // 出生席位随机分配后按阵营键比较：本人扮演 roleAssignments[myRole] 对应的阵营
        const myRole = getMyRole();
        const myCampKey = myRole ? (gameState.roleAssignments?.[myRole] || myRole) : null;
        return !!myCampKey && myCampKey === forPlayer;
    }
    if (gameState.gameMode === 'pve') return _pveHumanRole === forPlayer;
    return true;
}

function _renderFactionColorPicker(forPlayer, locked = false) {
    const picker = document.getElementById('commanderFlagOptions');
    const logo = document.getElementById('commanderLogo');
    const canChoose = _canChooseFactionColor(forPlayer, locked);
    const faction = gameState.factions?.[forPlayer];
    const cultureMode = isCultureSystemEnabled(gameState);
    const synergyMode = isFactionSynergyRuleActive(gameState);
    const occupied = new Set(Object.entries(gameState.factionColorSelections || {})
        .filter(([key]) => {
            const other = gameState.factions?.[key];
            if (key === forPlayer || !other || other.active === false || other.controller === 'ai') return false;
            if (isNetworkGame()) return true;
            const slots = _commanderSlots[key];
            return !!other.flagPreset || (slots ? gameState[slots.primaryConfirmed] === true : false);
        })
        .map(([, colorId]) => colorId));
    picker.innerHTML = '';
    const makeSection = (label, kind) => {
        const section = document.createElement('div');
        section.className = 'commander-picker-section';
        const heading = document.createElement('div');
        heading.className = 'commander-picker-label';
        heading.textContent = label;
        const options = document.createElement('div');
        options.className = `commander-picker-options ${kind}`;
        section.append(heading, options);
        picker.appendChild(section);
        return options;
    };
    const colorOptions = cultureMode ? null : makeSection('旗帜颜色', 'colors');
    if (colorOptions) for (const entry of FACTION_PALETTE.filter(item => PLAYER_FACTION_COLOR_KEYS.includes(item.id))) {
        const swatch = document.createElement('button');
        swatch.type = 'button';
        swatch.className = 'commander-color-swatch';
        swatch.dataset.colorId = entry.id;
        swatch.setAttribute('aria-label', `${entry.label}色阵营`);
        swatch.title = `${entry.label}色阵营`;
        swatch.style.background = `linear-gradient(135deg, ${entry.flag.light}, ${entry.flag.main} 52%, ${entry.flag.dark})`;
        swatch.classList.toggle('selected', gameState.factions?.[forPlayer]?.colorId === entry.id);
        swatch.disabled = !canChoose || !!faction?.flagPreset || occupied.has(entry.id);
        swatch.addEventListener('click', event => {
            event.stopPropagation();
            if (!setPlayerFactionColor(gameState, forPlayer, entry.id)) return;
            gameState.factionColorSelections[forPlayer] = entry.id;
            if (gameState.gameMode === 'pve') _assignAutomaticFactionColors();
            _saveFlagCustomization(forPlayer, isNetworkGame() ? getMyRole() : forPlayer);
            if (isNetworkGame()) sendMessage({ type: 'factionColor', colorId: entry.id });
            _configureCommanderFactionHeader(forPlayer, { locked, keepPickerOpen: true });
        });
        colorOptions.appendChild(swatch);
    }
    const emojiOptions = cultureMode ? null : makeSection('旗面徽记', 'emojis');
    if (emojiOptions) for (const entry of STANDARD_FLAG_EMOJIS) {
        const emojiButton = document.createElement('button');
        emojiButton.type = 'button';
        emojiButton.className = 'commander-emoji-option';
        emojiButton.dataset.emoji = entry.emoji;
        emojiButton.textContent = entry.emoji;
        emojiButton.setAttribute('aria-label', `旗面徽记：${entry.label}`);
        emojiButton.title = entry.label;
        const selected = !faction?.flagPreset && faction?.flagEmoji === entry.emoji;
        emojiButton.classList.toggle('selected', selected);
        emojiButton.setAttribute('aria-pressed', String(selected));
        emojiButton.disabled = !canChoose;
        emojiButton.addEventListener('click', event => {
            event.stopPropagation();
            const wasReservedColor = !isPlayerFactionColor(faction?.colorId);
            if (!setPlayerFactionFlagEmoji(gameState, forPlayer, entry.emoji)) return;
            if (wasReservedColor) setPlayerFactionColor(gameState, forPlayer, PLAYER_FACTION_COLOR_KEYS.find(color => !occupied.has(color)));
            gameState.factionColorSelections[forPlayer] = faction.colorId;
            if (gameState.gameMode === 'pve') _assignAutomaticFactionColors();
            _saveFlagCustomization(forPlayer, isNetworkGame() ? getMyRole() : forPlayer);
            if (isNetworkGame()) sendMessage({
                type: 'factionColor', flagEmoji: entry.emoji, colorId: wasReservedColor ? faction.colorId : undefined
            });
            _configureCommanderFactionHeader(forPlayer, { locked, keepPickerOpen: true });
        });
        emojiOptions.appendChild(emojiButton);
    }
    const presetOptions = synergyMode ? null : makeSection('预设旗帜', 'presets');
    if (presetOptions) for (const [preset, label] of Object.entries(FLAG_PRESETS)) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'commander-preset-option';
        button.dataset.preset = preset;
        button.setAttribute('aria-label', label);
        button.title = label;
        const selected = faction?.flagPreset === preset;
        button.classList.toggle('selected', selected);
        button.setAttribute('aria-pressed', String(selected));
        button.disabled = !canChoose || occupied.has(getFlagPresetColor(preset));
        const image = document.createElement('img');
        image.src = preset;
        image.alt = '';
        button.appendChild(image);
        button.addEventListener('click', event => {
            event.stopPropagation();
            if (!setPlayerFactionFlagPreset(gameState, forPlayer, preset)) return;
            gameState.factionColorSelections[forPlayer] = faction.colorId;
            if (gameState.gameMode === 'pve') _assignAutomaticFactionColors();
            _saveFlagCustomization(forPlayer, isNetworkGame() ? getMyRole() : forPlayer);
            if (isNetworkGame()) sendMessage({ type: 'factionColor', flagPreset: preset });
            _configureCommanderFactionHeader(forPlayer, { locked, keepPickerOpen: true });
        });
        presetOptions.appendChild(button);
    }
    logo.disabled = !canChoose;
}

function _configureCommanderFactionHeader(forPlayer, { locked = false, nameOverride = null, keepPickerOpen = false } = {}) {
    _commanderHeaderFactionKey = forPlayer;
    const ci = _forPlayerCampName(forPlayer);
    const campName = document.getElementById('commanderCampName');
    const logo = document.getElementById('commanderLogo');
    const picker = document.getElementById('commanderColorPicker');
    const nameInput = document.getElementById('commanderFactionNameInput');
    campName.textContent = nameOverride || ci.name;
    campName.translate = !!nameOverride || !ci.faction?.customName;
    campName.style.color = ci.color;
    logo.style.setProperty('--camp-color', ci.color);
    _setCommanderFlag(ci.faction);
    picker.classList.toggle('open', keepPickerOpen);
    logo.setAttribute('aria-expanded', String(keepPickerOpen));
    nameInput.disabled = isCultureSystemEnabled(gameState) || !_canChooseFactionColor(forPlayer, locked);
    nameInput.value = isCultureSystemEnabled(gameState) ? '' : (ci.faction?.customName || '');
    nameInput.placeholder = getStandardFactionName(forPlayer, '', ci.faction?.flagPreset);
    const limitName = () => {
        const characters = factionNameCharacters(nameInput.value);
        if (characters.length > MAX_FACTION_NAME_LENGTH) {
            nameInput.value = characters.slice(0, MAX_FACTION_NAME_LENGTH).join('');
        }
    };
    nameInput.oninput = event => { if (!event.isComposing) limitName(); };
    nameInput.oncompositionend = limitName;
    nameInput.onkeydown = event => {
        if (event.key !== 'Enter' || event.isComposing) return;
        event.preventDefault();
        nameInput.blur();
    };
    nameInput.onchange = () => {
        limitName();
        const previousName = ci.faction?.customName || '';
        if (!setPlayerFactionName(gameState, forPlayer, nameInput.value)) {
            nameInput.value = previousName;
            return;
        }
        nameInput.value = ci.faction.customName;
        campName.textContent = nameOverride || ci.faction.name;
        campName.translate = !!nameOverride || !ci.faction.customName;
        if (ci.faction.customName === previousName) return;
        _saveFlagCustomization(forPlayer, isNetworkGame() ? getMyRole() : forPlayer);
        if (isNetworkGame()) sendMessage({ type: 'factionColor', factionName: ci.faction.customName });
    };
    logo.onclick = () => {
        if (logo.disabled) return;
        const open = !picker.classList.contains('open');
        picker.classList.toggle('open', open);
        logo.setAttribute('aria-expanded', String(open));
    };
    picker.onkeydown = event => {
        if (event.key !== 'Escape' || event.isComposing) return;
        event.preventDefault();
        event.stopPropagation();
        logo.focus();
        picker.classList.remove('open');
        logo.setAttribute('aria-expanded', 'false');
    };
    _renderFactionColorPicker(forPlayer, locked);
}

function _assignAutomaticFactionColors() {
    if (gameState.gameMode === 'pve' && !isCultureSystemEnabled(gameState) && !gameState.factions.player2?.flagPreset) {
        const colors = assignAiFactionColors({
            player1: gameState.factions.player1.colorId,
            player2: gameState.factions.player2.colorId
        }, ['player2']);
        setPlayerFactionColor(gameState, 'player2', colors.player2);
        gameState.factionColorSelections.player2 = colors.player2;
    }
    const used = new Set(Object.values(gameState.factions || {})
        .filter(faction => faction.active !== false && faction.flagPreset)
        .map(faction => faction.colorId));
    for (const key of ['player1', 'player2', 'player3']) {
        const faction = gameState.factions?.[key];
        if (!faction || faction.active === false) continue;
        if (faction.flagPreset) {
            gameState.factionColorSelections[key] = faction.colorId;
            continue;
        }
        let colorId = faction.colorId;
        if (used.has(colorId)) colorId = FACTION_PALETTE.find(entry => PLAYER_FACTION_COLOR_KEYS.includes(entry.id) && !used.has(entry.id))?.id || colorId;
        setPlayerFactionColor(gameState, key, colorId);
        gameState.factionColorSelections[key] = colorId;
        used.add(colorId);
    }
}
function _forPlayerPool(forPlayer) {
    if (forPlayer === 'player1') return gameState.commanderPoolP1;
    if (forPlayer === 'player2') return gameState.commanderPoolP2;
    return gameState.commanderPoolP3;
}

function beginNetworkCommanderFlow(role) {
    document.getElementById('lobbyOverlay').style.display = 'none';
    _deploymentStarted = false;
    _networkRevealQueued = false;
    const wasThreePlayer = gameState.isThreePlayer;
    const wasSkirmish = gameState.skirmishFog;
    const wasDoubleCommanderMode = gameState.doubleCommanderMode;
    const wasFactionRuleMode = normalizeFactionRuleMode(gameState.factionRuleMode);
    const wasMode = gameState.gameMode;
    const wasColors = { ...(gameState.factionColorSelections || {}) };
    const wasFlagEmojis = _savedFlagEmojisFromState();
    const wasFlagPresets = _savedFlagPresetsFromState();
    const wasFactionNames = _savedFactionNamesFromState();
    const wasOrder = [...(gameState.turnOrder || [])];
    const wasRolls = { ...(gameState.turnOrderRolls || {}) };
    const wasAssignments = { ...(gameState.roleAssignments || {}) };
    const wasStandardMapId = gameState.standardMapId;
    resetGameState();
    gameState.isThreePlayer = wasThreePlayer;
    gameState.skirmishFog = wasSkirmish;
    gameState.doubleCommanderMode = wasDoubleCommanderMode;
    gameState.factionRuleMode = wasFactionRuleMode;
    gameState.gameMode = wasMode;
    gameState.standardMapId = wasStandardMapId;
    // 真人席位必须显式 'human'；AI 占位席位（房主在等待室添加）置为 'ai'。
    // 缺省 controllers 会把 player2/player3 置为 'ai'，导致这些阵营的单位在任一模拟端
    // 升阶时被 AI 逻辑自动选择专精并随快照污染全场。
    configureSkirmishState({
        playerCount: wasThreePlayer ? 3 : 2,
        colors: wasColors,
        flagEmojis: wasFlagEmojis,
        flagPresets: wasFlagPresets,
        factionNames: wasFactionNames,
        controllers: _networkControllers()
    });
    _applyNetworkAiDifficulty();
    if (wasOrder.length) gameState.turnOrder = wasOrder;
    gameState.turnOrderRolls = wasRolls;
    if (Object.keys(wasAssignments).length) gameState.roleAssignments = wasAssignments;
    _commanderTransitioning = false;
    gameState.commanderPhase = 'selection';

    const myRole = getMyRole();
    // 选将席位按阵营键：出生席位随机分配后，本人扮演 roleAssignments[myRole] 对应的阵营
    const myCampKey = gameState.roleAssignments?.[myRole] || myRole;
    if (myRole === 'player1') {
        const is3P = gameState.isThreePlayer;
        const matchSeed = getMatchSeed();
        if (matchSeed !== null) gameState.rng.setState(matchSeed);
        const pool = shuffleAndSplitPool(is3P, wasDoubleCommanderMode ? COMMANDER_DRAFT.dualCandidatesPerPlayer : COMMANDER_DRAFT.candidatesPerPlayer, gameState.rng);
        gameState.commanderPoolP1 = pool.p1;
        gameState.commanderPoolP2 = pool.p2;
        if (is3P) gameState.commanderPoolP3 = pool.p3 || [];
        // AI 占位席位（阵营键）：房主代为选将并确认（双将模式自动选两名），随 commanderSync 扩散到各端
        for (const aiCampKey of Object.keys(_networkAiSeats)) _pickAiCommanders(aiCampKey);
        // 三个席位的选将都必须如实广播（含 P1）：AI 恰好分到 P1 阵营时，
        // 写死 null/false 会让其他端永远等不到该席确认，开局卡死
        syncCommanderState(
            pool.p1, pool.p2, gameState.commanderP1, gameState.commanderP2, gameState.commanderP1Confirmed, gameState.commanderP2Confirmed, false, false, 'selection',
            null, null,
            pool.p3 || [], gameState.commanderP3, gameState.commanderP3Confirmed, false, null
        );
        _showCommanderSelection(myCampKey);
    } else {
        _waitForNetworkPool(myCampKey);
    }
}

function _waitForNetworkPool(forPlayer) {
    const pool = _forPlayerPool(forPlayer);
    if (pool && pool.length > 0) {
        _showCommanderSelection(forPlayer);
    } else {
        setTimeout(() => _waitForNetworkPool(forPlayer), 200);
    }
}

function _showCommanderWaiting(forPlayer) {
    const overlay = document.getElementById('commanderOverlay');
    const cardsDiv = document.getElementById('commanderCards');
    const subtitle = document.getElementById('commanderSubtitle');

    _commanderPending = null;
    _configureCommanderFactionHeader(forPlayer, { locked: true });
    subtitle.textContent = 'AI 正在选择将领...';
    subtitle.style.color = '#aaa';
    cardsDiv.querySelectorAll('.commander-card').forEach(c => c.remove());
    const deckEl = document.getElementById('commanderDeck');
    if (deckEl) { deckEl.style.display = 'none'; gsap.set(deckEl, { clearProps: 'transform,opacity' }); }
    overlay.classList.add('show');
}

function _buildSkillHTML(cfg) {
    if (cfg.skills && cfg.skills.length) {
        return cfg.skills.map(s => {
            const typeTag = s.type === 'active'
                ? '<span class="cmdr-skill-type cmdr-skill-active">主动</span>'
                : '<span class="cmdr-skill-type cmdr-skill-passive">被动</span>';
            return `<div class="cmdr-skill-block">` +
                `<div class="cmdr-detail-skill">${typeTag}【${s.name}】</div>` +
                `<div class="cmdr-detail-desc">${(s.desc || '暂无技能说明').replace(/\n/g, '<br>')}</div>` +
            `</div>`;
        }).join('');
    }
    const isActive = !!cfg.activeSkill;
    const typeTag = isActive
        ? '<span class="cmdr-skill-type cmdr-skill-active">主动</span>'
        : '<span class="cmdr-skill-type cmdr-skill-passive">被动</span>';
    const name = cfg.skill || cfg.activeSkill?.name || '技能';
    const desc = cfg.tooltipDesc || cfg.desc || cfg.activeSkill?.desc || '暂无技能说明';
    return `<div class="cmdr-skill-block">` +
        `<div class="cmdr-detail-skill">${typeTag}【${name}】</div>` +
        `<div class="cmdr-detail-desc">${desc.replace(/\n/g, '<br>')}</div>` +
    `</div>`;
}

function _buildFactionSynergyCardMarker(commanderId) {
    const synergy = getCommanderFactionSynergy(commanderId);
    if (!synergy) return '';
    const marker = synergy.marker;
    const markerStyle = [
        `--synergy-marker-color:${marker.color}`,
        `--synergy-marker-border:${marker.borderColor}`,
        `--synergy-marker-background:${marker.background}`,
        `--synergy-marker-glow:${marker.glowColor}`
    ].join(';');
    return `<span class="cmdr-faction-synergy-marker" data-faction-synergy="${synergy.id}" `
        + `aria-label="${marker.label}" style="${markerStyle}">${marker.symbol}</span>`;
}

function _showTrainingCommanderSelection(forPlayer) {
    const overlay = document.getElementById('commanderOverlay');
    const cardsDiv = document.getElementById('commanderCards');
    const subtitle = document.getElementById('commanderSubtitle');
    const deckEl = document.getElementById('commanderDeck');
    const pool = Object.keys(COMMANDER_CONFIG);

    _commanderPending = null;
    const _trainRerollBtn = document.getElementById('commanderRerollBtn');
    if (_trainRerollBtn) _trainRerollBtn.classList.remove('visible');
    _configureCommanderFactionHeader(forPlayer, { nameOverride: '训练场' });
    subtitle.textContent = '点击将领预选，再次点击确认';
    subtitle.style.color = '#888';
    subtitle.style.opacity = '0';
    cardsDiv.querySelectorAll('.commander-card').forEach(c => c.remove());

    const cardDatas = [];
    for (const key of pool) {
        const cfg = COMMANDER_CONFIG[key];
        const bonusParts = [];
        if (cfg.hpBonusPct)  bonusParts.push(`生命值 +${Math.round(cfg.hpBonusPct * 100)}%`);
        if (cfg.atkBonusPct) bonusParts.push(`攻击力 +${Math.round(cfg.atkBonusPct * 100)}%`);
        if (cfg.defBonus) bonusParts.push(`防御力 +${cfg.defBonus}%`);
        if (cfg.spdBonus) bonusParts.push(`行动力 +${cfg.spdBonus}`);

        const card = document.createElement('div');
        card.className = 'commander-card animating';
        card.id = `cmd-card-${key}`;
        card.innerHTML =
            `<div class="commander-card-inner">` +
                `<div class="cmdr-reveal-back"></div>` +
                `<div class="cmdr-persistent" style="display:none">` +
                    `<div class="cmdr-face-portrait">` +
                        `<img src="img/commander/${cfg.name}.webp" class="cmdr-portrait-full" />` +
                        _buildFactionSynergyCardMarker(key) +
                        `<div class="cmdr-portrait-label">${cfg.name}</div>` +
                    `</div>` +
                    `<div class="cmdr-face-details">` +
                        `<div class="cmdr-detail-name">${cfg.name}</div>` +
                        (bonusParts.length ? `<div class="cmdr-detail-bonus">${bonusParts.join(' · ')}</div>` : '') +
                        _buildSkillHTML(cfg) +
                    `</div>` +
                `</div>` +
            `</div>`;
        card.dataset.key = key;
        card._bound = false;
        cardDatas.push({ el: card, key });
        cardsDiv.appendChild(card);
    }

    // 显示牌堆
    if (deckEl) {
        deckEl.style.display = "block";
        deckEl.style.opacity = "0";
        deckEl.style.transform = "translate(-50%, -50%) scale(0.8)";
    }
    overlay.classList.add("show");
    // 训练场选将面板加宽
    document.querySelector('.commander-panel')?.classList.add('commander-panel-training');
    const CARD_W = 180, CARD_H = 260;
    const CARDS_PER_ROW = 6;
    requestAnimationFrame(() => {
        const containerW = cardsDiv.clientWidth;
        const containerH = Math.max(cardsDiv.clientHeight, CARD_H);
        const totalSlots = cardDatas.length;
        const gap = 12;
        const rows = Math.ceil(totalSlots / CARDS_PER_ROW);
        const cols = Math.min(totalSlots, CARDS_PER_ROW);
        const totalW = cols * CARD_W + (cols - 1) * gap;
        const totalH = rows * CARD_H + (rows - 1) * gap;
        const startX = (containerW - totalW) / 2;
        const startY = (containerH - totalH) / 2;
        const tl = gsap.timeline();
        const dealDuration = 0.4;
        const dealStagger = 0.06;
        cardDatas.forEach(({ el }, i) => {
            const row = Math.floor(i / CARDS_PER_ROW);
            const col = i % CARDS_PER_ROW;
            const x = startX + col * (CARD_W + gap);
            const y = startY + row * (CARD_H + gap);
            gsap.set(el, { x, y, opacity: 0, scale: 0.6 });
            tl.to(el, { opacity: 1, scale: 1, duration: dealDuration, ease: "back.out(1.5)" }, i * dealStagger);
        });
        const lastDealEnd = (totalSlots - 1) * dealStagger + dealDuration;
        const flipBase = lastDealEnd + 0.12;
        const flipStagger = 0.18;
        tl.to(subtitle, { opacity: 1, duration: 0.3, ease: "power2.out" }, flipBase);
        cardDatas.forEach(({ el }, i) => {
            const inner = el.querySelector(".commander-card-inner");
            const revealBack = inner.querySelector(".cmdr-reveal-back");
            const persistent = inner.querySelector(".cmdr-persistent");
            const st = flipBase + i * flipStagger;
            tl.to(inner, { scaleX: 0.01, duration: 0.12, ease: "power2.in" }, st);
            tl.call(() => { revealBack.style.display = "none"; persistent.style.display = ""; }, null, st + 0.12);
            tl.to(inner, { scaleX: 1, duration: 0.12, ease: "power2.out" }, st + 0.12);
        });
        if (deckEl) {
            tl.to(deckEl, { opacity: 0, scale: 0.85, duration: 0.25, ease: "power2.out" }, lastDealEnd + 0.05);
            tl.set(deckEl, { display: "none" }, lastDealEnd + 0.30);
        }
        tl.call(() => {
            cardDatas.forEach(({ el }) => {
                const inner = el.querySelector(".commander-card-inner");
                const revealBack = inner.querySelector(".cmdr-reveal-back");
                const persistent = inner.querySelector(".cmdr-persistent");
                revealBack.style.display = "none";
                persistent.style.display = "";
                gsap.set(el, { clearProps: "transform,opacity" });
                gsap.set(inner, { clearProps: "transform" });
                el.classList.remove("animating");
                // GSAP hover 翻转（与普通选将一致）
                el.addEventListener('mouseenter', () => {
                    gsap.to(persistent, { rotateY: 180, duration: 0.45, ease: 'power2.out', overwrite: true });
                });
                el.addEventListener('mouseleave', () => {
                    gsap.to(persistent, { rotateY: 0, duration: 0.45, ease: 'power2.out', overwrite: true });
                });
            });
        }, null, "+=");
    });
    // 多席位依次选将；双将模式下每个席位需选择 2 名将领。席位颜色由当前旗帜选择器决定。
    let _trainPhase = 'player1'; // 'player1' | 'player2' | 'player3'
    const _trainNeedTwo = gameState.doubleCommanderMode;
    const _trainCommanderLabel = (role) => {
        const s = _commanderSlots[role];
        return [gameState[s.primary], gameState[s.secondary]]
            .filter(k => k && COMMANDER_CONFIG[k])
            .map(k => COMMANDER_CONFIG[k].name)
            .join(' + ') || '—';
    };
    const _promptPhase = (role) => {
        const info = _forPlayerCampName(role);
        subtitle.textContent = _trainNeedTwo
            ? `请为${info.name}选择 2 名将领`
            : `请为${info.name}选择将领`;
        subtitle.style.color = info.color;
    };
    _promptPhase(_trainPhase);
    cardsDiv.addEventListener('click', function _handler(e) {
        const cardEl = e.target.closest('.commander-card');
        if (!cardEl) return;
        const key = cardEl.dataset.key;
        const cfg = COMMANDER_CONFIG[key];
        if (!cfg || cardEl.classList.contains('camp-selected') || cardEl.classList.contains('taken')) return;

        if (_commanderPending === key) {
            // 再次点击 = 确认将该将领选入当前席位
            _commanderPending = null;
            const result = _selectCommander(_trainPhase, key);
            if (!result.selectionNumber) return; // 未成功选入（防御性保护）

            // 标记该卡归属当前席位并禁用（同一将领不可被两方重复选取）。
            const currentInfo = _forPlayerCampName(_trainPhase);
            cardEl.classList.remove('selected');
            cardEl.style.setProperty('--camp-color', currentInfo.color);
            cardEl.style.setProperty('--camp-label', "'" + currentInfo.name + "'");
            cardEl.classList.add('camp-selected');
            cardEl.style.pointerEvents = 'none';
            const deployedKey = _trainPhase === 'player1'
                ? 'commanderP1Deployed'
                : _trainPhase === 'player2' ? 'commanderP2Deployed' : 'commanderP3Deployed';
            gameState[deployedKey] = false;

            if (!result.complete) {
                // 双将模式：当前席位还需再选 1 名将领
                subtitle.textContent = `${currentInfo.name}已选 ${cfg.name}，请再选择 1 名将领`;
                subtitle.style.color = '#ffd700';
                return;
            }

            const nextPhase = _trainPhase === 'player1'
                ? 'player2'
                : (_trainPhase === 'player2' && gameState.isThreePlayer ? 'player3' : null);
            if (nextPhase) {
                subtitle.textContent = `${currentInfo.name}已选 ${_trainCommanderLabel(_trainPhase)}，请为${_forPlayerCampName(nextPhase).name}选择将领`;
                subtitle.style.color = '#4CAF50';
                _trainPhase = nextPhase;
                _configureCommanderFactionHeader(nextPhase, { nameOverride: '训练场' });
            } else {
                const selectedNames = [
                    `${_forPlayerCampName('player1').name}：${_trainCommanderLabel('player1')}`,
                    `${_forPlayerCampName('player2').name}：${_trainCommanderLabel('player2')}`
                ];
                if (gameState.isThreePlayer) selectedNames.push(`${_forPlayerCampName('player3').name}：${_trainCommanderLabel('player3')}`);
                subtitle.textContent = selectedNames.join(' ／ ');
                subtitle.style.color = '#4CAF50';
                cardsDiv.querySelectorAll('.commander-card').forEach(c => c.style.pointerEvents = 'none');
                setTimeout(() => {
                    _revealTurnOrder(beginTrainingMatch);
                }, 300);
                cardsDiv.removeEventListener('click', _handler);
            }
        } else {
            cardsDiv.querySelectorAll('.commander-card').forEach(c => c.classList.remove('selected'));
            cardEl.classList.add('selected');
            _commanderPending = key;
            subtitle.textContent = `已预选【${cfg.name}】，再次点击确认`;
            subtitle.style.color = '#ffd700';
        }
    });
}

function _showCommanderSelection(forPlayer) {
    const overlay = document.getElementById('commanderOverlay');
    const cardsDiv = document.getElementById('commanderCards');
    const subtitle = document.getElementById('commanderSubtitle');
    const deckEl = document.getElementById('commanderDeck');
    const pool = _forPlayerPool(forPlayer);
    const rerollBtn = document.getElementById('commanderRerollBtn');
    if (rerollBtn) rerollBtn.classList.remove('visible', 'armed');

    _commanderPending = null;
    _configureCommanderFactionHeader(forPlayer);
    subtitle.textContent = gameState.doubleCommanderMode
        ? '点击将领预选，再次点击确认；请选择 2 名将领'
        : '点击将领预选，再次点击确认';
    subtitle.style.color = '#888';
    subtitle.style.opacity = '0';
    cardsDiv.querySelectorAll('.commander-card').forEach(c => c.remove());

    // 创建卡片（双面结构）
    const cardDatas = [];
    for (const key of pool) {
        const cfg = COMMANDER_CONFIG[key];
        const bonusParts = [];
        if (cfg.hpBonusPct)  bonusParts.push(`生命值 +${Math.round(cfg.hpBonusPct * 100)}%`);
        if (cfg.atkBonusPct) bonusParts.push(`攻击力 +${Math.round(cfg.atkBonusPct * 100)}%`);
        if (cfg.defBonus) bonusParts.push(`防御力 +${cfg.defBonus}%`);
        if (cfg.spdBonus) bonusParts.push(`行动力 +${cfg.spdBonus}`);

        const card = document.createElement('div');
        card.className = 'commander-card animating';
        card.id = `cmd-card-${key}`;
        card.innerHTML =
            `<div class="commander-card-inner">` +
                `<div class="cmdr-reveal-back"></div>` +
                `<div class="cmdr-persistent" style="display:none">` +
                    `<div class="cmdr-face-portrait">` +
                        `<img src="img/commander/${cfg.name}.webp" class="cmdr-portrait-full" />` +
                        _buildFactionSynergyCardMarker(key) +
                        `<div class="cmdr-portrait-label">${cfg.name}</div>` +
                    `</div>` +
                    `<div class="cmdr-face-details">` +
                        `<div class="cmdr-detail-name">${cfg.name}</div>` +
                        `<div class="cmdr-detail-bonus">${bonusParts.join('<br>')}</div>` +
                        _buildSkillHTML(cfg) +
                    `</div>` +
                `</div>` +
            `</div>`;
        cardsDiv.appendChild(card);
        cardDatas.push({ el: card, key, cfg });
    }

    // 显示牌堆
    deckEl.style.display = 'block';
    deckEl.style.opacity = '0';
    deckEl.style.transform = 'translate(-50%, -50%) scale(0.8)';
    overlay.classList.add('show');

    // 固定卡片尺寸（与 CSS .commander-card 保持一致）
    const CARD_W = 180;
    const CARD_H = 260;

    requestAnimationFrame(() => {
        const containerW = cardsDiv.clientWidth;
        const containerH = Math.max(cardsDiv.clientHeight, CARD_H);

        // 牌堆中心即容器中心（deck 由 CSS left:50%/top:50% + translate(-50%,-50%) 居中）
        const deckCX = containerW / 2;
        const deckCY = containerH / 2;

        // 从 flex 布局读取每张卡的实际终点位置（offsetLeft/Top 相对 cardsDiv）
        const targets = cardDatas.map(({ el }) => ({
            cx: el.offsetLeft + CARD_W / 2,
            cy: el.offsetTop + CARD_H / 2,
        }));

        const tl = gsap.timeline();

        // 阶段 1：牌堆出现
        tl.to(deckEl, { opacity: 1, scale: 1, duration: 0.45, ease: 'back.out(1.6)' }, 0);

        // 阶段 2：发牌（卡片不脱离文档流，用 GSAP 变换从牌堆中心飞向 flex 自然位置）
        const dealStagger = 0.26;
        const dealBase = 0.42;
        cardDatas.forEach(({ el }, i) => {
            const t = targets[i];
            const dx = t.cx - deckCX;
            const dy = t.cy - deckCY;
            const st = dealBase + i * dealStagger;
            // 卡片在自然位置；x:-dx,y:-dy 将其拉回牌堆中心
            tl.fromTo(el,
                { x: -dx, y: -dy, opacity: 0 },
                { x: -dx * 0.65, y: -22, opacity: 0.85, duration: 0.16, ease: 'power2.out' },
                st
            );
            tl.to(el,
                { x: 0, y: 0, opacity: 1, duration: 0.34, ease: 'back.out(1.2)' },
                st + 0.16
            );
        });

        const lastDealEnd = dealBase + (cardDatas.length - 1) * dealStagger + 0.16 + 0.34;

        // 牌堆消失
        tl.set(deckEl, { display: 'none' }, lastDealEnd - 0.05);

        // 阶段 3：翻牌 + 状态文字淡入
        const flipBase = lastDealEnd + 0.12;
        const flipStagger = 0.24;
        tl.to(subtitle, { opacity: 1, duration: 0.4, ease: 'power2.out' }, flipBase);

        cardDatas.forEach(({ el }, i) => {
            const inner = el.querySelector('.commander-card-inner');
            const revealBack = inner.querySelector('.cmdr-reveal-back');
            const persistent = inner.querySelector('.cmdr-persistent');
            const st = flipBase + i * flipStagger;
            tl.to(inner, { scaleX: 0.01, duration: 0.15, ease: 'power2.in' }, st);
            tl.call(() => { revealBack.style.display = 'none'; persistent.style.display = ''; }, null, st + 0.15);
            tl.to(inner, { scaleX: 1, duration: 0.22, ease: 'back.out(1.3)' }, st + 0.16);
        });

        const lastFlipEnd = flipBase + (cardDatas.length - 1) * flipStagger + 0.16 + 0.22;

        // 阶段 4：清理恢复（卡片保持在文档流中，仅清除 GSAP 变换）
        tl.call(() => {
            cardDatas.forEach(({ el }) => {
                gsap.set(el, { clearProps: 'transform,opacity' });
                const inner = el.querySelector('.commander-card-inner');
                gsap.set(inner, { clearProps: 'transform' });
                el.classList.remove('animating');
            });
        }, null, lastFlipEnd + 0.05);

        // 绑定点击事件 + GSAP hover 翻转
        tl.call(() => {
            for (let i = 0; i < cardDatas.length; i++) {
                const { el, key, cfg } = cardDatas[i];
                const persistent = el.querySelector('.cmdr-persistent');

                // GSAP hover 翻转
                el.addEventListener('mouseenter', () => {
                    if (el.classList.contains('animating')) return;
                    gsap.to(persistent, { rotateY: 180, duration: 0.45, ease: 'power2.out', overwrite: true });
                });
                el.addEventListener('mouseleave', () => {
                    if (el.classList.contains('animating')) return;
                    gsap.to(persistent, { rotateY: 0, duration: 0.45, ease: 'power2.out', overwrite: true });
                });

                el.addEventListener('click', function handler() {
                    if (el.classList.contains('confirmed') || el.classList.contains('taken')) return;
                    if (_commanderPending === key) {
                        const selection = _selectCommander(forPlayer, key);
                        if (selection.selectionNumber === 0) return;
                        el.classList.remove('selected');
                        _commanderPending = null;
                        if (isNetworkGame()) {
                            syncCommanderState(
                                gameState.commanderPoolP1, gameState.commanderPoolP2,
                                gameState.commanderP1, gameState.commanderP2,
                                gameState.commanderP1Confirmed, gameState.commanderP2Confirmed,
                                gameState.commanderP1Deployed, gameState.commanderP2Deployed,
                                gameState.commanderPhase,
                                null, null,
                                gameState.commanderPoolP3, gameState.commanderP3,
                                gameState.commanderP3Confirmed, gameState.commanderP3Deployed, null
                            );
                        }
                        if (!selection.complete) {
                            el.classList.add('taken', 'dual-selected');
                            el.style.pointerEvents = 'none';
                            subtitle.textContent = `已选择【${cfg.name}】，请选择第 2 名将领`;
                            subtitle.style.color = '#ffd700';
                            return;
                        }
                        el.classList.add('confirmed');
                        subtitle.textContent = '已确认 ✓';
                        subtitle.style.color = '#4CAF50';
                        cardsDiv.querySelectorAll('.commander-card').forEach(c => {
                            if (!c.classList.contains('confirmed') && !c.classList.contains('taken')) c.style.pointerEvents = 'none';
                        });
                        if (rerollBtn) rerollBtn.classList.remove('visible');
                        _onCommanderSelected(forPlayer);
                    } else {
                        cardsDiv.querySelectorAll('.commander-card').forEach(c => c.classList.remove('selected'));
                        el.classList.add('selected');
                        _commanderPending = key;
                        subtitle.textContent = `已预选【${cfg.name}】，再次点击确认`;
                        subtitle.style.color = '#ffd700';
                    }
                });
            }

            // 洗牌换将按钮：翻牌动画结束后出现，每人限一次；已洗牌状态不显示
            if (rerollBtn && gameState.doubleCommanderMode) {
                rerollBtn.classList.remove('visible');
                rerollBtn.onclick = null;
            } else if (rerollBtn) {
                const alreadyRerolled = !!(gameState.commanderRerolled && gameState.commanderRerolled[forPlayer]);
                if (alreadyRerolled) {
                    rerollBtn.classList.remove('visible');
                    rerollBtn.onclick = null;
                } else {
                    rerollBtn.classList.add('visible');
                    rerollBtn.textContent = `🎲换一批将领 $${COMMANDER_REROLL_COST}`;
                    rerollBtn.onclick = () => _rerollCommanders(forPlayer);
                }
            }
        }, null, lastFlipEnd + 0.05);
    });
}

// 洗牌换将：从未被占用（其他玩家已摇到的排除）的将领中重新发放 3 名，重播翻牌动画，每人限一次
function _rerollCommanders(forPlayer) {
    if (_commanderTransitioning) return;
    if (gameState.doubleCommanderMode) return;
    if (gameState.commanderRerolled && gameState.commanderRerolled[forPlayer]) return;

    // 未被占用 = 所有将领 − 各玩家当前牌池（含自己这 3 名）
    const occupied = new Set([
        ...(gameState.commanderPoolP1 || []),
        ...(gameState.commanderPoolP2 || []),
        ...(gameState.commanderPoolP3 || []),
    ]);
    const available = Object.keys(COMMANDER_CONFIG).filter(k => !occupied.has(k));
    if (available.length < 3) return; // 理论上不会发生（17 将领，最多占用 9）

    for (let i = available.length - 1; i > 0; i--) {
        const j = gameState.rng.int(i + 1);
        [available[i], available[j]] = [available[j], available[i]];
    }
    const newPool = available.slice(0, 3);

    if (!gameState.commanderRerolled) gameState.commanderRerolled = { player1: false, player2: false, player3: false };
    gameState.commanderRerolled[forPlayer] = true;
    // 换将后初始资金置为$1（而非默认$4），首回合直接生效
    gameState.playerGold[forPlayer] = 1;
    if (forPlayer === 'player1') gameState.commanderPoolP1 = newPool;
    else if (forPlayer === 'player2') gameState.commanderPoolP2 = newPool;
    else gameState.commanderPoolP3 = newPool;
    _commanderPending = null;
    playSound('cardDraw');

    if (isNetworkGame()) {
        syncCommanderState(
            gameState.commanderPoolP1, gameState.commanderPoolP2,
            gameState.commanderP1, gameState.commanderP2,
            gameState.commanderP1Confirmed, gameState.commanderP2Confirmed,
            gameState.commanderP1Deployed, gameState.commanderP2Deployed,
            gameState.commanderPhase,
            null, null,
            gameState.commanderPoolP3, gameState.commanderP3,
            gameState.commanderP3Confirmed, gameState.commanderP3Deployed, null
        );
    }

    // 重新渲染选将界面并重播发牌 + 翻牌动画
    _showCommanderSelection(forPlayer);
}

// 更新上方信息卡阵营徽章为将领透明底立绘
function updateCampEmblems() {
    const localKey = gameState.campaignMode ? getViewingCampKey(gameState) : null;
    const leader = localKey ? resolveCampaignLeader(gameState._campaignFactionConfig, localKey) : null;
    const camps = localKey ? [
        { id: 'emblemP1', cmdKey: leader?.commanderPortrait, camp: campFromKey(localKey, gameState) }
    ] : [
        { id: 'emblemP1', cmdKey: gameState.commanderP1 || gameState.commanderP1Secondary, camp: campFromKey('player1', gameState) },
        { id: 'emblemP2', cmdKey: gameState.commanderP2 || gameState.commanderP2Secondary, camp: campFromKey('player2', gameState) },
        { id: 'emblemP3', cmdKey: gameState.commanderP3 || gameState.commanderP3Secondary, camp: campFromKey('player3', gameState) },
    ];
    const viewingCamp = !gameState.campaignMode && gameState.skirmishFog ? getViewingCamp() : null;

    for (const { id, cmdKey, camp } of camps) {
        const el = document.getElementById(id);
        if (!el) continue;
        const emblem = el.closest('.camp-emblem');
        if (!emblem) continue;
        const textEl = emblem.querySelector('.camp-emblem-text');

        // 遭遇战：敌方将领未发现时隐藏立绘（回放全图视角豁免）
        let hidden = false;
        if (viewingCamp && campToKey(viewingCamp) !== 'neutral' && camp !== viewingCamp && cmdKey) {
            hidden = !_isCommanderUnitVisible(camp, cmdKey, viewingCamp);
        }

        if (cmdKey && !hidden) {
            const cfg = COMMANDER_CONFIG[cmdKey];
            const src = NPC_DIALOGUE_PORTRAITS[cmdKey]?.transparentSource
                || (cfg && `img/commander_tr/${cfg.name}.webp`);
            if (src) {
                if (el.getAttribute('src') !== src) el.src = src;
                el.alt = leader?.commanderName || cfg?.name || '';
                if (textEl) textEl.textContent = '';
                emblem.classList.add('has-portrait');
                el.classList.toggle('iron-guard-crop', cmdKey === 'ironGuard');
                continue;
            }
        }
        el.removeAttribute('src');
        el.alt = '';
        el.classList.remove('iron-guard-crop');
        emblem.classList.remove('has-portrait');
        if (textEl) textEl.textContent = hidden ? '?' : (camp?.name?.[0] || '阵');
    }
}

function _isCommanderUnitVisible(camp, cmdKey, viewingCamp) {
    for (const tile of gameState.tiles) {
        if (tile.unit && tile.unit.commander === cmdKey && tile.unit.camp === camp) {
            return isTileVisible(tile, viewingCamp, gameState);
        }
    }
    // 将领未部署到任何单位 → 视为未发现
    return false;
}

function _onCommanderSelected(forPlayer) {
    if (_commanderTransitioning) return;
    _commanderTransitioning = true;
    updateCampEmblems();
    if (isNetworkGame()) {
        _checkBothConfirmed();
    } else if (gameState.gameMode === 'pve' || (gameState.gameMode === 'training' && gameState.doubleCommanderMode && !gameState.isThreePlayer)) {
        // PVE 模式：人类选完后 AI 自动选
        const beginSelectedMatch = () => {
            document.getElementById('commanderOverlay').classList.remove('show');
            gameState.commanderPhase = 'done';
            if (gameState.gameMode === 'training') {
                _revealTurnOrder(beginTrainingMatch);
            } else {
                _revealTurnOrder(() => {
                    startGame();
                    // 下一任务再启动 AI，确保准备遮罩已完成移除，玩家不会错过先手行动。
                    window.setTimeout(() => {
                        _triggerInitialAITurn().catch(err => console.error('initialAI error:', err));
                    }, 0);
                });
            }
            _commanderTransitioning = false;
        };
        if (_pveHumanRole === 'player1' && forPlayer === 'player1') {
            // 人类 P1 选完，AI 选 P2
            _pickAiCommanders('player2');
            setTimeout(() => {
                beginSelectedMatch();
            }, 800);
        } else if (_pveHumanRole === 'player2' && forPlayer === 'player2') {
            // 人类 P2 选完（AI P1 已选），开始游戏 + AI 先手
            setTimeout(() => {
                beginSelectedMatch();
            }, 800);
        }
    } else if (gameState.isThreePlayer) {
        // 三人本地模式
        if (forPlayer === 'player1') {
            setTimeout(() => { _showCommanderSelection('player2'); _commanderTransitioning = false; }, 800);
        } else if (forPlayer === 'player2') {
            setTimeout(() => { _showCommanderSelection('player3'); _commanderTransitioning = false; }, 800);
        } else {
            setTimeout(() => {
                document.getElementById('commanderOverlay').classList.remove('show');
                gameState.commanderPhase = 'done';
                if (gameState.gameMode === 'training') _revealTurnOrder(beginTrainingMatch);
                else _revealTurnOrder(startGame);
                _commanderTransitioning = false;
            }, 800);
        }
    } else if (forPlayer === 'player1') {
        setTimeout(() => { _showCommanderSelection('player2'); _commanderTransitioning = false; }, 800);
    } else {
        setTimeout(() => {
            document.getElementById('commanderOverlay').classList.remove('show');
            gameState.commanderPhase = 'done';
            _revealTurnOrder(startGame);
            _commanderTransitioning = false;
        }, 800);
    }
}

// PVE 模式：开局时若 AI 先手则触发 AI 回合
// 先执行 AI 行动，再通过 endTurn 旋转阵营并链式处理中立
async function _triggerInitialAITurn() {
    try {
        if (gameState.gameMode !== 'pve' || !gameState.aiOpponentCamp) return;
        if (gameState.currentCamp !== gameState.aiOpponentCamp) return;

        logMessage(`PVE 开局：${gameState.aiOpponentCamp.name} AI 先手，准备行动...`);
        await new Promise(r => setTimeout(r, 1500));
        if (gameState.gameOver) return;

        gameState.aiActing = true;
        try {
            const { processOpponentTurn, getOpponentTurnWatchdogMs } = await import('./ai.js');
            const watchdogMs = getOpponentTurnWatchdogMs(gameState.aiOpponentCamp);
            await Promise.race([
                processOpponentTurn(gameState.aiOpponentCamp),
                new Promise((_, reject) => setTimeout(() => reject(new Error('AI_TIMEOUT')), watchdogMs))
            ]);
        } catch (e) {
            if (e && e.message === 'AI_TIMEOUT') {
                logMessage('AI对手超时，跳过回合');
            } else {
                logMessage('AI对手执行出错，跳过回合');
            }
            console.warn('AI opponent error:', e);
        } finally {
            gameState.aiActing = false;
        }

        await new Promise(r => setTimeout(r, 2500));

        // 结束 AI 回合，旋转阵营并链式处理中立 AI
        if (!gameState.gameOver) {
            const { endTurn } = await import('./gameLogic.js');
            await endTurn();
        }
    } catch (fatalError) {
        console.error('_triggerInitialAITurn 致命错误:', fatalError);
        gameState.aiActing = false;
        // 保证回合能前进，不被卡住
        if (!gameState.gameOver) {
            try {
                const { endTurn } = await import('./gameLogic.js');
                await endTurn();
            } catch (e2) {
                console.error('endTurn 也失败了:', e2);
            }
        }
    }
}

function _checkBothConfirmed() {
    const playerConfirmed = (forPlayer) => {
        const slots = _commanderSlots[forPlayer];
        return gameState[slots.primaryConfirmed]
            && (!gameState.doubleCommanderMode || gameState[slots.secondaryConfirmed]);
    };
    const allConfirmed = gameState.isThreePlayer
        ? playerConfirmed('player1') && playerConfirmed('player2') && playerConfirmed('player3')
        : playerConfirmed('player1') && playerConfirmed('player2');
    if (!allConfirmed || _deploymentStarted || _networkRevealQueued) return;
    if (isCultureSystemEnabled(gameState)
        && Object.keys(_networkAiSeats).some(key => !getFlagPresetColor(gameState.factions?.[key]?.flagPreset))) return;
    _networkRevealQueued = true;
    setTimeout(() => {
        document.getElementById('commanderOverlay').classList.remove('show');
        gameState.commanderPhase = 'done';
        _revealTurnOrder(startGame);
    }, 800);
}

function _roleToCampInfo(role) {
    const camp = getRoleCamp(gameState, role);
    if (!camp) return { name: '未知', color: '#888888' };
    return { name: camp.name, color: camp.color };
}

let _deploymentStarted = false;
let _networkRevealQueued = false;
let _opponentCount = 0;

// 联机 AI 占位席位：role → difficultyId，由 start 消息下发（房主在等待室为空位添加）
let _networkAiSeats = {};

// 联机席位 controllers：AI 占位席位为 'ai'，其余席位为人类。
// 注意：联机缺省 controllers 会把 player2/player3 置为 'ai'，导致这些阵营的单位
// 在任一模拟端升阶时被 AI 逻辑自动选择专精并随快照污染全场，故真人席位必须显式 'human'。
function _networkControllers() {
    const controllers = { player1: 'human', player2: 'human', player3: 'human' };
    for (const role of Object.keys(_networkAiSeats)) controllers[role] = 'ai';
    return controllers;
}

// 按席位写入 AI 难度：resolveAiDifficultyProfile 优先读 aiDifficultyByCamp[campKey]
function _applyNetworkAiDifficulty() {
    const entries = Object.entries(_networkAiSeats);
    if (!entries.length) return;
    gameState.aiDifficultyByCamp = { ...(gameState.aiDifficultyByCamp || {}) };
    for (const [role, difficultyId] of entries) gameState.aiDifficultyByCamp[role] = difficultyId;
}

// 三人模式：显示第三席位面板（开局与重连恢复共用）
function applyTopbarLayout() {
    const camp3 = document.getElementById('campCard3');
    if (camp3) camp3.style.display = gameState.isThreePlayer ? '' : 'none';
    const camp2 = document.getElementById('campCard2');
    if (camp2) {
        camp2.style.display = gameState.campaignMode ? 'none' : '';
        if (gameState.isThreePlayer) {
            camp2.classList.remove('align-right');
            const info = camp2.querySelector('.camp-info');
            if (info) info.classList.remove('align-right');
        } else {
            camp2.classList.add('align-right');
            const info = camp2.querySelector('.camp-info');
            if (info) info.classList.add('align-right');
        }
    }
}

function startGame() {
    if (_deploymentStarted) return;
    _deploymentStarted = true;
    _stopHeroCarousel();
    const lobbyOverlay = document.getElementById('lobbyOverlay');
    lobbyOverlay.style.display = 'none';
    document.getElementById('gameWrapper').style.display = '';
    document.getElementById('lobbyReadyBtn').disabled = false;
    document.getElementById('lobbyReadyBtn').textContent = '准备';
    document.getElementById('backToVictoryBtn').style.display = 'none';
    applyTopbarLayout();
    document.body.style.pointerEvents = '';
    const vo = document.getElementById('victoryOverlay');
    vo.classList.remove('show');
    vo.style.opacity = '';
    vo.style.backgroundColor = '';
    document.getElementById('rematchStatus').textContent = '';
    dismissToast();
    fitCanvas();
    stopLobbyBGM();
    stopBattleBGM();

    // 在准备遮罩移除前同步加载棋盘，避免玩家看到空棋盘。
    _resetBattlefieldPresentationCaches();
    loadCommanderFx(gameState).catch(err => console.warn('[commanderFx] 加载失败:', err));

    preloadPortraits();
    initMap();
    initInput();
	rebindGameEvents();
    initKeyboard();
    initSettingsPanel();
    setOnFogUpdated(updateCampEmblems);
    updateCampEmblems();
    updateChatAvailability();
    initEmblemChatClicks();
    const firstCamp = campFromKey(gameState.turnOrder?.[0], gameState) || campFromKey('player1', gameState);
    gameState.currentCamp = firstCamp;
    grantTurnStartIncome(firstCamp);
    _initCampFlagPreviews();
    updateUI();
    updateButtonColors();
    renderGame();

    startBattleBGM();
    playSound('turnEnd');

    const limitRound = gameState.isThreePlayer ? 25 : 18;
    const factionName = gameState.isThreePlayer ? '三人' : '双人';
    showInfo(`${factionName}模式：${limitRound}回合内控制比其他势力更多的城市即可获得游戏胜利`);

    // 联机 AI 占位席位排在回合序首位时，由房主客户端在开局后接手驱动
    if (isNetworkGame()) {
        window.setTimeout(() => _maybeResumeNetworkAiTurn(), 0);
    }
}

// ==== 多人游戏大厅 ===================

function renderRoomList(list) {
    roomList.innerHTML = '';
    if (!list || list.length === 0) {
        roomListEmpty.style.display = '';
        roomList.style.display = 'none';
        return;
    }
    roomListEmpty.style.display = 'none';
    roomList.style.display = '';
    list.forEach(r => {
        const card = document.createElement('div');
        card.className = 'mp-room-card';
        const maxP = r.maxPlayers || 2;
        const aiCount = r.aiCount || 0;
        const full = r.playerCount + aiCount >= maxP;
        const mapName = STANDARD_MAP_FAMILIES.find(map => map.id === r.standardMapId)?.name || '王冠环岛';
        const rules = [mapName, r.skirmishFog ? '遭遇战' : '标准'];
        if (r.doubleCommanderMode) rules.push('双将');
        const factionMode = normalizeFactionRuleMode(r.factionRuleMode);
        if (factionMode !== FACTION_RULE_MODES.NONE) rules.push(FACTION_RULE_MODE_LABELS[factionMode]);
        const modeLabel = [maxP === 3 ? '三人' : '双人', ...rules].map(label => `<span>${label}</span>`).join(' · ');
        const playersLabel = `${r.playerCount + aiCount}/${maxP}` + (aiCount ? `(含${aiCount}AI)` : '');
        card.innerHTML = `<span class="mp-room-id">${r.roomId}</span><span class="mp-room-mode">${modeLabel}</span><span class="mp-room-players">${playersLabel}</span><span class="mp-room-arrow">→</span>`;
        if (full) {
            card.classList.add('full');
            card.title = '房间已满';
        } else {
            card.addEventListener('click', () => {
                joinRoom(r.roomId);
                setStatus(`正在加入房间 ${r.roomId}...`);
            });
        }
        roomList.appendChild(card);
    });
}


// 创建房间 → 先弹出准备弹窗选择人数和模式
document.getElementById('createRoomBtn').addEventListener('click', () => _preparationController.showPrepDialog('createRoom'));

// 刷新房间列表
document.getElementById('refreshRoomsBtn').addEventListener('click', () => {
    listRooms();
});

// 返回首页（保持连接以便指示灯常驻）
document.getElementById('backToHomeBtn').addEventListener('click', () => {
    leaveRoom();
    setStatus('');
    showHome();
});

// 准备 / 取消准备
let _isReady = false;
let _readyCount = 0;
document.getElementById('readyBtn').addEventListener('click', () => {
    _isReady = !_isReady;
    if (_isReady) {
        readyBtn.textContent = '取消准备';
        readyBtn.classList.add('cancel');
        _readyCount++;
        sendReady();
    } else {
        readyBtn.textContent = '准备';
        readyBtn.classList.remove('cancel');
        _readyCount--;
        sendUnready();
    }
    _updateRoomWaitingCount();
});

// 离开房间
document.getElementById('leaveRoomBtn').addEventListener('click', () => {
    leaveRoom();
    showMultiplayerLobby();
    listRooms();
});

// ==== 网络回调注册（多人模式专用）====
function registerNetworkCallbacks() {
    setNetworkCallbacks({
        onConnected: () => {},

        onActionAccepted: (action, revision) => {
            resolvePendingLocalAction(action?.actionType, true, { revision });
        },

        onActionsRejected: (actions, msg) => {
            for (const action of actions || []) {
                resolvePendingLocalAction(action?.actionType, false, {
                    revision: msg?.revision,
                    reason: msg?.actionType === 'stateSync'
                        ? 'authoritative-state-sync'
                        : 'superseded-by-remote-action'
                });
            }
        },

        onRoomCreated: (roomId, role, maxPlayers, playerCount, factionRuleMode = 'none') => {
            gameState.factionRuleMode = normalizeFactionRuleMode(factionRuleMode);
            gameState.isThreePlayer = maxPlayers === 3;
            _opponentCount = 0;
            showRoomWaiting(roomId, maxPlayers, playerCount || 1);
            _isReady = false;
            _readyCount = 0;
            readyBtn.textContent = '准备';
            readyBtn.classList.remove('cancel');
            readyBtn.style.background = '#27ae60';
        },

        onRoomJoined: (roomId, role, maxPlayers, playerCount, factionRuleMode = 'none') => {
            gameState.factionRuleMode = normalizeFactionRuleMode(factionRuleMode);
            gameState.isThreePlayer = maxPlayers === 3;
            _opponentCount = 0; // 由后续 opponentJoined 消息逐个累加，避免重复计数
            showRoomWaiting(roomId, maxPlayers, playerCount || 2);
            _isReady = false;
            _readyCount = 0;
            readyBtn.textContent = '准备';
            readyBtn.classList.remove('cancel');
            readyBtn.style.background = '#27ae60';
        },

        onRoomList: (list) => renderRoomList(list),

        onRoomLeft: () => {
            _roomSlots = [];
            _networkAiSeats = {};
        },

        onOpponentJoined: (role) => {
            _opponentCount = (_opponentCount || 0) + 1;
            _updateRoomWaitingCount();
        },

        onOpponentReady: () => {
            _readyCount++;
            _updateRoomWaitingCount();
            document.getElementById('lobbyReadyStatus').textContent = '对手已准备';
        },

        onOpponentUnready: () => {
            _readyCount--;
            _updateRoomWaitingCount();
            document.getElementById('lobbyReadyStatus').textContent = '';
        },

        // 房间席位快照（真人 + AI 占位）：等待室槽位列表的权威数据源
        onRoomUpdate: (players, maxPlayers) => {
            _roomSlots = players || [];
            _roomMaxPlayers = maxPlayers || _roomMaxPlayers;
            _opponentCount = Math.max(0, _roomSlots.filter(s => s.kind === 'human').length - 1);
            _renderRoomSlots();
            _updateRoomWaitingCount();
        },

        onError: (message) => {
            setStatus(message, true);
        },

        onRoomClosed: (reason) => {
            notify(reason || '房间已被关闭', 'warn', true);
            showHome();
        },

        onBanned: (message) => {
            alert(message || '你已被管理员封禁');
            showHome();
        },

        onDisconnected: () => {
            setConnectionState('disconnected');
            if (isNetworkGame()) showHome('已断开连接，正在尝试重连...');
        },

        onSocketReconnected: () => {
            setConnectionState('connected');
        },

        onReconnecting: (attempt) => {
            setConnectionState('connecting');
            connectionLabel.textContent = '重连中...';
        },

        onReconnectFailed: () => {
            setConnectionState('disconnected');
            connectionLabel.textContent = '连接断开，正在自动重连';
            reconnectBtn.style.display = '';
        },

        onStart: (role, isThreePlayer, skirmishFog, doubleCommanderMode, matchSeed, setup = {}) => {
            if (isThreePlayer !== undefined) gameState.isThreePlayer = isThreePlayer;
            if (skirmishFog !== undefined) gameState.skirmishFog = skirmishFog;
            if (doubleCommanderMode !== undefined) gameState.doubleCommanderMode = doubleCommanderMode;
            if (setup.standardMapId) gameState.standardMapId = setup.standardMapId;
            if (setup.factionRuleMode !== undefined) gameState.factionRuleMode = normalizeFactionRuleMode(setup.factionRuleMode);
            _networkAiSeats = { ...(setup.aiSeats || {}) };
            configureSkirmishState({
                playerCount: isThreePlayer ? 3 : 2,
                colors: setup.factionColors || {},
                flagEmojis: setup.factionEmojis || {},
                flagPresets: setup.factionPresets || {},
                factionNames: setup.factionNames || {},
                controllers: _networkControllers()
            });
            _applyNetworkAiDifficulty();
            if (Array.isArray(setup.turnOrder) && setup.turnOrder.length) gameState.turnOrder = [...setup.turnOrder];
            gameState.turnOrderRolls = { ...(setup.turnOrderRolls || {}) };
            gameState.roleAssignments = { ...(setup.roleAssignments || gameState.roleAssignments) };
            // 出生席位由服务器随机分配：个人旗帜偏好应用到被分派的阵营，而非角色号
            const myCampKey = gameState.roleAssignments?.[role] || role;
            if (_applySavedFlagCustomizations([myCampKey], role)) {
                const faction = gameState.factions?.[myCampKey];
                if (!isCultureSystemEnabled(gameState) && faction?.customName) sendMessage({ type: 'factionColor', factionName: faction.customName });
                if (!isCultureSystemEnabled(gameState) && !faction?.flagPreset) sendMessage({ type: 'factionColor', colorId: faction?.colorId });
                sendMessage({
                    type: 'factionColor',
                    flagEmoji: isCultureSystemEnabled(gameState) ? undefined : faction?.flagEmoji,
                    flagPreset: isFactionSynergyRuleActive(gameState) ? undefined : (faction?.flagPreset || undefined)
                });
            }
            showFactionReveal(role);
        },

        onFactionColors: (colors, flagEmojis, flagPresets, factionNames) => {
            // 服务器按 role 记录颜色/徽记；出生席位随机分配后需翻译到阵营键再落地
            for (const [key, emoji] of Object.entries(flagEmojis || {})) {
                const campKey = gameState.roleAssignments?.[key] || key;
                setPlayerFactionFlagEmoji(gameState, campKey, emoji);
            }
            for (const [key, preset] of Object.entries(flagPresets || {})) {
                const campKey = gameState.roleAssignments?.[key] || key;
                setPlayerFactionFlagPreset(gameState, campKey, preset);
            }
            for (const [key, colorId] of Object.entries(colors || {})) {
                const campKey = gameState.roleAssignments?.[key] || key;
                setPlayerFactionColor(gameState, campKey, colorId);
                if (gameState.factions?.[campKey]) gameState.factionColorSelections[campKey] = gameState.factions[campKey].colorId;
            }
            for (const [role, name] of Object.entries(factionNames || {})) {
                setPlayerFactionName(gameState, gameState.roleAssignments?.[role] || role, name);
            }
            if (document.getElementById('commanderOverlay')?.classList.contains('show')) {
                const pickerOpen = document.getElementById('commanderColorPicker')?.classList.contains('open');
                const field = document.getElementById('commanderFactionNameInput');
                const editing = document.activeElement === field;
                const draft = field.value;
                _configureCommanderFactionHeader(_commanderHeaderFactionKey, { keepPickerOpen: pickerOpen });
                if (editing) field.value = draft;
            }
            if (gameState.commanderPhase === 'selection' && isNetworkGame()) _checkBothConfirmed();
        },

        onRemoteAction: handleRemoteAction,

        onOpponentLeft: (role) => {
            const leftCampKey = gameState.roleAssignments?.[role] || role;
            const campCardId = { player1: 'campCard1', player2: 'campCard2', player3: 'campCard3' }[leftCampKey] || null;
            // 对局中：头像变灰 + 转圈，不弹通知
            if (gameState.commanderPhase === 'done') {
                const card = document.getElementById(campCardId);
                if (card) card.classList.add('disconnected');
                const st = serializeState();
                sendMessage({ type: 'saveState', state: st });
            } else {
                // 大厅等房间阶段：显示等待文字
                roomWaitingText.textContent = '对手已离开，等待重连...';
                readyBtn.disabled = true;
                readyBtn.textContent = '准备';
                readyBtn.classList.remove('cancel');
                readyBtn.style.background = '#27ae60';
                _isReady = false;
                _readyCount = 0;
            }
        },

        // 对手重连 → 服务器会同步暂存状态，仅通知
        onOpponentReconnected: (role) => {
            const rejoinCampKey = gameState.roleAssignments?.[role] || role;
            const campCardId = { player1: 'campCard1', player2: 'campCard2', player3: 'campCard3' }[rejoinCampKey] || null;
            const card = document.getElementById(campCardId);
            if (card) card.classList.remove('disconnected');
        },

        // 自己重连（大厅/对局中统一处理）
        onReconnected: (role, aiSeats) => {
            setConnectionState('connected');
            // 刷新重连（页面重载）后恢复 AI 席位难度配置，驱动端才能按原档代理 AI
            if (aiSeats) _networkAiSeats = { ...aiSeats };
            if (role) {
                reloadPortraits();
                _isReady = false;
                readyBtn.textContent = '准备';
                readyBtn.classList.remove('cancel');
                document.getElementById('lobbyOverlay').style.display = 'none';
                document.getElementById('victoryOverlay').classList.remove('show');
                document.getElementById('factionReveal').classList.remove('show');
                document.getElementById('commanderOverlay').classList.remove('show');
                resetConfirmActive();
                document.body.style.pointerEvents = '';
                clearTransientEffects();
                resetGameState();
                _deploymentStarted = false;
                document.getElementById('lobbyOverlay').style.display = 'none';
                document.getElementById('gameWrapper').style.display = '';
                document.getElementById('opponentTurnBanner').style.display = '';
                document.getElementById('networkIndicator').style.display = 'flex';
                document.getElementById('networkRoleText').textContent = roleToCamp(role)?.name || role;
                updateChatAvailability();
                setTimeout(fitCanvas, 100);
            } else {
                listRooms();
            }
        },

        onRematchPending: () => {
            document.getElementById('lobbyReadyStatus').textContent = '对手已准备';
        },

        onCommanderSync: (msg) => {
            // 同时确认时，对方发来的快照可能还没包含本端已经确认的将领。
            if (msg.commanderPhase === 'selection') {
                for (const slots of Object.values(_commanderSlots)) {
                    for (const [pick, confirmed] of [
                        [slots.primary, slots.primaryConfirmed], [slots.secondary, slots.secondaryConfirmed]
                    ]) {
                        if (gameState[confirmed] && !msg[confirmed]) {
                            msg[pick] = gameState[pick];
                            msg[confirmed] = true;
                        }
                    }
                }
            }
            const hadPool = gameState.commanderPoolP1.length > 0;
            gameState.commanderPoolP1 = msg.commanderPoolP1 || [];
            gameState.commanderPoolP2 = msg.commanderPoolP2 || [];
            gameState.commanderPoolP3 = msg.commanderPoolP3 || [];
            gameState.commanderP1 = msg.commanderP1 || null;
            gameState.commanderP2 = msg.commanderP2 || null;
            gameState.commanderP3 = msg.commanderP3 || null;
            gameState.commanderP1Secondary = msg.commanderP1Secondary || null;
            gameState.commanderP2Secondary = msg.commanderP2Secondary || null;
            gameState.commanderP3Secondary = msg.commanderP3Secondary || null;
            gameState.commanderP1Confirmed = msg.commanderP1Confirmed || false;
            gameState.commanderP2Confirmed = msg.commanderP2Confirmed || false;
            gameState.commanderP3Confirmed = msg.commanderP3Confirmed || false;
            gameState.commanderP1SecondaryConfirmed = msg.commanderP1SecondaryConfirmed || false;
            gameState.commanderP2SecondaryConfirmed = msg.commanderP2SecondaryConfirmed || false;
            gameState.commanderP3SecondaryConfirmed = msg.commanderP3SecondaryConfirmed || false;
            gameState.commanderP1Deployed = msg.commanderP1Deployed || false;
            gameState.commanderP2Deployed = msg.commanderP2Deployed || false;
            gameState.commanderP3Deployed = msg.commanderP3Deployed || false;
            gameState.commanderP1SecondaryDeployed = msg.commanderP1SecondaryDeployed || false;
            gameState.commanderP2SecondaryDeployed = msg.commanderP2SecondaryDeployed || false;
            gameState.commanderP3SecondaryDeployed = msg.commanderP3SecondaryDeployed || false;
            gameState.commanderRerolled = {
                player1: msg.commanderRerolledP1 || false,
                player2: msg.commanderRerolledP2 || false,
                player3: msg.commanderRerolledP3 || false,
            };
            gameState.commanderPhase = msg.commanderPhase || 'selection';
            if (msg.skirmishFog !== undefined) gameState.skirmishFog = msg.skirmishFog;
            if (msg.doubleCommanderMode !== undefined) gameState.doubleCommanderMode = msg.doubleCommanderMode;
            if (msg.gameMode !== undefined) gameState.gameMode = msg.gameMode;
            if (msg.commanderDeployment || msg.deployedUnitP1 || msg.deployedUnitP2 || msg.deployedUnitP3) {
                const myRole = getMyRole();
                // 部署同步的席位字段均按阵营键；本人阵营需经 roleAssignments 翻译
                const myCampKey = myRole ? (gameState.roleAssignments?.[myRole] || myRole) : null;
                const applyDeployment = (unitId, cmdId) => {
                    if (!unitId || !cmdId) return;
                    for (const tile of gameState.tiles) {
                        if (tile.unit && tile.unit.id === unitId) {
                            tile.unit.commander = cmdId;
                            tile.unit._cmdrAssignedAt = performance.now();
                            const cmdCfg = getCommander(cmdId);
                            if (cmdCfg) {
                                const u = tile.unit;
                                const hpFlat = Math.round(u.config.hp * (cmdCfg.hpBonusPct || 0));
                                const atkFlat = Math.round(u.config.attack * (cmdCfg.atkBonusPct || 0));
                                u.hp += hpFlat;
                                u.maxHp += hpFlat;
                                u.displayHp = u.hp;
                                u._atkBonus = (u._atkBonus || 0) + atkFlat;
                                u.remainingMP += cmdCfg.spdBonus || 0;
                                u.displaySpeed += cmdCfg.spdBonus || 0;
                            }
                            break;
                        }
                    }
                };
                if (msg.commanderDeployment) {
                    const deployment = msg.commanderDeployment;
                    if (deployment.campKey !== myCampKey) applyDeployment(deployment.unitId, deployment.commanderId);
                } else {
                // 席位字段按阵营键：应用除本人阵营外其余席位的部署
                const otherCamps = ['player1', 'player2', 'player3']
                    .filter(key => key !== myCampKey && (gameState.isThreePlayer || key !== 'player3'));
                for (const campKey of otherCamps) {
                    const seatSuffix = campKey.replace('player', 'P'); // player1 → P1
                    applyDeployment(msg[`deployedUnit${seatSuffix}`], gameState[`commander${seatSuffix}`]);
                }
                }
            }
            updateCampEmblems();
            if (!hadPool && gameState.commanderPoolP2.length > 0 && gameState.commanderPhase === 'selection') {
                const myRole = getMyRole();
                _showCommanderSelection(gameState.roleAssignments?.[myRole] || myRole);
            }
            if (gameState.commanderPhase === 'selection') {
                _checkBothConfirmed();
            }
        },

        onChatMessage: (msg) => {
            const myRole = getMyRole();
            if (!myRole) return;
            const { channel, senderRole, text, targetRole } = msg;
            if (channel === 'room') {
                if (senderRole !== myRole) {
                    addChatMessage(senderRole, text, 'room', null);
                    // 自动跳转到消息所在频道（无论面板是否已打开）
                    if (!isChatViewing('room')) {
                        openChat('room');
                    }
                }
            } else if (channel === 'private') {
                if (targetRole === myRole && senderRole !== myRole) {
                    addChatMessage(senderRole, text, 'private', senderRole);
                    // 自动跳转到消息所在频道
                    if (!isChatViewing('private', senderRole)) {
                        openChat('private', senderRole);
                    }
                }
            }
        }
    });
}

// ==== 处理对手发来的操作 ----
// 中立回合接管：远端状态落在中立阵营且本机是驱动方（回合序最后一名存活玩家）时，
// 由本机代理中立 AI。gameLogic 内部有 _turnProcessing/aiActing 互斥，重复调用安全。
function _maybeResumeNeutralTurn() {
    if (gameState.gameOver || campToKey(gameState.currentCamp) !== 'neutral') return;
    import('./gameLogic.js')
        .then(({ resumeNeutralTurnIfNeeded }) => resumeNeutralTurnIfNeeded())
        .catch(e => console.warn('Neutral resume error:', e));
}

// 联机 AI 席位接管：远端状态/开局落在 AI 占位席位回合且本机是驱动端（房主 player1）时，
// 由本机代理执行 AI 回合。gameLogic 内部有 _turnProcessing/aiActing 互斥，重复调用安全。
function _maybeResumeNetworkAiTurn() {
    if (!isNetworkGame() || gameState.gameOver) return;
    import('./gameLogic.js')
        .then(({ resumeNetworkAiTurnIfNeeded }) => resumeNetworkAiTurnIfNeeded())
        .catch(e => console.warn('Network AI resume error:', e));
}

async function handleRemoteAction(msg) {
    const wasGameOver = gameState.gameOver;
    let katyushaStartedAt;
    let cultureStrikeStartedAt;

    // 服务器下发的暂存状态：仅在尚未开始对局时恢复（防止对战中途地形重绘）
    if (msg.actionType === 'stateSync') {
        const needsGameBootstrap = !_deploymentStarted;
        if (needsGameBootstrap) {
            document.getElementById('lobbyOverlay').style.display = 'none';
            document.getElementById('gameWrapper').style.display = '';
            document.getElementById('opponentTurnBanner').style.display = '';
            document.getElementById('networkIndicator').style.display = 'flex';
            document.body.style.pointerEvents = '';
            _deploymentStarted = true;
        }
        let savedFogHolds = null;
        if (msg.actionType === 'airCommand' && msg.effects?.kind === 'recon') {
            beginFogPresentationHold(gameState, getViewingCamp(), AIRSTRIKE_TARGET_PROGRESS * AIRSTRIKE_FLIGHT.durationMs);
            savedFogHolds = gameState._fogPresentationHolds || null;
        }
        applyRemoteState(msg.state, HexTile, Unit);
        if (savedFogHolds) gameState._fogPresentationHolds = savedFogHolds;
        // 远端移动/跳斩：快照落地后立即绑定起点到终点的动画路径，避免在后续 await/renderGame 期间先闪现到目的地。
        if (msg.actionType === 'move' && msg.effects?.path?.length >= 2) {
            const movedUnit = gameState.tiles.reduce((found, t) =>
                found || (t.unit?.id === msg.effects.unitId ? t.unit : null), null);
            movedUnit?.startMovePath?.(msg.effects.path);
        } else if (msg.actionType === 'banzaiCharge' && msg.effects?.unitId) {
            const banzaiUnit = gameState.tiles.reduce((found, t) =>
                found || (t.unit?.id === msg.effects.unitId ? t.unit : null), null);
            if (banzaiUnit && Number.isFinite(msg.effects.fromX) && Number.isFinite(msg.effects.fromY)
                && Number.isFinite(msg.effects.destX) && Number.isFinite(msg.effects.destY)) {
                banzaiUnit.startMovePath?.(msg.effects.path || [
                    { x: msg.effects.fromX, y: msg.effects.fromY },
                    { x: msg.effects.destX, y: msg.effects.destY }
                ]);
                banzaiUnit._banzaiJump = {
                    fromX: msg.effects.fromX,
                    fromY: msg.effects.fromY,
                    toX: Number.isFinite(msg.effects.toX) ? msg.effects.toX : msg.effects.destX,
                    toY: Number.isFinite(msg.effects.toY) ? msg.effects.toY : msg.effects.destY,
                    destX: msg.effects.destX,
                    destY: msg.effects.destY,
                    startTime: performance.now(),
                    impactDelay: Math.max(180, Number(msg.effects.impactDelay) || 260)
                };
            }
        }
        if (needsGameBootstrap) startMatchRecording(gameState, { matchId: msg.matchId || undefined });
        else recordCommittedAction(gameState, {
            actionType: 'stateCorrection',
            payload: { revision: msg.revision ?? null },
            actorCampKey: campToKey(gameState.currentCamp),
            origin: 'server',
            accepted: true
        });
        if (needsGameBootstrap) {
            applyTopbarLayout();
            loadCommanderFx(gameState).catch(err => console.warn('[commanderFx] 重连加载失败:', err));
            for (const tile of gameState.tiles) {
                if (tile.unit && tile.unit.commander === 'paladin') {
                    let count = tile.unit._faith || 0;
                    if (tile.unit._smiteReady) count += tile.unit._smiteCharged ? 2 : 1;
                    spawnPaladinOrbitBeams(tile.unit.id, tile.x, tile.y, count);
                }
            }
            updateUI();
            _updateCampFlagPreviews();
            updateCampEmblems();
            renderGame();
            _checkSpectatorBanner();
            rebindGameEvents();
            rebindInputEvents();
            rebindKeyboardEvents();
            initSettingsPanel();
            initEmblemChatClicks();
        } else {
            // 服务端纠偏回滚正是投降被拒的主要路径：快照落地后立即重放未收录的本地投降。
            await reconcilePendingSurrender().catch(e => console.warn('Surrender reconcile error:', e));
            syncBoardActionBar();
            updateUI();
            _updateCampFlagPreviews();
            renderGame();
            updateCampEmblems();
            _checkSpectatorBanner();
        }
        // 重连/服务端纠偏后若正值中立回合，由驱动方客户端接手推进
        _maybeResumeNeutralTurn();
        // 联机 AI 占位席位回合同理：由房主客户端接手驱动
        _maybeResumeNetworkAiTurn();
        return;
    }

    // 避免广播回显在 AI 处理期间覆盖 gameState（本端 endTurn 链已在处理，回显多余）。
    // 本地投降尚未被服务端收录时（_localSurrenderPendingKey），即使本地已因投降提前进入
    // gameOver 也要继续接收快照，否则无法完成投降重放收敛。
    let remoteStateApplied = false;
    const heavyVolleys = (msg.actionType === 'endTurn' || (msg.actionType === 'tacticalCard' && msg.effects?.cardId === 'forceMarch'))
        && Array.isArray(msg.effects?.heavyCannonVolleys)
        ? msg.effects.heavyCannonVolleys : [];
    if (!gameState.aiActing && (!gameState.gameOver || gameState._localSurrenderPendingKey)) {
        // 飞行类攻击（鱼雷/舰载机弹流）击杀：快照落地会立即移除阵亡单位，
        // 先捕获旧实例留作残影，延迟到弹着爆炸时刻才消失（与本地端时序一致）
        if (msg.actionType === 'attack' && msg.effects?.killed && !msg.effects.isCitySiege) {
            const _ke = msg.effects;
            const _kPres = classifyAttackPresentation(_ke);
            const _kMs = _kPres === ATTACK_PRESENTATION.FIRE_AIR_STRAFE
                ? CARRIER_STRAFE_IMPACT_MS
                : _kPres === ATTACK_PRESENTATION.FIRE_TORPEDO
                    ? getTorpedoFlightMs(_ke.fromX ?? _ke.x, _ke.fromY ?? _ke.y, _ke.x, _ke.y)
                    : 0;
            const _kUnit = _kMs > 0 ? gameState.tileMap?.get(`${_ke.q},${_ke.r}`)?.unit : null;
            if (_kUnit) (gameState.unitDeathGhosts ||= []).push({ unit: _kUnit, until: performance.now() + _kMs });
        }
        // 【神谕】神罚击杀同理：残影保留到指引光束弹着时刻
        for (const pulse of (msg.actionType === 'endTurn' && msg.effects?.oraclePulses) || []) {
            if (!pulse?.smite?.killed) continue;
            const dying = gameState.tileMap?.get(`${pulse.smite.q},${pulse.smite.r}`)?.unit;
            if (dying) {
                (gameState.unitDeathGhosts ||= []).push({
                    unit: dying,
                    until: performance.now() + CELESTINE_ORACLE_PULSE_TIMING.impactMs
                });
            }
        }
        const heavyTargets = [];
        for (const hv of heavyVolleys) {
            if (hv.dodged || hv.wardBlocked) continue;
            for (const hit of [{ q: hv.toQ, r: hv.toR, killed: hv.killed }, ...(hv.splash || [])]) {
                const unit = gameState.tileMap.get(`${hit.q},${hit.r}`)?.unit;
                if (unit && (hit.unitId == null || hit.unitId === unit.id)) heavyTargets.push({ unit, hit });
            }
        }
        const airImpactDelay = msg.actionType === 'airCommand' ? AIR_COMMAND_IMPACT_DELAY_MS[msg.effects?.kind] : undefined;
        const airTargets = Number.isFinite(airImpactDelay) ? (msg.effects.results || []).flatMap(hit => {
            if (hit.dodged || hit.wardBlocked || hit.isCitySiege || hit.unitId == null) return [];
            const unit = gameState.tileMap.get(`${hit.q},${hit.r}`)?.unit;
            return unit?.id === hit.unitId ? [{ unit, hit }] : [];
        }) : [];
        const attackEffects = msg.effects;
        const isKatyusha = msg.actionType === 'attack' && attackEffects?.attackerType === 'ru_katyusha';
        const katyushaCityBefore = isKatyusha && (attackEffects.isCitySiege || attackEffects.cityDamage > 0)
            ? getCityPoolTile(gameState.tileMap.get(`${attackEffects.q},${attackEffects.r}`), gameState.tileMap) : null;
        const attackImpactDelay = msg.actionType === 'attack' && attackEffects?.smiteDmg > 0 ? replayWindupMs(attackEffects.smiteWindupMs)
            : msg.actionType === 'attack' && (attackEffects?.qixueImpactMs || attackEffects?.pursuitContactMs)
                ? (attackEffects.qixueImpactMs || attackEffects.pursuitContactMs)
            : msg.actionType === 'banzaiCharge' ? attackEffects?.impactDelay
            : msg.actionType === 'attack' && attackEffects?.attackerType === 'fr_heavy_cannon' ? HEAVY_CANNON_IMPACT_MS
            : msg.actionType === 'attack' && attackEffects?.attackerType === 'ru_katyusha' ? KATYUSHA_IMPACT_MS
            : msg.actionType === 'attack' && attackEffects?.attackerType === 'us_marine' ? DRONE_PROJECTILE_IMPACT_MS
            : msg.actionType === 'attack' && attackEffects?.attackerType === 'cpc_guerrilla' ? CULTURE_STRIKE_TIMING.normalBullet
            : 0;
        const delayedTargets = [];
        if (msg.actionType === 'cultureStrike') {
            for (const hit of attackEffects?.results || []) {
                const unit = gameState.tileMap.get(`${hit.q},${hit.r}`)?.unit;
                if (unit?.id === hit.unitId && !hit.dodged && !hit.wardBlocked) delayedTargets.push({ unit, hit, delayMs: hit.delayMs });
            }
            const hit = attackEffects?.landingMine;
            const caster = hit && gameState.tiles.find(tile => tile.unit?.id === hit.unitId)?.unit;
            if (caster) delayedTargets.push({ unit: caster, hit, delayMs: hit.delayMs, moved: true });
        }
        const healingTarget = msg.actionType === 'tacticalCard' && attackEffects?.cardId === 'heal' && attackEffects.healAmt > 0
            ? gameState.tileMap.get(`${attackEffects.q},${attackEffects.r}`)?.unit : null;
        if (attackImpactDelay && !attackEffects.dodged && !attackEffects.wardBlocked) {
            const hits = msg.actionType === 'banzaiCharge'
                ? [{ q: attackEffects.targetQ, r: attackEffects.targetR, unitId: attackEffects.targetUnitId, killed: attackEffects.killed }]
                : [...(attackEffects.isCitySiege ? [] : [{ q: attackEffects.q, r: attackEffects.r, killed: attackEffects.killed,
                    hpShares: attackEffects.katyushaHpShares }]),
                    ...(attackEffects.specializationSplashResults || []), ...(attackEffects.berserkerSplash || [])];
            for (const hit of hits) {
                const unit = gameState.tileMap.get(`${hit.q},${hit.r}`)?.unit;
                if (unit && (hit.unitId == null || hit.unitId === unit.id)) delayedTargets.push({ unit, hit, delayMs: attackImpactDelay });
            }
        }
        const isKatyushaCounter = msg.actionType === 'attack' && attackEffects?.counterType === 'ru_katyusha';
        if (msg.actionType === 'attack' && (isKatyushaCounter || ['us_marine', 'fr_heavy_cannon'].includes(attackEffects?.counterType))
            && attackEffects.counterDmg > 0) {
            const counterTarget = gameState.tileMap.get(`${attackEffects.fromQ},${attackEffects.fromR}`)?.unit;
            if (counterTarget?.id === attackEffects.attackerUnitId) {
                delayedTargets.push({ unit: counterTarget, hit: { q: attackEffects.fromQ, r: attackEffects.fromR, killed: true,
                    hpShares: attackEffects.katyushaCounterHpShares },
                    katyusha: isKatyushaCounter,
                    delayMs: isKatyushaCounter ? KATYUSHA_IMPACT_MS
                        : attackEffects.counterType === 'fr_heavy_cannon' ? HEAVY_CANNON_IMPACT_MS : DRONE_PROJECTILE_IMPACT_MS });
            }
        }
        for (const hit of attackEffects?.katyushaCounterSplash || []) {
            const unit = gameState.tileMap.get(`${hit.q},${hit.r}`)?.unit;
            if (unit?.id === hit.unitId) delayedTargets.push({ unit, hit, katyusha: true, delayMs: KATYUSHA_IMPACT_MS });
        }
        let savedFogHolds = null;
        if (msg.actionType === 'airCommand' && msg.effects?.kind === 'recon') {
            beginFogPresentationHold(gameState, getViewingCamp(), AIRSTRIKE_TARGET_PROGRESS * AIRSTRIKE_FLIGHT.durationMs);
            savedFogHolds = gameState._fogPresentationHolds || null;
        }
        applyRemoteState(msg.state, HexTile, Unit);
        if (savedFogHolds) gameState._fogPresentationHolds = savedFogHolds;
        // 远端移动/跳斩：快照落地后立即绑定起点到终点的动画路径，避免在后续 await/renderGame 期间先闪现到目的地。
        if (msg.actionType === 'move' && msg.effects?.path?.length >= 2) {
            const movedUnit = gameState.tiles.reduce((found, t) =>
                found || (t.unit?.id === msg.effects.unitId ? t.unit : null), null);
            movedUnit?.startMovePath?.(msg.effects.path);
        } else if (msg.actionType === 'banzaiCharge' && msg.effects?.unitId) {
            const banzaiUnit = gameState.tiles.reduce((found, t) =>
                found || (t.unit?.id === msg.effects.unitId ? t.unit : null), null);
            if (banzaiUnit && Number.isFinite(msg.effects.fromX) && Number.isFinite(msg.effects.fromY)
                && Number.isFinite(msg.effects.destX) && Number.isFinite(msg.effects.destY)) {
                banzaiUnit.startMovePath?.(msg.effects.path || [
                    { x: msg.effects.fromX, y: msg.effects.fromY },
                    { x: msg.effects.destX, y: msg.effects.destY }
                ]);
                banzaiUnit._banzaiJump = {
                    fromX: msg.effects.fromX,
                    fromY: msg.effects.fromY,
                    toX: Number.isFinite(msg.effects.toX) ? msg.effects.toX : msg.effects.destX,
                    toY: Number.isFinite(msg.effects.toY) ? msg.effects.toY : msg.effects.destY,
                    destX: msg.effects.destX,
                    destY: msg.effects.destY,
                    startTime: performance.now(),
                    impactDelay: Math.max(180, Number(msg.effects.impactDelay) || 260)
                };
            }
        }
        const volleyStartedAt = performance.now();
        if (msg.actionType === 'cultureStrike') {
            cultureStrikeStartedAt = volleyStartedAt;
            replayFloatTexts(attackEffects?.floatTexts, { startedAt: cultureStrikeStartedAt });
        }
        if (msg.actionType === 'airCommand' && msg.effects?.kind === 'airdrop') {
            const { targetQ, targetR, results } = msg.effects;
            const tile = gameState.tileMap.get(`${targetQ},${targetR}`);
            if (tile?.unit && tile.unit.id === results?.[0]?.unitId) startAirdropPresentation(tile);
        }
        if (msg.actionType === 'tacticalCard' && msg.effects?.cardId === 'airdrop') {
            const { x, y, q, r, burnDisplayName } = msg.effects;
            const tile = q != null ? gameState.tileMap.get(`${q},${r}`) : gameState.tiles.find(t => t.x === x && t.y === y);
            spawnCardUseEffect('airdrop', LOGICAL_W / 2, LOGICAL_H / 2, false, 0, 0, burnDisplayName || null);
            if (tile?.unit) startAirdropPresentation(tile, {
                delayMs: BURN_MS,
                onLand: (landingTile, unit) => {
                    if (!landingTile.isCity) return;
                    if (unit.camp !== landingTile.camp) updateDistrictColor(landingTile, unit.camp, unit);
                    else for (const t of gameState.tiles) {
                        if (t.districtId === landingTile.districtId) t.setCampWithFade(unit.camp);
                    }
                    spawnExplosionParticles(landingTile.x, landingTile.y, '#ffd700', 12);
                    spawnGoldParticles(landingTile.x, landingTile.y);
                }
            });
        }
        if (isKatyusha || isKatyushaCounter) {
            katyushaStartedAt = volleyStartedAt;
            if (katyushaCityBefore) {
                const pool = gameState.tileMap.get(`${katyushaCityBefore.q},${katyushaCityBefore.r}`);
                if (pool) stageKatyushaHealth(pool, katyushaCityBefore.hp, pool.hp, volleyStartedAt);
            }
        }
        if (msg.actionType === 'attack' && attackEffects?.attackerType === 'us_marine') {
            const capturedTile = gameState.tileMap.get(`${attackEffects.q},${attackEffects.r}`);
            const occupant = capturedTile?.unit;
            if (occupant?.id === attackEffects.attackerUnitId) {
                occupant.startMovePath?.([{ x: attackEffects.fromX, y: attackEffects.fromY },
                    { x: capturedTile.x, y: capturedTile.y }], { delayMs: DRONE_PROJECTILE_IMPACT_MS });
            }
        }
        if (healingTarget) {
            const unit = gameState.tileMap.get(`${attackEffects.q},${attackEffects.r}`)?.unit;
            if (unit?.id === healingTarget.id) {
                unit.displayHp = healingTarget.displayHp;
                unit._hpBarDelayUntil = volleyStartedAt + BURN_MS;
            }
        }
        for (const { unit, hit, delayMs, katyusha, moved } of delayedTargets) {
            const lastDamagingShot = hit.killed ? hit.hpShares?.findLastIndex(damage => damage > 0) : undefined;
            const impactAt = volleyStartedAt + (KATYUSHA_IMPACT_TIMES[lastDamagingShot] ?? delayMs);
            const current = gameState.tileMap.get(`${hit.q},${hit.r}`)?.unit;
            if (current?.id === unit.id) {
                current.displayHp = unit.displayHp;
                current._displayShield = unit._displayShield;
                current._hpBarDelayUntil = impactAt;
                if (isKatyusha || katyusha) stageKatyushaHealth(current, unit.hp, current.hp, volleyStartedAt, hit.hpShares);
            } else if (hit.killed) {
                if (isKatyusha || katyusha) stageKatyushaHealth(unit, unit.hp, 0, volleyStartedAt, hit.hpShares);
                if (moved) unit.tile = gameState.tileMap.get(`${hit.q},${hit.r}`) ?? unit.tile;
                const hold = attackEffects?.pursuitContactMs != null && unit.id === attackEffects.targetUnitId ? COMMANDER_CONTACT_HOLD_MS : 0;
                (gameState.unitDeathGhosts ||= []).push({ unit, until: impactAt + hold });
            }
        }
        if (cultureStrikeStartedAt !== undefined) presentCultureStrike(gameState, attackEffects, cultureStrikeStartedAt);
        if (Number.isFinite(airImpactDelay)) {
            const impactAt = volleyStartedAt + airImpactDelay;
            for (const { unit, hit } of airTargets) {
                const current = gameState.tileMap.get(`${hit.q},${hit.r}`)?.unit;
                if (current?.id === unit.id) {
                    current.displayHp = unit.displayHp;
                    current._displayShield = unit._displayShield;
                    current._hpBarDelayUntil = impactAt;
                } else if (hit.killed) {
                    (gameState.unitDeathGhosts ||= []).push({ unit, until: impactAt });
                }
            }
            for (const { q, r, unitId } of msg.effects.fireSeaCoords || []) {
                const tile = gameState.tileMap.get(`${q},${r}`);
                if (tile?.unit?.id === unitId && tile.unit.fireSea) tile.unit._fireSeaVisualDelayUntil = impactAt;
            }
        }
        if (heavyVolleys.length > 0) {
            const heavyOffsetMs = msg.actionType === 'tacticalCard' ? BURN_MS : 0;
            const heavyImpactAt = volleyStartedAt + heavyOffsetMs + HEAVY_CANNON_IMPACT_MS;
            for (const { unit, hit } of heavyTargets) {
                const current = gameState.tileMap.get(`${hit.q},${hit.r}`)?.unit;
                if (current?.id === unit.id) {
                    current.displayHp = unit.displayHp;
                    current._displayShield = unit._displayShield;
                    current._hpBarDelayUntil = heavyImpactAt;
                } else if (hit.killed && !gameState.unitDeathGhosts?.some(ghost => ghost.unit.id === unit.id)) {
                    unit._hpBarDelayUntil = heavyImpactAt;
                    (gameState.unitDeathGhosts ||= []).push({ unit, until: heavyImpactAt });
                }
            }
            if (msg.actionType === 'endTurn') {
                for (const hv of heavyVolleys) {
                    spawnHeavyCannonShell(hv.fromX, hv.fromY, hv.toX, hv.toY, hv.isCrit, null, {
                        startedAt: volleyStartedAt, dodged: hv.dodged, wardBlocked: hv.wardBlocked, splash: hv.splash
                    });
                }
            }
        }
        if (heavyVolleys.length > 0) {
            replayFloatTexts(msg.effects.floatTexts, { startedAt: volleyStartedAt });
        }
        remoteStateApplied = true;
        await loadCommanderFx(gameState).catch(err => console.warn('[commanderFx] 状态同步加载失败:', err));
        // 远端快照落地后核对本地投降是否已被收录，未收录则幂等重放并重新广播。
        await reconcilePendingSurrender().catch(e => console.warn('Surrender reconcile error:', e));
        syncBoardActionBar();
        updateUI();
        renderGame();
    }

    let remoteActionId=null;
    if (remoteStateApplied) {
        const originCamp = roleToCamp(msg.originRole);
        remoteActionId=recordCommittedAction(gameState, {
            actionType: msg.actionType,
            payload: msg.effects,
            actorCampKey: campToKey(originCamp),
            origin: 'remote',
            originRole: msg.originRole || null,
            accepted: true,
            remoteEvents: msg.effects?.matchEvents || null
        })?.actionId;
    }

    // 三人模式：检查本地玩家是否已投降，显示观战横幅
    _checkSpectatorBanner();

    if (Array.isArray(msg.effects?.kmtStrongholdFx)) {
        for (const event of msg.effects.kmtStrongholdFx) emit('fx:kmtStrongholdImpact', event);
    }
    if (Array.isArray(msg.effects?.freeResistanceFx)) {
        for (const event of msg.effects.freeResistanceFx) emit('fx:freeResistance', event);
    }
    if (Array.isArray(msg.effects?.historicalFx)) {
        for (const event of msg.effects.historicalFx) emit('fx:historicalPassive', event);
    }

    if (gameState.gameOver && !wasGameOver) {
        setTimeout(() => triggerVictoryEffect(), 1500);
        return;
    }

    const e = msg.effects;
    if (cultureStrikeStartedAt === undefined) {
        _playActionPresentation(msg.actionType, e, { katyushaStartedAt, heavyVolleys, applyCardSideEffects: true, remoteActionId });
    }

    // 对手 endTurn 把回合推进到中立（或投降直切中立）：驱动方客户端在此接手执行中立 AI
    _maybeResumeNeutralTurn();
    // 对手 endTurn 把回合推进到 AI 占位席位：房主客户端在此接手驱动 AI 回合
    _maybeResumeNetworkAiTurn();
}

// Replays keep their recorded cadence (before or after the held beat).
const replayWindupMs = ms => [COMMANDER_WINDUP_MS,COMMANDER_GATHER_MS].includes(ms) ? ms : 244;

function _playActionPresentation(actionType, e, { katyushaStartedAt = undefined, heavyVolleys = [], applyCardSideEffects = true, actorCampKey = null, remoteActionId = null } = {}) {
    const delayedDamageText=(tile,amount,delayMs,flags={})=>{
        if(!e?.damageResolvedAtImpact)return; // Legacy messages already contain the numbers.
        const record=enqueueResultFloatText({x:tile.x,y:tile.y,q:tile.q,r:tile.r,result:'damage',amount,...flags},
            {broadcast:false, stagger:flags.tone !== 'orbital'});
        recordDeferredDamageText(gameState,remoteActionId,record,delayMs);
    };
    const damageSourceCampKey=e?.damageSourceCampKey || actorCampKey;
    const airCardDamageOptions=damageResult=>{
        if(!damageResult)return {source:'ranged',eagleAirForceCampKey:campToKey(gameState.currentCamp)};
        const attacker=gameState.tiles.find(tile=>tile.unit?.commander==='colonel'
            && tile.unit.hp>0 && campToKey(tile.unit.camp)===damageSourceCampKey)?.unit || null;
        return {source:'air',attacker,sourceCampKey:damageSourceCampKey,
            eagleAirForceCampKey:damageSourceCampKey,damageResult};
    };
    for (const event of e?.eagleSynergyEvents || []) emit('fx:eagleSynergy',event);
    if (actionType === 'cultureStrike') {
        const startedAt = performance.now();
        presentCultureStrike(gameState, e, startedAt);
        replayFloatTexts(e?.floatTexts, { startedAt });
        return;
    }
    // 法式重炮回合初齐射的浮字已随快照后的弹道同时入队。
    if (e?.floatTexts && heavyVolleys.length === 0) {
        const windup = replayWindupMs(e.smiteWindupMs);
        const texts = actionType === 'attack' && e.smiteDmg > 0
            ? e.floatTexts.map(ft => ({ ...ft,
                ...(ft.kind === 'dodge' && {evadeImpactDelayMs: windup + (ft.evadeImpactDelayMs ?? ft.delayMs ?? 0)}),
                ...(Number.isFinite(ft.shieldContactDelayMs) && {shieldContactDelayMs: windup + ft.shieldContactDelayMs}),
                delayMs: isMagicDamageFloat(ft) ? windup : windup + (ft.delayMs || 0) }))
            : e.floatTexts;
        replayFloatTexts(texts, { startedAt: katyushaStartedAt });
    }
    switch (actionType) {
        case 'move':
            playSound('move');
            if (e) {
                const movedUnit = gameState.tiles.reduce((found, t) =>
                    found || (t.unit?.id === e.unitId ? t.unit : null), null);
                if (movedUnit && e.path && !movedUnit.movePath) {
                    movedUnit.startMovePath(e.path);
                    if (e.marineLanding) emit('fx:marineLanding', { ...e, x: movedUnit.tile.x, y: movedUnit.tile.y, delayMs: movedUnit.movePathDuration });
                } else if (movedUnit && e.marineLanding) {
                    emit('fx:marineLanding', { ...e, x: movedUnit.tile.x, y: movedUnit.tile.y, delayMs: movedUnit.movePathDuration || 0 });
                }
                if (e.capturedCity) {
                    const cc = e.capturedCity;
                    const cityTile = gameState.tileMap.get(`${cc.q},${cc.r}`);
                    if (cityTile && cc.campKey) {
                        forceDistrictFade(cityTile, campFromKey(cc.campKey, gameState) || cityTile.camp);
                    }
                }
                if (e.cmdFx) {
                    spawnCommanderSkillEffect(e.cmdFx.x, e.cmdFx.y, e.cmdFx.glyph, e.cmdFx.label);
                }
                if (e.mineTrigger) {
                    spawnDirectionalParticles(e.mineTrigger.x, e.mineTrigger.y + 10, e.mineTrigger.x, e.mineTrigger.y - 50, '#ff4400', 20);
                    spawnDirectionalParticles(e.mineTrigger.x, e.mineTrigger.y + 10, e.mineTrigger.x, e.mineTrigger.y - 50, '#ffaa00', 12);
                    spawnExplosionParticles(e.mineTrigger.x, e.mineTrigger.y, '#664400', 8);
                    triggerScreenShake(6, 250);
                    playSound('attack');
                    // 伤害数字由 e.floatTexts 统一重放
                }
            }
            break;
        case 'endTurn':
            // The live network path already stages these with the incoming snapshot.
            if (!applyCardSideEffects) {
                for (const volley of e?.heavyCannonVolleys || []) {
                    if (!volley || !Number.isFinite(volley.fromX) || !Number.isFinite(volley.toX)) continue;
                    spawnHeavyCannonShell(volley.fromX, volley.fromY, volley.toX, volley.toY, volley.isCrit, null, volley);
                }
            }
            playSound('turnEnd');
            triggerTurnFlash(gameState.currentCamp.color);
            // 只重播亡魂演出，伤害跳字沿用 floatTexts，魂卒已经存在于快照中。
            if (Array.isArray(e?.soulRites)) for (const rite of e.soulRites) emit('fx:soulRite', rite);
            // 重放回合将领特效（铁卫治疗、尚书屯田等）
            if (e && e.cmdFxList) {
                for (const fx of e.cmdFxList) {
                    spawnCommanderSkillEffect(fx.x, fx.y, fx.glyph, fx.label);
                    if (fx.glyph === '💥' && fx.label === '殉道') playSound('explosion');
                }
            }
            // 重放殉道者爆炸等将领产生的伤害数字 —— 已由 e.floatTexts 统一重放
            // 重放牧师圣链治疗特效
            if (e && e.healingChains) {
                for (const hc of e.healingChains) {
                    spawnHealingChain(hc.fromX, hc.fromY, hc.toX, hc.toY);
                }
            }
            // 重放雨天环境落雷（伤害已随状态快照同步，伤害数字由 e.floatTexts 重放，此处只放特效）
            if (e && e.rainLightning) {
                for (const s of (e.rainLightning.strikes || [])) {
                    spawnLightningStrike(s.x, s.y);
                }
                for (const a of (e.rainLightning.ambient || [])) spawnLightningStrike(a.x, a.y);
                if ((e.rainLightning.strikes || []).length || (e.rainLightning.ambient || []).length) playSound('lightning');
            }
            // 重放塞莱斯廷圣国【神谕】脉冲（状态已随快照同步，此处只放特效与浮字）
            if (e && e.oraclePulses) {
                for (const pulse of e.oraclePulses) {
                    // 阶段跃迁时触发 Hero（stageChanged 由 resolveOraclePulse 检测）
                    if (pulse.stageChanged) {
                        emit('fx:celestineOracle', {
                            presentationEventId: 'celestine:' + pulse.campKey + ':' + pulse.stage,
                            stage: pulse.stage,
                            campKey: pulse.campKey,
                            activeRounds: pulse.activeRounds
                        });
                    }
                    // 脉冲表现事件
                    if (pulse.smite || pulse.shield) {
                        const statueAnchor = getOracleStatueAnchor(gameState, pulse.campKey);
                        emit('fx:celestineOraclePulse', {
                            ...pulse,
                            statueX: statueAnchor?.x,
                            statueY: statueAnchor?.y
                        });
                    }
                }
            }
            if (e?.eagleSupplyEvent?.goldAwarded > 0) {
                emit('fx:eagleSynergy', e.eagleSupplyEvent);
            }
            // 重放诺克提斯【血月·月蚀】放血浮字（血量已随快照同步，此处只放浮字/特效）
            if (e && e.bloodMoonBleeds) {
                for (const h of e.bloodMoonBleeds) {
                    if (h.x == null) continue;
                    gameState.damageTexts.push({
                        x: h.x, y: h.y, value: h.resolvedDamage ?? h.dmg, damageType: MAGIC_DAMAGE,
                        timeLeft: 1000, lastUpdate: performance.now()
                    });
                }
                const remoteAnchor = e.bloodMoonAnchor || gameState._bloodMoonAnchor || null;
                const remoteRising = !!e.bloodMoonRising;
                if (remoteRising && remoteAnchor) {
                    gameState._bloodMoonAnchor = remoteAnchor;
                }
                emit('fx:noctisBloodMoonBleed', {
                    presentationEventId: `bloodMoon:remote:${gameState.turnCounter}`,
                    rising: remoteRising, hits: e.bloodMoonBleeds,
                    anchor: remoteAnchor,
                    campKey: remoteAnchor?.campKey || null
                });
            }
            // 德国【焦土空袭】火海回合开始灼烧特效
            if (e?.fireSeaTicks?.length) {
                for (const tick of e.fireSeaTicks) {
                    if (Number.isFinite(tick?.x) && Number.isFinite(tick?.y)) {
                        spawnExplosionParticles(tick.x, tick.y, '#ff6a00', 10);
                    }
                }
            }
            // 天衡【日月天衡】：远端重放充能触发后的 Hero 动画
            if (e && e.sunMoonTrigger) {
                emit('fx:tianhengBorrowDay', {
                    presentationEventId: `sunMoon:remote:${gameState.turnCounter}`,
                    campKey: e.sunMoonTrigger.campKey,
                    affectedIds: e.sunMoonTrigger.affectedIds || []
                });
            }
            break;
        case 'tacticalCard':
            if (e && e.cardId !== 'airdrop') {
                // 烧牌动画（观战者：中央淡入+燃烧）
                spawnCardUseEffect(e.cardId, LOGICAL_W / 2, LOGICAL_H / 2, false, 0, 0, e.burnDisplayName || null);
                // 具体特效延迟 1.6s 后播放（与烧牌结束对齐）
                const cardType = e.cardId;
                setTimeout(() => {
                    switch (cardType) {
                        case 'lightning': {
                            const lt = e.q != null ? gameState.tileMap.get(`${e.q},${e.r}`) : gameState.tiles.find(t => t.x === e.x && t.y === e.y);
                            if (applyCardSideEffects && lt && lt.unit && e.dmg) {
                                // 统一伤害入口：魔法伤害绕过护盾，击杀清理由 applyDamage 处理。
                                // 伤害数字由 e.floatTexts 重放；弹着派生跳字（临终迸发/殉道等）
                                // 两端各自推导（仅显示，不进广播捕获，避免漏进下次广播变幽灵跳字）
                                setFloatTextCaptureSuppressed(true);
                                try {
                                    const dc = lt.unit.camp;
                                    const damageResult=e.damageResolvedAtImpact ? {} : undefined;
                                    const killed = lt.unit.applyDamage(e.dmg, damageResult
                                        ? {source:'true',sourceCampKey:damageSourceCampKey,damageResult}
                                        : {source:'true'});
                                    if (damageResult) delayedDamageText(lt,damageResult.amount,BURN_MS,{damageType:damageResult.damageType,timeLeft:1000});
                                    if (killed) {
                                        const dck = campToKey(dc);
                                        gameState.killCount[dck] = (gameState.killCount[dck] || 0) + 1;
                                    }
                                } finally {
                                    setFloatTextCaptureSuppressed(false);
                                }
                            }
                            playSound('lightning');
                            spawnLightningStrike(e.x, e.y);
                            triggerScreenShake(10, 350);
                            break;
                        }
                        case 'heal': {
                            if (e.healAmt > 0) {
                                // 治疗数字由 e.floatTexts 统一重放
                                spawnHealParticles(e.x, e.y);
                                triggerHealFlash(e.x, e.y);
                            }
                            if (e.purifiedPoison && !e.floatTexts?.some(t=>t.tone==='statusRemoved'&&t.text==='解除中毒')) {
                                enqueueResultFloatText({
                                    result:'statusRemoved',status:'poison',x:e.x,y:e.y,q:e.q,r:e.r
                                },{gs:gameState,broadcast:false});
                            }
                            break;
                        }
                        case 'poison':
                            if (e.wardBlocked) break;
                            if (e.poisoned !== false) {
                                // Old recordings do not have a serialized poison result.
                                if (!e.floatTexts?.some(t=>t.kind==='status'&&t.tone==='poison')) {
                                    enqueueResultFloatText({
                                        result:'statusApplied',status:'poison',before:0,after:1,x:e.x,y:e.y,q:e.q,r:e.r
                                    },{broadcast:false});
                                }
                                spawnExplosionParticles(e.x, e.y, '#6ea52c', 14);
                            }
                            break;
                        case 'shield': {
                            const st = e.q != null ? gameState.tileMap.get(`${e.q},${e.r}`) : gameState.tiles.find(t => t.x === e.x && t.y === e.y);
                            if (applyCardSideEffects && st && st.unit) {
                                st.unit._shield += 50;
                                st.unit._shieldMax = Math.max(st.unit._shieldMax, st.unit._shield);
                                st.unit._shieldTurns = 3;
                            }
                            break;
                        }
                        case 'mgNest': {
                            const mgTile = e.q != null ? gameState.tileMap.get(`${e.q},${e.r}`) : gameState.tiles.find(t => t.x === e.x && t.y === e.y);
                            if (mgTile && mgTile.unit) mgTile.unit._airdropWaiting = false;
                            spawnRecruitEffect(e.x, e.y);
                            triggerRecruitFlash(e.x, e.y);
                            break;
                        }
                        case 'imprison':
                            spawnCommanderSkillEffect(e.x, e.y, '🔗', '禁锢');
                            break;
                        case 'forceMarch': {
                            const fm = e.q != null ? gameState.tileMap.get(`${e.q},${e.r}`) : gameState.tiles.find(t => t.x === e.x && t.y === e.y);
                            if (applyCardSideEffects && fm && fm.unit) {
                                fm.unit.canAct = true;
                                fm.unit.remainingMP += 2;
                            }
                            for (const hv of e.heavyCannonVolleys || []) {
                                if (!hv || !Number.isFinite(hv.fromX) || !Number.isFinite(hv.toX)) continue;
                                spawnHeavyCannonShell(hv.fromX, hv.fromY, hv.toX, hv.toY, hv.isCrit, null, {
                                    dodged: hv.dodged, wardBlocked: hv.wardBlocked, splash: hv.splash
                                });
                            }
                            break;
                        }
                        case 'orbitalStrike': {
                            const oResults = e.orbitalStrikeResults || [];
                            // 与本地同一节拍：光束压制三段小额 + 光环落地引爆主伤害
                            const ORBITAL_STRIKE_START_DELAY_MS = BURN_MS;
                            const orbitalEvasions = new Map();
                            const applyRemoteOrbitalTick = (tickIndex, isFinal) => {
                                // 分段伤害数字由 e.floatTexts 重放；弹着派生跳字两端各自推导（仅显示，不进广播捕获）
                                setFloatTextCaptureSuppressed(true);
                                try {
                                    for (const r of oResults) {
                                        const tile = gameState.tileMap.get(`${r.q},${r.r}`);
                                        if (!tile) continue;
                                        const tickDmg = r.ticks?.[tickIndex] || 0;
                                        if (tickDmg <= 0) continue;
                                        if (applyCardSideEffects && tile.unit) {
                                            const victim=tile.unit, dc=victim.camp;
                                            const damageResult=e.damageResolvedAtImpact ? {} : undefined;
                                            if (damageResult && !orbitalEvasions.has(victim.id)) {
                                                orbitalEvasions.set(victim.id, Boolean(victim.tryIrisBloodlineDodge(gameState,{
                                                    source:'ranged',sourceCampKey:damageSourceCampKey,
                                                    durationMs:ORBITAL_STRIKE_TICK_DELAYS_MS.at(-1)-ORBITAL_STRIKE_TICK_DELAYS_MS[tickIndex]+250
                                                })));
                                            }
                                            const killed = !orbitalEvasions.get(victim.id) && victim.applyDamage(tickDmg, damageResult
                                                ? {source:'ranged',sourceCampKey:damageSourceCampKey,skipIrisBloodline:true,damageResult}
                                                : {source:'ranged'});
                                            if (damageResult) delayedDamageText(tile,damageResult.amount,
                                                BURN_MS+ORBITAL_STRIKE_TICK_DELAYS_MS[tickIndex],orbitalDamageStyle(isFinal));
                                            if (killed) {
                                                const dck = campToKey(dc);
                                                gameState.killCount[dck] = (gameState.killCount[dck] || 0) + 1;
                                            }
                                        }
                                        // 远端重放：无驻军的城市/城郭格在最终段结算结构伤害
                                        if (applyCardSideEffects && r.isCitySiege && isFinal && !tile.unit
                                            && (tile.isCity || tile.isUrban) && (Number(tile.hp) || 0) > 0) {
                                            const pool=getCityPoolTile(tile,gameState.tileMap)||tile, before=pool.hp;
                                            if(damageCityWithFeedback(tile,r.dmg,gameState,{broadcast:false,
                                                onDisabled:(entry,beat)=>recordDeferredResultFloatText(gameState,remoteActionId,entry,
                                                    BURN_MS+ORBITAL_STRIKE_TICK_DELAYS_MS[tickIndex]+beat)
                                            })<before)
                                                delayedDamageText(tile,r.dmg,BURN_MS+ORBITAL_STRIKE_TICK_DELAYS_MS[tickIndex],
                                                    {...orbitalDamageStyle(true),isCityDamage:true});
                                        }
                                        spawnOrbitalImpact(tile.x, tile.y, isFinal);
                                    }
                                } finally {
                                    setFloatTextCaptureSuppressed(false);
                                }
                                shakeOrbitalImpact(isFinal);
                            };
                            setTimeout(() => {
                                spawnOrbitalBeam(e.x, e.y);
                                playSound('lightning');
                                ORBITAL_STRIKE_TICK_DELAYS_MS.forEach((tickAt, tickIndex) => {
                                    const isFinal = tickIndex === ORBITAL_STRIKE_TICK_DELAYS_MS.length - 1;
                                    setTimeout(() => {
                                        if (isFinal) playSound('explosion');
                                        applyRemoteOrbitalTick(tickIndex, isFinal);
                                    }, tickAt);
                                });
                            }, ORBITAL_STRIKE_START_DELAY_MS);
                            break;
                        }
                        case 'airlift': {
                            // 传送已随 state 同步，远端重放空运动画（落地前隐藏该单位）
                            const aUnit = e.unitId ? gameState.tiles.reduce((f, t) => f || (t.unit?.id === e.unitId ? t.unit : null), null) : null;
                            const fromX = e.fromX != null ? e.fromX : e.x;
                            const fromY = e.fromY != null ? e.fromY : e.y - 100;
                            const landAt = spawnAirliftEffect(fromX, fromY, e.x, e.y, { color: aUnit ? aUnit.camp.color : '#8ab4ff', q: e.q, r: e.r });
                            if (aUnit) aUnit._airliftLandAt = landAt;
                            break;
                        }
                        case 'diveStrafe': {
                            // E4 空军上校：伤害在本地延迟结算，远端同样在此结算以保持一致
                            playSound('airstrike');
                            spawnAirstrikeEffect(e.x, e.y, [{ q: e.q, r: e.r, dmg: e.dmg }], 'diveStrafe', e.q, e.r, null, null, null, performance.now(), { antiAir: e.antiAir });
                            setTimeout(() => {
                                playSound('machinegun');
                                const tx = e.x, ty = e.y;
                                for (let i = 0; i < 20; i++) {
                                    setTimeout(() => {
                                        const muzzle = getDiveStrafeMuzzlePosition(tx, ty, 600 + i * 20);
                                        spawnStrafeTracer(muzzle.x, muzzle.y, tx, ty);
                                    }, i * 20);
                                }
                            }, 600);
                            setTimeout(() => {
                                const dt = e.q != null ? gameState.tileMap.get(`${e.q},${e.r}`) : null;
                                // 伤害数字由 e.floatTexts 重放；弹着派生跳字两端各自推导（仅显示，不进广播捕获）
                                setFloatTextCaptureSuppressed(true);
                                try {
                                    if (applyCardSideEffects && dt && dt.unit && e.dmg) {
                                        const dc = dt.unit.camp;
                                        const _isCmdR = !!dt.unit.commander;
                                        // 鹰链：上校空军卡为延迟结算路径，出卡方即当前回合阵营
                                        const damageResult=e.damageResolvedAtImpact ? {} : undefined;
                                        const killed = dt.unit.applyDamage(e.dmg, airCardDamageOptions(damageResult));
                                        if (damageResult) delayedDamageText(dt,damageResult.amount,BURN_MS+1200,{timeLeft:900});
                                        if (killed) {
                                            const dck = campToKey(dc);
                                            gameState.killCount[dck] = (gameState.killCount[dck] || 0) + 1;
                                            const _colR = gameState.tiles.reduce((f, t) => f || (t.unit && t.unit.commander === 'colonel' && t.unit.camp !== dc && campToKey(t.unit.camp) !== 'neutral' && t.unit.hp > 0 ? t.unit : null), null);
                                            if (_colR) reapColonelKill(_colR, _isCmdR);
                                        }
                                    }
                                } finally {
                                    setFloatTextCaptureSuppressed(false);
                                }
                                spawnExplosionParticles(e.x, e.y, '#ff8800', 15);
                                triggerScreenShake(6, 300);
                            }, 1200);
                            break;
                        }
                        case 'carpetBomb': {
                            const cResults = e.carpetBombResults || [];
                            playSound('airstrike');
                            spawnAirstrikeEffect(e.x, e.y, cResults, 'carpetBomb', e.q, e.r, null, null, null, performance.now(), { antiAir: e.antiAir });
                            setTimeout(() => {
                                playSound('explosion');
                                // 伤害数字由 e.floatTexts 重放；弹着派生跳字两端各自推导（仅显示，不进广播捕获）
                                setFloatTextCaptureSuppressed(true);
                                try {
                                    for (const r of cResults) {
                                        const tile = gameState.tileMap.get(`${r.q},${r.r}`);
                                        if (!tile) continue;
                                        spawnExplosionParticles(tile.x, tile.y, '#ff8800', 10);
                                        // 仅对有单位的地块结算伤害（空地不显示伤害数字）
                                        if (applyCardSideEffects && tile.unit && r.dmg) {
                                            const dc = tile.unit.camp;
                                            const _isCmdR = !!tile.unit.commander;
                                            // 鹰链：上校空军卡为延迟结算路径，出卡方即当前回合阵营
                                            const damageResult=e.damageResolvedAtImpact ? {} : undefined;
                                            const killed = tile.unit.applyDamage(r.dmg, airCardDamageOptions(damageResult));
                                            if (damageResult) delayedDamageText(tile,damageResult.amount,BURN_MS+1200,{timeLeft:900});
                                            if (killed) {
                                                const dck = campToKey(dc);
                                                gameState.killCount[dck] = (gameState.killCount[dck] || 0) + 1;
                                                const _colR = gameState.tiles.reduce((f, t) => f || (t.unit && t.unit.commander === 'colonel' && t.unit.camp !== dc && campToKey(t.unit.camp) !== 'neutral' && t.unit.hp > 0 ? t.unit : null), null);
                                                if (_colR) reapColonelKill(_colR, _isCmdR);
                                            }
                                        }
                                    }
                                } finally {
                                    setFloatTextCaptureSuppressed(false);
                                }
                                triggerScreenShake(8, 400);
                            }, 1200);
                            break;
                        }
                        case 'landmine':
                            // 非己方视角不能暴露地雷布设位置；仅在录像回放的己方/全知视角显示布设标记
                            if (gameState._replayMode && Number.isFinite(e.x) && Number.isFinite(e.y)) {
                                const viewerKey = campToKey(getViewingCamp());
                                if (gameState.omniscientView === true || (actorCampKey && viewerKey === actorCampKey)) {
                                    const mineName = e.mineType === 'water' ? '水雷' : '地雷';
                                    spawnCommanderSkillEffect(e.x, e.y, e.mineType === 'water' ? '⚓' : '💣', mineName);
                                }
                            }
                            break;
                        case 'commanderDeploy':
                            playSound('recruit');
                            spawnCommanderSkillEffect(e.x, e.y);
                            if (e.commander === 'minister') {
                                const cmdTile = e.q != null ? gameState.tileMap.get(`${e.q},${e.r}`) : null;
                                if (cmdTile && cmdTile.isCity) spawnMinisterDominionRing(e.x, e.y);
                            }
                            break;
                    }
                }, 1600);
            }
            break;
        case 'attack': {
            const attackPrevented = e?.dodged || e?.wardBlocked;
            const windupAt = performance.now();
            const qixueWindup = replayWindupMs(e?.qixueWindupMs), smiteWindup = replayWindupMs(e?.smiteWindupMs);
            const caster = (e?.berserkerQixue || e?.smiteDmg > 0 || e?.pursuitContactMs != null)
                ? gameState.tiles.find(tile => tile.unit?.id === e.attackerUnitId)?.unit : null;
            const spec = e && { fromX: e.fromX ?? e.x, fromY: e.fromY ?? e.y, x: e.x, y: e.y, q: e.q, r: e.r,
                sourceId: e.attackerUnitId, sourceUnit: caster, targetId: e.targetUnitId, charged: e.smiteLabel === '至圣斩·誓约' };
            const qixueRelease = e?.berserkerQixue
                ? e.qixueReleaseMs ?? (e.qixueImpactMs >= qixueWindup
                    ? classifyAttackPresentation(e) === ATTACK_PRESENTATION.ASSAULT ? qixueWindup - 35 : qixueWindup : 0)
                : 0;
            if (qixueRelease && spec) {
                presentCommanderWindup('qixue', { ...spec, at: windupAt, windupMs: qixueWindup });
                if (!attackPrevented) presentCommanderContact('qixue', { ...spec, at: windupAt + (e.qixueImpactMs || qixueWindup) });
            }
            const pursuitRelease=e?.pursuitContactMs != null && e?.pursuitReleaseMs===COMMANDER_PURSUIT_RELEASE_MS
                && e.pursuitContactMs>=e.pursuitReleaseMs ? e.pursuitReleaseMs : 0;
            if (spec && e?.pursuitContactMs != null && !attackPrevented) {
                if(pursuitRelease) presentCommanderWindup('pursuit',{...spec,at:windupAt});
                presentCommanderContact('pursuit',{ ...spec, at: windupAt + e.pursuitContactMs,
                    pursuitReleaseMs:pursuitRelease ? 0 : e.pursuitReleaseMs===COMMANDER_PURSUIT_RELEASE_MS
                        ? COMMANDER_PURSUIT_RELEASE_MS : COMMANDER_PURSUIT_GATHER_MS });
            }
            const actionBoard = gameState.tiles;
            const later = (fn, ms) => ms ? setTimeout(() => { if (gameState.tiles === actionBoard) fn(); }, ms) : fn();
            // 地面/海军攻城：状态已随快照同步，这里只重放轻量的爆炸/伤害数字，不进普通单位对战的整套重放逻辑。
            if (e?.isCitySiege) {
                // 攻城开火动画需与攻击方本地表现一致（鱼雷/炮击/扫射/近战），此前只弹一个通用爆炸，
                // 导致观战端看到城市掉血却看不到对应的开火表现。伤害数字与城市HP由快照权威给出。
                const _sPres = classifyAttackPresentation(e);
                const _sCrit = !!e.isCrit;
                const _sFromX = e.fromX ?? e.x, _sFromY = e.fromY ?? e.y;
                const showSiege = () => {
                if (_sPres === ATTACK_PRESENTATION.FIRE_AIR_STRAFE) {
                    // 航母扫射空城：与主机端一致的俯冲扫射表现，伤害数字延迟到子弹流抵达
                    playSound('airstrike');
                    spawnAirstrikeEffect(e.x, e.y, [{ q: e.q, r: e.r, dmg: e.damage }], 'diveStrafe', e.q, e.r, null, null, null, performance.now(), { antiAir: e.antiAir });
                    setTimeout(() => {
                        playSound('machinegun');
                        for (let i = 0; i < 12; i++) {
                            setTimeout(() => {
                                const muzzle = getDiveStrafeMuzzlePosition(e.x, e.y, 500 + i * 24);
                                spawnStrafeTracer(muzzle.x, muzzle.y, e.x, e.y);
                            }, i * 24);
                        }
                    }, 500);
                    if (!attackPrevented) later(() => {
                        if (_sCrit) {
                            const muzzle = getDiveStrafeMuzzlePosition(e.x, e.y, CARRIER_STRAFE_IMPACT_MS - 100);
                            triggerPhysicalCriticalImpact(e.x, e.y, muzzle.x, muzzle.y, 'shot');
                        }
                        triggerScreenShake(_sCrit ? 6 : 3, _sCrit ? 200 : 120);
                    }, CARRIER_STRAFE_IMPACT_MS);
                    // 伤害数字由 e.floatTexts 统一重放（含子弹流抵达延迟）
                    return;
                }
                if (_sPres !== ATTACK_PRESENTATION.FIRE_TORPEDO
                    && e.attackerType !== 'fr_heavy_cannon' && e.attackerType !== 'ru_katyusha'
                    && e.attackerType !== 'cpc_guerrilla') {
                    playSound(_sPres === ATTACK_PRESENTATION.FIRE_TRACER ? 'machinegun'
                        : _sPres === ATTACK_PRESENTATION.FIRE_CANNON ? 'cannon'
                        : (_sCrit ? 'crit' : 'attack'));
                }
                if (_sPres === ATTACK_PRESENTATION.FIRE_TORPEDO) {
                    spawnTorpedo(_sFromX, _sFromY, e.x, e.y, _sCrit, null, {noImpact:attackPrevented});
                } else if (_sPres === ATTACK_PRESENTATION.FIRE_CANNON) {
                    const impact = attackPrevented ? null : () => {
                        if (!_sCrit) triggerAttackFlash(e.x, e.y, false);
                        triggerRecoil(_sFromX, _sFromY, e.x, e.y);
                        spawnDirectionalParticles(_sFromX, _sFromY, e.x, e.y, '#ff8844', _sCrit ? 8 : 4);
                        triggerScreenShake(_sCrit ? 6 : 3, _sCrit ? 200 : 120);
                    };
                    if (e.attackerType === 'fr_heavy_cannon') spawnHeavyCannonShell(_sFromX, _sFromY, e.x, e.y, _sCrit, null, {wardBlocked:e.wardBlocked, dodged:e.dodged});
                    else if (e.attackerType === 'ru_katyusha') {
                        spawnKatyushaBarrage(_sFromX, _sFromY, e.x, e.y, _sCrit, impact, { startedAt: katyushaStartedAt, splash: e.specializationSplashResults, wardBlocked:e.wardBlocked, dodged:e.dodged });
                    }
                    else spawnProjectile(_sFromX, _sFromY, e.x, e.y, _sCrit, impact, {noImpact:attackPrevented});
                } else if (_sPres === ATTACK_PRESENTATION.FIRE_TRACER) {
                    (e.attackerType === 'cpc_guerrilla' ? spawnGuerrillaBullet : spawnDroneProjectile)(_sFromX, _sFromY, e.x, e.y, _sCrit, attackPrevented ? null : () => {
                        if (!_sCrit) triggerAttackFlash(e.x, e.y, false);
                        spawnDirectionalParticles(_sFromX, _sFromY, e.x, e.y, '#ff8844', _sCrit ? 4 : 2);
                    }, {noImpact:attackPrevented});
                } else {
                    if (!attackPrevented && !e.berserkerQixue) {
                        presentAssaultImpact(e.x, e.y, _sFromX, _sFromY, _sCrit, {
                            replayMarks: true,
                            at: _sCrit && (e.cityHpAfter ?? 1) > 0 ? performance.now() + 35 : undefined
                        });
                        triggerScreenShake(_sCrit ? 6 : 3, _sCrit ? 200 : 120);
                    }
                    if ((e.cityHpAfter ?? 1) > 0 || qixueRelease) {
                        triggerCharge(e.attackerUnitId ?? 0, _sFromX, _sFromY, e.x, e.y);
                        if (qixueRelease) holdChargeAtPeak(e.attackerUnitId,COMMANDER_CONTACT_HOLD_MS);
                    }
                }
                };
                later(showSiege,qixueRelease);
                if(e.berserkerQixue) emit('fx:qixueSlash',{ ...e, qixueImpactAt: windupAt + (e.qixueImpactMs || 0) });
                // 伤害数字由 e.floatTexts 统一重放
                break;
            }
            try {
                for (const oathEvent of e?.aureliaOathEvents || []) {
                    emit('fx:aureliaOath', oathEvent);
                }
                const _rmSmite = e?.smiteDmg > 0;
                const _rmSmiteLabel = e?.smiteLabel || '至圣斩';
                const _rmFromX = e?.fromX ?? e?.x;
                const _rmFromY = e?.fromY ?? e?.y;
                const _rmPresentation = classifyAttackPresentation(e);

                // 飞行类攻击（鱼雷/舰载机弹流）：伤害数字/击杀爆炸/士气特效延迟到弹体抵达
                const _rmTorpedoMs = _rmPresentation === ATTACK_PRESENTATION.FIRE_TORPEDO
                    ? getTorpedoFlightMs(e?.fromX ?? e?.x ?? 0, e?.fromY ?? e?.y ?? 0, e?.x ?? 0, e?.y ?? 0) : 0;
                const _rmCulturalImpactMs = e?.attackerType === 'fr_heavy_cannon' ? HEAVY_CANNON_IMPACT_MS
                    : e?.attackerType === 'ru_katyusha' ? KATYUSHA_IMPACT_MS : 0;
                const _rmImpactMs = _rmPresentation === ATTACK_PRESENTATION.FIRE_AIR_STRAFE
                    ? CARRIER_STRAFE_IMPACT_MS : _rmTorpedoMs || _rmCulturalImpactMs
                        || (e?.attackerType === 'us_marine' ? DRONE_PROJECTILE_IMPACT_MS : 0);
                const _pursuitFlight = pursuitRelease ? Math.max(0,e.pursuitContactMs-pursuitRelease) : null;
                const _rmDeferImpact = (fn) => later(fn,_pursuitFlight ?? _rmImpactMs);

                const _execAttackFx = () => {
                if (e?.ambushFx) emit('fx:guerrillaAmbush', e.ambushFx);
                const pursuitAudio = e?.pursuitContactMs != null && !attackPrevented;
                if (pursuitAudio) {
                    if (_rmPresentation === ATTACK_PRESENTATION.ASSAULT && pursuitRelease) _rmDeferImpact(() => playSound('crit'));
                    else playSound('crit');
                } else if (!_rmSmite && _rmPresentation !== ATTACK_PRESENTATION.FIRE_TORPEDO
                    && e?.attackerType !== 'fr_heavy_cannon' && e?.attackerType !== 'ru_katyusha'
                    && e?.attackerType !== 'cpc_guerrilla') {
                    playSound(_rmPresentation === ATTACK_PRESENTATION.FIRE_AIR_STRAFE
                        ? 'airstrike'
                        : _rmPresentation === ATTACK_PRESENTATION.FIRE_TRACER
                        ? 'machinegun'
                        : _rmPresentation === ATTACK_PRESENTATION.FIRE_CANNON
                            ? 'cannon'
                            : (e?.isCrit ? 'crit' : 'attack'));
                }
                if (e) {
                    if (_rmPresentation === ATTACK_PRESENTATION.FIRE_TORPEDO) {
                        spawnTorpedo(e.fromX ?? e.x, e.fromY ?? e.y, e.x, e.y, e.isCrit, null, {noImpact:attackPrevented});
                    } else if (_rmPresentation === ATTACK_PRESENTATION.FIRE_AIR_STRAFE) {
                        spawnAirstrikeEffect(e.x, e.y, [{ q: e.q, r: e.r, dmg: e.attackDmg }], 'diveStrafe', e.q, e.r, null, null, null, performance.now(), { antiAir: e.antiAir });
                        setTimeout(() => {
                            playSound('machinegun');
                            for (let i = 0; i < 12; i++) {
                                setTimeout(() => {
                                    const muzzle = getDiveStrafeMuzzlePosition(e.x, e.y, 500 + i * 24);
                                    spawnStrafeTracer(muzzle.x, muzzle.y, e.x, e.y);
                                }, i * 24);
                            }
                        }, 500);
                        if (!attackPrevented) later(() => {
                            if (e.isCrit) {
                                const muzzle = getDiveStrafeMuzzlePosition(e.x, e.y, CARRIER_STRAFE_IMPACT_MS - 100);
                                triggerPhysicalCriticalImpact(e.x, e.y, muzzle.x, muzzle.y, 'shot');
                            }
                            triggerScreenShake(e.isCrit ? 6 : 3, e.isCrit ? 200 : 120);
                        }, CARRIER_STRAFE_IMPACT_MS);
                    } else if (_rmPresentation === ATTACK_PRESENTATION.FIRE_TRACER) {
                        (e.attackerType === 'cpc_guerrilla' ? spawnGuerrillaBullet : spawnDroneProjectile)(_rmFromX, _rmFromY, e.x, e.y, e.isCrit, attackPrevented ? null : () => {
                            if (!e.isCrit) triggerAttackFlash(e.x, e.y, false);
                            spawnDirectionalParticles(_rmFromX, _rmFromY, e.x, e.y, '#ff8844', e.isCrit ? 4 : 2);
                        }, { muteFire: pursuitAudio, noImpact:attackPrevented });
                    } else if (_rmPresentation === ATTACK_PRESENTATION.FIRE_CANNON) {
                        if (e.attackerType === 'ru_katyusha') {
                            spawnKatyushaBarrage(_rmFromX, _rmFromY, e.x, e.y, e.isCrit, attackPrevented ? null : () => {
                                if (!e.isCrit) triggerAttackFlash(e.x, e.y, false);
                                triggerRecoil(_rmFromX, _rmFromY, e.x, e.y);
                                spawnDirectionalParticles(_rmFromX, _rmFromY, e.x, e.y, '#ff8844', e.isCrit ? 8 : 4);
                                triggerScreenShake(e.isCrit ? 6 : 3, e.isCrit ? 200 : 120);
                            }, { startedAt: katyushaStartedAt, splash: e.specializationSplashResults, dodged: e.dodged, wardBlocked: e.wardBlocked, muteFire: pursuitAudio });
                        } else if (e.attackerType === 'fr_heavy_cannon') {
                            spawnHeavyCannonShell(_rmFromX, _rmFromY, e.x, e.y, e.isCrit, null, {
                                dodged: e.dodged, wardBlocked: e.wardBlocked, splash: e.specializationSplashResults, muteFire: pursuitAudio
                            });
                        } else {
                            spawnProjectile(_rmFromX, _rmFromY, e.x, e.y, e.isCrit, null, {noImpact:attackPrevented});
                            if (!attackPrevented) {
                                if (!e.isCrit) triggerAttackFlash(e.x, e.y, false);
                                triggerRecoil(_rmFromX, _rmFromY, e.x, e.y);
                                spawnDirectionalParticles(_rmFromX, _rmFromY, e.x, e.y, '#ff8844', e.isCrit ? 8 : 4);
                            }
                        }
                    } else if (!e.ambushFx) {
                        if (!attackPrevented) later(()=>{
                            if (!e.berserkerQixue && !_rmSmite) {
                                if (!e.isCrit) spawnDirectionalParticles(_rmFromX, _rmFromY, e.x, e.y, '#ff8844', 10);
                                if (e.pursuitContactMs == null || !e.isCrit) {
                                    presentAssaultImpact(e.x, e.y, _rmFromX, _rmFromY, e.isCrit, {
                                        replayMarks: true,
                                        at: e.isCrit && !e.killed && e.attackerType !== 'mgNest'
                                            ? performance.now() + 35 : undefined
                                    });
                                }
                            }
                        },_pursuitFlight);
                        if ((!e.killed || e.pursuitContactMs != null) && !_rmSmite && e.attackerType !== 'mgNest') {
                            triggerCharge(e.attackerUnitId ?? 0, e.fromX ?? e.x, e.fromY ?? e.y, e.x, e.y);
                            if (qixueRelease || e.pursuitContactMs != null) holdChargeAtPeak(e.attackerUnitId, COMMANDER_CONTACT_HOLD_MS);
                        }
                    }
                    if (!attackPrevented && !e.ambushFx && !e.berserkerQixue && !_rmCulturalImpactMs && _rmPresentation !== ATTACK_PRESENTATION.FIRE_TORPEDO
                        && _rmPresentation !== ATTACK_PRESENTATION.FIRE_AIR_STRAFE
                        && _rmPresentation !== ATTACK_PRESENTATION.FIRE_TRACER) {
                        triggerScreenShake(e.isCrit ? 6 : 3, e.isCrit ? 200 : 120);
                    }
                    if (e.extraSalvoResult) {
                        setTimeout(() => {
                            playSound('cannon');
                            spawnProjectile(_rmFromX, _rmFromY, e.x, e.y, false);
                        }, 140);
                    }
                    // 支援型巡洋舰溅射触发 → 第二发炮弹 + 第二声开炮（火箭炮溅射不补）
                    if (e.attackerType === 'warship' && e.specializationSplashResults?.length) {
                        setTimeout(() => {
                            playSound('cannon');
                            spawnProjectile(_rmFromX, _rmFromY, e.x, e.y, false);
                        }, 140);
                    }
                    if (!_rmCulturalImpactMs) _rmDeferImpact(() => {
                        for (const splash of e.specializationSplashResults || []) {
                            spawnDirectionalParticles(e.x, e.y, splash.x, splash.y, '#ffb35c', 8);
                            spawnExplosionParticles(splash.x, splash.y, '#ff8a3d', 8);
                        }
                    });
                    if (e.killed) {
                        _rmDeferImpact(() => {
                            spawnExplosionParticles(e.x, e.y, '#ff2200', 30);
                            spawnExplosionParticles(e.x, e.y, '#ffaa00', 15);
                            triggerScreenShake(4, 150);
                        });
                    }
                    // 与本地攻击共用同一扇面演出；伤害数字仍由 e.floatTexts 统一重放。
                    if (e.berserkerQixue && !attackPrevented) emit('fx:qixueSlash', { ...e, qixueImpactAt: windupAt + (e.qixueImpactMs || 0) });
                    if (e.cityCaptured) {
                        spawnExplosionParticles(e.x, e.y, '#ffd700', 12);
                        // 远端强制播放行政区渐变动画
                        const capturedTile = (e.q != null && e.r != null)
                            ? gameState.tileMap.get(`${e.q},${e.r}`) : null;
                        if (capturedTile) {
                            const attackerCamp = gameState.tiles.reduce((c, t) =>
                                c || (t.unit?.id === e.attackerUnitId ? t.unit.camp : null), null);
                            if (attackerCamp) forceDistrictFade(capturedTile, attackerCamp);
                        }
                    }
                    if (e.cmdFxData) {
                        spawnCommanderSkillEffect(e.cmdFxData.x, e.cmdFxData.y, e.cmdFxData.glyph, e.cmdFxData.label);
                    }
                    if (e.ctrCmdFxData) {
                        spawnCommanderSkillEffect(e.ctrCmdFxData.x, e.ctrCmdFxData.y, e.ctrCmdFxData.glyph, e.ctrCmdFxData.label);
                    }
                    if (e.cmdFxExtra) {
                        spawnCommanderSkillEffect(e.cmdFxExtra.x, e.cmdFxExtra.y, e.cmdFxExtra.glyph, e.cmdFxExtra.label);
                    }
                    // 将领专属特效
                    if (e.bloodDrain) {
                        spawnBloodDrain(e.bloodDrain.toX, e.bloodDrain.toY, e.bloodDrain.fromX, e.bloodDrain.fromY);
                    }
                    if (e.purpleLightning) {
                        spawnGongxinRipple(e.purpleLightning.x, e.purpleLightning.y, e.purpleLightning.converted || false);
                    }
                    if (e.ctrBloodDrain) {
                        spawnBloodDrain(e.ctrBloodDrain.toX, e.ctrBloodDrain.toY, e.ctrBloodDrain.fromX, e.ctrBloodDrain.fromY);
                    }
                    if (e.moraleFxUnitId) {
                        // 击杀方士气上升特效与弹着爆炸同刻（查找也延迟，快照重建后按新实例定位）
                        _rmDeferImpact(() => {
                            const moraleUnit = gameState.tiles.reduce((f, t) => f || (t.unit?.id === e.moraleFxUnitId ? t.unit : null), null);
                            if (moraleUnit) spawnMoraleEffect(moraleUnit);
                        });
                    }
                    if (e.ctrMoraleFxUnitId) {
                        const ctrMoraleUnit = gameState.tiles.reduce((f, t) => f || (t.unit?.id === e.ctrMoraleFxUnitId ? t.unit : null), null);
                        if (ctrMoraleUnit) spawnMoraleEffect(ctrMoraleUnit);
                    }
                    // 伤害数字（攻击/攻城连带/反击/至圣斩/治疗）统一由 e.floatTexts 重放，
                    // 时序与本地一致（飞行类攻击的条目自带弹着延迟）
                    later(()=>{
                    if (e.katyushaCounterDodged || e.katyushaCounterWardBlocked) {
                        spawnKatyushaBarrage(e.x, e.y, e.counterX, e.counterY, false, null, { startedAt: katyushaStartedAt, dodged: !!e.katyushaCounterDodged, wardBlocked: !!e.katyushaCounterWardBlocked });
                    } else if (e.marineCounterDodged || e.marineCounterWardBlocked) {
                        playSound('machinegun');
                        spawnDroneProjectile(e.x, e.y, e.counterX, e.counterY, false, null, {noImpact:true});
                    } else if (e.counterDodged || e.counterWardBlocked) {
                        const shot = classifyAttackPresentation({ attackerType: e.counterType, attackerIsDrone:e.counterIsDrone });
                        if (!e.counterIsRanged) {
                            playSound('attack');
                            if (e.targetUnitId != null) triggerCharge(e.targetUnitId, e.x, e.y, e.counterX, e.counterY);
                        } else if (shot === ATTACK_PRESENTATION.FIRE_TORPEDO) {
                            spawnTorpedo(e.x,e.y,e.counterX,e.counterY,false,null,{noImpact:true});
                        } else if (shot === ATTACK_PRESENTATION.FIRE_TRACER || e.counterUsesDroneProjectile) {
                            if (e.counterType !== 'cpc_guerrilla') playSound('machinegun');
                            (e.counterType === 'cpc_guerrilla' ? spawnGuerrillaBullet : spawnDroneProjectile)
                                (e.x,e.y,e.counterX,e.counterY,false,null,{noImpact:true});
                        } else if (e.counterType === 'fr_heavy_cannon') {
                            spawnHeavyCannonShell(e.x,e.y,e.counterX,e.counterY,false,null,
                                {areaImpact:false,dodged:!!e.counterDodged,wardBlocked:!!e.counterWardBlocked});
                        } else {
                            playSound('cannon');
                            triggerRecoil(e.x, e.y, e.counterX, e.counterY);
                            spawnProjectile(e.x,e.y,e.counterX,e.counterY,false,null,{noImpact:true});
                        }
                    } else if (e.counterDmg > 0 && e.counterIsRanged) {
                        const counterPresentation = classifyAttackPresentation({
                            attackerType: e.counterType,
                            attackerIsDrone: e.counterIsDrone
                        });
                        if (counterPresentation === ATTACK_PRESENTATION.FIRE_TORPEDO) {
                            spawnTorpedo(e.x, e.y, e.counterX, e.counterY, e.counterIsCrit);
                        } else if (counterPresentation === ATTACK_PRESENTATION.FIRE_TRACER || e.counterUsesDroneProjectile || e.counterIsDrone) {
                            if (e.counterType !== 'cpc_guerrilla') playSound('machinegun');
                            (e.counterType === 'cpc_guerrilla' ? spawnGuerrillaBullet : spawnDroneProjectile)(e.x, e.y, e.counterX, e.counterY, e.counterIsCrit, () => {
                                if (!e.counterIsCrit) triggerAttackFlash(e.counterX, e.counterY, false);
                                spawnDirectionalParticles(e.x, e.y, e.counterX, e.counterY, '#ff8844', e.counterIsCrit ? 8 : 4);
                                triggerScreenShake(e.counterIsCrit ? 6 : 3, e.counterIsCrit ? 200 : 120);
                            });
                        } else if (e.counterType === 'fr_heavy_cannon') {
                            spawnHeavyCannonShell(e.x, e.y, e.counterX, e.counterY, e.counterIsCrit, null, { areaImpact: false });
                        } else if (e.counterType === 'ru_katyusha') {
                            spawnKatyushaBarrage(e.x, e.y, e.counterX, e.counterY, e.counterIsCrit, null, { startedAt: katyushaStartedAt, splash: e.katyushaCounterSplash });
                        } else {
                            playSound('cannon');
                            if (!e.counterIsCrit) triggerAttackFlash(e.counterX, e.counterY, false);
                            spawnProjectile(e.x, e.y, e.counterX, e.counterY, e.counterIsCrit);
                            triggerRecoil(e.x, e.y, e.counterX, e.counterY);
                            spawnDirectionalParticles(e.x, e.y, e.counterX, e.counterY, '#ff8844', e.counterIsCrit ? 8 : 4);
                            triggerScreenShake(e.counterIsCrit ? 6 : 3, e.counterIsCrit ? 200 : 120);
                        }
                    } else if (e.counterDmg > 0 && e.counterIsCrit) {
                        triggerPhysicalCriticalImpact(e.counterX, e.counterY, e.x, e.y, 'assault', performance.now() + 35);
                    }
                    },pursuitRelease ? _pursuitFlight+COMMANDER_CONTACT_HOLD_MS : 0);
                    // 至圣斩魔法伤害数字由 e.floatTexts 重放；此处只放光束/特效/震屏
                    if (e.smiteDmg > 0) {
                        triggerAttackFlash(e.x, e.y, true);
                        presentCommanderContact('smite',spec);
                        playSound('lightning');
                        triggerScreenShake(_rmSmiteLabel === '至圣斩·誓约' ? 10 : 8, 255);
                    }
                    // 圣骑士誓言金色光束
                    if (e.goldenBeamDatas) {
                        for (const gb of e.goldenBeamDatas) {
                            spawnGoldenBeam(gb.x, gb.y);
                        }
                    }
                }
                }; // _execAttackFx

                if (_rmSmite) {
                    presentCommanderWindup('smite',{ ...spec, at: windupAt, windupMs: smiteWindup });
                    if (_rmPresentation === ATTACK_PRESENTATION.ASSAULT) {
                        triggerCharge(e.attackerUnitId, spec.fromX, spec.fromY, spec.x, spec.y, { delayMs: smiteWindup - 35 });
                        holdChargeAtPeak(e.attackerUnitId, COMMANDER_CONTACT_HOLD_MS);
                    }
                    later(_execAttackFx,smiteWindup);
                } else later(_execAttackFx,qixueRelease||pursuitRelease);
            } catch (err) {
                console.warn('Remote attack effects error:', err);
            }
            break;
        }
        case 'airCommand': {
            if (!e) break;
            const target = gameState.tileMap.get(`${e.targetQ},${e.targetR}`);
            if (!target) break;
            const launcherCamp = gameState.tileMap.get(`${e.launcherQ},${e.launcherR}`)?.camp || null;
            if (e.kind === 'strafe') {
                // 复用上校扫射动画：战机俯冲 + 机炮扫射曳光弹（除烧牌部分外）
                spawnAirstrikeEffect(target.x, target.y, e.results || [], 'diveStrafe', target.q, target.r, null, null, launcherCamp, performance.now(), { antiAir: e.antiAir, aaSources: e.aaSources });
                playSound('airstrike');
                setTimeout(() => {
                    playSound('machinegun');
                    const tx = target.x, ty = target.y;
                    for (let i = 0; i < 20; i++) {
                        setTimeout(() => {
                            const muzzle = getDiveStrafeMuzzlePosition(tx, ty, 600 + i * 20);
                            spawnStrafeTracer(muzzle.x, muzzle.y, tx, ty);
                        }, i * 20);
                    }
                }, 600);
            } else if (e.kind === 'bombing') {
                spawnAirstrikeEffect(target.x, target.y, e.results || [], 'carpetBomb', target.q, target.r, null, null, launcherCamp, performance.now(), { antiAir: e.antiAir, aaSources: e.aaSources });
                playSound('airstrike');
            } else if (e.kind === 'stukaDiveBomb') {
                playStukaStrafe(target, e.results || [], launcherCamp, { antiAir: e.antiAir, aaSources: e.aaSources });
                playSound('airstrike');
            } else if (e.kind === 'recon') {
                spawnAirstrikeEffect(target.x, target.y, [], 'recon', target.q, target.r, null, null, launcherCamp, performance.now(), { antiAir: e.antiAir, aaSources: e.aaSources });
                playSound('airstrike');
            }
            const impactDelay = AIR_COMMAND_IMPACT_DELAY_MS[e.kind];
            if (Number.isFinite(impactDelay)) {
                playAirCommandImpact(e.kind, e.results || [], gameState.tileMap, impactDelay, {
                    detonatedMines: e.detonatedMines || []
                });
            }
            break;
        }
        case 'heavyCannonStance': {
            const tile = e && gameState.tileMap.get(`${e.q},${e.r}`);
            if (tile) spawnCommanderSkillEffect(tile.x, tile.y, '⚙️', e.label);
            break;
        }
        case 'guerrillaConcealment':
            if (e) emit('fx:guerrillaConcealment', e);
            break;
        case 'riverGateSwitch':
            playSound('commanderSkill');
            logMessage(`🌊 ${getRiverGateSwitchMessage()}`);
            invalidateBoard();
            break;
        case 'banzaiCharge':
            if (e) {
                const banzaiUnit = gameState.tiles.reduce((found, t) =>
                    found || (t.unit?.id === e.unitId ? t.unit : null), null);
                if (banzaiUnit && Number.isFinite(e.fromX) && Number.isFinite(e.fromY) && Number.isFinite(e.destX) && Number.isFinite(e.destY)
                    && !banzaiUnit.movePath) {
                    banzaiUnit.startMovePath(e.path || [{ x: e.fromX, y: e.fromY }, { x: e.destX, y: e.destY }]);
                }
                if (banzaiUnit && !banzaiUnit._banzaiJump && Number.isFinite(e.fromX) && Number.isFinite(e.destX)) {
                    banzaiUnit._banzaiJump = {
                        fromX: e.fromX,
                        fromY: e.fromY,
                        toX: Number.isFinite(e.toX) ? e.toX : e.destX,
                        toY: Number.isFinite(e.toY) ? e.toY : e.destY,
                        destX: e.destX,
                        destY: e.destY,
                        startTime: performance.now(),
                        impactDelay: Math.max(180, Number(e.impactDelay) || 260)
                    };
                }
                if (Number.isFinite(e.fromX) && Number.isFinite(e.toX)) {
                    spawnBanzaiDash(e.fromX, e.fromY, e.toX, e.toY, {
                        killed: e.killed, healAmt: e.healAmt, followup: e.followup, destX: e.destX, destY: e.destY,
                        dodged: e.dodged, wardBlocked: e.wardBlocked, delayMs: e.impactDelay
                    });
                }
            }
            break;
        case 'buildFortification':
        case 'buildBunker':
        case 'engineerBunkerStart':
        case 'buildAirfield':
        case 'fieldRepair': {
            if (!e) break;
            const target = gameState.tileMap.get(`${e.q},${e.r}`);
            if (target && (actionType === 'buildBunker' || actionType === 'engineerBunkerStart'
                || e.kind === 'bunker' || e.kind === 'shoreBattery')) {
                spawnRecruitEffect(target.x,target.y);
                triggerRecruitFlash(target.x,target.y);
            }
            break;
        }
        case 'chooseSpecialization': {
            const unit = e?.unitId ? gameState.tiles.find(tile => tile.unit?.id === e.unitId)?.unit : null;
            if (unit?.tile && !e.floatTexts?.some(entry=>entry.tone==='specialization')) {
                const {x,y,q,r}=unit.tile;
                enqueueResultFloatText({
                    result:'specialization',name:getSpecialization(unit.type,e.specializationKey || unit.specializationKey)?.name,
                    x,y,q,r
                },{gs:gameState,broadcast:false});
            }
            break;
        }
        case 'droneDeploy':
            if (e) {
                emit('tianyan:droneDeploy', e);
            }
            break;
        case 'droneSuicide':
            if (e) {
                spawnDroneDive(e.fromX, e.fromY, e.x, e.y, e.campKey || 'p1');
                // 自爆伤害数字由 e.floatTexts 统一重放
            }
            break;
        case 'recruit':
            if (e) {
                playSound('recruit');
                triggerRecruitFlash(e.x, e.y);
                spawnRecruitEffect(e.x, e.y);
            }
            break;
        case 'reinforce':
        case 'repairShip':
            // 权威血量/金币已随快照落地，这里只补视觉（与 move/attack 等一致，不二次治疗）。
            if (e && e.x != null) spawnReinforceEffect(e.x, e.y, e.healAmt);
            break;
        case 'activateSkill': {
            if (e && e.unitId) {
                const skillUnit = gameState.tiles.reduce((f, t) => f || (t.unit?.id === e.unitId ? t.unit : null), null);
                if (skillUnit && skillUnit.commander) {
                    const cmdCfg = getCommander(skillUnit.commander);
                    if (cmdCfg && cmdCfg.activeSkill) {
                        if (applyCardSideEffects) {
                            // 技能结算可能产生治疗/护盾浮字：已由 e.floatTexts 重放，抑制本地产出
                            setFloatTextsSuppressed(true);
                            try {
                                cmdCfg.activeSkill.onActivate(skillUnit, {
                                    gameState, logMessage,
                                    spawnFx: spawnCommanderSkillEffect,
                                    spawnOrbitBeams: spawnPaladinOrbitBeams,
                                    isReplay: true
                                });
                            } finally {
                                setFloatTextsSuppressed(false);
                            }
                            skillUnit.activeSkillDur = cmdCfg.activeSkill.duration;
                            skillUnit.activeSkillCD = cmdCfg.activeSkill.cooldown;
                        } else if (skillUnit.tile && skillUnit.commander!=='berserker' && skillUnit.commander!=='paladin') {
                            spawnCommanderSkillEffect(skillUnit.tile.x, skillUnit.tile.y, undefined, cmdCfg.activeSkill.name);
                        }
                    }
                }
            }
            break;
        }
    }
    // 重放晋升特效
    if (actionType === 'attack' || actionType === 'move') {
        if (e && e.rankUps) {
            for (const ru of e.rankUps) {
                const unit = gameState.tiles.find(tile => tile.unit?.id === ru.unitId)?.unit;
                emit('fx:rankUp', { ...ru, rank: ru.rank || 1, unit });
            }
        }
    }
    // 远端同步圣骑士环绕剑（paladinOrbitBeams 不参与序列化，在所有特效播放后同步）
    for (const tile of gameState.tiles) {
        if (tile.unit && tile.unit.commander === 'paladin') {
            let count = tile.unit._faith || 0;
            if (tile.unit._smiteReady) count += tile.unit._smiteCharged ? 2 : 1;
            spawnPaladinOrbitBeams(tile.unit.id, tile.x, tile.y, count);
        }
    }
}

// ==== 录像回放系统 =====================
let _activeReplaySession = null;

function startMatchReplay(log) {
    try {
        _activeReplaySession?.stop();
        _campaignController?.stop?.();
        _stopHeroCarousel();
        stopLobbyBGM();
        stopBattleBGM();
        clearTransientEffects();

        let sessionRef = null;
        sessionRef = createReplaySession({
            log,
            gameState,
            deps: {
                HexTileClass: HexTile,
                UnitClass: Unit,
                computeCampBorders,
                computeDistrictBorders,
                updateAllFogOfWar,
                invalidateBoard,
                forceDistrictFade,
                logMessage
            },
            onBeforeStart: status => {
                _activeReplaySession = sessionRef;
                _deploymentStarted = true;
                document.getElementById('lobbyOverlay').style.display = 'none';
                document.getElementById('campaignResultOverlay')?.classList.remove('show');
                const vo = document.getElementById('victoryOverlay');
                if (vo) {
                    vo.classList.remove('show');
                    vo.style.opacity = '';
                    vo.style.backgroundColor = '';
                }
                document.getElementById('commanderOverlay')?.classList.remove('show');
                document.getElementById('backToVictoryBtn').style.display = 'none';
                document.getElementById('networkIndicator').style.display = 'none';
                document.getElementById('gameWrapper').style.display = '';
                document.body.style.pointerEvents = '';
                dismissToast();

                applyTopbarLayout();
                fitCanvas();
                _resetBattlefieldPresentationCaches();
                loadCommanderFx(gameState).catch(err => console.warn('[replay] 将领特效加载失败:', err));
                preloadPortraits();
                initInput();
                rebindGameEvents();
                initKeyboard();
                initSettingsPanel();
                setReplayEndTurnHandler(() => _activeReplaySession?.togglePause());
                setOnFogUpdated(updateCampEmblems);
                updateCampEmblems();
                _initCampFlagPreviews();
                updateChatAvailability();
                updateUI();
                updateButtonColors();
                renderGame();
                startBattleBGM();
                notify(
                    status.canSwitchPerspective
                        ? '开始遭遇战录像回放（点击上方阵营栏切换视野，再次点击回到全局视角）'
                        : '开始录像回放',
                    'info'
                );
            },
            onPlayFx: (step, effects, fxMeta) => {
                if (step.actionType === 'airCommand' && effects?.kind === 'airdrop') {
                    const tile = gameState.tileMap.get(`${effects.targetQ},${effects.targetR}`);
                    if (tile?.unit) startAirdropPresentation(tile);
                }
                if (step.actionType === 'tacticalCard' && effects?.cardId === 'airdrop') {
                    const tile = effects.q != null ? gameState.tileMap.get(`${effects.q},${effects.r}`) : null;
                    spawnCardUseEffect('airdrop', LOGICAL_W / 2, LOGICAL_H / 2, false, 0, 0, effects.burnDisplayName || null);
                    if (tile?.unit) startAirdropPresentation(tile, { delayMs: BURN_MS });
                }
                for (const unit of fxMeta?.moraleChangedUnits || []) {
                    if (!effects?.floatTexts?.some(entry=>entry.confusionUnitId===unit.id)) spawnMoraleEffect(unit);
                }
                const isKatyushaStep = step.actionType === 'attack'
                    && (effects?.attackerType === 'ru_katyusha' || effects?.counterType === 'ru_katyusha');
                _playActionPresentation(step.actionType, effects, {
                    katyushaStartedAt: isKatyushaStep ? performance.now() : undefined,
                    applyCardSideEffects: false,
                    actorCampKey: step.actorCampKey || null
                });
            },
            onAfterStep: () => {
                updateUI();
                updateButtonColors();
                syncBoardActionBar();
                updateCampEmblems();
                renderGame();
            },
            onStateChange: () => {
                updateUI();
                updateButtonColors();
                updateCampEmblems();
                syncBoardActionBar();
                renderGame();
            },
            onComplete: () => {
                updateUI();
                updateButtonColors();
                notify('录像回放已完成，可点击“重新回放”或“退出回放”', 'success');
            },
            onExit: () => {
                _activeReplaySession = null;
                _deploymentStarted = false;
                setReplayEndTurnHandler(null);
                clearTransientEffects();
                stopBattleBGM();
                _resetBattlefieldPresentationCaches();
                resetGameState();
                updateUI();
                updateButtonColors();
                updateChatAvailability();
                document.getElementById('gameWrapper').style.display = 'none';
                document.getElementById('lobbyOverlay').style.display = '';
                showHome();
            }
        });
        sessionRef.start();
    } catch (error) {
        console.warn('[replay] 启动录像回放失败:', error);
        notify('录像文件格式不完整，无法启动回放', 'error');
    }
}

document.getElementById('replayExitBtn')?.addEventListener('click', () => {
    _activeReplaySession?.stop();
});

for (const [cardId, campKey] of [['campCard1', 'player1'], ['campCard2', 'player2'], ['campCard3', 'player3']]) {
    document.getElementById(cardId)?.addEventListener('click', () => {
        if (gameState._replayMode && gameState.skirmishFog && !gameState.campaignMode && _activeReplaySession) {
            _activeReplaySession.togglePerspective(campKey);
        }
    });
}
import { CULTURE_STRIKE_TIMING } from '../rules/cultureStrike.js';
import { presentCultureStrike } from './cultureStrikeFx.js';

// Start only after the engine has registered all input, HUD and event handlers.
if (irisStageId !== null) {
    try {
        if (playerProfileReadFailed()) throw new Error('Frost ID 档案读取失败');
        if (await startScenario('iris-blood', irisStageId)) {
            document.title = gameState.scenarioTitle + ' · 染血的鸢尾花';
            document.getElementById('loadingOverlay').classList.add('hidden');
        } else {
            location.replace(irisLobbyUrl);
        }
    } catch (error) {
        console.error('[iris-blood] 战役加载失败', error);
        const overlay = document.getElementById('loadingOverlay');
        overlay.querySelector('.loading-spinner').hidden = true;
        overlay.querySelector('.loading-text').textContent = playerProfileReadFailed() ? 'Frost ID 档案读取失败' : '战役加载失败';
        const retry = document.createElement('button');
        retry.className = 'mp-nav-btn';
        retry.textContent = '重新加载';
        retry.onclick = () => location.reload();
        const back = document.createElement('a');
        back.href = irisLobbyUrl;
        back.className = 'mp-nav-btn';
        back.textContent = '返回战役大厅';
        overlay.querySelector('.loading-content').append(retry, back);
    }
}
