import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { launchBrowser } from './lib/helpers.mjs';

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
        await page.locator('.iris-theatre .skip').first().click({timeout:4000}).catch(()=>{});
        await page.waitForFunction(async () => {
            const {gameState} = await import('/js/state.js');
            return gameState.tiles?.length && performance.getEntriesByType('resource')
                .some(entry => entry.name.includes('/relief/board.js'));
        });
        const result = await page.evaluate(async () => {
            const {gameState:s} = await import('/js/state.js');
            const {getBorderlessVisualGrid} = await import('/js/militaryMap.js');
            const {getBorderlessTrimRows,getAuthoredBoard} = await import('/rules/boardLayout.js');
            const {drawBoard} = await import('/js/relief/board.js');
            const grid = getBorderlessVisualGrid(s.tiles,s.tileMap,getBorderlessTrimRows(s),getAuthoredBoard(s)?.neutralFiller===true);
            const ctx = document.createElement('canvas').getContext('2d');
            const t = grid.fillers[0];
            if (t) ctx.translate(50-t.x,50-t.y);
            const ok = drawBoard(ctx,s,null,grid);
            return {ok,count:s.tiles.length,filled:!!t && ctx.getImageData(50,50,1,1).data[3]>0,
                isolated:grid.fillers.every(f=>!s.tileMap.has(f.q+','+f.r))};
        });
        assert.ok(result.ok && result.isolated, JSON.stringify({stage,result,errors}));
        if (stage==='14') assert.ok(result.filled);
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
