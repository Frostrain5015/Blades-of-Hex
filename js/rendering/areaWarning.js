import { buildHexRegionContours } from './hexRegionContours.js';

const motion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
const tau = Math.PI * 2;
const shapes = new WeakMap();

// One shape per live focus. Board-space contours stay valid through camera moves;
// a new board, edge clipping or a change of attack direction replaces the path.
function shapeFor(tiles, focus, size) {
    const lastShape = shapes.get(focus);
    if (lastShape?.size === size
        && lastShape.tiles.length === tiles.length
        && tiles.every((tile, i) => tile === lastShape.tiles[i])) return lastShape;

    const contours = buildHexRegionContours(tiles.map(t => ({ q: t.q, r: t.r, center: t })), size);
    const path = new Path2D();
    let radius = size;
    for (const loop of contours) {
        path.moveTo(loop[0].x, loop[0].y);
        for (const p of loop) {
            path.lineTo(p.x, p.y);
            radius = Math.max(radius, Math.hypot(p.x - focus.x, p.y - focus.y));
        }
        path.closePath();
    }
    const shape = { tiles, size, path, radius };
    shapes.set(focus, shape);
    return shape;
}

// Draw under the existing reticle, above the tactical overlays. One contour
// for the whole area, not N additive glows or a separate animation timer.
export function drawAreaWarning(ctx, tiles, focus, size, now, settings, alpha = 1, overAirDefence = false) {
    if (!tiles.length || !focus || alpha <= 0) return;
    const { path, radius } = shapeFor(tiles, focus, size);
    const still = settings.reducedMotion || settings.performanceProfile === 'low' || motion?.matches;
    const phase = still ? 0.25 : (now % 1720) / 1720;
    const pulse = (1 - Math.cos(tau * phase)) / 2;
    const { x, y } = focus;

    ctx.save();
    ctx.globalAlpha *= alpha;
    const base = ctx.globalAlpha;
    ctx.shadowBlur = 0;
    ctx.setLineDash([]);
    ctx.lineJoin = 'round';
    ctx.clip(path, 'evenodd');

    // Clear sightline through the centre; the warm wash pools near the edge.
    const wash = ctx.createRadialGradient(x, y, 0, x, y, radius);
    wash.addColorStop(0, 'rgba(255,78,39,.045)');
    wash.addColorStop(.48, 'rgba(233,17,30,.17)');
    wash.addColorStop(1, 'rgba(190,5,30,.33)');
    ctx.globalAlpha = base * (.76 + .24 * pulse);
    ctx.fillStyle = wash;
    ctx.fill(path, 'evenodd');

    if (!still) {
        // A soft travelling front releases from the aim point. It fades to
        // zero at both ends of its cycle, including when crossing a map edge.
        const reach = radius * (.12 + phase * 1.14);
        const front = ctx.createRadialGradient(x, y, 0, x, y, reach);
        front.addColorStop(0, 'rgba(252,35,14,0)');
        front.addColorStop(.56, 'rgba(252,35,14,0)');
        front.addColorStop(.9, 'rgba(255,69,31,.18)');
        front.addColorStop(.965, 'rgba(255,150,85,.28)');
        front.addColorStop(1, 'rgba(255,150,85,0)');
        ctx.globalAlpha = base * Math.sin(phase * Math.PI);
        ctx.fillStyle = front;
        ctx.fill(path, 'evenodd');
    }

    // The outline is clipped INWARD to avoid tinting any neighbouring cell.
    function rim(width, color, opacity) {
        ctx.globalAlpha = base * opacity;
        ctx.lineWidth = size * width;
        ctx.strokeStyle = color;
        ctx.stroke(path);
    }
    rim(.47, '#f21125', .10 + .05 * pulse);
    rim(.29, '#ff3019', .14 + .09 * pulse);
    // The air view already uses red hatching and a bright perimeter. Give
    // the hovered blast a darker separation and a hot, contrasting lip there.
    rim(overAirDefence ? .32 : .21, '#54061d', .9);
    rim(overAirDefence ? .235 : .15, '#ff1931', 1);
    const angle = phase * tau;
    const dx = radius * Math.cos(angle), dy = radius * Math.sin(angle);
    const gloss = ctx.createLinearGradient(x - dx, y - dy, x + dx, y + dy);
    gloss.addColorStop(0, '#ffebaf');
    gloss.addColorStop(.18, overAirDefence ? '#fff4d5' : '#ffa879');
    gloss.addColorStop(.52, overAirDefence ? '#ff9f61' : '#ff6955');
    gloss.addColorStop(.83, overAirDefence ? '#fff4d5' : '#ffa879');
    gloss.addColorStop(1, '#ffefbf');
    rim(overAirDefence ? .11 : .075, gloss, .98);
    ctx.restore();
}
