import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { launchBrowser } from './lib/helpers.mjs';

const baseUrl=process.env.BOH_RESULT_TEST_URL;
const vite=baseUrl ? null : await createServer({server:{port:0,host:'127.0.0.1',hmr:false},logLevel:'error'});
await vite?.listen();
let browser;
try {
    browser=await launchBrowser();
    const page=await browser.newPage({viewport:{width:1280,height:850}});
    await page.addInitScript(()=>{
        performance.setResourceTimingBufferSize(4096);
        window.resultImport=path=>import(performance.getEntriesByType('resource')
            .map(entry=>entry.name).find(url=>new URL(url).pathname===path)||path);
    });
    await page.goto((baseUrl||vite.resolvedUrls.local[0])+'iris-blood?stage=iris-16',{waitUntil:'domcontentloaded'});
    await page.waitForSelector('.iris-theatre[data-scene="palace"]');
    await page.locator('.iris-theatre .skip').click();
    for(let i=0;i<3;i++) await page.locator('.iris-theatre .next').click();
    await page.waitForFunction(()=>!document.querySelector('.iris-sequence-lock'));
    const result=await page.evaluate(async()=>{
        const {gameState:s}=await window.resultImport('/js/state.js');
        const {on}=await window.resultImport('/js/eventBus.js');
        const {bindGeneral}=await window.resultImport('/campaign/content/irisBlood/royal.js');
        const adrian=s.tiles.find(t=>t.unit?.id==='adrian').unit;
        const target=s.tiles.find(t=>t.unit?.id==='agrius').unit;
        target.hp=60;
        target.canAct=false;
        target.remainingMP=0;
        bindGeneral(target,3);
        const queues=()=>[...s.damageTexts,...s.healTexts,...s.floatTextPending]
            .filter(f=>f.x===target.tile.x&&f.y===target.tile.y)
            .map(f=>[f.kind,f.text||null,f.showAt??f.lastUpdate]);
        let resolved;
        let castReleaseAt;
        const offCharge=on('fx:commanderImpact',e=>{if(e.kind==='decree')castReleaseAt=e.releaseAt;});
        const off=on('input:commanderSkillUsed',e=>{if(e.skill==='royal-order')resolved=queues();});
        try {
            const accepted=s._royalOrder(adrian,target);
            const before=queues();
            await s._campaignSequence;
            return { before, accepted, resolved, castReleaseAt, free:target.canAct&&!target._irisLock };
        } finally { off(); offCharge(); }
    });
    assert.equal(result.accepted,true);
    assert.equal(result.free,true);
    assert.deepEqual(result.before,[]);
    assert.deepEqual(result.resolved.map(([kind,tone])=>[kind,tone]),[
        ['heal',null],['status','攻击降低'],['status','防御降低'],
        ['status','再次行动'],['status','解除禁锢']
    ]);
    assert.ok(result.resolved[0][2]>=result.castReleaseAt-9);
    assert.ok(result.resolved.every((entry,index)=>!index || entry[2]>result.resolved[index-1][2]),
        'heal, Blood Rage stat changes, extra action, and cleanse have separate beats');
    console.log('Adrian: no text during windup; heal, Blood Rage changes, restored action, removed imprisonment follow on the target in order.');
} finally {
    await browser?.close();
    await vite?.close();
}
