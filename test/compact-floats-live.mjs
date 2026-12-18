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
        const outlinedSprites=new WeakMap();
        const observe=row=>{if(!resultPaint.some(r=>r.text===row.text))resultPaint.push(row);};
        const original=CanvasRenderingContext2D.prototype.fillText;
        CanvasRenderingContext2D.prototype.fillText=function(text,x,y,...tail){
            if (['护盾','攻击提高','防御降低','继续行动','再次行动','隐匿'].includes(text)
                && this.lineWidth>=1.5 && this.lineWidth<2) {
                const row={text,font:this.font,fill:this.fillStyle,outline:this.strokeStyle,blur:this.shadowBlur};
                if (this.canvas.id==='gameCanvas') observe(row); // direct miss/fallback
                else outlinedSprites.set(this.canvas,row);
            } else if (this.canvas.id==='gameCanvas'
                && ['-57','-79','-98','+23','-64','-86','+41','+19','-13'].includes(text) && this.shadowBlur>0) {
                observe({text,font:this.font,fill:this.fillStyle,shadow:this.shadowColor,blur:this.shadowBlur});
            }
            return original.call(this,text,x,y,...tail);
        };
        const drawImage=CanvasRenderingContext2D.prototype.drawImage;
        CanvasRenderingContext2D.prototype.drawImage=function(image,...args){
            if (this.canvas.id==='gameCanvas' && outlinedSprites.has(image)) observe(outlinedSprites.get(image));
            return drawImage.call(this,image,...args);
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
        const {enqueueResultFloatText,enqueueFloatText}=await actual('/js/floatTexts.js');
        const centre=s._griffinGate.sites.outwork;
        const near=s.tiles.filter(t=>t.unit?.hp>0).sort((a,b)=>Math.hypot(a.x-centre.x,a.y-centre.y)-Math.hypot(b.x-centre.x,b.y-centre.y)).slice(0,11);
        const styles=[
            {result:'statIncreased',stat:'attack',before:40,after:45},
            {result:'statReduced',stat:'defense',before:.2,after:.1},
            {result:'damage',amount:57},
            {result:'damage',amount:79,damageType:'magic'},
            {result:'damage',amount:98,isCrit:true},
            {result:'heal',amount:23},
            {result:'damage',amount:64,isCityDamage:true},
            {result:'damage',amount:86,isCityDamage:true,isCrit:true},
            {kind:'damage',value:41,isCityHeal:true,timeLeft:900},
            {result:'shield',before:20,after:39},
            {result:'shield',before:40,after:27}
        ];
        near.forEach(({x,y,q,r},i)=>{
            const entry={...styles[i],x,y,q,r};
            (entry.kind ? enqueueFloatText : enqueueResultFloatText)(entry,{gs:s,stagger:false});
        });
    });
    try {await page.waitForFunction(()=>resultPaint.length>=12,{},{timeout:6500});}
    catch(error){throw Error(JSON.stringify(await page.evaluate(()=>resultPaint)),{cause:error});}
    const paint=await page.evaluate(()=>resultPaint);
    const sizes=Object.fromEntries(paint.map(({text,font})=>[text,Number(font.match(/(\d+)px/)?.[1])]));
    assert.deepEqual(sizes,{'护盾':14,'攻击提高':14,'防御降低':14,'-57':18,'-79':24,'-98':24,'+23':18,
        '-64':18,'-86':24,'+41':18,'+19':18,'-13':18});
    const byText=Object.fromEntries(paint.map(row=>[row.text,row]));
    for (const word of ['护盾','攻击提高','防御降低']) {
        assert.equal(byText[word].blur,0);
        assert.equal(byText[word].outline,'#22202a');
    }
    for (const [number,fill,shadow,blur] of [
        ['-57','#ffffff','#000000',5],['-79','#e3a2ff','#6923d8',12],['-98','#ff4400','#ff4400',14],
        ['-64','#ffc45c','#8a3f0b',10],['-86','#ff7a32','#ff3d00',15],['+23','#44ff88','#00aa44',8],
        ['+41','#8fe3b0','#1d5c38',8],['+19','#76e7ff','#0d5a75',8],['-13','#76e7ff','#0d5a75',8]
    ]) assert.deepEqual([byText[number].fill,byText[number].shadow,byText[number].blur],[fill,shadow,blur],number);
    const rasterComparison=await page.evaluate(async()=>{
        const {createCombatResultPainter}=await actual('/js/rendering/combatResultPainter.js');
        const capture=(scale,cached)=>{
            const el=document.createElement('canvas');
            el.width=170*scale;el.height=110*scale;
            const ctx=el.getContext('2d');
            ctx.scale(scale,scale);
            ctx.globalAlpha=.74;
            ctx.textBaseline='alphabetic';
            ctx.textAlign='center';
            const painter=createCombatResultPainter(cached ? {} : {maxSprites:0});
            painter.beginFrame(scale);
            painter.draw(ctx,'攻击提高',73.25,53.45,'#85c997',14);
            const pix=ctx.getImageData(0,0,el.width,el.height).data;
            let area=0,xSum=0,ySum=0;
            for(let i=3;i<pix.length;i+=4) {
                const x=(i>>>2)%el.width,y=Math.floor((i>>>2)/el.width);
                const alpha=pix[i];
                area+=alpha;xSum+=x*alpha;ySum+=y*alpha;
            }
            return {area,cx:xSum/area/scale,cy:ySum/area/scale};
        };
        return [1,2].map(scale=>{
            const original=capture(scale,false),cached=capture(scale,true);
            return {scale,areaDelta:Math.abs(original.area-cached.area)/original.area,
                centroid:Math.hypot(original.cx-cached.cx,original.cy-cached.cy)};
        });
    });
    for(const row of rasterComparison) {
        // Applying fade to the already-composed ink changes fractional edge alpha,
        // but the glyph's coverage and motion anchor must remain comparable.
        assert.ok(row.areaDelta<.19,JSON.stringify(row));
        assert.ok(row.centroid<.75,JSON.stringify(row));
    }
    await page.evaluate(async()=>{
        const {enqueueResultFloatText}=await actual('/js/floatTexts.js');
        const {campToKey}=await actual('/rules/camps.js');
        const {getViewingCamp}=await actual('/js/state.js');
        const viewer=campToKey(getViewingCamp());
        const visible=s.tiles.find(t=>t.unit?.camp?.id===viewer);
        const hidden=s.tiles.find(t=>t.unit&&t.unit.camp.id!==viewer);
        if (!visible || !hidden) throw Error('Missing visibility fixture');
        s.skirmishFog=true;
        s.mechanics.fogOfWar=true;
        s._fogPresentationHolds=null;
        s.visibleTiles[viewer]=new Set([`${visible.q},${visible.r}`]);
        s.scoutReveals[viewer]=new Map();
        s.mechanics.alliedVision=false;
        const point=({x,y,q,r})=>({x,y,q,r});
        enqueueResultFloatText({...point(hidden),result:'continueMoving'},{gs:s,stagger:false});
        enqueueResultFloatText({...point(visible),result:'actAgain'},{gs:s,stagger:false});
        enqueueResultFloatText({...point(visible),result:'concealment',concealmentUnitId:visible.unit.id,
            visibleToCampKeys:[hidden.unit.camp.id]},{gs:s,stagger:false});
    });
    await page.waitForFunction(()=>resultPaint.some(r=>r.text==='再次行动'));
    assert.ok(await page.evaluate(()=>!resultPaint.some(r=>r.text==='继续行动'||r.text==='隐匿')),
        'cached results do not bypass fog or per-unit audience checks');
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
