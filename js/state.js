import { LOG_LIMIT, UNIT_CONFIG, invalidateBoard, WEATHER_CONFIG, HEX_NEIGHBORS, hexEdge, HEX_SIZE, getRound } from './config.js';
import { getUniqueRecruitmentStatus } from '../rules/units.js';
import { computeCampBorders, computeDistrictBorders } from './HexTile.js';
import { getCommander, getCommanderRecruitCost } from './commanderInterface.js';
import { isNetworkGame, isMyTurn, getMyRole, sendAction } from './network.js';
import { emit } from './eventBus.js';
import { isTileVisible } from './fogOfWar.js';
import { isUnitVisibleToCamp } from '../rules/visibility.js';
import {
    createMatchState, resetMatchState, createClientUiState, resetClientUiState,
    serializeMatchState, restoreMatchState, configureStandardMatch
} from '../engine/matchState.js';
import { campFromKey, getFaction, getRelation, getRoleCamp, getViewingCampKey, normalizeCampKey } from '../rules/diplomacy.js';
import { CAMP_FLAG_COLORS, getFlagColors } from '../rules/camps.js';
import { campToKey } from '../rules/camps.js';
import { isMechanicEnabled } from '../rules/mechanics.js';
import { RECRUITMENT_OPTIONS, canRecruitTypeAtSelectedCity, getRecruitmentSiteKind, getUniqueRecruitmentOption, shouldShowRecruitmentOption } from './recruitmentUi.js';
import { getHistoricalRecruitCost } from '../rules/cultures.js';
import { hasFactionSurrendered } from '../rules/matchOutcome.js';
import { isCityDisabled } from '../rules/citySiege.js';
import { setFloatTextsStateRef } from './floatTexts.js';
import { paintFlagBadgeCanvas } from './flagBadgeCanvas.js';
import { resetBoardCamera } from './boardCamera.js';

// ===== 计数器滚动动画工具 =====================
const _counterStore = {};
const _counterAnimationTokens = {};

function animateCounter(el, newVal, fmtFn, key) {
    const k = key || el.id || 'default';
    const prev = _counterStore[k] != null ? _counterStore[k] : newVal;
    if (prev === newVal) {
        delete _counterAnimationTokens[k];
        el.textContent = fmtFn(newVal);
        return;
    }
    _counterStore[k] = newVal;
    const token = Symbol(k);
    _counterAnimationTokens[k] = token;
    const start = performance.now();
    const duration = 350;
    function tick(now) {
        // 一次回合结算会多次刷新 UI；新目标到来后立即淘汰旧 rAF，避免多个
        // 数字动画持续互相覆写同一 DOM 节点。
        if (_counterAnimationTokens[k] !== token) return;
        const t = Math.min((now - start) / duration, 1);
        const ease = 1 - Math.pow(1 - t, 3); // ease-out cubic
        el.textContent = fmtFn(Math.round(prev + (newVal - prev) * ease));
        if (t < 1) requestAnimationFrame(tick);
        else delete _counterAnimationTokens[k];
    }
    requestAnimationFrame(tick);
}

// ===== 游戏核心状态 =====================
// 字段归属的唯一出处在 engine/matchState.js：
//   MatchState（规则结算/可序列化） + ClientUiState（本地选中/动画/浮层）。
// 过渡期两者仍合并为同一个单例对象，旧代码的引用方式不变。
export const gameState = Object.assign(createMatchState(), createClientUiState());
// 浮字队列（js/floatTexts.js）不静态 import 本模块（防 commander 链循环依赖），在此反向注册
setFloatTextsStateRef(gameState);

// ===== 重置游戏状态（再来一局时调用） =====================
export function resetGameState() {
    resetBoardCamera(gameState);
    resetMatchState(gameState);
    resetClientUiState(gameState);
    // 清除计数器动画记忆
    for (const k of Object.keys(_counterStore)) delete _counterStore[k];
    for (const k of Object.keys(_counterAnimationTokens)) delete _counterAnimationTokens[k];
}

export function configureSkirmishState(options = {}) {
    const factions = configureStandardMatch(gameState, options);
    gameState.isThreePlayer = Number(options.playerCount) === 3;
    return factions;
}

export function rebuildTileMap() {
    gameState.tileMap = new Map();
    for (const tile of gameState.tiles) {
        gameState.tileMap.set(`${tile.q},${tile.r}`, tile);
    }
}

/**
 * 将当前 HUD 的查看对象保存为稳定标识，而非 Tile / Unit 实例。
 * 远端快照会重建这些实例，只有 ID 或坐标能在同步后安全恢复。
 */
export function setInspectionTarget(tile) {
    if (!tile) {
        gameState.inspectionTarget = null;
        return;
    }
    gameState.inspectionTarget = tile.unit && isUnitVisibleToCamp(tile.unit, getViewingCamp(), gameState)
        ? { kind: 'unit', unitId: tile.unit.id }
        : { kind: 'tile', q: tile.q, r: tile.r };
}

function _resolveInspectionTarget(target, currentTile) {
    if (!target) return null;
    if (target.kind === 'unit') {
        if (currentTile?.unit?.id === target.unitId && currentTile.unit.hp > 0
            && gameState.tileMap.get(`${currentTile.q},${currentTile.r}`) === currentTile) return currentTile;
        return resolveUnitById(target.unitId)?.tile || null;
    }
    if (target.kind === 'tile') return gameState.tileMap.get(`${target.q},${target.r}`) || null;
    return null;
}

export function refreshInspectionSelection() {
    const target = gameState.inspectionTarget;
    if (!target) return gameState.selectedTile || gameState.selectedUnit?.tile || null;
    const tile = _resolveInspectionTarget(target, gameState.selectedTile);
    const viewer = getViewingCamp();
    if (tile && isTileVisible(tile, viewer, gameState)
        && (target.kind === 'tile' || (tile.unit?.hp > 0 && isUnitVisibleToCamp(tile.unit, viewer, gameState)))) {
        gameState.selectedTile = tile;
        return tile;
    }
    clearselection();
    return null;
}

function _getLegacyInspectionTarget() {
    const tile = gameState.selectedTile || gameState.selectedUnit?.tile || null;
    if (!tile) return null;
    return tile.unit && isUnitVisibleToCamp(tile.unit, getViewingCamp(), gameState)
        ? { kind: 'unit', unitId: tile.unit.id }
        : { kind: 'tile', q: tile.q, r: tile.r };
}

// idCounter 和 nextId 已移至 uid.js

function _campKeyStr(camp) {
    return campToKey(camp);
}

// 返回当前客户端应使用的观察阵营（遭遇战/多人模式迷雾渲染用）
export function getViewingCamp() {
    if (gameState._replayMode && gameState._replayViewCampKey) {
        return campFromKey(gameState._replayViewCampKey, gameState) || gameState.currentCamp;
    }
    if (gameState.campaignMode && gameState.localPlayerCampKey) return campFromKey(gameState.localPlayerCampKey, gameState);
    if (isNetworkGame()) {
        const camp = getRoleCamp(gameState, getMyRole()) || gameState.currentCamp;
        // 已投降/战败：切换为观战视角，揭示全图视野
        if (gameState.surrenderedCamps.includes(camp)) return campFromKey('neutral', gameState);
        return camp;
    }
    // PVE 模式人类固定观察己方（无论当前回合是谁）
    if (gameState.gameMode === 'pve' && gameState.aiOpponentCamp) {
        const humanCamp = Object.values(gameState.factions || {}).find(faction => faction.controller === 'human') || gameState.currentCamp;
        if (gameState.surrenderedCamps.includes(humanCamp)) return campFromKey('neutral', gameState);
        return humanCamp;
    }
    return gameState.currentCamp;
}

// ===== 阵营解析与 UI 更新 =====================
export function getLocalPlayerCamp(state = gameState) {
    if (!state) return null;
    if (state.campaignMode) {
        return campFromKey(getViewingCampKey(state), state)
            || Object.values(state.factions || {}).find(f => f && f.active !== false && f.controller === 'human')
            || state.currentCamp;
    }
    if (isNetworkGame()) {
        return getRoleCamp(state, getMyRole()) || state.currentCamp;
    }
    if (state.gameMode === 'pve') {
        const humanFactions = Object.values(state.factions || {})
            .filter(f => f && f.active !== false && f.controller === 'human');
        if (humanFactions.length === 1) return humanFactions[0];
        if (humanFactions.length > 1) return state.currentCamp;
        if (state.aiOpponentCamp) {
            const nonAiFactions = Object.values(state.factions || {})
                .filter(f => f && f.active !== false && f !== state.aiOpponentCamp);
            if (nonAiFactions.length === 1) return nonAiFactions[0];
        }
        if (state.localPlayerCampKey) return campFromKey(state.localPlayerCampKey, state);
    }
    return state.currentCamp;
}

export function getCommandPanelCamp(state = gameState) {
    if (!state) return null;
    if (state._replayMode) {
        if (state.campaignMode) return getLocalPlayerCamp(state) || state.currentCamp;
        if (state.skirmishFog && state._replayViewCampKey && state._replayViewCampKey !== 'neutral') {
            return campFromKey(state._replayViewCampKey, state) || state.currentCamp;
        }
        return state.currentCamp;
    }
    return getLocalPlayerCamp(state);
}

export function getCommandPanelThemeColors(camp, state = gameState) {
    const faction = getFaction(state, camp) || camp;
    const campKey = campToKey(camp);
    if (!camp || campKey === 'neutral') {
        return { campKey: 'neutral', dataCamp: 'neu', ...CAMP_FLAG_COLORS.neu };
    }
    const colorSpec = faction?.colorId || faction?.color;
    const flag = colorSpec ? getFlagColors(colorSpec) : CAMP_FLAG_COLORS.neu;
    const dataCamp = campKey === 'player1' ? 'p1' : campKey === 'player2' ? 'p2' : campKey === 'player3' ? 'p3' : campKey;
    return { campKey, dataCamp, main: flag.main, dark: flag.dark, light: flag.light };
}

export function updateButtonColors() {
    const displayCamp = getCommandPanelCamp(gameState);
    const theme = getCommandPanelThemeColors(displayCamp, gameState);
    const panel = document.getElementById('commandPanel');
    if (panel) {
        panel.setAttribute('data-camp', theme.dataCamp);
        panel.style.setProperty('--cmd-camp-main', theme.main);
        panel.style.setProperty('--cmd-camp-dark', theme.dark);
        panel.style.setProperty('--cmd-camp-light', theme.light);
    }
    const activeTurnKey = campToKey(gameState.commanderPhase === 'selection' ? displayCamp : gameState.currentCamp);
    const activeSeatKey = gameState.campaignMode
        ? (activeTurnKey === getViewingCampKey(gameState) ? 'player1' : null)
        : activeTurnKey;
    const card1 = document.getElementById('campCard1');
    const card2 = document.getElementById('campCard2');
    const card3 = document.getElementById('campCard3');
    const isSkirmishReplayObserver = Boolean(gameState._replayMode && gameState.skirmishFog && !gameState.campaignMode);
    const replayViewKey = isSkirmishReplayObserver ? (gameState._replayViewCampKey || 'neutral') : null;
    for (const [card, seatKey] of [[card1, 'player1'], [card2, 'player2'], [card3, 'player3']]) {
        if (!card) continue;
        card.classList.toggle('replay-selectable', isSkirmishReplayObserver);
        if (isSkirmishReplayObserver) {
            const selected = replayViewKey === seatKey;
            card.classList.toggle('replay-viewing', selected);
            card.classList.toggle('active', selected);
            card.title = selected ? '再次点击回到全图视角' : '点击切换到该阵营实时视角';
        } else {
            card.classList.remove('replay-viewing');
            card.classList.toggle('active', activeSeatKey === seatKey);
            if (card.title) card.title = '';
        }
    }
}

function _getMyCamp() {
    return getLocalPlayerCamp(gameState);
}

function _getRecruitCost(type, camp = getCommandPanelCamp(gameState)) {
    const baseCost = getHistoricalRecruitCost(UNIT_CONFIG[type].cost, gameState, camp, type);
    // 通过将领接口获取实际招募费用（尚书需驻扎城市才打折）
    return getCommanderRecruitCost(baseCost, gameState, camp);
}

export function updateRecruitCostDisplay() {
    const panelCamp = getCommandPanelCamp(gameState);
    const tile = gameState.selectedCityTile;
    const siteKind = getRecruitmentSiteKind(tile, gameState);
    const sectionLabel = document.getElementById('recruitSectionLabel');
    if (sectionLabel) sectionLabel.textContent = siteKind === 'port'
        ? '招募海军'
        : siteKind === 'coast'
            ? '建造防御'
            : '招募陆军';
    let showsPortRecruitment = false;
    const uniqueOption = getUniqueRecruitmentOption(gameState, panelCamp);
    if (!uniqueOption) {
        const uniqueBtn = document.getElementById('recruitUnique');
        if (uniqueBtn) uniqueBtn.style.display = 'none';
    }
    const displayOptions = uniqueOption ? [...RECRUITMENT_OPTIONS, uniqueOption] : RECRUITMENT_OPTIONS;
    for (const option of displayOptions) {
        const btn = document.getElementById(option.buttonId);
        if (!btn) continue;
        const visible = shouldShowRecruitmentOption(option, tile, gameState, panelCamp);
        if (!visible) { btn.style.display = 'none'; continue; }
        btn.style.display = '';
        if (option.portOnly) showsPortRecruitment = true;
        const glyphEl = btn.querySelector('.unit-glyph');
        const typeEl = btn.querySelector('.unit-type');
        const costSpan = btn.querySelector('.unit-cost');
        if (glyphEl) glyphEl.textContent = option.glyph;
        const badge = option.flagBadge && btn.querySelector('.recruit-flag-badge');
        if (badge) paintFlagBadgeCanvas(badge, option.flagBadge, { size: 28, fallbackGlyph: ' ' });
        if (typeEl) typeEl.textContent = option.label;
        if (option.isUnique) {
            const capStatus = getUniqueRecruitmentStatus(gameState, panelCamp, option.type);
            btn.title = `${option.label}（特色兵种 ${capStatus.count}/${capStatus.limit}，快捷键 ${option.shortcut}）`;
        }
        if (!costSpan) continue;
        const baseCost = UNIT_CONFIG[option.type].cost;
        const cost = _getRecruitCost(option.type, panelCamp);
        const discountPct = cost < baseCost ? Math.round((1 - cost / baseCost) * 100) : 0;
        const discountSuffix = discountPct > 0 ? `<small> (-${discountPct}%)</small>` : '';
        costSpan.innerHTML = `<small>$</small><span class="unit-cost-num">${cost}</span>${discountSuffix}`;
        const numEl = costSpan.querySelector('.unit-cost-num');
        if (numEl) animateCounter(numEl, cost, n => String(n), `cost_${option.type}`);
    }
    document.querySelector('.recruit-grid')?.classList.toggle('has-port-recruitment', showsPortRecruitment);
}

export function updateRecruitButtonStates() {
    const panelCamp = getCommandPanelCamp(gameState);
    const uniqueOption = getUniqueRecruitmentOption(gameState, panelCamp);
    const btns = Object.fromEntries(RECRUITMENT_OPTIONS.map(option => [
        option.type,
        document.getElementById(option.buttonId)
    ]));
    if (uniqueOption) {
        btns[uniqueOption.type] = document.getElementById(uniqueOption.buttonId);
    } else {
        const uniqueBtn = document.getElementById('recruitUnique');
        if (uniqueBtn) {
            uniqueBtn.disabled = true;
            uniqueBtn.classList.remove('available');
        }
    }

    const opponentTurn = isNetworkGame() && !isMyTurn(gameState.currentCamp);
    const isNeutralTurn = campToKey(gameState.currentCamp) === 'neutral';
    const currentController = gameState.factions?.[campToKey(gameState.currentCamp)]?.controller;
    const isCampaignAiTurn = gameState.campaignMode && currentController !== 'human';
    const isLocalControllerAiTurn = !isNetworkGame() && currentController === 'ai';
    const isSkirmishAiTurn = gameState.gameMode === 'pve' && gameState.currentCamp === gameState.aiOpponentCamp;
    const inCommanderSetup = gameState.commanderPhase === 'selection';
    const recruitmentDisabled = !isMechanicEnabled(gameState, 'recruitment')
        || panelCamp?.canRecruit === false;
    if (gameState._replayMode || opponentTurn || isNeutralTurn || isCampaignAiTurn || isLocalControllerAiTurn || isSkirmishAiTurn
        || gameState.gameOver || inCommanderSetup || recruitmentDisabled) {
        for (const btn of Object.values(btns)) {
            if (btn) { btn.disabled = true; btn.classList.remove('available'); }
        }
        return;
    }

    const tile = gameState.selectedCityTile;
    const isVillage = tile && tile.isVillage;
    const panelCampKey = _campKeyStr(panelCamp);
    const gold = gameState.playerGold[panelCampKey];
    const cityTemporarilyDisabled = isCityDisabled(tile);

    // 村庄不可招募（仅保留产币+补员功能）
    if (isVillage) {
        for (const btn of Object.values(btns)) {
            if (btn) { btn.disabled = true; btn.classList.remove('available'); }
        }
        return;
    }

    for (const [type, btn] of Object.entries(btns)) {
        if (!btn) continue;
        const cost = _getRecruitCost(type, panelCamp);
        const affordable = gold >= cost;
        const available = !cityTemporarilyDisabled
            && canRecruitTypeAtSelectedCity(type, tile, gameState, panelCamp)
            && affordable;
        btn.disabled = !available;
        if (available) {
            btn.classList.add('available');
        } else {
            btn.classList.remove('available');
        }
    }
}

function _spawnGoldDelta(el, delta) {
    if (!el || delta === 0) return;
    const rect = el.getBoundingClientRect();
    const span = document.createElement('span');
    const isGain = delta > 0;
    span.textContent = (isGain ? '+' : '') + '$' + Math.abs(delta);
    span.style.cssText = `
        position: fixed; left: ${rect.left + rect.width / 2}px; top: ${rect.top - 4}px;
        transform: translate3d(-50%, 0, 0);
        will-change: transform, opacity;
        font-size: 15px; font-weight: bold; font-family: "Noto Serif SC", "Noto Serif CJK SC", serif;
        color: ${isGain ? '#44dd44' : '#cc5555'};
        text-shadow: 0 0 8px ${isGain ? 'rgba(60,220,60,0.8)' : 'rgba(200,80,80,0.8)'};
        pointer-events: none; z-index: 1000; white-space: nowrap;
    `;
    document.body.appendChild(span);
    // 交给浏览器合成线程处理位移与淡出，避免回合收入结算时多个独立 rAF
    // 每帧改写 top，触发布局/绘制并与战场渲染争抢主线程。
    const animation = span.animate([
        { transform: 'translate3d(-50%, 0, 0)', opacity: 1 },
        { transform: 'translate3d(-50%, -24px, 0)', opacity: 0 }
    ], {
        duration: 1400,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        fill: 'forwards'
    });
    animation.finished.then(() => span.remove(), () => span.remove());
}

let _onUIUpdate = null;
export function setOnUIUpdate(callback) { _onUIUpdate = callback; }

export function updateUI() {
    const turnEl = document.getElementById('currentTurn');
    const currentFaction = getFaction(gameState, gameState.currentCamp);
    turnEl.textContent = currentFaction?.name || gameState.currentCamp.name;
    const turnFlag = getFlagColors(currentFaction?.colorId || currentFaction?.color);
    if (typeof gsap !== 'undefined') {
        gsap.to(turnEl, { color: turnFlag.main, duration: 0.35 });
    } else {
        turnEl.style.color = turnFlag.main;
    }
    const gold1El = document.getElementById('player1Gold');
    const gold2El = document.getElementById('player2Gold');
    const gold3El = document.getElementById('player3Gold');
    const campUi = [
        ['player1', 'campCard1', gold1El],
        ['player2', 'campCard2', gold2El],
        ['player3', 'campCard3', gold3El]
    ];
    const campaignInfoBar = document.getElementById('campaignInfoBar');
    document.body.classList.toggle('campaign-game-active', !!gameState.campaignMode);
    if (campaignInfoBar) {
        campaignInfoBar.style.display = gameState.campaignMode ? '' : 'none';
        if (!gameState.campaignMode) {
            for (const id of ['campaignInfoChronicle', 'campaignInfoChapter', 'campaignInfoLevel']) {
                const element = document.getElementById(id);
                if (element) element.textContent = '';
            }
        }
    }
    for (const [key, cardId] of campUi) {
        const card = document.getElementById(cardId);
        const faction = getFaction(gameState, key);
        if (!card || !faction) continue;
        // 三人模式下所有阵营卡左对齐（取消 player2 的右对齐）
        if (key === 'player2') card.classList.toggle('align-right', !gameState.isThreePlayer);
        const label = card.querySelector('.camp-label');
        const emblem = card.querySelector('.camp-emblem');
        if (label) {
            label.textContent = faction.name;
            label.translate = !faction.customName;
        }
        if (emblem) {
            const shortKey = key === 'player1' ? 'p1' : key === 'player2' ? 'p2' : key === 'player3' ? 'p3' : key === 'neutral' ? 'neu' : key;
            const flag = shortKey === 'neu' ? CAMP_FLAG_COLORS.neu : getFlagColors(faction.colorId || faction.color);
            emblem.style.background = flag.main;
            card.style.setProperty('--camp-card-color', flag.main);
            card.style.setProperty('--camp-card-dark', flag.dark);
        }
        card.classList.toggle('defeated', !gameState.campaignMode && hasFactionSurrendered(gameState, faction));
        // 战役模式：只显示玩家所属阵营，其余位置显示传记/关卡信息
        if (gameState.campaignMode) {
            const isLocal = key === getViewingCampKey(gameState);
            card.style.display = isLocal ? '' : 'none';
            if (isLocal) {
                const relation = getRelation(gameState, getViewingCampKey(gameState), key);
                card.dataset.relation = relation;
            }
            if (campaignInfoBar) {
                campaignInfoBar.style.display = '';
                const intro = gameState._campaignIntro || {};
                const chronicleEl = document.getElementById('campaignInfoChronicle');
                const chapterEl = document.getElementById('campaignInfoChapter');
                const levelEl = document.getElementById('campaignInfoLevel');
                if (chronicleEl) chronicleEl.textContent = intro.campaignTitle || gameState.campaignId || '';
                if (chapterEl) chapterEl.textContent = intro.chapterTitle || '';
                if (levelEl) {
                    levelEl.textContent = intro.scenarioSubtitle
                        || [gameState.scenarioDisplayId, gameState.scenarioTitle].filter(Boolean).join(' ')
                        || gameState.scenarioId
                        || '';
                }
            }
        } else {
            card.style.display = faction.active && (key !== 'player3' || gameState.isThreePlayer) ? '' : 'none';
            card.style.removeProperty('box-shadow');
            delete card.dataset.relation;
        }
    }
    const campaignGoldKey = gameState.campaignMode ? getViewingCampKey(gameState) : 'player1';
    if (gameState.campaignMode) {
        const localFaction = getFaction(gameState, campaignGoldKey);
        const localCard = document.getElementById('campCard1');
        if (localCard && localFaction) {
            localCard.style.display = '';
            localCard.dataset.relation = 'self';
            const shortKey = campaignGoldKey === 'player1' ? 'p1' : campaignGoldKey === 'player2' ? 'p2' : campaignGoldKey === 'player3' ? 'p3' : campaignGoldKey === 'neutral' ? 'neu' : campaignGoldKey;
            const flag = shortKey === 'neu' ? CAMP_FLAG_COLORS.neu : getFlagColors(localFaction.colorId || localFaction.color);
            const label = localCard.querySelector('.camp-label');
            const emblem = localCard.querySelector('.camp-emblem');
            if (label) label.textContent = localFaction.name;
            if (emblem) emblem.style.background = flag.main;
            // 信息卡底部分隔色 = 玩家阵营的主旗色（替代 CSS 硬编码绿色）
            localCard.style.boxShadow = `inset 0 -3px 0 ${flag.main}`;
        }
        document.getElementById('campCard2')?.style.setProperty('display', 'none');
        document.getElementById('campCard3')?.style.setProperty('display', 'none');
    }
    const newGold1 = gameState.playerGold[campaignGoldKey] ?? 0;
    const newGold2 = gameState.playerGold.player2;
    const newGold3 = gameState.playerGold.player3;
    // 联机/中立/AI对手回合：禁用操作按钮、显示提示条
    const opponentTurn = isNetworkGame() && !isMyTurn(gameState.currentCamp);
    const isNeutralTurn = campToKey(gameState.currentCamp) === 'neutral';
    const currentController = gameState.factions?.[campToKey(gameState.currentCamp)]?.controller;
    const isCampaignAiTurn = gameState.campaignMode && currentController !== 'human';
    const isLocalControllerAiTurn = !isNetworkGame() && currentController === 'ai';
    const isAIOpponentTurn = isCampaignAiTurn || isLocalControllerAiTurn
        || (gameState.gameMode === 'pve' && gameState.currentCamp === gameState.aiOpponentCamp);
    const inCommanderSetup = gameState.commanderPhase === 'selection';
    const isReplay = gameState._replayMode === true;
    const disableBtns = isReplay || opponentTurn || isNeutralTurn || isAIOpponentTurn || gameState.gameOver || inCommanderSetup;
    ['endTurnBtn', ...RECRUITMENT_OPTIONS.map(option => option.buttonId)].forEach(id => {
        const btn = document.getElementById(id);
        if (!btn) return;
        if (id === 'endTurnBtn' && isReplay) {
            btn.disabled = false;
            btn.textContent = gameState._replayFinished ? '重新回放' : (gameState._replayPaused ? '继续' : '暂停');
            return;
        }
        if (id === 'endTurnBtn') btn.textContent = '结束回合';
        btn.disabled = disableBtns || (id.startsWith('recruit') && !isMechanicEnabled(gameState, 'recruitment'));
    });
    const factionListBtn = document.getElementById('factionListBtn');
    if (factionListBtn) factionListBtn.style.display = gameState.campaignMode ? '' : 'none';
    const recruitSection = document.querySelector('.recruit-section');
    if (recruitSection) recruitSection.hidden = gameState.campaignMode && !isMechanicEnabled(gameState, 'recruitment');
    // 投降/退出：PVE 模式下按钮改为"退出"，回放模式下替换为全宽"退出回放"按钮
    const replayExitBtn = document.getElementById('replayExitBtn');
    if (replayExitBtn) {
        replayExitBtn.style.display = isReplay ? '' : 'none';
        replayExitBtn.disabled = false;
    }
    const surrenderBtn = document.getElementById('surrenderBtn');
    if (surrenderBtn) {
        if (isReplay) {
            surrenderBtn.style.display = 'none';
        } else {
            surrenderBtn.style.display = '';
            const myCamp = _getMyCamp();
            const alreadySurrendered = gameState.isThreePlayer && gameState.surrenderedCamps.includes(myCamp);
            if (alreadySurrendered) {
                surrenderBtn.textContent = '退出';
                surrenderBtn.disabled = false;
            } else if (gameState.gameMode === 'pve') {
                surrenderBtn.textContent = '退出';
                surrenderBtn.disabled = gameState.gameOver || inCommanderSetup;
            } else {
                surrenderBtn.textContent = '投降';
                // 只要没有投降过，就始终开放投降按钮（不限回合）
                surrenderBtn.disabled = gameState.gameOver || inCommanderSetup;
            }
        }
    }
    const banner = document.getElementById('opponentTurnBanner');
    if (banner) {
        if (isReplay) {
            banner.classList.remove('visible');
        } else {
            const myCamp = _getMyCamp();
            const isSpectator = gameState.isThreePlayer && gameState.surrenderedCamps.includes(myCamp);
            if (isSpectator) {
                banner.innerHTML = '<span>👁</span><span>您已战败，观战中</span>';
                banner.classList.add('visible');
            } else {
                banner.innerHTML = '<span>⏳</span><span>等待对手行动...</span>';
                if (opponentTurn || isNeutralTurn || isAIOpponentTurn) {
                    banner.classList.add('visible');
                } else {
                    banner.classList.remove('visible');
                }
            }
        }
    }

    const viewingKey = campToKey(getViewingCamp());
    const fullMapReplayView = isReplay && viewingKey === 'neutral';
    const fogHide1 = !fullMapReplayView && ((gameState.skirmishFog && viewingKey !== campaignGoldKey)
        || (gameState.campaignMode && getRelation(gameState, getViewingCampKey(gameState), campaignGoldKey) === 'enemy'));
    const gold1Previous = gameState.previousGold[campaignGoldKey] ?? -1;
    if (newGold1 !== gold1Previous) {
        const delta1 = newGold1 - gold1Previous;
        if (gold1El) animateCounter(gold1El, fogHide1 ? -1 : newGold1, n => n < 0 ? '???' : '$' + String(n));
        if (!fogHide1 && gold1El && typeof gsap !== 'undefined') {
            gsap.fromTo(gold1El, { scale: 0.85, textShadow: '0 0 20px rgba(255,215,0,0.9)' },
                { scale: 1, textShadow: '0 0 0px rgba(255,215,0,0)', duration: 0.45, ease: 'back.out(1.7)' });
        }
        if (!fogHide1 && gold1Previous >= 0) _spawnGoldDelta(gold1El, delta1);
        gameState.previousGold[campaignGoldKey] = newGold1;
    } else if (isReplay && gold1El) {
        gold1El.textContent = fogHide1 ? '???' : '$' + String(newGold1);
    }
    const fogHide2 = !fullMapReplayView && ((gameState.skirmishFog && viewingKey !== 'player2')
        || (gameState.campaignMode && getRelation(gameState, getViewingCampKey(gameState), 'player2') === 'enemy'));
    if (newGold2 !== gameState.previousGold.player2) {
        const delta2 = newGold2 - gameState.previousGold.player2;
        if (gold2El) animateCounter(gold2El, fogHide2 ? -1 : newGold2, n => n < 0 ? '???' : '$' + String(n));
        if (!fogHide2 && gold2El && typeof gsap !== 'undefined') {
            gsap.fromTo(gold2El, { scale: 0.85, textShadow: '0 0 20px rgba(255,215,0,0.9)' },
                { scale: 1, textShadow: '0 0 0px rgba(255,215,0,0)', duration: 0.45, ease: 'back.out(1.7)' });
        }
        if (!fogHide2 && gameState.previousGold.player2 >= 0) _spawnGoldDelta(gold2El, delta2);
        gameState.previousGold.player2 = newGold2;
    } else if (isReplay && gold2El) {
        gold2El.textContent = fogHide2 ? '???' : '$' + String(newGold2);
    }
    const fogHide3 = !fullMapReplayView && ((gameState.skirmishFog && viewingKey !== 'player3')
        || (gameState.campaignMode && getRelation(gameState, getViewingCampKey(gameState), 'player3') === 'enemy'));
    if (newGold3 !== gameState.previousGold.player3) {
        const delta3 = newGold3 - gameState.previousGold.player3;
        if (gold3El) animateCounter(gold3El, fogHide3 ? -1 : newGold3, n => n < 0 ? '???' : '$' + String(n));
        if (!fogHide3 && gold3El && typeof gsap !== 'undefined') {
            gsap.fromTo(gold3El, { scale: 0.85, textShadow: '0 0 20px rgba(255,215,0,0.9)' },
                { scale: 1, textShadow: '0 0 0px rgba(255,215,0,0)', duration: 0.45, ease: 'back.out(1.7)' });
        }
        if (!fogHide3 && gameState.previousGold.player3 >= 0) _spawnGoldDelta(gold3El, delta3);
        gameState.previousGold.player3 = newGold3;
    } else if (isReplay && gold3El) {
        gold3El.textContent = fogHide3 ? '???' : '$' + String(newGold3);
    }

    updateRecruitButtonStates();
    updateRecruitCostDisplay();
    updateStatsPanel();
    _updateWeatherUI();
    if (typeof _onUIUpdate === 'function') _onUIUpdate();
    emit('client:uiUpdated');
}

let _prevWeather = 'clear';
function _updateWeatherUI() {
    const cfg = WEATHER_CONFIG[gameState.weather] || WEATHER_CONFIG.clear;
    if (!WEATHER_CONFIG[gameState.weather]) gameState.weather = 'clear';
    const badge = document.getElementById('weatherBadge');
    const iconEl = document.getElementById('weatherIcon');
    const labelEl = document.getElementById('weatherLabel');
    if (!badge || !iconEl || !labelEl) return;

    iconEl.textContent = '';
    labelEl.textContent = cfg.icon + cfg.name;
    badge.style.background = `rgba(0,0,0,0.35)`;
    badge.style.boxShadow = `0 0 12px ${cfg.color}33`;

    if (gameState.weather !== _prevWeather) {
        _prevWeather = gameState.weather;
        badge.classList.add('switching');
        setTimeout(() => badge.classList.remove('switching'), 300);
    }
}

// ===== 日志 =====================
export function logMessage(msg) {
    gameState.logHistory.push(msg);
    if (gameState.logHistory.length > LOG_LIMIT) gameState.logHistory.shift();
}

export function updateStatsPanel() {
    const content = document.getElementById('statsContent');
    if (!content) return;
    const turnNum = getRound(gameState);
    content.innerHTML = `
        <div class="stat-turn-num" style="font-size:48px;font-weight:bold;text-align:center;line-height:1.2;">${turnNum}</div>
        <div class="stat-turn-label" style="text-align:center;">回合</div>
    `;
    const turnEl = content.querySelector('.stat-turn-num');
    if (turnEl) animateCounter(turnEl, turnNum, n => String(n), 'turnNum');
}

// ===== 部署完成收尾（单机/联机统一入口） =====================
export function finalizeDeployment() {
    if (gameState.commanderPhase === 'done') return; // 防止重复调用
    gameState.commanderPhase = 'done';
    notify('游戏开始', 'info');
    // 联机：广播部署完成
    if (isNetworkGame()) sendAction('deployDone', serializeState());
    gameState.currentCamp = campFromKey(gameState.turnOrder?.[0], gameState) || gameState.currentCamp;
    for (const tile of gameState.tiles) {
        if (tile.unit && tile.unit.commander) {
            tile.unit.canAct = true;
            tile.unit.remainingMP = tile.unit.config.speed + (getCommander(tile.unit.commander)?.spdBonus || 0);
        }
    }
    // 启用按钮（同步，避免移动端setTimeout延迟）
    ['endTurnBtn', 'surrenderBtn', ...RECRUITMENT_OPTIONS.map(option => option.buttonId)].forEach(id => {
        const btn = document.getElementById(id);
        if (btn) btn.disabled = false;
    });
    // 强制UI刷新
    const turnEl = document.getElementById('currentTurn');
    if (turnEl) {
        const turnFaction = getFaction(gameState, gameState.currentCamp);
        turnEl.textContent = turnFaction?.name || gameState.currentCamp?.name || '行动方';
        turnEl.style.color = getFlagColors(turnFaction?.colorId || turnFaction?.color || gameState.currentCamp?.color).main;
    }
    updateButtonColors();
    updateUI();
    notify('双方将领已部署，战斗开始！');
}

// ===== 选中清除 =====================
export function clearselection({ preserveInspection = false } = {}) {
    gameState.selectedUnit = null;
    gameState.selectedCityTile = null;
    gameState.selectedInstallation = null;
    gameState.movableTiles = [];
    gameState._fogSafeMovablePreview = null;
    gameState.attackableTiles = [];
    gameState.chainAttackTiles = [];
    gameState.chainAttackPlans = new Map();
    gameState.selectionTime = 0;
    gameState.deselecting = false;
    if (preserveInspection && gameState.inspectionTarget) {
        refreshInspectionSelection();
    } else {
        gameState.selectedTile = null;
        setInspectionTarget(null);
    }
    updateRecruitButtonStates();
}

export function deselectUnit() {
    gameState.deselectMoveTiles = [...gameState.movableTiles];
    gameState.deselectAtkTiles = [...gameState.attackableTiles];
    gameState.deselectOrigin = gameState.selectedUnit ? gameState.selectedUnit.tile : null;
    gameState.deselecting = true;
    gameState.deselectionTime = performance.now();
    gameState.selectedUnit = null;
    gameState.selectedCityTile = null;
    gameState.selectedInstallation = null;
    gameState.movableTiles = [];
    gameState._fogSafeMovablePreview = null;
    gameState.attackableTiles = [];
    gameState.chainAttackTiles = [];
    gameState.chainAttackPlans = new Map();
    gameState.selectionTime = 0;
    setInspectionTarget(null);
    updateRecruitButtonStates();
}

// ===== 序列化 / 快照（联机同步 + 断线重连用） =====================
// 用共享种子显式播种对局 RNG,使所有客户端开局即确定一致(联机模式)。
// seed 可为数字或字符串(字符串会用 createRng 的来源派生)。
export function seedMatchRng(seed) {
    const s = typeof seed === 'string'
        ? [...seed].reduce((h, c) => (Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0), 2166136261 >>> 0)
        : (seed >>> 0);
    gameState.rng.setState(s || 1);
}

export function serializeState() {
    return serializeMatchState(gameState);
}

export function deserializeState(data, HexTileClass, UnitClass, options = {}) {
    restoreMatchState(gameState, data, { HexTileClass, UnitClass, computeCampBorders, computeDistrictBorders });
    // 界面刷新属于客户端职责，不进 engine
    gameState.cardStackExpanded = false;
    if (!options.preserveClientUi) clearselection();
    updateStatsPanel();
    updateUI();
    updateButtonColors();
    invalidateBoard();
}

// ==== 即时通知横幅 ====
let _notifyTimer = null;
let _notifyPersistent = false;

function _showNotifyBanner(icon, text, type, persistent = false) {
    const el = document.getElementById('notificationBanner');
    if (!el) return;
    if (_notifyTimer) clearTimeout(_notifyTimer);

    // 清除旧类型样式
    el.classList.remove('notify-info', 'notify-success', 'notify-warn', 'notify-error');

    el.children[0].textContent = icon;
    el.children[1].textContent = text;
    el.classList.add('visible', `notify-${type}`);

    _notifyPersistent = persistent;
    if (!persistent) {
        _notifyTimer = setTimeout(() => _dismissNotifyBanner(), 2500);
    }
}

function _dismissNotifyBanner() {
    const el = document.getElementById('notificationBanner');
    if (!el) return;
    _notifyPersistent = false;
    if (_notifyTimer) clearTimeout(_notifyTimer);
    el.classList.remove('visible');
}

export function dismissToast() {
    _dismissNotifyBanner();
}

// 在规则反馈入口区分操作者，不根据消息文字或样式过滤公共战报。
export function isLocalRuleActor(camp = gameState.currentCamp) {
    if (gameState._replayMode || gameState.aiActing) return false;
    const actor = normalizeCampKey(camp, gameState);
    if (!actor || actor === 'neutral') return false;
    const controller = gameState.factions?.[actor]?.controller;
    if (controller === 'ai' || controller === 'scripted') return false;
    const local = isNetworkGame() && !gameState.campaignMode
        ? getRoleCamp(gameState, getMyRole())
        : getLocalPlayerCamp(gameState);
    return actor === normalizeCampKey(local, gameState);
}

export function notifyRule(text, type = 'info', camp = gameState.currentCamp) {
    if (isLocalRuleActor(camp)) notify(text, type);
}

export function notify(text, type = 'info', persistent = false) {
    if (gameState.aiActing && type === 'error') return;
    const cfg = { success: ['✓', 'success'], error: ['!', 'error'], info: ['i', 'info'], warn: ['⚠', 'warn'] };
    const [icon, cssType] = cfg[type] || cfg.info;
    _showNotifyBanner(icon, text, cssType, persistent);
}

// ==== 对策卡选择目标横幅 ====
export function showTargetingBanner(text) {
    const el = document.getElementById('cardTargetingBanner');
    if (!el) return;
    el.children[0].textContent = '🎯';
    el.children[1].textContent = text;
    el.classList.add('visible');
}

export function hideTargetingBanner() {
    const el = document.getElementById('cardTargetingBanner');
    if (!el) return;
    el.classList.remove('visible');
}

export function resolveUnitById(id) {
    for (const tile of gameState.tiles) {
        if (tile.unit && tile.unit.id === id) return tile.unit;
    }
    return null;
}

// ===== 远程状态同步（联机模式收到对手操作时调用） =====================
export function applyRemoteState(data, HexTileClass, UnitClass) {
    // 对局快照会重建 Tile / Unit 实例；观察目标属于纯本地 UI 状态，必须先以稳定 ID/坐标保存。
    const inspectionTarget = gameState.inspectionTarget || _getLegacyInspectionTarget();
    const fireVisuals = new Map();
    const airdropLandings = new Map();
    const cultureMotions = new Map();
    for (const { unit } of gameState.tiles) {
        if (unit && (unit._fireSeaVisual || unit._fireSeaVisualDelayUntil)) fireVisuals.set(unit.id, unit);
        if (unit?._airdropLandAt) airdropLandings.set(unit.id, unit._airdropLandAt);
        if (unit?._cultureStrikeMotion) cultureMotions.set(unit.id, unit._cultureStrikeMotion);
    }
    deserializeState(data, HexTileClass, UnitClass, { preserveClientUi: true });
    for (const tile of gameState.tiles) {
        const { unit } = tile;
        const previous = fireVisuals.get(unit?.id);
        if (previous?._fireSeaVisual) unit._fireSeaVisual = previous._fireSeaVisual;
        if (previous?._fireSeaVisualDelayUntil) unit._fireSeaVisualDelayUntil = previous._fireSeaVisualDelayUntil;
        const motion = cultureMotions.get(unit?.id);
        const dest = motion?.path.at(-1);
        if (dest?.q === tile.q && dest.r === tile.r) unit._cultureStrikeMotion = motion;
        if (!unit || !airdropLandings.has(unit.id)) continue;
        unit._airdropLandAt = airdropLandings.get(unit.id);
        unit._airdropWaiting = false;
    }

    // 旧实例计算出的行动范围和卡牌目标均不可复用；输入层会在恢复观察目标后，
    // 按当前回合与新 Unit/Tile 实例判断是否需要重新计算本地行动范围。
    gameState.selectedUnit = null;
    gameState.selectedCityTile = null;
    gameState.selectedTile = null;
    gameState.movableTiles = [];
    gameState.attackableTiles = [];
    gameState.chainAttackTiles = [];
    gameState.chainAttackPlans = new Map();
    gameState.pendingChainAttack = null;
    gameState.moveParents = new Map();
    gameState._fogSafeMovablePreview = null;
    gameState.selectedInstallation = null;
    gameState.cardTargeting = null;

    gameState.inspectionTarget = inspectionTarget;
    const tile = refreshInspectionSelection();
    emit('client:inspectionRestored', tile);
}
