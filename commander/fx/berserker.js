// 狂战士：血怒辉光、泣血目标预览与扇斩。剧情 / 对战 / 回放共用。
import { HEX_SIZE, drawHexagonOutline, settings } from '../../js/config.js';
import { gameState, getViewingCamp } from '../../js/state.js';
import { registerFxLayer, registerFxListener } from '../../js/fxRegistry.js';
import { spawnCommanderSkillEffect, triggerScreenShake } from '../../js/effects.js';
import { playSound } from '../../js/audio.js';
import { areCommanderMechanicsSuppressed } from '../../rules/movement.js';
import { isTileVisible, isUnitVisibleToCamp } from '../../rules/visibility.js';
import { campaignProtected } from '../../rules/campaignCombat.js';
import { isSiegeableCityTile } from '../../rules/citySiege.js';
import { qixueFacing, qixueTargets, qixueStructureTargets } from '../../rules/qixue.js';

const motion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
const quiet = () => settings.reducedMotion || motion?.matches || settings.performanceProfile === 'low';
const step = Math.sqrt(3) * HEX_SIZE;
const arc = 2 * Math.PI / 3;

function _drawBerserkerAura(ctx, now) {
    const viewer = getViewingCamp();
    const time = now / 1000;
    for (const tile of gameState.tiles) {
        const u = tile.unit;
        if (!u || u.commander !== 'berserker' || u.hp >= u.maxHp || !isUnitVisibleToCamp(u, viewer, gameState)) continue;
        const pos = u.getVisualPos();
        const vx = pos.x, vy = pos.y;

        const hpLostPct = ((u.maxHp - u.hp) / u.maxHp) * 100;
        const stacks = Math.min(50, Math.floor(hpLostPct / 1.5));
        if (stacks <= 0) continue;

        ctx.save();
        const intensity = stacks / 50;
        const ragePulse = quiet() ? .5 : (Math.sin(time * 6 * Math.PI) + 1) / 2;
        const rageAlpha = (0.15 + ragePulse * 0.25) * intensity;
        const rageR = HEX_SIZE + 3 + ragePulse * 5 * intensity;
        drawHexagonOutline(ctx, vx, vy, rageR, `rgba(255,40,0,${rageAlpha})`, 2 + intensity);
        drawHexagonOutline(ctx, vx, vy, rageR + 3, `rgba(255,100,40,${rageAlpha * 0.5})`, 1 + intensity * 0.5);
        ctx.restore();
    }
}

function drawPreview(c) {
    const s = gameState, u = s.selectedUnit;
    if (!u?._berserkerQixue || u.commander !== 'berserker' || u.type === 'carrier' || !u.canAct
        || u.isNewRecruit || u.camp !== s.currentCamp || areCommanderMechanicsSuppressed(u)
        || s._campaignInputLock || s._replayMode || s.aiActing || s.cardTargeting || s.gameOver) return;
    const pending = s.pendingChainAttack?.unit === u ? s.pendingChainAttack : null;
    const target = pending ? pending.targetUnit?.tile || pending.targetTile : s.hoveredTile;
    const viewer = getViewingCamp();
    if (!target || (target.unit ? !isUnitVisibleToCamp(target.unit,viewer,s)
        : !isTileVisible(target,viewer,s)||!isSiegeableCityTile(u,target,s))) return;
    if(campaignProtected(s,target,target.unit))return;
    // 连招按移至落点后的攻击朝向预览，不是按行军前的起点。
    const origin = pending ? pending.viaTile : s.chainAttackTiles?.includes(target)
        ? s.chainAttackPlans?.get(target) : s.attackableTiles.includes(target) ? u.tile : null;
    if (!origin) return;
    c.save();
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = 'bold 11px system-ui';
    c.lineJoin = 'round';
    for (const {tile,unit,pool,multiplier} of [
        ...qixueTargets(s,u,origin,target), ...qixueStructureTargets(s,u,origin,target)
    ]) {
        if (unit ? !isUnitVisibleToCamp(unit,viewer,s)||campaignProtected(s,tile,unit)
            : !isTileVisible(tile,viewer,s)||campaignProtected(s,tile)||campaignProtected(s,pool)) continue;
        drawHexagonOutline(c, tile.x, tile.y, HEX_SIZE - 2, '#ff715dcc', 2);
        const label = Math.round(multiplier * 100) + '%', y = tile.y + HEX_SIZE * .68;
        c.strokeStyle = '#380915';
        c.lineWidth = 3;
        c.strokeText(label, tile.x, y);
        c.fillStyle = '#ffe4ba';
        c.fillText(label, tile.x, y);
    }
    c.restore();
}

// 以目标为圆心的 240° 刀锋恰好掠过五个邻格的中心。刀面从近侧
// 缺口处的出刀点张开，缺口始终对着攻击来源（远攻也只斩目标附近）。
function drawSlash(c, e, p) {
    const sweep = e.still ? 1 : 1 - Math.pow(1 - Math.min(1, p / .59), 2);
    const head = -arc + 2 * arc * sweep;
    const opacity = 1 - Math.max(0, (p - .55) / .45);
    const radius = step * (e.still ? 1 : .98 + .10 * p);
    c.save();
    c.translate(e.x, e.y);
    c.globalAlpha *= opacity;
    c.save();
    c.rotate(e.angle);
    const shade = c.createRadialGradient(0, 0, 0, 0, 0, radius + 7);
    shade.addColorStop(0, '#ff844a2b');
    shade.addColorStop(.54, '#8e082147');
    shade.addColorStop(.78, '#95031c8c');
    shade.addColorStop(.88, '#ff4029bf');
    shade.addColorStop(1, '#ff390000');
    c.beginPath();
    c.moveTo(-step * .69, 0);
    c.arc(0, 0, radius + 7, -arc, head);
    c.closePath();
    c.fillStyle = shade;
    c.fill();

    // 一条连续渐尖的刃脊；细外刃和炽白内刃沿同一曲线收束，不散射。
    c.lineCap = 'round';
    const rim = (r, width, color) => {
        c.beginPath();
        c.arc(0, 0, r, -arc, head);
        c.strokeStyle = color;
        c.lineWidth = width;
        c.stroke();
    };
    rim(radius, 5, '#d2232c');
    rim(radius, e.isCrit ? 3 : 2, '#ffbc68');
    if (!e.still) {
        rim(radius + 7, 1, '#ff8563a8');
        c.beginPath();
        c.arc(0, 0, radius, -arc, head);
        const tip = (r, a) => c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        for (let k = 20; k >= 0; --k) {
            const t = k / 20;
            tip(radius - 7 * Math.sin(t * Math.PI) * sweep, -arc + (head + arc) * t);
        }
        c.fillStyle = '#fff1cb';
        c.fill();
    }
    c.restore();

    // 仅真实命中的单位显示刀口，无单位/友军格不生成命中反馈。
    for (const hit of e.hits) {
        const dx = hit.x - e.x, dy = hit.y - e.y;
        const a = Math.atan2(dy, dx) - e.angle;
        if (!e.still && Math.atan2(Math.sin(a), Math.cos(a)) > head + .01) continue;
        const size = hit.isCrit ? 13 : 9;
        c.save();
        c.translate(dx, dy);
        c.rotate(Math.atan2(dy, dx) + .43);
        c.beginPath();
        c.moveTo(-size, 0);
        c.lineTo(1, -2.6);
        c.lineTo(size + 4, 0);
        c.lineTo(1, 2.6);
        c.closePath();
        c.fillStyle = '#fff4c9';
        c.strokeStyle = '#bc1d24';
        c.lineWidth = 1.3;
        c.stroke();
        c.fill();
        c.restore();
    }
    c.restore();
}

export function register() {
    registerFxLayer('ground', _drawBerserkerAura, 41);
    registerFxLayer('aboveUnits', drawPreview, 41);
    const slashes = [];
    registerFxListener('fx:qixueSlash', e => {
        if (e.dodged) return;
        const facing = qixueFacing({ q: e.fromQ, r: e.fromR }, e);
        const angle = facing >= 0 ? -facing * Math.PI / 3
            : Math.round(Math.atan2(e.y - e.fromY, e.x - e.fromX) * 3 / Math.PI) * Math.PI / 3;
        if (!Number.isFinite(angle + e.x + e.y)) return;
        spawnCommanderSkillEffect(e.fromX ?? e.x, e.fromY ?? e.y, '🩸', '泣血');
        slashes.push({
            x: e.x, y: e.y, isCrit: e.isCrit, angle, hits: e.berserkerSplash || [],
            start: performance.now() + (e.qixueImpactMs || 0), still: quiet(), struck: false
        });
    });
    registerFxLayer('combatFx', (c, now) => {
        for (let i = slashes.length - 1; i >= 0; --i) {
            const e = slashes[i];
            const p = (now - e.start) / (e.still ? 340 : 480);
            if (p < 0) continue;
            if (p >= 1) { slashes.splice(i, 1); continue; }
            if (!e.struck) {
                e.struck = true;
                if (e.hits.length) playSound('explosion');
                if (!e.still) triggerScreenShake(8, 260);
            }
            drawSlash(c, e, p);
        }
    });
}
