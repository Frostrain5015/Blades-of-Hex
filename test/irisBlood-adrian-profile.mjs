import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { launchBrowser } from './lib/helpers.mjs';

const local=process.env.BOH_RESULT_TEST_URL;
const vite=local?null:await createServer({server:{host:'127.0.0.1',port:0,hmr:false},logLevel:'error'});
await vite?.listen();
let browser;
try {
    browser=await launchBrowser();
    const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
    const errors=[];
    page.on('pageerror',e=>errors.push(String(e)));
    await page.addInitScript(()=>performance.setResourceTimingBufferSize(4096));
    for (const stage of ['10','14','16']) {
        await page.goto(new URL('/iris-blood?stage=iris-'+stage,local||vite.resolvedUrls.local[0]).href,
            {waitUntil:'domcontentloaded'});
        await page.locator('.iris-theatre .skip, .iris-theatre .next').first().waitFor();
        const profile=await page.evaluate(async()=>{
            const mod=path=>import(performance.getEntriesByType('resource')
                .findLast(entry=>new URL(entry.name).pathname===path)?.name||path);
            const {gameState:s}=await mod('/js/state.js');
            const king=s.tiles.find(t=>t.unit?.id==='adrian')?.unit;
            const {getAttackableTiles}=await mod('/js/gameLogic.js');
            return [king._rank,king.specializationKey,king.hp,king.maxHp,king._rankRegenPct,
                king.getSpecializationAbility('cityRegen'),king._campaignCanAttack,king._campaignNoCounter,
                getAttackableTiles(king).length];
        });
        assert.deepEqual(profile,[4,'garrisonInfantry',stage==='10'?191:225,225,.15,.20,false,true,0]);
        console.log('Adrian campaign profile passed: iris-'+stage,profile);
    }
    assert.deepEqual(errors,[]);
}finally{
    await browser?.close();
    await vite?.close();
}