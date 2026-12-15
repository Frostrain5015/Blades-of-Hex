import { BOARD_RULES } from '../../rules/constants.js';
import { BOARD_LAYOUT, getBorderlessPaintBounds, getDefaultBoardPaintBounds } from '../../rules/boardLayout.js';

const defaultBounds = getDefaultBoardPaintBounds();
const paintBoundsByMap = new WeakMap();

function resolvePaintBounds(board, tileMap) {
    if (board.layout !== BOARD_LAYOUT.BORDERLESS) return defaultBounds;
    let result = paintBoundsByMap.get(tileMap);
    if (!result) {
        result = getBorderlessPaintBounds(tileMap.values(), BOARD_RULES, board.trimVerticalFillerRows);
        paintBoundsByMap.set(tileMap, result);
    }
    return result;
}

// 编辑器和实机共享同一层标注。常驻地名只用原始地理数据；关卡可补充当前有效的地标。
export function drawMapPlaceNames(ctx, board, tileMap, runtimePlaces) {
    if (!board || !tileMap?.size || !(board.placeNames?.length || runtimePlaces?.length)) return;
    const places=runtimePlaces?.length ? [...runtimePlaces,...(board.placeNames||[])] : board.placeNames;
    const { hexSize } = BOARD_RULES;
    const { left, top, right, bottom } = resolvePaintBounds(board, tileMap);
    const occupied = [];
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '600 17px "Noto Serif SC", "Noto Serif CJK SC", "Source Han Serif SC", "Songti SC", SimSun, serif';
    ctx.fillStyle = '#fff';
    ctx.shadowColor = 'rgba(19, 10, 4, 0.98)';
    ctx.shadowBlur = 3.5;
    ctx.shadowOffsetY = 1.5;

    for (const place of places) {
        if (typeof place?.text !== 'string' || !place.text.trim()) continue;
        const { q, r } = place;
        const tile = tileMap.get(`${q},${r}`);
        if (!tile) continue;
        const city = board.cities?.find(item => item.q === q && item.r === r);
        const distance = hexSize * (1 + 1.5 * (city?.radius || 0));
        const text = place.text.trim();
        const width = Math.min(ctx.measureText(text).width, right - left - 16);
        const half = width / 2 + 8;
        const x = Math.max(left + half, Math.min(right - half, tile.x));
        const y = Math.max(top + 14, Math.min(bottom - 14,
            tile.y + distance < bottom - 14 ? tile.y + distance : tile.y - distance));
        // 名称密集时按地图作者的排列顺序保留前项，避免邻格连续铺字。
        if (occupied.some(other => Math.abs(other.x - x) < other.half + half + hexSize &&
            Math.abs(other.y - y) < hexSize * 2)) continue;
        occupied.push({ x, y, half });
        ctx.fillText(text, x, y, width);
    }
    ctx.restore();
}
