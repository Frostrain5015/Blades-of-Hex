import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {launchBrowser,skipGriffinPrologue} from './lib/helpers.mjs';

const varoDead=process.argv.includes('--defeated');
const vite=await createServer({mode:'iris14-review',cacheDir:'.tmp-iris/vite-griffin-raid',
    server:{port:0,host:'127.0.0.1',hmr:false},logLevel:'error'});
await vite.listen();
let browser;
try {
    browser=await launchBrowser();
    const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
    page.setDefaultTimeout(60000);
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(vite.resolvedUrls.local[0]+'iris-blood?stage=iris-14');
    await skipGriffinPrologue(page);
    await page.evaluate(async()=>{
        const {gameState:s}=await import('/js/state.js');
        const {Unit}=await import('/js/Unit.js');
        const {on}=await import('/js/eventBus.js');
        const {updateDistrictColor}=await import('/js/gameLogic.js');
        const {syncCityHpMirrors}=await import('/rules/citySiege.js');
        const {damageCampaignStructure,withCampaignCombatAction}=await import('/rules/campaignCombat.js');
        const {isNorthRaider}=await import('/campaign/content/irisBlood/griffinGarrison.js');
        const gate=s._griffinGate,{crown,guard,petra}=s.factions;
        const at=(q,r)=>s.tileMap.get(q+','+r);
        const by=id=>s.tiles.find(tile=>tile.unit?.id===id)?.unit;
        const attacks=[],captures=[];
        let recapture=false;
        const leader='griffin-north-raid-center';
        for(const city of [gate.sites.outwork,gate.sites.barracks])city.installation.airCommandReadyRound={bombing:999,strafe:999};
        on('turn:started',({camp})=>{
            if(camp===crown)return;
            for(const {unit} of s.tiles)if(unit?.camp===camp && !(recapture&&unit.id===leader))unit.canAct=false;
        });
        on('match:combatResolved',e=>{if(isNorthRaider(by(e.attackerId)))attacks.push([e.attackerId,e.defenderId,e.damage]);});
        on('match:cityCaptured',({cityTile,camp,attackerUnit})=>{
            if(cityTile===gate.sites.outwork&&camp===guard)captures.push(attackerUnit?.id);
        });
        function place(unit,tile) {
            if(tile.unit)throw Error('Fixture collision at '+tile.q+','+tile.r);
            unit.tile.unit=null;unit.tile=tile;tile.unit=unit;
        }
        function addTargets() {
            const westBank=at(-7,-3),petraHex=at(-5,-2);
            // The closer Petra cannon is a decoy. The actual Kingdom gun has
            // no adjacent infantry and needs a flank move before the strike.
            if(westBank.unit)place(westBank.unit,at(-7,1));
            if(petraHex.unit)petraHex.unit=null;
            const gun=new Unit('archer',crown,westBank,false,'raid-test-royal-gun');
            const decoy=new Unit('archer',petra,petraHex,false,'raid-test-petra-gun');
            gun.hp=gun.displayHp=1;
            decoy.hp=decoy.displayHp=1;
            // Remove initial escort detachment from this test parking hex
            // so it cannot block the route out of the woods.
            if(String(at(-6,-3).unit?.id).startsWith('tower-escort-'))at(-6,-3).unit=null;
            return [gun.id,decoy.id];
        }
        function yieldGate() {
            recapture=true;
            const city=gate.sites.outwork,attackHex=at(-2,-1),rider=by(leader);
            // Test the follow-up when there is no longer a vulnerable
            // Kingdom battery to divert the counterattack.
            for(const tile of s.tiles)if(tile.unit?.camp===crown&&tile.unit.type==='archer')tile.unit=null;
            if(attackHex.unit)attackHex.unit=null;
            place(rider,attackHex);
            // Set the battle history, then use the native city event. This
            // fixture starts immediately after a successful Crown assault.
            gate.outerBroken=true;
            if(city.unit)city.unit=null;
            updateDistrictColor(city,crown);
            city.hp=1;syncCityHpMirrors(city,s.tileMap);
        }
        const breach=()=>withCampaignCombatAction(s,'attack',()=>{
            for(const tower of gate.towers)damageCampaignStructure(s,tower.tile,999,{attacker:by('marcus')});
        });
        const driveVaroBack=()=>gate.boss.applyDamage(gate.boss.hp+gate.boss.activeShield+1,{source:'true'});
        const northern=()=>s.tiles.map(t=>t.unit).filter(isNorthRaider)
            .map(u=>[u.id,u._rank,u.specializationKey]).sort((a,b)=>a[0].localeCompare(b[0]));
        window.raid={s,gate,attacks,captures,addTargets,yieldGate,by,breach,driveVaroBack,northern};
    });
    async function clickEnd() {
        await page.locator('#endTurnBtn').click();
        await page.locator('#confirmYes').click();
    }
    async function round(n) {
        await page.waitForFunction(n=>raid.gate.round===n && raid.s.currentCamp===raid.s.factions.crown
            && !raid.s._campaignSequence,n);
    }
    for(let n=2;n<=7;n++){await clickEnd();await round(n);}
    assert.deepEqual(await page.evaluate(()=>raid.northern()),[]);
    await page.evaluate(()=>{
        // Stage already entered the assault following the Crown capture.
        raid.gate.sites.outwork.camp=raid.s.factions.crown;
        raid.gate.outerCapturedRound=7;
    });
    for(let n=8;n<=9;n++){await clickEnd();await round(n);}
    assert.deepEqual(await page.evaluate(()=>raid.northern()),[]);
    const [gun,decoy]=await page.evaluate(()=>raid.addTargets());
    if(varoDead) {
        await page.evaluate(()=>{
            raid.gate.varoRetreated=true;
            raid.driveVaroBack();
        });
        for(const cut of ['varo-fallen-1','varo-fallen-2'])await page.locator('.iris-theatre[data-cut="'+cut+'"] .next').click();
        await round(9);
        assert.equal(await page.evaluate(()=>!!raid.by('varo')),false);
    }
    await clickEnd();
    await page.locator('.iris-theatre[data-cut="'+(varoDead?'north-raid-2':'north-raid-1')+'"]').waitFor();
    assert.deepEqual(await page.evaluate(()=>raid.northern()),[
        ['griffin-north-raid',1,'lightCavalry'],['griffin-north-raid-center',1,'lightCavalry']
    ]);
    for(const cut of [...(varoDead?[]:['north-raid-1']),'north-raid-2','south-raid-1','south-raid-2'])await page.locator('.iris-theatre[data-cut="'+cut+'"] .next').click();
    await round(10);
    await page.evaluate(()=>{raid.gate.sites.outwork.camp=raid.s.factions.guard;});
    assert.deepEqual(await page.evaluate(([gun,decoy])=>[
        raid.attacks.some(([id,target,damage])=>target===gun&&damage>0),
        raid.attacks.some(([id,target])=>target===decoy),raid.by(decoy)?.hp,
        raid.gate.sites.camp.hp===raid.gate.sites.camp.maxHp
    ],[gun,decoy]),[true,false,1,true]);
    if(!varoDead) {
        await page.evaluate(()=>raid.breach());
        await page.locator('.iris-theatre[data-cut="wounded"]').waitFor();
        for(let n=0;n<4;n++)await page.locator('.iris-theatre[data-scene="battle"] .next').click();
        await page.waitForFunction(()=>!raid.s._campaignSequence);
        await page.evaluate(()=>raid.driveVaroBack());
        await page.waitForFunction(()=>raid.gate.varoRetreated && raid.gate.boss.tile===raid.gate.sites.barracks
            && !raid.s._campaignSequence);
        await page.evaluate(()=>raid.yieldGate());
        await clickEnd();
        await round(11);
        assert.deepEqual(await page.evaluate(()=>[raid.gate.sites.outwork.camp.id,raid.captures]),['guard',['griffin-north-raid-center']]);
    }
    assert.deepEqual(errors,[]);
    if(varoDead)console.log('Western raid after Varo falls: Marcus warns at landing without a line from Varo');
    else console.log('Stage 14 western raiders skirt the Petra decoy to hit Kingdom artillery, then retake the outwork through a native cavalry siege');
} finally {
    await browser?.close();
    await vite.close();
}
