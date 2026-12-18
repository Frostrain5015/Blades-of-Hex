
import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {launchBrowser} from './lib/helpers.mjs';
import {FORD_BINDING_HP_FRACTION} from '../campaign/content/irisBlood/fordMap.js';

const review=process.env.IRIS_FORD_URL;
const vite=review?null:await createServer({mode:'iris14-review',cacheDir:'.tmp-iris/vite-ford-intercept',
    server:{host:'127.0.0.1',port:0,hmr:false},logLevel:'error'});
await vite?.listen();
const root=review||vite.resolvedUrls.local[0];
let browser;
try {
    browser=await launchBrowser();
    const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>performance.setResourceTimingBufferSize(4096));
    await page.goto(new URL('/iris-blood?stage=iris-10',root).href,{waitUntil:'domcontentloaded',timeout:60000});
    await page.locator('.iris-theatre, #gameCanvas:visible').first().waitFor();
    await page.evaluate(async()=>{
        const actual=path=>import(performance.getEntriesByType('resource').map(r=>r.name).findLast(url=>new URL(url).pathname===path)||path);
        const {gameState:s,clearselection,updateUI}=await actual('/js/state.js');
        const {invalidateBoard}=await actual('/js/config.js');
        const {getMovableTiles,getAttackableTiles,executeTacticalCard}=await actual('/js/gameLogic.js');
        const {refreshRoyalAura}=await actual('/campaign/content/irisBlood/royal.js');
        const {boardPointToClient}=await actual('/js/boardOverlay.js');
        const {on}=await actual('/js/eventBus.js');
        const at=(q,r)=>s.tileMap.get(q+','+r);
        const unit=id=>s.tiles.find(t=>t.unit?.id===id)?.unit;
        const place=(id,q,r)=>{
            const tile=at(q,r),u=unit(id);
            if(tile.unit)throw Error('Already occupied: '+q+','+r+' '+tile.unit.id);
            u.tile.unit=null;u.tile=tile;tile.unit=u;
            u.remainingMP=u.getEffectiveSpeed();u.canAct=true;
        };
        const point=t=>{
            const {x,y}=boardPointToClient(t,document.querySelector('#gameCanvas').getBoundingClientRect());
            return [x,y];
        };
        const paint=()=>{clearselection();invalidateBoard();updateUI();};
        const damage=[], probe={bursts:0};
        on('match:unitHpChanged',({unit,oldHp,newHp,effect})=>{
            if(effect==='fordBinding')damage.push([unit?.id,oldHp,newHp]);
        });
        const add=CanvasGradient.prototype.addColorStop;
        CanvasGradient.prototype.addColorStop=function(offset,color) {
            if(color==='#e8bcff')probe.bursts++;
            return add.call(this,offset,color);
        };
        probe.restore=()=>{CanvasGradient.prototype.addColorStop=add;};
        window.fordTest={s,at,unit,place,point,paint,getMovableTiles,getAttackableTiles,executeTacticalCard,refreshRoyalAura,damage,probe};
    });
    const idle=async()=>{
        for(let i=0;i<150;i++) {
            if(await page.evaluate(()=>fordTest.s._ford && !fordTest.s._campaignSequence
                &&!fordTest.s._campaignInputLock && fordTest.s.currentCamp===fordTest.s.factions.crown))return;
            const theatre=page.locator('.iris-theatre').first();
            const skip=theatre.locator('.skip'),next=theatre.locator('.next');
            const button=await skip.isVisible()?skip:await next.isVisible()?next:null;
            if(button)await button.click({timeout:1200}).catch(()=>{});
            else await page.waitForTimeout(100);
        }
        throw Error('Stage 10 did not yield Crown input');
    };
    const click=async coord=>page.mouse.click(...await page.evaluate(coord=>{
        const {point,unit,at}=fordTest;
        return point(typeof coord==='string'?unit(coord).tile:at(...coord));
    },coord));
    await idle();
    assert.deepEqual(await page.evaluate(()=>{
        const {s,unit,at,probe}=fordTest;
        return [s._ford.intercepted,Boolean(unit('ford-pass-reserve-a')),at(6,-1).unit.id,
            s._ford.runes.size,probe.bursts,s._ford.round];
    }),[false,false,'ford-cutoff-gun',2,0,1]);
    const before=await page.evaluate(()=>{
        const {unit,place,paint}=fordTest;
        place('ford-pass-watch',0,-5);
        place('ford-shield',-2,-3);
        paint();
        return [unit('ford-shield').hp,unit('ford-shield').maxHp];
    });
    await click('ford-shield');
    await click([0,-3]); // the movement ends beyond the hidden rune
    await page.waitForFunction(()=>fordTest.probe.bursts>0);
    assert.deepEqual(await page.evaluate(()=>{
        const {s,unit,at,damage}=fordTest;
        const shield=unit('ford-shield');
        return [shield.tile===at(0,-3),shield.hp,shield._campaignEffects.filter(e=>e.id==='ford-binding').length,
            s._ford.runes.has('-1,-3'),s._ford.intercepted,s.turnCounter,s._ford.round,
            at(6,-2).unit?.id,at(5,-1).unit?.id,damage];
    }),[true,before[0]-Math.round(before[1]*FORD_BINDING_HP_FRACTION),1,false,false,0,1,
        undefined,undefined,[['ford-shield',before[0],before[0]-Math.round(before[1]*FORD_BINDING_HP_FRACTION)]]]);
    await idle();

    await page.evaluate(()=>{
        const {unit,place,paint,executeTacticalCard}=fordTest;
        place('ford-guard',2,-2);
        executeTacticalCard('shield',unit('ford-guard').tile);
        paint();
    });
    await page.waitForFunction(()=>fordTest.unit('ford-guard').activeShield>0);
    const shielded=await page.evaluate(fraction=>{
        const target=fordTest.unit('ford-guard');
        return [target.hp,target.activeShield,Math.round(target.maxHp*fraction)];
    },FORD_BINDING_HP_FRACTION);
    await click('ford-guard');
    await click([3,-2]);
    await page.waitForFunction(()=>fordTest.unit('ford-guard').tile===fordTest.at(3,-2));
    assert.deepEqual(await page.evaluate(()=>{
        const {s,unit}=fordTest;
        const target=unit('ford-guard');
        return [target.hp,target.activeShield,!s._ford.runes.size,target._campaignEffects.some(e=>e.id==='ford-binding')];
    }),[shielded[0],shielded[1]-shielded[2],true,true]);

    const atApproach=()=>page.evaluate(()=>[fordTest.s._ford.intercepted,
        fordTest.at(6,-2).unit?.id,fordTest.at(5,-1).unit?.id,fordTest.s._ford.round]);
    await page.evaluate(()=>{
        const {place,paint}=fordTest;
        place('ford-guard',3,-3);
        place('adrian',1,-3);
        paint();
    });
    await click('adrian');await click([2,-3]);
    await page.waitForFunction(()=>fordTest.unit('adrian').tile===fordTest.at(2,-3));
    assert.deepEqual(await atApproach(),[false,undefined,undefined,1],'the hospital is much too early');
    await page.evaluate(()=>{fordTest.place('ford-guard',3,-2);fordTest.paint();});
    await click('ford-guard');await click([4,-2]);
    await page.waitForFunction(()=>fordTest.unit('ford-guard').tile===fordTest.at(4,-2));
    assert.deepEqual(await atApproach(),[false,undefined,undefined,1],'a scout alone cannot spring the ambush');
    await page.evaluate(()=>{
        const {place,paint}=fordTest;
        place('ford-guard',3,-3);
        place('titus',3,-2);
        paint();
    });
    await click('titus');await click([4,-2]);
    await page.waitForFunction(()=>fordTest.s._ford.intercepted);
    assert.deepEqual(await atApproach(),[true,'ford-pass-reserve-a','ford-pass-reserve-b',1],
        'a required leader at the final approach springs both reserves on the same turn');
    await idle();

    const coast=await page.evaluate(()=>{
        const {s,unit,place,paint,refreshRoyalAura,getMovableTiles,at}=fordTest;
        place('adrian',3,0);
        place('marcus',4,0);
        refreshRoyalAura(s);
        paint();
        const rider=unit('marcus'),cells=getMovableTiles(rider);
        return [rider._campaignEffects.some(e=>e.id==='iris-bloodline'),cells.includes(at(6,-1)),
            cells.some(t=>s._ford.dock.has(t)),cells.some(t=>t.q>4&&t.r<=0)];
    });
    assert.deepEqual(coast,[true,false,false,true],
        'a fresh buffed cavalry unit cannot natively sprint through the coastal cutoff in one order');
    assert.deepEqual(errors,[]);
    console.log('✓ Fresh Chapter 10 via real clicks: unseen intermediate rune, upward violet impact, 13% HP loss / native shield, late lead-unit cut-off, scout immunity, and coastal rush denial.');
    await page.evaluate(()=>fordTest.probe.restore());
} finally {
    await browser?.close();
    await vite?.close();
}
