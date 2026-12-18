import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {launchBrowser,skipGriffinPrologue} from './lib/helpers.mjs';

const base=process.env.BOH_RESULT_TEST_URL;
const vite=base ? null : await createServer({mode:'iris14-review',server:{port:15484,host:'127.0.0.1',strictPort:true,hmr:false},logLevel:'error'});
await vite?.listen();
const browser=await launchBrowser();
try {
    const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.addInitScript(()=>{
        performance.setResourceTimingBufferSize(4096);
        window.actual=path=>import(performance.getEntriesByType('resource')
            .map(entry=>entry.name).find(url=>new URL(url).pathname===path)||path);
        window.resultPaint=[];
        const original=CanvasRenderingContext2D.prototype.fillText;
        CanvasRenderingContext2D.prototype.fillText=function(text,x,y,...tail){
            if (['护盾','攻击提高','防御降低','-57','-79','-98','+23'].includes(text)
                && this.canvas.id==='gameCanvas' && this.lineWidth>=1.5 && this.lineWidth<2) {
                const row={text,font:this.font,fill:this.fillStyle,outline:this.strokeStyle,blur:this.shadowBlur};
                if(!resultPaint.some(r=>r.text===text))resultPaint.push(row);
            }
            return original.call(this,text,x,y,...tail);
        };
    });
    await page.goto(new URL('/iris-blood?stage=iris-14',base||vite.resolvedUrls.local[0]).href,{waitUntil:'domcontentloaded',timeout:60000});
    await skipGriffinPrologue(page);
    await page.evaluate(async()=>{window.s=(await actual('/js/state.js')).gameState;});
    await page.waitForFunction(()=>s._griffinGate?.closed&&!s._campaignSequence&&!s._campaignInputLock);
    const opening=await page.evaluate(async()=>{
        const {getCityPoolTile}=await actual('/rules/citySiege.js');
        const cities=Object.values(s._griffinGate.sites).filter(t=>t===s._griffinGate.sites.outwork||t===s._griffinGate.sites.barracks);
        const expected=s.tiles.filter(tile=>tile.unit?.hp>0&&cities.includes(getCityPoolTile(tile,s.tileMap)))
            .map(({q,r})=>q+','+r).sort();
        const floats=(s._pendingFloatTexts||[]).filter(f=>f.kind==='shield'&&f.text==='护盾'&&f.value===0);
        return {expected,actual:floats.map(({q,r})=>q+','+r).sort(),
            sequential:floats.every((f,i)=>!i||f.delayMs>floats[i-1].delayMs)};
    });
    assert.ok(opening.expected.length>=3&&opening.sequential);
    assert.deepEqual(opening.actual,opening.expected,'actual opening ward announces every occupied covered tile once');
    await page.evaluate(async()=>{
        const {enqueueResultFloatText}=await actual('/js/floatTexts.js');
        const centre=s._griffinGate.sites.outwork;
        const near=s.tiles.filter(t=>t.unit?.hp>0).sort((a,b)=>Math.hypot(a.x-centre.x,a.y-centre.y)-Math.hypot(b.x-centre.x,b.y-centre.y)).slice(0,9);
        const styles=[
            {result:'statIncreased',stat:'attack',before:40,after:45},
            {result:'statReduced',stat:'defense',before:.2,after:.1},
            {result:'damage',amount:57},
            {result:'damage',amount:79,damageType:'magic'},
            {result:'damage',amount:98,isCrit:true},
            {result:'heal',amount:23}
        ];
        near.forEach(({x,y,q,r},i)=>enqueueResultFloatText({...styles[i%styles.length],x,y,q,r},{gs:s,stagger:false}));
    });
    try {await page.waitForFunction(()=>resultPaint.length>=7,{},{timeout:6500});}
    catch(error){throw Error(JSON.stringify(await page.evaluate(()=>resultPaint)),{cause:error});}
    const paint=await page.evaluate(()=>resultPaint);
    const sizes=Object.fromEntries(paint.map(({text,font})=>[text,Number(font.match(/(\d+)px/)?.[1])]));
    assert.deepEqual(sizes,{'护盾':14,'攻击提高':14,'防御降低':14,'-57':16,'-79':17,'-98':20,'+23':16});
    assert.ok(paint.every(row=>row.blur===0&&['#22202a','#351842'].includes(row.outline)));
    assert.equal(new Set(paint.map(row=>row.fill)).size,paint.length);
    const flags=await page.evaluate(async()=>{
        const {BatchedFlagRenderer}=await actual('/js/flagRenderer.js');
        const {drawCachedBattlefieldCloth}=await actual('/js/battlefieldClothCache.js');
        const canvas=document.createElement('canvas');canvas.width=160;canvas.height=100;
        const image={x:18,y:15,width:116,height:72,phase:1.2,colors:{main:'#c64434',dark:'#762303'}};
        const renderer=new BatchedFlagRenderer(160,100,canvas);
        const gl=renderer.gl;
        const sample=(commander)=>{
            renderer.setInstances([{...image,commander}]);renderer.render(1.25);
            const out=new Uint8Array(160*100*4);gl.readPixels(0,0,160,100,gl.RGBA,gl.UNSIGNED_BYTE,out);
            return out;
        };
        const cpu=document.createElement('canvas');cpu.width=160;cpu.height=100;
        const ctx=cpu.getContext('2d');
        function sampleCache(commander){
            ctx.clearRect(0,0,160,100);drawCachedBattlefieldCloth(ctx,[{...image,commander}],1250,.7);
            return ctx.getImageData(0,0,160,100).data;
        }
        function same(a,b){return a.some((value,index)=>index%4===3&&value>0)&&a.every((value,i)=>value===b[i]);}
        return [same(sample(false),sample(true)),same(sampleCache(false),sampleCache(true))];
    });
    assert.deepEqual(flags,[true,true],'commander metadata does not draw a sash in either cloth renderer');
    assert.deepEqual(errors,[]);
    console.log('Stage 14 opening ward: '+opening.actual.length+' occupied hexes; compact outlined floats verified in native clustered render.');
} finally {await browser.close();await vite?.close();}
