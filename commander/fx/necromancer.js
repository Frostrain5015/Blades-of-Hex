// 留魂用同一个「断环 / 兜帽」母题：咒印向内闭合，回魂则倒转、向外打开。
// 只在本局选了亡灵法师时载入。所有时间均从结算事件推导，不靠定时器或战斗 RNG。
import { soulRecallEffects, soulCurseEffects } from '../../js/effects.js';
import { gameState, getViewingCamp } from '../../js/state.js';
import { getPresentedTileVisibilityState } from '../../js/fogOfWar.js';
import { HEX_SIZE, hexPath } from '../../js/canvasRuntime.js';
import { settings } from '../../js/settingsRuntime.js';
import { UNIT_BADGE_CENTER_Y, UNIT_HUD_OUTER_RADIUS } from '../../js/unitBadgeRenderer.js';
import { registerFxLayer, registerFxUpdate } from '../../js/fxRegistry.js';

const TAU = Math.PI * 2;
const ink = '#0a1222', jade = '#1eaa87', mint = '#76ffcd', bone = '#efffdb', violet = '#8261bf';
const sat = t => Math.min(1, Math.max(0, t));
const ease = t => 1 - (1 - sat(t)) ** 3;
const fade = (t, a, b) => 1 - sat((t - a) / (b - a));
const visible = (tile, now) => !gameState.skirmishFog || (tile &&
    getPresentedTileVisibilityState(tile, getViewingCamp(), gameState, now) === 'visible');

function glow(c, x, y, r, color, alpha, ratio = 1) {
    if (alpha <= 0 || r <= 0) return;
    c.save();
    c.translate(x, y);
    c.scale(1, ratio);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, color);
    g.addColorStop(1, color + '00');
    c.globalAlpha *= alpha;
    c.fillStyle = g;
    c.fillRect(-r, -r, r * 2, r * 2);
    c.restore();
}

function trace(c, color, width) {
    c.lineWidth = width;
    c.strokeStyle = color;
    c.stroke();
}

function lozenge(c, x, y, rx, ry, color) {
    c.beginPath();
    c.moveTo(x, y - ry); c.lineTo(x + rx, y);
    c.lineTo(x, y + ry); c.lineTo(x - rx, y);
    c.closePath();
    c.fillStyle = color;
    c.fill();
}

// 断开的金属护圈，内缘露出鬼火。投影在地面上，不是正面 HUD。
function seal(c, radius, angle, aperture) {
    c.save();
    c.scale(1, aperture);
    c.rotate(angle);
    for (let i = 0; i < 3; i++) {
        c.rotate(TAU / 3);
        c.beginPath();
        c.arc(0, 0, radius, 0.15, 1.91);
        trace(c, ink, 3.4);
        trace(c, mint, 1.05);
        c.beginPath();
        c.arc(0, 0, radius - 3.1, 0.32, 1.55);
        trace(c, jade, 1.4);
        lozenge(c, radius, 0, 3.4, 2.2, ink);
        lozenge(c, radius, 0, 2.1, 1.3, bone);
    }
    c.restore();
}

// 尖兜帽下只有两点眼光。下摆化作反向翻卷的缕带，避免套用表情字形。
function wraith(c, x, y, k, bend, bright) {
    c.save();
    c.translate(x, y);
    c.scale(k, k);
    c.beginPath();
    c.moveTo(-8, 7);
    c.bezierCurveTo(-5, 0, -10, -5, 0, -11);
    c.bezierCurveTo(9, -7, 5, 0, 9, 5);
    c.quadraticCurveTo(5, 4, 4, 2);
    c.quadraticCurveTo(4, 8, bend, 13);
    c.quadraticCurveTo(-3, 10, -4, 4);
    c.closePath();
    const robe = c.createLinearGradient(0, -10, 0, 12);
    robe.addColorStop(0, bright ? bone : mint);
    robe.addColorStop(0.44, jade);
    robe.addColorStop(1, '#245c7100');
    c.fillStyle = robe;
    c.fill();
    trace(c, ink, 1.1);
    c.beginPath();
    c.moveTo(-5.4, 3);
    c.quadraticCurveTo(-5, -4, 0, -7.5);
    c.quadraticCurveTo(6, -4, 5.5, 3.8);
    c.quadraticCurveTo(1, 2, bend * 0.55, 10);
    c.quadraticCurveTo(-3, 5, -2.8, 2);
    c.fillStyle = ink;
    c.fill();
    for (const s of [-1, 1]) {
        c.beginPath();
        c.moveTo(3.7 * s, -2.3); c.lineTo(s, -1.4);
        trace(c, bone, 1.35);
    }
    c.restore();
}

function drawMarks(c, now) {
    if (!gameState._soulMarks?.length) return;
    for (const mark of gameState._soulMarks) {
        const t = gameState.tileMap?.get(mark.q + ',' + mark.r);
        if (!t || !visible(t, now)) continue;
        const pulse = settings.reducedMotion ? 0 : Math.sin(now * 0.0027 + mark.q - mark.r);
        c.save();
        c.translate(t.x, t.y);
        c.fillStyle = '#0a674e35';
        hexPath(c, 0, 0, HEX_SIZE - 1);
        c.fill();
        trace(c, '#185147ac', 2.2);
        trace(c, '#83ffbbbd', 0.95);
        if (!t.unit) {
            glow(c, 0, 3, 20, ink, 0.85, 0.65);
            seal(c, 14 + pulse, mark.r + pulse * 0.12, 0.58);
            wraith(c, 0, -3 + pulse * 1.6, 0.87, pulse * 2, false);
        }
        c.restore();
    }
}

// 收束后甩出的薄片；回魂时位置改从地面向上倒流。
function flecks(c, p, rising, seed) {
    if (settings.reducedMotion || p <= 0 || p >= 1) return;
    const count = Math.round((rising ? 21 : 16) * sat(settings.particleDensity ?? 1));
    c.save();
    c.globalAlpha *= fade(p, 0.35, 1);
    for (let i = 0; i < count; i++) {
        const a = seed + 2.4 * i;
        const r = 5 + (18 + i % 6 * 3.1) * ease(p);
        const x = rising ? (19 + i % 5) * Math.cos(a + p * 0.8) : Math.cos(a) * r;
        const y = rising ? 11 - p * (27 + i % 7 * 7) : Math.sin(a) * r * 0.85 + p * p * 5;
        lozenge(c, x, y, 0.72 + i % 3 * 0.19, 1.4 + (1 - p) * 2, [mint, bone, ink][i % 3]);
    }
    c.restore();
}

function curseFloor(c, t, quiet) {
    const p = quiet ? 0 : ease(t / 300);
    c.globalAlpha *= fade(t, 135, 470);
    glow(c, 0, 0, 41, ink, 0.96);
    glow(c, 0, 1, 33, violet, 0.65);
    seal(c, UNIT_HUD_OUTER_RADIUS + 7 - p * 6, 1 - p * 0.94, 0.94);
}

// 四枚镰形钩从球面两侧扣进来，咬合处闪过一条骨白裂痕。
// 受击帧已显出刀口，前 60ms 紧咬，随后才放开、抽离魂影。
function curseFront(c, t, quiet, killed) {
    const release = quiet ? 0 : ease((t - 64) / 285);
    c.save();
    c.globalAlpha *= fade(t, 65, 305);
    glow(c, 0, 0, 24, mint, quiet ? 0.32 : 0.72 * fade(t, 36, 170));
    for (const side of [-1, 1]) {
        c.save();
        c.scale(side, 1);
        c.translate(8 * release, -6 * release);
        c.rotate(release * 0.42);
        for (let i = 0; i < 2; i++) {
            c.beginPath();
            c.moveTo(9, 19);
            c.bezierCurveTo(27, 9, 25, -13, 6, -17);
            c.bezierCurveTo(19, -9, 18, 6, 9, 19);
            c.fillStyle = ink;
            c.fill();
            trace(c, mint, 1.15);
            c.beginPath();
            c.moveTo(21, 4); c.quadraticCurveTo(19, -9, 6, -17);
            trace(c, bone, 1.1);
            c.translate(0, 8); c.scale(0.8, 0.69);
        }
        c.restore();
    }
    c.beginPath();
    c.moveTo(-13, 12); c.lineTo(-2, -1); c.lineTo(1, 1); c.lineTo(13, -12);
    trace(c, ink, 4.7); trace(c, mint, 2.9); trace(c, bone, 1.1);
    c.restore();
    if (quiet) return;
    flecks(c, (t - 52) / 430, false, 1.7);
    const p = sat((t - 68) / 557);
    if (p <= 0 || p >= 1) return;
    c.globalAlpha *= sat(p * 5) * fade(p, 0.47, 1);
    // 旗杆在左上，伤害字从正上方升起；把魂影拉向右肩，避开两者。
    const x = 21 * Math.sin(ease(p) * 2.05), y = -4 - (killed ? 46 : 34) * ease(p);
    c.beginPath(); c.moveTo(3, 7);
    c.bezierCurveTo(13, 2, x - 12, y + 12, x, y);
    trace(c, '#142338bc', 7 * (1 - p));
    trace(c, mint, 1.5 * (1 - p));
    glow(c, x, y, 19, jade, 0.9);
    wraith(c, x, y, (killed ? 1.25 : 1.05) * (1 - p * p * 0.68), 7 * Math.sin(p * 6), true);
}

// 法师点亮魂印，青白引线沿弧线飞往原有阵亡格。两端都在视野中才画路径。
function conduit(c, fx, t, quiet, now) {
    if (!visible(fx.origin, now) || t < 0 || t > fx.landMs) return;
    const { fromX, fromY, toX, toY } = fx;
    const dx = toX - fromX, dy = toY - fromY;
    const d = Math.hypot(dx, dy) || 1;
    const p = sat((t - 85) / (fx.landMs - 162));
    c.save();
    c.translate(fromX, fromY);
    c.globalAlpha *= fade(t, 90, quiet ? 190 : 340);
    glow(c, 0, 0, 34, mint, 0.58);
    seal(c, 23 + (quiet ? 0 : p * 6), quiet ? 0 : -p, 0.95);
    c.restore();
    if (quiet || p <= 0) return;
    const head = p * p * (3 - 2 * p);
    const arc = Math.min(d * 0.4, 67);
    const trail = Math.min(0.94, 137 / d);
    const sx = dx < 0 ? -1 : 1;
    const point = (u, offset) => {
        const bend = Math.sin(u * Math.PI) * arc * sx;
        return [fromX + u * dx + dy / d * (bend - offset), fromY + u * dy - dx / d * (bend - offset)];
    };
    c.save();
    c.globalAlpha *= fade(t, fx.landMs - 92, fx.landMs - 25);
    c.lineCap = 'round';
    for (let arm = -1; arm <= 1; arm++) {
        c.beginPath();
        for (let i = 0; i <= 16; i++) {
            const s = i / 16;
            const u = Math.max(0, head - (1 - s) * trail);
            const offset = arm * 7 * Math.sin(2 * Math.PI * s + t / 95) * Math.sin(Math.PI * s);
            const [x, y] = point(u, offset);
            if (!i) c.moveTo(x, y); else c.lineTo(x, y);
        }
        trace(c, arm ? '#12293bb5' : ink, arm ? 3.2 : 5.3);
        trace(c, arm ? jade : mint, arm ? 1.4 : 2.7);
        if (!arm) trace(c, bone, 0.85);
    }
    const [hx, hy] = point(head, 0);
    glow(c, hx, hy, 16, mint, 0.84);
    c.translate(hx, hy);
    c.rotate(Math.atan2(dy - dx / d * arc * sx * Math.cos(head * Math.PI) * Math.PI,
        dx + dy / d * arc * sx * Math.cos(head * Math.PI) * Math.PI));
    lozenge(c, 0, 0, 10, 3.9, bone);
    c.restore();
}

// 墓门并非一根直柱：中心下陷，两翼从印记底部卷起，抵达时向左右撕开。
function gate(c, t, quiet) {
    const spread = quiet ? 0.45 : ease(t / 330);
    const rise = quiet ? 0.42 : ease((t + 153) / 214);
    c.globalAlpha *= sat((t + 226) / 95) * fade(t, 78, 426);
    glow(c, 0, 8, 36, ink, 0.95, 0.83);
    glow(c, 0, 3, 34, jade, 0.86, 1.18);
    c.save();
    c.translate(0, 12);
    c.beginPath();
    c.ellipse(0, 0, 21, 9, 0, 0, TAU);
    c.fillStyle = ink; c.fill();
    seal(c, 22 + 5 * spread, quiet ? 0.68 : t / 260, 0.47);
    c.restore();
    if (quiet) return;
    for (const side of [-1, 1]) {
        c.save();
        c.scale(side, 1);
        const edge = 9 + 16 * spread;
        const peak = 10 - (38 + side * 6) * rise;
        c.beginPath();
        c.moveTo(0, 17);
        c.bezierCurveTo(29, 11, edge - 6, peak + 13, edge + 8, peak - 9);
        c.quadraticCurveTo(edge - 8, peak + 2, edge - 7, peak + 11);
        c.lineTo(edge - 11, peak + 5);
        c.quadraticCurveTo(edge - 11, 4, 0, 17);
        const veil = c.createLinearGradient(0, peak - 6, 0, 17);
        veil.addColorStop(0, '#14142900');
        veil.addColorStop(0.38, '#0d1a32e6');
        veil.addColorStop(0.9, '#1f8a7c');
        veil.addColorStop(1, mint);
        c.fillStyle = veil; c.fill();
        c.beginPath();
        c.moveTo(0, 17);
        c.bezierCurveTo(29, 11, edge - 6, peak + 13, edge + 8, peak - 9);
        trace(c, mint, 1.35);
        c.restore();
    }
    flecks(c, (t + 152) / 553, true, 0.25);
}

function materialize(c, t, quiet) {
    if (t < 0) {
        c.globalAlpha *= fade(t, -45, 0);
        const p = quiet ? 0.72 : ease((t + 303) / 285);
        wraith(c, 0, -3 - p * 4, 0.87 + 0.53 * p, 1.4, true);
        return;
    }
    c.save();
    c.globalAlpha *= fade(t, 55, 272);
    const p = quiet ? 0 : ease(t / 250);
    // 一道上移的青色反光横扫新棋子；下沿仍从深色的门内升起。
    c.save();
    c.beginPath(); c.arc(0, UNIT_BADGE_CENTER_Y, UNIT_HUD_OUTER_RADIUS, 0, TAU); c.clip();
    const y = quiet ? 3 : 16 - 39 * p;
    const glaze = c.createLinearGradient(0, y - 15, 0, y + 37);
    glaze.addColorStop(0, '#82fbec00');
    glaze.addColorStop(0.26, '#c6ffebb0');
    glaze.addColorStop(0.30, '#edfffff5');
    glaze.addColorStop(0.39, '#26b99a70');
    glaze.addColorStop(1, '#30226600');
    c.fillStyle = glaze; c.fillRect(-21, -21, 42, 43);
    c.restore();
    c.beginPath(); c.ellipse(0, 12 + 6 * p, 22 + 4 * p, 9, 0, 0, Math.PI);
    trace(c, ink, 3.7); trace(c, mint, 1.9); trace(c, bone, 0.75);
    if (!quiet) {
        c.globalAlpha *= fade(t, 27, 128);
        glow(c, 0, 6, 36, mint, 0.74, 0.37);
        lozenge(c, 0, 6, 31, 1.7, bone);
    }
    c.restore();
}

function drawRites(c, now, front) {
    if (!soulCurseEffects.length && !soulRecallEffects.length) return;
    const quiet = settings.reducedMotion;
    for (const fx of soulCurseEffects) {
        const t = now - fx.startTime;
        if (t < 0 || t >= fx.duration || !visible(fx.tile, now)) continue;
        c.save();
        c.translate(fx.tile.x, fx.tile.y + UNIT_BADGE_CENTER_Y);
        if (front) curseFront(c, t, quiet, fx.killed);
        else curseFloor(c, t, quiet);
        c.restore();
    }
    for (const fx of soulRecallEffects) {
        const t = now - fx.startTime;
        if (t < 0 || t >= fx.duration || !visible(fx.destination, now)) continue;
        if (!front) conduit(c, fx, t, quiet, now);
        c.save();
        c.translate(fx.toX, fx.toY);
        if (!front) gate(c, t - fx.landMs, quiet);
        else {
            // 诅咒击杀后同一枚印记可立即回魂。让刀口先退场，避免两道魂影叠在一起。
            if (fx.afterCurse) c.globalAlpha *= sat((t - fx.landMs + 275) / 115);
            materialize(c, t - fx.landMs, quiet);
        }
        c.restore();
    }
}

function expire(list, now) {
    for (let i = list.length - 1; i >= 0; i--) {
        if (now - list[i].startTime >= list[i].duration) list.splice(i, 1);
    }
}

export function register() {
    registerFxUpdate((_, now) => {
        expire(soulRecallEffects, now);
        expire(soulCurseEffects, now);
    });
    registerFxLayer('ground', drawMarks, 50);
    registerFxLayer('underUnits', (c, now) => drawRites(c, now, false));
    registerFxLayer('badgeLight', (c, now) => drawRites(c, now, true));
}
