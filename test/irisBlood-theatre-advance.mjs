import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { launchBrowser } from './lib/helpers.mjs';

const base=process.env.BOH_RESULT_TEST_URL;
const vite=base ? null : await createServer({server:{host:'127.0.0.1',hmr:false},logLevel:'error'});
await vite?.listen();
const origin=base || vite.resolvedUrls.local[0];
const browser=await launchBrowser();
try {
    const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
    await page.addInitScript(()=>{
        performance.setResourceTimingBufferSize(4096);
        window.theatreModule=path=>import(performance.getEntriesByType('resource')
            .findLast(({name})=>new URL(name).pathname===path)?.name||path);
    });
    await page.goto(new URL('iris-blood?stage=iris-14&perf=1',origin).href,{waitUntil:'domcontentloaded'});
    const story=page.locator('.iris-theatre[data-scene="griffin-gate"]');
    await story.locator('.skip').waitFor();
    await page.waitForFunction(()=>!document.querySelector('.iris-theatre-curtain'));
    const coverage=await page.evaluate(async()=>{
        const {isBattlefieldCovered}=await theatreModule('/campaign/content/irisBlood/theatreCoverage.js');
        const host=document.querySelector('.iris-theatre[data-scene="griffin-gate"]');
        const sample=async transparent=>{
            // Same loaded board and graphics settings, toggle only the cover
            // claim to emulate baseline continuous paint without a second app.
            if(transparent) Object.defineProperty(host,'isConnected',{configurable:true,value:false});
            else delete host.isConnected;
            window.__perfReset();
            const gaps=[];
            const start=performance.now();
            let prev=null;
            await new Promise(done=>{
                const frame=t=>{
                    if(prev!==null) gaps.push(t-prev);
                    prev=t;
                    if(t-start<1000) requestAnimationFrame(frame);
                    else done();
                };
                requestAnimationFrame(frame);
            });
            gaps.sort((a,b)=>a-b);
            const render=window.__perfReport().find(({name})=>name==='renderGame');
            return {paint:render?.count||0,ms:render?.totalMs||0,
                p95:+gaps[Math.floor((gaps.length-1)*.95)].toFixed(1),long:gaps.filter(t=>t>33.4).length};
        };
        const covered=isBattlefieldCovered();
        const baseline=await sample(true);
        const optimized=await sample(false);
        const {spawnProjectile,getProjectileFlightMs}=await theatreModule('/js/effects.js');
        const flight=getProjectileFlightMs(0,0,90,0);
        const start=performance.now();
        const arrival=await Promise.race([
            new Promise(done=>spawnProjectile(0,0,90,0,false,()=>done(performance.now()-start),{noImpact:true})),
            new Promise(done=>setTimeout(()=>done(null),1200))]);
        return {covered,baseline,optimized,arrival,flight};
    });
    assert.equal(coverage.covered,true);
    assert.ok(coverage.optimized.paint<=8 && coverage.optimized.paint<coverage.baseline.paint,
        JSON.stringify(coverage)+' an opaque scene should paint only for board upkeep');
    assert.ok(coverage.arrival>=coverage.flight-8 && coverage.arrival<=coverage.flight+120,
        JSON.stringify(coverage)+' pending impact should not wait for the covered-board maintenance frame');
    console.log('Illustrated Stage 14 same-page A/B:',JSON.stringify(coverage));
    const firstCut=await story.getAttribute('data-cut');
    await page.mouse.click(700,195);
    await page.waitForFunction(cut=>{
        const node=document.querySelector('.iris-theatre[data-scene="griffin-gate"]');
        return node && node.dataset.cut!==cut;
    },firstCut);
    await story.locator('.skip').click();
    const opening=page.locator('.iris-theatre[data-scene="battle"]');
    await opening.locator('.next').waitFor();
    const boardPortrait=await opening.locator('.people img').first().evaluate(async img=>{
        await img.decode();
        return {src:img.currentSrc,physicalWidth:img.naturalWidth};
    });
    assert.match(boardPortrait.src,/\/commander_tr\/battle\//u,'normal desktop battle strip selects the small derivative');
    assert.ok(boardPortrait.physicalWidth>0);
    assert.equal(await page.evaluate(async()=>(await theatreModule('/campaign/content/irisBlood/theatreCoverage.js')).isBattlefieldCovered()),false,
        'board-local dialogue leaves the whole battlefield running');
    const openingCut=await opening.getAttribute('data-cut');
    await page.mouse.click(700,195);
    await page.waitForFunction(cut=>{
        const node=document.querySelector('.iris-theatre[data-scene="battle"]');
        return node && node.dataset.cut!==cut;
    },openingCut);
    await page.close();

    const fixture=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
    // A bare HTML document on Vite's origin exercises the real theatre code
    // without advancing the battle or relying on the game's current RNG.
    const url=new URL('/__theatre-input-fixture',origin).href;
    await fixture.route(url,route=>route.fulfill({contentType:'text/html',body:'<p id="background">Board selection</p>'}));
    await fixture.goto(url);
    await fixture.evaluate(async()=>{
        const {playTheatre}=await import('/campaign/content/irisBlood/theatre.js');
        const play=options=>{
            window.result='pending';
            void playTheatre(options).then(value=>{window.result=value??'finished'});
        };
        window.runDialogue=play;
        play({scene:'battle',beats:[{cut:'camera',text:'镜头正在移动'},{cut:'second',text:'第二句'},{cut:'third',text:'第三句'}],
            onBeat:beat=>beat.cut==='camera'?new Promise(resolve=>{window.releaseCue=resolve}):undefined});
    });
    const host=fixture.locator('.iris-theatre');
    const cut=(id)=>fixture.locator('.iris-theatre[data-cut="'+id+'"]');
    await cut('camera').locator('.next[aria-disabled="true"]').waitFor();
    await fixture.mouse.click(600,225);
    await fixture.mouse.click(600,225);
    assert.equal(await host.getAttribute('data-cut'),'camera','do not skip a live camera cue');
    await fixture.evaluate(()=>releaseCue());
    await cut('second').waitFor();
    await fixture.evaluate(()=>{
        const selection=document.getSelection(), background=document.querySelector('#background');
        selection.selectAllChildren(background);
        // DOM click preserves the pre-existing selection; no physical mousedown
        // is allowed to clear it and hide the bug in this regression fixture.
        document.querySelector('.iris-theatre').shadowRoot.querySelector('main').click();
    });
    await cut('third').waitFor();
    const thirdText=cut('third').locator('article p');
    await thirdText.evaluate(node=>{
        const range=document.createRange();range.selectNodeContents(node);
        const s=node.getRootNode().getSelection?.()||document.getSelection();
        s.removeAllRanges();s.addRange(range);
        node.click();
    });
    assert.equal(await host.getAttribute('data-cut'),'third','selection of spoken text must not advance');
    await cut('third').locator('.next').click();
    await host.waitFor({state:'detached'});

    await fixture.evaluate(()=>runDialogue({scene:'battle',beats:[{cut:'quiet',silent:true},{cut:'after',text:'留在这里'}],
        onBeat:beat=>beat.silent?new Promise(resolve=>{window.releaseCue=resolve}):undefined}));
    await cut('quiet').waitFor();
    await fixture.mouse.click(600,225);
    await fixture.evaluate(()=>releaseCue());
    await cut('after').waitFor();
    await cut('after').locator('.next').click();
    await host.waitFor({state:'detached'});

    await fixture.evaluate(()=>runDialogue({scene:'battle',beats:[{cut:'choose',text:'请选择路线'}],
        choices:[{id:'north',label:'北线',detail:'从北边走'},{id:'south',label:'南线',detail:'从南边走'}]}));
    await cut('choose').locator('[data-route="north"]').waitFor();
    await fixture.mouse.click(600,225);
    await fixture.keyboard.press('Enter');
    assert.equal(await fixture.evaluate(()=>result),'pending','blank clicks and Enter without a chosen route cannot choose');
    await cut('choose').locator('[data-route="north"]').click();
    await fixture.waitForFunction(()=>result==='north');
    console.log('Theatre: real Stage 14 blank clicks, buffered camera input, stale/text selections, silent beats and explicit choices passed.');

    await fixture.route('**/theatre.css*',route=>route.abort());
    await fixture.evaluate(()=>runDialogue({scene:'battle',beats:[{cut:'fallback',text:'无样式仍可推进'},{cut:'recovered',text:'下一句'}]}));
    await cut('fallback').locator('.next').waitFor();
    await fixture.mouse.click(600,225);
    await cut('recovered').waitFor();
    await cut('recovered').locator('.next').click();
    await host.waitFor({state:'detached'});
    console.log('Theatre: blank click still advances when the stylesheet cannot load.');
} finally {
    await browser.close();
    await vite?.close();
}
