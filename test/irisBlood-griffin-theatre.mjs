import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { launchBrowser } from './lib/helpers.mjs';

const vite = await createServer({
    mode:'iris14-review', cacheDir:'.tmp-iris/vite-griffin-theatre',
    server:{ host:'127.0.0.1', port:0, hmr:false }, logLevel:'error'
});
let browser;
try {
    await vite.listen();
    browser = await launchBrowser();
    const base = vite.resolvedUrls.local[0];
    const errors = [];

    for (const {reduced,skipPrologue,openingOnly} of [
        {reduced:false,skipPrologue:false},
        {reduced:false,skipPrologue:true,openingOnly:true},
        {reduced:true,skipPrologue:true}
    ]) {
        const page = await browser.newPage({
            viewport:reduced ? { width:844, height:390 } : { width:1440, height:900 },
            reducedMotion:reduced ? 'reduce' : 'no-preference', hasTouch:reduced
        });
        page.on('pageerror', e=>errors.push(e.message));
        page.on('response', r=>{if(r.status()>=400 && r.url().startsWith(base)) errors.push(r.url());});
        if(openingOnly) {
            // Routing disables the cache. Reproduce the original flash when
            // both board strips must wait for their shadow stylesheet.
            await page.route(/theatre\.css(?:\?|$)/,async route=>{
                await new Promise(resolve=>setTimeout(resolve,260));
                await route.continue();
            });
        }
        const theatre = page.locator('.iris-theatre');
        const ready = () => page.waitForFunction(()=>!host() && !state._campaignInputLock && !state._campaignSequence);
        const scene = async name => {
            await page.locator('.iris-theatre[data-scene="'+name+'"]').waitFor();
            await page.waitForFunction(()=>!document.querySelector('.iris-theatre-curtain'));
            const plate = await page.evaluate(async()=>{
                const art=frame().querySelector('.stage-art');
                if (!art) return null;
                await art.decode();
                return [art.src.split('/').pop(),art.naturalWidth>=1280 && art.naturalHeight>=720];
            });
            assert.deepEqual(plate,name==='battle'?null:[name+'.webp',true]);
        };
        const advance = async () => {
            await page.keyboard.press('Control+Backquote');
            const input=page.locator('#cheatInput');
            await input.fill('/win');
            await input.press('Enter');
            await input.waitFor({state:'hidden'});
        };
        // Visit every line with the live reader, including the one deliberately
        // held while the guard fades out. A skipped ending may not choose a road.
        const read = async (key, bank = 'story', finish = true) => {
            assert.deepEqual(await page.evaluate(async ([key, bank])=>{
                const entry=window[bank][key], script=Array.isArray(entry)?entry:entry.beats, root=frame(), errors=[];
                await Promise.all([...root.querySelectorAll('.people img')].map(img=>img.decode()));
                const next=root.querySelector('.next');
                for(const [i,beat] of script.entries()) {
                    if(i>0)next.click();
                    const article=root.querySelector('article');
                    const active=[...root.querySelectorAll('.people .active')].map(n=>n.dataset.name);
                    const shaking=root.querySelector('main').getAnimations().length>0;
                    if(host()?.dataset.cut!==beat.cut || active.join()!==(beat.name||'') ||
                        article.querySelector('p').textContent!==beat.text ||
                        article.scrollWidth>article.clientWidth || article.scrollHeight>article.clientHeight+1 ||
                        (shaking && (beat.quiet || matchMedia('(prefers-reduced-motion: reduce)').matches)))
                        errors.push([beat.cut,host()?.dataset.cut,active,article.scrollHeight-article.clientHeight]);
                    if(beat.cut==='last') {
                        next.click();
                        if(host().dataset.cut!=='last')errors.push('missed pause');
                        while(next.hasAttribute('aria-disabled'))await new Promise(r=>requestAnimationFrame(r));
                        if(!root.querySelector('[data-name="瓦罗"].departed'))errors.push('guard stayed');
                    }
                }
                return errors;
            },[key, bank]),[],key+' reduced='+reduced);
            if(finish)await theatre.locator('.next').click();
        };

        await page.goto(base+'iris-blood?stage=iris-14');
        await page.evaluate(async()=>{
            window.state=(await import('/js/state.js')).gameState;
            const scriptMod=await import('/campaign/content/irisBlood/griffinScript.js');
            window.story=scriptMod.griffinScenes;
            window.battleLines=scriptMod.griffinBattleLines;
            window.host=()=>document.querySelector('.iris-theatre');
            window.frame=()=>host()?.shadowRoot;
        });
        await scene('griffin-gate');
        await page.evaluate(async()=>{
            const {getBoardCamera}=await import('/js/boardCamera.js');
            const {frameInfo}=await import('/js/config.js');
            window.openingCamera=getBoardCamera(state);
            window.openingMoves=[];
            const pan=openingCamera.pan.bind(openingCamera);
            openingCamera.pan=(from,to,progress)=>{
                if(progress<1 && openingMoves.at(-1)?.from!==from)openingMoves.push({from,to});
                return pan(from,to,progress);
            };
            window.towerRevealFrames=new Map();

            const markTower=()=>{
                const frame=frameInfo.now;
                towerRevealFrames.set(frame,(towerRevealFrames.get(frame)||0)+1);
            };
            const proto=CanvasRenderingContext2D.prototype;
            const fillRect=proto.fillRect, drawImage=proto.drawImage;
            proto.fillRect=function(x,y,w,h){
                if(this.canvas.id==='gameCanvas'&&x===-33&&y===-70&&w===66&&h===69)markTower();
                return fillRect.call(this,x,y,w,h);
            };
            proto.drawImage=function(...args) {
                const [,x,y,w,h]=args;
                // Fully raised towers use cached art, including the first
                // visible frame under reduced motion.
                if(this.canvas.id==='gameCanvas'&&w===62&&h===59) {
                    // When a forming tower clips the same artwork, its caller
                    // already translated to the live tower's world position.
                    const origin=this.getTransform();
                    const rx=this.canvas.width/1000, ry=this.canvas.height/750;
                    if(state._griffinGate.towers.some(t=>{
                        if(x===t.tile.x-31&&y===t.tile.y-33)return true;
                        const at=openingCamera.project(t.tile.x,t.tile.y);
                        return x===-31&&y===-33&&Math.abs(origin.e-at.x*rx)<1&&Math.abs(origin.f-at.y*ry)<1;
                    }))markTower();
                }
                return drawImage.apply(this,args);
            };
            window.openingContinuity={active:true,unlocked:0,blackBoard:0,preparing:0,unstyled:0};
            const sample=()=>{
                if(!openingContinuity.active)return;
                if(!state._campaignInputLock)openingContinuity.unlocked++;
                const dialogue=host();
                if(dialogue?.dataset.scene==='battle') {
                    if(Number(document.querySelector('.iris-theatre-curtain')?.style.opacity)>0)
                        openingContinuity.blackBoard++;
                    const style=getComputedStyle(dialogue), strip=dialogue.shadowRoot.querySelector('.dialogue');
                    if(style.visibility==='hidden') openingContinuity.preparing++;
                    else if(style.position!=='fixed' || getComputedStyle(strip).position!=='absolute')
                        openingContinuity.unstyled++;
                }
                requestAnimationFrame(sample);
            };
            requestAnimationFrame(sample);
        });
        assert.equal(await theatre.locator('.skip').textContent(),'跳过');
        if (skipPrologue) {
            // Check a first-beat desktop skip and a last-beat reduced-motion skip.
            if (reduced) await read('opening','story',false);
            await theatre.locator('.skip').click();
        } else {
            await read('opening');
        }
        await page.locator('.iris-theatre[data-cut="shield-up-1"]').waitFor();
        await scene('battle');
        const homeZoom=await page.evaluate(()=>openingCamera.home.zoom);
        assert.equal(await page.evaluate(()=>openingCamera.view.zoom),reduced?homeZoom:1.95,
            'Varo order still follows the correct camera cue when the prologue is skipped');
        assert.equal(await page.evaluate(()=>towerRevealFrames.size),0,'the towers wait for the order');
        await read('shieldUp', 'battleLines');
        await page.locator('.iris-theatre[data-cut="petra-relief-1"]').waitFor();
        assert.equal(await page.evaluate(()=>openingCamera.view.zoom),homeZoom);
        await page.waitForFunction(()=>[...towerRevealFrames.values()].includes(2));
        const towerFrames=await page.evaluate(()=>[...towerRevealFrames.values()]);
        assert.ok(towerFrames.includes(2),'both towers are visible by the Petra exchange');
        assert.equal(towerFrames.includes(1),!reduced,'only animated motion staggers the two towers');
        await read('reliefRequest','battleLines',false);
        const continuity=await page.evaluate(()=>{
            const trace=openingContinuity;
            trace.active=false;
            return trace;
        });
        assert.deepEqual([continuity.unlocked,continuity.blackBoard,continuity.unstyled],[0,0,0],
            'no unlocked, blacked-out, or unstyled frame over the in-battle lines');
        if(openingOnly) assert.ok(continuity.preparing>0,'cold CSS must exercise the hidden preparation frames');
        await theatre.locator('.next').click();
        await ready();
        assert.deepEqual(await page.evaluate(()=>openingMoves.map(({to})=>to.zoom)),reduced?[]:[1.95,homeZoom]);
        if (openingOnly) { await page.close(); continue; }
        await advance();
        await scene('battle');
        assert.deepEqual(await theatre.locator('.people img').evaluateAll(people=>
            people.map(node=>[node.dataset.name,node.dataset.slot])),[['瓦罗','right'],['马库斯','left']]);
        await read('breach');
        await ready();
        await page.evaluate(()=>{
            window.openingMoves.length=0;
            window.finalMarks=[];
            const pill=document.getElementById('campaignObjectiveHud');
            const observe=new MutationObserver(()=>{
                const done=pill.classList.contains('is-result') && !!pill.querySelector('.mission-mark');
                if(done!==Boolean(finalMarks.length%2))finalMarks.push(performance.now());
            });
            observe.observe(pill,{childList:true,subtree:true,attributes:true});
        });
        await advance();
        const tick=page.locator('#campaignObjectiveHud.is-result[data-notice="completed"] .mission-mark');
        await tick.waitFor();
        assert.equal(await theatre.count(),0);
        assert.equal(await page.locator('#campaignObjectiveTitle').textContent(),'击败瓦罗的近卫军');
        for(const cut of ['varo-fallen-1','varo-fallen-2','steps']) {
            const line=page.locator('.iris-theatre[data-scene="battle"][data-cut="'+cut+'"]');
            await line.waitFor();
            assert.equal(await tick.count(),0);
            assert.equal(await line.locator('.stage-art').count(),0);
            assert.equal(await page.locator('#campaignResultOverlay.show').count(),0);
            assert.ok(await page.evaluate(()=>state._campaignInputLock && !state._griffinGate.route));
            await line.locator('.next').click();
        }
        await scene('griffin-steps');
        assert.equal(await theatre.getAttribute('data-cut'),'glance','steps narration is not repeated over the artwork');
        const timing=await page.evaluate(()=>{
            const {sites,boss}=state._griffinGate;
            return {
                hold:finalMarks[1]-finalMarks[0], moves:openingMoves.map(m=>m.to.x),
                places:[boss.tile.x,sites.barracks.x,sites.outwork.x]
            };
        });
        assert.ok(timing.hold>=2490,JSON.stringify(timing));
        assert.deepEqual(reduced?timing.moves:[timing.moves[0],...timing.moves.slice(-2)],
            reduced?[]:timing.places,'the wounded Varo, barracks and gate are real board locations');

        await page.evaluate(()=>{
            window.flashes=[];
            const report=document.querySelector('#campaignResultOverlay');
            const observer=new MutationObserver(()=>{
                const curtain=document.querySelector('.iris-theatre-curtain');
                if(report.classList.contains('show')) {
                    if(!state._griffinGate.route || curtain?.style.opacity!=='1')flashes.push('early report');
                    observer.disconnect();
                } else if (!host() && curtain?.style.opacity!=='1')flashes.push('exposed board');
            });
            observer.observe(document.body,{childList:true});
            observer.observe(report,{attributes:true,attributeFilter:['class']});
        });
        if(reduced)await theatre.locator('.skip').click(); else await read('closing');
        await scene('griffin-crossing');
        assert.equal(await theatre.locator('.skip,.next,.log').count(),0);
        await page.keyboard.press('Enter');
        await page.keyboard.press('Space');
        await theatre.locator('article').click();
        assert.equal(await page.locator('#campaignResultOverlay.show').count(),0);
        for (const [width,height] of [[320,568],[390,844],[568,320],[844,390],[1440,900]]) {
            await page.setViewportSize({width,height});
            assert.deepEqual(await theatre.locator('[data-route]').evaluateAll(buttons=>buttons.map(button=>{
                const b=button.getBoundingClientRect();
                return [button.dataset.route,b.left>=0&&b.top>0&&b.bottom<=innerHeight&&b.right<=innerWidth&&button.scrollWidth<=button.clientWidth];
            })),[['north',true],['south',true]],width+'×'+height);
        }
        if(reduced) {
            await theatre.locator('[data-route="north"]').tap();
        } else {
            await page.keyboard.press('Tab');
            await page.keyboard.press('ArrowRight');
            assert.equal(await page.evaluate(()=>frame().activeElement.dataset.route),'south');
            await page.keyboard.press('Enter');
        }
        await page.locator('#campaignResultOverlay.show').waitFor();
        await ready();
        assert.deepEqual(await page.evaluate(()=>[state._griffinGate.route,flashes,
            document.querySelectorAll('.iris-theatre-curtain,.iris-sequence-lock').length]),
            [reduced?'north':'south',[],0]);
        if (reduced) {
            // Isolate the optional board exchange (/win captures both cities
            // together), then emulate a restart with a branch still pending.
            await page.evaluate(async()=>{
                window.sequence=await import('/campaign/content/irisBlood/griffinTheatre.js');
                window.stopScene=new AbortController();
                void sequence.playGriffinOuterTaken(stopScene.signal);
            });
            await scene('battle');
            await read('outerTaken');
            for (const lineKey of Object.keys(await page.evaluate(()=>window.battleLines))) {
                await page.evaluate(k=>{ void sequence.playGriffinBattleLine(k, stopScene.signal); }, lineKey);
                await scene('battle');
                await read(lineKey, 'battleLines');
            }
            await page.evaluate(()=>{
                window.chosen=[];
                window.pending=sequence.playGriffinEnding(stopScene.signal,route=>chosen.push(route));
            });
            await scene('griffin-steps');
            await theatre.locator('.skip').click();
            await scene('griffin-crossing');
            assert.deepEqual(await page.evaluate(async()=>{
                stopScene.abort();
                return [await pending,chosen,!!host(),!!document.querySelector('.iris-theatre-curtain')];
            }),[null,[],false,false]);
        }
        await page.close();
    }
    assert.deepEqual(errors,[]);
    console.log('✓ Griffin Gate: 3 paintings, full/skip board opening parity, reduced motion, continuous ending curtain, keyboard/touch route, responsive layout');
} finally { await browser?.close(); await vite.close(); }
