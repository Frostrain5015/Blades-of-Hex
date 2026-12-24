import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { launchBrowser, skipGriffinPrologue } from './lib/helpers.mjs';
import { DECK_COMPOSITION } from '../rules/constants.js';

const vite = await createServer({ mode:'iris14-review', cacheDir:'.tmp-iris/vite-card-check', server:{port:0,host:'127.0.0.1',hmr:false},logLevel:'error' });
await vite.listen();
const browser = await launchBrowser();
try {
    const p = await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
    // 用两组可控的系统随机数，避免合法的重复牌序造成偶发失败。
    await p.addInitScript(() => {
        const original = crypto.getRandomValues.bind(crypto);
        crypto.getRandomValues = values => {
            if (values instanceof Uint32Array && values.length === 1) {
                return values.fill(Number(sessionStorage.getItem('shuffleSample')));
            }
            return original(values);
        };
    });
    const nextSample = value => p.evaluate(n => sessionStorage.setItem('shuffleSample', String(n)), value);
    const errors = [];
    p.on('pageerror', e => errors.push(e.message));
    const base = vite.resolvedUrls.local[0];
    const launch = async stage => {
        await p.goto(base+'iris-blood#'+stage);
        await p.reload({waitUntil:'domcontentloaded'});
        await p.click('#enter');
        await p.click('[data-launch]');
    };
    const opening = async stage => {
        const scene = stage === 14 ? 'griffin-gate' : 'palace';
        await p.locator('.iris-theatre[data-scene="'+scene+'"]').waitFor();
        const result = await p.evaluate(async () => {
            const { gameState:s } = await import('/js/state.js');
            const { getCurrentMatchLog } = await import('/js/matchRecorder.js');
            return { deck:s.cardDrawPile, hand:s.playerHands.crown, discard:s.cardDiscardPile,
                recorded:getCurrentMatchLog().initialState.replaySnapshot.cardDrawPile };
        });
        const { deck, recorded, hand, discard } = result;
        assert.deepEqual([...deck].sort(), [...DECK_COMPOSITION].sort());
        assert.deepEqual(recorded, deck);
        assert.deepEqual(hand, []);
        assert.deepEqual(discard, []);
        return deck;
    };
    const draw = async deck => {
        const cards = await p.evaluate(async () => {
            const {gameState:s} = await import('/js/state.js');
            const {drawCard} = await import('/js/gameLogic.js');
            return [drawCard(s.factions.crown),drawCard(s.factions.crown)];
        });
        assert.deepEqual(cards,deck.slice(-2).reverse());
    };
    await launch(14);
    const first = await opening(14);
    await skipGriffinPrologue(p);
    await draw(first);
    await nextSample(7);
    await p.click('#settingsBtn');
    await p.click('#settingsExit');
    await p.waitForURL(url=>url.pathname==='/iris-blood' && !url.search);
    await p.locator('#enter').waitFor();
    await launch(14);
    assert.notDeepEqual(await opening(14),first);
    console.log('第 14 关中途退出重进后重新洗牌');
    await launch(16);
    const second = await opening(16);
    await p.locator('.iris-theatre .skip').click();
    for(let i=0;i<3;i++) await p.locator('.iris-theatre .next').click();
    await p.waitForFunction(()=>!document.querySelector('.iris-sequence-lock'));
    await draw(second);
    await p.evaluate(async()=>{
        const {gameState:s}=await import('/js/state.js');
        s._aureliaOathUsed={crown:99,petra:99};
        s.tiles.find(t=>t.unit?.id==='adrian').unit.applyDamage(2000,{source:'true'});
    });
    await p.locator('#campaignResultOverlay.show').waitFor();
    await nextSample(0);
    await p.click('#campaignRetryBtn');
    assert.notDeepEqual(await opening(16),second);
    console.log('第 16 关战败重试后重新洗牌');
    assert.deepEqual(errors,[]);
} finally {
    await browser.close();
    await vite.close();
}
