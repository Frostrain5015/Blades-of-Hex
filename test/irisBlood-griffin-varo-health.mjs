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
        const {buildVaroWardEnvelope,buildGateEnvelope}=await import(resource('/campaign/content/irisBlood/griffinGateArt.js'));
        const {BOARD_RULES}=await import(resource('/rules/constants.js'));
        const center=boss.tile;
        const seven=s.tiles.filter(t=>hexDistance(t,center)<=1);
        if(seven.length!==7)throw Error('Varo footprint fixture needs exactly seven tiles');
        const [shape]=buildVaroWardEnvelope(center,s.tileMap);
        const [tiles]=buildGateEnvelope(seven);
        const corners=loop=>loop.map(({x,y})=>x.toFixed(5)+','+y.toFixed(5)).sort().join('|');
        const area=Math.abs(shape.loop.reduce((sum,p,i)=>{
            const n=shape.loop[(i+1)%shape.loop.length];
            return sum+p.x*n.y-n.x*p.y;
        },0)/2);
        const expectedArea=7*3*Math.sqrt(3)*BOARD_RULES.hexSize**2/2;
        if(shape.loop.length!==18||corners(shape.loop)!==corners(tiles.loop)||Math.abs(area-expectedArea)>1e-5)
            throw Error('Personal ward must trace all 18 exposed board edges and cover only seven tiles');
        window.varoHealth={gate,s,damageCityWithFeedback,executeAirCommand,hexDistance,closeShield:()=>withCampaignCombatAction(s,'attack',()=>{
            const attacker=s.tiles.find(t=>t.unit?.id==='marcus').unit;
            for (const tower of gate.towers) damageCampaignStructure(s,tower.tile,tower.hp,{attacker});
        })};
        return [boss.hp,boss.maxHp,boss.activeShield,boss.tile===gate.sites.outwork,
            gate.personalWard.active,gate.personalWard.hp];
    });
    assert.deepEqual(first,[280,280,0,true,false,0]);
    assert.equal(await page.locator('#griffinShieldHud .regent-shield-track').isVisible(),false);
    const blocked=await page.evaluate(()=>{
        const {gate,s,damageCityWithFeedback,executeAirCommand,hexDistance}=varoHealth;
        const {boss,sites}=gate,before=sites.outwork.hp;
        const hit={};
        boss.applyDamage(999,{source:'ranged',sourceCampKey:'crown',damageResult:hit});
        damageCityWithFeedback(sites.outwork,999,s,{sourceCampKey:'crown'});
        const launcher=s.tiles.find(tile=>tile.playable!==false&&!tile.renderOnly&&!tile.unit
            &&!tile._campaignReservedForTower&&tile.surface==='land'&&hexDistance(tile,boss.tile)<=3);
        launcher.camp=s.currentCamp=s.factions.crown;
        Object.assign(launcher,{isCity:true,isUrban:true,maxHp:250,hp:250,installation:{type:'airfield',status:'ready'}});
        s.playerGold.crown=999;
        window.varoHealth.launcher=launcher;
        const fired=executeAirCommand('strafe',launcher,boss.tile);
        return [boss.hp,before-sites.outwork.hp,hit.amount,gate.personalWard.active,fired];
    });
    assert.deepEqual(blocked,[280,0,0,false,true],'powered district blocks ordinary and air damage without a finite balance');
    await page.waitForFunction(()=>!varoHealth.s._campaignSequence&&!varoHealth.s._campaignInputLock);
    await page.evaluate(()=>varoHealth.closeShield());
    for(const cut of ['wounded','passage','soldier','cover']) {
        await page.locator('.iris-theatre[data-cut="'+cut+'"] .next').click();
    }
    await page.waitForFunction(()=>!varoHealth.s._campaignSequence&&!varoHealth.s._campaignInputLock);
    const firstPersonal=await page.evaluate(async()=>{
        const {gate,s,hexDistance,damageCityWithFeedback}=varoHealth;
        const {boss,sites}=gate,ward=gate.personalWard;
        const near=s.tiles.find(t=>t.unit?.camp===s.factions.guard&&t.unit!==boss
            &&hexDistance(t,boss.tile)===1&&!s._campaignCombat.protects(t,t.unit))?.unit;
        if(!near)throw Error('No nearby guard fixture');
        const far=s.tiles.find(t=>t.unit?.camp===s.factions.guard&&hexDistance(t,boss.tile)>1
            &&!s._campaignCombat.protects(t,t.unit))?.unit;
        if(!far)throw Error('No distant guard fixture');
        const before=sites.outwork.hp, farBefore=far.hp, nearBefore=near.hp;
        const initial=[ward.active,ward.hp,ward.maxHp];
        damageCityWithFeedback(sites.outwork,15,s,{sourceCampKey:'crown'});
        far.applyDamage(5,{source:'ranged',sourceCampKey:'crown',skipIrisBloodline:true});
        near.applyDamage(15,{source:'ranged',sourceCampKey:'crown',skipIrisBloodline:true});
        boss.applyDamage(200,{source:'ranged',sourceCampKey:'crown',skipIrisBloodline:true});
        return [initial,before-sites.outwork.hp,farBefore-far.hp,nearBefore-near.hp,boss.hp,ward.hp];
    });
    assert.deepEqual(firstPersonal,[[true,200,200],15,5,0,265,0],'finite shield protects one-hex allies, not the district or distant troops; excess goes to HP');
    await page.evaluate(async()=>{
        const {gate,s}=varoHealth;
        gate.boss.applyDamage(265,{source:'ranged',sourceCampKey:'crown',skipIrisBloodline:true});
    });
    await page.waitForFunction(()=>varoHealth.gate.varoRetreated&&!varoHealth.gate.varoRetreating);
    const landed=await page.evaluate(()=>{
        const {boss,sites,personalWard}=varoHealth.gate;
        return [boss.hp,boss.maxHp,boss.tile===sites.barracks,personalWard.active];
    });
    assert.deepEqual(landed,[280,280,true,false],'while the protected barracks still stand, retreat does not create a second stacked shield');
    await page.evaluate(async()=>{
        const mod=path=>import(performance.getEntriesByType('resource').findLast(({name})=>new URL(name).pathname===path)?.name||path);
        const {updateDistrictColor}=await mod('/js/gameLogic.js');
        updateDistrictColor(varoHealth.gate.sites.outwork,varoHealth.s.factions.crown);
    });
    for(const cut of ['amnesty','retreat','plea','stand']) {
        await page.locator('.iris-theatre[data-cut="'+cut+'"] .next').click();
    }
    await page.waitForFunction(()=>!varoHealth.s._campaignSequence&&!varoHealth.s._campaignInputLock);
    const second=await page.evaluate(()=>{const {boss,personalWard}=varoHealth.gate;
        return [boss.hp,personalWard.active,personalWard.hp,personalWard.maxHp];});
    assert.deepEqual(second,[280,true,300,300]);
    const shield=page.locator('#griffinBossHud .regent-shield-track');
    await shield.waitFor({state:'visible'});
    assert.equal(await shield.getAttribute('aria-valuenow'),'300');
    const geometry=await shield.evaluate(el=>{
        const hp=el.parentElement.querySelector('.regent-track').getBoundingClientRect();
        const box=el.getBoundingClientRect();
        return [hp.bottom===box.top, hp.left===box.left, hp.width===box.width, el.textContent.trim()];
    });
    assert.deepEqual(geometry,[true,true,true,'']);
    const hit=damage=>page.evaluate(n=>varoHealth.gate.boss.applyDamage(n,
        {source:'ranged',sourceCampKey:'crown',skipIrisBloodline:true}),damage);
    await hit(75);
    await page.waitForFunction(()=>document.querySelector('#griffinBossHud .regent-shield-track')
        ?.getAttribute('aria-valuenow')==='225');
    assert.equal(await shield.evaluate(el=>el.style.getPropertyValue('--shield-remaining')),'0.75');
    assert.equal(await page.evaluate(()=>varoHealth.gate.boss.hp),280);
    await hit(225);
    await shield.waitFor({state:'hidden'});
    assert.deepEqual(errors,[]);
    console.log('Stage 14 native Varo: 280/280 HP, tower-powered infinite city wards and 200/300 adjacent personal ward with no stacking.');
} finally {
    await browser.close();
    await vite?.close();
}
