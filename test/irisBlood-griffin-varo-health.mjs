import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { launchBrowser, skipGriffinPrologue } from './lib/helpers.mjs';

const local=process.env.BOH_RESULT_TEST_URL;
const vite=local?null:await createServer({mode:'iris14-review',server:{host:'127.0.0.1',hmr:false},logLevel:'error'});
await vite?.listen();
const browser=await launchBrowser();
try {
    const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
    const errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    await page.addInitScript(()=>performance.setResourceTimingBufferSize(4096));
    await page.goto(new URL('/iris-blood?stage=iris-14',local||vite.resolvedUrls.local[0]).href,{waitUntil:'domcontentloaded'});
    await skipGriffinPrologue(page);
    const first=await page.evaluate(async()=>{
        const resource=path=>performance.getEntriesByType('resource').findLast(({name})=>new URL(name).pathname===path)?.name||path;
        const {gameState:s}=await import(resource('/js/state.js'));
        const gate=s._griffinGate;
        const {boss}=gate;
        const {withCampaignCombatAction,damageCampaignStructure}=await import(resource('/rules/campaignCombat.js'));
        const {damageCityWithFeedback}=await import(resource('/js/cityDamageFeedback.js'));
        const {executeAirCommand}=await import(resource('/js/gameLogic.js'));
        const {hexDistance}=await import(resource('/rules/hex.js'));
        window.varoHealth={gate,s,damageCityWithFeedback,executeAirCommand,hexDistance,closeShield:()=>withCampaignCombatAction(s,'attack',()=>{
            const attacker=s.tiles.find(t=>t.unit?.id==='marcus').unit;
            for (const tower of gate.towers) damageCampaignStructure(s,tower.tile,tower.hp,{attacker});
        })};
        return [boss.hp,boss.maxHp,boss.displayHp,boss.activeShield,boss.tile===gate.sites.outwork,
            gate.sharedWard.hp,gate.sharedWard.maxHp];
    });
    assert.deepEqual(first,[280,280,280,0,true,200,200]);
    assert.equal(await page.locator('#griffinShieldHud .griffin-shared-ward').textContent(),'群盾 200 / 200');
    const absorbed=await page.evaluate(()=>{
        const {gate,s,damageCityWithFeedback}=varoHealth;
        const {boss,sites}=gate;
        const unitHit={},cityHit={},before=sites.outwork.hp;
        boss.applyDamage(75,{source:'ranged',sourceCampKey:'crown',damageResult:unitHit});
        const mid=gate.sharedWard.hp;
        damageCityWithFeedback(sites.outwork,150,s,{sourceCampKey:'crown',damageResult:cityHit});
        return [boss.hp,unitHit.wardAbsorbed,mid,cityHit.wardAbsorbed,cityHit.amount,
            before-sites.outwork.hp,gate.sharedWard.hp];
    });
    assert.deepEqual(absorbed,[280,75,125,125,25,25,0],'units and cities spend one shared pool and overflow reaches HP');
    await page.evaluate(()=>varoHealth.closeShield());
    for(const cut of ['wounded','passage','soldier','cover']) {
        await page.locator('.iris-theatre[data-cut="'+cut+'"] .next').click();
    }
    await page.waitForFunction(()=>!varoHealth.s._campaignSequence&&!varoHealth.s._campaignInputLock);
    await page.evaluate(()=>varoHealth.gate.boss.applyDamage(280,{source:'true',sourceCampKey:'crown'}));
    await page.waitForFunction(()=>varoHealth.gate.varoRetreated&&!varoHealth.gate.varoRetreating);
    const second=await page.evaluate(()=>{
        const {boss,sites}=varoHealth.gate;
        const ward=varoHealth.gate.sharedWard;
        return [boss.hp,boss.maxHp,boss.displayHp,boss.activeShield,boss.tile===sites.barracks,ward.hp,ward.maxHp];
    });
    assert.deepEqual(second,[280,280,280,0,true,300,300]);
    await page.waitForFunction(()=>document.querySelector('#griffinBossHud .griffin-shared-ward')?.textContent==='群盾 300 / 300');
    const air=await page.evaluate(()=>{
        const {gate,s,executeAirCommand,hexDistance}=varoHealth;
        const {boss}=gate;
        const launcher=s.tiles.find(tile=>tile.playable!==false && !tile.renderOnly && !tile.unit && !tile._campaignReservedForTower
            && tile.surface==='land' && hexDistance(tile,boss.tile)<=3);
        launcher.camp=s.currentCamp=s.factions.crown;
        Object.assign(launcher,{isCity:true,isUrban:true,maxHp:250,hp:250,installation:{type:'airfield',status:'ready'}});
        s.playerGold.crown=999;
        const fired=executeAirCommand('strafe',launcher,boss.tile);
        return [fired,boss.hp,gate.sharedWard.hp];
    });
    assert.deepEqual(air.slice(0,2),[true,280]);
    assert.ok(air[2]<300 && air[2]>0,'native air sorties consume finite ward HP instead of being intercepted for free');
    assert.deepEqual(errors,[]);
    console.log('Stage 14 native Varo: 280/280 HP, 200/300 group ward, shared unit/city absorption with overflow, native air strafe.');
} finally {
    await browser.close();
    await vite?.close();
}
