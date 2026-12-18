import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {launchBrowser,skipGriffinPrologue} from './lib/helpers.mjs';

const baseUrl=process.env.BOH_RESULT_TEST_URL;
const vite=baseUrl ? null : await createServer({mode:'iris14-review',cacheDir:'.tmp-iris/vite-specialization-result',
    server:{host:'127.0.0.1',port:0,hmr:false},logLevel:'error'});
await vite?.listen();
let browser;
try {
    browser=await launchBrowser();
    const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
    const errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    await page.addInitScript(()=>{
        performance.setResourceTimingBufferSize(4096);
        window.resultImport=path=>import(performance.getEntriesByType('resource')
            .map(entry=>entry.name).find(url=>new URL(url).pathname===path)||path);
    });
    await page.goto((baseUrl||vite.resolvedUrls.local[0])+'iris-blood?stage=iris-14',{waitUntil:'domcontentloaded'});
    await skipGriffinPrologue(page);
    await page.evaluate(async()=>{
        const {gameState:s}=await window.resultImport('/js/state.js');
        window.qa={s};
    });
    await page.waitForFunction(()=>qa.s._griffinGate?.closed&&!qa.s._campaignSequence&&!qa.s._campaignInputLock);
    await page.evaluate(async()=>{
        const {s}=qa;
        const {damageCityWithFeedback}=await window.resultImport('/js/cityDamageFeedback.js');
        const {Unit}=await window.resultImport('/js/Unit.js');
        const {canUnitOccupyTile}=await window.resultImport('/rules/movement.js');
        const free=s.tiles.find(t=>!t.unit&&!t.isCity&&!t._campaignReservedForTower&&t.camp===s.factions.crown
            && canUnitOccupyTile('infantry',t,s));
        if(!free)throw Error('Missing Crown land for infantry fixture');
        const unit=new Unit('infantry',s.factions.crown,free,false,'specialization-result-live');
        const city=s.tiles.find(t=>t.isCity&&t.camp===s.factions.crown&&t.hp>0);
        if(!city)throw Error('Missing unwarded city');
        const seen=[];
        qa.seen=seen;
        const render=CanvasRenderingContext2D.prototype.fillText;
        CanvasRenderingContext2D.prototype.fillText=function(text,...args){
            if(['🎖️卫戍步兵','城市瘫痪','混乱','感化'].includes(text)) seen.push({text,color:this.fillStyle,at:performance.now()});
            return render.call(this,text,...args);
        };
        unit._rank=1;
        if(!unit.chooseSpecialization('garrisonInfantry',true))throw Error('Spec refused in actual chapter');
        damageCityWithFeedback(city,city.hp,s);
        damageCityWithFeedback(city,100,s);
        const {refreshDroneSignal}=await window.resultImport('/commander/tianyan.js');
        const {hexDistance}=await window.resultImport('/rules/hex.js');
        const {getFlagColors}=await window.resultImport('/rules/camps.js');
        const {changeUnitCamp}=await window.resultImport('/js/commanderInterface.js');
        const fx=await window.resultImport('/js/effects.js');
        qa.fx=fx;
        const source=s.tiles.find(t=>!t.unit&&!t.isCity&&t.camp===s.factions.crown&&canUnitOccupyTile('infantry',t,s));
        if(!source)throw Error('Missing ground for commander');
        const distant=s.tiles.find(t=>!t.unit&&!t.isCity&&hexDistance(source,t)>5&&canUnitOccupyTile('drone',t,s));
        if(!distant)throw Error('Missing out-of-range drone fixture');
        new Unit('infantry',s.factions.crown,source,false,'tianyan-float-live','tianyan');
        const drone=new Unit('drone',s.factions.crown,distant,false,'drone-confusion-live');
        drone._isDrone=true;
        drone._droneCampKey='crown';
        refreshDroneSignal(s,s.factions.crown);
        if(!changeUnitCamp(unit,s.factions.guard,s.tiles))throw Error('Failed actual conversion');
        qa.conversionColor=getFlagColors(s.factions.guard.colorId || s.factions.guard.color).light;
    });
    await page.waitForFunction(()=>qa.seen.some(r=>r.text==='🎖️卫戍步兵')&&qa.seen.some(r=>r.text==='城市瘫痪'));
    const results=await page.evaluate(()=>
        ['🎖️卫戍步兵','城市瘫痪'].map(text=>qa.seen.find(r=>r.text===text)));
    assert.deepEqual(results.map(r=>r.color),['#e9bb69','#e99378']);
    assert.ok(results[0].at<results[1].at,'paralysis is a second result beat after impact');
    await page.waitForFunction(()=>qa.seen.some(r=>r.text==='混乱'&&r.color==='#a0a8b0')
        && qa.fx.iconEffects.some(f=>f.unitId==='drone-confusion-live'&&f.kind==='morale'&&f.glyph==='？'));
    await page.waitForFunction(()=>qa.seen.some(r=>r.text==='感化'&&r.color===qa.conversionColor));
    assert.deepEqual(errors,[]);
    console.log('Stage 14: specialization, city paralysis, signal confusion and converted faction color render');
} finally {
    await browser?.close();
    await vite?.close();
}
