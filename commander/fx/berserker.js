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
    c.lineJoin = 'round';
    for (const {tile,unit,pool} of [
        ...qixueTargets(s,u,origin,target), ...qixueStructureTargets(s,u,origin,target)
    ]) {
        if (unit ? !isUnitVisibleToCamp(unit,viewer,s)||campaignProtected(s,tile,unit)
            : !isTileVisible(tile,viewer,s)||campaignProtected(s,tile)||campaignProtected(s,pool)) continue;
        drawHexagonOutline(c, tile.x, tile.y, HEX_SIZE - 2, '#ff715dcc', 2);
    }
    c.restore();
}

// 刀锋移动 248ms；命中时只让刀面顿一下，不暂停棋盘、粒子或伤害结算。
// 命中时刻取下方二次缓出的反函数。沿用攻击包，不重查可能已被移走的单位。
const sweepMs = 248, holdMs = 32;
function slashContacts(e, angle) {
    const hits = [];
    if (!e.isCitySiege && (e.qixueHpDamage ?? e.attackDmg) > 0) {
        hits.push({ x: 0, y: 0, dir: angle, at: 0, isCrit: e.isCrit });
    }
    for (const hit of e.berserkerSplash || []) {
        if (hit.dodged || !((hit.hpDamage ?? hit.dmg) > 0) || !Number.isFinite(hit.x + hit.y)) continue;
        const x = hit.x - e.x, y = hit.y - e.y;
        const dir = Math.atan2(y, x), a = dir - angle;
        const fraction = Math.min(1, Math.max(0, .5 + Math.atan2(Math.sin(a), Math.cos(a)) / (2 * arc)));
        hits.push({ x, y, dir, at: sweepMs * (1 - Math.sqrt(1 - fraction)),
            isCrit: hit.isCrit, structure: hit.structure });
    }
    // 尽量在首个扫中的敌军处顿刃；只有主击时，跟随棋子突进到顶的瞬间。
    const holdAt = Math.min(...hits.map(h => h.at > 1 ? h.at : 36));
    for (const hit of hits) if (hit.at > holdAt) hit.at += holdMs;
    return { hits, holdAt };
}

// 细长的朱红碎芒混几颗短粒，沿刃面朝外散开。局部坐标跟随棋盘缩放；
// 固定弧度、距离和长宽，回放不抽取随机数，也不往全局粒子队列塞延时器。
const flecks = [
    [-1.22, 19, 2, 1.2], [-.87, 31, 7, 1.6], [-.55, 24, 4, 1.4],
    [-.36, 34, 2, 1.1], [-.14, 40, 10, 2], [.19, 28, 5, 1.7],
    [.47, 36, 3, 1.3], [.71, 30, 8, 1.4], [1.08, 22, 3, 1.2]
].map(([a, radius, len, width]) => [Math.cos(a), Math.sin(a), radius, len, width]);

function drawContact(c, hit, age, still) {
    if (age < 0 || age >= 200) return;
    const p = age / 200;
    c.save();
    c.translate(hit.x, hit.y);
    c.rotate(hit.dir + .32);
    if (!still && !hit.structure) {
        const lift = 1 - (1 - p) ** 2;
        c.save();
        c.globalAlpha *= Math.min(1, 2 * (1 - p));
        c.strokeStyle = '#81051b';
        c.lineWidth = 1;
        c.fillStyle = '#ff1934';
        c.beginPath();
        for (const [dx, dy, radius, len, width] of flecks) {
            const r = 4 + radius * lift, trail = len * (1 - .68 * p);
            const x = dx * r, y = dy * r, w = width * (1 - .55 * p);
            c.moveTo(x - dx * trail, y - dy * trail);
            c.lineTo(x - dy * w, y + dx * w);
            c.lineTo(x + dx * w, y + dy * w);
            c.lineTo(x + dy * w, y - dx * w);
            c.closePath();
        }
        c.stroke();
        c.fill();
        c.restore();
    }
    // 先窄白切口，再让飞屑露出来。结构只显示切口，减弱动态时保留静态刀痕。
    const strength = still ? 1 : Math.max(0, 1 - age / 108);
    if (strength > 0) {
        const size = (hit.isCrit ? 16 : 12) * (.6 + .4 * strength);
        c.globalAlpha *= strength;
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
    }
    c.restore();
}

// 以目标为圆心的 240° 刀锋恰好掠过五个邻格的中心。刀面从近侧
// 缺口处的出刀点张开，缺口始终对着攻击来源（远攻也只斩目标附近）。
function drawSlash(c, e, p, elapsed) {
    const travel = elapsed - Math.max(0, Math.min(holdMs, elapsed - e.holdAt));
    const sweep = e.still ? 1 : 1 - Math.pow(1 - Math.min(1, travel / sweepMs), 2);
    const head = -arc + 2 * arc * sweep;
    const opacity = 1 - Math.max(0, (p - .55) / .45);
    const radius = step * (e.still ? 1 : .98 + .10 * travel / 480);
    c.save();
    c.translate(e.x, e.y);
    c.save();
    c.globalAlpha *= opacity;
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

    if (e.still) c.globalAlpha *= opacity;
    for (const hit of e.hits) drawContact(c, hit, e.still ? 0 : elapsed - hit.at, e.still);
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
            x: e.x, y: e.y, isCrit: e.isCrit, angle, ...slashContacts(e, angle),
            splash: e.berserkerSplash?.length, siege: e.isCitySiege,
            start: performance.now() + (e.qixueImpactMs || 0), still: quiet(), struck: false
        });
    });
    registerFxLayer('combatFx', (c, now) => {
        for (let i = slashes.length - 1; i >= 0; --i) {
            const e = slashes[i];
            const elapsed = now - e.start, p = elapsed / (e.still ? 340 : 480);
            if (p < 0) continue;
            if (p >= 1) { slashes.splice(i, 1); continue; }
            if (!e.struck) {
                e.struck = true;
                if (e.splash) playSound('explosion');
                if (!e.still && (e.siege || e.hits.length)) triggerScreenShake(8, 260);
            }
            drawSlash(c, e, p, elapsed);
        }
    });
}
