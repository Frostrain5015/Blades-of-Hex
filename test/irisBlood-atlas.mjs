// Standalone Playwright regression for the atlas, independent of the battle runtime.
// TEST_PORT=... node test/irisBlood-atlas.mjs or BOH_IRIS_BASE=http://localhost:... to test a built site.
import assert from 'node:assert/strict';
import { BASE, launchBrowser, startServer } from './lib/helpers.mjs';
import { IRIS_BLOOD_SCENARIOS as scenarios, IRIS_BLOOD_STORAGE_KEY as storageKey } from '../campaign/content/irisBlood/chronicle.js';

const base = process.env.BOH_IRIS_BASE || BASE;
const stop = process.env.BOH_IRIS_BASE ? () => {} : await startServer();
let browser;
try {
    browser = await launchBrowser();
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    const failures = [];
    const resources = [];
    page.setDefaultTimeout(7500);
    page.on('pageerror', e => failures.push(e.message));
    page.on('response', r => { if (r.status() >= 400) failures.push(r.status() + ' ' + r.url()); });
    page.on('request', r => resources.push(new URL(r.url()).pathname));
    await page.goto(base + '/iris-blood/');
    const ready = () => page.locator('#enter').waitFor();
    await ready();
    assert.equal(page.url(), base + '/iris-blood');
    assert.equal(await page.locator('.stars').textContent(), '☆☆☆');
    assert.equal(await page.locator('.titles h2').textContent(), '花与剑');
    assert.equal(await page.locator('.general').count(), 5);
    assert.deepEqual(resources.filter(p => p.includes('/img/campaign/atlas/')), ['/img/campaign/atlas/chart.webp']);
    // In particular, adding a shared game-rules import here used to pull the engine into the Vite entry.
    assert.equal(resources.some(p => /\/(?:js\/main|campaign\/runtime\/|assets\/(?:campaign-runtime|game-|pixi|iris-(?:01|14|16)))/.test(p)), false);

    // Every geographic marker remains selectable, including the exercise near the main party.
    const inaccessible = await page.locator('.loc:not(.small)').evaluateAll(buttons => buttons
        .filter(button => {
            const b = button.getBoundingClientRect();
            return !button.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2));
        })
        .map(button => button.title));
    assert.deepEqual(inaccessible, []);

    async function assertPortraitLayout(label) {
        const collisions = await page.locator('.general .bust').evaluateAll(nodes => {
            const boxes = nodes.map(bust => ({id:bust.parentElement.dataset.idol,rect:bust.getBoundingClientRect()}));
            return boxes.flatMap(({id,rect:a},i)=>boxes.slice(i+1).filter(({rect:b})=>
                Math.min(a.right,b.right)-Math.max(a.left,b.left)>0
                && Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>0).map(({id:other})=>id+' / '+other));
        });
        assert.deepEqual(collisions,[],label);
    }
    for (const [width,height] of [[1440,900],[844,390],[390,844]]) {
        await page.setViewportSize({width,height});
        await assertPortraitLayout('world '+width+'x'+height);
        await page.click('#enter');
        await page.waitForFunction(()=>document.querySelector('#geo').dataset.base==='ak');
        await assertPortraitLayout('Akros '+width+'x'+height);
        await page.click('#backBtn');
    }
    for (const [width,height] of [[1440,900],[844,390],[390,844]]) {
        await page.setViewportSize({width,height});
        await page.goto(base + '/iris-blood#14');
        await page.reload();
        for (const view of ['ak','chart']) {
            await page.waitForFunction(key=>document.querySelector('#geo').dataset.base===key,view);
            const agrius=page.locator('.general[data-idol="G"]');
            assert.equal(await agrius.count(),1);
            assert.equal(await agrius.getAttribute('data-name'),'阿格利乌斯');
            await agrius.locator('img').evaluate(img=>img.decode());
            await assertPortraitLayout('Griffin Gate '+view+' '+width+'x'+height);
            if(view==='ak')await page.click('#backBtn');
        }
    }
    await page.setViewportSize({width:1440,height:900});
    await page.goto(base + '/iris-blood');
    await page.reload();

    await page.click('#booklet');
    assert.match(await page.locator('#bookSpread').innerText(), /00 \/ 16/);
    await page.click('#bookClose');
    await page.click('#case');
    assert.equal(await page.locator('.medal-slot.empty').count(), 8);
    assert.ok(await page.locator('.medal-slot.empty').evaluateAll(slots=>slots.every(slot=>
        slot.childNodes.length===0 && slot.getAttribute('aria-hidden')==='true' && !slot.matches('[title],[data-wear],button'))));
    await page.keyboard.press('Escape');
    for (const [i, scenario] of scenarios.entries()) {
        assert.equal(await page.locator('.titles h2').textContent(), scenario.title);
        assert.equal(await page.locator('.loc.selected').count(), 1);
        assert.equal(await page.locator('.locked-label').count(), scenario.available ? 0 : 1);
        assert.equal(await page.locator('[data-launch]').count(), 0);
        if (i !== scenarios.length - 1) await page.click('#next');
    }
    await page.click('#enter');
    assert.equal(await page.locator('.titles h2').textContent(), '花与剑');
    for (const region of ['ford', 'pe', 'ak']) {
        await page.click('[data-place="' + region + '"]');
        if (await page.locator('#geo').getAttribute('data-base') !== region) {
            await page.click('[data-place="' + region + '"]');
        }
        assert.equal(await page.locator('#geo').getAttribute('data-base'), region);
        await page.click('#backBtn');
        assert.equal(await page.locator('#geo').getAttribute('data-base'), 'chart');
    }
    await page.waitForLoadState('networkidle');
    assert.deepEqual(new Set(resources.filter(p => p.includes('/img/campaign/atlas/'))),
        new Set(['chart', 'ak', 'ford', 'pe'].map(key => '/img/campaign/atlas/' + key + '.webp')));

    // Synthetic guest data is confined to this new, disposable browser context.
    const profileKey = 'blades-of-hex.player-profile.v2';
    const oldKey = 'bladesOfHex.campaign.bloodIris';
    const legacy = { scenarioStars: { 'bi-t1-sheath': 3 } };
    const profile = { schemaVersion: 2, campaigns: { [oldKey]: legacy } };
    const seed = async () => {
        if(!page.url().endsWith('#16'))await page.goto(base + '/iris-blood#16');
        await page.evaluate(([key, value]) => localStorage.setItem(key, JSON.stringify(value)), [profileKey, profile]);
        await page.reload();
        await ready();
    };
    await seed();
    assert.equal(await page.locator('.stars').textContent(), '☆☆☆');
    await page.click('#case');
    assert.equal(await page.locator('[data-wear]').count(), 0, 'old campaign never grants new medals');
    profile.campaigns[storageKey] = { scenarioStars: { 'iris-16': 2 } };
    await seed();
    assert.equal(await page.locator('.stars').textContent(), '★★☆');
    await page.click('#booklet');
    assert.match(await page.locator('#bookSpread').innerText(), /01 \/ 16/);
    await page.click('#bookClose');
    await page.click('#case');
    assert.equal(await page.locator('[data-wear]').count(), 0, 'preview does not silently clear prerequisites');
    profile.campaigns[storageKey].scenarioStars = { 'iris-01': 1, 'iris-05': 2, 'iris-e1': 1, 'iris-16': 2 };
    await seed();
    await page.click('#case');
    assert.equal(await page.locator('[data-wear]').count(), 3);
    const wear = id => page.click('[data-wear="' + id + '"]');
    await wear(1);
    await wear(5);
    await wear(17);
    assert.equal(await page.locator('[data-wear][aria-pressed=true]').count(), 2);
    assert.match(await page.locator('.medal-count').innerText(), /先卸下/);
    await page.keyboard.press('Escape');
    await page.click('#enter');
    const brief = await page.locator('#drawer').innerText();
    for (const line of ['任务目标', '击败塞维鲁', '塞维鲁仍然在负隅顽抗，率领王国军彻底击败他。', '紫绒椅旁', '勋章配置', '敌人详情']) {
        assert.ok(brief.includes(line), line);
    }
    assert.doesNotMatch(brief,/18\s*回合|主要军事目标|次要|星级|[★☆]|王室圣堂|攻占王室御库|保护佩特拉盟军/);
    assert.equal(await page.locator('[data-launch="iris-16"]').count(), 1);
    assert.equal(await page.locator('.brief-chart [data-troop]').count(), 25);
    assert.equal(await page.locator('.brief-chart use[href="#palace-cell"]').count(), 247 + 7);
    assert.equal(await page.locator('.brief-commander .bust img').getAttribute('src'), './img/commander/谋士.webp');
    assert.equal(await page.locator('.brief-banner').getAttribute('src'), './img/flags/aurelia-regency.svg');
    assert.equal(resources.some(p => /\/(?:js\/main|campaign\/runtime\/|assets\/(?:campaign-runtime|game-|pixi|iris-16))/.test(p)), false);
    assert.equal(await page.locator('[data-wear]').count(), 8);
    const socket = i => page.locator('[data-slot="' + i + '"]');
    const award = i => page.locator('[data-wear="' + i + '"]');
    const sockets = () => page.locator('[data-slot]').evaluateAll(list =>
        list.map(btn => btn.querySelector('use')?.getAttribute('href') || null));
    assert.deepEqual(await sockets(), ['#award-1', '#award-5']);
    await wear(17);
    assert.match(await page.locator('.medal-count').innerText(), /先卸下/);
    await award(14).dragTo(socket(0));
    assert.deepEqual(await sockets(), ['#award-14', '#award-5']);
    assert.match(await page.locator('.brief-notice').innerText(), /不计入/);
    await socket(0).dragTo(socket(1));
    assert.deepEqual(await sockets(), ['#award-5', '#award-14']);
    await socket(1).dragTo(page.locator('.prebattle-medals'));
    assert.deepEqual(await sockets(), ['#award-5', null]);
    await award(17).focus();
    await page.keyboard.press('Enter');
    assert.deepEqual(await sockets(), ['#award-5', '#award-17']);
    assert.doesNotMatch(await page.locator('.brief-notice').innerText(), /不计入/);
    await socket(0).click();
    await award(18).dragTo(socket(0));
    assert.deepEqual(await sockets(), ['#award-18', '#award-17']);
    const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), profileKey);
    assert.deepEqual(saved.campaigns[storageKey].variables.equippedRoyalMedals, [1, 5], 'preview loadout never edits the permanent cabinet');
    assert.deepEqual(saved.campaigns[oldKey], legacy);
    assert.deepEqual(saved.campaigns[storageKey].scenarioStars, profile.campaigns[storageKey].scenarioStars);
    await page.reload();
    await ready();
    await page.click('#case');
    assert.equal(await page.locator('[data-wear][aria-pressed=true]').count(), 2);
    await page.keyboard.press('Escape');
    for (const [width, height] of [[390, 844], [844, 390], [320, 568]]) {
        await page.setViewportSize({ width, height });
        await page.click('#booklet');
        await page.click('[data-book-sec="0"]');
        for (let i = 0; i < 3; i++) await page.click('#bookNext');
        const fit = await page.evaluate(() => {
            const onScreen = el => {
                const b = el.getBoundingClientRect();
                return b.left >= 0 && b.top >= 0 && b.right <= innerWidth && b.bottom <= innerHeight;
            };
            return [...document.querySelectorAll('#bookClose,.book-mark,.book-nav button')].every(onScreen);
        });
        assert.ok(fit, 'book controls stay on screen at ' + width + '×' + height);
        await page.click('#bookSpread [data-book-go="16"]');
        assert.equal(await page.locator('#geo').getAttribute('data-base'), 'ak');
        await page.click('#enter');
        const size = await page.locator('#drawer').evaluate(n => [n.clientWidth,n.scrollWidth]);
        assert.equal(size[0], size[1], 'no horizontal scrolling in briefing: ' + width);
        assert.deepEqual(await sockets(), ['#award-18', '#award-17']);
        await page.keyboard.press('Escape');
        await page.click('#backBtn');
    }
    // Never use an actual account. Intercept both the profile endpoint and the outbound stage navigation.
    if (['localhost', '127.0.0.1'].includes(new URL(base).hostname)) {
        const frost = await browser.newPage({ reducedMotion: 'reduce' });
        frost.setDefaultTimeout(7500);
        const requests = [];
        let remote = structuredClone(profile);
        let mode = 'offline';
        await frost.addInitScript(key => {
            localStorage.setItem('blades_token', 'mock-game-profile');
            if (!localStorage.getItem(key)) localStorage.setItem(key, 'untouched guest data');
        }, profileKey);
        await frost.route('**/api/player-profile', async route => {
            if (route.request().method() === 'PUT') {
                await new Promise(resolve => setTimeout(resolve, 150));
                remote = route.request().postDataJSON();
                requests.push('saved');
                return route.fulfill({ json: remote });
            }
            requests.push(mode);
            if (mode === 'offline') return route.fulfill({ status: 503, json: { error: 'unavailable' } });
            if (mode === 'invalid') return route.fulfill({ json: { schemaVersion: 999 } });
            return route.fulfill({ json: remote });
        });
        await frost.route('**/iris-blood?stage=iris-16', route => {
            requests.push('stage');
            return route.fulfill({ contentType: 'text/html', body: '<body>Stage handoff</body>' });
        });
        await frost.goto(base + '/iris-blood#16');
        await frost.locator('#retryProfile').waitFor();
        assert.equal(await frost.locator('#enter').count(), 0, 'unread cloud saves are not treated as fresh profiles');
        if (resources.includes('/js/playerProfile.js')) {
            await frost.evaluate(async key => {
                const profile = await import('/js/playerProfile.js');
                profile.writeCampaignProfile(key, {});
                await profile.waitForPlayerProfileWrites();
            }, storageKey);
            assert.deepEqual(requests, ['offline'], 'a failed profile read prevents full-profile PUT');
        }
        mode = 'invalid';
        await frost.click('#retryProfile');
        await frost.locator('#retryProfile').waitFor();
        assert.deepEqual(requests, ['offline', 'invalid']);
        assert.equal(await frost.evaluate(key => localStorage.getItem(key), profileKey), 'untouched guest data');
        mode = 'online';
        await frost.click('#retryProfile');
        await frost.locator('#enter').waitFor();
        assert.equal(await frost.locator('.stars').textContent(), '★★☆');
        // Cabinet writes are real and must finish before navigation; trial swaps add no PUT.
        await frost.click('#case');
        await frost.click('[data-wear="5"]');
        await frost.click('[data-wear="1"]');
        await frost.keyboard.press('Escape');
        await frost.click('#enter');
        await frost.click('[data-wear="1"]');
        await frost.click('[data-wear="10"]');
        assert.match(await frost.locator('.brief-notice').innerText(), /不计入/);
        await frost.click('[data-launch="iris-16"]');
        await frost.waitForURL(/stage=iris-16$/);
        assert.deepEqual(requests, ['offline', 'invalid', 'online', 'saved', 'saved', 'stage']);
        assert.deepEqual(remote.campaigns[storageKey].variables.equippedRoyalMedals, [5, 1]);
        assert.deepEqual(remote.campaigns[oldKey], legacy);
        assert.equal(await frost.evaluate(key => localStorage.getItem(key), profileKey), 'untouched guest data');
        await frost.close();
    }
    assert.deepEqual(failures, []);
    console.log('Iris atlas: 20 map entries, 4 sheets, lock states, isolated saves, medals and exact finale briefing passed.');
} finally {
    await browser?.close();
    stop();
}
