// 棋盘布局的纯几何规则。运行时、编辑器与 JSON 校验必须共同使用本模块，
// 避免“编辑器看得到、运行时却越界”或反向的不一致。
import { BOARD_RULES } from './constants.js';

export const BOARD_LAYOUT = Object.freeze({
    HEX: 'hex',
    BORDERLESS: 'borderless'
});

export const BOARD_LAYOUT_KEYS = Object.freeze(Object.values(BOARD_LAYOUT));
export const BOARD_DIMENSIONS_MIN = 5;
export const BOARD_DIMENSIONS_MAX = 31;
export const DEFAULT_BORDERLESS_DIMENSIONS = Object.freeze({ columns: 19, rows: 13 });

const SQRT3 = Math.sqrt(3);
const EPSILON = 1e-7;
const viewportCoordinateCache = new Map();

export function isPlayableBoardTile(tile) {
    return !!tile && tile.playable !== false && !tile.renderOnly && !tile.isVisualFiller;
}

export function isPointInBoardHex(x, y, tile, size = BOARD_RULES.hexSize) {
    const dx = Math.abs(x - tile.x);
    const dy = Math.abs(y - tile.y);
    return dx <= SQRT3 * size / 2 + EPSILON && dy + dx / SQRT3 <= size + EPSILON;
}

export function normalizeBoardLayout(layout) {
    return BOARD_LAYOUT_KEYS.includes(layout) ? layout : BOARD_LAYOUT.HEX;
}

export function axialToBoardPixel(q, r, rules = BOARD_RULES) {
    const hexWidth = SQRT3 * rules.hexSize;
    return {
        x: rules.logicalWidth / 2 + hexWidth * (q + r * 0.5),
        y: rules.logicalHeight / 2 + (3 / 2 * rules.hexSize) * r
    };
}

export function getDefaultBoardPaintBounds(rules = BOARD_RULES) {
    return { left: 0, top: 0, right: rules.logicalWidth, bottom: rules.logicalHeight };
}

export function getAuthoredBoard(state) {
    return state?.campaignMode ? state._campaignFactionConfig?.board : state?.board;
}

export function getBorderlessTrimRows(state) {
    return getAuthoredBoard(state)?.trimVerticalFillerRows ?? 0;
}

/** Enclosed fields may extend their neutral outer terrain, not their districts. */
export function getBorderlessFillerSources(tiles, neutralOnly = false) {
    if (!neutralOnly) return tiles;
    // Render DTOs project an unassigned land district to 0.
    const neutral=tiles.filter(t=>(t.districtId==null || t.districtId===0) && (t.campKey ?? t.camp?.id)==='neutral');
    return neutral.length ? neutral : tiles;
}

/**
 * The default paint rectangle contains every real hex and fits the viewport
 * aspect ratio. An authored compact view can trim north/south filler rows,
 * but its painted rectangle still includes all real hexes.
 */
export function getBorderlessPaintBounds(tiles, rules = BOARD_RULES, trimVerticalFillerRows = 0) {
    let { left, top, right, bottom } = getDefaultBoardPaintBounds(rules);
    const size = rules.hexSize, halfWidth = SQRT3 * size / 2;
    let realTop = Infinity, realBottom = -Infinity;
    for (const tile of tiles || []) {
        const { x, y } = tile.center || (Number.isFinite(tile.x) && Number.isFinite(tile.y)
            ? tile : axialToBoardPixel(tile.q, tile.r, rules));
        if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
        left = Math.min(left, x - halfWidth); right = Math.max(right, x + halfWidth);
        realTop = Math.min(realTop, y - size); realBottom = Math.max(realBottom, y + size);
        top = Math.min(top, realTop); bottom = Math.max(bottom, realBottom);
    }
    const aspect = rules.logicalWidth / rules.logicalHeight;
    const extraWidth = Math.max(0, (bottom - top) * aspect - (right - left));
    const extraHeight = Math.max(0, (right - left) / aspect - (bottom - top));
    const trim = Number.isInteger(trimVerticalFillerRows) && trimVerticalFillerRows > 0 && Number.isFinite(realTop)
        ? trimVerticalFillerRows * size * 1.5 : 0;
    return { left: left - extraWidth / 2, top: Math.min(realTop, top - extraHeight / 2 + trim),
        right: right + extraWidth / 2, bottom: Math.max(realBottom, bottom + extraHeight / 2 - trim) };
}

export function isBoardHexFullyVisible(q, r, rules = BOARD_RULES, bounds = getDefaultBoardPaintBounds(rules)) {
    const { x, y } = axialToBoardPixel(q, r, rules);
    const halfWidth = SQRT3 * rules.hexSize / 2;
    return x - halfWidth >= bounds.left - EPSILON
        && x + halfWidth <= bounds.right + EPSILON
        && y - rules.hexSize >= bounds.top - EPSILON
        && y + rules.hexSize <= bounds.bottom + EPSILON;
}

export function doesBoardHexIntersectViewport(q, r, rules = BOARD_RULES, bounds = getDefaultBoardPaintBounds(rules)) {
    const { x, y } = axialToBoardPixel(q, r, rules);
    const halfWidth = SQRT3 * rules.hexSize / 2;
    return x + halfWidth > bounds.left + EPSILON
        && x - halfWidth < bounds.right - EPSILON
        && y + rules.hexSize > bounds.top + EPSILON
        && y - rules.hexSize < bounds.bottom - EPSILON;
}

function viewportCacheKey(rules, bounds, includePartial) {
    return [rules.hexSize, rules.logicalWidth, rules.logicalHeight, bounds.left, bounds.top,
        bounds.right, bounds.bottom, includePartial ? 1 : 0].join(':');
}

/** 返回按 r、q 排序的画布六角格。includePartial=false 时仅含完整可见真地块。 */
export function getViewportHexCoordinates({ includePartial = false, rules = BOARD_RULES,
    bounds = getDefaultBoardPaintBounds(rules) } = {}) {
    const cacheKey = viewportCacheKey(rules, bounds, includePartial);
    if (viewportCoordinateCache.has(cacheKey)) return viewportCoordinateCache.get(cacheKey);

    const size = rules.hexSize;
    const halfWidth = SQRT3 * size / 2;
    const hexWidth = SQRT3 * size;
    const rowStep = 1.5 * size;
    const minR = Math.floor((bounds.top - size - rules.logicalHeight / 2) / rowStep) - 1;
    const maxR = Math.ceil((bounds.bottom + size - rules.logicalHeight / 2) / rowStep) + 1;
    const coordinates = [];

    for (let r = minR; r <= maxR; r++) {
        const minQ = Math.floor((bounds.left - halfWidth - rules.logicalWidth / 2) / hexWidth - r * 0.5) - 1;
        const maxQ = Math.ceil((bounds.right + halfWidth - rules.logicalWidth / 2) / hexWidth - r * 0.5) + 1;
        for (let q = minQ; q <= maxQ; q++) {
            const visible = includePartial
                ? doesBoardHexIntersectViewport(q, r, rules, bounds)
                : isBoardHexFullyVisible(q, r, rules, bounds);
            if (visible) coordinates.push(Object.freeze({ q, r }));
        }
    }

    const frozen = Object.freeze(coordinates);
    // Resizing in the live editor can visit many rectangles in one session.
    if (viewportCoordinateCache.size >= 64) viewportCoordinateCache.delete(viewportCoordinateCache.keys().next().value);
    viewportCoordinateCache.set(cacheKey, frozen);
    return frozen;
}

// Indoor scenario boards may specify independent axial extents instead of
// the third-axis cut of a regular hex. The scenario owns its camera fit.
function hasAxialBounds(board) {
    const bounds = board?.axialBounds;
    return bounds && Number.isInteger(bounds.q) && Number.isInteger(bounds.r)
        && bounds.q > 0 && bounds.r > 0 && bounds.q <= 18 && bounds.r <= 18;
}

export function isValidBoardDimensions(dimensions) {
    return ['columns', 'rows'].every(axis => Number.isInteger(dimensions?.[axis])
        && dimensions[axis] >= BOARD_DIMENSIONS_MIN && dimensions[axis] <= BOARD_DIMENSIONS_MAX);
}

function getBorderlessDimensions(board) {
    return normalizeBoardLayout(board?.layout) === BOARD_LAYOUT.BORDERLESS && isValidBoardDimensions(board.dimensions)
        ? board.dimensions : null;
}

function inCenteredRange(value, size) {
    return Number.isInteger(value) && value >= -Math.floor(size / 2) && value < Math.ceil(size / 2);
}

export function isBoardCoordinatePlayable(board, q, r, rules = BOARD_RULES) {
    const dimensions = getBorderlessDimensions(board);
    if (dimensions) return inCenteredRange(r, dimensions.rows)
        && inCenteredRange(q + Math.floor(r / 2), dimensions.columns);
    if (hasAxialBounds(board)) return Math.abs(q) <= board.axialBounds.q && Math.abs(r) <= board.axialBounds.r;
    if (normalizeBoardLayout(board?.layout) === BOARD_LAYOUT.BORDERLESS) {
        return isBoardHexFullyVisible(q, r, rules);
    }
    const radius = Number.isFinite(board?.radius) ? board.radius : 0;
    return Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)) <= radius;
}

export function getPlayableBoardCoordinates(board, rules = BOARD_RULES) {
    const dimensions = getBorderlessDimensions(board);
    if (dimensions) {
        const positions = [];
        // Odd-r horizontal offsets keep columns straight without changing
        // the axial coordinate space used by gameplay, rivers and save data.
        for (let r = -Math.floor(dimensions.rows / 2); r < Math.ceil(dimensions.rows / 2); r++) {
            for (let col = -Math.floor(dimensions.columns / 2); col < Math.ceil(dimensions.columns / 2); col++) {
                positions.push({ q: col - Math.floor(r / 2), r });
            }
        }
        return positions;
    }
    if (hasAxialBounds(board)) {
        const positions = [], extents = board.axialBounds;
        for (let q = -extents.q; q <= extents.q; q++) {
            for (let r = -extents.r; r <= extents.r; r++) positions.push({ q, r });
        }
        return positions;
    }
    if (normalizeBoardLayout(board?.layout) === BOARD_LAYOUT.BORDERLESS) {
        return getViewportHexCoordinates({ rules });
    }
    const radius = Number.isFinite(board?.radius) ? board.radius : 0;
    const coordinates = [];
    for (let q = -radius; q <= radius; q++) {
        for (let r = -radius; r <= radius; r++) {
            if (Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)) <= radius) coordinates.push({ q, r });
        }
    }
    return coordinates;
}
