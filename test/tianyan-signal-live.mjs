import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { launchBrowser, skipGriffinPrologue } from './lib/helpers.mjs';

const vite=await createServer({mode:'iris14-review', cacheDir:'.tmp-iris/vite-tianyan-range',
    server:{port:0,host:'127.0.0.1',hmr:false},logLevel:'error'});
await vite.listen();
let browser;
try {
    browser=await launchBrowser();
    const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
    page.setDefaultTimeout(60000);
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.goto(vite.resolvedUrls.local[0]+'iris-blood?stage=iris-14',{waitUntil:'domcontentloaded'});
    await skipGriffinPrologue(page);
    await page.evaluate(async()=>{window.s=(await import('/js/state.js')).gameState;});
    await page.waitForFunction(()=>s._griffinGate?.closed&&!s._campaignSequence&&!s._campaignInputLock);
    const points=await page.evaluate(async()=>{
        const {gameState}=await import('/js/state.js');
        const {getBoardCamera}=await import('/js/boardCamera.js');
        const {canvas,LOGICAL_W,LOGICAL_H}=await import('/js/config.js');
        const units=gameState.tiles.filter(t=>t.unit?.camp===gameState.currentCamp&&!t.unit?.commander
            && !t.isCity && !t.unit?.isEmbarked).map(t=>t.unit);
        const source=units.find(u=>u.id==='crown-center-gun')||units[0];
        const drone=units.find(u=>u.id==='crown-center-screen'&&u!==source)||units.find(u=>u!==source);
        if(!source||!drone)throw Error('No Crown unit fixtures');
        source.commander='tianyan'; drone._isDrone=true;
        gameState.commanderP1Secondary='tianyan';
        await (await import('/js/commanderFx.js')).loadCommanderFx(gameState);
        const rect=canvas.getBoundingClientRect(), camera=getBoardCamera(gameState);
        window.rangeStrokes=0;
        const stroke=CanvasRenderingContext2D.prototype.stroke;
        CanvasRenderingContext2D.prototype.stroke=function(...args){
            if(String(this.strokeStyle).replace(/\s/g,'')==='rgba(95,238,176,0.84)')rangeStrokes++;
            return stroke.apply(this,args);
        };
        return [source,drone].map(u=>{
            const p=camera.project(u.tile.x,u.tile.y);
            return {id:u.id,x:rect.left+p.x/LOGICAL_W*rect.width,y:rect.top+p.y/LOGICAL_H*rect.height};
        });
    });
    const [source,drone]=points;
    await page.mouse.move(source.x,source.y);
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    assert.equal(await page.evaluate(()=>rangeStrokes),0);
    await page.mouse.click(source.x,source.y);
    await page.waitForFunction(id=>s.inspectionTarget?.unitId===id&&rangeStrokes>0,source.id);
    await page.mouse.click(drone.x,drone.y);
    await page.waitForFunction(id=>s.inspectionTarget?.unitId===id,drone.id);
    await page.evaluate(()=>{rangeStrokes=0;return new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));});
    assert.equal(await page.evaluate(()=>rangeStrokes),0);
    assert.deepEqual(errors,[]);
    console.log('Stage 14 live clicks: no range on hover or drone selection; carrier-style range on selecting Tianyan');
} finally {
    await browser?.close();
    await vite.close();
}
