import { drawOrbitalAuthorizationSignals, getOrbitalCardGrantPose } from './orbitalAuthorizationFx.js';
import { orbitalDamageStyle } from './rendering/orbitalStrike.js';
import { drawCommanderImpacts, getCommanderWindupEnd } from './commanderImpactFx.js';
import { HEX_SIZE, LOGICAL_W, LOGICAL_H, ctx, cardCanvas, cardCtx, hexPath, drawHexagonOutline, roundRectPath, COUNTER_RELATION, frameInfo, MORALE_CONFIG, TACTICAL_CARD_CONFIG, CARD_SYSTEM_CONFIG, HEX_NEIGHBORS, pulseSine, COLONEL_CARDS, COLONEL_CARD_GOLD, settings } from './config.js';
import { getCommander, allCommanders as COMMANDER_CONFIG } from '../commander/index.js';
import { getPortrait, getTransparentPortrait } from './portraitLoader.js';
import { gameState } from './state.js';
import { boardBetaEnabled } from './boardBeta.js';
let relief, loadingRelief;
let reliefTerrain = null;
export function getReliefTerrain() { return reliefTerrain; }

function prepareBetaBoard(state, camera, visualGrid) {
    if (!boardBetaEnabled()) return null;
    if (!loadingRelief) {
        loadingRelief = import('./relief/board.js').then(module => { relief = module; })
            .catch(error => console.warn('[board-beta] Unable to load artwork', error));
    }
    return relief?.prepareBoard(state, camera, visualGrid) ?? null;
}
import { getBoardCamera } from './boardCamera.js';
import { flushFloatTexts } from './floatTexts.js';
import { drawPurpleHeartImpacts } from './purpleHeartImpactFx.js';
import { createCombatResultPainter } from './rendering/combatResultPainter.js';
import { canViewConcealment } from '../rules/concealmentVisibility.js';
import { isMagicDamageFloat } from '../rules/damageTypes.js';
import { isAirfieldOperational, isDefenseBuildingOperational, isFieldFortificationOperational } from '../rules/fortificationReadiness.js';
import { COMBAT_FLOAT_FONT } from '../rules/symbols.js';
import { isNetworkGame, getMyRole } from './network.js';
import {
    drawAllBorders, drawDistrictBorders, drawCampBorders, computeCampBorders
} from './HexTile.js';
import {
    getBorderlessBoundaryTopology, getBorderlessVisualGrid, drawVisualFillerTile, drawVisualFillerTiles
} from './militaryMap.js';
import { capAntiAirReduction, getAntiAirReduction, getFieldFortification, resolveAntiAirCoverage } from '../rules/antiAir.js';
import { getIrisDrawBaseCost } from '../rules/irisBloodMedals.js';
import { getHistoricalCost } from '../rules/cultures.js';
import { getRiverGate, getRiverGateOpenLane, isRiverSegmentFlooded } from '../rules/riverGate.js';
import { isCityDisabled, isSiegeableCityTile } from '../rules/citySiege.js';
import { drawFireSeaTile, resolveFireSeaVisual } from './fireSeaPresentation.js';
import { getKmtLinkedUnits, isKmtLinkMember } from '../rules/kmtStronghold.js';
import { drawKmtLinkParticles, drawKmtStrongholdLink, drawKmtStrongholdImpacts } from './kmtStrongholdEffects.js';
import { isUnitVisibleToCamp } from '../rules/visibility.js';
import {
    particles, attackFlashes, confettiPieces, screenShake, turnFlash,
    drawAttackFlashes, drawSlashMarks, drawSoftFlashes, drawConfetti, updateConfetti,
    drawPhysicalCriticalImpacts,
    VisualParticle, iconEffects, borderFlash, drawMeleeSlashes,
    rainParticles, splashParticles, fogBlobs, windStreaks, spawnWeatherParticles,
    drawProjectiles, updateProjectiles,
    drawTorpedoes, updateTorpedoes,
    droneProjectiles, updateDroneProjectiles, drawDroneProjectiles,
    droneSuicideFlak, updateDroneSuicideFlak, drawDroneSuicideFlak,
    droneDives, updateDroneDives, drawDroneDives,
    lightningBolts, updateLightningBolts, drawLightningBolts,
    updateOrbitalBeams, drawOrbitalBeams,
    cardUseEffects,
    spawnCardCopyEffect,
    coinParticles, updateCoinParticles, drawCoinParticles,
    airstrikeEffects, airliftEffects, celestineOracleBeams,
    bloodMoonSlashes, updateBloodMoonSlashes, drawBloodMoonSlashes,
    updateHeavyCannonShells, drawHeavyCannonShells,
    updateKatyushaRockets, drawKatyushaRockets, getKatyushaPresentedHealth,
    updateBanzaiDashes, drawBanzaiDashes,
    updateGuerrillaAmbushes, drawGuerrillaAmbushes,
    updateRingWaves, drawRingWaves
} from './effects.js';
import {
    getFogAlpha,
    getPresentedTileVisibilityState,
    getTileVisibilityState,
    getTileVisibilityStateByCoord,
    hasActiveFogPresentationHold,
    isTileVisible
} from './fogOfWar.js';
import { isMechanicEnabled } from '../rules/mechanics.js';
import { campToKey, getFlagColors } from '../rules/camps.js';
import { hexDistance } from '../rules/hex.js';
import { getViewingCamp } from './state.js';
import { canAttack, getRoleCamp } from '../rules/diplomacy.js';
import { drawFxLayer, updateFxFns } from './fxRegistry.js';
import { drawBattlefieldFlags } from './flagRenderer.js';
import { drawCommanderNameBadge, drawUnitStatusRow, drawUnitBadgeAboveFog, drawUnitFlagFinial, getUnitVisualPos, UNIT_BADGE_RADIUS, UNIT_HUD_OUTER_RADIUS } from './unitRenderer.js';
import { drawMapPlaceNames } from '../campaign/runtime/mapPlaceNames.js';
import { currentMainObjective, resolveActiveObjectiveHighlightTiles } from '../campaign/runtime/objectiveHighlights.js';
import {
    drawOperationOrigin,
    drawOperationPreview,
    OPERATION_PREVIEW_ACTIONS
} from './operationPreviewRenderer.js';
import {
    AIRSTRIKE_DAMAGED_START_PROGRESS,
    AIRSTRIKE_FLIGHT,
    AIRSTRIKE_TARGET_PROGRESS,
    getAirstrikePassPlanePosition,
    getBombardmentWedgePosition,
    getWedgeBombPosition,
    getDiveStrafePlanePosition,
    getStukaFlightPosition,
    operationArrowStyleForAttacker,
    shouldRenderAirstrikeEngineFire
} from '../rules/attackPresentation.js';
import {
    getCardAttackAreaTiles,
    getTargetingAreaTiles,
    getUnitAttackAreaTiles,
    resolveTargetingPreview,
    TARGET_INTENTS,
    TARGET_SHAPES,
    targetingTileKey
} from '../rules/targeting.js';
import {
    buildSniperCorridor,
    clipToBoard,
    drawAirViewAaSourceBadge,
    drawAirViewAirfieldMarker,
    drawAirViewOverlapHatches,
    drawOperationalRangeContour,
    drawAntiAirCoveragePreview,
    drawHologramMotif,
    drawSniperAimTargets,
    drawSniperCorridor,
    renderTargetingPreview,
    strokeHexRegionContours
} from './targetingPreviewRenderer.js';
import { findCultureStrikeCaster, planCultureStrike } from '../rules/cultureStrike.js';
import { drawCultureStrikeEffects } from './cultureStrikeFx.js';
import { resolveAirViewState } from '../rules/airView.js';
import { drawAreaWarning } from './rendering/areaWarning.js';
import { buildHexRegionContours, buildPlayableHexRange } from './rendering/hexRegionContours.js';
import { getAuthoredBoard, getDefaultBoardPaintBounds, getBorderlessTrimRows, isPlayableBoardTile } from '../rules/boardLayout.js';
import { resolveMovementTileReveal } from './movementRegionAnimation.js';
import { CanvasBattlefieldLayers } from './canvasBattlefieldLayers.js';
import { battlefieldDelegation } from './rendering/delegation.js';
import { areCommanderMechanicsSuppressed, sharedHexEdgeSegmentKey } from '../rules/movement.js';
import { hasAureliaOathEffect } from '../rules/aurelia.js';
import { getOracleStatueAnchor, hasCelestineSynergyActive, getCelestineOracleState } from '../rules/celestine.js';
import { measure, perfEnabled } from './perf.js';
import { getCanvasPixelRatio, resizeCanvasBackingStore } from './canvasRuntime.js';

let lastTime = performance.now();
let _lastParticleSpawn = 0;

// ── 每帧稳定结果缓存：国界/区划的河段过滤与无边模式 filler 边界 ──
// 输入数组在占领/河流拓扑变化时才被整体替换，可用引用同一性做缓存键。
const _riverFilteredEdgeCache = new WeakMap();
let _boardBorderLayer = null;
const BORDER_LAYER_PADDING = 20;

function _filterEdgesSkippingRivers(edges, riverSegments) {
    if (!riverSegments || !edges.length) return edges;
    const cached = _riverFilteredEdgeCache.get(edges);
    if (cached?.riverSegments === riverSegments) return cached.result;
    const result = edges.filter(edge => {
        const key = sharedHexEdgeSegmentKey(
            { q: edge.qa, r: edge.ra },
            { q: edge.qb, r: edge.rb }
        );
        return !key || !riverSegments.has(key);
    });
    _riverFilteredEdgeCache.set(edges, { riverSegments, result });
    return result;
}

const FLAT_TILE_BASE_OPTIONS = Object.freeze({ drawShadow: false });
const LAYERED_TILE_BASE_OPTIONS = Object.freeze({ drawLegacyMapDetails: false });
const FLAT_LAYERED_TILE_BASE_OPTIONS = Object.freeze({
    drawShadow: false,
    drawLegacyMapDetails: false
});
const canvasBattlefieldLayers = new CanvasBattlefieldLayers({ hexSize: HEX_SIZE });
let canvasFrameIsBorderless = null;

function syncCanvasFrameStyle(isBorderless) {
    if (canvasFrameIsBorderless === isBorderless) return;
    canvasFrameIsBorderless = isBorderless;
    ctx.canvas.parentElement?.classList.toggle('borderless-board', isBorderless);
}

function _lerpColor(aHex, bHex, t) {
    const ar = parseInt(aHex.slice(1, 3), 16), ag = parseInt(aHex.slice(3, 5), 16), ab = parseInt(aHex.slice(5, 7), 16);
    const br = parseInt(bHex.slice(1, 3), 16), bg = parseInt(bHex.slice(3, 5), 16), bb = parseInt(bHex.slice(5, 7), 16);
    const r = Math.round(ar + (br - ar) * t);
    const g = Math.round(ag + (bg - ag) * t);
    const b = Math.round(ab + (bb - ab) * t);
    return '#' + r.toString(16).padStart(2, '0') + g.toString(16).padStart(2, '0') + b.toString(16).padStart(2, '0');
}

// Logical viewport coordinates retain the real Canvas DPR, but never inherit
// palace pan, zoom or shake. Return to world coordinates before drawing units.
function _paintInViewport(ctx, viewportTransform, paint) {
    ctx.save();
    try {
        if (viewportTransform) ctx.setTransform(viewportTransform);
        paint();
    } finally {
        ctx.restore();
    }
}

function _drawBorderGlow(ctx, color, bw, w, h) {
    const gTop = ctx.createLinearGradient(0, 0, 0, bw);
    gTop.addColorStop(0, color); gTop.addColorStop(1, 'transparent');
    ctx.fillStyle = gTop; ctx.fillRect(0, 0, w, bw);
    const gBot = ctx.createLinearGradient(0, h, 0, h - bw);
    gBot.addColorStop(0, color); gBot.addColorStop(1, 'transparent');
    ctx.fillStyle = gBot; ctx.fillRect(0, h - bw, w, bw);
    const gL = ctx.createLinearGradient(0, 0, bw, 0);
    gL.addColorStop(0, color); gL.addColorStop(1, 'transparent');
    ctx.fillStyle = gL; ctx.fillRect(0, 0, bw, h);
    const gR = ctx.createLinearGradient(w, 0, w - bw, 0);
    gR.addColorStop(0, color); gR.addColorStop(1, 'transparent');
    ctx.fillStyle = gR; ctx.fillRect(w - bw, 0, bw, h);
}

// 通常只提示当前主线。关卡可显式让同时进行的次要目标也沿用原生光圈。
function drawCampaignObjectiveHighlights() {
    if (!gameState.campaignMode || gameState.gameOver) return;
    const config = gameState._campaignFactionConfig;
    const states = gameState.objectiveStates;
    const focusId = currentMainObjective(config, states);
    if (focusId) drawCampaignObjectiveHighlight(config, focusId);
    for (const id of Object.keys(states || {})) {
        if (id !== focusId && states[id] === 'active' && config?.objectives?.[id]?.highlight?.alongsideMain === true) {
            drawCampaignObjectiveHighlight(config, id);
        }
    }
}

function drawCampaignObjectiveHighlight(config, id) {
    const objective = config.objectives[id];
    const guide = objective.guide;
    const targets = resolveActiveObjectiveHighlightTiles(config, gameState.objectiveStates, gameState.tileMap,
        config?.chronicleId === 'blood-iris' ? gameState.interactionStates : undefined, id);
    if (!targets.length) return;

    // 把集结区连成一圈，避免在区域的每一格上叠加动画。
    if (guide?.zone) {
        const points = new Set(objective.highlight.tiles.map(({ q, r }) => q + ',' + r));
        ctx.save();
        ctx.beginPath();
        for (const { q, r } of objective.highlight.tiles) {
            const tile = gameState.tileMap.get(q + ',' + r);
            if (!tile) continue;
            HEX_NEIGHBORS.forEach(([dq, dr], index) => {
                if (points.has((q + dq) + ',' + (r + dr))) return;
                const angle = (5.5 - index) * Math.PI / 3;
                ctx.moveTo(tile.x + HEX_SIZE * Math.cos(angle), tile.y + HEX_SIZE * Math.sin(angle));
                ctx.lineTo(tile.x + HEX_SIZE * Math.cos(angle + Math.PI / 3), tile.y + HEX_SIZE * Math.sin(angle + Math.PI / 3));
            });
        }
        ctx.strokeStyle = '#ffce62';
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.shadowColor = '#c87708';
        ctx.shadowBlur = 5;
        ctx.stroke();
        ctx.restore();
    }
    // 静态细环跟随进行中的目标，任务列表和通知不会改变地图。
    ctx.save();
    ctx.lineWidth = 2.5;
    ctx.shadowBlur = 5;
    for (const tile of targets) {
        const actor = guide?.actors?.includes(tile.unit?.id);
        if (guide?.zone && !actor) continue;
        ctx.beginPath();
        ctx.arc(tile.x, tile.y, HEX_SIZE * 0.8, 0, Math.PI * 2);
        ctx.strokeStyle = actor ? '#8fe7ef' : '#ffdb77';
        ctx.shadowColor = actor ? '#168caa' : '#b76906';
        ctx.stroke();
    }
    ctx.restore();
}

function drawOwnedMineMarkers(now) {
    const viewerKey = campToKey(getViewingCamp());
    const omniscient = gameState.omniscientView === true;
    for (const tile of gameState.tiles) {
        if (!tile._minePlanted || (!omniscient && tile._mineCampKey !== viewerKey)) continue;
        const water = tile._mineType === 'water';
        const pulse = 0.72 + Math.sin(now / 420 + tile.q * 0.7 + tile.r) * 0.16;
        ctx.save();
        ctx.translate(tile.x + 11, tile.y + 11);
        ctx.globalAlpha = pulse;
        ctx.fillStyle = water ? 'rgba(80,190,210,0.92)' : 'rgba(226,180,72,0.92)';
        ctx.strokeStyle = 'rgba(15,24,26,0.86)';
        ctx.lineWidth = 1.3;
        ctx.beginPath(); ctx.arc(0, 0, 5.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#102126';
        ctx.font = 'bold 8px "Segoe UI Symbol", sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(water ? '≈' : '×', 0, 0.3);
        ctx.restore();
    }
}

/**
 * 塞莱斯廷圣国【神谕】神像绘制：金色半透明带翼人形，悬浮于圣国控制的
 * 城市锚点上方（无城市则跳过）。光晕半径/alpha 随 stage 1→3 递增（神谕封顶 3 阶）。
 * 神像在战争迷雾之上绘制，全图可见。
 */
function drawCelestineOracleStatues(now) {
    const factionKeys = Object.keys(gameState.factions || {});
    for (const campKey of factionKeys) {
        if (campKey === 'neutral') continue;
        if (!hasCelestineSynergyActive(gameState, campKey)) continue;
        const anchor = getOracleStatueAnchor(gameState, campKey);
        if (!anchor) continue;
        const oracleState = getCelestineOracleState(gameState, campKey);
        if (!oracleState) continue;

        const stage = oracleState.stage;
        const alpha = 0.45 + stage * 0.10; // 3 阶封顶：0.55 → 0.75
        const glowRadius = 20 + stage * 13; // 3 阶封顶：33 → 59
        const floatOffset = Math.sin(now / 600 + campKey.charCodeAt(0)) * 4;

        ctx.save();
        ctx.translate(anchor.x, anchor.y - 24 + floatOffset);
        ctx.globalAlpha = Math.min(alpha, 0.75);

        // 阶段光晕
        const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, glowRadius);
        grad.addColorStop(0, 'rgba(245, 215, 110, 0.6)');
        grad.addColorStop(0.4, 'rgba(245, 215, 110, 0.2)');
        grad.addColorStop(1, 'rgba(245, 215, 110, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, glowRadius, 0, Math.PI * 2);
        ctx.fill();

        // 人形剪影（简单十字形）
        ctx.shadowColor = 'rgba(245, 215, 110, 0.5)';
        ctx.shadowBlur = 12;
        ctx.strokeStyle = '#f5d76e';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        // 头部
        ctx.arc(0, -10, 4, 0, Math.PI * 2);
        ctx.stroke();
        // 身体
        ctx.beginPath();
        ctx.moveTo(0, -6);
        ctx.lineTo(0, 8);
        ctx.stroke();
        // 双臂
        ctx.beginPath();
        ctx.moveTo(-8, -2);
        ctx.lineTo(8, -2);
        ctx.stroke();
        // 双翼
        const wingSpread = 16 + stage * 2;
        const wingAngle = 0.35 + stage * 0.04;
        ctx.strokeStyle = 'rgba(245, 215, 110, 0.7)';
        ctx.lineWidth = 1.8;
        // 左翼
        ctx.beginPath();
        ctx.moveTo(-4, -4);
        ctx.quadraticCurveTo(-wingSpread, -12 - stage, -wingSpread * 0.7, 8);
        ctx.stroke();
        // 右翼
        ctx.beginPath();
        ctx.moveTo(4, -4);
        ctx.quadraticCurveTo(wingSpread, -12 - stage, wingSpread * 0.7, 8);
        ctx.stroke();

        ctx.shadowBlur = 0;
        ctx.restore();
    }
}

/**
 * 神谕指引光束绘制（战争迷雾之上）。两段式：
 * 蓄力（神像处光环胀缩）→ 光束头沿弧线飞向目标（亮头+渐隐尾迹）→
 * 弹着（目标处双环爆发 + 竖直光柱）+ 整束余辉淡出。
 */
function drawCelestineOracleBeams(now) {
    for (let i = celestineOracleBeams.length - 1; i >= 0; i--) {
        const fx = celestineOracleBeams[i];
        const elapsed = now - fx.startTime;
        if (elapsed < 0) continue; // 错峰升空（赐福晚于神罚）
        const impactAt = fx.chargeMs + fx.travelMs;
        const total = impactAt + fx.lingerMs;
        if (elapsed > total) { celestineOracleBeams.splice(i, 1); continue; }

        const isSmite = fx.kind === 'smite';
        const coreColor = isSmite ? '#fff6d8' : '#f4fbff';
        const mainColor = isSmite ? '#f5d76e' : '#bfe3ff';
        const rimColor = isSmite ? '#ffb84d' : '#8fd0ff';

        const fromX = fx.fromX, fromY = fx.fromY - 24; // 与神像悬浮高度对齐
        const toX = fx.toX, toY = fx.toY;
        const dist = Math.hypot(toX - fromX, toY - fromY) || 1;
        const lift = Math.min(64, 26 + dist * 0.14);
        const ctrlX = (fromX + toX) / 2;
        const ctrlY = Math.min(fromY, toY) - lift;
        const pointAt = t => ({
            x: (1 - t) * (1 - t) * fromX + 2 * (1 - t) * t * ctrlX + t * t * toX,
            y: (1 - t) * (1 - t) * fromY + 2 * (1 - t) * t * ctrlY + t * t * toY
        });

        ctx.save();

        // ── 蓄力：神像处光环胀缩 + 升起的辉点 ──
        if (elapsed < impactAt) {
            const chargeT = Math.min(1, elapsed / fx.chargeMs);
            const ringR = 8 + chargeT * 20;
            ctx.globalAlpha = 0.7 * Math.sin(chargeT * Math.PI * 0.5 + 0.2);
            ctx.strokeStyle = mainColor;
            ctx.lineWidth = 2;
            ctx.shadowColor = mainColor;
            ctx.shadowBlur = 14;
            ctx.beginPath();
            ctx.arc(fromX, fromY, ringR, 0, Math.PI * 2);
            ctx.stroke();
        }

        // ── 飞行：光束头沿弧线推进，尾迹为渐亮线段 ──
        const travelT = Math.max(0, Math.min(1, (elapsed - fx.chargeMs) / fx.travelMs));
        const fadeT = elapsed > impactAt ? (elapsed - impactAt) / fx.lingerMs : 0;
        const beamAlpha = elapsed > impactAt ? (1 - fadeT) : travelT > 0 ? 0.55 + travelT * 0.45 : 0;
        if (travelT > 0 && beamAlpha > 0) {
            const eased = 1 - Math.pow(1 - travelT, 2.4);
            const segments = 26;
            const headIdx = Math.max(1, Math.round(segments * eased));
            // 光晕层 + 核心层双描边
            for (const [width, color, alphaScale, blur] of [
                [7, rimColor, 0.35, 18],
                [3.2, mainColor, 0.8, 10],
                [1.4, coreColor, 1, 4]
            ]) {
                ctx.globalAlpha = Math.min(1, beamAlpha * alphaScale);
                ctx.strokeStyle = color;
                ctx.lineWidth = width;
                ctx.lineCap = 'round';
                ctx.shadowColor = color;
                ctx.shadowBlur = blur;
                ctx.beginPath();
                const start = pointAt(0);
                ctx.moveTo(start.x, start.y);
                for (let s = 1; s <= headIdx; s++) {
                    const p = pointAt(s / headIdx * eased);
                    ctx.lineTo(p.x, p.y);
                }
                ctx.stroke();
            }
            // 光束头彗核
            if (elapsed <= impactAt) {
                const head = pointAt(eased);
                const headGrad = ctx.createRadialGradient(head.x, head.y, 0, head.x, head.y, 12);
                headGrad.addColorStop(0, coreColor);
                headGrad.addColorStop(0.45, mainColor);
                headGrad.addColorStop(1, 'rgba(245, 215, 110, 0)');
                ctx.globalAlpha = 0.95;
                ctx.shadowBlur = 0;
                ctx.fillStyle = headGrad;
                ctx.beginPath();
                ctx.arc(head.x, head.y, 12, 0, Math.PI * 2);
                ctx.fill();
            }
        }

        // ── 弹着：目标处双环爆发 + 竖直光柱 ──
        if (elapsed > impactAt) {
            const burstT = Math.min(1, fadeT / 0.6);
            ctx.shadowBlur = 0;
            // 双环
            for (const [delayFrac, color, width] of [[0, coreColor, 2.6], [0.22, rimColor, 1.6]]) {
                const ringT = Math.max(0, Math.min(1, (fadeT - delayFrac) / (1 - delayFrac)));
                if (ringT <= 0 || ringT >= 1) continue;
                ctx.globalAlpha = (1 - ringT) * 0.85;
                ctx.strokeStyle = color;
                ctx.lineWidth = width;
                ctx.shadowColor = color;
                ctx.shadowBlur = 10;
                ctx.beginPath();
                ctx.arc(toX, toY, 6 + ringT * 44, 0, Math.PI * 2);
                ctx.stroke();
            }
            // 竖直光柱（自目标上空垂落的圣光）
            const pillarAlpha = (1 - fadeT) * 0.55;
            if (pillarAlpha > 0.02) {
                const pillarW = 16 * (1 - burstT * 0.4);
                const pillarGrad = ctx.createLinearGradient(toX, toY - 120, toX, toY + 6);
                pillarGrad.addColorStop(0, 'rgba(255, 250, 230, 0)');
                pillarGrad.addColorStop(0.55, isSmite ? 'rgba(245, 215, 110, 0.55)' : 'rgba(191, 227, 255, 0.5)');
                pillarGrad.addColorStop(1, isSmite ? 'rgba(255, 246, 216, 0.9)' : 'rgba(244, 251, 255, 0.85)');
                ctx.globalAlpha = pillarAlpha;
                ctx.shadowBlur = 0;
                ctx.fillStyle = pillarGrad;
                ctx.fillRect(toX - pillarW / 2, toY - 120, pillarW, 126);
            }
        }

        ctx.restore();
    }
}

// Shared terrain-material pass: tile bases, ground, waterways, relief and
// deferred details in the canonical order. Draws into any 2D context so the
// Pixi terrain snapshot is produced by exactly the same code as direct
// Canvas rendering — the two backends can never diverge visually.
function _drawTerrainMaterials(targetCtx, now, { tiles, visualGrid, layeredTerrain, materialOptions, tileBaseOptions }) {
    if (visualGrid) drawVisualFillerTiles(targetCtx, visualGrid.fillers);
    for (let i = 0, len = tiles.length; i < len; i++) {
        tiles[i].drawBase(targetCtx, tileBaseOptions);
    }
    // Fixed map-material order: neutral water, terrain floor, coast/river,
    // terrain relief, then fortifications/bridges/ports. Every phase shares
    // the cached real-board clip (plus render-only fillers in borderless mode).
    canvasBattlefieldLayers.renderGround(targetCtx, materialOptions);
    canvasBattlefieldLayers.renderWaterways(targetCtx, materialOptions);
    canvasBattlefieldLayers.renderRelief(targetCtx, materialOptions);
    canvasBattlefieldLayers.renderDetails(targetCtx, materialOptions);
    if (layeredTerrain) {
        for (let i = 0, len = tiles.length; i < len; i++) tiles[i].drawDeferredMapDetails(targetCtx);
    }
}

const defaultTerrainBounds = Object.freeze(getDefaultBoardPaintBounds());

function getActiveBorderlessGrid(tiles = gameState.tiles) {
    return getBorderlessVisualGrid(tiles, gameState.tileMap, getBorderlessTrimRows(gameState),
        getAuthoredBoard(gameState)?.neutralFiller===true);
}

export function getTerrainPaintBounds() {
    if (gameState.boardLayout !== 'borderless' || !gameState.tiles.length) return defaultTerrainBounds;
    return getActiveBorderlessGrid().bounds || defaultTerrainBounds;
}

/**
 * Paint the full terrain slice into an offscreen 2D context for the Pixi
 * terrain texture. Assumes renderGame() has already synced
 * canvasBattlefieldLayers this frame (it runs unconditionally each frame).
 *
 * options.finalizeFades: paint every fading tile at its fade TARGET color.
 * Used as the far end of the GPU terrain crossfade — the texture must show
 * the post-capture state while on-screen tiles are still mid-transition.
 * The caller sizes the buffer to options.bounds and positions the Pixi
 * sprite at its left/top in world space, not at the viewport's origin.
 */
export function renderTerrainSnapshot(targetCtx, now, pixelRatio = 1, options = undefined) {
    const tiles = gameState.tiles;
    const visualGrid = gameState.boardLayout === 'borderless'
        ? getActiveBorderlessGrid(tiles)
        : null;
    const layeredTerrain = canvasBattlefieldLayers.terrainActive;
    const materialOptions = { now, reducedMotion: settings.reducedMotion === true };
    const tileBaseOptions = layeredTerrain
        ? (visualGrid ? FLAT_LAYERED_TILE_BASE_OPTIONS : LAYERED_TILE_BASE_OPTIONS)
        : (visualGrid ? FLAT_TILE_BASE_OPTIONS : undefined);
    // 临时把渐变中的地块推到目标色再绘制；filler 地块经 getter 代理
    // 源地块的 currentColor，同样被覆盖。绘制后原样恢复。
    const restore = options?.finalizeFades === true ? [] : null;
    if (restore) {
        for (let i = 0, len = tiles.length; i < len; i++) {
            const tile = tiles[i];
            if (tile.fadeStartTime && tile.targetColor && tile.currentColor !== tile.targetColor) {
                restore.push(tile, tile.currentColor);
                tile.currentColor = tile.targetColor;
            }
        }
    }
    try {
        const { left, top } = options?.bounds || visualGrid?.bounds || defaultTerrainBounds;
        targetCtx.resetTransform();
        targetCtx.clearRect(0, 0, targetCtx.canvas.width, targetCtx.canvas.height);
        targetCtx.setTransform(pixelRatio, 0, 0, pixelRatio, -left * pixelRatio, -top * pixelRatio);
        if (reliefTerrain) reliefTerrain(targetCtx);
        else _drawTerrainMaterials(targetCtx, now, { tiles, visualGrid, layeredTerrain, materialOptions, tileBaseOptions });
    } finally {
        if (restore) {
            for (let i = 0; i < restore.length; i += 2) restore[i].currentColor = restore[i + 1];
        }
    }
}

function drawRiverGateMapMarkers() {
    const gate = getRiverGate(gameState);
    const river = gate && gameState.riverTopology?.rivers?.get(gate.riverId);
    if (!river) return;
    const x = LOGICAL_W / 2;
    const y = LOGICAL_H / 2;
    const halfWidth = HEX_SIZE * Math.sqrt(3) / 2;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const [color, width, dash] of [
        ['rgba(15,73,98,0.78)', 18, []],
        ['rgba(141,222,245,0.82)', 2, [8, 5]]
    ]) {
        ctx.beginPath();
        let drawing = false;
        for (const segment of river.segments) {
            if (!isRiverSegmentFlooded(gameState, segment)) {
                drawing = false;
                continue;
            }
            if (!drawing) ctx.moveTo(x + segment.from.x * halfWidth, y + segment.from.y * HEX_SIZE / 2);
            ctx.lineTo(x + segment.to.x * halfWidth, y + segment.to.y * HEX_SIZE / 2);
            drawing = true;
        }
        ctx.setLineDash(dash);
        ctx.lineWidth = width;
        ctx.strokeStyle = color;
        ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.restore();
}

function drawRiverGateMapLabels() {
    const gate = getRiverGate(gameState);
    const river = gate && gameState.riverTopology?.rivers?.get(gate.riverId);
    if (!river) return;
    const openLane = getRiverGateOpenLane(gameState);
    const x = LOGICAL_W / 2;
    const y = LOGICAL_H / 2;
    const translate = text => (globalThis.gameI18n?.t ? globalThis.gameI18n.t(text) : text);
    const viewingCamp = gameState.skirmishFog ? getViewingCamp() : null;
    const isRevealed = coords => {
        if (!gameState.skirmishFog) return true;
        return coords.some(([q, r]) => {
            const tile = gameState.tileMap.get(`${q},${r}`);
            return tile && getTileVisibilityState(tile, viewingCamp, gameState) !== 'unexplored';
        });
    };
    const gateTile = gameState.tileMap.get(`${gate.q},${gate.r}`);
    const labels = [
        [x - 58, y - HEX_SIZE * 7.5, translate(openLane === 'north' ? '北桥通行' : '北侧封渡'), openLane === 'north', [[2, -5], [3, -5]]],
        [x - 58, y - HEX_SIZE * 1.5, translate('中桥常开'), true, [[0, -1], [1, -1]]],
        ...(gateTile ? [[gateTile.x + 74, gateTile.y - 11, translate('中央水闸'), true, [[gate.q, gate.r]]]] : []),
        [x - 58, y + HEX_SIZE * 7.5, translate(openLane === 'south' ? '南渡口通行' : '南侧封渡'), openLane === 'south', [[-3, 5], [-2, 5]]]
    ];
    ctx.save();
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const [labelX, labelY, label, active, coords] of labels) {
        if (!isRevealed(coords)) continue;
        const width = ctx.measureText(label).width + 16;
        ctx.fillStyle = active ? '#193f32' : '#17394e';
        roundRectPath(ctx, labelX - width / 2, labelY - 11, width, 22, 6);
        ctx.fill();
        ctx.fillStyle = active ? '#ddf0c0' : '#b8e8fa';
        ctx.fillText(label, labelX, labelY + 1);
    }
    ctx.restore();
}

export function renderGame() {
    return perfEnabled() ? measure('renderGame', _renderGame) : _renderGame();
}
function _drawBoardBorders(tiles, tileMap, districts, camps, bounds = defaultTerrainBounds) {
    const showGrid = settings.showGrid !== false;
    if (!tiles.length || (!showGrid && !districts?.length && !camps?.length)) return;
    const previous = _boardBorderLayer;
    // Border strokes are cached in world space, including both tall/wide
    // maps and the palace's independent horizontal overhang.
    const inset = BORDER_LAYER_PADDING + (gameState._campaignCamera?.horizontalBleed || 0);
    const left = bounds.left - inset, top = bounds.top - BORDER_LAYER_PADDING;
    const width = bounds.right - left + inset, height = bounds.bottom - top + BORDER_LAYER_PADDING;
    const ratio = getCanvasPixelRatio();
    if (!previous || previous.tiles !== tiles || previous.tileMap !== tileMap
        || previous.tileCount !== tiles.length || previous.districts !== districts
        || previous.camps !== camps || previous.showGrid !== showGrid || previous.ratio !== ratio
        || previous.left !== left || previous.top !== top || previous.width !== width || previous.height !== height) {
        const canvas = previous?.canvas || document.createElement('canvas');
        canvas.width = Math.round(width * ratio);
        canvas.height = Math.round(height * ratio);
        const layer = canvas.getContext('2d');
        if (!layer) {
            if (showGrid) drawAllBorders(ctx, tiles, tileMap);
            drawDistrictBorders(ctx, districts);
            drawCampBorders(ctx, camps);
            return;
        }
        layer.setTransform(ratio, 0, 0, ratio, -left * ratio, -top * ratio);
        if (showGrid) drawAllBorders(layer, tiles, tileMap);
        drawDistrictBorders(layer, districts);
        drawCampBorders(layer, camps);
        _boardBorderLayer = { canvas, tiles, tileMap, tileCount: tiles.length, districts, camps, showGrid, ratio, left, top, width, height };
    }
    ctx.drawImage(_boardBorderLayer.canvas, left, top, width, height);
}

const _fogGradients = new WeakMap();

function _getFogGradient(tile, unexplored) {
    let gradients = _fogGradients.get(tile);
    if (!gradients) {
        gradients = {};
        _fogGradients.set(tile, gradients);
    }
    const key = unexplored ? 'unexplored' : 'explored';
    if (gradients[key]) return gradients[key];
    const { x, y } = tile;
    const gradient = ctx.createRadialGradient(x, y, HEX_SIZE * (unexplored ? 0.1 : 0.3), x, y, HEX_SIZE * 1.05);
    if (unexplored) {
        gradient.addColorStop(0, '#06070e');
        gradient.addColorStop(0.6, '#080911');
        gradient.addColorStop(1, 'rgba(12,13,22,0.95)');
    } else {
        gradient.addColorStop(0, '#000');
        gradient.addColorStop(1, 'rgba(0,0,0,0.7)');
    }
    gradients[key] = gradient;
    return gradient;
}

function _drawFogTile(tile, fog, tileBaseOptions) {
    if (fog.alpha <= 0) return;
    const unexplored = fog.state === 'unexplored';
    if (!unexplored) {
        if (tile.isVisualFiller) drawVisualFillerTile(ctx, tile);
        else tile.drawBase(ctx, tileBaseOptions);
    }
    const opacity = ctx.globalAlpha;
    ctx.globalAlpha = opacity * Math.min(1, fog.alpha);
    ctx.fillStyle = _getFogGradient(tile, unexplored);
    hexPath(ctx, tile.x, tile.y, HEX_SIZE);
    ctx.fill();
    ctx.globalAlpha = opacity;
}

function _renderGame() {
    const now = performance.now();
    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;
    frameInfo.now = now;

    // 屏幕震动
    if (screenShake.time > 0) screenShake.time = Math.max(0, screenShake.endsAt - now);
    if (screenShake.time > 0) {
        const intensity = screenShake.time / screenShake.duration;
        screenShake.x = (Math.random() - 0.5) * 8 * intensity;
        screenShake.y = (Math.random() - 0.5) * 8 * intensity;
    } else {
        screenShake.x = 0;
        screenShake.y = 0;
    }

    // Update territory fade
    const tiles = gameState.tiles;
    for (let i = 0, len = tiles.length; i < len; i++) tiles[i].updateFadeColor(now);
    const visualGrid = gameState.boardLayout === 'borderless'
        ? getActiveBorderlessGrid(tiles)
        : null;
    syncCanvasFrameStyle(Boolean(visualGrid));
    const borderTiles = visualGrid?.tiles || tiles;
    const borderTileMap = visualGrid?.tileMap || gameState.tileMap;
    const visualBoundaries = getBorderlessBoundaryTopology(visualGrid);
    const campBorderEdges = visualBoundaries?.campEdges || gameState.campBorderEdges;
    const districtBorderEdges = visualBoundaries?.districtEdges || gameState.districtBorderEdges;
    const coastEdges = visualBoundaries?.coastEdges || gameState.coastEdges;
    canvasBattlefieldLayers.sync({
        playableTiles: tiles,
        renderTiles: borderTiles,
        tileMap: gameState.tileMap,
        coastEdges,
        rivers: gameState.rivers,
        riverCrossings: gameState.riverCrossings,
        riverTopology: gameState.riverTopology,
        ports: gameState.ports
    });
    const layeredTerrain = canvasBattlefieldLayers.terrainActive;

    const boardCamera = getBoardCamera(gameState);
    if (visualGrid && boardCamera && !boardCamera.floor && (screenShake.x || screenShake.y)) {
        // At a borderless edge, shorten the shake rather than reveal unpainted
        // space beyond the terrain slice (also used by the Pixi backend).
        const bounds = visualGrid.bounds || defaultTerrainBounds;
        const topLeft = boardCamera.project(bounds.left, bounds.top);
        const bottomRight = boardCamera.project(bounds.right, bounds.bottom);
        screenShake.x = Math.max(LOGICAL_W - bottomRight.x, Math.min(-topLeft.x, screenShake.x));
        screenShake.y = Math.max(LOGICAL_H - bottomRight.y, Math.min(-topLeft.y, screenShake.y));
    }
    const viewportTransform = boardCamera ? ctx.getTransform() : null;
    ctx.save();
    ctx.translate(screenShake.x, screenShake.y);
    ctx.clearRect(-20, -20, LOGICAL_W + 40, LOGICAL_H + 40);

    if (boardCamera) {
        boardCamera.transform(ctx);
        boardCamera.backdrop?.(ctx, now);
    }

    // Terrain materials are skipped only while the Pixi adapter actually owns
    // the static terrain slice (never inferred from settings, which can point
    // at a backend that failed to initialize or has fallen back mid-game).
    const materialOptions = { now, reducedMotion: settings.reducedMotion === true };
    const tileBaseOptions = layeredTerrain
        ? (visualGrid ? FLAT_LAYERED_TILE_BASE_OPTIONS : LAYERED_TILE_BASE_OPTIONS)
        : (visualGrid ? FLAT_TILE_BASE_OPTIONS : undefined);
    const beta = prepareBetaBoard(gameState, boardCamera, visualGrid);
    // Pixi's interaction hints sit above its terrain but below this Canvas.
    // The palace owns both its floor and hints on Canvas, in camera space.
    reliefTerrain = boardCamera?.floor ? null : beta;
    if (beta && (boardCamera?.floor || !battlefieldDelegation.terrain)) beta(ctx);
    if (!beta && !boardCamera?.floor && !battlefieldDelegation.terrain) {
        _drawTerrainMaterials(ctx, now, { tiles, visualGrid, layeredTerrain, materialOptions, tileBaseOptions });
    }
    if (!beta) boardCamera?.floor?.(ctx, now);
    // Scenario floor effects also overlay the normal terrain (e.g. Griffin Gate).
    drawFxLayer('palaceFloor', ctx, now);
    drawRiverGateMapMarkers();
    const linkedBrigadePositions = drawKmtLinkGround(now);
    // Faction-tinted military-map city outline stays below every object, but
    // remains visible around a unit that covers the central castle glyph.
    // City markers, flag poles and hover/selection overlays have no Pixi
    // equivalent, so they stay on Canvas in every delegation mode.
    if (!beta) for (let i = 0, len = tiles.length; i < len; i++) tiles[i].drawCityMapMarker();
    for (let i = 0, len = tiles.length; i < len; i++) tiles[i].drawOverlay();
    // 国界线/区划线置于所有部队、旗杆、先锋旗与将领元素之下。
    const riverSegments = gameState?.riverTopology?.segmentsByKey;
    // 跳过与河段重合的国界：(qa,ra)↔(qb,rb) 边上有河流则跳过，让河段视觉清晰。
    const palaceBorders = boardCamera?.territoryBorders?.();
    const campNoRiver = _filterEdgesSkippingRivers(palaceBorders?.camps || campBorderEdges, riverSegments);
    _drawBoardBorders(borderTiles, borderTileMap,
        _filterEdgesSkippingRivers(palaceBorders?.districts || districtBorderEdges, riverSegments), campNoRiver, visualGrid?.bounds);
    boardCamera?.drawMovingBorders?.(ctx);
    // City health belongs to the ground, under walls, portraits and troop HUD.
    _drawCityWallFrames(ctx, now);
    if (beta) relief.drawWalls(ctx);
    else boardCamera?.walls?.(ctx);
    for (let i = 0, len = tiles.length; i < len; i++) tiles[i].drawFlagPole();

    // ── 将领特效图层：ground（地块覆盖层之后、先锋旗立绘之前）──
    drawFxLayer('ground', ctx, now);

    // 单位六边形辉光（禁锢光环 + 铁卫护盾基底环）
    drawUnitHexAuras(now);
    for (const { x, y } of linkedBrigadePositions) drawKmtLinkParticles(ctx, x, y, now);
    // 将领透明底立绘（先锋旗）— 在单位之下，旗帜/徽章/标识全部覆盖立绘
    drawCommanderPennants();
    // ── 将领特效图层：underUnits（立绘之后、单位徽章之前；圣骑士剑环后半圈）──
    drawFxLayer('underUnits', ctx, now);
    // 纯本地操作预览先画到单位之下，球体自然遮住路线内部，避免起终点断口。
    // 委托 Pixi 时由 PixiBattlefieldRenderer 绘制，跳过 Canvas 版本避免双重绘制。
    if (!_delegateInteractionHints()) drawOperationInteractionRoute(now);
    // Units — 全部绘制，非可见地块会在后续迷雾阶段被地形覆绘+遮罩覆盖
    for (let i = 0, len = tiles.length; i < len; i++) if (!tiles[i].unit?._campaignHidden) tiles[i].drawUnit();
    // 飞行类攻击的阵亡单位在弹着帧退场，并播放对应的爆炸。
    const deathGhosts = gameState.unitDeathGhosts;
    if (deathGhosts?.length) {
        for (let i = deathGhosts.length - 1; i >= 0; i--) {
            const ghost = deathGhosts[i];
            if (now >= ghost.until) {
                deathGhosts.splice(i, 1);
                ghost.onImpact?.();
            } else {
                ghost.unit.draw({ deathGhost: true });
            }
        }
    }
    drawFxLayer('badgeLight', ctx, now);
    // Fortification foreground: front trench banks and flak parapets seat the
    // sphere inside the terrain instead of letting it float above the whole
    // emplacement. These paths remain board-clipped and contain no game state.
    if (!beta && !settings.pixiTerrainMode) {
        // The palace represents the linked trenches as one marble staircase.
        // Never paint the skirmish layer's three dirt banks over those steps.
        if (!boardCamera?.floor) canvasBattlefieldLayers.renderForeground(ctx, materialOptions);
        if (layeredTerrain) {
            for (let i = 0, len = tiles.length; i < len; i++) tiles[i].drawForegroundMapDetails(ctx);
        }
    }
    // Glass refracts the pawns and front banks without washing out their
    // faction flags, nameplates, status icons, targeting, or result numbers.
    drawFxLayer('wardGlass', ctx, now);
    // Every cloth surface is deformed in one WebGL2 batch. Canvas2D finials
    // are deliberately composited afterwards so the cloth cannot cover them.
    if (perfEnabled()) measure('drawBattlefieldFlags', () => drawBattlefieldFlags(ctx, gameState, now));
    else drawBattlefieldFlags(ctx, gameState, now);
    for (let i = 0, len = tiles.length; i < len; i++) {
        const tile = tiles[i];
        tile.drawFlagFinial();
        if (tile.unit && !tile.unit._campaignHidden) drawUnitFlagFinial(tile.unit, gameState);
    }
    // 将领名牌置于城池血条框、工事前景与旗帜之上，保证名牌不被遮挡。
    for (let i = 0, len = tiles.length; i < len; i++) {
        const unit = tiles[i].unit;
        if (unit && !unit._campaignHidden) {
            drawCommanderNameBadge(unit, gameState);
            drawUnitStatusRow(unit, gameState);
        }
    }
    if (deathGhosts?.length) {
        for (let i = 0; i < deathGhosts.length; i++) {
            const ghost = deathGhosts[i];
            if (ghost?.unit && now < ghost.until) {
                drawCommanderNameBadge(ghost.unit, gameState, { deathGhost: true });
                drawUnitStatusRow(ghost.unit, gameState, { deathGhost: true });
            }
        }
    }

    // ── 火海视觉特效 & 将领特效图层：aboveUnits（单位徽章与旗帜之后绘制，保证可读性）──
    _drawFireSeaTiles(tiles, now);
    drawFxLayer('aboveUnits', ctx, now);
    drawAureliaGuardPetals(now);

    // 统一“符号+标签”宣告特效（技能/士气/晋升）
    if (iconEffects.length) {
        if (perfEnabled()) measure('drawIconEffects',()=>drawIconEffects(now));
        else drawIconEffects(now);
    }

    // ── 将领特效图层：overSkillFx（技能特效之后；圣骑士剑环前半圈）──
    drawFxLayer('overSkillFx', ctx, now);

    // 统一空军视图叠加层（不限制己方回合）
    drawAirViewOverlay(now);

    // 范围光圈
    drawRangeApertures(now);

    // 对策卡手牌 — 独立 canvas 渲染（见 drawCardCanvas）
    // 暗角 — 仅雨天生效
    if (gameState.weather === 'rain') _paintInViewport(ctx, viewportTransform, () => {
        const vignetteGrad = ctx.createRadialGradient(
            LOGICAL_W / 2, LOGICAL_H / 2, LOGICAL_H * 0.3,
            LOGICAL_W / 2, LOGICAL_H / 2, LOGICAL_H * 0.8
        );
        vignetteGrad.addColorStop(0, 'rgba(0,0,0,0)');
        vignetteGrad.addColorStop(1, 'rgba(0,0,0,0.4)');
        ctx.fillStyle = vignetteGrad;
        ctx.fillRect(-20, -20, LOGICAL_W + 40, LOGICAL_H + 40);
    });

    // 诺克提斯【血月】：全屏血红色调 + 暗角，脉动呼吸感。
    if (gameState.weather === 'bloodMoon') {
        _paintInViewport(ctx, viewportTransform, () => {
            const pulse = 0.10 + Math.sin(now / 900) * 0.03;
            ctx.fillStyle = `rgba(150,10,25,${pulse})`;
            ctx.fillRect(-20, -20, LOGICAL_W + 40, LOGICAL_H + 40);
            const vg = ctx.createRadialGradient(
                LOGICAL_W / 2, LOGICAL_H / 2, LOGICAL_H * 0.25,
                LOGICAL_W / 2, LOGICAL_H / 2, LOGICAL_H * 0.85
            );
            vg.addColorStop(0, 'rgba(0,0,0,0)');
            vg.addColorStop(1, 'rgba(40,0,6,0.5)');
            ctx.fillStyle = vg;
            ctx.fillRect(-20, -20, LOGICAL_W + 40, LOGICAL_H + 40);
        });

        // 血月本体：在锚点城市上方绘制红色血月
        const anchor = gameState._bloodMoonAnchor;
        if (anchor && Number.isFinite(anchor.x)) {
            const mx = anchor.x, my = anchor.y - 80;
            const moonPulse = 0.85 + 0.1 * Math.sin(now / 500);
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            // 月晕
            const halo = ctx.createRadialGradient(mx, my, 0, mx, my, 100);
            halo.addColorStop(0, 'rgba(200, 20, 40, 0.25)');
            halo.addColorStop(0.6, 'rgba(100, 10, 25, 0.12)');
            halo.addColorStop(1, 'rgba(40, 0, 6, 0)');
            ctx.fillStyle = halo;
            ctx.fillRect(mx - 100, my - 100, 200, 200);
            // 月面
            ctx.shadowColor = '#cc1122';
            ctx.shadowBlur = 25 + 8 * Math.sin(now / 400);
            ctx.globalAlpha = moonPulse * 0.8;
            ctx.fillStyle = '#cc1122';
            ctx.beginPath();
            ctx.arc(mx, my, 26 + 3 * Math.sin(now / 600), 0, Math.PI * 2);
            ctx.fill();
            // 暗纹
            ctx.globalAlpha = 0.3;
            ctx.shadowBlur = 0;
            ctx.fillStyle = '#330005';
            ctx.beginPath();
            ctx.arc(mx - 5, my - 3, 8, 0, Math.PI * 2);
            ctx.fill();
            ctx.beginPath();
            ctx.arc(mx + 4, my + 2, 5, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }
    }

    // 部署阶段横幅 / 部署完成后一次性UI重置
    if (gameState.commanderPhase === 'deployment') {
        const alpha = 0.55 + Math.sin(now / 600) * 0.08;
        // 联机模式以玩家自身阵营为准
        const myCamp = isNetworkGame() ? getRoleCamp(gameState, getMyRole()) : gameState.currentCamp;
        const myKey = campToKey(myCamp);
        const iAmDeployed = myKey === 'player1' ? gameState.commanderP1Deployed : myKey === 'player2' ? gameState.commanderP2Deployed : gameState.commanderP3Deployed;
        ctx.save();
        // 逐格暗色蒙层：跳过己方可部署单位（已部署则全屏暗色）
        for (const tile of gameState.tiles) {
            const u = tile.unit;
            if (!iAmDeployed && u && u.camp === myCamp) continue;
            hexPath(ctx, tile.x, tile.y, HEX_SIZE);
            ctx.fillStyle = 'rgba(0,0,0,0.35)';
            ctx.fill();
        }
        // 横幅文字
        _paintInViewport(ctx, viewportTransform, () => {
            ctx.fillStyle = `rgba(255,215,0,${alpha})`;
            ctx.font = 'bold 18px Arial';
            ctx.textAlign = 'center';
            ctx.shadowColor = '#000';
            ctx.shadowBlur = 8;
            if (iAmDeployed) {
                ctx.fillText('⏳ 已部署，等待对方...', LOGICAL_W / 2, 36);
            } else {
                ctx.fillText('⚑ 部署阶段 — 点击己方单位挂载将领', LOGICAL_W / 2, 36);
            }
        });
        ctx.restore();
    }

    // 回合切换闪光
    if (turnFlash.alpha > 0) {
        _paintInViewport(ctx, viewportTransform, () => {
            ctx.fillStyle = turnFlash.color;
            ctx.globalAlpha = turnFlash.alpha;
            ctx.fillRect(-20, -20, LOGICAL_W + 40, LOGICAL_H + 40);
        });
        turnFlash.alpha = Math.max(0, turnFlash.alpha - 0.008);
    }

    // 边框辉光（统一机制：技能宣告/斩将士气等共用，颜色由触发方指定）
    if (borderFlash.alpha > 0.001) {
        _paintInViewport(ctx, viewportTransform, () => {
            ctx.globalAlpha = borderFlash.alpha;
            _drawBorderGlow(ctx, borderFlash.color || '#ffd700', 60, LOGICAL_W, LOGICAL_H);
        });
        borderFlash.alpha *= 0.96;
    }

    // 环境粒子 — throttle to ~3/sec（非雨天）
    if (gameState.weather !== 'rain' && now - _lastParticleSpawn > 330 && particles.length < 60) {
        _lastParticleSpawn = now;
        particles.push(new VisualParticle(
            Math.random() * LOGICAL_W, LOGICAL_H + 5,
            (Math.random() - 0.5) * 20, -(30 + Math.random() * 50),
            `rgba(255,255,200,${0.1 + Math.random() * 0.2})`,
            1 + Math.random() * 2,
            3 + Math.random() * 4
        ));
    }

    // 天气粒子生成
    spawnWeatherParticles(now, gameState.weather, LOGICAL_W, LOGICAL_H);

    // 粒子
    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        if (!p.update(dt)) { particles.splice(i, 1); continue; }
        p.draw(ctx);
    }

    // ── 雨天渲染 ──
    if (gameState.weather === 'rain') {
        // 雨滴更新与绘制
        for (let i = rainParticles.length - 1; i >= 0; i--) {
            const r = rainParticles[i];
            r.x += r.vx * dt; r.y += r.vy * dt;
            if (r.y > LOGICAL_H + 20) {
                // 落地溅射
                if (splashParticles.length < 80) {
                    for (let s = 0; s < 3; s++) {
                        splashParticles.push({
                            x: r.x, y: LOGICAL_H,
                            vx: -20 + Math.random() * 40,
                            vy: -(30 + Math.random() * 50),
                            life: 0.3 + Math.random() * 0.2,
                            maxLife: 0.5,
                            size: 2 + Math.random() * 2
                        });
                    }
                }
                rainParticles.splice(i, 1); continue;
            }
            ctx.save();
            ctx.globalAlpha = r.alpha;
            ctx.strokeStyle = '#b4c8f0';
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.moveTo(r.x, r.y);
            ctx.lineTo(r.x, r.y + r.length);
            ctx.stroke();
            ctx.restore();
        }
        // 溅射粒子
        for (let i = splashParticles.length - 1; i >= 0; i--) {
            const s = splashParticles[i];
            s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 200 * dt;
            s.life -= dt;
            if (s.life <= 0) { splashParticles.splice(i, 1); continue; }
            const alpha = s.life / s.maxLife;
            ctx.save();
            ctx.globalAlpha = alpha * 0.6;
            ctx.fillStyle = '#78a0ff';
            ctx.beginPath();
            ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }
    }

    // ── 雾天渲染 ──
    if (gameState.weather === 'fog') {
        // 底层薄雾（呼吸）
        const t = now / 1000;
        const baseAlpha = 0.16 + Math.sin(t * 0.3) * 0.05;
        _paintInViewport(ctx, viewportTransform, () => {
            ctx.fillStyle = `rgba(200,210,220,${baseAlpha})`;
            ctx.fillRect(-20, -20, LOGICAL_W + 40, LOGICAL_H + 40);
        });
        // 雾团
        for (let i = fogBlobs.length - 1; i >= 0; i--) {
            const b = fogBlobs[i];
            b.x += b.vx * dt; b.y += b.vy * dt;
            const elapsed = (now - b.born) / 1000;
            if (elapsed > b.maxLife) { fogBlobs.splice(i, 1); continue; }
            let a = b.alpha;
            if (elapsed < 1.5) a *= elapsed / 1.5;
            else if (elapsed > b.maxLife - 1.5) a *= (b.maxLife - elapsed) / 1.5;
            if (a <= 0) continue;
            ctx.save();
            // 用多个错位柔光斑拼出不规则雾团
            const seed = b.born;
            const n = 3 + Math.floor(((seed * 7) % 100) / 25);  // 3-5 个斑
            for (let k = 0; k < n; k++) {
                const kx = (seed * (13 + k * 7)) % 100 / 100;
                const ky = (seed * (17 + k * 11)) % 100 / 100;
                const kr = 0.45 + ((seed * (23 + k * 3)) % 100) / 200;  // 0.45-0.95
                const cx = b.x + (kx - 0.5) * b.rx * 1.2;
                const cy = b.y + (ky - 0.5) * b.ry * 1.2;
                const cr = b.rx * kr;
                const spotGrad = ctx.createRadialGradient(cx, cy, cr * 0.1, cx, cy, cr);
                spotGrad.addColorStop(0, `rgba(210,220,230,${a * 0.7})`);
                spotGrad.addColorStop(0.3, `rgba(210,220,230,${a * 0.4})`);
                spotGrad.addColorStop(0.6, `rgba(210,220,230,${a * 0.1})`);
                spotGrad.addColorStop(1, 'rgba(210,220,230,0)');
                ctx.fillStyle = spotGrad;
                ctx.beginPath();
                ctx.arc(cx, cy, cr, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.restore();
        }
    }

    // ── 风天渲染 ──
    if (gameState.weather === 'wind') {
        for (let i = windStreaks.length - 1; i >= 0; i--) {
            const w = windStreaks[i];
            w.x += w.speed * dt; w.y += w.vy * dt;
            w.life -= dt;
            if (w.life <= 0 || w.x > LOGICAL_W + 60) { windStreaks.splice(i, 1); continue; }
            const alpha = (w.life / w.maxLife) * w.alpha;
            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.strokeStyle = '#c8dcc8';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(w.x, w.y);
            ctx.lineTo(w.x + w.length, w.y + w.vy * 0.02);
            ctx.stroke();
            ctx.restore();
        }
    }
    // ── 将领特效图层：weatherOverlay（天气粒子之后；占星者星光力场覆绘）──
    drawFxLayer('weatherOverlay', ctx, now);

    drawCommanderImpacts(ctx, now, settings.reducedMotion === true, unit => {
        if(!unit?.tile)return null;
        const pos=getUnitVisualPos(unit);
        const pennant=commanderPennantFrame(unit,pos,now);
        return {...pos,pennantTop:pennant.anchorY+(pennant.pY-pennant.anchorY)*pennant.drawScale,
            titleVisible:commanderPennantVisible(unit,unit.tile,getViewingCamp())};
    });

    drawOrbitalAuthorizationSignals(ctx,gameState,now,settings.reducedMotion===true);

    // 攻击闪光
    drawAttackFlashes(ctx, now);

    // 炮弹飞行特效 + 文化特色炮击弹道（法式重炮/喀秋莎火箭群）
    updateProjectiles(now);
    drawProjectiles(ctx, now);
    updateHeavyCannonShells(now);
    drawHeavyCannonShells(ctx, now);
    updateKatyushaRockets(now);
    drawKatyushaRockets(ctx, now);
    // 鱼雷与水柱在单位上方表现，确保低对比度水下轨迹仍可辨识。
    updateTorpedoes(now);
    drawTorpedoes(ctx, now);
    // 无人机弹道
    updateDroneProjectiles(now);
    drawDroneProjectiles(ctx, now);
    // 无人机自爆AA子弹流
    updateDroneSuicideFlak(now);
    drawDroneSuicideFlak(ctx, now);
    // 无人机自爆俯冲
    updateDroneDives(now);
    drawDroneDives(ctx, now);

    // ── 将领特效图层：projectiles（通用弹道之后；至圣斩弹射飞剑）──
    drawFxLayer('projectiles', ctx, now);

    // 斩击标记
    drawSlashMarks(ctx, now);
    drawMeleeSlashes(ctx, now);
    // Target-space critical streaks precede fog and result typography. Do
    // not leak a hit in unexplored terrain through translucent fog.
    const canSeeCombatImpact=(q,r)=>{
        const tile = gameState.tileMap.get(`${q},${r}`);
        if (!tile || tile.unit?._campaignHidden) return false;
        const viewer = getViewingCamp();
        return getPresentedTileVisibilityState(tile, viewer, gameState, now) === 'visible'
            && (!tile.unit || isUnitVisibleToCamp(tile.unit, viewer, gameState));
    };
    drawPhysicalCriticalImpacts(ctx, now, canSeeCombatImpact);
    drawPurpleHeartImpacts(ctx,gameState,now,canSeeCombatImpact,settings.reducedMotion);

    // 治疗 / 招募光环
    drawSoftFlashes(ctx, now);

    // ── 将领特效图层：combatFx（治疗光环之后、雷击之前；吸血鬼血流）──
    drawFxLayer('combatFx', ctx, now);
    drawCultureStrikeEffects(gameState, ctx, now);

    // 雷击对策卡通用特效
    updateLightningBolts(now);
    drawLightningBolts(ctx, now);

    // 天基打击轨道光束（天鹰协同奖励卡特效）
    updateOrbitalBeams(now);
    drawOrbitalBeams(ctx, now);

    // 诺克提斯【血月】月蚀环形斩击
    updateBloodMoonSlashes(now);
    drawBloodMoonSlashes(ctx, now);
    // 日本武士万岁冲锋残影 + 英国闪避/法国自由抵抗波纹
    updateBanzaiDashes(now);
    drawBanzaiDashes(ctx, now);
    updateGuerrillaAmbushes(now);
    drawGuerrillaAmbushes(ctx, now);
    updateRingWaves(now);
    drawRingWaves(ctx, now);
    if (gameState.kmtStrongholdImpacts.length) {
        const viewer = getViewingCamp();
        drawKmtStrongholdImpacts(ctx, gameState.kmtStrongholdImpacts, now,
            impact => getPresentedTileVisibilityState(impact, viewer, gameState, now) === 'visible');
    }

    // ── 将领特效图层：preFog（雷击之后、迷雾遮罩之前；金光/圣链/攻心波纹/统御环）──
    drawFxLayer('preFog', ctx, now);

    // 金币雨（通用城市/村庄收入特效）
    if (coinParticles.length > 0) drawCoinParticles(ctx);

    // 文字特效（在所有 VFX 之后绘制，确保不被光束/光环等特效遮挡）
    const windup = getCommanderWindupEnd(now) > now;
    if (perfEnabled()) measure('combatResultTexts',()=>drawCombatResultTexts(now,windup,boardCamera));
    else drawCombatResultTexts(now,windup,boardCamera);
    if (!windup) drawGoldTexts(now);

    // 战争迷雾遮罩（遭遇战模式）—— 在所有 VFX 之后绘制，防止特效穿透暴露位置
    if (gameState.skirmishFog) {
        const viewingCamp = getViewingCamp();
        const nowPerf = performance.now();
        for (let i = 0, len = tiles.length; i < len; i++) {
            const tile = tiles[i];
            _drawFogTile(tile, getFogAlpha(tile, viewingCamp, gameState, nowPerf), tileBaseOptions);
        }
        if (visualGrid) {
            for (const tile of visualGrid.fillers) {
                _drawFogTile(tile, getFogAlpha(tile.sourceTile, viewingCamp, gameState, nowPerf), tileBaseOptions);
            }
        }
        const visibilityStateForCoord = (q, r) => {
            const visualTile = visualGrid?.tileMap.get(`${q},${r}`) || gameState.tileMap.get(`${q},${r}`);
            if (visualTile?.isVisualFiller) {
                return getPresentedTileVisibilityState(visualTile.sourceTile, viewingCamp, gameState, nowPerf);
            }
            if (visualTile) return getPresentedTileVisibilityState(visualTile, viewingCamp, gameState, nowPerf);
            return getTileVisibilityStateByCoord(q, r, viewingCamp, gameState);
        };
        // 迷雾覆绘会盖住之前画的国界线/行政区界线 —— 仅对两侧均为已探索（无视野）地块的边线重绘，
        // 同时跳过与河流重合的边，避免国界/区界线画在河流或可见部队/旗帜上方。
        const fogCampEdges = _filterEdgesSkippingRivers(campBorderEdges, riverSegments);
        if (fogCampEdges && fogCampEdges.length > 0) {
            for (const edge of fogCampEdges) {
                const sA = visibilityStateForCoord(edge.qa, edge.ra);
                const sB = visibilityStateForCoord(edge.qb, edge.rb);
                if (sA === 'unexplored' || sB === 'unexplored') continue;
                if (sA === 'visible' || sB === 'visible') continue;
                ctx.save();
                ctx.globalAlpha = 0.25;
                ctx.lineCap = 'round';
                ctx.lineJoin = 'round';
                ctx.shadowColor = 'rgba(80,80,80,0.5)';
                ctx.shadowBlur = 6;
                ctx.setLineDash([12, 7]);
                ctx.lineWidth = 5;
                ctx.strokeStyle = 'rgba(60,60,60,0.85)';
                ctx.beginPath();
                ctx.moveTo(edge.x0, edge.y0);
                ctx.lineTo(edge.x1, edge.y1);
                ctx.stroke();
                ctx.shadowBlur = 0;
                ctx.lineDashOffset = 3;
                ctx.lineWidth = 2.5;
                ctx.strokeStyle = 'rgba(120,120,120,0.7)';
                ctx.beginPath();
                ctx.moveTo(edge.x0, edge.y0);
                ctx.lineTo(edge.x1, edge.y1);
                ctx.stroke();
                ctx.setLineDash([]);
                ctx.restore();
            }
        }
        const fogDistrictEdges = _filterEdgesSkippingRivers(districtBorderEdges, riverSegments);
        if (fogDistrictEdges && fogDistrictEdges.length > 0) {
            for (const edge of fogDistrictEdges) {
                const sA = visibilityStateForCoord(edge.qa, edge.ra);
                const sB = visibilityStateForCoord(edge.qb, edge.rb);
                if (sA === 'unexplored' || sB === 'unexplored') continue;
                if (sA === 'visible' || sB === 'visible') continue;
                ctx.save();
                ctx.globalAlpha = 0.2;
                ctx.lineCap = 'round';
                ctx.lineJoin = 'round';
                ctx.setLineDash([8, 5]);
                ctx.lineWidth = 2.3;
                ctx.strokeStyle = 'rgba(50,50,50,0.5)';
                ctx.beginPath();
                ctx.moveTo(edge.x0, edge.y0);
                ctx.lineTo(edge.x1, edge.y1);
                ctx.stroke();
                ctx.setLineDash([]);
                ctx.restore();
            }
        }
        // Navigation affordance is public interaction information, not map
        // intelligence. Keep only the fog-safe region and the moving friendly
        // badge above the mask; attack frames, terrain and occupants stay below.
        drawFogSafeMovementPreview(now, viewingCamp);
        drawFogMovementScout(now, viewingCamp);
    }

    // 任务信标提供公开导航信息，绘制在战争迷雾之上。
    drawCampaignObjectiveHighlights();
    drawRiverGateMapLabels();
    // 己方布雷信息属于私有战术标记：覆在迷雾之上，但只向所属阵营或显式全知视角显示。
    drawOwnedMineMarkers(now);

    // 塞莱斯廷圣国【神谕】神像：金色半透明带翼人形，悬浮于圣国控制的城市上方
    drawCelestineOracleStatues(now);
    // 神谕指引光束（神像→神罚/赐福目标）：与神像同层，覆于战争迷雾之上
    drawCelestineOracleBeams(now);

    ctx.restore();

    // 彩纸（不跟随震动）
    if (confettiPieces.length > 0) {
        updateConfetti(dt);
        drawConfetti(ctx);
    }

    // 烧牌属于 HUD；空袭、空运及其后的棋盘特效锚定地块。
    drawCardUseAnimation(now);
    if (boardCamera) {
        ctx.save();
        ctx.translate(screenShake.x, screenShake.y);
        boardCamera.transform(ctx);
    }
    if (perfEnabled()) measure('drawAirstrikeEffects', () => drawAirstrikeEffects(now));
    else drawAirstrikeEffects(now);
    drawAirliftEffects(now);

    // ── 将领特效图层：top（最高图层；魂卒回魂黑烟）──
    drawFxLayer('top', ctx, now);
    if (gameState.campaignMode) drawMapPlaceNames(ctx, gameState._campaignFactionConfig?.board,
        gameState.tileMap, gameState._campaignDynamicPlaceNames);

    if (boardCamera) ctx.restore();
    // 不跟随震动的粒子更新
    if (coinParticles.length > 0) updateCoinParticles(dt);
    // 将领特效模块的每帧 update（粒子寿命、弹道、环绕剑跟随等）
    updateFxFns(dt, now);
}

// 通用防空炮火特效：从AA单位射向飞行器的曳光弹流
// 覆盖源缓存：一次空袭动画(~2s)期间防空布局基本不变，200ms 内复用同一组覆盖源，
// 避免每帧对整个 tileMap 跑规则引擎扫描 + Set/数组分配。过期条目随空袭结束自然淘汰。
const _aaFlakCoverageCache = new Map();
const _airstrikeFrameSources = new WeakMap();
const _legacyAirstrikeDefense = new WeakMap();
const _airstrikeSprites = new Map();
const _AA_FLAK_CACHE_MS = 200;
const _AA_TRACER_LAYERS = [[2.35, 0.09, '#ffc83c'], [1.65, 0.21, '#ffc83c'], [1, 1, '#ffe678']];

function _airstrikeSprite(key, radius, draw) {
    const ratio = getCanvasPixelRatio();
    const cached = _airstrikeSprites.get(key);
    if (cached?.ratio === ratio) return cached.canvas;
    const canvas = document.createElement('canvas');
    const size = Math.ceil(radius * 2 * ratio);
    canvas.width = canvas.height = size;
    const sprite = canvas.getContext('2d');
    sprite.setTransform(size / (radius * 2), 0, 0, size / (radius * 2), size / 2, size / 2);
    draw(sprite);
    _airstrikeSprites.set(key, { canvas, ratio });
    return canvas;
}

function _drawAirstrikeGlyph(glyph, size, glow, blur) {
    const radius = size * 0.9 + blur;
    const sprite = _airstrikeSprite(`air:${glyph}:${size}:${glow}`, radius, layer => {
        layer.font = `${size}px sans-serif`;
        layer.textAlign = 'center';
        layer.textBaseline = 'middle';
        layer.shadowColor = glow;
        layer.shadowBlur = blur;
        layer.fillText(glyph, 0, 0);
    });
    ctx.drawImage(sprite, -radius, -radius, radius * 2, radius * 2);
}

function _aaFlakSourceTiles(targetTile, friendlyCamp, airspace = false, isArea = false) {
    const key = `${targetTile.q},${targetTile.r}|${friendlyCamp?.id ?? friendlyCamp ?? ''}|${airspace ? 1 : 0}|${isArea ? 1 : 0}`;
    const now = performance.now();
    const hit = _aaFlakCoverageCache.get(key);
    if (hit && hit.board === gameState.tileMap && now - hit.at < _AA_FLAK_CACHE_MS) return hit.tiles;
    const sampleTiles = isArea ? getTargetingAreaTiles(gameState, targetTile) : [targetTile];
    const sourceKeys = new Set();
    for (const sampleTile of sampleTiles) {
        if (!sampleTile) continue;
        const coverage = resolveAntiAirCoverage(sampleTile, friendlyCamp, gameState.tileMap, {
            state: gameState,
            includeSources: true,
            airspace
        });
        for (const source of coverage.sources || []) {
            if (source?.tileKey) sourceKeys.add(source.tileKey);
        }
    }
    const tiles = [...sourceKeys].map(k => gameState.tileMap.get(k)).filter(Boolean);
    if (_aaFlakCoverageCache.size > 64) _aaFlakCoverageCache.clear();
    _aaFlakCoverageCache.set(key, { board: gameState.tileMap, at: now, tiles });
    return tiles;
}

function _renderAAFlak(planeX, planeY, targetQ, targetR, t, seed, friendlyCamp, airspace = false, fx = null) {
    let _sources = null;
    if (Array.isArray(fx?.aaSources)) {
        const cached = _airstrikeFrameSources.get(fx);
        if (cached?.board === gameState.tileMap && cached?.sources === fx.aaSources) {
            _sources = cached.tiles;
        } else {
            _sources = fx.aaSources.map(src => gameState.tileMap?.get(`${src.q},${src.r}`)).filter(Boolean);
            _airstrikeFrameSources.set(fx, { board: gameState.tileMap, sources: fx.aaSources, tiles: _sources });
        }
    } else {
        const targetTile = gameState.tileMap?.get(`${targetQ},${targetR}`);
        if (!targetTile) return;
        _sources = _aaFlakSourceTiles(targetTile, friendlyCamp, airspace, fx?.type === 'carpetBomb');
    }
    if (!_sources.length) return;
    ctx.save();
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    const alpha = ctx.globalAlpha;
    // Share each tracer phase's halo, core and tail across all batteries.
    for (let tr = 0; tr < 3; tr++) {
        const phase = (t * 6 + tr * 0.5 + (seed || 0) * 0.02) % 1;
        const tp = phase < 0.7 ? phase / 0.7 : (1 - phase) / 0.3;
        const ta = 0.8 * (1 - tp);
        const radius = 1.8 + (1 - tp) * 1.5;
        for (const [size, opacity, color] of _AA_TRACER_LAYERS) {
            const r = radius * size;
            ctx.beginPath();
            for (const { x, y } of _sources) {
                const tx = x + (planeX - x) * tp, ty = y + (planeY - y) * tp;
                ctx.moveTo(tx + r, ty);
                ctx.arc(tx, ty, r, 0, Math.PI * 2);
            }
            ctx.globalAlpha = alpha * ta * opacity;
            ctx.fillStyle = color;
            ctx.fill();
        }
        if (tp < 0.6) {
            ctx.beginPath();
            for (const { x, y } of _sources) {
                const dx = planeX - x, dy = planeY - y;
                const tx = x + dx * tp, ty = y + dy * tp;
                ctx.moveTo(tx, ty);
                ctx.lineTo(tx - dx * 0.04, ty - dy * 0.04);
            }
            ctx.strokeStyle = 'rgba(255,200,60,0.16)';
            ctx.lineWidth = 3.4;
            ctx.stroke();
            ctx.strokeStyle = 'rgba(255,220,80,0.5)';
            ctx.lineWidth = 1.2;
            ctx.stroke();
        }
    }
    if (Math.sin(t * 14 + (seed || 0) * 0.5) > 0.4) {
        ctx.globalAlpha = alpha;
        for (const { x, y } of _sources) {
            const flA = 0.3 + Math.random() * 0.2;
            ctx.fillStyle = `rgba(255,200,80,${flA})`;
            ctx.beginPath();
            ctx.arc(x + (Math.random() - 0.5) * 10, y, 2.5 + Math.random() * 3, 0, Math.PI * 2);
            ctx.fill();
        }
    }
    ctx.restore();
}

function _resolveFxAirstrikeAntiAir(fx, friendlyCamp) {
    if (fx?.antiAir != null && Number.isFinite(Number(fx.antiAir))) {
        return Number(fx.antiAir);
    }
    if (!gameState.tileMap) return 0;
    const cached = _legacyAirstrikeDefense.get(fx);
    if (cached?.board === gameState.tileMap && cached?.camp === friendlyCamp) return cached.value;
    let rawMax = 0;
    if (fx?.q != null && fx?.r != null) {
        const centerTile = gameState.tileMap.get(`${fx.q},${fx.r}`);
        if (centerTile) rawMax = Math.max(rawMax, getAntiAirReduction(centerTile, friendlyCamp, gameState.tileMap, { state: gameState }));
    }
    if (Array.isArray(fx?.results)) {
        for (const hit of fx.results) {
            if (hit?.q == null || hit?.r == null) continue;
            const tile = gameState.tileMap.get(`${hit.q},${hit.r}`);
            if (tile) rawMax = Math.max(rawMax, getAntiAirReduction(tile, friendlyCamp, gameState.tileMap, { state: gameState }));
        }
    }
    const value = capAntiAirReduction(rawMax);
    _legacyAirstrikeDefense.set(fx, { board: gameState.tileMap, camp: friendlyCamp, value });
    return value;
}

function _renderAirstrikeBlackSmokeTrail(fx, posAtProgress, t, alpha, scale = 1, engineOffset = 6, now = performance.now()) {
    const smokeWindow = 0.36;
    const smokeStart = Math.max(AIRSTRIKE_DAMAGED_START_PROGRESS, t - smokeWindow);
    if (t <= smokeStart) return;
    const ignite = Math.min(1, (t - AIRSTRIKE_DAMAGED_START_PROGRESS) / 0.06);
    const baseAlpha = alpha * ignite;
    if (baseAlpha <= 0.01) return;

    const samples = settings.reducedMotion ? 8 : 18;
    const seed = ((fx.x | 0) * 13) ^ ((fx.y | 0) * 7);
    ctx.save();
    for (let s = 0; s <= samples; s++) {
        const u = s / samples; // 0 = 最老尾烟，1 = 刚离开引擎
        const tp = smokeStart + (t - smokeStart) * u;
        const age = Math.max(0, t - tp);
        const ageNorm = Math.min(1, age / smokeWindow);
        const pos = posAtProgress(tp);
        const cosA = Math.cos(pos.angle || 0);
        const sinA = Math.sin(pos.angle || 0);
        const ex = pos.x + cosA * engineOffset;
        const ey = pos.y + sinA * engineOffset;
        const swirl = settings.reducedMotion ? 0 : Math.sin(tp * 48 + seed + s * 0.9) * (3.5 + ageNorm * 7) * scale;
        const swirlY = settings.reducedMotion ? 0 : Math.cos(tp * 34 - seed + s * 0.6) * (2.5 + ageNorm * 5) * scale;
        const riseY = -age * 48 * scale;
        const px = ex - cosA * (6 * scale) + (-sinA) * swirl;
        const py = ey - sinA * (6 * scale) + cosA * swirl + riseY + swirlY;

        const fadeTail = Math.pow(Math.max(0, 1 - ageNorm), 0.75);
        const puffAlpha = baseAlpha * (0.28 + 0.56 * fadeTail);
        const outerR = (5.5 + ageNorm * 16) * scale;
        const innerR = (3.4 + ageNorm * 10) * scale;

        ctx.globalAlpha = Math.max(0, puffAlpha * 0.62);
        ctx.fillStyle = '#252427';
        ctx.beginPath();
        ctx.arc(px, py, outerR, 0, Math.PI * 2);
        ctx.fill();

        ctx.globalAlpha = Math.max(0, puffAlpha * 0.82);
        ctx.fillStyle = u > 0.78 ? '#2b1b16' : '#0f1012';
        ctx.beginPath();
        ctx.arc(px, py, innerR, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.restore();
}

function _renderAirstrikeEngineFire(planeX, planeY, angle, t, alpha, scale = 1, engineOffset = 6, seed = 0, now = performance.now()) {
    const ignite = Math.min(1, (t - AIRSTRIKE_DAMAGED_START_PROGRESS) / 0.05);
    const fireAlpha = alpha * ignite;
    if (fireAlpha <= 0.01) return;

    const ex = planeX + Math.cos(angle) * engineOffset;
    const ey = planeY + Math.sin(angle) * engineOffset;
    const flicker = settings.reducedMotion
        ? 1
        : 0.85 + 0.28 * Math.sin(now * 0.036 + seed) * Math.cos(now * 0.021 - seed);

    ctx.save();
    ctx.translate(ex, ey);
    ctx.rotate((angle || 0) + Math.PI); // 火焰朝机尾方向喷吐

    const flameRadius = 40;
    const flame = _airstrikeSprite('air:engineFire', flameRadius, layer => {
        layer.shadowColor = '#ff5511';
        layer.shadowBlur = 10;
        layer.globalAlpha = 0.88;
        layer.fillStyle = '#ff4d0a';
        layer.beginPath();
        layer.moveTo(0, -5.2);
        layer.quadraticCurveTo(11, -3.4, 22, 0);
        layer.quadraticCurveTo(11, 3.4, 0, 5.2);
        layer.closePath();
        layer.fill();
        layer.shadowBlur = 4;
        layer.globalAlpha = 0.95;
        layer.fillStyle = '#ffd452';
        layer.beginPath();
        layer.moveTo(0, -2.8);
        layer.quadraticCurveTo(6, -1.8, 12.5, 0);
        layer.quadraticCurveTo(6, 1.8, 0, 2.8);
        layer.closePath();
        layer.fill();
    });
    ctx.globalAlpha = fireAlpha;
    const width = flameRadius * scale * flicker;
    const height = flameRadius * scale;
    ctx.drawImage(flame, -width, -height, width * 2, height * 2);

    // 发动机飞溅火星
    if (!settings.reducedMotion) {
        ctx.shadowBlur = 0;
        for (let e = 0; e < 4; e++) {
            const phase = ((now * 0.008 + e * 0.27 + (seed % 7) * 0.1) % 1);
            const sx = (5 + phase * 22) * scale;
            const sy = Math.sin(e * 2.3 + now * 0.025) * (4 + phase * 5) * scale;
            ctx.globalAlpha = fireAlpha * (1 - phase) * 0.9;
            ctx.fillStyle = e % 2 === 0 ? '#ff9f2e' : '#ffe378';
            ctx.beginPath();
            ctx.arc(sx, sy, (1.8 - phase * 1.1) * scale, 0, Math.PI * 2);
            ctx.fill();
        }
    }
    ctx.restore();
}

const airWingQuiet=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');

function _drawWedgePayload(fx,wing,elapsed,quiet) {
    if(elapsed<wing.releaseMs)return;
    if(elapsed>=wing.impactMs) {
        if(quiet||elapsed>wing.impactMs+260)return;
        const p=(elapsed-wing.impactMs)/260;
        ctx.save();
        ctx.lineWidth=2.1;ctx.strokeStyle='#ffd19a';ctx.globalAlpha=.68*(1-p)**2;
        ctx.beginPath();ctx.arc(fx.x,fx.y,7+28*p,0,Math.PI*2);ctx.stroke();
        ctx.restore();
        return;
    }
    const bomb=getWedgeBombPosition(wing,fx.x,fx.y,elapsed);
    const prev=getWedgeBombPosition(wing,fx.x,fx.y,elapsed-18);
    if(!quiet) {
        const tail=getWedgeBombPosition(wing,fx.x,fx.y,elapsed-90);
        ctx.save();ctx.lineCap='round';
        ctx.beginPath();ctx.moveTo(tail.x,tail.y);ctx.quadraticCurveTo(prev.x,prev.y,bomb.x,bomb.y);
        ctx.lineWidth=6;ctx.strokeStyle='rgba(245,158,85,.30)';ctx.stroke();
        ctx.lineWidth=1.8;ctx.strokeStyle='#ffdc9bbd';ctx.stroke();
        ctx.restore();
    }
    ctx.save();ctx.translate(bomb.x,bomb.y);
    ctx.rotate(Math.atan2(bomb.y-prev.y,bomb.x-prev.x));
    ctx.fillStyle='#ffce9f';ctx.strokeStyle='#70412b';ctx.lineWidth=1;
    ctx.beginPath();ctx.ellipse(0,0,6,3,0,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.restore();
}

function drawAirstrikeEffects(now) {
    for (let i = airstrikeEffects.length - 1; i >= 0; i--) {
        const fx = airstrikeEffects[i];
        const _ac = fx.camp || gameState.currentCamp;
        const elapsed = now - fx.startTime;
        if (elapsed < 0) continue;
        if (elapsed > fx.duration) { airstrikeEffects.splice(i, 1); continue; }

        const t = elapsed / fx.duration;
        const cx = fx.x, cy = fx.y;
        const engineFire = t >= AIRSTRIKE_DAMAGED_START_PROGRESS && fx.type !== 'airdrop'
            && shouldRenderAirstrikeEngineFire(fx, t, _resolveFxAirstrikeAntiAir(fx, _ac));
        const fxSeed = (fx.x | 0) * 7 + (fx.y | 0) * 13;

        // 德国专属空军指令：斯图卡俯冲射击
        if (fx.type === 'stukaStrafe') {
            const posAt = tp => getStukaFlightPosition(cx, cy, LOGICAL_W, tp);
            const { x: px, y: py, angle: ang } = posAt(t);
            if (!settings.reducedMotion) {
                ctx.save();
                ctx.lineCap = 'round';
                const trailStart = Math.max(0, t - 0.24);
                let a = posAt(trailStart);
                for (let segment = 0; segment < 14; segment++) {
                    const b = posAt(trailStart + (t - trailStart) * (segment + 1) / 14);
                    ctx.beginPath();
                    ctx.moveTo(a.x, a.y);
                    ctx.lineTo(b.x, b.y);
                    ctx.lineWidth = 5.5 - segment * 0.24;
                    ctx.strokeStyle = `rgba(223,227,211,${0.42 * (segment + 1) / 14})`;
                    ctx.stroke();
                    a = b;
                }
                ctx.restore();
            }
            if (engineFire) {
                _renderAirstrikeBlackSmokeTrail(fx, posAt, t, 1, 0.95, 10, now);
            }

            ctx.save();
            ctx.fillStyle = '#36423a';
            ctx.translate(px, py);
            ctx.rotate(ang);
            ctx.strokeStyle = '#141c19';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(24, 0);
            ctx.lineTo(12, -4);
            ctx.lineTo(5, -23);
            ctx.lineTo(-4, -27);
            ctx.lineTo(-8, -5);
            ctx.lineTo(-18, -3);
            ctx.lineTo(-23, -10);
            ctx.lineTo(-27, -10);
            ctx.lineTo(-25, 0);
            ctx.lineTo(-27, 10);
            ctx.lineTo(-23, 10);
            ctx.lineTo(-18, 3);
            ctx.lineTo(-8, 5);
            ctx.lineTo(-4, 27);
            ctx.lineTo(5, 23);
            ctx.lineTo(12, 4);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#93afad';
            ctx.fillRect(1, -2, 9, 4);
            ctx.strokeStyle = '#e6dba3';
            ctx.beginPath();
            ctx.moveTo(23, -7);
            ctx.lineTo(23, 7);
            ctx.stroke();
            ctx.restore();

            if (engineFire) {
                _renderAirstrikeEngineFire(px, py, ang, t, 1, 0.95, 10, fxSeed, now);
            }

            if (t >= 0.12 && t <= 0.85) {
                _renderAAFlak(px, py, fx.q, fx.r, t, (fx.x | 0) * 11 + (fx.y | 0) * 17, _ac, false, fx);
            }

            continue;
        }

        // E4 俯冲扫射：战机俯冲 + 机炮扫射曳光弹（区别于投弹空袭）
        if (fx.type === 'diveStrafe') {
            // 俯冲航线：自左上俯冲掠过目标上方，再拉起飞向右下
            const posAt = tp => getDiveStrafePlanePosition(cx, cy, tp * fx.duration);
            const plane = posAt(t);
            const px = plane.x;
            const py = plane.y;
            // 飞行方向角；🛩️ 此字体默认朝向右上方（+π/4），补正后机头对准航向
            const ang = plane.angle;
            const planeAlpha = t < 0.9 ? 1 : Math.max(0, 1 - (t - 0.9) / 0.1);

            if (engineFire) {
                _renderAirstrikeBlackSmokeTrail(fx, posAt, t, planeAlpha, 0.9, 6, now);
            }

            // 战机
            ctx.save();
            ctx.globalAlpha = planeAlpha;
            ctx.translate(px, py);
            ctx.rotate(ang + Math.PI / 4);
            _drawAirstrikeGlyph('🛩️', 46, 'transparent', 0);
            ctx.restore();

            if (engineFire) {
                _renderAirstrikeEngineFire(px, py, ang, t, planeAlpha, 0.9, 6, fxSeed, now);
            }

            // 通用防空炮火：AA单位向俯冲战机射曳光弹流
            const flakStart = 0.12, flakEnd = 0.85;
            if (t >= flakStart && t <= flakEnd) {
                _renderAAFlak(px, py, fx.q, fx.r, t, fxSeed, _ac, false, fx);
            }

            continue;
        }

        const isAirdrop = fx.type === 'airdrop';
        const isRecon = fx.type === 'recon';

        // 目标相对航线：投弹/爆炸时刻不再随目标屏幕横坐标漂移，
        // 与 AIR_COMMAND_IMPACT_DELAY_MS 的延迟扣血时刻保持对齐
        const formation = fx.airdropPass, wing = fx.bomberWing;
        const quietWing = wing && (settings.reducedMotion || airWingQuiet?.matches || settings.performanceProfile==='low');
        const flyStartX = formation?.startX ?? cx + AIRSTRIKE_FLIGHT.startOffsetX;
        const flyEndX = formation?.endX ?? cx + AIRSTRIKE_FLIGHT.endOffsetX;
        const totalFlyDist = flyEndX - flyStartX;
        const passPosAt = tp => wing
            ? getBombardmentWedgePosition(wing,tp*fx.duration)
            : formation
                ? {x:flyStartX+Math.min(1,tp*fx.duration/formation.travelMs)*totalFlyDist,y:formation.y,angle:0}
                : getAirstrikePassPlanePosition(cx,cy,tp);
        const { x: planeX, y: planeY, angle: passAng } = passPosAt(t);
        const planeAlpha = t < 0.88 ? 1 : Math.max(0, 1 - (t - 0.88) / 0.12);

        ctx.save();
        ctx.globalAlpha = 1;
        // 飞行烟迹（>50%防空着火后转为浓黑尾烟，未达阈值保留淡白烟迹）
        if (engineFire && !quietWing) {
            _renderAirstrikeBlackSmokeTrail(fx, passPosAt, t, planeAlpha, 1, 5, now);
        } else if (!quietWing) {
            for (let _t = 1; _t <= 3; _t++) {
                const _tp = t - _t * 0.02;
                if (_tp < 0) continue;
                const trail = passPosAt(_tp);
                const _tx = trail.x;
                const _ty = trail.y - _t * 6;
                const _ta = (0.15 - _t * 0.04) * (1 - t);
                ctx.globalAlpha = Math.max(0, _ta);
                ctx.fillStyle = '#aaa';
                ctx.beginPath();
                ctx.arc(_tx, _ty, 4 - _t, 0, Math.PI * 2);
                ctx.fill();
            }
        }
        // 航线不再必然飞出屏幕，收尾淡出避免战机凭空消失
        ctx.globalAlpha = planeAlpha;
        ctx.translate(planeX, planeY);
        ctx.rotate(Math.PI / 4);
        _drawAirstrikeGlyph('✈️', 54, engineFire ? '#ff3300' : (isRecon ? '#38bdf8' : '#ff8844'), engineFire ? 12 : 8);
        ctx.restore();

        if (engineFire && !quietWing) {
            _renderAirstrikeEngineFire(planeX, planeY, passAng, t, planeAlpha, 1, 5, fxSeed, now);
        }

        // 通用防空炮火（地毯轰炸 + 普通空袭 + 空降 + 侦察机）
        if (!quietWing && fx.q != null && t > 0.15 && t < 0.85) {
            _renderAAFlak(planeX, planeY, fx.q, fx.r, t, fxSeed, _ac, isAirdrop || isRecon, fx);
        }

        if (wing) {
            _drawWedgePayload(fx,wing,elapsed,quietWing);
            continue;
        }

        // 侦察机飞越目标上空时触发雷达扫描揭示波纹
        if (isRecon) {
            const tTarget = AIRSTRIKE_TARGET_PROGRESS;
            if (t >= tTarget) {
                const scanT = Math.min(1, (t - tTarget) / Math.max(0.15, 1 - tTarget));
                const scanAlpha = (1 - scanT) * 0.78;
                ctx.save();
                ctx.strokeStyle = `rgba(127, 212, 255, ${scanAlpha})`;
                ctx.lineWidth = 2.6 * (1 - scanT * 0.5);
                ctx.shadowColor = '#38bdf8';
                ctx.shadowBlur = 12;
                ctx.beginPath();
                ctx.arc(cx, cy, 14 + scanT * (HEX_SIZE * 2.1), 0, Math.PI * 2);
                ctx.stroke();
                ctx.beginPath();
                ctx.arc(cx, cy, 8 + scanT * (HEX_SIZE * 1.25), 0, Math.PI * 2);
                ctx.strokeStyle = `rgba(224, 247, 255, ${scanAlpha * 0.85})`;
                ctx.lineWidth = 1.6;
                ctx.stroke();
                ctx.restore();
            }
            continue;
        }


        if (formation) {
            ctx.save();
            ctx.font = '16px sans-serif';
            ctx.fillStyle = '#000';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            for (const stop of formation.stops) {
                const fall = (elapsed-stop.dropAtMs)/formation.dropMs;
                if(fall>=0&&fall<1)ctx.fillText('🪂',stop.x,formation.y+(stop.y-formation.y)*fall);
            }
            ctx.restore();
            continue;
        }

        // sequential drops: release times relative to when plane passes over target
        const tTarget = AIRSTRIKE_TARGET_PROGRESS;
        const dropOffsets = isAirdrop ? [0] : [-0.06, 0, 0.06];
        const dropEmoji = isAirdrop ? '🪂' : '💥';
        const dropCount = isAirdrop ? 1 : 3;
        ctx.save();
        ctx.globalAlpha = 1;
        ctx.font = '16px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (let d = 0; d < dropCount; d++) {
            const dt = dropOffsets[d] != null ? tTarget + dropOffsets[d] : -1;
            if (dt < 0 || t < dt) continue;
            const dropT = (t - dt) / AIRSTRIKE_FLIGHT.dropDuration;
            if (dropT >= 1) continue;
            const dropReleaseX = flyStartX + dt * totalFlyDist;
            // 空降降落伞直落到地块中心，与单位出生点完全重合
            const fallDist = isAirdrop ? 80 : 70;
            const landY = isAirdrop ? cy : cy + 10;
            const dropX = isAirdrop ? cx : dropReleaseX + dropT * 20;
            const dropY = cy - 80 + dropT * fallDist;
            // 上一颗炸弹的爆炸粒子会改掉 fillStyle，每次绘制 emoji 前都要重设
            ctx.fillStyle = '#000';
            ctx.fillText(dropEmoji, dropX, Math.min(landY, dropY));

            if (!isAirdrop && dropT > 0.7) {
                const exT = (dropT - 0.7) / 0.3;
                // 爆炸光环
                const ringA = (1 - exT) * 0.6;
                ctx.save();
                ctx.strokeStyle = `rgba(255,200,80,${ringA})`;
                ctx.lineWidth = 2 + exT * 4;
                ctx.shadowColor = '#ff8800';
                ctx.shadowBlur = 10;
                ctx.beginPath();
                ctx.arc(dropX, cy + 10, exT * 30, 0, Math.PI * 2);
                ctx.stroke();
                ctx.shadowBlur = 0;
                ctx.restore();
                for (let p = 0; p < 8; p++) {
                    const angle = (p / 8) * Math.PI * 2 + (exT * 2);
                    const dist = exT * 28;
                    const sparkA = (1 - exT) * 0.8;
                    ctx.fillStyle = `rgba(255,${150 + Math.random() * 105},0,${sparkA})`;
                    ctx.beginPath();
                    ctx.arc(dropX + Math.cos(angle) * dist, cy + 10 + Math.sin(angle) * dist, 2 + (1 - exT) * 2, 0, Math.PI * 2);
                    ctx.fill();
                }
            }
        }
        ctx.restore();
    }

}

// E4 空运：运输机自起点飞抵终点上空 → 降落伞垂直投放 → 落地扬尘（单位在 _airliftLandAt 时现身）
function drawAirliftEffects(now) {
    const _alc = gameState.currentCamp;
    for (let i = airliftEffects.length - 1; i >= 0; i--) {
        const fx = airliftEffects[i];
        const t = (now - fx.startTime) / fx.duration;
        if (t >= 1) { airliftEffects.splice(i, 1); continue; }

        const land = fx.landFrac;      // 单位落地时刻
        const flyEnd = land * 0.6;     // 运输机飞行阶段结束
        const H = 130;                 // 高空高度(px)
        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        if (t < flyEnd) {
            // 阶段A：运输机（载着单位）自起点上空飞往终点上空
            const p = _ease(t / flyEnd);
            const px = fx.fromX + (fx.toX - fx.fromX) * p;
            const py = (fx.fromY + (fx.toY - fx.fromY) * p) - H;
            const dir = fx.toX >= fx.fromX ? 1 : -1;
            ctx.save();
            ctx.translate(px, py);
            ctx.scale(dir, 1);
            ctx.fillStyle = '#000';
            ctx.font = '42px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
            ctx.fillText('🛩️', 0, 0);
            ctx.restore();

            // 防空炮火（空运阶段A）
            if (fx.q != null && p > 0.1 && p < 0.9) {
                const seed = (fx.fromX | 0) * 7 + (fx.toY | 0) * 13;
                _renderAAFlak(px, py, fx.q, fx.r, t, seed, _alc, true);
            }
        } else if (t < land) {
            // 阶段B：降落伞自终点上空垂直下降
            const p = _ease((t - flyEnd) / (land - flyEnd));
            const py = (fx.toY - H) + H * p;
            // 阵营色微光提示
            ctx.save();
            ctx.globalAlpha = 0.5;
            ctx.fillStyle = fx.color;
            ctx.shadowColor = fx.color;
            ctx.shadowBlur = 14;
            ctx.beginPath();
            ctx.arc(fx.toX, py + 14, 6, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
            ctx.fillStyle = '#000';
            ctx.font = '34px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
            ctx.fillText('🪂', fx.toX, py);
        } else {
            // 阶段C：落地扬尘环
            const p = (t - land) / (1 - land);
            ctx.globalAlpha = (1 - p) * 0.55;
            ctx.strokeStyle = 'rgba(190,178,150,0.9)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.ellipse(fx.toX, fx.toY + 6, 8 + p * 28, 4 + p * 13, 0, 0, Math.PI * 2);
            ctx.stroke();
        }
        ctx.restore();
    }
}






function _drawChevrons(cx, cy, rank, scale, alpha, color, glow) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 2.2 * scale;
    ctx.shadowColor = color;
    ctx.shadowBlur = glow;
    const halfW = 5.5 * scale;
    const h = 3.5 * scale;
    const gap = 5 * scale;
    const totalH = (rank - 1) * gap;
    for (let lv = 0; lv < rank; lv++) {
        const dy = lv * gap - totalH / 2;
        ctx.beginPath();
        ctx.moveTo(cx - halfW, cy + h * 0.5 + dy);
        ctx.lineTo(cx,          cy - h + dy);
        ctx.lineTo(cx + halfW, cy + h * 0.5 + dy);
        ctx.stroke();
    }
    ctx.restore();
}

function _drawRankStar(cx, cy, size, alpha, color, glow) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.font = `bold ${size}px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = color;
    ctx.shadowBlur = glow;
    ctx.fillText('★', cx, cy);
    ctx.restore();
}

/**
 * 绘制城市燃烧城墙框：全城共享血池的 HP 映射到城郭外轮廓边界边上，
 * 从顶部绕城顺时针逐段点亮（石黄→焦褐），空段由暗色基线遮盖地形城墙。
 * 替代旧的单格六边形 HP 环，天然支持大型城市；所有渲染模式统一在
 * Canvas 覆盖层绘制（Pixi 地形纹理由同一份 Canvas 地形代码烘焙，几何对齐）。
 */
function _drawCityWallFrames(ctx, now) {
    const tileMap = gameState.tileMap;
    if (!tileMap) return;
    // 按 urbanCenterKey 分组城内格（中心格 isCity 同时带 isUrban 标记）
    const groups = new Map();
    for (const tile of gameState.tiles) {
        if (!tile.isUrban || !tile.urbanCenterKey) continue;
        const group = groups.get(tile.urbanCenterKey);
        if (group) group.push(tile);
        else groups.set(tile.urbanCenterKey, [tile]);
    }
    const lineW = Math.max(2, HEX_SIZE * 0.13);
    const normTop = ang => ((ang + Math.PI / 2) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
    for (const [centreKey, groupTiles] of groups) {
        const pool = tileMap.get(centreKey);
        const maxHp = Number(pool?.maxHp) || 0;
        if (maxHp <= 0) continue;
        const displayedHp = getKatyushaPresentedHealth(pool, now) ?? (Number(pool.hp) || 0);
        const hpRatio = Math.max(0, Math.min(1, displayedHp / maxHp));
        // 质心：绕城排序的参照点
        let centroidX = 0, centroidY = 0;
        for (const tile of groupTiles) { centroidX += tile.x; centroidY += tile.y; }
        centroidX /= groupTiles.length; centroidY /= groupTiles.length;
        // 外轮廓边界边：邻居不在同城即城墙段（缺失邻居=棋盘边缘裁切，跳过）
        const edges = [];
        for (const tile of groupTiles) {
            for (let n = 0; n < HEX_NEIGHBORS.length; n++) {
                const [dq, dr] = HEX_NEIGHBORS[n];
                const neighbor = tileMap.get(`${tile.q + dq},${tile.r + dr}`);
                if (!neighbor) continue;
                if (neighbor.isUrban && neighbor.urbanCenterKey === tile.urbanCenterKey) continue;
                // EDGE_TO_NEIGHBOR_INDEX = [5,4,3,2,1,0] 的逆映射：邻居方向 n 对应边 5-n
                const edgeIndex = 5 - n;
                const a1 = Math.PI / 3 * (edgeIndex + 0.5);
                const a2 = Math.PI / 3 * (edgeIndex + 1.5);
                const inset = HEX_SIZE * 0.91;  // 与 canvasTerrainRenderer 的城墙线同一几何
                const fromX = tile.x + Math.cos(a1) * inset, fromY = tile.y + Math.sin(a1) * inset;
                const toX = tile.x + Math.cos(a2) * inset, toY = tile.y + Math.sin(a2) * inset;
                edges.push({
                    fromX, fromY, toX, toY,
                    angle: Math.atan2((fromY + toY) / 2 - centroidY, (fromX + toX) / 2 - centroidX)
                });
            }
        }
        // 从顶部起绕城顺时针排序，血掉则按同一顺序逐段熄灭
        edges.sort((a, b) => normTop(a.angle) - normTop(b.angle));

        ctx.save();
        ctx.lineCap = 'round';
        // 暗色基线：遮盖地形里的整条城墙，空段不泄漏旧墙线
        ctx.strokeStyle = 'rgba(26,24,22,0.55)';
        ctx.lineWidth = lineW + 2;
        ctx.beginPath();
        for (const edge of edges) {
            ctx.moveTo(edge.fromX, edge.fromY);
            ctx.lineTo(edge.toX, edge.toY);
        }
        ctx.stroke();

        // 燃烧段：满血石黄 → 残血焦褐，与 HUD 城防血条同一套配色
        const total = edges.length;
        const filled = Math.floor(hpRatio * total);
        const partial = hpRatio * total - filled;
        const t = 1 - hpRatio;
        const r = Math.round(180 - t * 100);
        const g = Math.round(158 - t * 108);
        const b = Math.round(120 - t * 90);
        for (let i = 0; i < total; i++) {
            let frac = 0;
            if (i < filled) frac = 1;
            else if (i === filled) frac = partial;
            if (frac <= 0) continue;
            const edge = edges[i];
            ctx.beginPath();
            ctx.moveTo(edge.fromX, edge.fromY);
            ctx.lineTo(edge.fromX + (edge.toX - edge.fromX) * frac, edge.fromY + (edge.toY - edge.fromY) * frac);
            ctx.strokeStyle = `rgb(${r},${g},${b})`;
            ctx.lineWidth = lineW;
            ctx.stroke();
            if (frac >= 1) {
                // 内侧高光
                ctx.beginPath();
                ctx.moveTo(edge.fromX, edge.fromY);
                ctx.lineTo(edge.toX, edge.toY);
                ctx.strokeStyle = `rgba(255,230,180,${0.10 + hpRatio * 0.08})`;
                ctx.lineWidth = 1.5;
                ctx.stroke();
            }
        }
        ctx.restore();

        // 瘫痪标识：血池归零时标记在城市中心格上方
        if (pool && isCityDisabled(pool)) {
            const pulse = (Math.sin(now / 400) + 1) / 2;
            ctx.save();
            ctx.font = '18px sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = `rgba(255,80,80,${0.6 + pulse * 0.4})`;
            ctx.fillText('🚫', pool.x, pool.y - HEX_SIZE - 16);
            ctx.restore();
        }
    }
}

// The palace draws an opaque floor on the camera-transformed upper canvas.
// Keep routes, range borders and attack reticles in that same coordinate space,
// not on the untransformed Pixi layer underneath it.
function _delegateInteractionHints() {
    return battlefieldDelegation.interactionHints && !gameState._campaignCamera?.floor;
}

export function isHumanTurnForInteractionHints() {
    return !gameState._campaignCamera?.floor && _isHumanTurn();
}

function _isHumanTurn() {
    if (gameState._campaignCamera && gameState._campaignInputLock) return false;
    if (gameState.campaignMode) return gameState.factions?.[campToKey(gameState.currentCamp)]?.controller === 'human';
    if (isNetworkGame()) {
        return campToKey(gameState.currentCamp) === campToKey(getRoleCamp(gameState, getMyRole()));
    }
    if (gameState.gameMode === 'pve' && gameState.aiOpponentCamp) {
        return campToKey(gameState.currentCamp) !== 'neutral' && gameState.currentCamp !== gameState.aiOpponentCamp;
    }
    return campToKey(gameState.currentCamp) !== 'neutral';
}

function _reconstructPreviewPath(startTile, targetTile) {
    if (!startTile || !targetTile || !(gameState.moveParents instanceof Map)) return [];
    const reversed = [];
    const visited = new Set();
    let current = targetTile;
    while (current && !visited.has(current)) {
        visited.add(current);
        reversed.push({ x: current.x, y: current.y });
        if (current === startTile) return reversed.reverse();
        current = gameState.moveParents.get(current)?.parent || null;
    }
    return [];
}

function _drawAttackRouteSegment(now, attacker, source, targetUnitOrTile) {
    const style = operationArrowStyleForAttacker(attacker);
    // 目标可能是真实单位，也可能是无驻军的攻城目标地块（只有单位带 .tile 引用，地块本身没有）。
    const target = targetUnitOrTile?.tile
        ? getUnitVisualPos(targetUnitOrTile)
        : { x: targetUnitOrTile.x, y: targetUnitOrTile.y };
    drawOperationPreview(ctx, {
        action: style === 'fire'
            ? OPERATION_PREVIEW_ACTIONS.RANGED
            : OPERATION_PREVIEW_ACTIONS.MELEE,
        source,
        target,
        unitRadius: UNIT_BADGE_RADIUS,
        time: now / 1000,
        color: '#e95b50',
        trajectory: 'arc'
    });
}

function drawOperationInteractionRoute(now) {
    if (!_isHumanTurn() || gameState.aiActing || gameState.cardTargeting) return;
    const unit = gameState.selectedUnit;
    if (!unit?.tile || !unit.canAct || unit.isNewRecruit) return;
    if (gameState._campaignCamera && campToKey(unit.camp) !== campToKey(gameState.currentCamp)) return;

    const source = getUnitVisualPos(unit);
    const hovered = gameState.hoveredTile;
    const moveAnimating = Boolean(unit.movePath) && (now - unit.movePathStart < unit.movePathDuration);

    // 连招执行中：攻击线固定锚在落点 B，单位滑向 B 时线不跟着抖
    const pending = gameState.pendingChainAttack;
    if (pending?.unit === unit && (pending.targetUnit ? pending.targetUnit.tile?.unit === pending.targetUnit
        : isSiegeableCityTile(unit, pending.targetTile, gameState))) {
        _drawAttackRouteSegment(now, unit, { x: pending.viaTile.x, y: pending.viaTile.y }, pending.targetUnit || pending.targetTile);
        return;
    }

    if (hovered && gameState.movableTiles.includes(hovered) && !hovered.unit) {
        const bfsPath = _reconstructPreviewPath(unit.tile, hovered);
        if (bfsPath.length >= 2) {
            drawOperationPreview(ctx, {
                action: OPERATION_PREVIEW_ACTIONS.MOVE,
                source,
                target: { x: hovered.x, y: hovered.y },
                bfsPath,
                unitRadius: UNIT_BADGE_RADIUS,
                time: now / 1000,
                color: '#58c9b3'
            });
            return;
        }
    }

    // 预演连招目标：拼接 A→B 行进线 + B→C 红色攻击线
    if (!moveAnimating && hovered && gameState.chainAttackTiles?.includes(hovered)
        && (hovered.unit || isSiegeableCityTile(unit, hovered, gameState))) {
        const viaTile = gameState.chainAttackPlans?.get(hovered);
        if (viaTile) {
            const bfsPath = _reconstructPreviewPath(unit.tile, viaTile);
            if (bfsPath.length >= 2) {
                drawOperationPreview(ctx, {
                    action: OPERATION_PREVIEW_ACTIONS.MOVE,
                    source,
                    target: { x: viaTile.x, y: viaTile.y },
                    bfsPath,
                    unitRadius: UNIT_BADGE_RADIUS,
                    time: now / 1000,
                    color: '#58c9b3'
                });
            }
            _drawAttackRouteSegment(now, unit, { x: viaTile.x, y: viaTile.y }, hovered.unit || hovered);
            return;
        }
    }

    if (hovered && gameState.attackableTiles.includes(hovered)
        && (hovered.unit || isSiegeableCityTile(unit, hovered, gameState))) {
        // 移动动画未走完时锚定逻辑落点：行进线不会突变成从半路射出的攻击线
        const attackSource = moveAnimating ? { x: unit.tile.x, y: unit.tile.y } : source;
        _drawAttackRouteSegment(now, unit, attackSource, hovered.unit || hovered);
        return;
    }

    drawOperationOrigin(ctx, {
        center: source,
        unitRadius: UNIT_BADGE_RADIUS,
        color: '#58c9b3',
        action: OPERATION_PREVIEW_ACTIONS.MOVE,
        time: now / 1000
    });
}

// ===== 将领技能触发特效（军功章） =====================


// ===== 统一“符号+标签”宣告特效绘制（技能/士气/晋升共用一条管线） =====
function drawIconEffects(now) {
    const windup = getCommanderWindupEnd(now) > now;
    for (let i = iconEffects.length - 1; i >= 0; i--) {
        const fx = iconEffects[i];
        if (windup && fx.label && fx.kind !== 'shield') {
            fx.startTime += Math.max(0, now - Math.max(fx.startTime,fx._lastPresentedAt ?? now));
            fx._lastPresentedAt = now;
            continue;
        }
        fx._lastPresentedAt = now;
        const elapsed = now - fx.startTime;
        if (elapsed > fx.duration) { iconEffects.splice(i, 1); continue; }
        if (fx.kind === 'morale') _drawMoraleIconEffect(fx, elapsed);
        else if (fx.kind === 'rankUp') _drawRankUpIconEffect(fx, elapsed);
        else _drawSkillIconEffect(fx, elapsed);
    }
}

function _withAlpha(color, alpha) {
    if (typeof color === 'string' && color.startsWith('#')) {
        let hex = color.slice(1);
        if (hex.length === 3) hex = hex.split('').map(c => c + c).join('');
        const n = parseInt(hex, 16);
        return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
    }
    return color;
}

function _strokeLabel(text, x, y, color, alpha) {
    ctx.fillStyle = _withAlpha(color, alpha);
    ctx.font = `bold 13px ${COMBAT_FLOAT_FONT}`;
    ctx.shadowColor = 'rgba(0,0,0,0.75)';
    ctx.shadowBlur = 4;
    ctx.strokeStyle = `rgba(0,0,0,${alpha * 0.6})`;
    ctx.lineWidth = 2.5;
    ctx.strokeText(text, x, y);
    ctx.fillText(text, x, y);
}

// 技能宣告：扩散环 + 图标弹性缩放 + 技能名上浮（🛡 特例为原地变大淡出）
function _drawSkillIconEffect(fx, elapsed) {
    const t = elapsed / fx.duration;
    if (fx.kind === 'shield') {
        const scale = 0.4 + t * 1.8;
        const alpha = t < 0.3 ? 1 : Math.max(0, 1 - (t - 0.3) / 0.7);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = '#e0e8ff';
        ctx.font = `bold ${Math.round(32 * scale)}px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.shadowColor = '#aaccff';
        ctx.shadowBlur = 18 + t * 10;
        ctx.fillText('🛡', fx.x, fx.y);
        ctx.restore();
        return;
    }
    const ease = t < 0.15 ? t / 0.15 : 1 - (t - 0.15) / 0.85; // 快速弹出 → 缓慢衰减
    const scale = 0.3 + ease * 1.6;  // 0.3 → 1.9 → 0.3
    const alpha = t < 0.2 ? t / 0.2 : Math.max(0, 1 - (t - 0.2) / 0.8);
    ctx.save();
    ctx.globalAlpha = alpha;
    if (fx.ring) {
        const ringR = HEX_SIZE * (0.4 + t * 1.4);
        ctx.beginPath();
        ctx.arc(fx.x, fx.y, ringR, 0, Math.PI * 2);
        ctx.strokeStyle = _withAlpha(fx.color, alpha * (1 - t));
        ctx.lineWidth = 2.5 * (1 - t);
        ctx.stroke();
    }
    ctx.fillStyle = fx.color;
    ctx.font = `bold ${Math.round(28 * scale)}px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", Arial, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = fx.color;
    ctx.shadowBlur = 20 + ease * 16;
    ctx.fillText(fx.glyph || '🎖️', fx.x, fx.y);
    if (fx.label) {
        const labelAlpha = t < 0.12 ? t / 0.12 : Math.max(0, 1 - (t - 0.25) / 0.75);
        _strokeLabel(fx.label, fx.x, fx.y - 16 - t * 30, fx.color, labelAlpha);
    }
    ctx.restore();
}

// 士气变化：大图标+文字标签弹出 → 缩小飞回右上士气角（持续角标由 unitRenderer 常驻）
function _drawMoraleIconEffect(fx, elapsed) {
    const phase1 = elapsed < fx.phaseDuration;
    const cornerX = fx.x + HEX_SIZE * 0.55 + (fx.morale === 0 ? 2 : 0);
    const cornerY = fx.y - HEX_SIZE * 0.35;
    ctx.save();
    if (phase1) {
        const t = elapsed / fx.phaseDuration;
        const alpha = Math.min(1, t * 4) * 0.75;
        const size = 28 + t * 6;
        ctx.globalAlpha = alpha;
        ctx.fillStyle = fx.color;
        ctx.font = `bold ${size}px Arial`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.shadowColor = fx.color;
        ctx.shadowBlur = 16 + t * 8;
        ctx.fillText(fx.glyph, fx.x, fx.y);
        if (fx.label) _strokeLabel(fx.label, fx.x, fx.y - 24 - t * 12, fx.color, Math.min(1, t * 3) * 0.9);
    } else {
        const t = (elapsed - fx.phaseDuration) / (fx.duration - fx.phaseDuration);
        const x = fx.x + (cornerX - fx.x) * t;
        const y = fx.y + (cornerY - fx.y) * t;
        const size = 34 - 23 * t;
        ctx.globalAlpha = 0.75 * (1 - t * 0.5);
        ctx.fillStyle = fx.color;
        ctx.font = `bold ${size}px Arial`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.shadowColor = 'rgba(0,0,0,0.6)';
        ctx.shadowBlur = 4 + 4 * (1 - t);
        ctx.fillText(fx.glyph, x, y + 1);
    }
    ctx.restore();
}

// 晋升：V 杠/金星弹出（无标签）→ 缩小飞回右下军衔角
function _drawRankUpIconEffect(fx, elapsed) {
    const phase1 = elapsed < fx.phaseDuration;
    const cornerX = fx.x + HEX_SIZE * 0.48;
    const cornerY = fx.y + HEX_SIZE * 0.38;
    if (phase1) {
        const t = elapsed / fx.phaseDuration;
        const alpha = Math.min(1, t * 4) * 0.85;
        if (fx.rank >= 4) {
            _drawRankStar(fx.x, fx.y, 28 + t * 6, alpha, '#ffd700', 14 + t * 8);
        } else {
            _drawChevrons(fx.x, fx.y, fx.rank, 2.5 + t * 1.0, alpha, '#ffd700', 14 + t * 8);
        }
    } else {
        const t = (elapsed - fx.phaseDuration) / (fx.duration - fx.phaseDuration);
        const x = fx.x + (cornerX - fx.x) * t;
        const y = fx.y + (cornerY - fx.y) * t;
        const alpha = 0.85 * (1 - t * 0.5);
        if (fx.rank >= 4) {
            _drawRankStar(x, y, 32 - 22 * t, alpha, '#ffd700', 4 + 4 * (1 - t));
        } else {
            _drawChevrons(x, y, fx.rank, 3.5 - 2.5 * t, alpha, '#ffd700', 4 + 4 * (1 - t));
        }
    }
}

function _drawFireSeaTiles(tiles, now) {
    for (const tile of tiles) {
        const unit = tile.unit;
        if (!unit || (!unit.fireSea && !unit._fireSeaVisual)) continue;
        const visual = resolveFireSeaVisual(unit, now);
        if (visual) drawFireSeaTile(ctx, { q: tile.q, r: tile.r, ...getUnitVisualPos(unit) },
            visual, HEX_SIZE, now, settings.reducedMotion);
    }
}

function drawKmtLinkGround(now) {
    const viewingCamp = getViewingCamp();
    const groups = new Map();
    const linkedPositions = [];
    for (const tile of gameState.tiles) {
        const unit = tile.unit;
        if (!isKmtLinkMember(unit) || unit._airliftLandAt > now || unit._soulRecallLandAt > now
            || !isUnitVisibleToCamp(unit, viewingCamp, gameState, { ignoreAiBypass: true })
            || getPresentedTileVisibilityState(tile, viewingCamp, gameState, now) !== 'visible') continue;
        const key = campToKey(unit.camp);
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(unit);
    }
    for (const units of groups.values()) {
        if (units.length < 2 || !getKmtLinkedUnits(units[0], gameState).length) continue;
        const positions = units.map(unit => unit.getVisualPos());
        for (let i = 0; i < positions.length; i++) {
            for (let j = i + 1; j < positions.length; j++) {
                drawKmtStrongholdLink(ctx, positions[i], positions[j], now);
            }
        }
        linkedPositions.push(...positions);
    }
    return linkedPositions;
}

function drawUnitHexAuras(now) {
    const viewingCamp = getViewingCamp();
    for (const tile of gameState.tiles) {
        const u = tile.unit;
        if (!u || !isUnitVisibleToCamp(u, viewingCamp, gameState, { ignoreAiBypass: true })) continue;
        const pos = u.getVisualPos();
        const vx = pos.x, vy = pos.y;

        // 禁锢光环
        if (u._imprisoned) {
            ctx.save();
            const pulse = (Math.sin(now / 300) + 1) / 2;
            ctx.strokeStyle = `rgba(255,136,68,${0.4 + pulse * 0.4})`;
            ctx.lineWidth = 3;
            hexPath(ctx, vx, vy, HEX_SIZE + 4);
            ctx.stroke();
            ctx.restore();
        }


        if (u._poison) {
            ctx.save();
            const pulse = (Math.sin(now / 360) + 1) / 2;
            ctx.strokeStyle = `rgba(135,196,66,${0.28 + pulse * 0.24})`;
            ctx.lineWidth = 2;
            ctx.setLineDash([3, 5]);
            ctx.lineDashOffset = -now / 90;
            hexPath(ctx, vx, vy, HEX_SIZE + 1);
            ctx.stroke();
            ctx.restore();
        }

        // 铁卫护盾基底环（仅六边形外轮廓，glyph 保留在 Unit.draw 中）
        if (u.commander === 'ironGuard' && !areCommanderMechanicsSuppressed(u) && u._shield > 0) {
            ctx.save();
            const shieldRatio = Math.min(1, u._shield / Math.max(u._shieldMax, 1));
            const shieldPulse = (Math.sin(now / 953) + 1) / 2;
            const inFlash = performance.now() < u._shieldPulseUntil;
            const flashT = inFlash ? 1 - (u._shieldPulseUntil - performance.now()) / 800 : 0;
            const baseAlpha = shieldRatio * (inFlash ? 0.25 + flashT * 0.3 : 0.12 + shieldPulse * 0.12);
            drawHexagonOutline(ctx, vx, vy, HEX_SIZE + 2,
                `rgba(100,160,220,${baseAlpha})`, 1 + shieldRatio);
            ctx.restore();
        }

    }
}

function _stableUnitSeed(unitId) {
    const text = String(unitId ?? 'aurelia');
    let hash = 2166136261;
    for (let i = 0; i < text.length; i++) {
        hash ^= text.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0) / 4294967295;
}

function _drawAureliaPetal(x, y, size, angle, color, alpha) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 5;
    ctx.beginPath();
    ctx.moveTo(0, -size);
    ctx.bezierCurveTo(size * 0.72, -size * 0.35, size * 0.45, size * 0.72, 0, size);
    ctx.bezierCurveTo(-size * 0.55, size * 0.42, -size * 0.64, -size * 0.45, 0, -size);
    ctx.fill();
    ctx.restore();
}

// 【鸢尾花的加护】持续期间：两名将领周身的柔和、非整齐轨道花瓣。
function drawAureliaGuardPetals(now) {
    const palette = ['#e4b962', '#b65d6f', '#9b6aa5', '#f0d797'];
    const viewingCamp = getViewingCamp();
    for (const tile of gameState.tiles) {
        const unit = tile.unit;
        if (!unit || !hasAureliaOathEffect(unit, gameState)
            || !isUnitVisibleToCamp(unit, viewingCamp, gameState, { ignoreAiBypass: true })) continue;
        const pos = unit.getVisualPos();
        const seed = _stableUnitSeed(unit.id);
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        for (let index = 0; index < 9; index++) {
            const stagger = seed * 9.7 + index * 2.399;
            const direction = index % 3 === 0 ? -1 : 1;
            const speed = (0.00018 + (index % 4) * 0.000025) * direction;
            const angle = now * speed + stagger + Math.sin(now * 0.0007 + stagger) * 0.18;
            const radius = 37 + (index % 5) * 4.1 + Math.sin(now * 0.0011 + index) * 3.5;
            const x = pos.x + Math.cos(angle) * radius;
            const y = pos.y + Math.sin(angle) * radius * (0.58 + (index % 2) * 0.08)
                + Math.sin(now * 0.0014 + stagger) * 2.5;
            const pulse = 0.5 + Math.sin(now * 0.002 + index * 1.7) * 0.5;
            _drawAureliaPetal(
                x,
                y,
                2.7 + (index % 3) * 0.8,
                angle + now * 0.00045 * direction,
                palette[index % palette.length],
                0.28 + pulse * 0.42
            );
        }
        ctx.restore();
    }
}

// 逐格描出六边形区域外边界（行进虚线）。
// 普通地图不描出界边；宫殿四周有墙面留白，需为边缘可移动格闭合轮廓。
// 顶点角 60i-30，边 k(0..5) 连接顶点 k、k+1，朝向 60k°；轴向邻向→边序号见 NB。
function _strokeHexRegionBorder(tiles, insideFn, now, pulse, outer, inner) {
    const NB = [[1, 0, 0], [0, 1, 1], [-1, 1, 2], [-1, 0, 3], [0, -1, 4], [1, -1, 5]];
    ctx.save();
    ctx.beginPath();
    for (const ht of tiles) {
        for (const [ndq, ndr, ek] of NB) {
            const nq = ht.q + ndq, nr = ht.r + ndr;
            if (!gameState._campaignCamera && !gameState.tileMap.has(`${nq},${nr}`)) continue;
            if (insideFn(nq, nr)) continue;                       // 区域内 → 内部边不描
            const a0 = (Math.PI / 180) * (60 * ek - 30);
            const a1 = (Math.PI / 180) * (60 * (ek + 1) - 30);
            ctx.moveTo(ht.x + HEX_SIZE * Math.cos(a0), ht.y + HEX_SIZE * Math.sin(a0));
            ctx.lineTo(ht.x + HEX_SIZE * Math.cos(a1), ht.y + HEX_SIZE * Math.sin(a1));
        }
    }
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.setLineDash([14, 9]);
    ctx.lineDashOffset = -(now / 22) % 23; // 行进虚线（marching ants）
    ctx.strokeStyle = outer.color;
    ctx.lineWidth = outer.w;
    ctx.shadowColor = outer.glow;
    ctx.shadowBlur = outer.blur;
    ctx.stroke();
    if (inner) {
        ctx.strokeStyle = inner.color;
        ctx.lineWidth = inner.w;
        ctx.shadowBlur = 0;
        ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.restore();
}

let _targetingPreviewCache = null;
const _targetingBoardClipCache = new WeakMap();
const _targetingHexShapes = new WeakMap();

function _hexScreenShape(tile, size = HEX_SIZE) {
    const cached = size === HEX_SIZE ? _targetingHexShapes.get(tile) : null;
    if (cached && cached.center.x === tile.x && cached.center.y === tile.y) return cached;
    const points = [];
    for (let index = 0; index < 6; index++) {
        const angle = (Math.PI / 180) * (60 * index - 30);
        points.push({
            x: tile.x + size * Math.cos(angle),
            y: tile.y + size * Math.sin(angle)
        });
    }
    const shape = { center: { x: tile.x, y: tile.y }, size, points };
    if (size === HEX_SIZE) _targetingHexShapes.set(tile, shape);
    return shape;
}

function _getTargetingBoardClipShapes(playableOnly = false) {
    const renderTiles = !playableOnly && gameState.boardLayout === 'borderless'
        ? getActiveBorderlessGrid().tiles
        : gameState.tiles;
    const cacheKey = playableOnly ? 'playable' : 'visual';
    const cached = _targetingBoardClipCache.get(renderTiles);
    const sameBoard = cached?.tileMap === gameState.tileMap && cached?.tileCount === renderTiles.length;
    if (sameBoard && cached[cacheKey]) return cached[cacheKey];
    const shapes = renderTiles
        .filter(tile => !playableOnly || isPlayableBoardTile(tile))
        .map(tile => _hexScreenShape(tile, playableOnly ? HEX_SIZE : HEX_SIZE * 1.01));
    _targetingBoardClipCache.set(renderTiles, {
        ...(sameBoard ? cached : {}),
        tileMap: gameState.tileMap,
        tileCount: renderTiles.length,
        [cacheKey]: shapes
    });
    return shapes;
}

function _getTargetingPreviewSession(myCamp) {
    const cardTargeting = gameState.cardTargeting;
    const campKey = campToKey(myCamp);
    const boardLayout = gameState.boardLayout;
    if (_targetingPreviewCache?.cardTargeting === cardTargeting
        && _targetingPreviewCache.campKey === campKey
        && _targetingPreviewCache.tileMap === gameState.tileMap
        && _targetingPreviewCache.tiles === gameState.tiles
        && _targetingPreviewCache.boardLayout === boardLayout) {
        return _targetingPreviewCache;
    }
    const preview = resolveTargetingPreview(gameState, cardTargeting, {
        myCamp,
        hoveredTile: null,
        isTileVisible
    });
    const boardClipShapes = _getTargetingBoardClipShapes(!!preview.air);
    let airRangeContours = null;
    if (preview.air?.rangeTileKeys?.size) {
        const rangeCells = [...preview.air.rangeTileKeys]
            .map(key => gameState.tileMap.get(key))
            .filter(isPlayableBoardTile)
            .map(tile => ({ q: tile.q, r: tile.r, center: tile }));
        airRangeContours = buildHexRegionContours(rangeCells, HEX_SIZE);
    }
    _targetingPreviewCache = {
        cardTargeting,
        campKey,
        tileMap: gameState.tileMap,
        tiles: gameState.tiles,
        boardLayout,
        preview,
        boardClipShapes,
        airRangeContours
    };
    return _targetingPreviewCache;
}

function _targetingUnitKind(preview) {
    if (preview.intent === TARGET_INTENTS.HEAL) return 'heal';
    if (preview.intent === TARGET_INTENTS.MOBILITY) return 'mobility';
    if (preview.intent === TARGET_INTENTS.ATTACH) return 'attach';
    if (preview.intent === TARGET_INTENTS.SHIELD) return 'shield';
    if (preview.intent === TARGET_INTENTS.TRANSPORT) return 'paratrooper';
    return 'attack';
}

const TARGET_ENTRY_OPTIONS = Object.freeze({
    stepDelayMs: 26,
    tileDurationMs: 220,
    startScale: 0.82,
    settledScale: 1,
    settledAlpha: 1
});
const SETTLED_TARGET_ENTRY = Object.freeze({ scale: 1, alpha: 1 });

function _targetEntry(originTile, tile, now, startedAt) {
    // Global cards have no battlefield source: their candidates enter together
    // and then continue with the renderer's stable per-tile breathing phase.
    if (!Number.isFinite(startedAt) || startedAt <= 0 || now - startedAt >= TARGET_ENTRY_OPTIONS.tileDurationMs
        + (originTile && tile ? hexDistance(originTile, tile) * TARGET_ENTRY_OPTIONS.stepDelayMs : 0)) {
        return SETTLED_TARGET_ENTRY;
    }
    return resolveMovementTileReveal(originTile || tile, tile, now, startedAt, TARGET_ENTRY_OPTIONS);
}

function _signalRangeRegionOptions(now, alpha = 1) {
    const pulse = (Math.sin(now / 300) + 1) / 2;
    return {
        stroke: `rgba(120,200,255,${0.62 + pulse * 0.13})`,
        lineWidth: 2.6,
        glow: 'rgba(90,180,255,0.55)',
        glowBlur: 7 + pulse * 4,
        inner: `rgba(230,245,255,${0.4 + pulse * 0.2})`,
        innerWidth: 1,
        alpha
    };
}

function _drawAirRange(keys, now, alpha = 1, cachedContours = null) {
    if (Array.isArray(cachedContours)) {
        strokeHexRegionContours(ctx, cachedContours, _signalRangeRegionOptions(now, alpha));
        return;
    }
    const cells = [...keys].map(key => gameState.tileMap.get(key))
        .filter(isPlayableBoardTile)
        .map(tile => ({ q: tile.q, r: tile.r, center: tile }));
    strokeHexRegionContours(ctx, buildHexRegionContours(cells, HEX_SIZE), _signalRangeRegionOptions(now, alpha));
}

function _drawTargetingRegion(keys, now, options = {}) {
    if (!keys?.size) return;
    const tiles = [];
    ctx.save();
    ctx.globalAlpha *= Math.max(0, Math.min(1, options.alpha ?? 1));
    ctx.fillStyle = options.fill || 'rgba(255,80,70,0.09)';
    for (const key of keys) {
        const tile = gameState.tileMap.get(key);
        if (!tile) continue;
        tiles.push(tile);
        hexPath(ctx, tile.x, tile.y, HEX_SIZE * 0.96);
        ctx.fill();
    }
    const pulse = (Math.sin(now / 340) + 1) / 2;
    _strokeHexRegionBorder(
        tiles,
        (q, r) => keys.has(`${q},${r}`),
        now,
        pulse,
        {
            color: options.stroke || `rgba(255,96,80,${0.82 + pulse * 0.15})`,
            w: options.lineWidth || 2.6,
            glow: options.glow || 'rgba(255,70,55,0.68)',
            blur: options.glowBlur ?? (7 + pulse * 3)
        },
        { color: options.inner || 'rgba(255,235,225,0.62)', w: options.innerWidth || 0.9 }
    );
    ctx.restore();
}

let _airViewCache = null;
let _airViewFadeAlpha = 0;
let _airViewLastNow = 0;
const _airViewHoverRangeAlphas = new Map();
const AIR_TARGETING_FRIENDLY_WEIGHT = 0.35;

function _buildAirViewSignature(viewerCamp) {
    const viewerKey = campToKey(viewerCamp);
    const diplomacySig = ['player1', 'player2', 'player3', 'neutral']
        .map(key => gameState.diplomacy?.[viewerKey]?.[key] || '')
        .join(',');
    const visChars = [];
    const tileTokens = [];
    const fog = !!gameState.skirmishFog;
    const tiles = gameState.tiles || [];
    for (let i = 0, len = tiles.length; i < len; i++) {
        const tile = tiles[i];
        if (!isPlayableBoardTile(tile)) continue;
        const vis = fog ? (isTileVisible(tile, viewerCamp, gameState) ? 1 : 0) : 1;
        visChars.push(vis);
        const af = tile.installation?.type === 'airfield' ? isAirfieldOperational(tile.installation) ? 'ready' : 'inactive' : '';
        const fieldFort = getFieldFortification(tile);
        const fort = fieldFort ? `${fieldFort.type}:${isFieldFortificationOperational(fieldFort) ? 1 : 0}` : '';
        const fortCamp = fieldFort?.campKey || '';
        const u = tile.unit;
        if (!af && !fort && !u) continue;
        const unitToken = u
            ? `${u.id}:${u.hp > 0 ? 1 : 0}:${campToKey(u.camp)}:${u.type}:${u.specializationKey || ''}:${u.commander || ''}:${u._rank ?? u.rank ?? 0}:${u._commanderSuppressed ? 1 : 0}:${isUnitVisibleToCamp(u, viewerCamp, gameState) ? 1 : 0}:${isDefenseBuildingOperational(u) ? 1 : 0}`
            : '';
        const carrierRange = u?.type === 'carrier' && u.hp > 0 ? u.getEffectiveRange?.() : '';
        tileTokens.push(`${tile.q},${tile.r},${campToKey(tile.camp)},${af},${fort}:${fortCamp},${unitToken},${carrierRange ?? ''}`);
    }
    return [
        viewerKey,
        gameState.boardLayout || '',
        tiles.length,
        gameState.turnNumber || 0,
        campToKey(gameState.currentCamp),
        fog ? 1 : 0,
        gameState.weather || '',
        isMechanicEnabled(gameState, 'fortifications') ? 1 : 0,
        isMechanicEnabled(gameState, 'airCommands') ? 1 : 0,
        gameState._campaignCombat?.airWardSignature?.() ?? '',
        diplomacySig,
        visChars.join(''),
        tileTokens.join(';')
    ].join('|');
}

function _getAirViewSession(viewerCamp) {
    const signature = _buildAirViewSignature(viewerCamp);
    if (_airViewCache?.signature === signature) return _airViewCache;

    const data = resolveAirViewState(gameState, viewerCamp, { isTileVisible });
    // 空军视图暗化层应覆盖无边地图的边缘假地块，保持整盘一体感。
    const boardClipShapes = _getTargetingBoardClipShapes(false);
    const hostileCells = data.hostileCells.map(cell => ({
        tile: cell.tile,
        ..._hexScreenShape(cell.tile, HEX_SIZE),
        q: cell.q,
        r: cell.r,
        level: cell.level
    }));
    const friendlyCells = data.friendlyCells.map(cell => ({
        tile: cell.tile,
        ..._hexScreenShape(cell.tile, HEX_SIZE),
        q: cell.q,
        r: cell.r,
        level: cell.level
    }));
    const overlapCells = data.overlapCells.map(cell => ({
        tile: cell.tile,
        ..._hexScreenShape(cell.tile, HEX_SIZE),
        q: cell.q,
        r: cell.r
    }));
    const hostileContours = buildHexRegionContours(hostileCells, HEX_SIZE);
    const friendlyContours = buildHexRegionContours(friendlyCells, HEX_SIZE);

    const platforms = [
        ...data.airfields.map(airfield => ({ ...airfield, isCarrier: false })),
        ...data.carriers.map(carrier => ({ ...carrier, isCarrier: true }))
    ];
    const platformRanges = new Map();
    for (const platform of platforms) {
        const rangeKey = platform.isCarrier ? `carrier:${platform.key}` : platform.key;
        platformRanges.set(rangeKey, {
            platform,
            ...buildPlayableHexRange(gameState.tiles, platform.tile, platform.range, HEX_SIZE)
        });
    }

    _airViewCache = {
        signature,
        data,
        boardClipShapes,
        hostileCells,
        hostileContours,
        friendlyCells,
        friendlyContours,
        overlapCells,
        platforms,
        platformRanges
    };
    return _airViewCache;
}

function _drawPlatformRangeContour(entry, { alpha, pulse, reducedMotion }) {
    if (entry) drawOperationalRangeContour(ctx,entry.contours,{
        isFriendly:entry.platform.isFriendly,alpha,pulse,reducedMotion
    });
}

function _drawUnifiedAirViewLayer(now, session, options = {}) {
    const alpha = Math.max(0, Math.min(1, options.alpha ?? 1));
    if (alpha <= 0.005 || !session) return;

    const friendlyWeight = Math.max(0, Math.min(1, options.friendlyWeight ?? 1));
    const launcherKey = options.launcherKey ?? null;
    const launcherIsCarrier = options.launcherIsCarrier === true;
    const drawHoverRanges = options.drawHoverRanges === true;
    const dt = options.dt || 0;
    const hoveredKey = options.hoveredKey ?? null;
    const reducedMotion = !!settings.reducedMotion;
    const time = reducedMotion ? 0 : now / 1000;
    const pulse = reducedMotion ? 0.5 : (Math.sin(now / 340) + 1) / 2;

    if (session.boardClipShapes?.length) {
        ctx.save();
        if (clipToBoard(ctx, { shapes: session.boardClipShapes, cache: true })) {
            ctx.fillStyle = `rgba(8, 17, 21, ${(0.25 * alpha).toFixed(3)})`;
            const { left, top, right, bottom } = getTerrainPaintBounds();
            ctx.fillRect(left - 20, top - 20, right - left + 40, bottom - top + 40);
        }
        ctx.restore();
    }

    if (session.hostileCells.length) {
        drawAntiAirCoveragePreview(ctx, {
            cells: session.hostileCells,
            contours: session.hostileContours,
            size: HEX_SIZE,
            color: '#ff4636',
            innerColor: 'rgba(255, 215, 197, 0.68)',
            glowColor: '#ff3c2f',
            levelTwoAlpha: 0.21,
            alpha,
            time
        });
    }

    if (friendlyWeight > 0.01 && session.friendlyCells.length) {
        drawAntiAirCoveragePreview(ctx, {
            cells: session.friendlyCells,
            contours: session.friendlyContours,
            size: HEX_SIZE,
            color: '#28d97c',
            innerColor: 'rgba(215, 255, 232, 0.72)',
            glowColor: '#18c96e',
            insetPx: 1.5,
            levelTwoAlpha: 0.21,
            alpha: alpha * friendlyWeight,
            time
        });
    }

    if (friendlyWeight > 0.01 && session.overlapCells.length) {
        drawAirViewOverlapHatches(ctx, {
            cells: session.overlapCells,
            size: HEX_SIZE,
            alpha: alpha * Math.min(1, friendlyWeight + 0.15)
        });
    }

    for (const platform of session.platforms) {
        if (platform.isCarrier && !options.showCarriers) continue;
        drawAirViewAirfieldMarker(ctx, {
            center: platform.tile,
            size: HEX_SIZE,
            isFriendly: platform.isFriendly,
            isReady: platform.isCarrier || platform.status === 'ready',
            isLauncher: platform.isCarrier === launcherIsCarrier && platform.key === launcherKey,
            time,
            phase: platform.q * 0.7,
            alpha,
            reducedMotion
        });
    }

    for (const src of session.data.hostileSourceTiles) {
        drawAirViewAaSourceBadge(ctx, {
            center: src.tile,
            size: HEX_SIZE,
            isFriendly: false,
            time,
            phase: src.tile.q * 0.55,
            alpha,
            reducedMotion
        });
    }

    if (friendlyWeight > 0.01) {
        for (const src of session.data.friendlySourceTiles) {
            drawAirViewAaSourceBadge(ctx, {
                center: src.tile,
                size: HEX_SIZE,
                isFriendly: true,
                time,
                phase: src.tile.q * 0.55,
                alpha: alpha * friendlyWeight,
                reducedMotion
            });
        }
    }

    const activeCarrierRangeKey = launcherIsCarrier && launcherKey ? `carrier:${launcherKey}` : null;
    if (activeCarrierRangeKey && session.platformRanges.has(activeCarrierRangeKey)) {
        _drawPlatformRangeContour(session.platformRanges.get(activeCarrierRangeKey), {
            alpha,
            pulse,
            reducedMotion
        });
    }

    if (drawHoverRanges) {
        for (const key of _airViewHoverRangeAlphas.keys()) {
            if (!session.platformRanges.has(key)) _airViewHoverRangeAlphas.delete(key);
        }
        for (const [key, entry] of session.platformRanges.entries()) {
            if (key === activeCarrierRangeKey) continue;
            const { platform } = entry;
            const active = hoveredKey === platform.key;
            let curAlpha = _airViewHoverRangeAlphas.get(key) || 0;
            if (reducedMotion) {
                curAlpha = active ? 1 : 0;
            } else {
                curAlpha = active
                    ? Math.min(1, curAlpha + dt / 0.18)
                    : Math.max(0, curAlpha - dt / 0.22);
            }
            if (curAlpha > 0) _airViewHoverRangeAlphas.set(key, curAlpha);
            else _airViewHoverRangeAlphas.delete(key);
            if (curAlpha <= 0.005) continue;

            const eased = curAlpha * (2 - curAlpha);
            _drawPlatformRangeContour(entry, {
                alpha: alpha * eased,
                pulse,
                reducedMotion
            });
        }
    } else {
        _airViewHoverRangeAlphas.clear();
    }
}

function drawAirViewOverlay(now) {
    const dt = _airViewLastNow ? Math.min(0.05, Math.max(0, (now - _airViewLastNow) / 1000)) : 0.016;
    _airViewLastNow = now;
    const wantOpen = !!gameState.airViewActive
        && !gameState.cardTargeting
        && !gameState.gameOver
        && isMechanicEnabled(gameState, 'airCommands');

    if (settings.reducedMotion) {
        _airViewFadeAlpha = wantOpen ? 1 : 0;
    } else {
        _airViewFadeAlpha = wantOpen
            ? Math.min(1, _airViewFadeAlpha + dt / 0.18)
            : Math.max(0, _airViewFadeAlpha - dt / 0.18);
    }
    if (_airViewFadeAlpha <= 0.005) {
        _airViewHoverRangeAlphas.clear();
        return;
    }

    const viewerCamp = getViewingCamp();
    const session = _getAirViewSession(viewerCamp);
    const eased = _airViewFadeAlpha * (2 - _airViewFadeAlpha);
    const hoveredKey = targetingTileKey(gameState.hoveredTile);
    _drawUnifiedAirViewLayer(now, session, {
        friendlyWeight: 1,
        alpha: eased,
        launcherKey: null,
        showCarriers: true,
        drawHoverRanges: wantOpen,
        dt,
        hoveredKey
    });
}

function _drawAirliftDestinationLink(preview, hoveredTile) {
    if (preview.cardId !== 'airlift_dest' || !hoveredTile) return;
    const sourceId = preview.air?.transportSourceUnitId;
    const source = gameState.tiles.find(tile => tile.unit?.id === sourceId)?.unit;
    if (!source || !preview.candidateTileKeys.has(targetingTileKey(hoveredTile))) return;
    const from = getUnitVisualPos(source);
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(hoveredTile.x, hoveredTile.y);
    ctx.strokeStyle = '#69c7e8';
    ctx.lineWidth = 2.6;
    ctx.setLineDash([5, 7]);
    ctx.lineDashOffset = -(frameInfo.now / 34) % 12;
    ctx.shadowColor = '#69c7e8';
    ctx.shadowBlur = 4;
    ctx.globalAlpha = 0.9;
    ctx.stroke();
    ctx.restore();
}

function drawSniperTargeting(session, caster, hoveredKey, now, area) {
    const candidates = session.preview.candidateTiles;
    if (!session.sniperCorridors) {
        const corridors = new Map();
        for (const aim of candidates) {
            if (corridors.has(targetingTileKey(aim))) continue;
            const strike = planCultureStrike(caster, aim, gameState);
            const corridor = strike && buildSniperCorridor(strike, HEX_SIZE);
            if (!corridor) continue;
            for (const tile of strike.path.slice(1)) corridors.set(targetingTileKey(tile), corridor);
        }
        session.sniperCorridors = corridors;
    }
    const corridor = session.sniperCorridors.get(hoveredKey);
    ctx.save();
    if (clipToBoard(ctx, { shapes: session.boardClipShapes, cache: true })) {
        if (corridor) {
            drawAreaWarning(ctx, area, gameState.hoveredTile, HEX_SIZE, now, settings);
            drawSniperCorridor(ctx, corridor, settings.reducedMotion ? 0 : now / 1000, area.length > 0);
        } else drawSniperAimTargets(ctx, candidates, HEX_SIZE);
    }
    ctx.restore();
}

function drawCardTargetingPreview(now) {
    const cardTargeting = gameState.cardTargeting;
    if (!cardTargeting) return;
    const myCamp = isNetworkGame() ? getRoleCamp(gameState, getMyRole()) : gameState.currentCamp;
    const session = _getTargetingPreviewSession(myCamp);
    const preview = session.preview;
    const hovered = gameState.hoveredTile;
    const hoveredKey = targetingTileKey(hovered);
    const activeKey = hoveredKey && isPlayableBoardTile(hovered) && gameState.tileMap.get(hoveredKey) === hovered
        && preview.candidateTileKeys.has(hoveredKey) ? hoveredKey : null;
    // Candidate legality comes from the very same session as the crosshair.
    // Cache only during this targeting session and invalidate on hover changes.
    if (session.aim !== activeKey) {
        session.aim = activeKey;
        session.area = activeKey ? getCardAttackAreaTiles(gameState, cardTargeting, hovered) : [];
    }
    const area = session.area;
    if (cardTargeting.cardId === 'culture_strike') {
        const caster = findCultureStrikeCaster(gameState, cardTargeting.unitId);
        if (caster?.type === 'cpc_guerrilla') {
            drawSniperTargeting(session, caster, hoveredKey, now, area);
            return;
        }
    }
    const time = now / 1000;
    const boardClip = { shapes: session.boardClipShapes, cache: true };
    const colonelUnit = preview.air?.colonelOriginUnitId
        ? gameState.tiles.find(tile => tile.unit?.id === preview.air.colonelOriginUnitId)?.unit
        : null;
    const transportSource = preview.air?.transportSourceUnitId
        ? gameState.tiles.find(tile => tile.unit?.id === preview.air.transportSourceUnitId)?.unit
        : null;
    const entryOriginTile = colonelUnit?.tile || transportSource?.tile || null;
    const entryStart = cardTargeting.startedAt;
    const groupEntry = _targetEntry(entryOriginTile, entryOriginTile || gameState.tiles[0], now, entryStart);
    const scene = {
        boardClip,
        antiAir: null,
        origins: [],
        tileDeployments: [],
        areaCenters: [],
        unitTargets: []
    };

    if (cardTargeting.cardId === 'campaign_skill') {
        _drawTargetingRegion(preview.candidateTileKeys, now, {
            fill: 'rgba(255,200,75,0.045)', stroke: '#ffd977', glow: '#dd9331',
            inner: '#fff5c3', alpha: groupEntry.alpha
        });
        if (activeKey) {
            drawAreaWarning(ctx, area, hovered, HEX_SIZE, now, settings, groupEntry.alpha);
            scene.areaCenters.push({ center: { x: hovered.x, y: hovered.y }, size: HEX_SIZE,
                active: true, time, phase: 0, color: '#ed5533', alpha: groupEntry.alpha });
            renderTargetingPreview(ctx, scene);
        }
        return;
    }

    const isAirSingleStrike = preview.cardId === 'air_command_strafe' || preview.cardId === 'air_command_stukaDiveBomb';
    const isAirAreaOrRecon = preview.cardId === 'air_command_bombing'
        || preview.cardId === 'air_command_recon'
        || preview.cardId === 'scout';

    for (const tile of preview.candidateTiles) {
        const key = targetingTileKey(tile);
        const active = key === activeKey;
        const phase = tile.q * 0.43 + tile.r * 0.29;
        const entry = _targetEntry(entryOriginTile, tile, now, entryStart);
        if (isAirSingleStrike) {
            if (tile.unit) {
                scene.unitTargets.push({
                    center: getUnitVisualPos(tile.unit),
                    size: UNIT_HUD_OUTER_RADIUS * 1.72 * entry.scale,
                    kind: _targetingUnitKind(preview),
                    active,
                    time,
                    phase,
                    alpha: entry.alpha
                });
            } else if (active || tile._campaignStructure || ((tile.isCity || tile.isUrban) && canAttack(gameState, myCamp, tile.camp))) {
                scene.areaCenters.push({
                    center: { x: tile.x, y: tile.y },
                    size: HEX_SIZE * entry.scale,
                    active,
                    time,
                    phase,
                    color: '#e95b50',
                    alpha: entry.alpha
                });
            }
            continue;
        }
        if (isAirAreaOrRecon) {
            // 轰炸/侦察的合法航程边界已由外部轮廓标识，画布内只高亮实际可打击目标与当前悬停中心，
            // 避免全图 150+ 空地同时绘制准星导致帧率下降。
            const isPriorityTarget = (preview.cardId === 'air_command_bombing' && tile._campaignStructure && canAttack(gameState, myCamp, tile._campaignStructure.camp))
                || (tile.unit && canAttack(gameState, myCamp, tile.camp))
                || ((tile.isCity || tile.isUrban) && canAttack(gameState, myCamp, tile.camp));
            if (active || isPriorityTarget) {
                scene.areaCenters.push({
                    center: { x: tile.x, y: tile.y },
                    size: HEX_SIZE * entry.scale,
                    active,
                    time,
                    phase,
                    color: (preview.cardId === 'scout' || preview.cardId === 'air_command_recon') ? '#9ad8ff' : '#e95b50',
                    alpha: entry.alpha
                });
            }
            continue;
        }
        if (preview.shape === TARGET_SHAPES.UNIT && tile.unit) {
            scene.unitTargets.push({
                center: getUnitVisualPos(tile.unit),
                size: UNIT_HUD_OUTER_RADIUS * 1.72 * entry.scale,
                kind: _targetingUnitKind(preview),
                active,
                time,
                phase,
                alpha: entry.alpha
            });
        } else if (preview.shape === TARGET_SHAPES.AREA_CENTER
            || (preview.cardId === 'lightning' && tile._campaignStructure)) {
            scene.areaCenters.push({
                center: { x: tile.x, y: tile.y },
                size: HEX_SIZE * entry.scale,
                active,
                time,
                phase,
                color: preview.cardId === 'scout' ? '#9ad8ff' : '#e95b50',
                alpha: entry.alpha
            });
        } else {
            scene.tileDeployments.push({
                ..._hexScreenShape(tile, HEX_SIZE),
                size: HEX_SIZE * entry.scale,
                active,
                time,
                phase,
                alpha: entry.alpha,
                showStructure: cardTargeting.cardId === 'mgNest' || cardTargeting.cardId === 'engineer_bunker'
            });
        }
    }

    if (preview.air?.colonelOriginUnitId) {
        const colonel = colonelUnit;
        if (colonel) {
            scene.origins.push({
                center: getUnitVisualPos(colonel),
                size: UNIT_BADGE_RADIUS * 2 * groupEntry.scale,
                time,
                color: '#69c7e8',
                alpha: groupEntry.alpha
            });
        }
    }

    if (preview.cardId === 'airlift_dest' && preview.air?.transportSourceUnitId) {
        const source = transportSource;
        if (source) {
            scene.unitTargets.push({
                center: getUnitVisualPos(source),
                size: UNIT_HUD_OUTER_RADIUS * 1.72 * groupEntry.scale,
                kind: 'paratrooper',
                active: true,
                time,
                alpha: 0.95 * groupEntry.alpha
            });
        }
    }

    if (preview.air) {
        const airSession = _getAirViewSession(myCamp);
        const launcherKey = Number.isFinite(cardTargeting.launcherQ) && Number.isFinite(cardTargeting.launcherR)
            ? `${cardTargeting.launcherQ},${cardTargeting.launcherR}`
            : null;
        _drawUnifiedAirViewLayer(now, airSession, {
            friendlyWeight: AIR_TARGETING_FRIENDLY_WEIGHT,
            alpha: 0.96 * groupEntry.alpha,
            launcherKey,
            drawHoverRanges: false
        });
    }

    drawAreaWarning(ctx, area, hovered, HEX_SIZE, now, settings, groupEntry.alpha, !!preview.air);
    renderTargetingPreview(ctx, scene);

    // 上校专属卡才有真实棋盘起点；普通空袭/空降不得伪造飞机位置。
    if (preview.air?.colonelOriginUnitId) {
        const colonel = colonelUnit;
        if (colonel) drawHologramMotif(ctx, {
            center: getUnitVisualPos(colonel),
            size: UNIT_BADGE_RADIUS * 1.75 * groupEntry.scale,
            kind: 'plane',
            active: true,
            time,
            color: '#9bdcff',
            alpha: groupEntry.alpha
        });
    }

    // 空降与空运落点在地块插槽中央复用同一伞兵徽章。
    if (preview.cardId === 'airdrop' || preview.cardId === 'airlift_dest') {
        for (const tile of preview.candidateTiles) {
            const entry = _targetEntry(entryOriginTile, tile, now, entryStart);
            drawHologramMotif(ctx, {
                center: { x: tile.x, y: tile.y },
                size: HEX_SIZE * 0.72 * entry.scale,
                kind: 'paratrooper',
                active: targetingTileKey(tile) === activeKey,
                time,
                phase: tile.q * 0.43 + tile.r * 0.29,
                color: '#69c7e8',
                alpha: 0.86 * entry.alpha
            });
        }
    }

    if (activeKey && (preview.cardId === 'air_command_recon' || preview.cardId === 'scout')) {
        const affected = getTargetingAreaTiles(gameState, hovered);
        if (preview.air) {
            const cells = affected.map(tile => ({ q: tile.q, r: tile.r, center: tile }));
            const contours = buildHexRegionContours(cells, HEX_SIZE);
            strokeHexRegionContours(ctx, contours, {
                stroke: '#7fd4ff', lineWidth: 2.1, inner: '#dff7ff', innerWidth: 0.8,
                glow: '#3ec3ff', glowBlur: 6, alpha: groupEntry.alpha
            });
        } else _drawTargetingRegion(new Set(affected.map(targetingTileKey)), now, {
            fill: 'rgba(120,190,255,0.07)',
            stroke: 'rgba(155,220,255,0.86)',
            glow: 'rgba(100,190,255,0.55)',
            inner: 'rgba(235,250,255,0.55)',
            alpha: groupEntry.alpha
        });
    }

    if (preview.air?.rangeTileKeys.size) {
        _drawAirRange(preview.air.rangeTileKeys, now, groupEntry.alpha, session.airRangeContours);
    }

    _drawAirliftDestinationLink(preview, hovered);
}

function _drawDeselectingActionPreview(now) {
    const elapsed = now - gameState.deselectionTime;
    if (elapsed >= 220) {
        gameState.deselecting = false;
        gameState.deselectMoveTiles = [];
        gameState.deselectAtkTiles = [];
        gameState.deselectOrigin = null;
        return;
    }
    const exitAlpha = Math.max(0, 1 - elapsed / 220);
    const origin = gameState.deselectOrigin;
    const moveTiles = gameState.deselectMoveTiles || [];
    if (origin && moveTiles.length) {
        const moveKeys = new Set(moveTiles.map(targetingTileKey).filter(Boolean));
        moveKeys.add(targetingTileKey(origin));
        ctx.save();
        ctx.fillStyle = '#41cdb9';
        ctx.globalAlpha = 0.13 * exitAlpha;
        for (const tile of moveTiles) {
            hexPath(ctx, tile.x, tile.y, HEX_SIZE * 1.008);
            ctx.fill();
        }
        ctx.restore();
        ctx.save();
        ctx.globalAlpha = exitAlpha;
        _strokeHexRegionBorder(
            [origin, ...moveTiles],
            (q, r) => moveKeys.has(`${q},${r}`),
            now,
            0,
            { color: 'rgba(80,225,205,0.78)', w: 2.6, glow: 'rgba(60,205,185,0.42)', blur: 6 },
            { color: 'rgba(215,255,248,0.34)', w: 0.75 }
        );
        ctx.restore();
    }

    const attackTiles = (gameState.deselectAtkTiles || []).filter(tile => tile?.unit);
    if (attackTiles.length) {
        renderTargetingPreview(ctx, {
            boardClip: { shapes: _getTargetingBoardClipShapes(), cache: true },
            unitTargets: attackTiles.map(tile => ({
                center: getUnitVisualPos(tile.unit),
                size: UNIT_HUD_OUTER_RADIUS * 1.72 * (0.86 + exitAlpha * 0.14),
                kind: 'attack',
                active: false,
                time: now / 1000,
                phase: tile.q * 0.43 + tile.r * 0.29,
                color: '#e95b50',
                alpha: exitAlpha
            }))
        });
    }
}

function drawUnitActionTargetingPreview(now, deselecting) {
    if (deselecting) {
        _drawDeselectingActionPreview(now);
        return;
    }
    const unit = gameState.selectedUnit;
    if (!unit?.tile || !unit.canAct || unit.isNewRecruit) return;

    const onPalaceFloor = Boolean(gameState._campaignCamera?.floor);
    const moveTiles = unit.remainingMP > 0 ? gameState.movableTiles : [];
    if (moveTiles.length) {
        const moveKeys = new Set(moveTiles.map(targetingTileKey).filter(Boolean));
        moveKeys.add(targetingTileKey(unit.tile));
        ctx.save();
        // Reuse the old distance ripple as a fill-only jelly reveal.  Adjacent
        // cells overlap when settled, so no internal honeycomb survives; only
        // _strokeHexRegionBorder owns a thick outline.
        ctx.fillStyle = '#41cdb9';
        for (const tile of moveTiles) {
            const reveal = resolveMovementTileReveal(
                unit.tile,
                tile,
                now,
                gameState.selectionTime
            );
            if (reveal.alpha <= 0) continue;
            ctx.save();
            ctx.globalAlpha = reveal.alpha * (onPalaceFloor ? 1.55 : 1);
            hexPath(ctx, tile.x, tile.y, HEX_SIZE * reveal.scale);
            ctx.fill();
            ctx.restore();
        }
        ctx.restore();
        const pulse = (Math.sin(now / 420) + 1) / 2;
        const regionEntry = _targetEntry(unit.tile, unit.tile, now, gameState.selectionTime);
        ctx.save();
        ctx.globalAlpha = regionEntry.alpha;
        _strokeHexRegionBorder(
            [unit.tile, ...moveTiles],
            (q, r) => moveKeys.has(`${q},${r}`),
            now,
            pulse,
            {
                color: `rgba(80,225,205,${0.72 + pulse * 0.14})`,
                w: 2.6,
                glow: 'rgba(60,205,185,0.42)',
                blur: 6 + pulse * 2.5
            },
            { color: 'rgba(215,255,248,0.34)', w: 0.75 }
        );
        ctx.restore();
    }

    const viewerCamp = getViewingCamp();
    const attackTiles = gameState.attackableTiles.filter(tile => (tile.unit && isUnitVisibleToCamp(tile.unit, viewerCamp, gameState)) || isSiegeableCityTile(unit, tile, gameState));
    const chainTiles = (gameState.chainAttackTiles || []).filter(tile =>
        tile.unit ? isUnitVisibleToCamp(tile.unit, viewerCamp, gameState) : isSiegeableCityTile(unit, tile, gameState));
    if (!attackTiles.length && !chainTiles.length) return;
    const hovered = gameState.hoveredTile;
    renderTargetingPreview(ctx, {
        boardClip: { shapes: _getTargetingBoardClipShapes(), cache: true },
        unitTargets: [
            ...attackTiles.map(tile => {
                const entry = _targetEntry(unit.tile, tile, now, gameState.selectionTime);
                return {
                    center: tile.unit ? getUnitVisualPos(tile.unit) : { x: tile.x, y: tile.y },
                    size: UNIT_HUD_OUTER_RADIUS * 1.72 * entry.scale,
                    kind: 'attack',
                    active: tile === hovered,
                    time: now / 1000,
                    phase: tile.q * 0.43 + tile.r * 0.29,
                    color: '#e95b50',
                    alpha: entry.alpha
                };
            }),
            // 连招预演目标：同为红色敌意框，缩小+降透明度示意"移动后可达"
            ...chainTiles.map(tile => {
                const entry = _targetEntry(unit.tile, tile, now, gameState.selectionTime);
                return {
                    center: tile.unit ? getUnitVisualPos(tile.unit) : { x: tile.x, y: tile.y },
                    size: UNIT_HUD_OUTER_RADIUS * 1.52 * entry.scale,
                    kind: 'attack',
                    active: tile === hovered,
                    time: now / 1000,
                    phase: tile.q * 0.43 + tile.r * 0.29,
                    color: onPalaceFloor ? '#ff755e' : '#e95b50',
                    alpha: entry.alpha * (tile === hovered ? 1 : onPalaceFloor ? 0.85 : 0.62)
                };
            })
        ]
    });
}

// ===== 范围涟漪展开 =====================
function drawFogMovementScout(now, viewingCamp) {
    if (!hasActiveFogPresentationHold(gameState, viewingCamp, now)) return;
    const viewingKey = campToKey(viewingCamp);
    for (const tile of gameState.tiles) {
        const unit = tile.unit;
        if (!unit?.movePath || campToKey(unit.camp) !== viewingKey) continue;
        // Only the player's moving counter crosses the fog. Terrain, flags and
        // occupants remain below it until the presentation hold is released.
        drawUnitBadgeAboveFog(unit, gameState);
    }
}

function drawFogSafeMovementPreview(now, viewingCamp) {
    if (gameState.aiActing || !_isHumanTurn() || gameState.cardTargeting) return;
    const unit = gameState.selectedUnit;
    const preview = gameState._fogSafeMovablePreview;
    if (!unit?.canAct || unit.isNewRecruit || preview?.unitId !== unit.id) return;
    const tiles = (preview.tiles || []).filter(tile =>
        getPresentedTileVisibilityState(tile, viewingCamp, gameState, now) !== 'visible');
    if (!tiles.length) return;

    const keys = new Set(tiles.map(targetingTileKey).filter(Boolean));
    ctx.save();
    ctx.fillStyle = '#55d8c6';
    for (const tile of tiles) {
        const reveal = resolveMovementTileReveal(unit.tile, tile, now, gameState.selectionTime);
        if (reveal.alpha <= 0) continue;
        ctx.save();
        ctx.globalAlpha = 0.2 * reveal.alpha;
        hexPath(ctx, tile.x, tile.y, HEX_SIZE * reveal.scale);
        ctx.fill();
        ctx.restore();
    }
    const pulse = (Math.sin(now / 420) + 1) / 2;
    _strokeHexRegionBorder(
        tiles,
        (q, r) => keys.has(`${q},${r}`),
        now,
        pulse,
        {
            color: `rgba(100,235,218,${0.62 + pulse * 0.12})`,
            w: 2.2,
            glow: 'rgba(70,215,195,0.32)',
            blur: 5 + pulse * 2
        },
        { color: 'rgba(225,255,250,0.28)', w: 0.7 }
    );
    ctx.restore();
}

function drawUnitAreaWarning(unit, now) {
    if (!unit._berserkerQixue && !unit.config?.splashPct) return;
    const pending = gameState.pendingChainAttack?.unit === unit ? gameState.pendingChainAttack : null;
    const aim = pending ? pending.targetUnit?.tile || pending.targetTile : gameState.hoveredTile;
    if (!aim || !isTileVisible(aim, unit.camp, gameState)
        || (aim.unit ? !isUnitVisibleToCamp(aim.unit, unit.camp, gameState)
            : !isSiegeableCityTile(unit, aim, gameState))) return;
    const origin = pending ? pending.viaTile : gameState.chainAttackTiles?.includes(aim)
        ? gameState.chainAttackPlans?.get(aim) : gameState.attackableTiles.includes(aim) ? unit.tile : null;
    if (!origin) return;
    drawAreaWarning(ctx, getUnitAttackAreaTiles(gameState, unit, origin, aim), aim, HEX_SIZE, now, settings);
}

function drawRangeApertures(now) {
    if (gameState.aiActing || !_isHumanTurn()) return;

    const deselecting = gameState.deselecting;
    const unit = gameState.selectedUnit;
    if (!deselecting && !gameState.cardTargeting && (!unit?.canAct || unit.isNewRecruit)) return;

    if (gameState.cardTargeting) {
        // 卡牌交互（结构预览/伞兵徽章/防空来源标/溅射范围等）视觉最复杂且低频，
        // 始终由 Canvas 绘制以保证与单机表现逐像素一致。
        drawCardTargetingPreview(now);
        return;
    }

    if (!deselecting && unit?.type === 'carrier' && unit.tile && unit.canAct && !unit.isNewRecruit
        && !gameState.gameOver && !gameState._replayMode && isMechanicEnabled(gameState, 'airCommands')) {
        const viewerCamp = getViewingCamp();
        if (campToKey(unit.camp) === campToKey(viewerCamp)) {
            _drawUnifiedAirViewLayer(now, _getAirViewSession(viewerCamp), {
                friendlyWeight: AIR_TARGETING_FRIENDLY_WEIGHT,
                launcherKey: targetingTileKey(unit.tile),
                launcherIsCarrier: true,
                showCarriers: true
            });
        }
    }

    // Use the common canvas pass even when Pixi owns the unit reticles.
    if (!deselecting && unit.camp === gameState.currentCamp && !gameState.gameOver && !gameState._replayMode)
        drawUnitAreaWarning(unit, now);
    // 选中/悬停热路径（移动范围、攻击目标框、退选淡出）可委托给 Pixi。
    if (_delegateInteractionHints()) return;
    drawUnitActionTargetingPreview(now, deselecting);
}

// ===== 伤害文本（弹跳+强击特效） =====================
// Compact serif lettering and tight dark rims stay legible without the
// large translucent halos multiplying when an entire squad gets a result.
const COMBAT_RESULT_INK = Object.freeze({
    poison:'#8ec760', statusRemoved:'#89cba1', auraGain:'#85c997', statReduced:'#e48775',
    attackReady:'#edba73', concealment:'#8fbfc6', card:'#d7bc85', actAgain:'#efba65',
    continueMoving:'#adc591', specialization:'#e9bb69', construction:'#caba9e', cityDisabled:'#e99378'
});
const combatResultPainter=createCombatResultPainter();

// Numeric feedback intentionally uses the pre-compaction board ink. Keep the
// frequent text labels on the small raster cache; numeric glows are native
// Canvas shadows so their original screen-space softness survives zoom.
const LEGACY_NUMBER_INK=Object.freeze({
    damage: ['#ffffff','#000000',5,18],
    physicalCrit: ['#ff4400','#ff4400',14,24],
    cityDamage: ['#ffc45c','#8a3f0b',10,18],
    cityCrit: ['#ff7a32','#ff3d00',15,24],
    orbital: ['#ffffff','#0b3064',4,17,'#102d58'],
    orbitalCity: ['#ffcf6c','#0b3064',4,17,'#442b20'],
    orbitalCrit: ['#ff6024','#6b2114',6,22,'#5a1a11'],
    orbitalCityCrit: ['#ff8935','#6b2114',6,22,'#5a1a11'],
    magic: ['#e3a2ff','#6923d8',12,24,'#36134d'],
    cityHeal: ['#8fe3b0','#1d5c38',8,18],
    heal: ['#44ff88','#00aa44',8,18],
    shield: ['#76e7ff','#0d5a75',8,18]
});

function drawLegacyResultNumber(label,x,y,style,scale=1) {
    const [fill,shadow,blur,size,outline]=style;
    ctx.save();
    if (scale!==1) {
        ctx.translate(x,y);
        ctx.scale(scale,scale);
        x=0;y=0;
    }
    ctx.textAlign='center';
    ctx.font=`bold ${size}px ${COMBAT_FLOAT_FONT}`;
    ctx.fillStyle=fill;
    ctx.shadowColor=shadow;
    ctx.shadowBlur=blur;
    if (outline) {
        ctx.strokeStyle=outline;
        ctx.lineWidth=2;
        ctx.lineJoin='round';
        ctx.strokeText(label,x,y);
    }
    ctx.fillText(label,x,y);
    ctx.restore();
}
const MORALE_RESULT_INK=[0,1,3].map(level=>({
    label:MORALE_CONFIG[level].name,fill:MORALE_CONFIG[level].color,size:14
}));

function drawCombatResultTexts(now,hidden,boardCamera) {
    const fogged=gameState.skirmishFog;
    const viewer=fogged ? getViewingCamp() : null;
    flushFloatTexts(now,gameState,viewer ? text=>floatTextVisible(text,viewer,now) : null);
    if (hidden) {
        // Pause typography, not the rules, on the cast-title beat.
        for (const group of [gameState.damageTexts,gameState.healTexts,gameState.shieldTexts,gameState.goldTexts])
            for (const text of group || []) text.lastUpdate=now;
        return;
    }
    const {damageTexts,healTexts,shieldTexts}=gameState;
    const pixelScale=getCanvasPixelRatio()*(boardCamera?.view.zoom || 1);
    if (!(damageTexts?.length || healTexts?.length || shieldTexts?.length)) {
        combatResultPainter.prime(MORALE_RESULT_INK,pixelScale,ctx.textBaseline);
        return;
    }
    combatResultPainter.beginFrame(pixelScale);
    ctx.save();
    ctx.shadowColor='transparent';
    ctx.shadowBlur=0;
    if (damageTexts?.length) drawDamageTexts(now,viewer,damageTexts);
    if (healTexts?.length) drawVitalTexts(now,null,healTexts,false);
    if (shieldTexts?.length) drawVitalTexts(now,viewer,shieldTexts,true);
    ctx.restore();
}

function drawDamageTexts(now,viewer,texts) {
    let kept=0, concealmentViewer=viewer;
    for (let index=0;index<texts.length;index++) {
        const text=texts[index];
        text.timeLeft-=now-text.lastUpdate;
        text.lastUpdate=now;
        if (text.timeLeft<=0) continue;
        if (text.subjectUnitId!=null) {
            concealmentViewer ??=getViewingCamp();
            const subject=gameState.tileMap.get(`${text.q},${text.r}`)?.unit;
            if (subject?.id!==text.subjectUnitId || subject._campaignHidden
                || !isUnitVisibleToCamp(subject,concealmentViewer,gameState)) continue;
        }
        if (text.tone==='concealment' || Array.isArray(text.visibleToCampKeys)) {
            concealmentViewer ??=getViewingCamp();
            const key=campToKey(concealmentViewer);
            const unit=gameState.tileMap?.get(`${text.q},${text.r}`)?.unit;
            if (!text.visibleToCampKeys?.includes(key) || unit?.id!==text.concealmentUnitId
                || !canViewConcealment(unit,concealmentViewer,gameState)) continue;
        }
        texts[kept++]=text;
        if ((text.kind==='dodge' || text.kind==='status') && viewer && !floatTextVisible(text,viewer,now)) continue;
        if (text.tone==='orbital') {
            const crit=!!text.isCrit;
            const progress=1-text.timeLeft/orbitalDamageStyle(crit).timeLeft;
            const ink=text.isCityDamage
                ? (crit ? LEGACY_NUMBER_INK.orbitalCityCrit : LEGACY_NUMBER_INK.orbitalCity)
                : (crit ? LEGACY_NUMBER_INK.orbitalCrit : LEGACY_NUMBER_INK.orbital);
            const scale=1+(crit ? .28 : .1)*Math.max(0,1-progress*3);
            ctx.globalAlpha=Math.min(1,(1-progress)*3);
            drawLegacyResultNumber(`-${Math.round(text.value)}`,text.x,text.y-13-progress*(crit ? 24 : 12),ink,scale);
            continue;
        }
        const progress=1-text.timeLeft/900;
        const bounce=Math.sin(progress*Math.PI)*12;
        const isMagic=isMagicDamageFloat(text);
        const isCritical=Boolean(text.isCrit&&!isMagic);
        const x=text.x,y=text.y-30-bounce-(text.kind==='status' ? text.offsetY || 0 : 0);
        ctx.globalAlpha=Math.max(0,Math.min(1,1-progress*.6));
        if (text.text) {
            const fill=text.tone==='converted' ? getFlagColors(text.factionColor).light
                : text.tone==='morale' ? MORALE_CONFIG[text.moraleLevel]?.color || '#a0a8b0'
                : COMBAT_RESULT_INK[text.tone] || (text.kind==='dodge' ? '#b6d3d8' : text.color || '#92c8e6');
            // Keep the existing compact word treatment unchanged.
            const scale=isCritical ? 1+Math.max(0,1-progress)*.16 : 1;
            combatResultPainter.draw(ctx,text.text,x,y,fill,14,undefined,scale);
        } else {
            const ink=text.isCityHeal ? LEGACY_NUMBER_INK.cityHeal
                : isMagic ? LEGACY_NUMBER_INK.magic
                : text.isCityDamage ? (isCritical ? LEGACY_NUMBER_INK.cityCrit : LEGACY_NUMBER_INK.cityDamage)
                : isCritical ? LEGACY_NUMBER_INK.physicalCrit : LEGACY_NUMBER_INK.damage;
            const scale=isMagic||isCritical ? 1+(1-progress)*.5 : 1;
            drawLegacyResultNumber(`${text.isCityHeal?'+':'-'}${Math.round(text.value)}`,x,y,ink,scale);
        }
    }
    texts.length=kept;
}

function floatTextVisible(text,viewer,now) {
    return !Number.isFinite(text.q) || !Number.isFinite(text.r)
        || getPresentedTileVisibilityState(text,viewer,gameState,now)==='visible';
}

// Stable in-place compaction removes expired labels without a copy every frame.
function drawVitalTexts(now,viewer,texts,shield) {
    let kept=0;
    for (let index=0;index<texts.length;index++) {
        const text=texts[index];
        text.timeLeft-=now-text.lastUpdate;
        text.lastUpdate=now;
        if (text.timeLeft<=0) continue;
        texts[kept++]=text;
        if (viewer && !floatTextVisible(text,viewer,now)) continue;
        const progress=1-text.timeLeft/1000;
        const x=text.x,y=text.y-30-progress*20-(text.offsetY || 0);
        ctx.globalAlpha=Math.max(0,Math.min(1,1-progress));
        if (!shield) drawLegacyResultNumber(`+${Math.round(text.value)}`,x,y,LEGACY_NUMBER_INK.heal);
        else if (text.text) combatResultPainter.draw(ctx,text.text,x,y,text.tone==='muted' ? '#a7afb9' : '#82bfdf',14);
        else drawLegacyResultNumber(`${text.sign || '-'}${Math.round(text.value)}`,x,y,LEGACY_NUMBER_INK.shield);
    }
    texts.length=kept;
}

// ===== 资金浮动文本 =====================
function drawGoldTexts(now) {
    gameState.goldTexts = gameState.goldTexts.filter(text => {
        text.timeLeft -= now - text.lastUpdate;
        text.lastUpdate = now;
        if (text.timeLeft <= 0) return false;
        if (text._duration === undefined) text._duration = text.timeLeft;

        const progress = 1 - text.timeLeft / text._duration;
        const floatUp = progress * 15;
        const alpha = Math.max(0, 1 - progress);

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.textAlign = 'center';
        ctx.font = `bold 17px ${COMBAT_FLOAT_FONT}`;
        ctx.shadowColor = text.shadowColor || '#aa8800';
        ctx.shadowBlur = 6;
        ctx.fillStyle = text.color;
        ctx.fillText(`${text.prefix}$${Math.round(text.value)}`, text.x, text.y - 25 - floatUp);
        ctx.restore();
        return true;
    });
}

// ===== 对策卡手牌（独立 Canvas，横向叠放，hover 抽出 + 抽牌堆动画） =====================
let _slideTargets = [];   // per-card target: 0=collapsed, 1=slid out
let _slideCurrent = [];   // per-card current visual
const SLIDE_SPEED = 0.12; // lerp speed per frame (~60fps → completes in ~400ms)

// draw pile state
let _drawPileArmed = false;
let _fuelBtnRect = null; // E4: 燃料购买按钮区域 { x, y, w, h, canBuy }
let _displayFuel = 0;    // E4: 燃料数字平滑过渡显示值
let _drawPileArmTime = 0;
const DRAW_ARM_TIMEOUT = 3000;
let _flyingCard = null;
let _prevHandLen = 0;
let _shiftOffset = 0;  // lerps to 0: negative when card added, positive when removed
let _lastTurnCounter = -1;  // guard: detect turn change to reset draw pile UI

function _getMyCampForUI() {
    if (gameState._replayMode) {
        if (gameState.campaignMode) return getViewingCamp();
        if (gameState.skirmishFog && gameState._replayViewCampKey && gameState._replayViewCampKey !== 'neutral') {
            return getViewingCamp();
        }
        return campToKey(gameState.currentCamp) !== 'neutral' ? gameState.currentCamp : null;
    }
    if (gameState.campaignMode) return getViewingCamp();
    if (isNetworkGame()) return getRoleCamp(gameState, getMyRole());
    if (gameState.gameMode === 'pve') return Object.values(gameState.factions || {}).find(faction => faction.controller === 'human') || gameState.currentCamp;
    return gameState.currentCamp;
}

export function setCardHoveredIndex(idx) {
    // set all targets: 1 for the hovered card, 0 for others
    for (let i = 0; i < _slideTargets.length; i++) {
        _slideTargets[i] = (i === idx) ? 1 : 0;
    }
}

function armDrawPile() { _drawPileArmed = true; _drawPileArmTime = performance.now(); }
function disarmDrawPile() { _drawPileArmed = false; }
export function triggerFlyingCard(cardId, sx, sy, ex, ey) {
    _flyingCard = { cardId, startX: sx, startY: sy, endX: ex, endY: ey, t0: performance.now(), dur: 400 };
}

function getCardSlideCurrent(i) {
    return _slideCurrent[i] || 0;
}

function _ease(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }

const _pokerCardSprites = new Map();
document.fonts?.addEventListener('loadingdone', () => _pokerCardSprites.clear());

function _drawPokerCard(cctx, cx, cy, cardW, cardH, cfg, opts = {}) {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const { disabled, isTargeting, isDeploy, alreadyDeployed, isHovered, alpha, isCopyCard, commanderId, goldCost } = opts;
    const portrait = isDeploy && commanderId ? getPortrait(commanderId) : null;
    const key = JSON.stringify([cardW, cardH, cfg.name, cfg.icon, disabled, isTargeting, isDeploy,
        alreadyDeployed, isHovered, isCopyCard, commanderId, goldCost]);
    let cached = _pokerCardSprites.get(key);
    const padding = 18;
    const width = cardW + padding * 2;
    const height = cardH + padding * 2;
    if (!cached || cached.ratio !== ratio || cached.portrait !== portrait) {
        const canvas = document.createElement('canvas');
        resizeCanvasBackingStore(canvas, width, height, ratio);
        const target = canvas.getContext('2d');
        target.setTransform(canvas.width / width, 0, 0, canvas.height / height, canvas.width / 2, canvas.height / 2);
        _paintPokerCard(target, cardW, cardH, cfg, opts, portrait);
        if (_pokerCardSprites.size >= 48) _pokerCardSprites.delete(_pokerCardSprites.keys().next().value);
        cached = { canvas, ratio, portrait };
        _pokerCardSprites.set(key, cached);
    }
    cctx.save();
    if (alpha !== undefined) cctx.globalAlpha = alpha;
    cctx.drawImage(cached.canvas, cx - width / 2, cy - height / 2, width, height);
    cctx.restore();
}

function _paintPokerCard(cctx, cardW, cardH, cfg, opts, deployPortrait) {
    const { disabled, isTargeting, isDeploy, alreadyDeployed, isHovered, isCopyCard } = opts;

    cctx.shadowColor = 'rgba(0,0,0,0.5)';
    cctx.shadowBlur = isHovered ? 10 : 6;
    cctx.shadowOffsetX = 2; cctx.shadowOffsetY = 3;

    cctx.fillStyle = disabled ? 'rgba(30,25,20,0.7)' : (isDeploy ? '#1a1208' : '#14100a');
    cctx.strokeStyle = isTargeting ? '#ff5555' : (isDeploy ? '#e0b840' : (isHovered ? '#d0a030' : '#b09050'));
    cctx.lineWidth = isTargeting ? 3 : 2;
    cctx.beginPath();
    cctx.roundRect(-cardW / 2, -cardH / 2, cardW, cardH, 10);
    cctx.fill();

    cctx.shadowColor = 'transparent'; cctx.shadowBlur = 0; cctx.shadowOffsetX = 0; cctx.shadowOffsetY = 0;
    cctx.strokeStyle = isTargeting ? '#ff5555' : (isDeploy ? '#c09830' : '#8a6a38');
    cctx.lineWidth = 1;
    cctx.beginPath();
    cctx.roundRect(-cardW / 2 + 5, -cardH / 2 + 5, cardW - 10, cardH - 10, 6);
    cctx.stroke();

    cctx.strokeStyle = isTargeting ? '#ff5555' : (isDeploy ? '#e0b840' : (isHovered ? '#d0a030' : '#b09050'));
    cctx.lineWidth = isTargeting ? 3 : 2;
    cctx.beginPath();
    cctx.roundRect(-cardW / 2, -cardH / 2, cardW, cardH, 10);
    cctx.stroke();

    if (deployPortrait) {
        // 圆形将领头像替代 emoji 图标
        cctx.save();
        cctx.imageSmoothingQuality = 'high';
        cctx.beginPath();
        cctx.arc(0, -14, 26, 0, Math.PI * 2);
        cctx.clip();
        // 裁切原图顶部正方形区域（头部聚焦），等比缩放
        const iw = deployPortrait.naturalWidth;
        const ih = deployPortrait.naturalHeight;
        const cropSize = ih * 0.40;
        const sx = (iw - cropSize) / 2;
        const sy = ih * 0.03;
        cctx.drawImage(deployPortrait, sx, sy, cropSize, cropSize, -26, -40, 52, 52);
        cctx.restore();
        // 圆形金色边框
        cctx.strokeStyle = disabled ? '#666' : '#e0b840';
        cctx.lineWidth = 2;
        cctx.beginPath();
        cctx.arc(0, -14, 26, 0, Math.PI * 2);
        cctx.stroke();
    } else {
        cctx.fillStyle = disabled ? '#666' : '#ffd700';
        cctx.font = '36px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
        cctx.textAlign = 'center'; cctx.textBaseline = 'middle';
        cctx.fillText(cfg.icon, 0, -12);
    }

    cctx.fillStyle = disabled ? '#777' : '#eee';
    cctx.font = 'bold 13px "Noto Serif SC", "Noto Serif CJK SC", serif';
    cctx.textAlign = 'center'; cctx.textBaseline = 'middle';
    cctx.fillText(cfg.name, 0, 28);

    if (isDeploy && alreadyDeployed) {
        cctx.fillStyle = '#ffd700';
        cctx.font = 'bold 16px "Noto Serif SC", "Noto Serif CJK SC", serif';
        cctx.fillText('✓', 0, 48);
    }
    if (isCopyCard) {
        cctx.fillStyle = '#ffd700';
        cctx.font = 'bold 10px "Noto Serif SC", "Noto Serif CJK SC", serif';
        cctx.textAlign = 'right'; cctx.textBaseline = 'top';
        cctx.fillText('副本', cardW / 2 - 4, -cardH / 2 + 4);
        cctx.textAlign = 'center'; cctx.textBaseline = 'middle';
    } else if (opts.goldCost) {
        cctx.fillStyle = '#ffd700';
        cctx.font = 'bold 11px "Noto Serif SC", "Noto Serif CJK SC", sans-serif';
        cctx.textAlign = 'right'; cctx.textBaseline = 'top';
        cctx.fillText('$' + opts.goldCost, cardW / 2 - 4, -cardH / 2 + 4);
        cctx.textAlign = 'center'; cctx.textBaseline = 'middle';
    }
}

function _resolveDeployMeta(cardEntry, campKey) {
    const primaryKey = campKey === 'player1' ? 'commanderP1' : campKey === 'player2' ? 'commanderP2' : 'commanderP3';
    const deployCmdId = (typeof cardEntry === 'object' ? cardEntry.commanderId : null) || gameState[primaryKey];
    const deployedKey = deployCmdId && gameState[`${primaryKey}Secondary`] === deployCmdId
        ? `${primaryKey}SecondaryDeployed`
        : `${primaryKey}Deployed`;
    return {
        deployCmdId,
        alreadyDeployed: Boolean(gameState[deployedKey])
    };
}

function _drawObserverHands(cctx, W, H, now) {
    const campKeys = (gameState.turnOrder || ['player1', 'player2'])
        .filter(k => k !== 'neutral' && gameState.factions?.[k]?.active !== false);
    if (campKeys.length === 0) return;

    const cardW = 90, cardH = 130;
    const topPad = 8, bottomPad = 8, rowGap = 10, labelH = 20;
    const rowBudget = Math.floor((H - topPad - bottomPad - rowGap * (campKeys.length - 1)) / campKeys.length);
    const availCardH = Math.max(54, rowBudget - labelH - 4);
    const cardScale = Math.min(1, availCardH / cardH);
    const scaledW = cardW * cardScale;
    const scaledH = cardH * cardScale;
    const currentKey = campToKey(gameState.currentCamp);

    for (let rIdx = 0; rIdx < campKeys.length; rIdx++) {
        const ck = campKeys[rIdx];
        const faction = gameState.factions?.[ck];
        const hand = (gameState.playerHands?.[ck] || [])
            .filter((entry,index)=>!getOrbitalCardGrantPose(gameState,ck,index,entry,now)?.hidden);
        const rowY = topPad + rIdx * (rowBudget + rowGap);
        const flagColor = getFlagColors(faction?.colorId || faction?.color)?.main || '#d4af37';
        const isActing = currentKey === ck;

        // 阵营抬头行
        cctx.save();
        cctx.fillStyle = isActing ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.03)';
        cctx.strokeStyle = isActing ? flagColor : 'rgba(255,255,255,0.1)';
        cctx.lineWidth = isActing ? 1.4 : 1;
        cctx.beginPath();
        cctx.roundRect(6, rowY, W - 12, rowBudget, 8);
        cctx.fill();
        cctx.stroke();

        // 阵营色点 + 名称
        cctx.fillStyle = flagColor;
        cctx.beginPath();
        cctx.arc(17, rowY + labelH / 2 + 1, 4.5, 0, Math.PI * 2);
        cctx.fill();

        cctx.fillStyle = isActing ? '#f8e7bc' : 'rgba(235, 228, 214, 0.85)';
        cctx.font = 'bold 12px "Microsoft YaHei", sans-serif';
        cctx.textAlign = 'left';
        cctx.textBaseline = 'middle';
        cctx.fillText(faction?.name || ck, 26, rowY + labelH / 2 + 1);

        cctx.textAlign = 'right';
        cctx.font = '11px "Microsoft YaHei", sans-serif';
        cctx.fillStyle = isActing ? '#f5cf72' : 'rgba(200, 195, 185, 0.55)';
        cctx.fillText(isActing ? `行动中 · ${hand.length}张` : `${hand.length}张`, W - 14, rowY + labelH / 2 + 1);
        cctx.restore();

        const cardsTop = rowY + labelH + Math.max(2, Math.floor((rowBudget - labelH - scaledH) / 2));
        if (hand.length === 0) {
            cctx.save();
            cctx.fillStyle = 'rgba(215, 210, 200, 0.35)';
            cctx.font = '12px "Microsoft YaHei", sans-serif';
            cctx.textAlign = 'center';
            cctx.textBaseline = 'middle';
            cctx.fillText('暂无手牌', W / 2, cardsTop + scaledH / 2);
            cctx.restore();
            continue;
        }

        const n = hand.length;
        const maxSpan = Math.max(0, W - 24 - scaledW);
        const stepX = n <= 1 ? 0 : Math.min(72 * cardScale, maxSpan / (n - 1));
        const startX = 12 + scaledW / 2;
        const cy = cardsTop + scaledH / 2;

        for (let i = 0; i < n; i++) {
            const cardEntry = hand[i];
            const cardId = typeof cardEntry === 'object' ? cardEntry.id : cardEntry;
            const isCopyCard = typeof cardEntry === 'object' && cardEntry._copy;
            let cfg = TACTICAL_CARD_CONFIG[cardId] || COLONEL_CARDS[cardId];
            if (!cfg) continue;
            const isDeploy = cardId === 'commanderDeploy';
            let deployCmdId = null;
            let alreadyDeployed = false;
            if (isDeploy) {
                const meta = _resolveDeployMeta(cardEntry, ck);
                deployCmdId = meta.deployCmdId;
                alreadyDeployed = meta.alreadyDeployed;
                const cmdCfg = COMMANDER_CONFIG[deployCmdId];
                if (cmdCfg) cfg = { ...cfg, name: cmdCfg.name };
            }
            const isColCard = !!COLONEL_CARDS[cardId];
            const cx = startX + (n - 1 - i) * stepX;
            cctx.save();
            cctx.translate(cx, cy);
            cctx.scale(cardScale, cardScale);
            _drawPokerCard(cctx, 0, 0, cardW, cardH, cfg, {
                disabled: isDeploy && alreadyDeployed,
                isTargeting: false,
                isDeploy,
                alreadyDeployed,
                isHovered: false,
                commanderId: deployCmdId,
                isCopyCard,
                goldCost: isColCard ? (COLONEL_CARD_GOLD[cardId] || 0) : 0
            });
            cctx.restore();
        }
    }
}

export function drawCardCanvas(now) {
    if (!cardCanvas || !cardCtx) return;
    if (gameState.campaignMode && !isMechanicEnabled(gameState, 'tacticalCards')) { cardCanvas.style.display = 'none'; return; }
    if (gameState.commanderPhase !== 'done' || gameState.gameOver) { cardCanvas.style.display = 'none'; return; }

    const isMultiHandObserver = Boolean(
        gameState._replayMode
        && !gameState.campaignMode
        && (!gameState.skirmishFog || !gameState._replayViewCampKey || gameState._replayViewCampKey === 'neutral')
    );

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = cardCanvas.clientWidth || 360;
    const cssH = cardCanvas.clientHeight || 620;
    resizeCanvasBackingStore(cardCanvas, cssW, cssH, dpr);
    const cctx = cardCtx;
    cctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cctx.clearRect(0, 0, cssW, cssH);
    const W = cssW, H = cssH;

    if (isMultiHandObserver) {
        cardCanvas.style.display = 'block';
        _drawObserverHands(cctx, W, H, now);
        return;
    }

    const myCamp = _getMyCampForUI();
    if (!myCamp) { cardCanvas.style.display = 'none'; return; }

    const campKey = campToKey(myCamp);
    const hand = gameState.playerHands[campKey] || [];
    const isNeutralTurn = campToKey(gameState.currentCamp) === 'neutral' && !isNetworkGame();

    // ---- per-card slide animation (lerp toward target each frame) ----
    const n = hand.length;
    while (_slideTargets.length < n) { _slideTargets.push(0); _slideCurrent.push(0); }
    while (_slideTargets.length > n) { _slideTargets.pop(); _slideCurrent.pop(); }
    for (let i = 0; i < n; i++) {
        // 选中的目标手牌锁定在抽出状态
        if (gameState.cardTargeting && gameState.cardTargeting.cardId === hand[i]) {
            _slideTargets[i] = 1;
            _slideCurrent[i] = 1;
            continue;
        }
        _slideCurrent[i] += (_slideTargets[i] - _slideCurrent[i]) * SLIDE_SPEED;
        if (Math.abs(_slideCurrent[i] - _slideTargets[i]) < 0.001) _slideCurrent[i] = _slideTargets[i];
    }

    // ---- draw pile auto-disarm ----
    if (_drawPileArmed && now - _drawPileArmTime > DRAW_ARM_TIMEOUT) {
        _drawPileArmed = false;
    }
    cardCanvas.style.display = 'block';

    // guard: reset draw pile state on turn change to prevent stale UI
    if (gameState.turnCounter !== _lastTurnCounter) {
        _lastTurnCounter = gameState.turnCounter;
        _drawPileArmed = false;
    }

    const cardW = 90, cardH = 130, peekW = 72;
    const liftAmount = 25; // how far hovered card rises upward

    const isMyTurn = gameState.campaignMode
        ? (campToKey(gameState.currentCamp) === campKey && gameState.factions?.[campKey]?.controller === 'human')
        : isNetworkGame()
            ? (campToKey(gameState.currentCamp) === campToKey(getRoleCamp(gameState, getMyRole())))
            : (gameState.gameMode === 'pve'
                ? (campToKey(gameState.currentCamp) === campKey && !isNeutralTurn)
                : (gameState.currentCamp === myCamp && !isNeutralTurn));
    const currentDrawCost = getHistoricalCost(getIrisDrawBaseCost(CARD_SYSTEM_CONFIG.drawCost * (1 + (gameState.playerDrawsThisTurn[campKey] || 0)), gameState, myCamp), gameState, myCamp);
    const canDraw = isMyTurn && !gameState.cardTargeting
        && hand.length < CARD_SYSTEM_CONFIG.maxHandSize
        && gameState.playerDrawsThisTurn[campKey] < CARD_SYSTEM_CONFIG.maxDrawsPerTurn
        && gameState.playerGold[campKey] >= currentDrawCost;

    // ---- draw pile (top-right, same size/style as hand cards) ----
    const pileW = cardW, pileH = cardH, pileX = W - pileW - 8, pileY = 8;
    const pileCount = gameState.cardDrawPile.length;
    const pileActive = (isMyTurn || isNeutralTurn) && canDraw && !gameState.cardTargeting;
    // 上校与其他将领一样使用标准对策牌（initCardDeck）；专属空军卡为金币门控、单独结算。
    const pileDepth = Math.min(pileCount, 5);
    const isArmed = _drawPileArmed && pileActive;
    // Blink factor: pulses 0→1 when active (gold充足+己方回合) and not yet armed
    const blinkT = (pileActive && !isArmed) ? 0.5 + 0.5 * Math.sin(now * 0.006) : 0;

    for (let d = pileDepth - 1; d >= 0; d--) {
        const ox = pileX - d * 2, oy = pileY + d * 2;

        let fillCol, borderCol, innerCol, crossCol;
        if (isArmed) {
            fillCol = '#14100a';
            borderCol = '#ffd700';
            innerCol = '#ffd700';
            crossCol = '#ffd70066';
        } else if (pileActive) {
            fillCol = '#14100a';
            borderCol = _lerpColor('#b09050', '#ffd700', blinkT);
            innerCol = _lerpColor('#8a6a38', '#ffd700', blinkT);
            crossCol = _lerpColor('#8a6a3833', '#ffd70066', blinkT);
        } else {
            // 不可用状态使用旧可用样式
            fillCol = '#14100a';
            borderCol = '#b09050';
            innerCol = '#8a6a38';
            crossCol = '#8a6a3833';
        }

        cctx.fillStyle = fillCol;
        cctx.strokeStyle = borderCol;
        cctx.lineWidth = isArmed ? 2.5 : 2;
        cctx.beginPath();
        cctx.roundRect(ox, oy, pileW, pileH, 10);
        cctx.fill();
        cctx.stroke();
        if (d === 0) {
            cctx.strokeStyle = innerCol;
            cctx.lineWidth = 1;
            cctx.beginPath();
            cctx.roundRect(ox + 5, oy + 5, pileW - 10, pileH - 10, 6);
            cctx.stroke();
            // price on card back
            const cxP = ox + pileW / 2, cyP = oy + pileH / 2;
            cctx.fillStyle = pileActive ? '#ffd700' : '#8a6a38';
            cctx.font = 'bold 18px "Noto Serif SC", "Noto Serif CJK SC", serif';
            cctx.textAlign = 'center';
            cctx.textBaseline = 'middle';
            cctx.shadowColor = pileActive ? 'rgba(255,215,0,0.6)' : 'rgba(0,0,0,0)';
            cctx.shadowBlur = pileActive ? 8 : 0;
            cctx.fillText(`$${currentDrawCost}`, cxP, cyP);
            cctx.shadowBlur = 0;
        }
    }

    // guard: when draw pile is empty, render a faint placeholder outline so the area is never invisible
    if (pileCount === 0) {
        cctx.save();
        cctx.strokeStyle = 'rgba(68,68,68,0.35)';
        cctx.lineWidth = 1;
        cctx.setLineDash([3, 5]);
        cctx.beginPath();
        cctx.roundRect(pileX, pileY, pileW, pileH, 10);
        cctx.stroke();
        cctx.setLineDash([]);
        cctx.restore();
    }

    // E4 空军上校：空军卡改金币消耗，右上角不再有燃料购买按钮（抽牌堆亦已在上方对上校跳过）
    _fuelBtnRect = null;

    if (n === 0) return;

    const usesUsed = gameState.playerUsesThisTurn[campKey] || 0;
    const canUse = usesUsed < CARD_SYSTEM_CONFIG.maxUsesPerTurn && !gameState.cardTargeting && !isNeutralTurn;

    const cxBase = 8; // left-aligned stack
    const cyBase = H - 120;

    // smooth shift when hand size changes
    if (n > _prevHandLen) {
        _shiftOffset = -peekW; // existing cards start at old positions, lerp right
    } else if (n < _prevHandLen) {
        _shiftOffset = peekW;  // existing cards start too far right, lerp left
    }
    _prevHandLen = n;
    if (Math.abs(_shiftOffset) > 0.5) {
        _shiftOffset += (0 - _shiftOffset) * 0.12;
        if (Math.abs(_shiftOffset) < 0.5) _shiftOffset = 0;
    }

    let targetCardData = null; // 选中目标的手牌，最后渲染（顶层）

    for (let i = 0; i < n; i++) {
        const cardEntry = hand[i];
        const grantPose=getOrbitalCardGrantPose(gameState,campKey,i,cardEntry,now);
        if(grantPose?.hidden)continue;
        const cardId = typeof cardEntry === 'object' ? cardEntry.id : cardEntry;
        const isCopyCard = typeof cardEntry === 'object' && cardEntry._copy;
        if (_flyingCard && i === n - 1 && cardId === _flyingCard.cardId) continue;
        let cfg = TACTICAL_CARD_CONFIG[cardId] || COLONEL_CARDS[cardId];
        if (!cfg) continue;
        // 部署将领显示所选将领名 + 头像
        let deployCmdId = null;
        if (cardId === 'commanderDeploy') {
            const primaryKey = campToKey(myCamp) === 'player1' ? 'commanderP1' : campToKey(myCamp) === 'player2' ? 'commanderP2' : 'commanderP3';
            deployCmdId = typeof cardEntry === 'object' ? cardEntry.commanderId : null;
            deployCmdId ||= gameState[primaryKey];
            const cmdCfg = COMMANDER_CONFIG[deployCmdId];
            if (cmdCfg) cfg = { ...cfg, name: cmdCfg.name };
        }
        const baseX = cxBase + (n - 1 - i) * peekW + _shiftOffset;
        const lift = (_slideCurrent[i] || 0) * liftAmount;
        const x = baseX + cardW / 2;
        const y = cyBase - lift + cardH / 2;

        const isTargeting = gameState.cardTargeting && gameState.cardTargeting.cardId === cardId
            && (gameState.cardTargeting.handIndex == null || gameState.cardTargeting.handIndex === i);
        const isDeploy = cardId === 'commanderDeploy';
        const primaryKey = campToKey(myCamp) === 'player1' ? 'commanderP1' : campToKey(myCamp) === 'player2' ? 'commanderP2' : 'commanderP3';
        const deployedKey = deployCmdId && gameState[`${primaryKey}Secondary`] === deployCmdId
            ? `${primaryKey}SecondaryDeployed`
            : `${primaryKey}Deployed`;
        const alreadyDeployed = isDeploy && gameState[deployedKey];
        const isHovered = _slideCurrent[i] > 0.3;
        const isColCard = !!COLONEL_CARDS[cardId];
        const drawOpts = { disabled: false, isTargeting: false, isDeploy, alreadyDeployed, isHovered, commanderId: deployCmdId, isCopyCard, goldCost: isColCard ? (COLONEL_CARD_GOLD[cardId] || 0) : 0 };

        if (isTargeting) {
            targetCardData = { x, y, cfg, drawOpts: { ...drawOpts, isTargeting: true } };
            continue;
        }

        // E4 上校空军卡：金币不足时禁用
        const goldCost = COLONEL_CARD_GOLD[cardId] || 0;
        const hasGold = !isColCard || (gameState.playerGold?.[campKey] || 0) >= goldCost;
        const disabled = gameState._replayMode
            ? (isDeploy && alreadyDeployed)
            : (!canUse || (isDeploy && alreadyDeployed) || (isColCard && !hasGold));
        drawOpts.disabled = disabled;
        _drawPokerCard(cctx, x, y, cardW, cardH, cfg, drawOpts);
        if (grantPose?.glow>0) {
            cctx.save();cctx.globalAlpha=grantPose.glow;
            cctx.lineWidth=2;cctx.strokeStyle='#9aeaff';cctx.shadowBlur=11;cctx.shadowColor='#528aff';
            cctx.beginPath();cctx.roundRect(x-cardW/2+1,y-cardH/2+1,cardW-2,cardH-2,8);cctx.stroke();cctx.restore();
        }
    }

    // 顶层渲染选中的目标卡片
    if (targetCardData) {
        const { x, y, cfg, drawOpts } = targetCardData;
        _drawPokerCard(cctx, x, y, cardW, cardH, cfg, drawOpts);
    }

    // ---- flying card animation ----
    if (_flyingCard) {
        const fc = _flyingCard;
        const elapsed = now - fc.t0;
        const t = Math.min(1, elapsed / fc.dur);
        if (t >= 1) { _flyingCard = null; }
        else {
            const eased = _ease(t);
            const fx = fc.startX + (fc.endX - fc.startX) * eased;
            const fy = fc.startY + (fc.endY - fc.startY) * eased;
            const cfg = TACTICAL_CARD_CONFIG[fc.cardId];
            if (cfg) {
                cctx.save();
                cctx.globalAlpha = 1 - t * 0.2;
                _drawPokerCard(cctx, fx, fy, cardW, cardH, cfg, {});
                cctx.restore();
            }
        }
    }
}

// ===== 烧牌动画 =====================
function drawCardUseAnimation(now) {
    const cardW = 90, cardH = 130;
    for (let i = cardUseEffects.length - 1; i >= 0; i--) {
        const fx = cardUseEffects[i];
        const elapsed = now - fx.startTime;
        if (elapsed > fx.duration) { cardUseEffects.splice(i, 1); continue; }

        const entEnd = fx.phaseDuration;
        const pauseEnd = entEnd + (fx.pauseDuration || 500);
        const burnStart = pauseEnd;
        const burnDur = fx.duration - burnStart;
        const phase = elapsed < entEnd ? 0 : (elapsed < burnStart ? 1 : 2);
        const phaseT = phase === 0 ? Math.min(1, elapsed / entEnd) : (phase === 2 ? Math.min(1, (elapsed - burnStart) / burnDur) : 0);
        const easedEntrance = _ease(phaseT);

        let cx, cy, scale;
        if (phase === 0) {
            if (fx.isLocal) {
                cx = fx.fromX + (fx.x - fx.fromX) * easedEntrance;
                cy = fx.fromY + (fx.y - fx.fromY) * easedEntrance;
                scale = 0.4 + easedEntrance * 0.9;
            } else {
                cx = fx.x; cy = fx.y;
                scale = easedEntrance * 1.3;
            }
        } else {
            cx = fx.x; cy = fx.y; scale = 1.3;
        }

        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(scale, scale);

        const isDeploy = fx.cardId === 'commanderDeploy';
        ctx.shadowColor = 'rgba(0,0,0,0.5)';
        ctx.shadowBlur = phase === 2 ? 6 : 8;
        ctx.shadowOffsetX = 2; ctx.shadowOffsetY = 3;

        if (phase !== 2) {
            // Phase 0 (entrance) + Phase 1 (pause): intact card
            // Entrance phase: card intact
            ctx.fillStyle = isDeploy ? '#1a1208' : '#14100a';
            ctx.beginPath();
            ctx.roundRect(-cardW / 2, -cardH / 2, cardW, cardH, 10);
            ctx.fill();

            ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 0;
            ctx.strokeStyle = isDeploy ? '#c09830' : '#8a6a38';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.roundRect(-cardW / 2 + 5, -cardH / 2 + 5, cardW - 10, cardH - 10, 6);
            ctx.stroke();

            ctx.strokeStyle = '#ffd700';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.roundRect(-cardW / 2, -cardH / 2, cardW, cardH, 10);
            ctx.stroke();

            ctx.fillStyle = '#ffd700';
            ctx.font = '36px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
            ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.fillText(fx.icon, 0, -12);

            ctx.fillStyle = '#eee';
            ctx.font = 'bold 13px "Noto Serif SC", "Noto Serif CJK SC", serif';
            ctx.fillText(fx.name, 0, 28);
        } else {
            // Phase 2: fire at bottom, burns upward (faster)
            const burnT = (elapsed - burnStart) / burnDur;
            const baseBurnLine = cardH / 2 - burnT * cardH * 1.05; // moves topward from bottom

            // --- irregular burn line: add per-x noise ---
            const burnNoise = new Array(Math.ceil(cardW) + 2);
            for (let bx = 0; bx < burnNoise.length; bx++) {
                const n1 = Math.sin(bx * 0.35 + burnT * 9) * 5;
                const n2 = Math.sin(bx * 0.7 + burnT * 13) * 3;
                const n3 = Math.sin(bx * 0.15 + burnT * 5) * 8;
                burnNoise[bx] = baseBurnLine + n1 + n2 + n3;
            }

            // --- clamp burn line so it never rises above card top ---
            const effectiveTop = -cardH / 2;
            for (let bx = 0; bx < burnNoise.length; bx++) {
                burnNoise[bx] = Math.max(effectiveTop - 2, burnNoise[bx]);
            }

            // --- ambient glow behind burn area ---
            const glowAlpha = 0.15 + burnT * 0.1;
            const glowGrad = ctx.createRadialGradient(0, baseBurnLine + 10, 2, 0, baseBurnLine + 10, cardH * 0.6);
            glowGrad.addColorStop(0, `rgba(255,160,20,${glowAlpha})`);
            glowGrad.addColorStop(0.4, `rgba(255,60,10,${glowAlpha * 0.6})`);
            glowGrad.addColorStop(1, 'rgba(255,30,0,0)');
            ctx.fillStyle = glowGrad;
            ctx.fillRect(-cardW / 2 - 10, -cardH / 2 - 10, cardW + 20, cardH + 20);

            // --- card below burn line is visible; above = gone ---
            ctx.save();
            ctx.beginPath();
            // Clip to the min burn line across all x
            const minBurn = Math.min(...burnNoise);
            ctx.rect(-cardW / 2 - 1, -cardH / 2 - 1, cardW + 2, minBurn - (-cardH / 2) + 1);
            ctx.clip();

            // card body (only visible portion remains above burn line)
            ctx.fillStyle = isDeploy ? '#1a1208' : '#14100a';
            ctx.beginPath();
            ctx.roundRect(-cardW / 2, -cardH / 2, cardW, cardH, 10);
            ctx.fill();

            // inner border
            ctx.strokeStyle = isDeploy ? '#c09830' : '#8a6a38';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.roundRect(-cardW / 2 + 5, -cardH / 2 + 5, cardW - 10, cardH - 10, 6);
            ctx.stroke();

            // outer border
            ctx.strokeStyle = isDeploy ? '#e0b840' : '#b09050';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.roundRect(-cardW / 2, -cardH / 2, cardW, cardH, 10);
            ctx.stroke();

            // icon + name
            ctx.fillStyle = '#ffd700';
            ctx.font = '36px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
            ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.fillText(fx.icon, 0, -12);

            ctx.fillStyle = '#eee';
            ctx.font = 'bold 13px "Noto Serif SC", "Noto Serif CJK SC", serif';
            ctx.fillText(fx.name, 0, 28);

            ctx.restore();

            // --- paper charring: darken/brown just below burn line ---
            const charH = 10 + burnT * 8;
            for (let bx = 1; bx < burnNoise.length - 1; bx++) {
                const bl = burnNoise[bx];
                if (bl <= effectiveTop) continue;
                const prevBl = burnNoise[bx - 1];
                const nextBl = burnNoise[bx + 1];
                const localBl = (prevBl + bl + nextBl) / 3;
                const charGrad = ctx.createLinearGradient(0, localBl - charH, 0, localBl + 2);
                charGrad.addColorStop(0, 'rgba(60,20,5,0)');
                charGrad.addColorStop(0.5, `rgba(35,12,2,${0.5 + burnT * 0.3})`);
                charGrad.addColorStop(1, 'rgba(255,100,20,0.15)');
                ctx.fillStyle = charGrad;
                ctx.fillRect(-cardW / 2 + bx - 1, localBl - charH, 2, charH + 2);
            }

            // --- edge glow on card below burn line ---
            for (let bx = 1; bx < burnNoise.length - 1; bx++) {
                const bl = burnNoise[bx];
                if (bl <= effectiveTop) continue;
                const edgeGlow = ctx.createRadialGradient(0, bl, 1, 0, bl, 8);
                edgeGlow.addColorStop(0, `rgba(255,200,50,${(0.4 + burnT * 0.2) * (0.8 + 0.2 * Math.sin(bx * 2.3 + burnT * 15))})`);
                edgeGlow.addColorStop(0.5, `rgba(255,80,10,${(0.25 + burnT * 0.15) * (0.7 + 0.3 * Math.sin(bx * 1.7 + burnT * 11))})`);
                edgeGlow.addColorStop(1, 'rgba(255,40,0,0)');
                ctx.fillStyle = edgeGlow;
                ctx.fillRect(-cardW / 2 + bx - 3, bl - 8, 6, 16);
            }

            // --- flame tongues (multi-layer for depth) ---
            const flameLayers = [
                { count: 9, heightMul: 1.0, widthMul: 1.0, alphaMul: 1.0, yOff: 0, seedOff: 0 },
                { count: 5, heightMul: 0.7, widthMul: 0.6, alphaMul: 1.6, yOff: -4, seedOff: 100 }
            ];
            for (const layer of flameLayers) {
                for (let f = 0; f < layer.count; f++) {
                    const seed = f + layer.seedOff;
                    const fxP = -cardW / 2 - 4 + ((seed + 0.5) / layer.count) * (cardW + 8) + Math.sin(seed * 2.7 + burnT * 6) * 5;
                    const fhBase = 18 + burnT * 28;
                    const fh = fhBase * layer.heightMul
                        + Math.sin(seed * 3.7 + burnT * 14) * 8 * layer.heightMul
                        + Math.sin(seed * 8.1 + burnT * 22) * 4 * layer.heightMul;
                    const fw = (8 + Math.sin(seed * 5.1 + burnT * 10) * 4) * layer.widthMul;

                    // Per-flame burn line from noise
                    const normX = Math.max(0, Math.min(1, (fxP + cardW / 2) / cardW));
                    const noiseIdx = Math.floor(normX * (burnNoise.length - 1));
                    const localBurn = burnNoise[Math.min(noiseIdx, burnNoise.length - 1)];

                    const flGrad = ctx.createLinearGradient(fxP, localBurn + fh, fxP, localBurn);
                    const a = (0.95 - burnT * 0.35) * layer.alphaMul;
                    flGrad.addColorStop(0, `rgba(255,240,60,${a})`);
                    flGrad.addColorStop(0.15, `rgba(255,200,30,${a * 0.95})`);
                    flGrad.addColorStop(0.35, `rgba(255,120,10,${a * 0.8})`);
                    flGrad.addColorStop(0.6, `rgba(255,50,5,${a * 0.65})`);
                    flGrad.addColorStop(0.85, `rgba(120,15,0,${a * 0.5})`);
                    flGrad.addColorStop(1, `rgba(40,4,0,${a * 0.2})`);
                    ctx.fillStyle = flGrad;
                    ctx.beginPath();
                    ctx.moveTo(fxP - fw, localBurn);
                    ctx.quadraticCurveTo(fxP - fw * 0.25, localBurn + fh * 0.6, fxP * 0.9 + (fxP * 0.1), localBurn + fh);
                    ctx.quadraticCurveTo(fxP + fw * 0.25, localBurn + fh * 0.6, fxP + fw, localBurn);
                    ctx.fill();
                }
            }

	        }

        ctx.restore();
    }
}

// ===== 空袭 / 空降飞机特效 =====================
// ===== 将领透明底立绘（先锋旗） =====================
export function getCommanderPennantCrop(imageWidth, imageHeight) {
    const size = Math.min(imageHeight * 0.60, imageWidth);
    return { x: (imageWidth - size) / 2, y: 0, width: size, height: size };
}

// Fixed portrait crop and ribbon are expensive to clip from the full-size
// image every time the camera pans. The sprite retains the exact contour,
// sampling density, and gold trim without touching deployment animation.
const _griffinPennantSprites=new WeakMap();
function _griffinPennantSprite(image,crop,width,height,cutIn,pointExtend) {
    let variants=_griffinPennantSprites.get(image);
    if(!variants)_griffinPennantSprites.set(image,variants=new Map());
    const key=width+'|'+height;
    const cached=variants.get(key);
    if(cached)return cached;
    const pad=1,ratio=4,w=width+pad*2,h=height+pointExtend+pad*2;
    const canvas=typeof OffscreenCanvas==='function'
        ?new OffscreenCanvas(Math.ceil(w*ratio),Math.ceil(h*ratio))
        :document.createElement('canvas');
    if(typeof OffscreenCanvas!=='function') {
        canvas.width=Math.ceil(w*ratio);canvas.height=Math.ceil(h*ratio);
    }
    const c=canvas.getContext('2d');
    if(!c)return null;
    c.setTransform(canvas.width/w,0,0,canvas.height/h,pad*canvas.width/w,pad*canvas.height/h);
    c.imageSmoothingQuality='high';
    c.save();
    c.beginPath();
    c.moveTo(0,0);c.lineTo(width,0);c.lineTo(width,height-cutIn);
    c.lineTo(width/2,height+pointExtend);c.lineTo(0,height-cutIn);
    c.closePath();c.clip();
    c.drawImage(image,crop.x,crop.y,crop.width,crop.height,0,0,width,height);
    c.restore();
    c.beginPath();
    c.moveTo(0,height-cutIn);c.lineTo(width/2,height+pointExtend);c.lineTo(width,height-cutIn);
    c.lineWidth=.8;c.strokeStyle='#e0b840';c.stroke();
    const sprite={image:canvas.transferToImageBitmap?.()||canvas,w,h,pad};
    variants.set(key,sprite);
    return sprite;
}

function commanderPennantFrame(unit,{x,y},now) {
    // The source crop is square; the title and portrait share the same frame,
    // including Iron Guard's larger picture and the deployment-scale transform.
    const scale=unit.commander==='ironGuard' ? 1.25 : 1;
    const pw=55*scale,ph=pw,cutIn=16*scale,pointExtend=7*scale;
    const pX=x-pw/2,pY=y-ph-14;
    const appearT=unit._cmdrAssignedAt ? Math.min(1,Math.max(0,(now-unit._cmdrAssignedAt)/1600)) : 1;
    const easeT=1-(1-appearT)**3;
    return {pw,ph,cutIn,pointExtend,pX,pY,appearT,easeT,drawScale:.6+.4*easeT,
        anchorX:x,anchorY:pY+ph+pointExtend};
}

function commanderPennantVisible(unit,tile,viewingCamp) {
    return !unit._campaignHidden && isUnitVisibleToCamp(unit,viewingCamp,gameState,{ignoreAiBypass:true})
        && (!gameState.skirmishFog || isTileVisible(tile,viewingCamp,gameState));
}

function drawCommanderPennants() {
    const viewingCamp = getViewingCamp();
    for (const tile of gameState.tiles) {
        const unit = tile.unit;
        if (!unit || !unit.isCommanderUnit) continue;
        if (!commanderPennantVisible(unit,tile,viewingCamp)) continue;
        const portrait = getTransparentPortrait(unit.getCommanderPortraitId());
        if (!portrait) continue;

        const {pw,ph,cutIn,pointExtend,pX,pY,appearT,easeT,drawScale,anchorX,anchorY}
            = commanderPennantFrame(unit,unit.getVisualPos(),frameInfo.now);
        if (appearT <= 0) continue;
        const iw = portrait.naturalWidth;
        const ih = portrait.naturalHeight;

        // 先锋旗统一使用源图顶部的正方形头肩裁片。目标尺寸必须跟随裁片比例，
        // 不能跟随整张立绘比例：NPC 兜底立绘是 2:3，按整图比例会把方形裁片纵向拉伸。
        const crop = getCommanderPennantCrop(iw, ih);
        const cropW = crop.width;
        const cropH = crop.height;
        if (gameState.scenarioId?.startsWith('iris-') && appearT===1) {
            const sprite=_griffinPennantSprite(portrait,crop,pw,ph,cutIn,pointExtend);
            if(sprite) {
                const alpha=ctx.globalAlpha;
                if(alpha!==1)ctx.globalAlpha=1;
                ctx.drawImage(sprite.image,pX-sprite.pad,pY-sprite.pad,sprite.w,sprite.h);
                if(alpha!==1)ctx.globalAlpha=alpha;
                continue;
            }
        }

        // 裁剪源图顶部方形区域（折中：头肩半身）
        const sx = crop.x;
        const sy = crop.y;

        // 部署过渡：从底部尖端缩放展开 + 淡入
        ctx.save();
        ctx.globalAlpha = easeT;
        ctx.translate(anchorX, anchorY);
        ctx.scale(drawScale, drawScale);
        ctx.translate(-anchorX, -anchorY);
        ctx.imageSmoothingQuality = 'high';
        ctx.beginPath();
        ctx.moveTo(pX, pY);
        ctx.lineTo(pX + pw, pY);
        ctx.lineTo(pX + pw, pY + ph - cutIn);
        ctx.lineTo(pX + pw / 2, pY + ph + pointExtend);
        ctx.lineTo(pX, pY + ph - cutIn);
        ctx.closePath();
        ctx.clip();
        ctx.drawImage(portrait, sx, sy, cropW, cropH, pX, pY, pw, ph);
        ctx.restore();

        ctx.save();
        ctx.globalAlpha = easeT;
        ctx.strokeStyle = '#e0b840';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(pX, pY + ph - cutIn);
        ctx.lineTo(pX + pw / 2, pY + ph + pointExtend);
        ctx.lineTo(pX + pw, pY + ph - cutIn);
        ctx.stroke();
        ctx.restore();
    }
}




// E2 亡灵法师 —— 魂卒召回：黑烟团从法师位置飞向目标位置
