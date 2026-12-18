import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { createServer } from 'vite';
import { launchBrowser, skipGriffinPrologue } from './lib/helpers.mjs';

const root=resolve(process.argv[2]||'.');
const cpu=Number(process.env.BOH_PERF_CPU||1);
const paired=process.env.BOH_PERF_PAIR==='1';
const forceDirectLabel='density>MAX_RASTER_DENSITY || label.length>32';
const plugins=paired ? [{
    name:'test-only-combat-painter-ab',
    enforce:'pre',
    transform(source,id) {
        if (!id.replaceAll('\\','/').endsWith('/js/rendering/combatResultPainter.js')) return;
        assert.ok(source.includes(forceDirectLabel));
        return source.replace(forceDirectLabel,'globalThis.__qaDirectCombatPaint || '+forceDirectLabel);
    }
}] : [];
const vite=await createServer({
    root,plugins,mode:'iris14-review',cacheDir:'.tmp-iris/vite-combat-result-perf',
    logLevel:'error',server:{port:0,host:'127.0.0.1',hmr:false}
});
await vite.listen();
const browser=await launchBrowser();
try {
    const page=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1,reducedMotion:'reduce'});
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.addInitScript(()=>{
        performance.setResourceTimingBufferSize(4096);
        window.actual=path=>import(performance.getEntriesByType('resource')
            .map(entry=>entry.name).find(url=>new URL(url).pathname===path)||path);
    });
    await page.goto(vite.resolvedUrls.local[0]+'iris-blood?stage=iris-14&perf=1',{waitUntil:'domcontentloaded',timeout:60000});
    await skipGriffinPrologue(page);
    await page.evaluate(async()=>{window.perfBoard=(await actual('/js/state.js')).gameState;});
    await page.waitForFunction(()=>perfBoard._griffinGate?.closed&&!perfBoard._campaignSequence&&!perfBoard._campaignInputLock);
    await page.waitForTimeout(1550);
    const cdp=await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate',{rate:cpu});
    const data=await page.evaluate(async paired=>{
        const {spawnMoraleEffect,iconEffects}=await actual('/js/effects.js');
        const s=perfBoard, labels=new Set(['士气上升','士气下降','混乱']);
        let pass=null;
        for (const key of ['fillText','strokeText']) {
            const original=CanvasRenderingContext2D.prototype[key];
            CanvasRenderingContext2D.prototype[key]=function(label,...args) {
                const p=pass;
                if (!p || !labels.has(label)) return original.call(this,label,...args);
                const start=performance.now();
                const result=original.call(this,label,...args);
                const metric=this.canvas.id==='gameCanvas' ? p.board : p.aux;
                metric[key]++;
                metric.ms+=performance.now()-start;
                return result;
            };
        }
        const candidates=s.tiles.filter(t=>t.unit?.hp>0).map(t=>t.unit)
            .sort((a,b)=>String(a.id).localeCompare(String(b.id)));
        const selected=candidates.slice(0,36); // same occupied locations in all versions
        const morale=selected.map(unit=>unit.morale);
        const take=(burst)=>new Promise(done=>{
            const frames=[], board={fillText:0,strokeText:0,ms:0},aux={fillText:0,strokeText:0,ms:0};
            if (burst) {
                // Match the two camps' simultaneous surge/panic after a kill,
                // through the public effect producer in each Git revision.
                selected.forEach((unit,index)=>spawnMoraleEffect({
                    id:unit.id,tile:unit.tile,morale:index%4===0 ? 0 : index%3===0 ? 1 : 3
                }));
            }
            __perfReset();
            const initial=performance.now();
            pass={board,aux};
            let previous=null;
            function frame(now) {
                if (previous!==null) frames.push(now-previous);
                previous=now;
                if (now-initial<680) requestAnimationFrame(frame);
                else {
                    pass=null;
                    const sorted=[...frames].sort((a,b)=>a-b);
                    const p=q=>Math.round(sorted[Math.max(0,Math.ceil(sorted.length*q)-1)]*100)/100;
                    done({frames:frames.length, frameP50:p(.50),frameP95:p(.95),frameMax:p(1),
                        board:{...board,ms:+board.ms.toFixed(2)},aux:{...aux,ms:+aux.ms.toFixed(2)},
                        scoped:__perfReport().filter(row=>['renderGame','combatResultTexts','drawIconEffects'].includes(row.name))});
                }
            }
            requestAnimationFrame(frame);
        });
        const reset=()=>{s.damageTexts.length=0;s.healTexts.length=0;s.shieldTexts.length=0;
            s.floatTextPending.length=0;iconEffects.length=0;};
        const rows=[];
        for (let index=0;index<3;index++) {
            for (const style of paired ? (index%2===0 ? ['direct','cached'] : ['cached','direct']) : ['current']) {
                reset();
                globalThis.__qaDirectCombatPaint=style==='direct';
                rows.push({style,type:'idle',...await take(false)});
                rows.push({style,type:'morale',...await take(true)});
            }
        }
        return {units:selected.map(u=>[u.id,u.tile.q,u.tile.r]),morale,rows};
    },paired);
    assert.ok(data.units.length>=20);
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({root,cpu,...data}));
} finally {
    await browser.close();
    await vite.close();
}
