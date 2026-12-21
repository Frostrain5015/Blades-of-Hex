import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {launchBrowser,skipGriffinPrologue} from './lib/helpers.mjs';

const vite=await createServer({mode:'iris14-review',cacheDir:'.tmp-iris/vite-griffin-tower-cards',
    server:{port:0,host:'127.0.0.1',hmr:false},logLevel:'error'});
await vite.listen();
let browser;
try {
    browser=await launchBrowser();
    const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(vite.resolvedUrls.local[0]+'iris-blood?stage=iris-14');
    await skipGriffinPrologue(page);
    const setup=await page.evaluate(async()=>{
        const {gameState:s,updateUI}=await import('/js/state.js');
        const {BURN_MS}=await import('/js/gameLogic.js');
        const {getBoardCamera}=await import('/js/boardCamera.js');
        const {canvas,cardCanvas,LOGICAL_W,LOGICAL_H}=await import('/js/canvasRuntime.js');
        const {TACTICAL_CARD_CONFIG,ORBITAL_STRIKE_TICK_DELAYS_MS}=await import('/rules/cards.js');
        const {resolveTargetingPreview,isResolvedTargetingCandidate}=await import('/rules/targeting.js');
        const {campaignProtected}=await import('/rules/campaignCombat.js');
        const {lightningBolts,orbitalBeams}=await import('/js/effects.js');
        const {on}=await import('/js/eventBus.js');
        const gate=s._griffinGate,{towers,boss,sites:{outwork,barracks}}=gate,crown=s.factions.crown;
        const [first,second]=towers,point=tile=>{
            const view=getBoardCamera(s).project(tile.x,tile.y),box=canvas.getBoundingClientRect();
            return [box.left+view.x*box.width/LOGICAL_W,box.top+view.y*box.height/LOGICAL_H];
        };
        const handPoint=()=>{
            const box=cardCanvas.getBoundingClientRect();
            return [box.left+53,box.top+cardCanvas.clientHeight-72];
        };
        const candidates=cardId=>resolveTargetingPreview(s,{cardId,targeting:TACTICAL_CARD_CONFIG[cardId].targeting},{myCamp:crown});
        const accepts=(cardId,tile)=>isResolvedTargetingCandidate(candidates(cardId),tile);
        const hp=()=>towers.map(t=>t.hp);
        // Start with prior damage on each real tower; neither is destroyed
        // and both must still be finished in the same live Crown turn.
        first.hp=40;second.hp=65;
        const [unitHp,outerHp]=[boss.hp,outwork.hp],gold=s.playerGold.crown;
        s.playerHands.crown=['orbitalStrike','lightning'];s.playerUsesThisTurn.crown=0;updateUI();
        const acted={},samples={lightning:[],orbital:[]};
        on('input:cardUsed',({cardId,targetTile})=>{
            acted[cardId]=[performance.now(),targetTile._campaignStructure?.id];
        });
        let lastA=first.hp,lastB=second.hp;
        function snapshot() {
            if(lastA!==first.hp) {
                const fx=lightningBolts.find(strike=>strike.isStrike&&strike.x===first.tile.x&&strike.y===first.tile.y);
                samples.lightning.push({from:lastA,to:first.hp,dt:fx?fx.startTime-acted.lightning[0]:null,closed:gate.closed});
                lastA=first.hp;
            }
            if(lastB!==second.hp) {
                const fx=orbitalBeams.find(beam=>beam.x===second.tile.x&&beam.y===second.tile.y);
                const number=s.damageTexts.findLast(text=>text.tone==='orbital' &&
                    text.q===second.tile.q && text.r===second.tile.r);
                samples.orbital.push({hp:second.hp,dt:fx?performance.now()-fx.startTime:null,closed:gate.closed,
                    crit:number && !!number.isCrit,remaining:number?.timeLeft});
                lastB=second.hp;
            }
            if(first.hp>0||second.hp>0)requestAnimationFrame(snapshot);
        }
        requestAnimationFrame(snapshot);
        window.qa={s,gate,towers,point,handPoint,acted,samples,hp,checks:()=>[boss.hp===unitHp,
            outwork.hp===outerHp,campaignProtected(s,outwork),campaignProtected(s,barracks),
            s.playerGold.crown===gold,s.playerUsesThisTurn.crown,s.playerHands.crown.length]};
        return {
            lightning:towers.every(t=>accepts('lightning',t.tile)),
            poison:towers.some(t=>accepts('poison',t.tile)),
            imprison:towers.some(t=>accepts('imprison',t.tile)),
            orbital:towers.every(t=>accepts('orbitalStrike',t.tile)),
            BURN_MS,ticks:ORBITAL_STRIKE_TICK_DELAYS_MS
        };
    });
    assert.deepEqual([setup.lightning,setup.poison,setup.imprison,setup.orbital],[true,false,false,true]);
    const hand=()=>page.evaluate(()=>qa.handPoint()).then(args=>page.mouse.click(...args));
    const tower=i=>page.evaluate(i=>qa.point(qa.towers[i].tile),i).then(args=>page.mouse.click(...args));

    await hand();
    await page.waitForFunction(()=>qa.s.cardTargeting?.cardId==='lightning');
    await tower(0);
    await page.waitForFunction(()=>qa.acted.lightning);
    assert.deepEqual(await page.evaluate(()=>[qa.hp(),qa.gate.closed,!!qa.s._campaignSequence,!!qa.s._campaignInputLock]),
        [[40,65],true,true,false],'burn starts without immediate tower damage, while allowing inspection');
    await tower(1);
    assert.equal(await page.evaluate(()=>qa.s.selectedTile===qa.towers[1].tile),true);
    await hand();
    assert.equal(await page.evaluate(()=>!!qa.s.cardTargeting),false,'a second order cannot start during the cast');
    await page.waitForFunction(()=>qa.samples.lightning.length===1&&!qa.s._campaignSequence);
    const lightning=await page.evaluate(()=>qa.samples.lightning[0]);
    assert.deepEqual([lightning.from,lightning.to,lightning.closed],[40,0,true]);
    assert.ok(lightning.dt>=setup.BURN_MS-35&&lightning.dt<setup.BURN_MS+400,
        'the actual tower HP first changes on the native strike: '+JSON.stringify(lightning));
    assert.deepEqual(await page.evaluate(()=>qa.checks()),[true,true,true,true,true,1,1]);

    await hand();
    await page.waitForFunction(()=>qa.s.cardTargeting?.cardId==='orbitalStrike');
    await tower(1);
    assert.deepEqual(await page.evaluate(()=>[qa.hp(),!!qa.s._campaignSequence]),[[0,65],true]);
    await page.waitForFunction(()=>qa.samples.orbital.length===4);
    const impacts=await page.evaluate(()=>qa.samples.orbital);
    assert.equal(impacts.at(-1).hp,0);
    assert.deepEqual(impacts.map(s=>s.closed),[true,true,true,false]);
    assert.deepEqual(impacts.map(s=>s.crit),[false,false,false,true],'each hit shows its own number immediately');
    assert.ok(impacts.slice(0,3).every((s,i)=>s.remaining<=setup.ticks[i+1]-setup.ticks[i]),
        'suppression numbers clear before the next hit');
    for(const [i,{dt}] of impacts.entries())assert.ok(dt>=setup.ticks[i]-60&&dt<setup.ticks[i]+420,
        'orbital tick aligns with the native beam: '+JSON.stringify(impacts));
    for(const cut of ['wounded','passage','soldier','cover'])await page.locator('.iris-theatre[data-cut="'+cut+'"] .next').click();
    await page.waitForFunction(()=>!qa.s._campaignSequence&&!qa.s._campaignInputLock);
    assert.deepEqual(await page.evaluate(()=>[qa.hp(),qa.gate.closed,qa.gate.round,qa.checks()]),
        [[0,0],false,1,[true,true,false,true,true,2,0]]);
    assert.deepEqual(errors,[]);
    console.log('✓ Real card clicks: lightning and four orbital ticks damage live towers, with inspection and no orders until impact; shield drops only at the second destruction.');
} finally {
    await browser?.close();
    await vite.close();
}
