import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { launchBrowser, skipGriffinPrologue } from './lib/helpers.mjs';

const baseUrl=process.env.BOH_RESULT_TEST_URL;
const vite=baseUrl ? null : await createServer({mode:'iris14-review',cacheDir:'.tmp-iris/vite-fortification-ready',
    server:{port:0,host:'127.0.0.1',hmr:false},logLevel:'error'});
await vite?.listen();
let browser;
try {
    browser=await launchBrowser();
    const page=await browser.newPage({viewport:{width:1440,height:880},reducedMotion:'reduce'});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>{
        performance.setResourceTimingBufferSize(4096);
        window.resultImport=path=>import(performance.getEntriesByType('resource')
            .map(entry=>entry.name).find(url=>new URL(url).pathname===path)||path);
    });
    await page.goto((baseUrl||vite.resolvedUrls.local[0])+'iris-blood?stage=iris-14',{waitUntil:'domcontentloaded'});
    await skipGriffinPrologue(page);
    await page.evaluate(async()=>{window.s=(await window.resultImport('/js/state.js')).gameState;});
    await page.waitForFunction(()=>s._griffinGate?.closed&&!s._campaignSequence&&!s._campaignInputLock);
    const model=await page.evaluate(async()=>{
        const {canBuildBunkerAt}=await window.resultImport('/rules/construction.js');
        const {executeConstructionAt}=await window.resultImport('/js/gameLogic.js');
        const {isDefenseBuildingOperational}=await window.resultImport('/rules/fortificationReadiness.js');
        const tile=s.tiles.find(t=>t.camp===s.currentCamp&&!t._campaignReservedForTower&&canBuildBunkerAt(s.currentCamp,t,s));
        if(!tile)throw Error('No legal Crown bunker tile in live board');
        s.playerGold[s.currentCamp.id]=100;
        window.constructionGlyphs=new Set();
        const fill=CanvasRenderingContext2D.prototype.fillText;
        CanvasRenderingContext2D.prototype.fillText=function(text,...args){
            if(String(text).includes('碉堡')||String(text).includes('施工')||String(text).includes('建设')) constructionGlyphs.add(String(text));
            return fill.call(this,text,...args);
        };
        const ok=executeConstructionAt('bunker',tile);
        return [ok,tile.unit?.type,isDefenseBuildingOperational(tile.unit),!!tile.unit?._constructionScaffold];
    });
    assert.deepEqual(model,[true,'mgNest',false,false]);
    await page.waitForFunction(()=>constructionGlyphs.has('🛠️碉堡'));
    assert.deepEqual(await page.evaluate(()=>[...constructionGlyphs]),['🛠️碉堡']);
    assert.deepEqual(errors,[]);
    console.log('Stage 14 live board: complete bunker model, dormant mechanics and exactly one direct construction label');
} finally {
    await browser?.close();
    await vite?.close();
}
