import { drawUnitBadge, UNIT_BADGE_RADIUS, UNIT_BADGE_CENTER_Y } from '../unitBadgeRenderer.js';

// Settle only the static sphere. Evade ghosts, health interpolation, status
// rings and command portraits continue to be rendered at native frame rate.
const sprites = new Map();
const half = 26, side = half * 2, limit = 72;
let quotaFrame = -1, builds = 0;
function clearCache() {
    for (const sprite of sprites.values()) sprite.close?.();
    sprites.clear();
}
globalThis.document?.fonts?.addEventListener('loadingdone', clearCache);

export function drawStableCampaignBadge(ctx, o, frame) {
    if (o.flagImage || o.flagUrl || o.emblemOnly || o.centerY !== UNIT_BADGE_CENTER_Y ||
        o.radius !== UNIT_BADGE_RADIUS || ctx.globalAlpha !== 1 ||
        ctx.globalCompositeOperation !== 'source-over' || ctx.filter !== 'none' || ctx.shadowBlur ||
        !ctx.getTransform) return false;
    const t = ctx.getTransform();
    const density = Math.ceil(Math.max(Math.hypot(t.a,t.b), Math.hypot(t.c,t.d)));
    if (!(density >= 1 && density <= 4)) return false;
    const c = o.flagColors || {};
    const key = [density,c.main,c.light,c.dark,o.relationColor,o.glyph,o.waterColor,
        o.royalBadge,o.hpRatio,o.shieldRatio].join('|');
    let sprite = sprites.get(key);
    if (!sprite) {
        if (frame !== quotaFrame) { quotaFrame = frame; builds = 0; }
        if (builds >= 4) return false;
        builds++;
        const size = side * density;
        const canvas = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(size,size) : document.createElement('canvas');
        canvas.width = canvas.height = size;
        const c2 = canvas.getContext('2d');
        if (!c2) return false;
        c2.setTransform(density,0,0,density,half*density,half*density);
        drawUnitBadge(c2,o);
        sprite = canvas.transferToImageBitmap?.() || canvas;
        if (sprites.size >= limit) {
            const first = sprites.keys().next().value;
            sprites.get(first).close?.(); sprites.delete(first);
        }
        sprites.set(key,sprite);
    }
    ctx.drawImage(sprite,-half,-half,side,side);
    return true;
}
