// Real canvas input, compositing and hit-testing on the production campaign route.
// Vite's source modules expose game state for assertions without shipping QA hooks.
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { launchBrowser } from './lib/helpers.mjs';

const vite = await createServer({ server: { host: '127.0.0.1', port: 0, hmr: false }, logLevel: 'error' });
await vite.listen();
let browser;
try {
    browser = await launchBrowser();
    const page = await browser.newPage({ viewport: { width: 1290, height: 812 }, deviceScaleFactor: 1.25 });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('response', r => {
        if (r.status() >= 400 && r.url().startsWith(vite.resolvedUrls.local[0])) errors.push(r.status() + ' ' + r.url());
    });
    const view = () => page.evaluate(() => camera.view);
    const point = key => page.evaluate(key => {
        const { x, y } = tile(key);
        const pos = camera.project(x, y);
        const box = board.getBoundingClientRect();
        return [box.left + pos.x * box.width / 1000, box.top + pos.y * box.height / 750];
    }, key);
    const click = async key => page.mouse.click(...await point(key));
    const closeTo = (actual, expected) => assert.ok(Math.hypot(actual[0] - expected[0], actual[1] - expected[1]) < 2,
        'expected ' + expected + ', got ' + actual);
    const frames = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));

    await page.goto(vite.resolvedUrls.local[0] + 'iris-blood?stage=iris-16');
    await page.locator('.iris-theatre[data-scene="palace"]').waitFor();
    await page.evaluate(async () => {
        window.matchState = (await import('/js/state.js')).gameState;
        window.tile = key => matchState.tileMap.get(key);
        window.board = document.getElementById('gameCanvas');
        window.camera = matchState._campaignCamera;
        // Sample actual upper-layer pixels, not just the list of legal hexes.
        window.countInk = (x, y, w, h, color) => {
            const pos = camera.project(x, y);
            const sx = board.width / 1000, sy = board.height / 750;
            const source = board.getContext('2d').getImageData(
                Math.floor((pos.x - w * camera.view.zoom) * sx), Math.floor((pos.y - h * camera.view.zoom) * sy),
                Math.ceil(w * 2 * camera.view.zoom * sx), Math.ceil(h * 2 * camera.view.zoom * sy)
            ).data;
            let hits = 0;
            for (let i = 0; i < source.length; i += 4) {
                if (color(source[i], source[i + 1], source[i + 2])) hits++;
            }
            return hits;
        };
        window.ink = () => {
            const from = tile('-4,0'), to = tile('-3,0');
            return {
                movement: countInk((from.x + to.x) / 2, from.y, 3, 15, (r,g,b) => g > 138 && g-r > 48 && b-r > 28),
                reticle: countInk(to.x, to.y, 12, 12, (r,g,b) => r > 140 && r-g > 58 && r-b > 38)
            };
        };
    });
    const initial = await view();
    // Dispatch to the canvas below the theatre, proving the control itself
    // also respects the sequence lock if a captured pointer bypasses the cover.
    await page.evaluate(() => {
        const pointer = { pointerId: 7, isPrimary: true, clientX: 450, clientY: 400 };
        board.dispatchEvent(new WheelEvent('wheel', { ...pointer, deltaY: -400 }));
        board.dispatchEvent(new PointerEvent('pointerdown', pointer));
        board.dispatchEvent(new PointerEvent('pointermove', { ...pointer, clientX: 620 }));
        board.dispatchEvent(new PointerEvent('pointerup', { ...pointer, clientX: 620 }));
        board.dispatchEvent(new MouseEvent('click', pointer));
    });
    assert.deepEqual(await view(), initial);
    assert.ok(await page.evaluate(() => matchState._campaignInputLock && !matchState.selectedTile));
    await page.locator('.iris-theatre .skip').click();
    await page.waitForFunction(() => {
        if (!matchState._campaignInputLock) return true;
        document.querySelector('.iris-theatre')?.shadowRoot?.querySelector('.next:not([disabled])')?.click();
        return false;
    }, null, { polling: 120 });
    assert.deepEqual(await view(), initial, 'the tour still owns its scripted camera and returns home');

    // Render only the world-space palace pass, with no opaque canvas behind it.
    // Test all three edge directions at a fractional camera offset; separately
    // verify that both gold threads run unbroken across the contested aisle.
    const probes = await page.evaluate(() => {
        const original = { ...camera.view };
        const reports = [];
        const width = tile('1,0').x - tile('0,0').x;
        try {
            for (const [dpr, factor] of [[1, .8], [1.25, 1], [2, 1.8], [1.5, 3]]) {
                const canvas = document.createElement('canvas');
                canvas.width = 1000 * dpr; canvas.height = 750 * dpr;
                const c = canvas.getContext('2d', { willReadFrequently: true });
                c.scale(dpr, dpr);
                Object.assign(camera.view, { x: 500.41, y: 375.17, zoom: camera.home.zoom * factor });
                camera.transform(c);
                camera.floor(c);
                const w = canvas.width, h = canvas.height;
                const pixels = c.getImageData(0, 0, w, h).data;
                const at = (x, y) => {
                    const p = camera.project(x, y);
                    return [Math.floor(p.x * dpr), Math.floor(p.y * dpr)];
                };
                let samples = 0, alpha = 255, trim = 255, riser = 255;
                for (const t of matchState.tiles) {
                    for (const [dq, dr] of [[1, 0], [0, 1], [-1, 1]]) {
                        const other = tile((t.q + dq) + ',' + (t.r + dr));
                        if (!other) continue;
                        const dx = (other.x - t.x) / width, dy = (other.y - t.y) / width;
                        for (const d of [-8, 0, 8]) {
                            const [x, y] = at((t.x + other.x) / 2 - dy * d, (t.y + other.y) / 2 + dx * d);
                            if (x < 0 || y < 0 || x >= w || y >= h) continue;
                            samples++;
                            alpha = Math.min(alpha, pixels[4 * (y * w + x) + 3]);
                        }
                    }
                }
                const left = Math.max(0, at(tile('-7,0').x, 375)[0]);
                const right = at(tile('0,0').x, 375)[0];
                for (const edge of [-12.55, 12.55]) {
                    const [, y] = at(500, 375 + edge);
                    for (let x = left; x < right; x++) {
                        const k = 4 * (y * w + x) + 1;
                        trim = Math.min(trim, Math.max(pixels[k - 4 * w], pixels[k], pixels[k + 4 * w]));
                    }
                }
                // Follow the centre tread through both oblique joins.
                const t = tile('2,0');
                for (let d = -1.42 * width; d <= 1.42 * width; d += .25) {
                    const [x, y] = at(t.x + d / 2, t.y + d * Math.sqrt(3) / 2);
                    riser = Math.min(riser, pixels[4 * (y * w + x) + 1]);
                }
                reports.push({ dpr, factor, samples, alpha, trim, riser });
            }
        } finally { Object.assign(camera.view, original); }
        return reports;
    });
    for (const probe of probes) {
        const info = JSON.stringify(probe);
        assert.ok(probe.samples > 100 && probe.alpha === 255, 'opaque hex joins ' + info);
        assert.ok(probe.trim > 52, 'continuous gold edging ' + info);
        assert.ok(probe.riser > 60, 'continuous three-cell staircase ' + info);
    }
    console.log('✓ Palace: opaque tile joints, double gold borders and diagonal stairs at four DPR/zoom combinations');

    const interior = await page.evaluate(() => {
        const original = { ...camera.view };
        const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
        c.canvas.width = 1000; c.canvas.height = 750;
        const treasury = tile('-1,-4'), middle = tile('2,0');
        const owner = treasury.camp, fort = middle.fortification;
        const sample = t => Array.from(c.getImageData(t.x, t.y, 1, 1).data);
        const snapshot = () => {
            c.clearRect(0, 0, 1000, 750);
            camera.floor(c);
            return [treasury, middle, tile('2,-1'), tile('2,1')].map(sample);
        };
        try {
            const opaque = [];
            for (const key of ['-9,-6', '9,6', '9,-6', '-9,6']) {
                const { x, y } = tile(key);
                Object.assign(camera.view, { x, y, zoom: camera.home.zoom * .8, dx: -4, dy: 5 });
                c.clearRect(0, 0, 1000, 750);
                c.save(); camera.transform(c); camera.backdrop(c); c.restore();
                for (const px of [0, 999]) for (const py of [0, 749]) {
                    opaque.push(c.getImageData(px, py, 1, 1).data[3]);
                }
            }
            const before = snapshot();
            treasury.camp = matchState.factions.crown;
            middle.fortification = null;
            const broken = snapshot();
            treasury.camp = owner;
            middle.fortification = fort;
            return { before, broken, restored: snapshot(), opaque };
        } finally {
            treasury.camp = owner;
            middle.fortification = fort;
            Object.assign(camera.view, original);
        }
    });
    const { before, broken, restored, opaque } = interior;
    assert.ok(opaque.every(alpha => alpha === 255), 'backdrop covers the viewport even during a corner pan and shake');
    assert.ok(broken[0][0] > before[0][0] + 25, 'the captured treasury changes marble tint');
    assert.ok(broken[1][1] < before[1][1] - 50, 'the central riser disappears when destroyed');
    assert.deepEqual(broken.slice(2), before.slice(2), 'the flanking stairs survive');
    assert.deepEqual(restored, before, 'restoring the map restores the exact original paint');
    console.log('✓ Palace: corner coverage, captured treasury and a destroyed centre trench leave no stale paint');

    await click('-7,0');
    await page.waitForFunction(() => matchState.selectedUnit?.id === 'marcus' && performance.now() - matchState.selectionTime > 650);
    assert.ok(await page.evaluate(() => matchState.movableTiles.includes(tile('-4,0'))
        && matchState.chainAttackTiles.includes(tile('-3,0')) && !tile('-3,0').unit));
    const checkInk = async () => {
        const colors = await page.evaluate(() => ink());
        assert.ok(colors.movement > 4 && colors.reticle > 4, 'camera-aligned movement and siege marks: ' + JSON.stringify(colors));
    };
    await checkInk();
    const anchor = (await point('-4,0')).map(Math.round);
    await page.mouse.move(...anchor);
    await page.mouse.wheel(0, -475);
    await page.waitForFunction(z => camera.view.zoom > z, initial.zoom);
    closeTo(await point('-4,0'), anchor);
    const destination = [anchor[0] + 137, anchor[1] + 32];
    await page.mouse.down();
    await page.mouse.move(...destination, { steps: 4 });
    await page.mouse.up();
    await frames();
    closeTo(await point('-4,0'), destination);
    assert.ok(await page.evaluate(() => matchState.selectedUnit === tile('-7,0').unit && matchState.hoveredTile === tile('-4,0')
        && !tile('-4,0').unit && !matchState.pendingChainAttack), 'dragging from a legal destination did not move the unit');
    await checkInk();
    await click('-4,0');
    await page.waitForFunction(() => tile('-4,0').unit?.id === 'marcus' && matchState.attackableTiles.includes(tile('-3,0')));
    await page.mouse.move(...await point('-3,0'));
    await page.waitForFunction(() => board.style.cursor === 'crosshair' && ink().reticle > 6);
    await click('-3,0');
    await page.waitForFunction(() => tile('-2,0').hp < 260);
    console.log('✓ Palace: opening lock, real move/attack pixels, wheel anchor, drag suppression and post-pan move + siege');

    await page.mouse.wheel(0, -9000);
    await page.waitForFunction(z => camera.view.zoom === z * 3, initial.zoom);
    await page.mouse.wheel(0, 9000);
    await page.waitForFunction(z => camera.view.zoom === z * .8, initial.zoom);
    await page.mouse.down();
    await page.mouse.move(2, 2, { steps: 3 });
    await page.mouse.up();
    const edge = await view();
    assert.ok(Math.abs(edge.y - 375) <= 270);
    assert.ok(Math.abs(edge.x - 500 - (edge.y - 375) / Math.sqrt(3)) <= 9 * 30 * Math.sqrt(3) + .001);
    await page.evaluate(() => camera.reset());
    await frames();
    for (const key of ['-9,-6', '9,6']) {
        await page.mouse.move(...await point(key));
        assert.ok(await page.evaluate(key => matchState.hoveredTile === tile(key), key), 'edge hit ' + key);
    }
    // Place two probes beyond the original 0..1000 backing surface. Unit poles
    // are separate 2D strokes: only actual crimson cloth proves WebGL coverage.
    await page.evaluate(async () => {
        const { Unit } = await import('/js/Unit.js');
        for (const key of ['-9,-6', '9,6']) new Unit('infantry', matchState.factions.crown, tile(key), false, 'probe-' + key);
        window.flankInk = key => {
            const { x, y } = tile(key);
            return countInk(x - 7, y - 23, 6, 4, (r,g,b) => r > 110 && g < 58 && b < 85 && r - g > 80);
        };
    });
    await page.waitForFunction(() => ['-9,-6', '9,6'].every(key => flankInk(key) > 5));
    assert.deepEqual(errors, [], 'no uncaught errors or failed source requests');
    console.log('✓ Palace: bounded zoom, off-canvas release, slanted map limits and both outermost hexes + flags');
} finally {
    await browser?.close();
    await vite.close();
}
