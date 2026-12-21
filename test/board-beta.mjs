import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { launchBrowser, skipGriffinPrologue } from './lib/helpers.mjs';

async function checkInteractionLayers(page) {
    const point = key => page.evaluate(async key => {
        const {gameState} = await import('/js/state.js');
        const {getBoardCamera} = await import('/js/boardCamera.js');
        const tile = gameState.tileMap.get(key);
        const {x,y} = getBoardCamera(gameState).project(tile.x,tile.y);
        const rect = document.querySelector('#gameCanvas').getBoundingClientRect();
        return [rect.left + x * rect.width / 1000, rect.top + y * rect.height / 750];
    }, key);
    await page.evaluate(async () => {
        const {PixiBattlefieldRenderer} = await import('/js/rendering/PixiBattlefieldRenderer.js');
        const original = PixiBattlefieldRenderer.prototype.setBoardView;
        PixiBattlefieldRenderer.prototype.setBoardView = function(...args) {
            window.boardRenderer = this;
            return original.apply(this,args);
        };
    });
    // This destroyer starts with both a hostile target and open water in reach.
    await page.mouse.click(...await point('2,3'));
    await page.waitForFunction(() => {
        const scene = window.boardRenderer?.scene;
        return scene?.rangeRegions.length && scene.targetFrames.length && scene.originMarker;
    });
    await page.mouse.move(...await point('0,3'));
    await page.waitForFunction(() => window.boardRenderer.scene.routePaths.some(p => p.action === 'move'));
    const transparent = await page.evaluate(async () => {
        const {getReliefTerrain} = await import('/js/renderer.js');
        if (!getReliefTerrain()) return false;
        // A valid Pixi scene alone doesn't guarantee visibility. Test the
        // overlying Canvas at the actual positions of the movement cells.
        const board = document.querySelector('#gameCanvas');
        const ctx = board.getContext('2d');
        const {scene} = window.boardRenderer;
        const {gameState} = await import('/js/state.js');
        const {getBoardCamera} = await import('/js/boardCamera.js');
        const camera = getBoardCamera(gameState);
        return scene.rangeRegions[0].cells.some(cell => {
            const {x,y} = camera.project(cell.x,cell.y);
            return x>0 && x<1000 && y>0 && y<750
                && ctx.getImageData(x*board.width/1000,y*board.height/750,1,1).data[3]<100;
        });
    });
    assert.ok(transparent, 'upper Canvas must leave the Pixi movement overlay visible');
    await page.mouse.move(...await point('3,2'));
    await page.waitForFunction(() => window.boardRenderer.scene.originMarker?.action === 'attack');
}

const vite = await createServer({ server: { host: '127.0.0.1', port: 0, hmr: false }, logLevel: 'error' });
let browser;
try {
    await vite.listen();
    const base = vite.resolvedUrls.local[0];
    browser = await launchBrowser();
    const page = await browser.newPage({ reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.text().includes('[board-beta]')) errors.push(m.text()); });
    await page.goto(base);
    const box = page.locator('board-beta input').first();
    assert.equal(await box.isChecked(), false);
    // The local Vite server has no multiplayer lobby socket.
    await box.evaluate(input => input.click());
    await page.goto(base + 'iris-blood');
    await page.locator('#enter').click();
    if (!await box.count()) await page.locator('#enter').click();
    assert.equal(await box.isChecked(), true);
    for (const stage of ['14', '16']) {
        await page.goto(base + 'iris-blood?stage=iris-' + stage);
        if (stage === '14') await skipGriffinPrologue(page);
        else await page.locator('.iris-theatre .skip').first().click();
        await page.waitForFunction(async () => {
            const {gameState} = await import('/js/state.js');
            return gameState.tiles?.length && performance.getEntriesByType('resource')
                .some(entry => entry.name.includes('/relief/board.js'));
        });
        const result = await page.evaluate(async () => {
            const {gameState:s} = await import('/js/state.js');
            const {getBorderlessVisualGrid} = await import('/js/militaryMap.js');
            const {getBorderlessTrimRows,getAuthoredBoard} = await import('/rules/boardLayout.js');
            const {prepareBoard} = await import('/js/relief/board.js');
            const grid = getBorderlessVisualGrid(s.tiles,s.tileMap,getBorderlessTrimRows(s),getAuthoredBoard(s)?.neutralFiller===true);
            const ctx = document.createElement('canvas').getContext('2d');
            const t = grid.fillers[0];
            if (t) ctx.translate(50-t.x,50-t.y);
            const paint = prepareBoard(s,null,grid);
            paint?.(ctx);
            const ok = !!paint;
            return {ok,count:s.tiles.length,filled:!!t && ctx.getImageData(50,50,1,1).data[3]>0,
                isolated:grid.fillers.every(f=>!s.tileMap.has(f.q+','+f.r))};
        });
        assert.ok(result.ok && result.isolated, JSON.stringify({stage,result,errors}));
        if (stage==='14') {
            assert.ok(result.filled);
            await checkInteractionLayers(page);
        }
    }
    await page.goto(base);
    await box.evaluate(input => input.click());
    await page.goto(base + 'iris-blood?stage=iris-14');
    await page.waitForFunction(async () => (await import('/js/state.js')).gameState.tiles?.length);
    assert.equal(await box.isChecked(), false);
    assert.equal(await page.evaluate(() => performance.getEntriesByType('resource')
        .some(entry => entry.name.includes('/relief/board.js'))), false);
    assert.deepEqual(errors, []);
} finally {
    await browser?.close();
    await vite.close();
}
