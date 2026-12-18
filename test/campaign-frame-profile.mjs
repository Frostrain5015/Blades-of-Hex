/**
 * Opt-in frame sampler. Run against a local preview (BOH_RESULT_TEST_URL,
 * default :4184), or isolate any built baseline using BOH_PERF_DIST=dist.
 * BOH_BROWSER_CHANNEL=chrome uses installed Chrome/GPU; otherwise Playwright
 * Chromium may use SwiftShader. Keep viewport, DPR, GPU and workload equal.
 * node test/campaign-frame-profile.mjs [01,10,14,16,lobby,atlas] [report.json]
 * No time thresholds: different display refresh rates are not test failures.
 */
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {chromium} from 'playwright';
import {preview} from 'vite';

const stages = (process.argv[2] || 'lobby,atlas,01,10,14,16').split(',');
assert(stages.every(s=>['lobby','atlas','01','10','14','16'].includes(s)));
const dist=process.env.BOH_PERF_DIST, channel=process.env.BOH_BROWSER_CHANNEL;
const durationMs=Number(process.env.BOH_SAMPLE_MS || 2000);
assert(Number.isFinite(durationMs) && durationMs>=500 && durationMs<=15000);
const server=dist && await preview({build:{outDir:dist},preview:{port:0,host:'127.0.0.1'},logLevel:'error'});
const base=server?.resolvedUrls.local[0] || process.env.BOH_RESULT_TEST_URL || 'http://127.0.0.1:4184/';
const report={viewport:[1440,900],dpr:1,durationMs,channel:channel||'bundled-chromium',scenes:{}};
let browser;
try {
    browser=await chromium.launch({headless:true,channel});
    const cdp=await browser.newBrowserCDPSession();
    report.gpu=(await cdp.send('SystemInfo.getInfo')).gpu.auxAttributes.glRenderer;
    console.log(report.gpu);
    for(const stage of stages) {
        const context=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,reducedMotion:'no-preference'});
        try {
            const page=await context.newPage(), errors=[];
            page.on('pageerror',err=>errors.push(err.message));
            const route=stage==='lobby'?'?perf=1':stage==='atlas'?'iris-blood?perf=1':'iris-blood?stage=iris-'+stage+'&perf=1';
            await page.goto(new URL(route,base).href,{waitUntil:'domcontentloaded',timeout:60000});
            const results=report.scenes[stage]={};
            async function sample(label,ms=durationMs,wheel=false) {
                const data=await page.evaluate(async ({ms,wheel})=>{
                    window.__perfReset?.();
                    const frames=[], board=document.querySelector('#gameCanvas');
                    const rect=board?.getBoundingClientRect();
                    const cut=()=>document.querySelector('.iris-theatre')?.dataset.cut || null;
                    const startCut=cut();
                    let previous;
                    const start=performance.now();
                    await new Promise(resolve=>{function tick(t){
                        if(previous!=null) frames.push(t-previous);
                        previous=t;
                        if(wheel) board.dispatchEvent(new WheelEvent('wheel',{
                            clientX:rect.left+rect.width*.52+Math.sin(frames.length/7)*85,
                            clientY:rect.top+rect.height*.5+Math.cos(frames.length/9)*55,
                            deltaY:frames.length%10<5?-14:14,bubbles:true,cancelable:true
                        }));
                        if(t-start>=ms && frames.length) resolve(); else requestAnimationFrame(tick);
                    }requestAnimationFrame(tick);});
                    const ordered=[...frames].sort((a,b)=>a-b);
                    const percentile=f=>+ordered[Math.min(ordered.length-1,Math.ceil(f*ordered.length)-1)].toFixed(1);
                    return {durationMs:Math.round(performance.now()-start),frames:frames.length,
                        p50:percentile(.5),p95:percentile(.95),p99:percentile(.99),max:percentile(1),
                        over33:frames.filter(t=>t>33.41).length,over50:frames.filter(t=>t>50.5).length,
                        startCut,endCut:cut(),codes:(window.__perfReport?.()||[]).filter(o=>
                            ['renderGame','drawBattlefieldFlags'].includes(o.name)).map(({name,avgMs,p90Ms})=>({name,avgMs,p90Ms}))};
                },{ms,wheel}); results[label]=data;console.log(stage,label,JSON.stringify(data));
            }
            if(stage==='atlas'||stage==='lobby') {
                await page.waitForTimeout(1100); await sample('idle');
            } else {
                await page.locator('.iris-theatre').first().waitFor({state:'visible',timeout:35000});
                await page.waitForTimeout(650); await sample('intro');
                if(stage==='16') {
                    await page.locator('.iris-theatre .skip').click();
                    for(let i=0;i<3;i++) await page.locator('.iris-theatre .next').click();
                } else {
                    if(stage==='14'){
                        await page.locator('.iris-theatre .skip').click();
                        await page.locator('.iris-theatre[data-cut="shield-up-1"] .next').click();
                        await sample('wardRise',2300);
                        await page.locator('.iris-theatre[data-cut="petra-relief-1"]').waitFor();
                    }
                    let lastScene=Date.now();const until=lastScene+60000;
                    while(Date.now()<until){
                        const busy=await page.evaluate(()=>{
                            const h=document.querySelector('.iris-theatre'), shadow=h?.shadowRoot||h;
                            const buttons=shadow?.querySelectorAll('button.skip,button.next')||[];
                            const btn=[...buttons].find(b=>!b.disabled && b.getAttribute('aria-disabled')!=='true' && b.getBoundingClientRect().width);
                            btn?.click();
                            return !!(h || document.querySelector('.iris-sequence-lock'));
                        });
                        if(busy)lastScene=Date.now();else if(Date.now()-lastScene>1900)break;
                        await page.waitForTimeout(120);
                    }
                }
                await page.waitForFunction(()=>!document.querySelector('.iris-theatre,.iris-sequence-lock'),null,{timeout:12000});
                await page.waitForTimeout(550);
                await sample('board'); await sample('zoom',durationMs,true);
                assert.equal(results.zoom.endCut,null,'did not reach the live board');
                assert(results.board.codes.some(x=>x.name==='renderGame'),'board must be initialized and rendering');
            }
            assert.deepEqual(errors,[]);
            if(process.argv[3]) writeFileSync(process.argv[3],JSON.stringify(report,null,2));
        }finally{await context.close();}
    }
}finally{await browser?.close();if(server){server.httpServer.closeAllConnections?.();server.httpServer.close();}}
