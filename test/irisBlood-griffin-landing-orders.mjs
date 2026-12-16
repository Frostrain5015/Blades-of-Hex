import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {launchBrowser,skipGriffinPrologue} from './lib/helpers.mjs';

const vite=await createServer({mode:'iris14-review',cacheDir:'.tmp-iris/vite-griffin-landing-orders',
    server:{port:0,host:'127.0.0.1',hmr:false},logLevel:'error'});
await vite.listen();
let browser;
try {
    browser=await launchBrowser();
    const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
    page.setDefaultTimeout(45000);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const point=key=>page.evaluate(key=>landing.point(landing[key].tile||landing[key]),key);
    const click=async key=>page.mouse.click(...await point(key));
    for(const order of ['none','forceMarch','royal']) {
        await page.goto(vite.resolvedUrls.local[0]+'iris-blood?stage=iris-14');
        await skipGriffinPrologue(page);
        await page.evaluate(async()=>{
            const {gameState:s,updateUI}=await import('/js/state.js');
            const {getAttackableTiles,getMovableTiles}=await import('/js/gameLogic.js');
            const {getBoardCamera}=await import('/js/boardCamera.js');
            const {canvas,cardCanvas,LOGICAL_W,LOGICAL_H}=await import('/js/canvasRuntime.js');
            const {on}=await import('/js/eventBus.js');
            const by=id=>s.tiles.find(t=>t.unit?.id===id).unit;
            const at=(q,r)=>s.tileMap.get(q+','+r);
            const troop=by('crown-center-screen'),adrian=by('adrian'),enemy=by('guard-east-screen');
            const water=at(-7,3),shore=at(-7,2);
            const place=(u,t)=>{
                if(!t||t.unit)throw Error('Landing fixture collision at '+t?.q+','+t?.r);
                u.tile.unit=null;u.tile=t;t.unit=u;
            };
            const vacated=troop.tile;
            place(troop,water);troop.isEmbarked=true;troop.remainingMP=troop.getEffectiveSpeed();
            place(shore.unit,vacated);
            place(adrian,at(-7,0));
            place(enemy,at(-7,1));
            const point=t=>{
                const pos=getBoardCamera(s).project(t.x,t.y),rect=canvas.getBoundingClientRect();
                return [rect.left+pos.x*rect.width/LOGICAL_W,rect.top+pos.y*rect.height/LOGICAL_H];
            };
            const handPoint=()=>{
                const box=cardCanvas.getBoundingClientRect();
                return [box.left+53,box.top+cardCanvas.clientHeight-72];
            };
            const attacks=[];
            on('match:combatResolved',e=>{if(e.attackerId===troop.id&&e.defenderId===enemy.id)attacks.push(e.damage);});
            if(!getMovableTiles(troop).includes(shore))throw Error('Terrain fixture is not an actual accessible landing');
            const inspect=()=>[troop.isEmbarked,troop._transportTransitionedThisTurn,getAttackableTiles(troop).includes(enemy.tile)];
            s.playerHands.crown=['forceMarch'];
            s.playerUsesThisTurn.crown=0;
            updateUI();
            window.landing={s,point,handPoint,troop,adrian,enemy,shore,inspect,attacks};
        });
        await click('troop');
        await page.waitForFunction(()=>landing.s.selectedUnit===landing.troop&&landing.s.movableTiles.includes(landing.shore));
        await click('shore');
        await page.waitForFunction(()=>landing.troop.tile===landing.shore);
        assert.deepEqual(await page.evaluate(()=>landing.inspect()),[false,true,false]);
        if(order==='none') {
            await page.keyboard.press('Escape');await click('troop');await click('enemy');
            assert.deepEqual(await page.evaluate(()=>landing.attacks),[]);
            continue;
        }
        if(order==='forceMarch') {
            await page.mouse.click(...await page.evaluate(()=>landing.handPoint()));
            await page.waitForFunction(()=>landing.s.cardTargeting?.cardId==='forceMarch');
            await click('troop');
            await page.waitForFunction(()=>!landing.s.playerHands.crown.length && !landing.s.cardTargeting);
        } else {
            await page.keyboard.press('Escape');await click('adrian');await click('troop');
            await page.waitForFunction(()=>!landing.adrian.canAct && !landing.s._campaignSequence);
        }
        assert.deepEqual(await page.evaluate(()=>landing.inspect()),[false,false,true]);
        await page.keyboard.press('Escape');await click('troop');
        await page.waitForFunction(()=>landing.s.selectedUnit===landing.troop&&landing.s.attackableTiles.includes(landing.enemy.tile));
        await click('enemy');
        await page.waitForFunction(()=>landing.attacks.length===1);
        assert.ok(await page.evaluate(()=>landing.attacks[0]>0),order+' must allow the actual attack this turn');
    }
    assert.deepEqual(errors,[]);
    console.log('✓ Real landing: ordinary attack remains blocked; Force March and Royal Order each restore the attack reticle and allow immediate damage via the board');
} finally {
    await browser?.close();
    await vite.close();
}
