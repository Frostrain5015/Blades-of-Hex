import test from 'node:test';
import assert from 'node:assert/strict';
import { engine } from '../core/headless.js';
import { register } from '../commander/fx/tianyan.js';
import { clearFxLayers, drawFxLayer } from '../js/fxRegistry.js';
import { axialToBoardPixel } from '../rules/boardLayout.js';
import { setInspectionTarget } from '../js/state.js';

test('天眼信号圈仅随本体的明确选中显示，和航程圈一样按阵营并排除假地块', () => {
    const state = engine.gameState;
    engine.resetGameState();
    engine.configureSkirmishState({ playerCount: 2 });
    const { player1, player2 } = state.factions;
    const makeTile = (q, r, extra) => ({ q, r, s: -q - r, ...axialToBoardPixel(q, r), ...extra });
    const source = makeTile(0, 0, { unit: { id: 1, commander: 'tianyan', camp: player2, hp: 100 } });
    const drone = makeTile(1, 0, { unit: { id: 2, _isDrone: true, camp: player2, hp: 75 } });
    const other = makeTile(6, 0, { unit: { id: 3, camp: player1, hp: 75 } });
    const filler = makeTile(-1, 0, { isVisualFiller: true, renderOnly: true });
    for (const tile of [source, drone, other]) tile.unit.tile = tile;
    state.tiles = [source, drone, other, filler];
    state.tileMap = new Map(state.tiles.map(tile => [`${tile.q},${tile.r}`, tile]));
    state.currentCamp = player1;
    register();

    function draw(tile) {
        state.selectedTile = tile;
        setInspectionTarget(tile);
        const points = [];
        const strokes = [], fills = [];
        const noop = () => {};
        drawFxLayer('ground', {
            globalAlpha: 1, save: noop, restore: noop, beginPath: noop, closePath: noop,
            setLineDash: noop,
            stroke() { strokes.push(this.strokeStyle); },
            fill(rule) { fills.push([this.fillStyle,rule]); },
            moveTo: (x, y) => points.push({ x, y }), lineTo: (x, y) => points.push({ x, y })
        }, 300);
        return { points, strokes, fills };
    }

    try {
        state.hoveredTile = source;
        assert.equal(draw(null).strokes.length, 0, 'Hover does not show the signal');
        assert.equal(draw(other).strokes.length, 0);
        const enemySource = draw(source);
        assert.deepEqual(enemySource.strokes, ['rgba(255, 130, 120, 0.84)','rgba(240, 252, 255, 0.60)']);
        assert.deepEqual(enemySource.fills, [['#ff4636','evenodd']]);
        assert.equal(enemySource.points.length,20,'Two real hexes have ten exterior edges in each path pass');
        assert.deepEqual(enemySource.points.slice(0,10),enemySource.points.slice(10));
        assert.equal(draw(drone).strokes.length,0);
        state.currentCamp = player2;
        assert.equal(draw(drone).strokes.length,0);
        assert.deepEqual(draw(source).fills,[['#28d97c','evenodd']]);
        state.cardTargeting = {cardId:'air_command_bombing'};
        assert.equal(draw(source).strokes.length,0,'Do not overlay carrier/airport manual targeting with a signal ring');
        state.cardTargeting = null;
        state.currentCamp = player1;
        state.skirmishFog = true;
        state.visibleTiles.player1 = new Set(['1,0']);
        assert.equal(draw(drone).strokes.length, 0, 'A visible drone does not reveal its hidden commander');
        assert.equal(draw(source).strokes.length,0,'A stale hidden selection does not reveal the commander');
        state.visibleTiles.player1.add('0,0');
        assert.deepEqual(draw(source), enemySource);
        assert.equal(draw(drone).strokes.length, 0);
        assert.equal(draw(null).strokes.length, 0);
    } finally {
        clearFxLayers();
        engine.resetGameState();
    }
});
