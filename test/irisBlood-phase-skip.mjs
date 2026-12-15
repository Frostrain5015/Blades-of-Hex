import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { launchBrowser } from './lib/helpers.mjs';

const vite=await createServer({cacheDir:'.tmp-iris/vite-phase-skip',server:{port:0,host:'127.0.0.1',hmr:false},logLevel:'error'});
await vite.listen();
let browser;
try {
    browser=await launchBrowser();
    const page=await browser.newPage({reducedMotion:'reduce'});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const base=vite.resolvedUrls.local[0];
    await page.goto(base+'irisblood?stage=iris-16');
    const part=id=>page.locator('.iris-theatre[data-scene="'+id+'"]');
    const next=()=>page.locator('.iris-theatre .next').click();
    const skip=()=>page.locator('.iris-theatre .skip').click();
    const ready=()=>page.waitForFunction(()=>!irisState._campaignSequence&&!irisState._campaignInputLock);
    await part('palace').waitFor();
    assert.equal(new URL(page.url()).pathname,'/iris-blood');
    assert.deepEqual(await page.evaluate(async()=>{
        window.irisState=(await import('/js/state.js')).gameState;
        window.find=id=>irisState.tiles.find(t=>t.unit?.id===id)?.unit;
        const {getIrisOathBudget}=await import('/rules/aurelia.js');
        const {unitNeedsSpecialization}=await import('/rules/units.js');
        const king=find('adrian'), cato=find('cato'), boss=find('severus');
        const before=getIrisOathBudget(cato,irisState);
        king.addXP(9999);king._xp=9999;king._checkRankUp();
        const saved=king.hp;
        king.applyDamage(9000,{source:'true',attacker:boss});
        const crown=getIrisOathBudget(find('marcus'),irisState).remaining;
        const petra=getIrisOathBudget(cato,irisState).remaining;
        cato.hp=0;
        const after=getIrisOathBudget(king,irisState).remaining;
        cato.hp=cato.maxHp;
        return [before.remaining,king._rank,unitNeedsSpecialization(king),king.hp<saved&&king.hp>0,crown,petra,after];
    }),[3,0,false,true,2,2,1]);
    await skip();
    for(let i=0;i<3;i++)await next();
    await ready();
    const win=async()=>{
        await page.keyboard.press('Control+Backquote');
        const input=page.locator('#cheatInput');
        await input.fill('/win');
        await input.press('Enter');
        await input.waitFor({state:'hidden'});
    };
    for(const phase of [2,3]) {
        await win();
        await part('throne').waitFor();
        assert.deepEqual(await page.evaluate(()=>[find('severus')._regentPhase,irisState.gameOver]),[phase,false]);
        await skip();await next();await next();await ready();
        if(phase===2) {
            await page.evaluate(async()=>{
                const state=irisState;
                const { on }=await import('/js/eventBus.js');
                const { Unit }=await import('/js/Unit.js');
                const { hexDistance }=await import('/rules/hex.js');
                const { palaceWalkDistances }=await import('/campaign/content/irisBlood/palaceWalls.js');
                const { endTurn }=await import('/js/gameLogic.js');
                const boss=find('severus'), throne=boss.tile;
                const walk=palaceWalkDistances(state.tileMap,state._campaignBlockedEdges,throne);
                const tile=state.tiles.find(t=>!t.unit&&!t.isCity&&hexDistance(t,throne)===2&&walk.get(t)===2
                    && state.tiles.some(n=>!n.unit&&walk.get(n)===1&&hexDistance(n,t)===1));
                if(!tile)throw Error('Pressure test requires a two-hex approach');
                const artillery=new Unit('archer',state.factions.crown,tile,false,'regent-pressure-probe');
                artillery.godMode=true;
                window.regentOrders=[];
                const off=on('turn:started',({campKey})=>{
                    if(campKey==='guard'||campKey==='petra') for(const {unit} of state.tiles)
                        if(unit?.camp===state.factions[campKey]&&unit!==boss) unit.canAct=false;
                    if(campKey==='crown')off();
                });
                on('match:unitMoved',({unit})=>{if(unit===boss)regentOrders.push(['move',hexDistance(unit.tile,throne)]);});
                on('match:combatResolved',({attackerId,defenderId})=>{
                    if(attackerId===boss.id&&defenderId===artillery.id)regentOrders.push(['attack',1]);
                });
                void endTurn({skipConfirmation:true});
            });
            await page.waitForFunction(()=>irisState.turnCounter>=3&&irisState.currentCamp===irisState.factions.crown&&!irisState._campaignSequence);
            const orders=await page.evaluate(()=>regentOrders);
            assert.ok(orders.some(([kind,distance])=>kind==='move'&&distance<=2),JSON.stringify(orders));
            assert.ok(orders.some(([kind])=>kind==='attack'),JSON.stringify(orders));
        }
    }
    await win();
    for(const id of ['dawn','investiture','tomb']) {
        await part(id).waitFor();
        assert.equal(await page.locator('#campaignResultOverlay.show').count(),0);
        await skip();
    }
    await part('credits').waitFor();
    await next();
    await page.locator('#campaignResultOverlay.show').waitFor();
    assert.equal(await page.evaluate(async()=>{
        const {readProgress}=await import('/campaign/progress.js');
        const {default:stage}=await import('/campaign/content/irisBlood/iris-16.js');
        return readProgress(stage.storageKey).scenarioStars[stage.id]||0;
    }),0);
    assert.deepEqual(errors,[]);
    console.log('✓ /win advances three real phases and preserves cinematics without recording test clears; shared oath budget, rank lock, alias');
} finally {await browser?.close();await vite.close();}
