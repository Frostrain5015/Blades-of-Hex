import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {launchBrowser} from './lib/helpers.mjs';

const baseUrl=process.env.BOH_RESULT_TEST_URL;
const vite=baseUrl ? null : await createServer({mode:'iris14-review', server:{port:0,host:'127.0.0.1',hmr:false},logLevel:'error'});
await vite?.listen();
let browser;
try {
    browser=await launchBrowser();
    const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
    page.setDefaultTimeout(15000);
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.addInitScript(()=>{
        performance.setResourceTimingBufferSize(4096);
        window.resultImport=path=>import(performance.getEntriesByType('resource')
            .map(entry=>entry.name).find(url=>new URL(url).pathname===path)||path);
    });
    await page.goto((baseUrl||vite.resolvedUrls.local[0])+'iris-blood?stage=iris-10',{waitUntil:'domcontentloaded',timeout:60000});
    await page.locator('#gameCanvas').waitFor({state:'visible'});
    await page.evaluate(async()=>{
        const {gameState:s}=await window.resultImport('/js/state.js');
        const gl=await window.resultImport('/js/gameLogic.js');
        const {on}=await window.resultImport('/js/eventBus.js');
        const fx=await window.resultImport('/js/effects.js');
        const contact=[], dodges=[];
        on('fx:shieldBlock', e=>contact.push({...e,at:performance.now()}));
        on('fx:dodge', e=>dodges.push(e));
        const glyphs=[];
        const fill=CanvasRenderingContext2D.prototype.fillText;
        CanvasRenderingContext2D.prototype.fillText=function(text,...args){
            if((['护盾','+50','-12','护盾失效'].includes(text) && ['#bae6fd','#76e7ff','#bdc2ca'].includes(this.fillStyle)
                || this.fillStyle==='#e3a2ff') && !glyphs.some(g=>g.text===text && g.color===this.fillStyle)) {
                glyphs.push({text,color:this.fillStyle,at:performance.now()});
            }
            return fill.call(this,text,...args);
        };
        window.audit={s,gl,glyphs,contact,dodges,fx};
    });
    for(let i=0;i<125;i++){
        if(await page.evaluate(()=>audit.s._ford && !audit.s._campaignSequence && !audit.s._campaignInputLock))break;
        const theater=page.locator('.iris-theatre').first();
        const skip=theater.locator('.skip'), next=theater.locator('.next');
        const btn=await skip.isVisible()?skip:await next.isVisible()?next:null;
        if(btn)await btn.click({timeout:1200}).catch(()=>{});
        else await page.waitForTimeout(100);
    }
    await page.evaluate(()=>{
        const {s,gl}=audit;
        const target=s.tiles.find(t=>t.unit?.id==='ford-guard')?.unit;
        if(!target || target.activeShield!==0) throw Error('missing unshielded guard');
        audit.target=target;
        audit.hp=target.hp;
        gl.executeTacticalCard('shield',target.tile);
        if(![...s.shieldTexts,...s.floatTextPending].some(t=>t.kind==='shield'&&t.text==='护盾')) throw Error('shield card did not queue its label');
    });
    await page.waitForFunction(()=>audit.glyphs.some(g=>g.text==='+50'));
    assert.deepEqual(await page.evaluate(()=>audit.contact), []);
    assert.deepEqual(await page.evaluate(()=>audit.glyphs.slice(0,2).map(g=>[g.text,g.color])),[['护盾','#bae6fd'],['+50','#76e7ff']]);
    assert.ok(await page.evaluate(()=>audit.glyphs[1].at-audit.glyphs[0].at>240));
    await page.evaluate(()=>{
        const {target}=audit;
        audit.hitAt=performance.now();
        target.applyDamage(12,{source:'ranged',skipAura:true,skipIrisBloodline:true});
        if(target.activeShield!==38 || target.hp!==audit.hp) throw Error('damage not absorbed');
        target._shieldTurns=1; // Exercise natural deadline in the next round.
    });
    await page.waitForFunction(()=>audit.glyphs.some(g=>g.text==='-12'));
    assert.deepEqual(await page.evaluate(()=>{
        const {target,contact,dodges,fx,glyphs}=audit;
        const icon=fx.iconEffects.some(f=>f.kind==='shield'&&f.glyph==='🛡'&&f.x===target.tile.x);
        const num=glyphs.find(g=>g.text==='-12');
        return [contact.length, dodges.length, icon, contact[0]?.at-audit.hitAt<220, contact[0]?.at<=num.at];
    }),[1,0,true,true,true]);
    // The live round pipeline applies the expiry, not a direct unit-field reset.
    await page.evaluate(()=>{
        const {s,gl,target}=audit;
        // Start at the last seat of the round to trigger upkeep without
        // running the enemy's cinematic/attacks against this test guard.
        s.currentCamp=s.factions.guard;
        s.turnCounter=s.turnOrder.length-1;
        void gl.advanceAutomatedTurn();
    });
    await page.waitForFunction(()=>audit.target._shieldTurns===0);
    await page.waitForFunction(()=>audit.glyphs.some(g=>g.text==='护盾失效'),{},{timeout:45000});
    assert.deepEqual(await page.evaluate(()=>[audit.target.activeShield, audit.glyphs.at(-1).color]),[0,'#bdc2ca']);
    const expected=await page.evaluate(()=>{
        const {gl,target}=audit;
        const hp=target.hp;
        target._shield=40;
        target._poison={remainingTicks:2,sourceCampKey:'crown',lastResolvedTurnCounter:null};
        gl.resolvePoisonAtTurnStart(target.camp);
        const damage=hp-target.hp;
        if (target.activeShield!==40 || damage<=0) throw Error('magic poison changed the shield rule or dealt no damage');
        return '-'+damage;
    });
    await page.waitForFunction(text=>audit.glyphs.some(g=>g.text===text&&g.color==='#e3a2ff'),expected);
    assert.deepEqual(errors,[]);
    console.log('Stage 10: shield label/gain, blue absorption with icon, grey expiry; actual poison in lilac');
} catch(error) {
    console.error(error);
    throw error;
} finally {
    await browser?.close();
    await vite?.close();
}
