import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {launchBrowser,skipGriffinPrologue} from './lib/helpers.mjs';

const vite=await createServer({mode:'iris14-review',cacheDir:'.tmp-iris/vite-griffin-city-repair',
    server:{port:0,host:'127.0.0.1',hmr:false},logLevel:'error'});
await vite.listen();
let browser;
try {
    browser=await launchBrowser();
    const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
    page.setDefaultTimeout(45000);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(vite.resolvedUrls.local[0]+'iris-blood?stage=iris-14');
    await skipGriffinPrologue(page);
    await page.evaluate(async()=>{
        const {gameState:s}=await import('/js/state.js');
        const {on}=await import('/js/eventBus.js');
        const gl=await import('/js/gameLogic.js');
        const {syncCityHpMirrors}=await import('/rules/citySiege.js');
        const {damageCampaignStructure,withCampaignCombatAction}=await import('/rules/campaignCombat.js');
        const {isLandTravelTile}=await import('/rules/surfaces.js');
        const gate=s._griffinGate,{crown,guard}=s.factions,{outwork,barracks}=gate.sites;
        const mirrors=s.tiles.filter(tile=>tile.urbanCenterKey===outwork.q+','+outwork.r);
        const marcus=s.tiles.find(t=>t.unit?.id==='marcus').unit;
        for(const city of [outwork,barracks])city.installation.airCommandReadyRound={bombing:999,strafe:999};
        on('turn:started',({camp})=>{
            if(camp===guard)s.playerGold.guard=0;
            if(camp!==crown)for(const tile of s.tiles)if(tile.unit?.camp===camp)tile.unit.canAct=false;
        });
        const setHp=hp=>{outwork.hp=hp;syncCityHpMirrors(outwork,s.tileMap);};
        function occupy() {
            const from=s.tiles.find(tile=>!tile.unit && isLandTravelTile(tile)
                && gl.getAttackableTilesFrom(marcus,tile).includes(outwork));
            if(!from||outwork.unit)throw Error('No native assault position after Varo fell back');
            marcus.tile.unit=null;marcus.tile=from;from.unit=marcus;
            setHp(1);
            return gl.attackCityTile(marcus,outwork);
        }
        const inspect=()=>[outwork.camp.id,outwork.hp,outwork.maxHp,!!outwork._campaignNoAutoRegen,
            mirrors.length>0&&mirrors.every(tile=>tile.hp===outwork.hp&&tile.maxHp===outwork.maxHp),
            !!barracks._campaignNoAutoRegen];
        const unshield=()=>withCampaignCombatAction(s,'attack',()=>{
            for(const tower of gate.towers)damageCampaignStructure(s,tower.tile,999,{attacker:marcus});
        });
        const expelVaro=()=>gate.boss.applyDamage(gate.boss.hp+gate.boss.activeShield+1,{source:'true'});
        const recapture=()=>{gl.updateDistrictColor(outwork,guard);setHp(200);};
        window.repair={s,gate,inspect,setHp,occupy,unshield,expelVaro,recapture};
    });
    async function read(...cuts) {
        for(const cut of cuts)await page.locator('.iris-theatre[data-cut="'+cut+'"] .next').click();
        await page.waitForFunction(()=>!repair.s._campaignSequence);
    }
    async function turn(n,...cuts) {
        await page.locator('#endTurnBtn').click();
        await page.locator('#confirmYes').click();
        if(cuts.includes('varo-reprisal')) {
            await page.locator('.iris-theatre[data-cut="varo-reprisal"]').waitFor();
            assert.deepEqual(await page.evaluate(()=>[repair.gate.round,repair.s.currentCamp.id,repair.gate.closed,
                repair.gate.sites.outwork.hp]),[n-1,'guard',false,0]);
        }
        await read(...cuts);
        await page.waitForFunction(r=>repair.gate.round===r&&repair.s.currentCamp===repair.s.factions.crown
            && !repair.s._campaignSequence,n);
    }
    const inspect=()=>page.evaluate(()=>repair.inspect());
    assert.deepEqual(await inspect(),['guard',600,600,true,true,true]);
    await page.evaluate(()=>repair.unshield());
    await read('wounded','passage','soldier','cover');
    await page.evaluate(()=>repair.expelVaro());
    await page.waitForFunction(()=>repair.gate.varoRetreated && !repair.s._campaignSequence);
    assert.equal(await page.evaluate(()=>repair.occupy()),true);
    await read('amnesty','retreat','plea','stand');
    assert.deepEqual(await inspect(),['crown',0,600,false,true,true]);
    // Reprisal begins on the corresponding Guard turn. Neither the siege
    // round nor its rebuild should repair the Crown's new city walls.
    await turn(2,'varo-reprisal');
    assert.deepEqual(await inspect(),['crown',0,600,false,true,true]);
    await turn(3);
    assert.deepEqual(await inspect(),['crown',60,600,false,true,true]);
    await page.evaluate(()=>repair.setHp(575));
    await turn(4);
    assert.deepEqual(await inspect(),['crown',600,600,false,true,true]);
    await page.evaluate(()=>repair.recapture());
    await turn(5);
    assert.deepEqual(await inspect(),['guard',200,600,true,true,true]);
    assert.deepEqual(errors,[]);
    console.log('✓ Real assault captures at 0 HP; no siege-round or shield rebuild repair; first quiet turn +60, shared walls cap at 600; Guard recapture stops repair');
} finally {
    await browser?.close();
    await vite.close();
}
