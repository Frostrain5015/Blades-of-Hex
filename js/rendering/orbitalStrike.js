import { ORBITAL_STRIKE_TICK_DELAYS_MS as hits } from '../../rules/cards.js';
import { BOARD_RULES } from '../../rules/constants.js';

const LAND = hits.at(-1);
const DROP = LAND - 250;
const AFTERGLOW = 460;
export const ORBITAL_BEAM_DURATION_MS = LAND + AFTERGLOW;

const TAU = 2 * Math.PI;
const SKY = 1200;
const clamp = x => Math.max(0, Math.min(1, x));
const ramp = (t, start, end) => clamp((t - start) / (end - start));
const smooth = x => x * x * (3 - 2 * x);
const out = x => 1 - (1 - x) ** 3;

// Each suppression hit gets its own short, outlined number on the white core.
const suppression = Object.freeze({ tone: 'orbital', isCrit: false, timeLeft: hits[1] - hits[0] });
const detonation = Object.freeze({ tone: 'orbital', isCrit: true, timeLeft: 1000 });
export function orbitalDamageStyle(final) {
    return final ? detonation : suppression;
}

// Colours must also read on bright faction tiles. Reserve pure white for the
// emitter and leading edges, with a translucent cobalt skirt behind them.
const bloom = [[0,'#faffff'], [.18,'#80faffdc'], [.44,'#159eff91'], [1,'#1846fe00']];
const shade = [[0,'#041b57eb'], [.54,'#071e62a3'], [1,'#10207800']];
const beam = [
    [0,'#2654fc00'], [.18,'#1c58ff5e'], [.29,'#0057efb0'], [.33,'#0479feed'],
    [.37,'#22d6ff'], [.405,'#a8ffff'], [.435,'#fff'], [.565,'#fff'],
    [.595,'#a8ffff'], [.63,'#22d6ff'], [.67,'#0479feed'], [.71,'#0057efb0'],
    [.82,'#1c58ff5e'], [1,'#2654fc00']
];

function glow(ctx, x, y, rx, ry, alpha, stops = bloom) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(rx, ry);
    const paint = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    for (const [at, color] of stops) paint.addColorStop(at, color);
    ctx.fillStyle = paint;
    ctx.globalAlpha = alpha;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
}

function arc(ctx, r, aspect, width, color, alpha, from = 0, to = TAU) {
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.ellipse(0, 0, r, r * aspect, 0, from, to);
    ctx.stroke();
}

function flare(ctx, x, y, radius, alpha) {
    glow(ctx, x, y, radius, radius * .22, alpha);
    glow(ctx, x, y, radius * .18, radius * .64, alpha);
    ctx.fillStyle = '#fff';
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.moveTo(x - radius, y);
    ctx.lineTo(x, y - 1.6);
    ctx.lineTo(x + radius, y);
    ctx.lineTo(x, y + 1.6);
    ctx.fill();
}

// Fixed trajectories keep the short glints coherent even on skipped frames.
const motes = Array.from({length: 64}, (_, i) => {
    const a = i * 2.399963 + .17 * Math.sin(i * 71);
    return { dx: Math.cos(a), dy: Math.sin(a), phase: (i * .414214) % 1,
        speed: .36 + .64 * Math.sin(i * 27 + 1) ** 2 };
});

function drawShaft(ctx, t, tip, width, alpha, count, height) {
    ctx.save();
    ctx.translate(0, tip);
    const paint = ctx.createLinearGradient(-width, 0, width, 0);
    for (const [at, color] of beam) paint.addColorStop(at, color);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = paint;
    ctx.fillRect(-width, -height, width * 2, height);

    // Counter-wound filaments stream down the sheath.
    for (let i = 0; i < 4; i++) {
        const side = i % 2 ? 1 : -1;
        ctx.beginPath();
        for (let y = 0; y >= -height; y -= 6) {
            const phase = y * .044 - t * .017 + i * 1.8;
            const x = side * width * (.29 + .1 * Math.sin(phase) + .045 * Math.cos(phase * 1.7));
            ctx.lineTo(x, y);
        }
        ctx.globalAlpha = alpha * (i < 2 ? .75 : .46);
        ctx.strokeStyle = i < 2 ? '#eeffff' : '#5afaff';
        ctx.lineWidth = i < 2 ? 1.15 : 2;
        ctx.stroke();
    }
    for (let i = 0; i < count; i++) {
        const {dx, phase, speed} = motes[i];
        const y = (phase * SKY + t * speed * 1.65) % SKY - SKY;
        if (y < -height) continue;
        const x = (i % 2 ? 1 : -1) * width * (.43 + dx * .27);
        const length = 9 + speed * 54;
        ctx.fillStyle = i % 3 ? '#ecffff' : '#57faff';
        ctx.globalAlpha = alpha * speed * clamp(-y / 35);
        ctx.beginPath();
        ctx.moveTo(x, y - length);
        ctx.lineTo(x - speed, y);
        ctx.lineTo(x + speed, y);
        ctx.fill();
    }
    ctx.restore();
}

// Split the falling torus at its silhouette, so the beam occludes the far rim.
function drawHalo(ctx, y, radius, angle, alpha, front) {
    ctx.save();
    ctx.translate(0, y);
    const start = front ? 0 : Math.PI, end = start + Math.PI;
    const rim = (r, w, color, a) => arc(ctx, r, .31, w, color, alpha * a, start, end);
    rim(radius, 18, '#165aff', .18);
    rim(radius, 10, '#0758cb', .88);
    rim(radius, 6, '#30e9ff', 1);
    rim(radius, 2.6, '#fff', 1);
    rim(radius - 10, 1.3, '#bfffff', .93);
    // The outer track has six blocks with short illuminated inlays.
    for (let i = 0; i < 6; i++) {
        const a = (angle + i * TAU / 6) % TAU;
        for (const offset of [a - TAU, a]) {
            const left = Math.max(offset, start), right = Math.min(offset + .75, end);
            if (left >= right) continue;
            arc(ctx, radius + 10, .31, 4, '#0b57c9', alpha, left, right);
            arc(ctx, radius + 10, .31, 1.5, '#8bffff', alpha, left, right);
            if (offset >= start) {
                arc(ctx, radius + 10, .31, 3, '#fff', alpha, offset, Math.min(offset + .12, end));
            }
        }
    }
    if (front) {
        ctx.globalCompositeOperation = 'lighter';
        glow(ctx, 0, .31 * radius, radius, 14, .46 * alpha);
        flare(ctx, -radius, 0, 32, alpha);
        flare(ctx, radius, 0, 32, alpha);
    }
    ctx.restore();
}

function drawContact(ctx, t, alpha, pulse, count) {
    const locked = out(ramp(t, 0, 230));
    const radius = 37 + (1 - locked) * 23 + 4 * pulse;
    arc(ctx, radius, 1, 1, '#59e8ff', alpha * .8);
    for (let i = 0; i < 6; i++) {
        const angle = i * TAU / 6 + t * .002;
        arc(ctx, radius + 3, 1, 3, '#197cff', alpha * .89, angle, angle + .53);
        arc(ctx, radius + 3, 1, 1.3, '#fff', alpha, angle, angle + .53);
    }
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, 0, 0, 52 + 24 * pulse, 26 + 14 * pulse, alpha);
    flare(ctx, 0, 0, 61 + 39 * pulse, alpha);
    ctx.restore();
    for (let i = 0; i < count; i++) {
        const {dx, phase, speed} = motes[i];
        const p = (phase + t * speed * .002) % 1;
        const x = dx * (18 + 35 * p) + 6 * Math.sin(phase * TAU + p * 4);
        const y = -p * (45 + speed * 76);
        ctx.globalAlpha = alpha * (1 - p * p);
        ctx.fillStyle = i % 3 ? '#b8ffff' : '#fff';
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + 1.2, y + 2);
        ctx.lineTo(x - dx * 4, y + 10 * speed);
        ctx.lineTo(x - 1.2, y + 2);
        ctx.fill();
    }
}

function drawWave(ctx, p, final, alpha) {
    const r = (final ? 15 : 10) + out(p) * (final ? 2.7 : 1.85) * BOARD_RULES.hexSize;
    const strength = alpha * (1 - p * p);
    const width = (final ? 4 : 2) * (1 - .7 * p);
    arc(ctx, r - width, 1, width * 3, '#125fff', strength * .45);
    arc(ctx, r, 1, width * 1.7, '#42ecff', strength * .9);
    arc(ctx, r, 1, width * .73, '#fff', strength);
    if (final) {
        arc(ctx, r * 1.34, 1, 1.4, '#96ffff', strength * .66);
        for (let i = 0; i < 12; i++) {
            const angle = i * TAU / 12;
            arc(ctx, r * .86, 1, width, '#cfffff', strength * .8, angle, angle + .26);
        }
    }
}

function drawBlast(ctx, p, count, reduced) {
    const power = (1 - p) ** 2 * (reduced ? .42 : 1);
    glow(ctx, 0, 0, 148, 148, power);
    glow(ctx, 0, 0, 94, 91, power);
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, 0, 0, 104, 104, power);
    for (let i = 0; i < count; i++) {
        const {dx, dy, speed, phase} = motes[i];
        const life = clamp(p * (1 + phase * .8));
        const reach = 155 * speed;
        const head = reach * out(life);
        const tail = reach * out(life ** (1.12 + phase * .52));
        const w = (1 - life) * (i % 6 ? 1.1 : 2.8);
        ctx.globalAlpha = (1 - life) ** .75;
        ctx.fillStyle = i % 3 ? '#edffff' : '#53edff';
        ctx.beginPath();
        ctx.moveTo(dx * tail, dy * tail);
        ctx.lineTo(dx * head - dy * w, dy * head + dx * w);
        ctx.lineTo(dx * (head + 4), dy * (head + 4));
        ctx.lineTo(dx * head + dy * w, dy * head - dx * w);
        ctx.fill();
    }
    flare(ctx, 0, 0, 185, power);
}

export function drawOrbitalStrike(ctx, strike, now, settings) {
    const t = now - strike.startTime;
    if (t <= 0 || t >= ORBITAL_BEAM_DURATION_MS) return;
    const reduced = settings.reducedMotion;
    const count = reduced ? 0 : Math.round(motes.length * clamp(settings.particleDensity));
    const blast = ramp(t, LAND, LAND + AFTERGLOW);
    const fade = 1 - smooth(ramp(t, LAND, LAND + 175));
    const charge = smooth(ramp(t, DROP - 230, DROP));
    const fall = ramp(t, DROP, LAND) ** 2;
    const light = smooth(ramp(t, 15, 220)) * fade;
    const aim = ramp(t, 0, 90) * fade;
    let pulse = 0;
    ctx.save();
    ctx.translate(strike.x, strike.y);
    // Camera zoom and DPR cancel out. Keep the wind-up visible near the top
    // edge without moving the target or changing the landing time.
    const transform = ctx.getTransform();
    const height = Math.min(SKY, Math.max(48, transform.f / transform.d + 8));
    const tip = reduced ? 0 : -height * (1 - ramp(t, 45, 210)) ** 1.4;
    ctx.globalCompositeOperation = 'source-over';
    glow(ctx, 0, 0, 126, 126, (reduced ? .35 : .8) * ramp(t, 0, 190) * (1 - blast), shade);
    for (const at of hits) {
        const final = at === LAND;
        const p = (t - at) / (final ? AFTERGLOW : 340);
        if (p < 0 || p >= 1) continue;
        drawWave(ctx, p, final, reduced ? .52 : 1);
        if (!final) pulse = Math.max(pulse, (1 - clamp(p * 2)) ** 2);
    }
    if (fade > 0) {
        const lift = reduced ? 55 : Math.min(250, Math.max(35, height - 40));
        const haloY = -lift * (1 - fall);
        const radius = 66 - 16 * fall;
        const spin = reduced ? 0 : (t - DROP + 230) * .005;
        const halo = t < LAND && charge > 0;
        if (halo) {
            if (!reduced && fall > 0) {
                for (let i = 1; i <= 3; i++) {
                    const trail = ramp(t - i * 20, DROP, LAND) ** 2;
                    ctx.save();
                    ctx.translate(0, -lift * (1 - trail));
                    arc(ctx, 66 - 16 * trail, .31, 5 - i, '#83faff', fall * (.55 - i * .12));
                    ctx.restore();
                }
            }
            drawHalo(ctx, haloY, radius, spin, charge, false);
        }
        const width = reduced ? 48 : 65 + pulse * 22 - 11 * charge + 21 * fall + 3 * Math.sin(t / 66);
        if (light > 0) {
            drawShaft(ctx, reduced ? 0 : t, tip, width * (.35 + .65 * light), light, count, height);
            if (tip < 0) flare(ctx, 0, tip, 62, light);
        }
        drawContact(ctx, reduced ? 230 : t, aim, pulse, tip < 0 ? 0 : Math.round(count * .55));
        if (halo) drawHalo(ctx, haloY, radius, spin, charge, true);
    }
    if (t >= LAND) drawBlast(ctx, blast, count, reduced);
    ctx.restore();
}
