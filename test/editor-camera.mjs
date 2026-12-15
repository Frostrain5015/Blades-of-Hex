// Trace the actual editor drawing transform; no production debug hooks or game input.
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { launchBrowser } from './lib/helpers.mjs';
import { axialToBoardPixel } from '../rules/boardLayout.js';
import { riverVertexToPixel } from '../campaign/editor/boardModel.js';
import { createDefaultLevel } from '../campaign/runtime/schema.js';

const vite = await createServer({
    cacheDir: 'node_modules/.vite-editor-camera',
    server: { host: '127.0.0.1', port: 0, hmr: false }, logLevel: 'error'
});
let browser;
try {
    await vite.listen();
    browser = await launchBrowser();
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1.5 });
    page.setDefaultTimeout(45000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(vite.resolvedUrls.local[0]);
    await page.click('#editorBtn');
    const board = page.locator('#editorCanvas');
    await board.waitFor();
    const size = await board.boundingBox();
    assert.ok(Math.abs(size.width - size.height * 4 / 3) < 2, JSON.stringify(size));
    await board.evaluate(canvas => {
        const ctx = canvas.getContext('2d'), fill = ctx.fillText;
        ctx.fillText = function (label, ...args) {
            if (label === '0,0') {
                const {a, e, f} = ctx.getTransform(), dpr = canvas.width / 1000;
                window.editorPose = { zoom: a / dpr, x: e / dpr, y: f / dpr };
            }
            return fill.call(this, label, ...args);
        };
    });
    await page.locator('.ed-row').filter({hasText: '显示坐标'}).locator('input').check();
    const pose = () => page.evaluate(() => window.editorPose);
    const point = p => board.evaluate((canvas, p) => {
        const r = canvas.getBoundingClientRect(), { zoom, x, y } = window.editorPose;
        return [
            r.left + canvas.clientLeft + (p.x * zoom + x) * (r.width - 2 * canvas.clientLeft) / 1000,
            r.top + canvas.clientTop + (p.y * zoom + y) * (r.height - 2 * canvas.clientTop) / 750
        ];
    }, p);
    const hover = async p => {
        await page.mouse.move(...await point(p));
        return page.textContent('#editorCanvasHint');
    };
    const drag = async (from, to, button = 'left') => {
        await page.mouse.move(...from);
        await page.mouse.down({button});
        await page.mouse.move(...to, {steps: 3});
        await page.mouse.up({button});
    };
    const closeTo = (a, b) => assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < 2, a + ' vs ' + b);
    const home = { zoom: 1, x: 0, y: 0 };
    const centre = axialToBoardPixel(0, 0), east = axialToBoardPixel(1, 0);
    assert.deepEqual(await pose(), home);
    assert.match(await hover(east), /\(1, 0\).*平原/);
    const anchor = await point(east);
    await page.mouse.wheel(0, -440);
    await page.waitForFunction(() => editorPose.zoom > 1.5);
    closeTo(await point(east), anchor);
    const middle = [anchor[0] + 73, anchor[1] + 41];
    await drag(anchor, middle, 'middle');
    closeTo(await point(east), middle);
    const shifted = [middle[0] - 32, middle[1] + 52];
    await page.keyboard.down('Space');
    await drag(middle, shifted);
    await page.keyboard.up('Space');
    closeTo(await point(east), shifted);
    assert.match(await hover(east), /\(1, 0\).*平原/);
    await page.click('.editor-tab[data-tab="board"]');
    await page.keyboard.press('Control+z');
    assert.match(await page.textContent('#editorStatusBar'), /没有可撤销/);
    const paintedView = await pose();
    await drag(await point(centre), await point(east));
    assert.deepEqual(await pose(), paintedView);
    for (const p of [centre, east]) assert.match(await hover(p), /森林/);
    await page.keyboard.press('Control+z');
    assert.deepEqual(await pose(), paintedView);
    for (const p of [centre, east]) assert.match(await hover(p), /平原/);

    await page.getByRole('button', { name: '河流', exact: true }).click();
    const a = riverVertexToPixel({q: 0, r: 0, vertex: 0});
    const b = riverVertexToPixel({q: 0, r: 0, vertex: 1});
    await page.mouse.click(...await point(a));
    assert.match(await page.textContent('#editorStatusBar'), /草稿：1 个顶点/);
    await drag(await point(a), await point(b), 'middle');
    assert.match(await page.textContent('#editorStatusBar'), /草稿：1 个顶点/);
    await page.mouse.dblclick(...await point(b));
    assert.match(await page.textContent('#editorStatusBar'), /河流.+已完成/);
    await page.getByRole('button', { name: '桥梁/浅滩', exact: true }).click();
    const crossing = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    assert.match(await hover(crossing), /第 1 河段/);
    await page.mouse.click(...await point(crossing));
    assert.match(await page.textContent('#editorStatusBar'), /放置桥梁/);

    await page.locator('.ed-row').filter({ hasText: '地图布局' }).locator('select').selectOption('borderless');
    assert.deepEqual(await pose(), home);
    const rect = await board.boundingBox();
    const edge = (sx, sy) => [rect.x + rect.width * (0.5 + sx * 0.46), rect.y + rect.height * (0.5 + sy * 0.46)];
    await page.mouse.move(...edge(0, 0));
    await page.mouse.wheel(0, -2000);
    await page.waitForFunction(() => editorPose.zoom === 3);
    for (const [sx, sy] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) {
        for (let i = 0; i < 3; i++) await drag(edge(-sx, -sy), edge(sx, sy), 'middle');
        const view = await pose();
        closeTo([view.x, view.y], [sx > 0 ? 0 : -2000, sy > 0 ? 0 : -1500]);
        assert.ok(await board.evaluate(c => {
            const ctx = c.getContext('2d');
            return [0, c.width - 1].every(x => [0, c.height - 1].every(y => ctx.getImageData(x, y, 1, 1).data[3] > 0));
        }), 'render-only borderless tiles must cover every corner');
    }
    await page.keyboard.press('Home');
    assert.deepEqual(await pose(), home);
    await page.mouse.move(...edge(0, 0));
    await page.mouse.wheel(0, -300);
    await page.waitForFunction(() => editorPose.zoom > 1);
    const imported = createDefaultLevel();
    imported.board.layout = 'borderless';
    imported.title = '导入镜头测试';
    await page.locator('#editorImportInput').setInputFiles({
        name: 'camera.level.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(imported))
    });
    await page.waitForFunction(() => document.getElementById('editorLevelTitle').value === '导入镜头测试');
    assert.deepEqual(await pose(), home);
    assert.deepEqual(errors, []);
    console.log('Editor camera: anchored zoom, both pan gestures, brush/undo, river/crossing, edge coverage and resets passed.');
} finally {
    await browser?.close();
    await vite.close();
}
