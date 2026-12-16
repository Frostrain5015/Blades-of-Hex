
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { launchBrowser, pickCommander, startSolo } from './lib/helpers.mjs';

const review=process.env.ACTION_RANGES_QA_URL;
const vite=review?null:await createServer({mode:'iris14-review',cacheDir:'.tmp-iris/vite-action-ranges',
    server:{host:'127.0.0.1',port:0,hmr:false},logLevel:'error'});
await vite?.listen();
const root=review||vite.resolvedUrls.local[0];
let browser;
const setup=async page=>page.evaluate(async()=>{
    const actual=async path=>import(performance.getEntriesByType('resource').map(r=>r.name)
        .find(url=>new URL(url).pathname===path)||path);
    const {gameState:s,updateUI,getViewingCamp}=await actual('/js/state.js');
    const {Unit}=await actual('/js/Unit.js');
    const {boardPointToClient}=await actual('/js/boardOverlay.js');
    const {getAttackableTiles}=await actual('/js/gameLogic.js');
    const {emit,on}=await actual('/js/eventBus.js');
    const {hexDistance}=await actual('/rules/hex.js');
    const {isLandTile,isWaterTile}=await actual('/rules/surfaces.js');
    const point=tile=>{
        const {x,y}=boardPointToClient(tile,document.querySelector('#gameCanvas').getBoundingClientRect());
        return [x,y];
    };
    const nearby=(tile,n)=>s.tiles.filter(t=>hexDistance(t,tile)===n);
    const put=(unit,tile)=>{
        if(tile.unit)throw Error('Fixture tile already occupied');
        const old=unit.tile;old.unit=null;unit.tile=tile;tile.unit=unit;
        emit('match:unitMoved',{unit,targetTile:tile});
    };
    const isOpen=t=>!t.unit && isLandTile(t) && !t.isCity && !t.isUrban && !t.isPort && t.terrain==='plains'
        && !t._campaignStructure && !t._campaignReservedForTower;
    window.qa={s,updateUI,getViewingCamp,Unit,point,nearby,put,isOpen,isWaterTile,getAttackableTiles,emit,on};
});
const click=async(page,expression)=>page.mouse.click(...await page.evaluate(expression));

try {
    browser=await launchBrowser();
    if(process.argv[2]!=='standard') {
        const p=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
        p.setDefaultTimeout(18000);
        const errors=[];p.on('pageerror',e=>errors.push(e.message));
        await p.goto(new URL('/iris-blood?stage=iris-16',root).href,{waitUntil:'domcontentloaded',timeout:45000});
        await p.locator('.iris-theatre[data-scene="palace"] .skip').click();
        for(let j=0;j<3;j++)await p.locator('.iris-theatre[data-scene="battle"] .next').click();
        await setup(p);
        await p.waitForFunction(()=>qa.s._royalWatcher&&!qa.s._campaignInputLock&&!qa.s._campaignSequence)
            .catch(async error=>{console.error(await p.evaluate(()=>[qa.s.tiles.length,!!qa.s._royalWatcher,!!qa.s._campaignInputLock,!!qa.s._campaignSequence]));throw error;});
        await p.evaluate(()=>{
            const {s,Unit,nearby,isOpen,put,emit,updateUI}=qa;
            const king=s._royalWatcher.unit;
            const origin=s.tiles.find(t=>isOpen(t)&&nearby(t,1).filter(isOpen).length>=3
                && nearby(t,2).filter(isOpen).length>=4&&nearby(t,5).some(isOpen));
            if(!origin)throw Error('No open area in Palace');
            const near=nearby(origin,2).find(isOpen),far=nearby(origin,5).find(isOpen);
            put(king,near);
            const infantry=new Unit('infantry',s.factions.crown,origin,false,'qa-aura-range');
            infantry.remainingMP=2;infantry.canAct=true;
            emit('match:unitRecruited',{unit:infantry});
            updateUI();
            Object.assign(qa,{king,origin,near,far,infantry});
        });
        await click(p,()=>qa.point(qa.origin));
        await p.waitForFunction(()=>qa.s.selectedUnit===qa.infantry&&qa.s.movableTiles.some(t=>qa.nearby(qa.origin,2).includes(t)));
        const initial=await p.evaluate(()=>{
            qa.blueBefore=qa.s.movableTiles.slice();
            qa.put(qa.king,qa.far);
            return qa.blueBefore.length;
        });
        await p.waitForFunction(()=>qa.s.selectedUnit===qa.infantry&&qa.infantry.remainingMP===2
            &&qa.s.movableTiles.length<qa.blueBefore.length);
        const afterLoss=await p.evaluate(()=>{
            qa.stale=qa.blueBefore.find(t=>!qa.s.movableTiles.includes(t)&&qa.nearby(qa.origin,2).includes(t));
            if(!qa.stale)throw Error('No formerly blue range to test');
            return qa.s.movableTiles.length;
        });
        await click(p,()=>qa.point(qa.stale));
        assert.equal(await p.evaluate(()=>qa.infantry.tile===qa.origin),true,'stale ring must never move troop');
        if(!await p.evaluate(()=>qa.s.selectedUnit===qa.infantry))await click(p,()=>qa.point(qa.origin));
        await p.waitForFunction(()=>qa.s.selectedUnit===qa.infantry);
        await p.evaluate(()=>qa.put(qa.king,qa.near));
        await p.waitForFunction(()=>qa.s.selectedUnit===qa.infantry&&qa.infantry.remainingMP===4&&qa.s.movableTiles.includes(qa.stale));
        await click(p,()=>qa.point(qa.stale));
        await p.waitForFunction(()=>qa.infantry.tile===qa.stale);

        await p.keyboard.press('Escape');
        await p.evaluate(()=>{
            const {s,Unit,nearby,isOpen,put,emit,on,updateUI}=qa;
            // Use a real city from the authored palace, away from scripted throne triggers.
            const city=s.tiles.find(t=>t.isCity&&t.camp===s.factions.crown&&t.maxHp>0
                && nearby(t,1).filter(isOpen).length>=2) || s.tiles.find(t=>t.isCity&&t.camp===s.factions.petra
                && t.maxHp>0&&nearby(t,1).filter(isOpen).length>=2);
            if(!city)throw Error('No authored City candidate');
            const [origin,adjacent]=nearby(city,1).filter(isOpen);
            if(city.unit)put(city.unit,s.tiles.find(t=>isOpen(t)&&!nearby(city,2).includes(t)&&!nearby(city,1).includes(t)));
            const soldier=new Unit('archer',s.factions.crown,origin,false,'qa-city-enter');
            const foe=new Unit('infantry',s.factions.guard,adjacent,false,'qa-city-neighbor');
            soldier.remainingMP=soldier.getEffectiveSpeed();soldier.canAct=true;
            let attacked=0;on('match:combatResolved',e=>{if(e.attackerId===soldier.id&&e.defenderId===foe.id)attacked=e.damage;});
            emit('match:unitRecruited',{unit:soldier});updateUI();
            Object.assign(qa,{city,soldier,foe,attacked:()=>attacked});
        });
        await click(p,()=>qa.point(qa.soldier.tile));
        await p.waitForFunction(()=>qa.s.selectedUnit===qa.soldier&&qa.s.movableTiles.includes(qa.city));
        await click(p,()=>qa.point(qa.city));
        await p.waitForFunction(()=>qa.soldier.tile===qa.city&&qa.s.selectedUnit===qa.soldier
            &&qa.s.attackableTiles.includes(qa.foe.tile));
        assert.deepEqual(await p.evaluate(()=>[qa.soldier.remainingMP,qa.s.movableTiles.length,qa.s.chainAttackTiles.length]),[0,0,0]);
        await click(p,()=>qa.point(qa.foe.tile));
        await p.waitForFunction(()=>qa.attacked()>0);
        assert.deepEqual(errors,[]);
        console.log('✓ Chapter 16: losing/gaining real Royal aura refreshes the still-selected unit; blue tiles '+initial+' → '+afterLoss+
            ' → '+initial+'. Previously blue click cannot move; renewed one does. Real city entry clears movement but retains a valid attack.');
        await p.close();
    }
    if(process.argv[2]!=='palace') {
        const p=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
        p.setDefaultTimeout(22000);
        const errors=[];p.on('pageerror',e=>errors.push(e.message));
        await p.goto(root,{waitUntil:'domcontentloaded',timeout:45000});
        await startSolo(p);await pickCommander(p);
        await p.waitForFunction(()=>document.querySelector('#gameCanvas')?.offsetWidth>0,null,{timeout:45000});
        await setup(p);
        await p.waitForFunction(()=>qa.s.tiles.length>0,null,{timeout:45000});
        const welcome=p.getByRole('button',{name:'知道了',exact:true});
        if(await welcome.isVisible())await welcome.click();
        await p.waitForFunction(()=>!qa.s.aiActing&&qa.s.currentCamp===qa.getViewingCamp(),null,{timeout:50000})
            .catch(async error=>{console.error(await p.evaluate(()=>[qa.s.tiles.length,qa.s.currentCamp?.name,qa.getViewingCamp()?.name,qa.s.aiActing]));throw error;});
        const start=await p.evaluate(()=>{
            const {s,Unit,nearby,isOpen,isWaterTile,getAttackableTiles,on,updateUI,getViewingCamp}=qa;
            if(s.campaignMode)throw Error('Expected standard game, not campaign hook');
            let water=s.tiles.find(t=>!t.unit&&isWaterTile(t)&&nearby(t,1).some(l=>isOpen(l)&&nearby(l,1).some(isOpen)));
            let shore,foeTile;
            if(water) {
                shore=nearby(water,1).find(l=>isOpen(l)&&nearby(l,1).some(isOpen));
                foeTile=nearby(shore,1).find(l=>isOpen(l)&&!nearby(water,1).includes(l));
            }
            if(!foeTile) {
                // Random standard boards need not contain a sea. Seed just the water
                // hex on an otherwise real clear route, using the normal input engine.
                water=s.tiles.find(t=>isOpen(t)&&nearby(t,1).some(l=>isOpen(l)&&nearby(l,1).some(a=>a!==t&&isOpen(a))));
                shore=nearby(water,1).find(l=>isOpen(l)&&nearby(l,1).some(a=>a!==water&&isOpen(a)));
                foeTile=nearby(shore,1).find(l=>l!==water&&isOpen(l)&&!nearby(water,1).includes(l));
                if(!foeTile)throw Error('No distinct shoreline fixture');
                water.surface='shallowWater';
            }
            const ours=getViewingCamp();
            const enemy=Object.values(s.factions).find(f=>f!==ours&&f.controller==='ai');
            const infantry=new Unit('infantry',ours,water,false,'qa-landed-regular',null,{isEmbarked:true});
            const foe=new Unit('infantry',enemy,foeTile,false,'qa-landed-enemy');
            infantry.remainingMP=infantry.getEffectiveSpeed();infantry.canAct=true;
            const hits=[];on('match:combatResolved',e=>{if(e.attackerId===infantry.id&&e.defenderId===foe.id)hits.push(e.damage);});
            updateUI();Object.assign(qa,{infantry,water,shore,foe,hits});
            return [infantry.isEmbarked,getAttackableTiles(infantry).includes(foeTile),infantry.getEffectiveRange()];
        });
        assert.deepEqual(start,[true,false,1]);
        await click(p,()=>qa.point(qa.water));
        await p.waitForFunction(()=>qa.s.selectedUnit===qa.infantry&&qa.s.movableTiles.includes(qa.shore));
        await click(p,()=>qa.point(qa.shore));
        await p.waitForFunction(()=>qa.infantry.tile===qa.shore&&qa.s.attackableTiles.includes(qa.foe.tile));
        await click(p,()=>qa.point(qa.foe.tile));
        await p.waitForFunction(()=>qa.hits.length===1);
        assert.ok(await p.evaluate(()=>!qa.infantry.isEmbarked&&qa.hits[0]>0&&!qa.infantry.canAct));
        assert.deepEqual(errors,[]);
        console.log('✓ From real Standard Solo lobby: transport remains range 1; ordinary infantry landing and a single same-turn attack both settle.');
        await p.close();
    }
} finally {
    await browser?.close();
    await vite?.close();
}
