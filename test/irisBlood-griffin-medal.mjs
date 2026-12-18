
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { launchBrowser, skipGriffinPrologue } from './lib/helpers.mjs';
import { GRIFFIN_PERSONAL_WARD_HP } from '../campaign/content/irisBlood/griffinGateRules.js';

const vite=await createServer({mode:'iris14-review',cacheDir:'.tmp-iris/vite-griffin-medal',server:{
    port:0,host:'127.0.0.1',hmr:false},logLevel:'error'});
let browser;
try{
    await vite.listen();
    browser=await launchBrowser();
    const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const base=vite.resolvedUrls.local[0];
    await page.goto(base+'iris-blood#14');
    await page.locator('#enter').click();
    await page.locator('.prebattle-medal[data-wear="14"]').click();
    await page.locator('[data-launch="iris-14"]').click();
    await skipGriffinPrologue(page);
    await page.evaluate(async()=>{window.gState=(await import('/js/state.js')).gameState;});
    const calm=()=>page.waitForFunction(()=>!gState._campaignSequence&&!gState._campaignInputLock);
    await calm();
    await page.keyboard.press('Control+Backquote');
    await page.locator('#cheatInput').fill('/win');
    await page.locator('#cheatInput').press('Enter');
    for(let n=0;n<4;n++)await page.locator('.iris-theatre[data-scene="battle"] .next').click();
    await calm();
    await page.evaluate(async()=>{
        window.gOps=await import('/js/gameLogic.js');
        // Isolate damage against Varo AFTER the outer city has actually
        // changed sides; a tower-only break leaves his own ward intact.
        gOps.updateDistrictColor(gState._griffinGate.sites.outwork,gState.factions.crown);
    });
    for(const cut of ['amnesty','retreat','plea','stand']) {
        await page.locator('.iris-theatre[data-cut="'+cut+'"] .next').click();
    }
    await calm();
    await page.evaluate(()=>{
        const s=gState;
        const unit=id=>s.tiles.find(t=>t.unit?.id===id)?.unit;
        const tile=(q,r)=>s.tileMap.get(q+','+r);
        const post=(u,t)=>{
            if(t.unit)throw Error('Expected empty test firing cell');
            u.tile.unit=null;u.tile=t;t.unit=u;
        };
        window.gCrew={marcus: unit('marcus'), adrian:unit('adrian'), varo:unit('varo')};
        // Isolate two full-power real melee orders without simulating whole turns.
        post(gCrew.marcus,tile(2,-3));
        post(gCrew.adrian,tile(1,-3));
    });
    const first=await page.evaluate(async()=>{
        const {marcus,varo,adrian}=gCrew, s=gState;
        const hp=varo.hp, shield=s._griffinGate.personalWard.hp;
        if(!gOps.getAttackableTiles(marcus).includes(varo.tile))throw Error('Fixture cannot target Varo');
        const before=varo.hp+gState._griffinGate.personalWard.hp;
        gOps.attackUnit(marcus,varo);
        const hit=varo.hp+gState._griffinGate.personalWard.hp<before;
        if(!s._royalOrder(adrian,marcus))throw Error('Adrian did not enable real second action');
        await s._campaignSequence;
        const reactivated=marcus.canAct;
        const after=marcus._campaignEffects?.some(e=>/加护/.test(e.name||''))||!!marcus._aureliaOathUntilRound;
        return {hp,shield,hit,reactivated,after,medals:s._irisMedals};
    });
    assert.deepEqual([first.hp,first.shield],[280,GRIFFIN_PERSONAL_WARD_HP[1]]);
    assert.deepEqual(first.medals,[14]);
    assert.ok(first.hit&&first.reactivated&&first.after,'real second action under the medal');
    await calm();
    const result=await page.evaluate(()=>{
        const {marcus,varo}=gCrew;
        if(!gOps.getAttackableTiles(marcus).includes(varo.tile))throw Error('Fixture cannot target Varo on second action');
        const before=varo.hp+gState._griffinGate.personalWard.hp;
        gOps.attackUnit(marcus,varo);
        const hit=varo.hp+gState._griffinGate.personalWard.hp<before;
        return {hit,hp:varo.hp,remainingShield:gState._griffinGate.personalWard.hp,others:gState.gameOver};
    });
    assert.ok(result.hit && result.hp>0 && !result.others,
        'two legal Marcus strikes with the Crown Cross Medal do not come close to deleting a fresh Varo: '+JSON.stringify(result));
    assert.deepEqual(errors,[]);
    console.log('✓ Crown Cross, native second action, and two actual Marcus melee orders leave Varo at ' + result.hp + ' HP, shield ' + result.remainingShield);
}finally{
    await browser?.close();
    await vite.close();
}
