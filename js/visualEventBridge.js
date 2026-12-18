// Browser-only bridge from domain events to Canvas effects.
// Engine modules emit descriptive events and never import this file.
import { on } from './eventBus.js';
import { MAGIC_DAMAGE } from '../rules/damageTypes.js';
import {
    spawnExplosionParticles,
    spawnHealParticles,
    triggerHealFlash,
    triggerScreenShake,
    spawnCommanderSkillEffect,
    spawnMoraleEffect, spawnConfusionMarker,
    triggerFactionMoraleFlash,
    spawnRankUpEffect,
    spawnSoulRecallEffect, soulCurseEffects,
    spawnCoinRain,
    spawnCelestineOracleBeam,
    spawnShieldBlockEffect,
    spawnFreeResistanceWave,
    spawnRingWave,
    spawnDirectionalParticles,
    spawnGuerrillaConcealmentFx,
    spawnGuerrillaAmbushFx
} from './effects.js';
import { playSound } from './audio.js';
import { CELESTINE_ORACLE_PULSE_TIMING } from '../rules/celestine.js';
import { CELESTINE_FACTION_SYNERGY } from '../rules/factionSynergies.js';
import { playAureliaOathPresentation } from './aureliaOathPresentation.js';
import { presentOrbitalAuthorization } from './orbitalAuthorizationFx.js';
import { settings } from './config.js';
import { playEagleSynergyPresentation } from './eagleSynergyPresentation.js';
import { playCelestineOraclePresentation } from './celestineOraclePresentation.js';
import { playTianhengBorrowDayPresentation } from './tianhengPresentation.js';
import { playNoctisBloodMoonPresentation } from './noctisBloodMoonPresentation.js';
import { spawnBloodMoonSlash } from './effects.js';
import { gameState, getViewingCamp, logMessage, updateUI } from './state.js';
import { getUnitDisplayName } from '../rules/units.js';
import { enqueueFloatText, enqueueResultFloatText } from './floatTexts.js';
import { presentUnitConcealment } from './concealmentFeedback.js';
import { resolveLegacyGuerrillaConcealment } from './legacyGuerrillaConcealment.js';
import { queueKmtStrongholdImpact } from './kmtStrongholdEffects.js';
import { getPresentedTileVisibilityState } from './fogOfWar.js';
import { FREE_RESISTANCE_EFFECT, isCampCulture } from '../rules/cultures.js';

on('fx:healFlash', ({ x, y }) => triggerHealFlash(x, y));
on('fx:healParticles', ({ x, y }) => spawnHealParticles(x, y));
on('fx:commanderSkill', ({ x, y, glyph, label }) => spawnCommanderSkillEffect(x, y, glyph, label));
on('fx:guerrillaConcealment', event => {
    const cue=resolveLegacyGuerrillaConcealment(gameState,event,getViewingCamp());
    if (!cue || !isHistoricalEffectVisible(cue.unit.tile)) return;
    const {x,y}=cue.unit.tile;
    spawnGuerrillaConcealmentFx(x,y);
    if (cue.needsFloat) presentUnitConcealment(gameState,cue.unit,{broadcast:false});
});
on('fx:guerrillaAmbush', ({ fromX, fromY, fromQ, fromR, x, y, q, r, dodged, wardBlocked, killed, retreatMp }) => {
    if (!isHistoricalEffectVisible({ q, r })) return;
    const fxOriginX = isHistoricalEffectVisible({ q: fromQ, r: fromR }) ? fromX : x;
    const fxOriginY = isHistoricalEffectVisible({ q: fromQ, r: fromR }) ? fromY : y;
    spawnGuerrillaAmbushFx(fxOriginX, fxOriginY, x, y, { dodged, wardBlocked, killed, retreatMp });
});
on('fx:morale', ({ unit }) => spawnMoraleEffect(unit));
on('fx:confusionMarker', spawnConfusionMarker);
on('fx:factionMorale', ({ color }) => triggerFactionMoraleFlash(color));
on('fx:explosion', ({ x, y, color, count }) => spawnExplosionParticles(x, y, color, count));
on('fx:screenShake', ({ strength, duration }) => triggerScreenShake(strength, duration));
on('fx:rankUp', ({ x, y, rank, unit }) => {
    spawnRankUpEffect(x, y, rank);
    if (isCampCulture(gameState, unit?.camp, 'jp') && isHistoricalEffectVisible(unit.tile)) {
        spawnRingWave(x, y, { color: '#e85668', maxRadius: 26, duration: 500, lineWidth: 2.4 });
    }
});
function showDefenseShield({ x, y, delayMs = 0, sound }) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const board=gameState.tiles;
    const paint=()=>{if(gameState.tiles===board)spawnShieldBlockEffect(x,y,sound);};
    if(delayMs>0) setTimeout(paint,delayMs); else paint();
}
// Genuine dodges use the unit silhouette; only blocks render a shield.
on('fx:shieldBlock',showDefenseShield);
on('fx:freeResistance', ({ q, r, x, y, delayMs = 0, affected = [] }) => {
    const paint = () => {
        const viewer = getViewingCamp();
        if (getPresentedTileVisibilityState({ q, r }, viewer, gameState) === 'visible') {
            spawnFreeResistanceWave(x, y);
            spawnCommanderSkillEffect(x, y, '⚜️', FREE_RESISTANCE_EFFECT.name, true, '#c2dfff');
        }
        for (const ally of affected) {
            if (getPresentedTileVisibilityState(ally, viewer, gameState) === 'visible') {
                spawnRingWave(ally.x, ally.y, {
                    color: '#c1efff', maxRadius: 32, duration: 620, lineWidth: 3.6, count: 2, glow: '#69baff'
                });
                spawnDirectionalParticles(ally.x, ally.y + 10, ally.x, ally.y, '#a4d7ff', 8);
                enqueueResultFloatText({
                    result: 'shield', x: ally.x, y: ally.y, q: ally.q, r: ally.r,
                    before: ally.shieldBefore ?? 0, after: ally.shieldAfter ?? FREE_RESISTANCE_EFFECT.shield, timeLeft: 1050
                }, { gs: gameState, broadcast: false });
            }
        }
    };
    if (delayMs > 0) setTimeout(paint, delayMs);
    else paint();
});
on('fx:marineLanding', ({ q, r, x, y, delayMs = 0 }) => {
    const paint = () => {
        if (getPresentedTileVisibilityState({ q, r }, getViewingCamp(), gameState) !== 'visible') return;
        spawnRingWave(x, y, { color: '#91e9f2', maxRadius: 26, duration: 410, lineWidth: 2, count: 2 });
        spawnDirectionalParticles(x, y + 12, x, y, '#c8f5f6', 9);
    };
    if (delayMs > 0) setTimeout(paint, delayMs);
    else paint();
});
on('fx:kmtStrongholdImpact', event => queueKmtStrongholdImpact(gameState, event));
function isHistoricalEffectVisible(tile) {
    return getPresentedTileVisibilityState(tile, getViewingCamp(), gameState) === 'visible';
}

on('fx:historicalPassive', event => {
    if (!event || !Number.isFinite(event.x) || !Number.isFinite(event.y) || !isHistoricalEffectVisible(event)) return;
    const { kind, x, y } = event;
    if (kind === 'usa') spawnRingWave(x, y, { color: '#80dbe5', maxRadius: 31, duration: 510, count: 2 });
    if (kind === 'britain') spawnRingWave(x, y, { color: '#eaca7b', maxRadius: 48, duration: 720, lineWidth: 2.5, count: 2 });
    if (kind === 'soviet') spawnDirectionalParticles(x - 14, y, x, y, '#c7e9fe', 9);
    if (kind === 'cpc') spawnDirectionalParticles(x, y + 11, x, y, '#e4ba73', 7);
    if (kind === 'kmt') spawnRingWave(x, y, { color: '#79afcf', maxRadius: 30, duration: 470, lineWidth: 2.5 });
});
on('audio:play', ({ soundName }) => playSound(soundName));
on('fx:aureliaOath', event => playAureliaOathPresentation(event));
// 天鹰【天基支援协议】：轨道补给走全屏 Hero；天基打击从跨过阈值的受击单位发出。
// 日志统一在此落地：同步结算路径由广播 relay，延迟结算路径两端各自确定性重算，
// 均经本桥，presentationEventId 由 Hero 层去重。
on('fx:eagleSynergy', event => {
    if (event?.kind === 'orbitalGrant') {
        const tile = event.triggerTile;
        const unit=tile && gameState.tileMap?.get(`${tile.q},${tile.r}`)?.unit;
        presentOrbitalAuthorization(gameState,event,{
            visible: tile && isHistoricalEffectVisible(tile), still:settings.reducedMotion===true,
            sourceUnit:unit?.id===tile?.unitId?unit:null
        });
        return;
    }
    const factionName = gameState.factions?.[event.campKey]?.name || '';
    logMessage(`📦 ${factionName}阵营被动【轨道补给】：天基平台完成战果核算，拨付$${event.goldAwarded}`);
    if (event.goldAwarded > 0) playEagleSynergyPresentation(event);
});
on('fx:orbitalAuthorizationSignal', () => playSound('commanderSkill'));
// 轨道补给结算节拍：向棋盘发放金币雨与 +$ 浮字（由后半段动画在对点时触发）
on('fx:eagleSupplyDrop', event => {
    const cities = (event.cities || [])
        .filter(city => Number.isFinite(city.x) && Number.isFinite(city.y));
    if (cities.length === 0 || !(event.goldAwarded > 0)) return;
    const now = performance.now();
    const payoutCity = cities[0];
    gameState.goldTexts.push({
        x: payoutCity.x, y: payoutCity.y,
        value: event.goldAwarded, prefix: '+', color: '#f5d76e', shadowColor: '#7fd0ff',
        timeLeft: 1600, lastUpdate: now
    });
    for (const city of cities) spawnCoinRain(city.x, city.y, 1);
});
// 天鹰计量实时刷新：战功/受创每次变动都需立即反映到 HUD 被动区与金币显示，
// 尤其是空袭落弹等延迟结算路径（不在常规 updateUI 节拍上）。按帧节流，AOE 只刷一次。
let eagleMeterUiPending = false;
on('fx:eagleMeterChanged', () => {
    if (eagleMeterUiPending) return;
    eagleMeterUiPending = true;
    requestAnimationFrame(() => {
        eagleMeterUiPending = false;
        updateUI();
    });
});
// 塞莱斯廷圣国【神谕】：阶段跃迁走全屏 Hero；脉冲表现走弹道+浮字。
on('fx:celestineOracle', event => {
    const factionName = gameState.factions?.[event.campKey]?.name || '';
    const stageNames = ['', '壹·神临', '贰·神启', '叁·神怒', '肆·神威', '伍·神灭'];
    const stageName = stageNames[event.stage] || `第${event.stage}阶段`;
    logMessage(`🔆 ${factionName}阵营被动【神谕】${stageName}：神临第${event.activeRounds}轮`);
    playCelestineOraclePresentation(event);
});
// 【神罚】/【赐福】脉冲：统一两段式——前半段神像蓄力+指引光束（静默，迷雾之上），
// 后半段弹着（浮字 + 音效 + 目标处爆发）。目标坐标由 q/r 经 tileMap 解析。
on('fx:celestineOraclePulse', event => {
    const factionName = gameState.factions?.[event.campKey]?.name || '';
    const statueOk = Number.isFinite(event.statueX) && Number.isFinite(event.statueY);
    const timing = CELESTINE_ORACLE_PULSE_TIMING;
    // 阶段跃迁时 Hero 动画正在播放，脉冲弹着延迟到 Hero 结束后再触发
    const heroDelayMs = event.stageChanged ? CELESTINE_FACTION_SYNERGY.hero.durationMs : 0;
    const resolvePoint = ref => {
        if (Number.isFinite(ref?.x) && Number.isFinite(ref?.y)) return { x: ref.x, y: ref.y };
        const tile = Number.isFinite(ref?.q) && Number.isFinite(ref?.r)
            ? gameState.tileMap?.get(`${ref.q},${ref.r}`) : null;
        return tile ? { x: tile.x, y: tile.y } : null;
    };

    const resolveUnitLabel = ref => { const tu = Number.isFinite(ref?.q) && Number.isFinite(ref?.r) ? gameState.tileMap?.get(`${ref.q},${ref.r}`)?.unit : null; const u = (tu && tu.id === ref?.unitId ? tu : null) || gameState.tiles?.find(t => t.unit?.id === ref?.unitId)?.unit; return u ? `${u.camp?.name || ''}${getUnitDisplayName(u)}` : (ref?.unitId || '目标单位'); };
    if (event.smite) {
        logMessage(`⚡ ${factionName}【神罚】→ 对 ${resolveUnitLabel(event.smite)} 造成 ${event.smite.dmg} 点魔法伤害${event.smite.killed ? '，将其消灭' : ''}`);
        const point = resolvePoint(event.smite);
        const smiteImpact = () => {
            if (point) {
                // 事件自复制路径（本地 emit 一次、远端经 payload 重 emit 一次）：不进广播捕获
                enqueueFloatText({
                    x: point.x, y: point.y,
                    value: event.smite.resolvedDamage ?? event.smite.dmg, damageType: MAGIC_DAMAGE, timeLeft: 1200
                }, { broadcast: false });
                spawnExplosionParticles(point.x, point.y, '#f5d76e', 18);
                spawnExplosionParticles(point.x, point.y, '#fff6d8', 10);
            }
            triggerScreenShake(event.smite.killed ? 6 : 4, event.smite.killed ? 260 : 180);
            playSound(event.smite.killed ? 'explosion' : 'lightning');
        };
        if (statueOk && point) {
            spawnCelestineOracleBeam(event.statueX, event.statueY, point.x, point.y, 'smite', heroDelayMs, timing);
            window.setTimeout(smiteImpact, heroDelayMs + timing.impactMs);
        } else {
            // 无神像锚点时降级为即时弹着（但阶段跃迁仍需延迟到 Hero 之后）
            if (heroDelayMs > 0) {
                window.setTimeout(smiteImpact, heroDelayMs);
            } else {
                smiteImpact();
            }
        }
    }
    if (event.shield && event.shield.amount > 0) {
        logMessage(`🛡️ ${factionName}【赐福】→ 对 ${resolveUnitLabel(event.shield)} 附加 ${event.shield.amount} 点护盾`);
        const point = resolvePoint(event.shield);
        const shieldImpact = () => {
            if (point) {
                // 赐福改为护盾跳字；事件自复制路径：不进广播捕获
                const before = event.shield.shieldBefore ?? 0;
                enqueueResultFloatText({
                    result: 'shield', before, after: before + event.shield.amount,
                    x: point.x, y: point.y, q: event.shield.q, r: event.shield.r, timeLeft: 1200
                }, { broadcast: false });
                spawnHealParticles(point.x, point.y);
            }
        };
        if (statueOk && point) {
            spawnCelestineOracleBeam(event.statueX, event.statueY, point.x, point.y, 'shield', heroDelayMs + timing.shieldFollowMs, timing);
            window.setTimeout(shieldImpact, heroDelayMs + timing.shieldFollowMs + timing.impactMs);
        } else {
            if (heroDelayMs > 0) {
                window.setTimeout(shieldImpact, heroDelayMs);
            } else {
                shieldImpact();
            }
        }
    }
});
// 天衡联邦【日月天衡】：发牌/Hero/远端重放均通过此事件触发全屏 Hero 动画+日珥特效。
on('fx:tianhengBorrowDay', event => {
    const factionName = gameState.factions?.[event.campKey]?.name || '';
    logMessage(`⚖️ ${factionName}发动阵营技能【日月天衡】：全军40点护盾+士气提升+暴击率提升+全图视野`);
    playTianhengBorrowDayPresentation(event);
});
// 诺克提斯【血月】：rising 时播 Hero 血月降临动画；每次放血绕目标播放环形斩击。
on('fx:noctisBloodMoonBleed', event => {
    if (event.rising) {
        const factionName = gameState.factions?.[event.campKey]?.name || '';
        logMessage(`🌑 ${factionName}血月降临——永夜·禁疗，全场低血量单位持续流血`);
        playNoctisBloodMoonPresentation(event);
    }
    if (Array.isArray(event.hits)) {
        for (const h of event.hits) {
            if (h.x == null) continue;
            spawnBloodMoonSlash(h.x, h.y, !!h.killed);
        }
    }
});
on('fx:hpDeltaTexts', ({ damage, healing }) => {
    // 事件自复制路径（救援链接动画两端各自触发）：不进广播捕获
    if (damage && Number.isFinite(damage.value) && damage.value > 0) {
        enqueueFloatText({
            x: damage.x,
            y: damage.y,
            value: damage.value,
            timeLeft: 900
        }, { broadcast: false });
    }
    if (healing && Number.isFinite(healing.value) && healing.value > 0) {
        enqueueFloatText({
            kind: 'heal',
            x: healing.x,
            y: healing.y,
            value: healing.value,
            timeLeft: 1000
        }, { broadcast: false });
    }
});
on('fx:soulRite', rite => {
    if (!rite || !Number.isFinite(rite.q) || !Number.isFinite(rite.r)) return;
    const dest = gameState.tileMap?.get(rite.q + ',' + rite.r);
    if (!dest) return;
    if (rite.kind === 'curse') {
        soulCurseEffects.push({ tile: dest, startTime: performance.now(), duration: 650, killed: rite.killed });
    } else if (rite.kind === 'recall') {
        const src = gameState.tileMap.get(rite.fromQ + ',' + rite.fromR);
        const unit = dest.unit;
        if (!src || !unit?._isSoulMinion || unit.id !== rite.unitId) return;
        unit._soulRecallLandAt = spawnSoulRecallEffect(src.x, src.y, dest.x, dest.y, src, dest);
    }
});
