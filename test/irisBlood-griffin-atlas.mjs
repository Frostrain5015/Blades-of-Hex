
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { launchBrowser, skipGriffinPrologue } from './lib/helpers.mjs';
import {
    griffinBoard, griffinUnits, griffinObjectives, GRIFFIN_SITES, GRIFFIN_TOWER_SITES
} from '../campaign/content/irisBlood/griffinGateMap.js';

const start = async mode => {
    const vite=await createServer({mode,cacheDir:'.tmp-iris/vite-atlas-'+mode,server:{
        port:0,host:'127.0.0.1',hmr:false},logLevel:'error'});
    await vite.listen();
    return vite;
};
const review=await start('iris14-review');
const regular=await start('development');
let browser;
try {
    browser=await launchBrowser();
    const viewport={width:1440,height:880};
    const page=await browser.newPage({viewport,reducedMotion:'reduce'});
    const errors=[];
    const assets=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('request',r=>assets.push(new URL(r.url()).pathname));
    const base=review.resolvedUrls.local[0];
    const opening=page.locator('.iris-theatre[data-scene="griffin-gate"]');
    await page.goto(base+'iris-blood#14');
    await page.locator('#enter').click();
    assert.equal(await page.locator('#dialogTitle').textContent(),'14铁花不开');
    assert.equal(await page.locator('.brief-goal strong').textContent(),griffinObjectives.gateway.title);
    assert.equal(await page.locator('.brief-goal p').textContent(),griffinObjectives.gateway.detail);
    assert.doesNotMatch(await page.locator('#drawer').innerText(),/星级|回合内|守住西营|北路|南路/);
    assert.equal(await page.locator('.brief-commander .bust img').getAttribute('src'),'./img/commander/铁卫.webp');
    assert.equal(await page.locator('.brief-banner').getAttribute('src'),'./img/flags/aurelia-regency.svg');
    assert.equal(await page.locator('.griffin-preview [data-cell]').count(),247);
    assert.equal(await page.locator('.griffin-preview [data-water]').count(),griffinBoard.surface.length);
    assert.equal(await page.locator('.griffin-preview [data-troop]').count(),griffinUnits.length);
    assert.equal(await page.locator('.griffin-preview [data-tower-site]').count(),GRIFFIN_TOWER_SITES.length);
    assert.equal(await page.locator('.griffin-preview [data-tower]').count(),0,'briefing cannot reveal active towers');
    const {bayTown,bayPort}=GRIFFIN_SITES, key=({q,r})=>q+','+r;
    assert.equal(await page.locator(`.griffin-preview [data-city="${key(bayTown)}"]`).count(),1);
    assert.equal(await page.locator(`.griffin-preview [data-port="${key(bayPort)}"]`).count(),1);
    assert.deepEqual(griffinBoard.placeNames.map(p=>p.text).sort(),['狮鹫门','近卫军营'].sort());
    assert.deepEqual((await page.locator('.griffin-preview text[data-place-label]').allTextContents()).sort(),['狮鹫门','近卫军营'].sort());
    assert.deepEqual((await page.locator('.griffin-preview text[data-river-label]').allTextContents()).sort(),['伊瑟河','洛汀河'].sort());
    assert.equal(await page.locator('.griffin-preview [data-approach="ferry"],.griffin-preview [data-gate]').count(),0);
    for (const site of GRIFFIN_TOWER_SITES) {
        assert.equal(await page.locator('.griffin-preview [data-tower-site="'+site.id+'"]').count(),1);
        assert.equal(griffinBoard.placeNames.some(p=>p.q===site.q&&p.r===site.r),false,'only active sites gain live labels');
    }
    assert.ok(griffinBoard.terrain.some(cell=>cell.type==='mountain'));
    assert.ok(griffinUnits.filter(u=>u.camp==='guard'&&u.type==='shoreBattery').length>=2);
    assert.ok(griffinUnits.filter(u=>u.camp==='guard'&&['warship','destroyer'].includes(u.type)).length>=3);
    assert.equal(await page.locator('.griffin-preview [data-cell="7,0"]').count(),1);
    assert.equal(await page.locator('.griffin-preview [data-cell="7,0"][data-water]').count(),0,'the replacement river-mouth foundation stands on the north bank');
    assert.ok(GRIFFIN_TOWER_SITES.every(site=>site.surface==='land'),'no water tower remains');
    await page.locator('.brief-art').evaluate(img=>img.decode());
    for (const url of assets) {
        assert.doesNotMatch(url,/\/js\/main\.js|\/campaign\/runtime\/|\/content\/irisBlood\/iris-14\.js|\/assets\/(?:pixi|game-)/);
    }
    assert.equal(await page.locator('.prebattle-medal').count(),8);
    const slot=page.locator('[data-slot="0"]');
    await page.locator('[data-wear="17"]').dragTo(slot);
    assert.equal(await slot.locator('use').getAttribute('href'),'#award-17');
    assert.match(await page.locator('.brief-notice').innerText(),/不写入正式进度/);
    await page.screenshot({path:'.tmp-iris/iris14-desktop-briefing.png'});
    await page.locator('[data-launch="iris-14"]').click();
    await page.waitForURL(/\/iris-blood\?stage=iris-14$/);
    await opening.waitFor();
    await page.mouse.move(4,4);
    await page.screenshot({path:'.tmp-iris/iris14-desktop-opening.png'});
    await skipGriffinPrologue(page);
    await page.locator('#campaignObjectiveHud:not([hidden])').click();
    const secondary=page.locator('#missionGroups [data-kind="secondary"] .mission-entry');
    assert.equal(await secondary.count(),1);
    assert.equal(await secondary.locator('h4').textContent(),'解围佩特拉炮阵');
    assert.equal(await secondary.locator('p').textContent(),'摧毁东边海岸的近卫军岸防设施，以使卡托能够利用佩特拉的炮兵部队为您提供支援。');
    await page.locator('#missionClose').click();
    await page.waitForFunction(()=>document.getElementById('gameWrapper').style.display!=='none' &&
        !document.querySelector('.iris-theatre'));
    assert.deepEqual(await page.evaluate(async()=>{
        const {gameState:s}=await import('/js/state.js');
        return [s.scenarioId,s.factions.guard.name,s.tiles.length,!!s.tiles.find(t=>t.unit?.id==='varo'),['shallowWater','deepWater'].includes(s.tileMap.get('5,4')?.surface),s.tileMap.get('1,3')?.surface];
    }),['iris-14','摄政府',247,true,true,'shallowWater']);
    assert.deepEqual(await page.evaluate(async()=>{
        const {gameState:s}=await import('/js/state.js');
        const {canUnitOccupyTile}=await import('/rules/movement.js');
        const opened=s.tileMap.get('-5,-1');
        return [opened._campaignStructure??null,canUnitOccupyTile('infantry',opened,s)];
    }),[null,true]);
    const coast=await page.evaluate(async({townKey,portKey})=>{
        const {gameState:s}=await import('/js/state.js');
        const {getBoardCamera}=await import('/js/boardCamera.js');
        const {on}=await import('/js/eventBus.js');
        const {endTurn,getMovableTiles}=await import('/js/gameLogic.js');
        const {isPortOperationalFor}=await import('/rules/naval.js');
        const {isLandTile}=await import('/rules/surfaces.js');
        const town=s.tileMap.get(townKey),port=s.tileMap.get(portKey),rider=s.tileMap.get('0,5').unit;
        const cruiser=s.tiles.find(t=>t.unit?.id==='crown-river-cruiser').unit;
        // Keep the crossing fixture independent from the randomized tower
        // layout/AI choices; the native turn sequence still runs.
        on('turn:started',({camp})=>{
            if(camp===s.factions.guard)s.playerGold[camp.id]=0;
            if(camp!==s.factions.crown)for(const t of s.tiles)if(t.unit?.camp===camp)t.unit.canAct=false;
        });
        window.bayTest={s,port,rider,cruiser,endTurn,getMovableTiles,point:key=>{
            const tile=s.tileMap.get(key),pos=getBoardCamera(s).project(tile.x,tile.y);
            const rect=document.getElementById('gameCanvas').getBoundingClientRect();
            return [rect.left+pos.x*rect.width/1000,rect.top+pos.y*rect.height/750];
        }};
        return [town.isCity,town.camp.id,port.isPort,port.surface,isPortOperationalFor(port,s.factions.crown,s),
            s.playerGold.crown,s._campaignNoLandEmbark??false,
            s.tiles.filter(t=>t.r>=5&&isLandTile(t)).every(t=>t.camp===s.factions.petra),
            new Set(s.tiles.filter(t=>isLandTile(t)&&t.camp===s.factions.guard).map(t=>t.districtId)).size];
    },{townKey:key(bayTown),portKey:key(bayPort)});
    assert.deepEqual(coast.slice(0,5),[true,'crown',true,'shallowWater',true]);
    assert.equal(coast[6],false);
    assert.deepEqual(coast.slice(7),[true,3]);
    const clickHex=async key=>page.mouse.click(...await page.evaluate(key=>bayTest.point(key),key));
    await clickHex(key(bayPort));
    await page.waitForFunction(()=>bayTest.s.selectedCityTile===bayTest.port);
    await page.locator('#recruitDestroyer').click();
    assert.deepEqual(await page.evaluate(()=>[bayTest.port.unit?.type,bayTest.port.unit?.camp.id]),
        ['destroyer','crown']);
    assert.ok(await page.evaluate(()=>bayTest.s.playerGold.crown)<coast[5]);
    await clickHex('0,5');
    await clickHex('0,4');
    await page.waitForFunction(()=>bayTest.rider.tile.r===4&&bayTest.rider.isEmbarked);
    assert.deepEqual(await page.evaluate(()=>[bayTest.rider.remainingMP,bayTest.rider.tile.surface]),[0,'shallowWater']);
    await page.evaluate(()=>{void bayTest.endTurn({skipConfirmation:true});});
    await page.waitForFunction(()=>bayTest.s._griffinGate.round===2&&bayTest.s.currentCamp===bayTest.s.factions.crown
        &&!bayTest.s._campaignSequence);
    assert.ok(await page.evaluate(()=>bayTest.getMovableTiles(bayTest.port.unit).some(t=>t.q===-8&&t.r===2)));
    if(await page.evaluate(()=>bayTest.s.selectedTile===bayTest.rider.tile))await clickHex('0,4');
    await clickHex('0,4');
    await page.waitForFunction(()=>bayTest.s.selectedUnit===bayTest.rider
        &&bayTest.s.movableTiles.includes(bayTest.s.tileMap.get('-1,3')));
    await clickHex('-1,3');
    await page.waitForFunction(()=>bayTest.rider.tile.q===-1&&bayTest.rider.tile.r===3&&bayTest.rider.isEmbarked);
    for(const [round,from,to] of [
        [2,'-9,4','-7,4'],[3,'-7,4','-5,4'],[4,'-5,4','-3,4'],
        [5,'-3,4','-1,4'],[6,'-1,4','1,4'],[7,'1,4','3,4'],[8,'3,4','4,4']]) {
        if(round>2) {
            await page.evaluate(()=>{void bayTest.endTurn({skipConfirmation:true});});
            await page.waitForFunction(n=>bayTest.s._griffinGate.round===n
                && bayTest.s.currentCamp===bayTest.s.factions.crown&&!bayTest.s._campaignSequence,round);
        }
        if(round===3) {
            if(await page.evaluate(()=>bayTest.s.selectedTile===bayTest.rider.tile))await clickHex('-1,3');
            await clickHex('-1,3');
            await page.waitForFunction(()=>bayTest.s.selectedUnit===bayTest.rider
                &&bayTest.s.movableTiles.includes(bayTest.s.tileMap.get('-1,2')));
            await clickHex('-1,2');
            await page.waitForFunction(()=>bayTest.rider.tile.q===-1&&bayTest.rider.tile.r===2&&!bayTest.rider.isEmbarked);
        }
        if(await page.evaluate(()=>bayTest.s.selectedTile===bayTest.cruiser.tile))await clickHex(from);
        await clickHex(from);
        await page.waitForFunction(key=>bayTest.s.selectedUnit===bayTest.cruiser
            &&bayTest.s.movableTiles.includes(bayTest.s.tileMap.get(key)),to);
        await clickHex(to);
        await page.waitForFunction(key=>bayTest.cruiser.tile===bayTest.s.tileMap.get(key),to);
    }
    console.log('✓ Bay town and port appear in the briefing; native ship recruitment and a full embark/landing use real pointer input');
    console.log('✓ Crown cruiser sailed from the western river through both shallow crossings into the eastern basin');
    assert.deepEqual(errors,[]);

    const phone=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,
        deviceScaleFactor:1,reducedMotion:'reduce'});
    await phone.goto(base+'iris-blood#14');
    await phone.locator('#enter').click();
    const panel=phone.locator('#drawer');
    await phone.locator('.brief-art').evaluate(img=>img.decode());
    assert.equal(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth),true,'390px modal does not overflow');
    await phone.locator('.prebattle-medal[data-wear="19"]').tap();
    assert.equal(await phone.locator('[data-slot="0"] use').getAttribute('href'),'#award-19');
    await phone.screenshot({path:'.tmp-iris/iris14-mobile-briefing.png'});
    await phone.locator('[data-launch="iris-14"]').tap();
    await phone.locator('.iris-theatre[data-scene="griffin-gate"]').waitFor();

    const released=await browser.newPage({viewport,reducedMotion:'reduce'});
    const live=regular.resolvedUrls.local[0];
    released.on('pageerror',e=>errors.push(e.message));
    await released.goto(live+'iris-blood#14');
    await released.locator('#enter').click();
    assert.equal(await released.locator('.prebattle-medal').count(),0);
    assert.doesNotMatch(await released.locator('#drawer').innerText(),/本地审阅|试戴/);
    // An existing local test loadout must never be accepted as a proof of award.
    await released.evaluate(()=>sessionStorage.setItem('bladesOfHex.campaign.irisBlood.trial.iris-14','[14,17]'));
    await released.locator('[data-launch="iris-14"]').click();
    await skipGriffinPrologue(released);
    const ready=()=>released.waitForFunction(()=>!document.querySelector('.iris-sequence-lock'));
    const cuts=async(...lines)=>{
        for(const line of lines)await released.locator('.iris-theatre[data-cut="'+line+'"] .next').click();
        await ready();
    };
    await ready();
    assert.deepEqual(await released.evaluate(async()=>{
        const {gameState:s}=await import('/js/state.js');
        const {withCampaignCombatAction,damageCampaignStructure}=await import('/rules/campaignCombat.js');
        const {towers}=s._griffinGate;
        const marcus=s.tiles.find(t=>t.unit?.id==='marcus').unit;
        withCampaignCombatAction(s,'attack',()=>{
            for(const tower of towers)damageCampaignStructure(s,tower.tile,tower.hp,{attacker:marcus});
        });
        return [s._irisTrial,s._irisMedals];
    }),[false,[]]);
    await cuts('wounded','passage','soldier','cover');
    await released.evaluate(async()=>{
        const {gameState:s}=await import('/js/state.js');
        const {updateDistrictColor}=await import('/js/gameLogic.js');
        updateDistrictColor(s._griffinGate.sites.outwork,s.factions.crown);
    });
    await cuts('amnesty','retreat','plea','stand');
    assert.deepEqual(await released.evaluate(async()=>{
        const {gameState:s}=await import('/js/state.js');
        const {boss,sites}=s._griffinGate;
        const marcus=s.tiles.find(t=>t.unit?.id==='marcus').unit;
        boss.applyDamage(boss.hp+boss.activeShield+1,{source:'true',attacker:marcus});
        return [sites.outwork.camp.id,sites.barracks.camp.id];
    }),['crown','guard']);
    for(const cut of ['varo-fallen-1','varo-fallen-2','steps'])
        await released.locator('.iris-theatre[data-scene="battle"][data-cut="'+cut+'"] .next').click();
    await released.locator('.iris-theatre[data-scene="griffin-steps"] .skip').click();
    await released.locator('.iris-theatre[data-scene="griffin-crossing"] [data-route="south"]').click();
    await released.locator('#campaignResultOverlay.show').waitFor();
    assert.deepEqual(await released.evaluate(async()=>{
        const {readProgress}=await import('/campaign/progress.js');
        const {IRIS_BLOOD_STORAGE_KEY}=await import('/campaign/content/irisBlood/chronicle.js');
        const {scenarioStars,variables}=readProgress(IRIS_BLOOD_STORAGE_KEY);
        return [scenarioStars,variables.iris14Route];
    }),[{'iris-14':3},'south']);
    for(const id of ['iris-13','iris-15','iris-e1']){
        await released.goto(live+'iris-blood?stage='+id);
        await released.waitForURL(url=>url.pathname==='/iris-blood'&&!url.search);
        assert.equal(await released.locator('#gameCanvas').count(),0);
    }
    assert.equal(await released.locator('.titles h2').textContent(),'花与剑','a Stage 14 clear does not skip the unbeaten first chapter');
    await released.goto(live+'iris-blood#14');
    await released.reload(); // A hash-only navigation does not reinitialize the atlas.
    await released.locator('#enter').click();
    assert.deepEqual(await released.locator('.prebattle-medal').evaluateAll(btns=>btns.map(btn=>+btn.dataset.wear)),[14]);
    assert.deepEqual(errors,[]);
    console.log('✓ Local Stage 14 review retains 8 medals; release admits Stage 14, saves its real stars/route, unlocks only its award, and leaves locked stages inaccessible');
} finally {
    await browser?.close();
    await review.close();
    await regular.close();
}
