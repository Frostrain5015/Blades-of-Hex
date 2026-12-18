// Real palace, real oath trigger. Only the particle sampler freezes time; no
// production QA flags, account data or saved checkpoints are used.
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { launchBrowser } from './lib/helpers.mjs';

const vite = await createServer({ cacheDir: 'node_modules/.vite-iris-overlay',
    server: { host: '127.0.0.1', port: 0, hmr: false }, logLevel: 'error' });
let browser;
try {
    await vite.listen();
    browser = await launchBrowser();
    const page = await browser.newPage({ viewport: { width:1280, height:820 }, deviceScaleFactor:1.5, reducedMotion:'reduce' });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('response', r => { if (r.status()>=400 && r.url().startsWith(vite.resolvedUrls.local[0])) errors.push(r.url()); });
    await page.goto(vite.resolvedUrls.local[0]+'iris-blood?stage=iris-16',{waitUntil:'domcontentloaded'});
    await page.locator('.iris-theatre .skip').click();
    for (let i=0;i<3;i++) await page.locator('.iris-theatre .next').click();
    await page.waitForFunction(() => !document.querySelector('.iris-sequence-lock'));
    await page.emulateMedia({ reducedMotion:'no-preference' });

    const oath = await page.evaluate(async () => {
        window.s = (await import('/js/state.js')).gameState;
        window.fx = await import('/js/effects.js');
        window.board = document.getElementById('gameCanvas');
        window.cam = s._campaignCamera;
        const { on } = await import('/js/eventBus.js');
        const find = id => s.tiles.find(t=>t.unit?.id===id).unit;
        const { chooseAureliaRescuer } = await import('/rules/aurelia.js');
        const rescued=find('marcus'), rescuer=chooseAureliaRescuer(rescued,s);
        window.source = rescuer.tile;
        window.target = rescued.tile;
        // Independent expected coordinates: use the actual board render matrix,
        // not the DOM overlay's own projection. Include shake, CSS scale and DPR.
        window.expected = point => {
            const c=board.getContext('2d'), r=board.getBoundingClientRect();
            c.save();
            c.translate(fx.screenShake.x,fx.screenShake.y);
            s._campaignCamera?.transform(c);
            const p=c.getTransform().transformPoint(point);
            c.restore();
            return { x:r.left+p.x*r.width/board.width, y:r.top+p.y*r.height/board.height };
        };
        window.errorAt = (p,point) => Math.hypot(p.x-expected(point).x,p.y-expected(point).y);
        window.center = node => { const r=node.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}; };
        window.twoFrames = () => new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
        const { showSelectionHudForTile } = await import('/js/input.js');
        window.oathUnits=[rescuer,rescued];
        showSelectionHudForTile(target);
        window.oathHealth=()=>oathUnits.map(u=>u.displayHp);
        on('fx:hpDeltaTexts', payload=>{ window.delta=payload; window.deltaCount=(window.deltaCount??0)+1; });
        on('fx:aureliaOath', e=>{ window.oathEvent=e; });
        find('marcus').applyDamage(5000,{source:'melee',attacker:find('severus')});
        const samples=[];
        for (const factor of [1,2.25,.5]) {
            cam.zoomAt(230,320,factor);
            cam.dragBy(40,-29);
            await twoFrames();
            const link=document.querySelector('.rescue-link-thread path');
            const endpoint = length => link.getPointAtLength(length).matrixTransform(link.getScreenCTM());
            samples.push(errorAt(endpoint(0),source),errorAt(endpoint(link.getTotalLength()),target),
                errorAt(center(document.querySelector('.rescue-link-focus-donor')),source),
                errorAt(center(document.querySelector('.rescue-link-focus-rescued')),target));
        }
        return {samples, expectedDonor:rescuer.id, ids:[oathEvent.rescuerUnitId,oathEvent.rescuedUnitId],
            display:oathHealth(), actual:oathUnits.map(u=>u.hp), rescuedMaxHp:oathUnits[1].maxHp,
            from:[oathEvent.rescuerHpBefore,oathEvent.rescuedHpBefore],
            to:[oathEvent.rescuerHpAfter,oathEvent.rescuedHpAfter]};
    });
    assert.deepEqual(oath.ids,[oath.expectedDonor,'marcus']);
    assert.ok(oath.samples.every(error=>error<1),JSON.stringify(oath.samples));
    assert.deepEqual(oath.display,oath.from,'hold both starting values during the introduction');
    assert.deepEqual(oath.actual,oath.to,'actual combat state still settles immediately');
    assert.deepEqual(oath.to,[Math.round(oath.from[0]*0.75),Math.round(oath.rescuedMaxHp*0.50)]);
    await page.waitForFunction(() => window.delta);
    await page.waitForFunction(()=>{
        const [donor,receiver]=oathHealth(),e=oathEvent;
        return donor<e.rescuerHpBefore-2 && donor>e.rescuerHpAfter+2 &&
            receiver>e.rescuedHpBefore+2 && receiver<e.rescuedHpAfter-2;
    });
    const middle=await page.evaluate(()=>({
        displayed:oathHealth(), real:oathUnits.map(u=>u.hp),
        synced:document.querySelector('#selectionHudHpFill').classList.contains('is-timeline-driven')
    }));
    assert.ok(middle.synced);
    assert.deepEqual(middle.real,oath.to);
    await page.waitForFunction(to=>oathHealth().every((hp,i)=>hp===to[i]),oath.to);
    assert.ok(await page.evaluate(()=>{
        const root=document.querySelector('#factionSynergyCinematic');
        const {rescuerHpBefore:b,rescuerHpAfter:a,rescuedHpBefore:x,rescuedHpAfter:y}=oathEvent;
        return !root.hidden && deltaCount===1 && delta.damage.value===b-a && delta.healing.value===y-x;
    }),'reach both final values before the effect closes, without changing or replaying numbers');
    assert.ok(await page.evaluate(() => delta.damage.x===source.x && delta.damage.y===source.y &&
        delta.healing.x===target.x && delta.healing.y===target.y), 'HP texts stay in world space');
    console.log('✓ Live oath: SVG and both rings track pan and zoom, HP eases only during petal flight; floating values remain unchanged');

    // Replay the actual follow-up at the first and last instants of the flight.
    // The test surface has a nonzero offset and changes size between frames.
    await page.locator('#factionSynergyCinematic').waitFor({state:'hidden'});
    const samples = await page.evaluate(async () => {
        const { createRescueLinkFollowup } = await import('/js/factionSynergyFollowups/rescueLink.js');
        const { createOrbitalSupplyFollowup } = await import('/js/factionSynergyFollowups/orbitalSupply.js');
        const { boardPointToClient } = await import('/js/boardOverlay.js');
        const root = document.createElement('div');
        root.className='faction-synergy-cinematic';
        root.style.inset='17px 31px';
        root.innerHTML='<div class="faction-synergy-followup"></div>';
        document.body.append(root);
        const setup={root,stageRect:board.getBoundingClientRect(),presentation:{followupStartMs:1000,durationMs:3000}};
        const rescue=createRescueLinkFollowup({...setup,event:oathEvent});
        const surface=root.querySelector('canvas'), c=surface.getContext('2d');
        const samples=[];
        let tick, expectedTile=source;
        c.translate=(x,y)=>{const box=surface.getBoundingClientRect();samples.push(errorAt({x:x+box.x,y:y+box.y},expectedTile));};
        const raf=window.requestAnimationFrame, random=Math.random;
        try {
            window.requestAnimationFrame=fn=>{tick=fn; return 0;};
            Math.random=()=>0; // 0ms delay, 900ms lifespan
            rescue.start(0);
            tick(1000.001);
            expectedTile=target;
            cam.zoomAt(200,340,1.5);cam.dragBy(57,36);
            root.style.inset='49px 79px';
            Object.assign(cam.view,{dx:9,dy:-4});
            tick(1899.999);
            rescue.stop();
            const orbital=createOrbitalSupplyFollowup({...setup,event:{commanders:[source],cities:[target],goldAwarded:5}});
            const sky=root.querySelector('canvas').getContext('2d');
            sky.createRadialGradient=(x,y,...rest)=>{
                const box=sky.canvas.getBoundingClientRect();
                samples.push(errorAt({x:x+box.x,y:y+box.y},target));
                return CanvasRenderingContext2D.prototype.createRadialGradient.call(sky,x,y,...rest);
            };
            orbital.start(0);
            cam.dragBy(-110,32);
            tick(1379);
            samples.push(errorAt(center(root.querySelector('.orbital-supply-focus')),source));
            orbital.stop();
            delete s._campaignCamera;
            samples.push(errorAt(boardPointToClient(target,board.getBoundingClientRect()),target));
        } finally {
            s._campaignCamera=cam;Math.random=random;window.requestAnimationFrame=raf;root.remove();
        }
        return samples;
    });
    assert.equal(samples.length,39); // 18 petals twice, orbital city and commander, no-camera fallback
    assert.ok(samples.every(error=>error<1),JSON.stringify(samples));
    console.log('✓ Oath petals, supply link and no-camera fallback stay within 1 CSS pixel');

    // These optional presentation layers use board positions even though the
    // palace forbids real air commands. Inject visuals only, not a game action.
    const overlays = await page.evaluate(async () => {
        const { createCampaignController } = await import('/js/campaignController.js');
        const { renderGame } = await import('/js/renderer.js');
        const ctrl=createCampaignController({});
        ctrl.loadScenarioRuntime({id:'overlay-fixture',objectives:{},tileForTarget:()=>source,
            createFlow:api=>({onLevelStarted(){api.showStep({text:'',highlight:{unit:'donor',tiles:[target]}});}})});
        ctrl.start();
        await twoFrames();
        cam.dragBy(83,-42);
        const c=board.getContext('2d'),hits={}, goal=expected(target);
        const probe=(method,label,check)=>{
            const native=c[method];
            c[method]=function(x,y,...args){
                if(check(x,y)){
                    const b=board.getBoundingClientRect(),p=this.getTransform().transformPoint(target);
                    hits[label]=Math.hypot(b.left+p.x*b.width/board.width-goal.x,b.top+p.y*b.height/board.height-goal.y);
                }
                return native.call(this,x,y,...args);
            };
            return ()=>{c[method]=native;};
        };
        const restore=[
            probe('moveTo','hex',(x,y)=>Math.abs(x-target.x-32*Math.cos(Math.PI/6))<.01 && Math.abs(y-target.y-16)<.01),
            probe('arc','scan',(x,y)=>x===target.x+.35 && y===target.y),
            probe('ellipse','land',(x,y)=>x===target.x+.15 && y===target.y+6)
        ];
        try {
            fx.spawnAirstrikeEffect(target.x+.35,target.y,[],'recon');
            fx.spawnAirliftEffect(source.x,source.y,target.x+.15,target.y);
            for(const list of [fx.airstrikeEffects,fx.airliftEffects]){
                list.at(-1).duration=100000;
                list.at(-1).startTime=performance.now()-90000;
            }
            renderGame();
            hits.ring=errorAt(center(document.querySelector('#tutorialTargetRing')),source);
        } finally {restore.forEach(f=>f());ctrl.stop();}
        return hits;
    });
    assert.deepEqual(Object.keys(overlays).sort(),['hex','land','ring','scan']);
    assert.ok(Object.values(overlays).every(error=>error<1),JSON.stringify(overlays));
    console.log('✓ Guidance ring, hex, reconnaissance and landing use the board transform');
    assert.deepEqual(errors,[]);
} finally {
    await browser?.close();
    await vite.close();
}
