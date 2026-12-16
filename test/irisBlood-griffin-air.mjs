import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { launchBrowser, skipGriffinPrologue } from './lib/helpers.mjs';

const vite=await createServer({mode:'iris14-review',cacheDir:'.tmp-iris/vite-griffin-air',
    server:{port:0,host:'127.0.0.1',hmr:false},logLevel:'error'});
await vite.listen();
let browser;
try {
    browser=await launchBrowser();
    const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
    page.setDefaultTimeout(60000);
    const errors=[];
    page.on('pageerror',error=>{errors.push(error.message);console.error(error);});
    // Keep the first western tower within the actual opening airport's radius.
    await page.addInitScript(()=>{
        const draw=crypto.getRandomValues.bind(crypto);
        crypto.getRandomValues=v=>v instanceof Uint32Array && v.length===1?v.fill(7):draw(v);
    });
    await page.goto(vite.resolvedUrls.local[0]+'iris-blood?stage=iris-14',{waitUntil:'domcontentloaded'});
    await skipGriffinPrologue(page);
    await page.evaluate(async()=>{window.s=(await import('/js/state.js')).gameState;});
    await page.waitForFunction(()=>s._griffinGate?.closed&&!s._campaignSequence&&!s._campaignInputLock);
    await page.evaluate(async()=>{
        const {getBoardCamera}=await import('/js/boardCamera.js');
        const {on}=await import('/js/eventBus.js');
        const gl=await import('/js/gameLogic.js');
        const {airstrikeEffects}=await import('/js/effects.js');
        const {resolveAirViewState}=await import('/rules/airView.js');
        const {resolveAntiAirCoverage,FLAK_SELF_REDUCTION}=await import('/rules/antiAir.js');
        const {getAirCommandRange}=await import('/rules/airCommands.js');
        const {resolveTargetingPreview,isResolvedTargetingCandidate}=await import('/rules/targeting.js');
        const {hexDistance}=await import('/rules/hex.js');
        const {damageCampaignStructure,withCampaignCombatAction}=await import('/rules/campaignCombat.js');
        const gate=s._griffinGate,crown=s.factions.crown,base=gate.sites.camp;
        const [west,sea]=gate.towers;
        const check=(ok,msg)=>{if(!ok)throw Error(msg);};
        const layout=()=>gate.towers.map(t=>t.siteId);
        const flak=(tile,attacker=crown)=>resolveAntiAirCoverage(tile,attacker,s.tileMap,{state:s,includeSources:true})
            .sources.filter(src=>src.kind==='flak');
        const checkView=()=>{
            const view=resolveAirViewState(s,crown);
            const own=resolveAirViewState(s,s.factions.guard);
            for(const {tile} of gate.towerSites) {
                const tower=gate.towers.find(t=>t.tile===tile&&t.hp>0);
                const sources=flak(tile),on=!!tower;
                check(sources.length===Number(on),'flak outlived its tower or was missing');
                check(!flak(tile,s.factions.guard).length,'friendly fire');
                check(view.hostileSourceTiles.some(src=>src.tile===tile)===on,'stale enemy flak marker');
                check(own.friendlySourceTiles.some(src=>src.tile===tile)===on,'stale friendly flak marker');
                if(!on)continue;
                check(sources[0].reduction===FLAK_SELF_REDUCTION&&sources[0].campKey==='guard','wrong flak');
                check(view.hostileCells.some(c=>c.tile===tile&&c.reduction===FLAK_SELF_REDUCTION),'wrong AA coverage');
            }
        };
        const checkSelection=()=>{
            const p=resolveTargetingPreview(s,s.cardTargeting);
            check(isResolvedTargetingCandidate(p,west.tile),'actual air command cannot select tower');
            check(!isResolvedTargetingCandidate(p,sea.tile),'airport range ignored');
            check(p.air.aaSourcesByTileKey.get(west.q+','+west.r)?.some(x=>x.kind==='flak'),'air preview missing flak');
        };
        const point=tile=>{
            const pos=getBoardCamera(s).project(tile.x,tile.y);
            const rect=document.getElementById('gameCanvas').getBoundingClientRect();
            return [rect.left+pos.x*rect.width/1000,rect.top+pos.y*rect.height/750];
        };
        // This fixture isolates Crown air targeting and cycle timing. Keep
        // Guard sorties grounded without disabling Crown air commands.
        for(const city of [gate.sites.outwork,gate.sites.barracks]) {
            city.installation.airCommandReadyRound={bombing:999,strafe:999};
        }
        on('turn:started',({camp})=>{
            if(camp!==crown)for(const {unit} of s.tiles)if(unit?.camp===camp)unit.canAct=false;
        });
        const hit=(tower,amount=999)=>withCampaignCombatAction(s,'attack',()=>
            damageCampaignStructure(s,tower.tile,amount,{sourceCampKey:crown.id}));
        const checkFlight=tile=>{
            const flight=airstrikeEffects.at(-1);
            check(flight?.aaSources?.some(src=>src.q===tile.q && src.r===tile.r),'flak tracers absent');
            check(flight.antiAir>=FLAK_SELF_REDUCTION,'aircraft ignored reduction');
        };
        check(west.sector==='west'&&hexDistance(base,west.tile)<=getAirCommandRange(base),'west fixture out of range');
        checkView();
        window.g={gl,base,west,sea,gate,point,check,checkSelection,checkFlight,hit,layout,initial:layout(),checkView};
    });
    const click=async name=>page.mouse.click(...await page.evaluate(name=>g.point(name==='base'?g.base:g[name].tile),name));
    const turn=async(round,cuts=[])=>{
        await page.evaluate(()=>{void g.gl.endTurn({skipConfirmation:true});});
        for(const cut of cuts) {
            const line=page.locator('.iris-theatre[data-cut="'+cut+'"] .next');
            await line.waitFor();
            assert.equal(await page.evaluate(()=>s.currentCamp.id),'guard',cut+' must complete on the Guard turn');
            await line.click();
        }
        await page.waitForFunction(n=>g.gate.round===n && s.currentCamp===s.factions.crown && !s._campaignSequence&&!s._campaignInputLock,round);
    };
    // Exercise the real UI from construction through choosing the target by pointer.
    await page.locator('#boardAirViewToggle').click();
    await page.waitForFunction(()=>s.airViewActive);
    await page.locator('#boardAirViewToggle').click();
    await click('base');
    await page.locator('#boardBuild-airfield').click();
    assert.equal(await page.evaluate(()=>g.base.installation.status),'constructing');
    await turn(2);
    assert.equal(await page.evaluate(()=>g.base.installation.status),'ready');
    const sortie=async(kind,label)=>{
        // Building and a previous sortie may both leave the launcher selected.
        // Reselect explicitly; the action bar animates later than selectedTile.
        if (await page.evaluate(()=>s.selectedTile===g.base)) {
            await click('base');
            await page.waitForFunction(()=>s.selectedTile!==g.base);
        }
        await click('base');
        await page.locator('#boardOpenAirCommands').click();
        await page.locator('.specialization-card').filter({hasText:label}).first().click();
        await page.waitForFunction(kind=>s.cardTargeting?.airKind===kind,kind);
        const before=await page.evaluate(()=>{g.checkSelection();return [g.west.hp,s.playerGold.crown];});
        await click('west');
        const after=await page.evaluate(kind=>{
            g.checkFlight(g.west.tile);
            return [g.west.hp,s.playerGold.crown,g.base.installation.airCommandReadyRound[kind],s.cardTargeting?.cardId];
        },kind);
        assert.ok(after[0]<before[0]&&before[0]-after[0]<50,'air damage should be reduced by flak');
        assert.ok(after[1]<before[1]&&after[2]>2&&!after[3],'sortie cost, cooldown or cancellation');
        return before[0]-after[0];
    };
    const strafe=await sortie('strafe','扫射');
    const bombing=await sortie('bombing','轰炸');
    const extra=await page.evaluate(async()=>{
        const {Unit}=await import('/js/Unit.js');
        const {hexDistance}=await import('/rules/hex.js');
        const {canUnitOccupyTile}=await import('/rules/movement.js');
        const {gl,gate,base,west,sea,check,checkView,checkFlight}=g;
        // The authored map has no carrier. A controlled forward launcher and
        // carrier exercise those same attack paths against an actual north-bank tower.
        const airport=s.tiles.find(t=>!t.isCity&&!t.isUrban&&!t.unit&&!t.installation
            &&canUnitOccupyTile('infantry',t,s)&&hexDistance(t,sea.tile)<=5);
        Object.assign(airport,{isCity:true,hp:200,maxHp:200,camp:s.factions.crown,
            installation:{type:'airfield',status:'ready',airCommandReadyRound:{}}});
        const old=sea.hp;
        check(gl.executeAirCommand('strafe',airport,sea.tile),'air vs sea');
        checkFlight(sea.tile);
        const primary=old-sea.hp;
        check(primary>=33&&primary<=37,'riverbank flak reduction '+primary);
        const center=s.tiles.find(t=>hexDistance(t,sea.tile)===1&&!t.unit&&!t.isCity&&!t.isUrban);
        const hp=sea.hp;
        check(gl.executeAirCommand('bombing',airport,center),'bombing vs sea');
        checkFlight(sea.tile);
        const splash=hp-sea.hp;
        check(splash>=16&&splash<=19,'splash flak reduction '+splash);
        const dock=s.tiles.find(t=>!t.unit&&canUnitOccupyTile('carrier',t,s)&&hexDistance(t,sea.tile)<=4);
        const carrier=new Unit('carrier',s.factions.crown,dock,false,'air-test-carrier');
        const pre=sea.hp;
        check(gl.attackCityTile(carrier,sea.tile),'carrier vs sea');
        checkFlight(sea.tile);
        const naval=pre-sea.hp;
        check(naval>=33&&naval<=37,'naval flak reduction '+naval);
        g.hit(sea,sea.hp-1);
        carrier.canAct=true;
        check(gl.attackCityTile(carrier,sea.tile)&&sea.hp===0,'lethal carrier strike');
        checkFlight(sea.tile);
        checkView();
        return {primary,splash,naval};
    });
    await turn(3,['tower-restore-1','tower-restore-2']);
    await page.evaluate(()=>{
        g.checkView();
        g.check(JSON.stringify(g.layout())===JSON.stringify(g.initial),'partial changed layout');
        g.check(g.sea.hp===g.sea.maxHp,'flak did not return with tower');
        for(const tower of g.gate.towers)g.hit(tower);
        g.checkView();
    });
    await page.locator('.iris-theatre[data-cut="wounded"]').waitFor();
    for(let i=0;i<4;i++)await page.locator('.iris-theatre[data-scene="battle"] .next').click();
    await page.waitForFunction(()=>!s._campaignSequence&&!s._campaignInputLock);
    await turn(4);
    await turn(5,['recall-charge-1']);
    assert.equal(await page.evaluate(()=>g.gate.recharge),true);
    await turn(6,['reclosed-1','reclosed-2']);
    await page.evaluate(()=>{
        g.checkView();
        g.check(JSON.stringify(g.layout())!==JSON.stringify(g.initial),'full reopen did not reroll');
    });
    assert.deepEqual(errors,[]);
    console.log('✓ Stage 14 west-base build → strafe/bomb clicks, river/area/carrier hits, native flak, repairs and relocation:',{strafe,bombing,...extra});
} finally {
    await browser?.close();
    await vite.close();
}
