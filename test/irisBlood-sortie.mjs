// Opening medals must survive the atlas → battle document change and a real retry.
// Only disposable browser contexts and a local Vite server touch the test profile.
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { launchBrowser, advanceIrisSurrender } from './lib/helpers.mjs';
import { IRIS_BLOOD_STORAGE_KEY } from '../campaign/content/irisBlood/chronicle.js';

const vite = await createServer({cacheDir:'.tmp-iris/vite-sortie', server:{port:0,host:'127.0.0.1',hmr:false},logLevel:'error'});
await vite.listen();
let browser;
try {
    browser = await launchBrowser();
    const p = await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
    const errors = [];
    p.on('pageerror',e => errors.push(e.message));
    const base = vite.resolvedUrls.local[0];
    const lobby = base + 'iris-blood#16';
    const scene = name => p.locator('.iris-theatre[data-scene="'+name+'"]').waitFor();
    const stars = () => p.evaluate(async key =>
        (await import('/campaign/progress.js')).readProgress(key).scenarioStars['iris-16'] || 0, IRIS_BLOOD_STORAGE_KEY);
    const inspect = async () => {
        await scene('palace');
        return p.evaluate(async () => {
            const s = (await import('/js/state.js')).gameState;
            const find = id => s.tiles.find(t=>t.unit?.id===id).unit;
            return {
                medals:s._irisMedals, gold:s.playerGold.crown, hand:s.playerHands.crown,
                commanders:['adrian','marcus','agrius','cato','severus'].map(id=>find(id).maxHp)
            };
        });
    };
    const win = async () => {
        // Use the real final blow and ending, not /win, which also suppresses saving.
        await p.evaluate(async () => {
            const s = (await import('/js/state.js')).gameState;
            const find = id => s.tiles.find(t=>t.unit?.id===id).unit;
            const {setPhase} = await import('/campaign/content/irisBlood/palaceRules.js');
            const boss = find('severus');
            setPhase(boss,3);
            boss.hp=200; // focus this fixture on the legitimate final blow
            boss.applyDamage(2000,{source:'true',attacker:find('marcus')});
        });
        await advanceIrisSurrender(p);
        for (const id of ['dawn','investiture','tomb']) {
            await scene(id);
            await p.locator('.iris-theatre .skip').click();
        }
        await scene('ending');
        await p.waitForURL(url=>url.pathname==='/iris-blood' && !url.search);
        await p.locator('#enter').waitFor();
    };
    await p.goto(lobby);
    await p.click('#enter');
    assert.equal(await p.locator('[data-wear]').count(),8);
    assert.equal(await p.locator('[data-wear][aria-pressed=true]').count(),0);
    await p.locator('[data-wear="1"]').dragTo(p.locator('[data-slot="0"]'));
    await p.click('[data-wear="5"]');
    await p.click('[data-launch]');
    const equipped = await inspect();
    assert.deepEqual(equipped,{medals:[1,5],gold:34,hand:[],commanders:[281,244,269,149,400]});
    await p.locator('.iris-theatre .skip').click();
    for(let i=0;i<3;i++) await p.locator('.iris-theatre .next').click();
    await p.waitForFunction(()=>!document.querySelector('.iris-sequence-lock'));
    await p.evaluate(async()=>{
        const {gameState:s}=await import('/js/state.js');
        s._aureliaOathUsed={crown:99,petra:99};
        s.tiles.find(t=>t.unit?.id==='adrian').unit.applyDamage(2000,{source:'true'});
    });
    await p.locator('#campaignResultOverlay.show').waitFor();
    await p.click('#campaignRetryBtn');
    assert.deepEqual(await inspect(),equipped,'retry re-applies the loadout exactly once');
    await win();
    assert.equal(await stars(),0,'borrowed medals do not save a victory');

    await p.goto(lobby);
    await p.reload({waitUntil:'domcontentloaded'}); // reinitialize the atlas with stage 16 selected
    await p.click('#enter');
    await p.click('[data-slot="0"]');
    await p.locator('[data-wear="10"]').dragTo(p.locator('[data-slot="1"]'));
    await p.click('[data-launch]');
    assert.deepEqual(await inspect(),{medals:[10],gold:24,hand:['forceMarch','shield'],commanders:[225,195,215,149,400]});
    await p.goto(lobby);
    await p.click('#enter');
    await p.click('[data-wear="10"]');
    await p.click('[data-launch]');
    assert.deepEqual(await inspect(),{medals:[],gold:24,hand:[],commanders:[225,195,215,149,400]});
    await win();
    assert.equal(await stars(),3,'a normal victory is still recorded');

    const mobile = await browser.newPage({viewport:{width:390,height:844}, isMobile:true, hasTouch:true, reducedMotion:'reduce'});
    mobile.on('pageerror',e => errors.push(e.message));
    await mobile.goto(lobby);
    await mobile.tap('#enter');
    const tray = mobile.locator('[data-wear="10"] .insignia');
    const socket = mobile.locator('[data-slot="1"]');
    const from = await tray.boundingBox(), to = await socket.boundingBox();
    const cdp = await mobile.context().newCDPSession(mobile);
    const touch = (type,rect) => cdp.send('Input.dispatchTouchEvent',{type,touchPoints:rect ?
        [{x:rect.x + rect.width/2,y:rect.y + rect.height/2}] : []});
    await touch('touchStart', from);
    await touch('touchMove', {...from,y:from.y-24});
    await touch('touchMove', to);
    await touch('touchEnd');
    await socket.locator('use[href="#award-10"]').waitFor({timeout:3000});
    await mobile.tap('[data-wear="14"]');
    assert.equal(await mobile.locator('[data-wear][aria-pressed=true]').count(),2);
    await mobile.tap('[data-slot="1"]');
    assert.equal(await mobile.locator('[data-wear][aria-pressed=true]').count(),1);
    await mobile.close();
    assert.deepEqual(errors,[]);
    console.log('Iris sortie: trial HP, gold, cards, retry, no trial progression, normal victory, touch drag and tap passed.');
} finally {
    await browser?.close();
    await vite.close();
}
