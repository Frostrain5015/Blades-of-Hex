import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {launchBrowser,skipGriffinPrologue} from './lib/helpers.mjs';

const vite=await createServer({mode:'iris14-review',cacheDir:'.tmp-iris/vite-griffin-rejoined',
    server:{port:0,host:'127.0.0.1',hmr:false},logLevel:'error'});
await vite.listen();
let browser;
try {
    browser=await launchBrowser();
    const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
    page.setDefaultTimeout(45000);
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(vite.resolvedUrls.local[0]+'iris-blood?stage=iris-14');
    await skipGriffinPrologue(page);
    const click=async (...cuts)=>{
        for(const cut of cuts)await page.locator('.iris-theatre[data-cut="'+cut+'"] .next').click();
        await page.waitForFunction(()=>!rejoin.s._campaignSequence);
    };
    async function pass(nextRound,...cuts) {
        await page.evaluate(()=>{void rejoin.endTurn({skipConfirmation:true});});
        if(cuts.length)await click(...cuts);
        await page.waitForFunction(n=>rejoin.gate.round===n&&rejoin.s.currentCamp===rejoin.crown
            && !rejoin.s._campaignSequence,nextRound);
    }
    await page.evaluate(async()=>{
        const {gameState:s}=await import('/js/state.js');
        const {Unit}=await import('/js/Unit.js');
        const {on}=await import('/js/eventBus.js');
        const {updateDistrictColor,endTurn}=await import('/js/gameLogic.js');
        const {campaignProtected,damageCampaignStructure,withCampaignCombatAction}=await import('/rules/campaignCombat.js');
        const gate=s._griffinGate, {crown,guard}=s.factions, {outwork,barracks}=gate.sites;
        const shields=[];
        for(const site of [outwork,barracks])site.installation.airCommandReadyRound={bombing:999,strafe:999};
        on('turn:started',({camp})=>{
            if(camp===guard)s.playerGold.guard=0;
            if(camp!==crown)for(const t of s.tiles)if(t.unit?.camp===camp)t.unit.canAct=false;
            shields.push([camp.id,gate.boss._shield]);
        });
        const breakWard=()=>withCampaignCombatAction(s,'attack',()=>{
            for(const tower of gate.towers)damageCampaignStructure(s,tower.tile,999,{sourceCampKey:'crown'});
        });
        let raider;
        function capture(viaRaid) {
            // Native capture dispatch with the actual unit payload. The raid
            // AI's movement/attacks run in its separate encounter test.
            if(viaRaid&&!raider){
                const tile=s.tiles.find(t=>t.camp===guard&&!t.unit&&!t.installation&&!t.isCity
                    && !t._campaignStructure&&!t._campaignReservedForTower&&t.r===-3);
                raider=new Unit('cavalry',guard,tile,false,'griffin-north-raid');
            }
            updateDistrictColor(outwork,guard,viaRaid?raider:undefined);
        }
        window.rejoin={s,gate,crown,guard,outwork,barracks,breakWard,updateDistrictColor,endTurn,
            capture,shields,wards:()=>[campaignProtected(s,outwork),campaignProtected(s,barracks)]};
        breakWard();
    });
    await click('wounded','passage','soldier','cover');
    await page.evaluate(()=>rejoin.updateDistrictColor(rejoin.outwork,rejoin.crown));
    await click('amnesty','retreat','plea','stand');
    await pass(2,'varo-reprisal');
    assert.deepEqual(await page.evaluate(()=>rejoin.wards()),[false,true]);
    assert.deepEqual(await page.evaluate(()=>{
        const {capture,wards,updateDistrictColor,outwork,crown,gate}=rejoin;
        capture(false);
        const ordinary=[...wards(),!!gate.outerRaidRecaptured];
        updateDistrictColor(outwork,crown);
        capture(true);
        return [ordinary,wards(),gate.outerRaidRecaptured,gate.outerRejoined];
    }),[[false,true,false],[false,true],true,false],'only the cavalry marks the city for the next rebuild, never an immediate shield');
    await page.evaluate(()=>{
        const {s,crown,outwork,barracks,breakWard,gate}=rejoin;
        const roster=s.tiles.filter(t=>t.unit?.camp===crown);
        const defenders=roster.filter(t=>!['adrian','marcus'].includes(t.unit.id)).slice(0,2);
        const targets=[outwork,barracks].map(site=>s.tiles.find(t=>t.urbanCenterKey===site.q+','+site.r&&!t.unit));
        for(const [i,t] of defenders.entries()){
            const u=t.unit;t.unit=null;targets[i].unit=u;u.tile=targets[i];
        }
        rejoin.defenders=targets.map(t=>t.unit);
        breakWard();
        gate.boss._shield=gate.boss._displayShield=100;
    });
    await pass(3);
    assert.deepEqual(await page.evaluate(()=>rejoin.shields.slice(-3)),[['petra',100],['guard',145],['crown',145]]);
    await pass(4,'recall-charge-1','recall-charge-2');
    assert.deepEqual(await page.evaluate(()=>rejoin.wards()),[false,false]);
    await pass(5,'reclosed-trapped-1','reclosed-trapped-2');
    assert.deepEqual(await page.evaluate(()=>[
        rejoin.wards(),rejoin.gate.outerRejoined,rejoin.defenders.map(u=>!!u._campaignImprisoned)
    ]),[[true,true],true,[true,true]]);
    assert.deepEqual(await page.evaluate(()=>{
        const {breakWard,wards,defenders,updateDistrictColor,outwork,crown,gate}=rejoin;
        breakWard();
        const open=wards();
        updateDistrictColor(outwork,crown);
        return [open,defenders.map(u=>!!u._campaignImprisoned),gate.outerRaidRecaptured,gate.outerRejoined];
    }),[[false,false],[false,false],false,false]);
    assert.deepEqual(errors,[]);
    console.log('✓ Cavalry recapture waits until the next actual rebuild; both wards close and release together, first capture never replays');
} finally {
    await browser?.close();
    await vite.close();
}
