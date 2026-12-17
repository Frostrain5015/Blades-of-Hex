import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'vite';
import { launchBrowser } from './lib/helpers.mjs';

const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const dialog = html.match(/<dialog id="campaignObjectivePanel"[\s\S]*?<\/dialog>/)[0];
const hud = html.match(/<button type="button" id="campaignObjectiveHud"[\s\S]*?<\/button>/)[0];
const vite = await createServer({ server:{port:0,host:'127.0.0.1',hmr:false}, logLevel:'error' });
await vite.listen();
let browser;
try {
    browser = await launchBrowser();
    const page = await browser.newPage({ reducedMotion:'no-preference' });
    const base = vite.resolvedUrls.local[0];
    await page.route(base+'objective-test', route => route.fulfill({
        contentType:'text/html',
        body:'<!doctype html><link rel="stylesheet" href="/css/campaignObjectives.css">' + dialog + hud
    }));
    await page.goto(base+'objective-test');
    const observed = await page.evaluate(async () => {
        const { createCampaignObjectives } = await import('/js/campaignObjectives.js');
        const state = { campaignId:'iris-blood', objectiveStates:{ gate:'active', ferry:'hidden', side:'active' }, tiles:[], tileMap:new Map() };
        const scenario = { objectives:{
            gate:{ main:true, title:'开城门' }, ferry:{ main:true,title:'抵达码头' }, side:{ main:false,title:'夺回医院' }
        } };
        const use = createCampaignObjectives(state);
        use.start(scenario, {});
        await Promise.resolve();
        const hud = document.querySelector('#campaignObjectiveHud');
        const before = hud.dataset.notice;
        function complete(id) {
            const previous = state.objectiveStates[id];
            state.objectiveStates[id] = 'completed';
            use.change(id,'completed',previous);
        }
        complete('gate'); complete('ferry'); complete('side');
        use.showFinalCompletion();
        const mark = hud.querySelector('.mission-mark path');
        const after = [hud.hidden,hud.dataset.notice,hud.querySelector('strong').textContent,
            mark?.getAttribute('pathLength'),getComputedStyle(mark).animationName];
        await new Promise(resolve => setTimeout(resolve,600));
        const drawn = parseFloat(getComputedStyle(mark).strokeDashoffset);
        use.finish();
        const closed = [hud.hidden,!!hud.querySelector('.mission-mark')];
        use.stop();
        use.start(scenario,{});
        await Promise.resolve();
        const reset = [hud.classList.contains('is-result'),hud.hidden];
        use.stop();
        return {before,after,drawn,closed,reset};
    });
    assert.equal(observed.before,'primary');
    assert.deepEqual(observed.after,[false,'completed','抵达码头','1','mission-mark']);
    assert.equal(observed.drawn,0);
    assert.deepEqual(observed.closed,[true,false]);
    assert.deepEqual(observed.reset,[false,false]);
    console.log('The final main objective preempts queued notices and draws its real checkmark.');
} finally {
    await browser?.close();
    await vite.close();
}
