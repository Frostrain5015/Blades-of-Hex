// Browser-layer bridge for effects drawn outside the battlefield's transformed
// Canvas2D pass. Coordinates on rule events always stay in board space.
import { canvas, LOGICAL_W, LOGICAL_H } from './canvasRuntime.js';
import { gameState } from './state.js';
import { screenShake } from './effects.js';
import { getBoardCamera } from './boardCamera.js';

export function boardPointToClient(point, rect) {
    const p = getBoardCamera(gameState)?.project(point.x, point.y) || point;
    return {
        x: rect.left + (p.x + screenShake.x) * rect.width / LOGICAL_W,
        y: rect.top + (p.y + screenShake.y) * rect.height / LOGICAL_H
    };
}

// Particles keep references to these points throughout a flight. Mutating
// them (never the event) also moves particles already in flight if the camera
// pans, zooms or the viewport resizes during the opening Hero animation.
export function createBoardAnchors(root, surface, sources, fallbackRect) {
    const points = sources.map(() => ({ x: NaN, y: NaN }));
    const viewport = { width: 0, height: 0 };
    function sync() {
        const board = canvas.getBoundingClientRect();
        const stage = board.width && board.height ? board : fallbackRect;
        const bounds = root.getBoundingClientRect();
        const width = Math.max(1, root.clientWidth || Math.round(bounds.width));
        const height = Math.max(1, root.clientHeight || Math.round(bounds.height));
        let changed = false;
        if (width !== viewport.width || height !== viewport.height) {
            surface.width = viewport.width = width;
            surface.height = viewport.height = height;
            changed = true;
        }
        // The overlay uses local CSS pixels, not backing-store/DPR pixels.
        const sx = width / (bounds.width || width), sy = height / (bounds.height || height);
        for (let i = 0; i < sources.length; i++) {
            const p = boardPointToClient(sources[i], stage);
            const x = (p.x - bounds.left) * sx, y = (p.y - bounds.top) * sy;
            const target = points[i];
            if (target.x === x && target.y === y) continue;
            target.x = x;
            target.y = y;
            changed = true;
        }
        return changed ? stage : null;
    }
    return { points, viewport, sync };
}
