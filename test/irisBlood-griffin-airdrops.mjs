import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {launchBrowser,skipGriffinPrologue} from './lib/helpers.mjs';

const vite=await createServer({mode:'iris14-review',cacheDir:'.tmp-iris/vite-griffin-airdrops',
    server:{port:0,host:'127.0.0.1',hmr:false},logLevel:'error'});
await vite.listen();
let browser;
try {
    browser=await launchBrowser();
    const page=await browser.newPage({viewport:{width:1440,height:900}});
    page.setDefaultTimeout(45000);
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(vite.resolvedUrls.local[0]+'iris-blood?stage=iris-14');
    await skipGriffinPrologue(page);
    await page.evaluate(async()=>{
        const {gameState:s}=await import('/js/state.js');
        const {Unit}=await import('/js/Unit.js');
        const {on}=await import('/js/eventBus.js');
        const {getAntiAirReduction}=await import('/rules/antiAir.js');
        const {airstrikeEffects}=await import('/js/effects.js');
        const {isUnitWaitingForAirdrop}=await import('/rules/attackPresentation.js');
        const {GRIFFIN_RAIDS}=await import('/campaign/content/irisBlood/griffinGateMap.js');
        const {endTurn}=await import('/js/gameLogic.js');
        const gate=s._griffinGate, {crown,guard}=s.factions;
        const at=(q,r)=>s.tileMap.get(q+','+r);
        const ids=GRIFFIN_RAIDS.filter(w=>w.target==='outwork').map(w=>w.id);
        const dropTiles=GRIFFIN_RAIDS.filter(w=>w.target==='outwork').map(w=>at(w.spawn.q,w.spawn.r));

        // Isolate this presentation test from randomized starting tower sentries.
        for(const tile of dropTiles)if(tile.unit) {
            if(!String(tile.unit.id).startsWith('tower-escort-'))throw Error('Unexpected raid landing collision');
            tile.unit=null;
        }
        // Use an actual rank-4 Kingdom AA gun, not a mocked resolver. Its radius
        // covers some but not all raid cells; the other cavalry land at full HP.
        const aaTile=at(-6,-3);
        if(!aaTile||aaTile.unit)throw Error('AA test fixture collision');
        const aa=new Unit('archer',crown,aaTile,false,'test-crown-airdrop-aa');
        aa._rank=4; aa.specializationKey='antiAirArtillery';
        aa._rebuildRankProfile({adjustResources:false});
        for(const site of [gate.sites.outwork,gate.sites.barracks])site.installation.airCommandReadyRound={bombing:999,strafe:999};
        on('turn:started',({camp})=>{
            if(camp!==crown)for(const t of s.tiles)if(t.unit?.camp===camp)t.unit.canAct=false;
        });
        const parachutes=[], airplanes=[], aircraftSprites=new WeakSet();
        for(const proto of [CanvasRenderingContext2D.prototype,globalThis.OffscreenCanvasRenderingContext2D?.prototype].filter(Boolean)) {
            const fill=proto.fillText;
            proto.fillText=function(label,x,y,...rest) {
                if(label===String.fromCodePoint(0x1FA82))parachutes.push({x,y,now:performance.now()});
                if(label==='✈️')aircraftSprites.add(this.canvas);
                return fill.call(this,label,x,y,...rest);
            };
            const blit=proto.drawImage;
            proto.drawImage=function(sprite,...args){
                if(aircraftSprites.has(sprite))airplanes.push(performance.now());
                return blit.call(this,sprite,...args);
            };
        }
        window.drop={s,gate,crown,guard,ids,at,aaTile,dropTiles,endTurn,airstrikeEffects,isUnitWaitingForAirdrop,
            getAntiAirReduction,parachutes,airplanes};
    });

    async function patrolArrival(fixture,site) {
        const ids=['griffin-north-relief','griffin-north-gun','griffin-last-relief'];
        await page.waitForFunction(({fixture,ids})=>window[fixture].airstrikeEffects
            .some(f=>f.airdropPass&&f.results.some(x=>ids.includes(x.unitId))),{fixture,ids});
        const flight=await page.evaluate(async({fixture,site,ids})=>{
            const {s,gate,airstrikeEffects}=window[fixture];
            const {getCityPoolTile}=await import('/rules/citySiege.js');
            const passes=airstrikeEffects.filter(f=>f.airdropPass&&f.results.some(x=>ids.includes(x.unitId)));
            const stops=passes.flatMap(f=>f.airdropPass.stops);
            return {passes:passes.length, stops:stops.length, inside:stops.every(({q,r})=>r>=-3&&
                getCityPoolTile(s.tileMap.get(q+','+r),s.tileMap)===gate.sites[site])};
        },{fixture,site,ids});
        assert.deepEqual(flight,{passes:1,stops:1,inside:true});
    }
    for(let round=2;round<=7;round++) {
        await page.evaluate(()=>{void drop.endTurn({skipConfirmation:true});});
        if(round===4)await patrolArrival('drop','outwork');
        await page.waitForFunction(r=>drop.gate.round===r&&drop.s.currentCamp===drop.crown&&!drop.s._campaignSequence,round);
    }
    await page.evaluate(()=>{
        // This fixture isolates the late ambush flight from the capture
        // cutscenes; normal advancement up to round seven cannot trigger it.
        if(drop.ids.some(id=>drop.s.tiles.some(t=>t.unit?.id===id)))throw Error('Early western raid');
        drop.gate.sites.outwork.camp=drop.crown;
        drop.gate.outerCapturedRound=5;
        void drop.endTurn({skipConfirmation:true});
    });
    await page.waitForFunction(()=>drop.airstrikeEffects.some(f=>f.airdropPass&&f.results.some(x=>drop.ids.includes(x.unitId))));
    const observed=await page.evaluate(()=>{
        const {s,guard,ids,at,aaTile,airstrikeEffects,isUnitWaitingForAirdrop,getAntiAirReduction}=drop;
        const fx=airstrikeEffects.filter(f=>f.airdropPass&&f.results.some(x=>ids.includes(x.unitId)));
        const mark=fx[0];
        const entries=fx.flatMap(f=>f.results.map(x=>{
            const t=at(x.q,x.r),u=t.unit;
            return {id:u.id,rank:u._rank,specialization:u.specializationKey,
                hidden:isUnitWaitingForAirdrop(u,performance.now()),expected:Math.round(u.maxHp*
                getAntiAirReduction(t,guard,s.tileMap,{state:s,airspace:true})),actual:u.maxHp-u.hp,record:x.aaDamage};
        }));
        drop.mark=mark;
        return {entries, rows:fx.length, sources:mark.aaSources.some(x=>x.q===aaTile.q&&x.r===aaTile.r),
            stops:mark.airdropPass.stops, hold:s.currentCamp===guard&&!!s._campaignSequence};
    });
    assert.equal(observed.rows,1);
    assert.equal(observed.stops.length,2);
    assert.equal(new Set(observed.stops.map(x=>x.y)).size,1);
    assert.ok(observed.stops.every((x,i,a)=>!i||x.x>a[i-1].x&&x.dropAtMs>a[i-1].dropAtMs));
    assert.ok(observed.hold&&observed.sources);
    assert.deepEqual(observed.entries.map(x=>x.id).sort(),await page.evaluate(()=>drop.ids.slice().sort()));
    assert.ok(observed.entries.every(x=>x.rank===1&&x.specialization==='lightCavalry'
        &&x.hidden&&x.expected===x.actual&&x.actual===x.record),JSON.stringify(observed.entries));
    assert.ok(observed.entries.some(x=>x.actual>0)&&observed.entries.some(x=>x.actual===0),JSON.stringify(observed.entries));
    await page.locator('.iris-theatre[data-cut="north-raid-1"]').waitFor();
    const landed=await page.evaluate(()=>{
        const {dropTiles,isUnitWaitingForAirdrop,mark,parachutes,airplanes,s}=drop;
        return {units:dropTiles.every(t=>t.unit&&!isUnitWaitingForAirdrop(t.unit,performance.now())),
            visibleDrops:mark.airdropPass.stops.every(stop=>parachutes.some(p=>p.now>=mark.startTime&&p.x===stop.x&&p.y<stop.y)),
            plane:airplanes.some(t=>t>=mark.startTime),damage:s._pendingFloatTexts.some(e=>e.kind==='damage'&&mark.results.some(hit=>hit.aaDamage>0&&e.q===hit.q&&e.r===hit.r&&e.value===hit.aaDamage))};
    });
    assert.deepEqual(landed,{units:true,visibleDrops:true,plane:true,damage:true});
    for(const cut of ['north-raid-1','north-raid-2'])await page.locator('.iris-theatre[data-cut="'+cut+'"] .next').click();
    await page.waitForFunction(()=>drop.gate.round===8&&drop.s.currentCamp===drop.crown&&!drop.s._campaignSequence);
    assert.deepEqual(errors,[]);
    console.log('✓ Real guard round: one lateral transport, two rank-one light cavalry parachute in order, native AA losses, no hidden unit after landing');

    await page.goto(vite.resolvedUrls.local[0]+'iris-blood?stage=iris-14');
    await skipGriffinPrologue(page);
    const next=async cuts=>{
        for(const cut of cuts)await page.locator('.iris-theatre[data-cut="'+cut+'"] .next').click();
        await page.waitForFunction(()=>!towerDrop.s._campaignSequence);
    };
    await page.evaluate(async()=>{
        const {gameState:s}=await import('/js/state.js');
        const {updateDistrictColor,endTurn}=await import('/js/gameLogic.js');
        const {airstrikeEffects}=await import('/js/effects.js');
        const {damageCampaignStructure,withCampaignCombatAction}=await import('/rules/campaignCombat.js');
        const {isUnitWaitingForAirdrop}=await import('/rules/attackPresentation.js');
        const {on}=await import('/js/eventBus.js');
        const gate=s._griffinGate,{crown,guard}=s.factions;
        const bombCamps=[];
        on('match:airCommandResolved',({scripted})=>{if(scripted)bombCamps.push([s.currentCamp.id,gate.round]);});
        for(const t of s.tiles)if(t.unit?.camp===guard&&t.unit!==gate.boss)t.unit=null;
        for(const site of [gate.sites.outwork,gate.sites.barracks])site.installation.airCommandReadyRound={bombing:999,strafe:999};
        on('turn:started',({camp})=>{
            if(camp!==crown)for(const t of s.tiles)if(t.unit?.camp===camp)t.unit.canAct=false;
        });
        window.towerDrop={s,gate,guard,airstrikeEffects,endTurn,updateDistrictColor,isUnitWaitingForAirdrop,bombCamps};
        withCampaignCombatAction(s,'attack',()=>{
            for(const tower of gate.towers)damageCampaignStructure(s,tower.tile,999,{sourceCampKey:'crown'});
        });
    });
    await next(['wounded','passage','soldier','cover']);
    await page.evaluate(()=>towerDrop.updateDistrictColor(towerDrop.gate.sites.outwork,towerDrop.s.factions.crown));
    await next(['amnesty','retreat','plea','stand']);
    await page.evaluate(()=>{void towerDrop.endTurn({skipConfirmation:true});});
    await page.locator('.iris-theatre[data-cut="varo-reprisal"]').waitFor();
    assert.deepEqual(await page.evaluate(()=>[towerDrop.s.currentCamp.id,towerDrop.gate.round,
        towerDrop.gate.closed,towerDrop.bombCamps]),['guard',1,false,[]]);
    await page.locator('.iris-theatre[data-cut="varo-reprisal"] .next').click();
    await page.waitForFunction(()=>towerDrop.airstrikeEffects.some(f=>f.airdropPass&&f.results.some(x=>x.unitId.startsWith('tower-escort-'))));
    const escorts=await page.evaluate(()=>{
        const {s,gate,airstrikeEffects,isUnitWaitingForAirdrop}=towerDrop;
        const flights=airstrikeEffects.filter(f=>f.airdropPass);
        const placements=flights.flatMap(f=>f.results.filter(x=>x.unitId.startsWith('tower-escort-')).map(x=>{
            const u=s.tileMap.get(x.q+','+x.r).unit;
            return {id:u.id,type:u.type,hidden:isUnitWaitingForAirdrop(u,performance.now())};
        }));
        towerDrop.ids=placements.map(x=>x.id);
        return {placements,camp:s.currentCamp.id,shield:gate.closed,locked:!!s._campaignInputLock,layout:gate.towerLayoutVersion};
    });
    assert.ok(escorts.camp==='guard'&&escorts.shield&&escorts.locked&&escorts.layout>1);
    assert.ok(escorts.placements.length===1&&escorts.placements.every(x=>x.type==='infantry'&&x.hidden));
    await page.waitForFunction(()=>towerDrop.gate.round===2&&towerDrop.s.currentCamp===towerDrop.s.factions.crown
        && !towerDrop.s._campaignSequence);
    assert.deepEqual(await page.evaluate(()=>towerDrop.bombCamps),Array.from({length:3},()=>['guard',1]));
    assert.ok(await page.evaluate(()=>{
        const {s,ids,isUnitWaitingForAirdrop}=towerDrop;
        return ids.every(id=>s.tiles.some(t=>t.unit?.id===id&&!isUnitWaitingForAirdrop(t.unit,performance.now())));
    }));

    await page.evaluate(()=>{void towerDrop.endTurn({skipConfirmation:true});});
    await page.waitForFunction(()=>towerDrop.gate.round===3&&towerDrop.s.currentCamp===towerDrop.s.factions.crown
        && !towerDrop.s._campaignSequence);
    await page.evaluate(()=>{void towerDrop.endTurn({skipConfirmation:true});});
    await patrolArrival('towerDrop','barracks');
    await page.waitForFunction(()=>towerDrop.gate.round===4&&towerDrop.s.currentCamp===towerDrop.s.factions.crown
        && !towerDrop.s._campaignSequence);
    assert.deepEqual(errors,[]);
    console.log('✓ Scheduled land reserves arrive inside the correct city footprint, below the three northern rows, in both phases');
    console.log('✓ Real reprisal layout: replacement tower escorts use actual transport passes and remain hidden until landing');
} finally {
    await browser?.close();
    await vite.close();
}
