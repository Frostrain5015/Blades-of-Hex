// Physical contact only. No state, damage resolution, screen filters or
// per-frame gradient/texture creation; the board supplies timing and visibility.
const DURATION_MS = 292;
const QUIET_MS = 176;
const MAX_CONTACTS = 32;
const SPARKS = [
    // local-space angle, travel, smoothed streak length, life
    [-1.06, 26, 9.5, 1.00], [0.64, 28, 9.0, 0.91],
    [-0.66, 24, 7.5, 0.79], [1.19, 22, 7.5, 0.88],
    [0.35, 34, 8.5, 0.96], [-1.66, 20, 5.0, 0.80],
    [-0.28, 32, 6.5, 1.00], [1.72, 17, 4.0, 0.75],
    [-1.92, 13, 4.0, 0.86], [0.93, 17, 5.0, 0.68],
    [-0.91, 17, 4.0, 0.91], [2.24, 11, 3.5, 0.74]
].map(([angle, travel, length, life]) => {
    const x = Math.cos(angle), y = Math.sin(angle);
    return { x, y, travel, length, life };
});
const clamp = x => Math.max(0, Math.min(1, x));
const easeOut = x => 1 - (1 - x) ** 3;

export function createPhysicalCriticalImpactLayer() {
    const active = [];
    return {
        add({ x, y, fromX, fromY, q, r, kind = 'assault', at, reducedMotion = false, density = 1 }) {
            if (![x, y, fromX, fromY, at].every(Number.isFinite)) return false;
            const dx = x - fromX, dy = y - fromY;
            // Fallback for old battle recordings without a source position.
            const angle = dx || dy ? Math.atan2(dy, dx) : -Math.PI / 8;
            if (active.length === MAX_CONTACTS) active.shift();
            active.push({
                x, y, q, r, angle, at, ranged: kind === 'shot', reducedMotion,
                sparks: Math.min(SPARKS.length, Math.max(0, Math.round(10 * density))),
                duration: reducedMotion ? QUIET_MS : DURATION_MS
            });
            return true;
        },
        clear() { active.length = 0; },
        get size() { return active.length; },
        draw(ctx, now, visible) {
            let kept = 0;
            for (const contact of active) {
                const age = now - contact.at;
                if (age >= contact.duration) continue;
                active[kept++] = contact;
                if (age >= 0 && (!visible || visible(contact.q, contact.r))) paintImpact(ctx, contact, age);
            }
            active.length = kept;
        }
    };
}

function paintImpact(ctx, impact, age) {
    ctx.save();
    const alpha = ctx.globalAlpha;
    ctx.translate(impact.x, impact.y);
    ctx.rotate(impact.angle);
    ctx.shadowBlur = 0;
    ctx.lineCap = 'butt';

    if (impact.reducedMotion) {
        // One static, low-luminance contour. No flash, travel, sparks or recoil.
        ctx.globalAlpha = alpha * 0.76 * (1 - age / QUIET_MS);
        drawFacingArc(ctx, 16, 1, '#e8bb85', 1.6, impact.ranged);
    } else {
        const contact = easeOut(clamp(age / 27));
        const hold = clamp((age - 67) / (impact.ranged ? 68 : 112));
        const edge = (1 - hold) ** 2;
        const after = clamp((age - 42) / 167);

        if (after < 1) {
            // A thin, open rim only on the entry side. It reads as a contact
            // pressure front, not a magic ring painted on the entire hex.
            ctx.globalAlpha = alpha * (1 - after) ** 2 * 0.49;
            drawFacingArc(ctx, 13 + 13 * easeOut(after), 1 - after * 0.22,
                '#cc6a3a', 2.7 - 1.4 * after, impact.ranged);
        }

        if (edge > 0) {
            ctx.globalAlpha = alpha * (0.76 + 0.24 * contact) * edge;
            if (impact.ranged) paintShotContact(ctx, contact, edge);
            else paintCut(ctx, contact, edge);
        }

        const pin = clamp((age - 17) / 54);
        if (pin < 1) {
            ctx.globalAlpha = alpha * (1 - pin) ** 2 * 0.88;
            ctx.fillStyle = '#fff2cb';
            ctx.beginPath();
            ctx.ellipse(impact.ranged ? -10 : -4, 0,
                5.2 - 3.2 * pin, impact.ranged ? 3.0 : 2.1, -0.17, 0, Math.PI * 2);
            ctx.fill();
        }
        if (age >= 35 && impact.sparks > 0) paintSparks(ctx, impact, age, alpha);
    }
    ctx.restore();
}

function drawFacingArc(ctx, radius, spread, ink, width, ranged) {
    ctx.strokeStyle = ink;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.ellipse(1.5, 0, radius * (ranged ? 0.83 : 0.91), radius,
        0, Math.PI - 0.51 * spread, Math.PI + 0.79 * spread);
    ctx.stroke();
}

function paintCut(ctx, reach, edge) {
    // One off-centre crescent. The triple contour is the same stroke, not
    // layered diagonal marks; negative space preserves the target insignia.
    const span = 0.64 + 0.36 * reach;
    ctx.save();
    ctx.scale(span, span);
    ctx.fillStyle = '#4e221e';
    ctx.beginPath();
    ctx.moveTo(-24, 13);
    ctx.bezierCurveTo(-14, 17, 16, 4, 23, -17);
    ctx.bezierCurveTo(7, -10, -12, 0, -24, 13);
    ctx.fill();

    ctx.fillStyle = '#d47343';
    ctx.beginPath();
    ctx.moveTo(-23, 13);
    ctx.bezierCurveTo(-7, 12, 15, 0, 23, -17);
    ctx.bezierCurveTo(4, -5, -11, 1, -23, 13);
    ctx.fill();

    ctx.fillStyle = '#ffedcb';
    ctx.beginPath();
    ctx.moveTo(-17, 11);
    ctx.bezierCurveTo(-2, 8, 14, -2, 21, -15);
    ctx.bezierCurveTo(11, -7, -8, 5 + edge * 2, -17, 11);
    ctx.fill();
    ctx.restore();
}

function paintShotContact(ctx, reach, edge) {
    // Short, broken hot-metal wedge, never a blade crossing the badge.
    const lead = 1 + reach * 7;
    ctx.fillStyle = '#a9482c';
    ctx.beginPath();
    ctx.moveTo(-22, -2);
    ctx.lineTo(-9, -5);
    ctx.lineTo(lead, -1);
    ctx.lineTo(-7, 4);
    ctx.lineTo(-13, 2);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#ffe1a9';
    ctx.beginPath();
    ctx.moveTo(-20, -1);
    ctx.lineTo(-8, -2.7 * edge);
    ctx.lineTo(lead - 2, -0.4);
    ctx.lineTo(-10, 1.7 * edge);
    ctx.closePath();
    ctx.fill();
}

function paintSparks(ctx, impact, age, alpha) {
    const t = clamp((age - 35) / 257);
    // Batch hot streaks and embers into only two strokes. Seeded fixed shapes
    // are transformed by the attack angle, so no gameplay RNG is consumed.
    for (let k = 0; k < 2; k++) {
        ctx.strokeStyle = k ? '#d4804b' : '#ffe5af';
        ctx.lineWidth = k ? 1 : 1.45;
        ctx.globalAlpha = alpha * (1 - t) ** (k ? 1.2 : 1.75) * (k ? 0.70 : 0.92);
        ctx.beginPath();
        for (let i = k; i < impact.sparks; i += 2) {
            const s = SPARKS[i];
            if (t > s.life) continue;
            const speed = (impact.ranged ? 0.90 : 1) * s.travel;
            const d = 4 + speed * easeOut(t);
            const trail = s.length * (1 - t) ** 1.25;
            const px = (impact.ranged ? -8 : -1) + s.x * d;
            const py = s.y * d + 6 * t * t;
            ctx.moveTo(px - s.x * trail, py - s.y * trail);
            ctx.lineTo(px, py);
        }
        ctx.stroke();
    }
}
