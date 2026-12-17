import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { launchBrowser } from './lib/helpers.mjs';

const external=process.env.IRIS_FORD_URL;
const vite=external?null:await createServer({mode:'iris14-review',cacheDir:'.tmp-iris/vite-ford-mortar',
    server:{port:0,host:'127.0.0.1',hmr:false},logLevel:'error'});
await vite?.listen();
let browser;
try {
    browser=await launchBrowser();
    const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'no-preference'});
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.addInitScript(()=>performance.setResourceTimingBufferSize(4096));
    await page.goto(new URL('/iris-blood?stage=iris-10',external??vite.resolvedUrls.local[0]).href);
    await page.locator('#gameCanvas').waitFor();
    for(let i=0;i<160;i++) {
        if(await page.evaluate(()=>!document.querySelector('.iris-theatre,.iris-sequence-lock') &&
            !document.querySelector('#endTurnBtn')?.disabled))break;
        const skip=page.locator('.iris-theatre .skip').first(),next=page.locator('.iris-theatre .next').first();
        if(await skip.isVisible())await skip.click({timeout:1000}).catch(()=>{});
        else if(await next.isVisible())await next.click({timeout:1000}).catch(()=>{});
        else await page.waitForTimeout(120);
    }
    const events=await page.evaluate(async()=>{
        const actual=path=>import(performance.getEntriesByType('resource').map(r=>r.name)
            .find(url=>new URL(url).pathname===path)??path);
        const {gameState:state}=await actual('/js/state.js');
        const {recoils}=await actual('/js/effects.js');
        const {playFordBattery}=await actual('/campaign/content/irisBlood/griffinPetraSalvoFx.js');
        const signal=new AbortController().signal;
        const guns=state.tiles.flatMap(tile=>tile.unit?.id.startsWith('ford-mortar-')?[tile.unit]:[])
            .sort((a,b)=>a.id.localeCompare(b.id));
        if(guns.length!==4)throw new Error('Ford battery missing');
        const targets=state.tiles.filter(tile=>tile.r===-2).slice(0,4);
        const plan=[0,1,2].flatMap(batch=>guns.map((gun,barrel)=>({gun,batch,barrel,tile:targets[barrel]})));
        const events=[];
        const push=recoils.push;
        recoils.push=function(...entries){
            for(const _ of entries)events.push({kind:'fire',time:performance.now()});
            return push.apply(this,entries);
        };
        try {
            await playFordBattery({state,signal,plan,splashAt:()=>[],impact:()=>{
                events.push({kind:'impact',time:performance.now()});
            }});
            return events;
        } finally {recoils.push=push;}
    });
    assert.equal(events.map(event=>event.kind==='fire'?'F':'I').join(''),'FFFFIIII'.repeat(3));
    const gaps=[events[8].time-events[7].time,events[16].time-events[15].time];
    assert.ok(gaps.every(gap=>gap>=125), 'the next round waits for the last impact and reload: '+gaps);
    assert.deepEqual(errors,[]);
    console.log('Ford mortar: 3 salvos of 4; actual reload gaps (ms): '+gaps.map(Math.round));
} finally {
    await browser?.close();
    await vite?.close();
}
