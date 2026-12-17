// End-to-end strike: story character and a regular ranged commander. No profile writes.
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { launchBrowser } from './lib/helpers.mjs';

const vite = await createServer({ cacheDir: '.tmp-iris/qixue-vite-cache',
    server: { port: 0, host: '127.0.0.1', hmr: false }, logLevel: 'error' });
await vite.listen();
let browser;
try {
    browser = await launchBrowser();
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(vite.resolvedUrls.local[0] + 'iris-blood?stage=iris-16', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.iris-theatre[data-scene="palace"]');
    await page.locator('.iris-theatre .skip').click();
    for (let i = 0; i < 3; i++) await page.locator('.iris-theatre .next').click();
    await page.waitForFunction(() => !document.querySelector('.iris-sequence-lock'));
    const outcome = await page.evaluate(async () => {
        const { gameState: s } = await import('/js/state.js');
        const { attackUnit, getAttackableTiles } = await import('/js/gameLogic.js');
        const { Unit } = await import('/js/Unit.js');
        const { relocate } = await import('/campaign/content/irisBlood/palaceRules.js');
        const { drawFxLayer } = await import('/js/fxRegistry.js');
        const { settings } = await import('/js/config.js');
        const { screenShake } = await import('/js/effects.js');
        const { loadCommanderFx } = await import('/js/commanderFx.js');
        const { on } = await import('/js/eventBus.js');
        const { default: berserker } = await import('/commander/berserker.js');
        const { HEX_NEIGHBORS } = await import('/rules/hex.js');
        const events = [];
        on('fx:qixueSlash', e => events.push({ ...e, received: performance.now() }));
        const get = (q, r) => s.tileMap.get(q + ',' + r);
        const agrius = s.tiles.find(t => t.unit?.id === 'agrius').unit;
        const results = [];
        for (const ranged of [false, true]) {
            if (ranged) await loadCommanderFx({ commanderP1: 'berserker' });
            settings.reducedMotion = ranged;
            // Keep the five-hit control in an unobstructed palace room.
            const q = ranged ? -2 : -6, r = ranged ? 3 : -4;
            const center = get(q, r);
            const origin = get(q - (ranged ? 2 : 1), r);
            const entries = [center, ...HEX_NEIGHBORS.map(([dq,dr]) => get(q + dq, r + dr))];
            const unit = ranged ? new Unit('archer', s.currentCamp, origin, false, 'bow', 'berserker') : agrius;
            if (ranged) origin.unit = unit;
            else relocate(s, unit, origin);
            const guard = s.tiles.find(t => t.unit?.camp.id === 'guard').unit.camp;
            const ally = s.tiles.find(t => t.unit?.camp.id === 'petra').unit.camp;
            for (const [i, t] of entries.entries()) {
                if (t === origin) continue;
                t.unit = new Unit('infantry', ranged && i === 3 ? ally : guard, t, false, 'test-' + i);
                t.unit.rollDodge = () => false;
            }
            const before = unit.hp;
            berserker.activeSkill.onActivate(unit, { spawnFx() {}, logMessage() {} });
            const cost = before - unit.hp;
            unit.canAct = true;
            s.selectedUnit = unit;
            s.hoveredTile = center;
            s.attackableTiles = getAttackableTiles(unit);
            if (!s.attackableTiles.includes(center)) throw Error('illegal fixture ' + unit.id);
            const canvas = document.createElement('canvas');
            canvas.width = canvas.height = 200;
            const c = canvas.getContext('2d', { willReadFrequently: true });
            c.translate(100 - center.x, 100 - center.y);
            const labels = [];
            const captureLabel = t => { if (/^[0-9]+%$/.test(t)) labels.push(t); };
            c.fillText = c.strokeText = captureLabel;
            c.strokeStyle = '#ff715dcc';
            const previewStroke = c.strokeStyle, stroke = c.stroke.bind(c);
            c.strokeStyle = '#000';
            let outlines = 0;
            c.stroke = (...args) => { if (c.strokeStyle === previewStroke) outlines++; return stroke(...args); };
            drawFxLayer('aboveUnits', c, performance.now());
            const previewCount = outlines;
            const coeffs = [];
            const original = unit._resolveDamage;
            unit._resolveDamage = function(a,b,k,...args) {
                if (b !== center.unit) coeffs.push([b.id, k]);
                return original.call(this,a,b,k,...args);
            };
            attackUnit(unit, center.unit);
            const event = events.at(-1);
            if (!event || events.length !== results.length + 1) throw Error('no strike: ' + unit.id);
            if (!(event.qixueImpactAt > event.received + 150)) throw Error('strike must announce its future contact frame');
            const now = event.qixueImpactAt;
            const arc = c.arc.bind(c), heads = [];
            c.arc = (...args) => { heads.push(args[4]); arc(...args); };
            const paint = delay => {
                heads.length = 0;
                c.clearRect(center.x - 100, center.y - 100, 200, 200);
                drawFxLayer('combatFx', c, now + delay);
                const alpha = (x, y) => c.getImageData(x, y, 1, 1).data[3];
                return [alpha(152, 100), alpha(48, 100), alpha(126, 145)];
            };
            const oldShake = screenShake.endsAt;
            const early = ranged && paint(-40);
            const sweep = [18, 42, 58, 83].map(t => { paint(t); return heads[0]; });
            // Outside the fan rim at the east-facing enemy, not on the attacker side.
            const flecks = [83, 185].map(t => {
                paint(t);
                const pixels = c.getImageData(175, 90, 23, 20).data;
                return pixels.some((v, j) => j % 4 === 0 && v > 120 && v > pixels[j+1] * 2 && pixels[j+3] > 110);
            });
            const peak = paint(ranged ? 30 : 290);
            const done = paint(700);
            results.push({ cost, expected: Math.round(before * .3), coeffs, labels, previewCount, early, peak, done, sweep, flecks,
                actualHits: event.qixueHpDamage > 0 && event.berserkerSplash.every(h => h.hpDamage > 0),
                consumed: !unit._berserkerQixue, delayed: event.qixueImpactMs > 0,
                noShake: oldShake === screenShake.endsAt, hits: event.berserkerSplash.map(h => h.unitId) });
        }
        return results;
    });
    for (const [i, o] of outcome.entries()) {
        const expected = [['test-1', .66], ['test-2', .38], ['test-3', .44], ['test-5', .44], ['test-6', .38]];
        if (i) expected.splice(2, 1); // ally; rearward test-4 is an enemy but out of the fan
        assert.equal(o.cost, o.expected);
        assert.equal(o.consumed, true);
        assert.deepEqual(o.coeffs, expected);
        assert.deepEqual(o.hits, expected.map(([id]) => id));
        assert.deepEqual(o.labels, [], 'preview never draws numeric damage multipliers');
        assert.equal(o.previewCount, expected.length, 'preview keeps a hex outline for all affected units');
        assert.equal(o.delayed, true, 'both front-line and ranged attacks use the short visible windup');
        assert.ok(o.actualHits);
        assert.deepEqual(o.flecks, [false, !i], 'outward particles start only as the blade reaches this enemy, never in reduced motion');
        const [a, b, c, d] = o.sweep;
        assert.ok(i ? a === d : a < b && b === c && c < d, 'only the moving blade briefly holds on contact');
        if (i) { assert.deepEqual(o.early, [0, 0, 0]); assert.equal(o.noShake, true); }
        assert.ok(o.peak[0] > 0 && o.peak[1] === 0 && o.peak[2] > 0, JSON.stringify(o));
        assert.deepEqual(o.done, [0, 0, 0]);
        console.log('✓ ' + (i ? 'ranged / reduced motion / ally excluded' : 'Agrius / animated') + ': preview, damage and directional slash agree');
    }
    assert.deepEqual(errors, []);
} finally {
    await browser?.close();
    await vite.close();
}
