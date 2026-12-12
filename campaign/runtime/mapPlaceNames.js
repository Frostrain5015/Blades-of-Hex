import { BOARD_RULES } from '../../rules/constants.js';

// 编辑器和实机共享同一层标注。只使用关卡原始地理数据，避免占领、移动、迷雾或切换任务改变地名。
export function drawMapPlaceNames(ctx, board, tileMap) {
    if (!board?.placeNames?.length || !tileMap?.size) return;
    const { logicalWidth, logicalHeight, hexSize } = BOARD_RULES;
    const occupied = [];
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '600 17px "Noto Serif SC", "Noto Serif CJK SC", "Source Han Serif SC", "Songti SC", SimSun, serif';
    ctx.fillStyle = '#fff';
    ctx.shadowColor = 'rgba(19, 10, 4, 0.98)';
    ctx.shadowBlur = 3.5;
    ctx.shadowOffsetY = 1.5;

    for (const place of board.placeNames) {
        if (typeof place?.text !== 'string' || !place.text.trim()) continue;
        const { q, r } = place;
        const tile = tileMap.get(`${q},${r}`);
        if (!tile) continue;
        const city = board.cities?.find(item => item.q === q && item.r === r);
        const distance = hexSize * (1 + 1.5 * (city?.radius || 0));
        const text = place.text.trim();
        const width = Math.min(ctx.measureText(text).width, logicalWidth - 16);
        const half = width / 2 + 8;
        const x = Math.max(half, Math.min(logicalWidth - half, tile.x));
        const y = tile.y + distance < logicalHeight - 14 ? tile.y + distance : tile.y - distance;
        // 名称密集时按地图作者的排列顺序保留前项，避免邻格连续铺字。
        if (occupied.some(other => Math.abs(other.x - x) < other.half + half + hexSize &&
            Math.abs(other.y - y) < hexSize * 2)) continue;
        occupied.push({ x, y, half });
        ctx.fillText(text, x, y, width);
    }
    ctx.restore();
}
