// Isolated browser route smoke. Use BOH_IRIS_BASE for a separate locally built server.
import assert from 'node:assert/strict';
import { BASE, launchBrowser, startServer } from './lib/helpers.mjs';

const base = process.env.BOH_IRIS_BASE || BASE;
const stop = process.env.BOH_IRIS_BASE ? () => {} : await startServer();
let browser;
try {
    browser = await launchBrowser();
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    const errors = [];
    const responses = [];
    const resources = [];
    page.on('pageerror', err => errors.push(err.message));
    page.on('response', r => r.status() >= 400 && responses.push(r.status() + ' ' + r.url()));
    page.on('request', r => resources.push(new URL(r.url()).pathname));

    const alias=await fetch(new URL('/irisblood/?stage=iris-16',base),{redirect:'manual'});
    assert.equal(alias.status,308);
    assert.equal(alias.headers.get('location'),'/iris-blood?stage=iris-16');
    const bossTrack = '/sounds/iris-finale-bgm.mp3';
    await page.goto(base);
    assert.equal(resources.some(path => /(?:^|\/)(?:iris-blood(?:-\w+)?\.(?:js|css)|irisAtlas|aurelia-atlas)(?:\/|$)/.test(path)), false,
        'the main menu never fetches atlas code or art');
    assert.ok(!resources.includes(bossTrack), 'the main menu never fetches the boss soundtrack');
    await page.locator('#soloGameBtn').click();
    await page.locator('#campaignBtn').click();
    await page.waitForURL(/\/iris-blood$/);
    resources.length = 0;
    await page.reload();
    await page.locator('#enter').waitFor();
    assert.equal(await page.locator('#gameCanvas').count(), 0, 'atlas is a separate document');
    assert.equal(await page.locator('#campaignChronicleList').count(), 0, 'legacy campaign lobby is gone');
    assert.equal(resources.some(path => /(?:^|\/)(?:pixi(?:-\w+)?\.js|game(?:-rules)?-\w+\.js|js\/main\.js|iris-(?:01|14|16)(?:-\w+)?\.js)$/.test(path)), false,
        'atlas does not load the battle engine or any battle');

    assert.ok(!resources.includes(bossTrack), 'the atlas never fetches the boss soundtrack');
    assert.ok(!resources.some(path => path.startsWith('/img/campaign/iris-blood/')), 'the atlas does not fetch story illustrations');
    assert.equal(await page.locator('.titles h2').textContent(),'花与剑');
    await page.goto(base + '/iris-blood#14');
    await page.reload();
    await page.locator('#enter').click();
    assert.equal(await page.locator('.prebattle-medal').count(),0,'unearned medals cannot enter the released Stage 14');
    assert.equal(await page.locator('#drawer [data-launch="iris-14"]').count(),1);
    await page.locator('#drawer [data-launch="iris-14"]').click();
    await page.waitForURL(/\/iris-blood\?stage=iris-14$/);
    await page.locator('.iris-theatre[data-scene="griffin-gate"]').waitFor();
    await page.goto(base + '/iris-blood?stage=iris-15');
    await page.waitForURL(/\/iris-blood$/);
    assert.equal(await page.locator('#gameCanvas').count(),0,'new Stage 14 does not open Stage 15');
    await page.goto(base + '/iris-blood#16');
    await page.reload();
    const maybeLocal = async () => {
        if (!(await page.locator('[data-launch="iris-16"]').count())) await page.locator('#enter').click();
    };
    await maybeLocal();
    await maybeLocal();
    resources.length = 0;
    await page.locator('[data-launch="iris-16"]').click();
    await page.waitForURL(/\/iris-blood\?stage=iris-16$/);
    await page.locator('#gameCanvas').waitFor({ state: 'visible', timeout: 30000 });
    await page.waitForFunction(() => document.title.includes('王冠之重'));
    await page.locator('.iris-theatre').getByText('右边的椅子').waitFor();
    await page.waitForFunction(() => {
        const art=document.querySelector('.iris-theatre')?.shadowRoot?.querySelector('img.stage-art');
        return art?.complete && art.naturalWidth >= 1000 && art.src.endsWith('/palace.webp');
    });
    await page.waitForFunction(path => {
        const music = window.Howler?._howls.find(howl => typeof howl._src === 'string' && howl._src.endsWith(path.slice(1)));
        return music?.state() === 'loaded' && music.loop();
    }, bossTrack, { timeout: 20000 });
    assert.ok(resources.includes(bossTrack), 'stage 16 loads its own looping soundtrack');
    assert.ok(!resources.includes('/sounds/battle_bgm.mp3'), 'the default battle track is not requested by stage 16');
    await page.locator('.iris-theatre .skip').click();
    await page.waitForFunction(path => {
        const music = window.Howler?._howls.find(howl => typeof howl._src === 'string' && howl._src.endsWith(path.slice(1)));
        return music?.playing() && music.seek() > 0.05;
    }, bossTrack, { timeout: 15000 });
    const backdrop = await page.locator('body').evaluate(node => getComputedStyle(node).backgroundImage);
    assert.ok(!backdrop.includes('bg.jpg'), 'palace has no outdoor backdrop');

    await page.goto(base + '/iris-blood#10');
    await page.locator('#enter').click();
    await page.locator('[data-launch="iris-10"]').click();
    await page.waitForURL(/\/iris-blood\?stage=iris-10$/);
    await page.locator('.iris-theatre[data-scene="iris-ford-dawn"]').waitFor({timeout:30000});
    await page.goto(base + '/iris-blood?stage=iris-09');
    await page.waitForURL(/\/iris-blood$/);
    assert.equal(await page.locator('#gameCanvas').count(),0,'opening Stage 10 does not unlock Stage 9');

    await page.goto(base + '/iris-blood?stage=iris-02');
    await page.waitForURL(/\/iris-blood$/);
    await page.locator('#enter').waitFor();
    assert.equal(await page.locator('#gameCanvas').count(), 0, 'cannot bypass locked stages by typing the URL');
    assert.deepEqual(errors, [], 'no uncaught page JS errors');
    assert.deepEqual(responses.filter(s => !s.includes('/api/') && !s.includes('/auth/')), [], 'no failed static resources');

    const phoneAgents = [
        'Mozilla/5.0 (iPhone; CPU iPhone OS 18_3 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1',
        'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/131.0.0.0 Mobile Safari/537.36'
    ];
    for (const userAgent of phoneAgents) {
        const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, userAgent });
        for (const path of ['/', '/index.html', '/iris-blood', '/iris-blood?stage=iris-14', '/irisblood/?stage=iris-10', '/iris-blood.html', '/campaign/terrain-preview-air.html']) {
            const res = await mobile.goto(base + path);
            assert.equal(res.status(), 200, path);
            assert.match(res.headers()['content-type'], /^text\/plain/, path);
            assert.equal(await res.text(), '请使用PC端游玩', path);
            assert.equal(await mobile.locator('#gameCanvas,#enter').count(), 0, path);
        }
        await mobile.close();
    }
    const ipadDesktop = await browser.newPage({
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15) AppleWebKit/605.1.15 Safari/605.1.15'
    });
    await ipadDesktop.addInitScript(() => Object.defineProperty(navigator, 'maxTouchPoints', { get: () => 5 }));
    for (const path of ['/', '/iris-blood']) {
        await ipadDesktop.goto(base + path);
        assert.equal(await ipadDesktop.locator('body').innerText(), '请使用PC端游玩', path);
    }
    await ipadDesktop.close();
    console.log('Iris atlas route, isolation, direct battle and lock, and PC-only access verified.');
} finally {
    await browser?.close();
    stop();
}
