import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { launchBrowser } from './lib/helpers.mjs';

const vite = await createServer({ server: { port: 0, host: '127.0.0.1', hmr: false }, logLevel: 'error' });
let browser;
try {
    await vite.listen();
    browser = await launchBrowser();
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'no-preference' });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('response', r => { if (r.url().startsWith(vite.resolvedUrls.local[0]) && r.status() >= 400) errors.push(r.url()); });
    await page.goto(vite.resolvedUrls.local[0] + 'iris-blood?stage=iris-16');
    const skip = page.locator('.iris-theatre .skip');
    const next = page.locator('.iris-theatre .next');
    await skip.waitFor();
    assert.equal(await skip.textContent(), '跳过');
    await page.evaluate(async () => {
        window.host = () => document.querySelector('.iris-theatre');
        window.stage = () => host()?.shadowRoot;
        window.advance = n => { for (let i=0;i<n;i++) stage().querySelector('.next').click(); };
        window.present = (await import('/campaign/content/irisBlood/theatre.js')).playTheatre;
        const script = await import('/campaign/content/irisBlood/finaleScript.js');
        window.story = script.scenes;
        window.lines = script.battleLines;
        window.options16 = (await import('/js/settingsRuntime.js')).settings;
        options16.soundEnabled = false;
        window.blocking = () => [...stage().querySelectorAll('.people img')].map(actor =>
            [actor.dataset.name, actor.dataset.slot, actor.offsetLeft, actor.offsetTop, actor.offsetWidth, actor.offsetHeight]);
        window.snapshot = () => ({
            cut: host().dataset.cut,
            speaking: [...stage().querySelectorAll('.people .active')].map(actor => actor.dataset.name),
            shaking: stage().querySelector('main').getAnimations().length,
            blocking: blocking()
        });
    });
    async function verifyPlate(scene) {
        await skip.waitFor();
        await page.waitForFunction(()=>!document.querySelector('.iris-theatre-curtain'));
        const result = await page.evaluate(async () => {
            await Promise.all([...stage().querySelectorAll('img')].map(img => img.decode()));
            const plate = stage().querySelector('.stage-art');
            return {
                name: host().dataset.scene, image: plate.src.split('/').pop(),
                painted: plate.naturalWidth >= 1280 && plate.naturalHeight >= 720,
                unwanted: stage().querySelectorAll('aside,svg,canvas,.log,.cue,.prop').length
            };
        });
        assert.deepEqual(result, { name:scene, image:scene+'.webp', painted:true, unwanted:0 });
    }
    await verifyPlate('palace');
    const opening = await page.evaluate(() => {
        const first = snapshot();
        advance(3); const challenge = snapshot();
        advance(3); const outcry = snapshot();
        advance(1); const after = snapshot();
        return { first, challenge, outcry, after };
    });
    assert.deepEqual(opening.first.speaking, []);
    assert.deepEqual(opening.challenge.speaking, ['塞维鲁']);
    assert.equal(opening.challenge.shaking, 0);
    assert.deepEqual(opening.outcry.speaking, ['阿格利乌斯']);
    assert.equal(opening.outcry.shaking, 1);
    assert.equal(opening.after.shaking, 0);
    assert.deepEqual(opening.challenge.blocking, opening.outcry.blocking);
    assert.deepEqual(opening.outcry.blocking, opening.first.blocking);
    await page.emulateMedia({ reducedMotion:'reduce' });
    await page.evaluate(async () => {
        const { gameState } = await import('/js/state.js');
        const camera = gameState._campaignCamera;
        const pan = camera.pan;
        window.panCount = 0;
        camera.pan = (...args) => { panCount++; pan(...args); };
        window.stopMonitoring = () => { camera.pan = pan; return panCount; };
    });
    await skip.click();

    // The palace scene leads straight to the three spoken lines on the board.
    for (const [cut, speaker] of [['150','卡托'],['151','阿格利乌斯'],['152','马库斯']]) {
        await next.waitFor();
        assert.deepEqual(await page.evaluate(() => [host().dataset.cut, stage().querySelector('article b').textContent]), [cut, speaker]);
        assert.equal(await page.locator('.iris-theatre .stage-art').count(), 0);
        await next.click();
    }
    await page.waitForFunction(() => !host() && !document.querySelector('.iris-sequence-lock'));
    assert.equal(await page.evaluate(() => stopMonitoring()), 0, 'reduced motion keeps the board still');
    await page.setViewportSize({ width:390, height:844 });
    for (const [key, scene] of Object.entries({ edict:'throne', letter:'throne', empty:'dawn', print:'investiture', tomb:'tomb' })) {
        if (key === 'letter') {
            await page.emulateMedia({ reducedMotion:'no-preference' });
            await page.evaluate(() => { options16.screenShake = false; });
        }
        await page.evaluate(key => { void present(story[key]); }, key);
        await verifyPlate(scene);
        assert.equal(await page.evaluate(()=>snapshot().shaking),0);
        const invalid = await page.evaluate(key => {
            const actors = JSON.stringify(blocking());
            const issues = [];
            for (const [index,beat] of story[key].beats.entries()) {
                if (index) advance(1);
                const now = snapshot();
                const article = stage().querySelector('article');
                const button = stage().querySelector('.next').getBoundingClientRect();
                if (JSON.stringify(now.blocking) !== actors || now.speaking.join() !== (beat.name || '') ||
                    article.scrollWidth > article.clientWidth || button.bottom > innerHeight || button.right > innerWidth) issues.push(beat.cut);
            }
            return issues;
        }, key);
        assert.deepEqual(invalid, [], key + ': speaker, blocking and mobile fit');
        await skip.click();
        await page.waitForFunction(()=>!host() && !document.querySelector('.iris-theatre-curtain'));
    }
    for (const key of ['whisper','flank','chains','betrayal']) {
        await page.evaluate(key => { present({scene:'battle', beats:lines[key]}); }, key);
        await next.waitFor();
        const actors = await page.evaluate(async () => {
            await Promise.all([...stage().querySelectorAll('img')].map(img => img.decode()));
            return blocking();
        });
        const enemy = ['whisper','flank'].includes(key);
        assert.deepEqual(actors.map(a=>a[1]), enemy ? ['right','left'] : ['left','right']);
        assert.ok(actors.every(a => a[4] > 0 && a[5] > 0));
        await next.click();
        assert.deepEqual(await page.evaluate(() => blocking()), actors);
        await next.click();
    }
    assert.deepEqual(errors, []);
    console.log('✓ Iris visual novel: 5 paintings, stable cast, dialogue lighting, restrained shake, mobile & battle staging');
} finally {
    await browser?.close();
    await vite.close();
}
