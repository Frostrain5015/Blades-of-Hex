
import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {launchBrowser} from './lib/helpers.mjs';
import {FORD_SITES,fordBoard,fordObjectives} from '../campaign/content/irisBlood/fordMap.js';

const review=process.env.IRIS_FORD_URL;
const vite=review?null:await createServer({mode:'iris14-review',cacheDir:'.tmp-iris/vite-ford-hospital',
    server:{host:'127.0.0.1',port:0,hmr:false},logLevel:'error'});
await vite?.listen();
const root=review||vite.resolvedUrls.local[0];
let browser;

try {
    const site=FORD_SITES.hospital;
    const city=fordBoard.cities.find(t=>t.q===site.q&&t.r===site.r);
    assert.deepEqual([city.camp,city.radius,city.income],['guard',0,false]);
    assert.equal(fordBoard.districts.filter(t=>t.districtId===city.districtId).length,1);
    assert.ok(fordBoard.roads[0].cells.some(([q,r])=>q===site.q&&r===site.r));
    assert.ok(fordBoard.placeNames.some(t=>t.q===site.q&&t.r===site.r&&t.text==='战地医院'));
    assert.ok(!fordBoard.fortifications.some(t=>t.q===site.q&&t.r===site.r),'no overlapping trench on the hospital');
    assert.equal(fordObjectives.hospital.detail,'战地医院中还留着一些医疗补给，前往那里治疗您的伤兵');
    browser=await launchBrowser();
    const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.addInitScript(()=>performance.setResourceTimingBufferSize(4096));
    if(review)await page.route('**/@vite/client',async route=>{
        const response=await route.fetch();
        await route.fulfill({response,body:(await response.text()).replaceAll('location.reload()','void 0')});
    });
    await page.goto(new URL('/iris-blood?stage=iris-10',root).href,{waitUntil:'domcontentloaded',timeout:60000});
    await page.locator('#gameCanvas').waitFor({state:'visible'});
    await page.evaluate(async location=>{
        const actual=path=>import(performance.getEntriesByType('resource').map(r=>r.name).find(url=>new URL(url).pathname===path)||path);
        const {gameState:s,clearselection,updateUI}=await actual('/js/state.js');
        const {invalidateBoard}=await actual('/js/config.js');
        const {reinforceUnit,getMovableTiles}=await actual('/js/gameLogic.js');
        const {canReinforceAtTile}=await actual('/rules/healing.js');
        const {boardPointToClient}=await actual('/js/boardOverlay.js');
        const at=(q,r)=>s.tileMap.get(q+','+r);
        const unit=id=>s.tiles.find(t=>t.unit?.id===id)?.unit;
        const place=(id,q,r)=>{
            const u=unit(id),tile=at(q,r);
            if(tile.unit)throw Error('Fixture collides with '+tile.unit.id);
            u.tile.unit=null;u.tile=tile;tile.unit=u;
            u.remainingMP=u.getEffectiveSpeed();u.canAct=true;
        };
        const point=t=>{
            const {x,y}=boardPointToClient(t,document.querySelector('#gameCanvas').getBoundingClientRect());
            return [x,y];
        };
        const paint=()=>{clearselection();invalidateBoard();updateUI();};
        window.hospitalTest={s,at,unit,place,point,paint,reinforceUnit,getMovableTiles,canReinforceAtTile,clinic:at(location.q,location.r)};
    },site);
    const wait=async test=>{
        const expiry=Date.now()+48000;
        while(!await test()) {
            if(Date.now()>expiry)throw Error('Stage 10 did not yield Crown input');
            const theatre=page.locator('.iris-theatre').first();
            const skip=theatre.locator('.skip'),next=theatre.locator('.next');
            const button=await skip.isVisible()?skip:await next.isVisible()?next:null;
            if(button)await button.click({timeout:1800}).catch(()=>{});
            else await page.waitForTimeout(100);
        }
    };
    const idle=(round=1)=>wait(()=>page.evaluate(round=>{
        const {s}=hospitalTest;
        return s._ford?.round===round&&!s._campaignInputLock&&!s._campaignSequence&&s.currentCamp===s.factions.crown;
    },round));
    const click=async target=>page.mouse.click(...await page.evaluate(target=>{
        const {point,unit,clinic}=hospitalTest;
        return point(target==='hospital'?clinic:unit(target).tile);
    },target));
    const hasButton=()=>page.locator('#boardReinforce');
    await idle();
    assert.deepEqual(await page.evaluate(()=>{
        const {s,clinic}=hospitalTest;
        return [clinic.camp.id,clinic.hp,s.objectiveStates.hospital,s.tiles.filter(t=>t.districtId===clinic.districtId).length];
    }),['guard',0,'active',1]);
    await click('adrian'); // original rear city, wounded and not an eligible hospital site
    assert.equal(await hasButton().count(),0);
    assert.equal(await page.evaluate(()=>hospitalTest.canReinforceAtTile(hospitalTest.unit('adrian'),hospitalTest.s)),false);
    await page.evaluate(()=>{
        const {s,clinic,at,unit,place,paint,getMovableTiles}=hospitalTest;
        const approach=at(clinic.q-1,clinic.r);
        if(approach.unit)place(approach.unit.id,-1,-5);
        place('ford-shield',approach.q,approach.r);
        const soldier=unit('ford-shield');
        soldier.hp=soldier.displayHp=25;
        paint();
        if(!getMovableTiles(soldier).includes(clinic))throw Error('Native city-capture route blocked');
        hospitalTest.guardShoulder=at(clinic.q+1,clinic.r);
    });
    await click('ford-shield');await click('hospital');
    await idle();
    assert.deepEqual(await page.evaluate(()=>{
        const {s,clinic,unit,guardShoulder}=hospitalTest;
        return [clinic.camp.id,guardShoulder.camp.id,s.objectiveStates.hospital,unit('ford-shield').tile===clinic];
    }),['crown','guard','completed',true]);
    if(!await page.evaluate(()=>hospitalTest.s.selectedUnit?.tile===hospitalTest.clinic))await click('hospital');
    await page.getByRole('button',{name:/免费补充兵员/}).waitFor();
    const before=await page.evaluate(()=>[hospitalTest.unit('ford-shield').maxHp,hospitalTest.s.playerGold.crown]);
    await hasButton().click();
    assert.deepEqual(await page.evaluate(()=>{
        const {s,clinic,unit}=hospitalTest;
        return [unit('ford-shield').hp,s.playerGold.crown,clinic._reinforcedThisTurn];
    }),[25+Math.floor(before[0]/2),before[1],true]);
    await page.evaluate(()=>{
        const {clinic,unit,place,paint}=hospitalTest;
        place('ford-shield',clinic.q-1,clinic.r);
        place('ford-guard',clinic.q,clinic.r);
        unit('ford-guard').hp=unit('ford-guard').displayHp=61;
        paint();
    });
    await click('hospital');
    await page.getByRole('button',{name:/本回合已补员/}).waitFor();
    assert.equal(await page.evaluate(()=>{
        const {reinforceUnit,unit}=hospitalTest;const second=unit('ford-guard');
        reinforceUnit(second);
        return second.hp;
    }),61,'hospital budget is one per site, even for a different unit');
    // Preserve this clinic patient against the upcoming enemy turn; the new
    // allowance itself is reset by the normal real end-turn / start-turn code.
    await page.evaluate(()=>{
        const {unit}=hospitalTest;
        const second=unit('ford-guard');
        second.hp=second.displayHp=second.maxHp;
    });
    await page.locator('#endTurnBtn').click();
    const confirm=page.locator('#confirmOverlay.show').getByRole('button',{name:'确认',exact:true});
    if(await confirm.isVisible())await confirm.click();
    await idle(2);
    assert.equal(await page.evaluate(()=>hospitalTest.clinic._reinforcedThisTurn),false);
    await page.evaluate(()=>{
        const {unit,paint}=hospitalTest;const second=unit('ford-guard');
        second.hp=second.displayHp=87;paint();
    });
    await click('hospital');
    await page.getByRole('button',{name:/免费补充兵员/}).waitFor();
    await hasButton().click();
    assert.ok(await page.evaluate(()=>hospitalTest.unit('ford-guard').hp>87));
    assert.deepEqual(errors,[]);
    console.log('✓ Stage 10 native capture changes one district; hospital objective clears. Free 50%-max reinforcement, one use shared across units, resets next Crown turn; ordinary city stays disabled.');
} finally {
    await browser?.close();
    await vite?.close();
}
