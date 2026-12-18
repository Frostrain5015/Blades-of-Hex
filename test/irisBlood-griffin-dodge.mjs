import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { launchBrowser, skipGriffinPrologue } from './lib/helpers.mjs';

const vite=await createServer({mode:'iris14-review',cacheDir:'.tmp-iris/vite-griffin-ward-block',
    server:{port:0,host:'127.0.0.1',hmr:false},logLevel:'error'});
await vite.listen();
let browser;
try {
    browser=await launchBrowser();
    const page=await browser.newPage({viewport:{width:1440,height:880},reducedMotion:'reduce'});
    page.setDefaultTimeout(90000);
    const errors=[];
    page.on('pageerror',error=>{errors.push(error.message);console.error(error.message);});
    await page.goto(vite.resolvedUrls.local[0]+'iris-blood?stage=iris-14',{waitUntil:'domcontentloaded'});
    await skipGriffinPrologue(page);
    await page.evaluate(async()=>{window.s=(await import('/js/state.js')).gameState;});
    await page.waitForFunction(()=>s._griffinGate?.closed&&!s._campaignSequence&&!s._campaignInputLock);
    await page.locator('#boardAirViewToggle').click({timeout:8000});
    await page.waitForFunction(()=>s.airViewActive);
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    await page.screenshot({path:'.tmp-iris/griffin-ward-air-view.png'});
    await page.locator('#boardAirViewToggle').click();
    const result=await page.evaluate(async()=>{
        const gl=await import('/js/gameLogic.js');
        const fx=await import('/js/effects.js');
        const {on}=await import('/js/eventBus.js');
        const {hexDistance}=await import('/rules/hex.js');
        const {canUnitOccupyTile}=await import('/rules/movement.js');
        const {damageCityPool,getCityPoolTile}=await import('/rules/citySiege.js');
        const {campaignBlocksAttack,campaignProtected,withCampaignCombatAction,damageCampaignStructure}=await import('/rules/campaignCombat.js');
        const {canTargetWithSingleAirCommand,getAirCommandRange}=await import('/rules/airCommands.js');
        const {resolveTargetingPreview,isResolvedTargetingCandidate}=await import('/rules/targeting.js');
        const gate=s._griffinGate, outer=gate.sites.outwork, barracks=gate.sites.barracks;
        const check=(ok,label)=>{if(!ok)throw Error(label);};
        const find=id=>s.tiles.find(t=>t.unit?.id===id)?.unit;
        const visibleDodge=[],shieldCues=[],shieldEvents=[];
        const blocks=()=>s._pendingFloatTexts.filter(f=>f.wardBlock);
        on('fx:dodge',e=>visibleDodge.push(e));
        on('fx:shieldBlock',e=>shieldEvents.push(e));
        on('audio:play',e=>{if(e.soundName==='shield')shieldCues.push(performance.now());});
        function position(attacker,tile,{outside=null,atRange=0}={}) {
            const start=s.tiles.find(t=>!t.unit&&t!==tile&&canUnitOccupyTile(attacker,t,s)
                && (!outside||getCityPoolTile(t,s.tileMap)!==outside)
                && (!atRange||hexDistance(t,tile)===atRange)
                && gl.getAttackableTilesFrom(attacker,t).includes(tile));
            check(start,'no lawful fixture hex for '+attacker.id);
            attacker.tile.unit=null;start.unit=attacker;attacker.tile=start;
            return start;
        }
        const defender=find('guard-gate-screen'), gun=find('crown-center-gun');
        const city=s.tiles.find(t=>!t.unit&&getCityPoolTile(t,s.tileMap)===outer);
        const militia=find('crown-center-screen');
        const guardHp=defender.hp,cityHp=outer.hp;
        const shotFrom=position(gun,defender.tile,{outside:outer,atRange:2});
        const meleeFrom=position(militia,city,{atRange:1});
        const rng=s.rng.getState();
        check(campaignBlocksAttack(s,defender.tile,defender)&&campaignBlocksAttack(s,city),'expected active ward');
        check(gl.getAttackableTiles(gun).includes(defender.tile)&&gl.getAttackableTiles(militia).includes(city),'ward hid lawful target');
        gl.attackUnit(gun,defender);
        const cityOrder=gl.attackCityTile(militia,city);
        const struck=blocks();
        check(struck.length===2,'missing native block result(s)');
        check(struck.every(f=>f.text==='格挡' && f.shieldImpact && !f.sign && !f.dodgeMotion),'ward mixed with a dodge or numeric feedback');
        check(struck[0].delayMs>35&&struck[0].x===defender.tile.x,'unit block not synced to cannon');
        check(struck[1].x===city.x&&struck[1].y===city.y&&struck[1].delayMs>0,'empty hex needs a block without a fake unit');
        check(s.rng.getState()===rng,'ward consumed normal damage/dodge RNG');
        check(fx.projectiles.some(p=>p.fromX===shotFrom.x&&p.toX===defender.tile.x&&p.toY===defender.tile.y),'no cannon launch');
        check(fx.charges.some(c=>c.unitId===militia.id),'no melee charge');
        check(cityOrder&&!gun.canAct&&!militia.canAct,'attempt did not consume action');
        check(militia.tile===meleeFrom&&!city.unit&&defender.hp===guardHp&&outer.hp===cityHp,'ward allowed damage or move');
        check(!s.logHistory.some(m=>m.includes('闪避'))&&visibleDodge.length===0,'ward presented as a dodge');

        const launch=s.tiles.find(t=>!t.unit&&!t._campaignReservedForTower&&!t.isCity&&!t.isUrban
            && canUnitOccupyTile('infantry',t,s)&&hexDistance(t,city)<=getAirCommandRange(t)
            && hexDistance(t,defender.tile)<=getAirCommandRange(t));
        check(launch,'no legal air fixture');
        Object.assign(launch,{isCity:true,camp:s.factions.crown,hp:250,maxHp:250,
            installation:{type:'airfield',status:'ready',airCommandReadyRound:{}}});
        s.playerGold.crown=100;
        check(canTargetWithSingleAirCommand(city,s.factions.crown,s),'ward air target blocked');
        check(gl.executeAirCommand('strafe',launch,city)&&s.playerGold.crown<100,'ward airforce did not spend cost');
        check(blocks().length===3&&blocks()[2].delayMs>0&&blocks()[2].x===city.x,'airforce did not report a ward block');
        check(outer.hp===cityHp&&!city.unit,'ward city affected by airstrike');
        check(defender.morale>0 && !isResolvedTargetingCandidate(
            resolveTargetingPreview(s,{cardId:'imprison',targeting:'enemyUnit'}),defender.tile),'direct control selected warded guard');
        defender.applyDamage(999,{source:'true',attacker:gun});
        defender.applyDamage(999);
        defender.destroy(); // Source-less scripts must not bypass an active ward.
        damageCityPool(city,999,s.tileMap);
        check(defender.hp===guardHp&&defender.tile.unit===defender&&outer.hp===cityHp,'direct damage or destruction bypassed ward');
        window.wardAudit={fx,gl,gate,barracks,defender,city,gun,shieldCues,shieldEvents,launch,outer,cityHp,
            guardHp,visibleDodge,blocks,demolish:()=>withCampaignCombatAction(s,'attack',()=>{
                for(const t of gate.towers) damageCampaignStructure(s,t.tile,999,{attacker:gun});
            })};
        return blocks().length;
    });
    assert.equal(result,5);
    await page.waitForFunction(()=>{
        const a=wardAudit;
        return a.fx.iconEffects.some(fx=>fx.kind==='shield'&&fx.glyph==='🛡'&&fx.x===a.city.x&&fx.y<a.city.y)
            && s.shieldTexts.some(t=>t.text==='格挡'&&t.x===a.city.x&&t.y===a.city.y);
    });
    await page.waitForFunction(()=>wardAudit.shieldCues.length>0 && wardAudit.shieldEvents.length>0);
    const probe=await page.evaluate(async()=>{
        const {gl,defender,guardHp,visibleDodge,blocks,launch,outer,cityHp,barracks}=wardAudit;
        const {resolveAirViewState}=await import('/rules/airView.js');
        const {resolveAntiAirCoverage}=await import('/rules/antiAir.js');
        const {resolveTargetingPreview}=await import('/rules/targeting.js');
        const {TACTICAL_CARD_CONFIG}=await import('/rules/cards.js');
        const {getCityPoolTile}=await import('/rules/citySiege.js');
        const me=s.factions.crown;
        const covered=s.tiles.filter(t=>[outer,barracks].includes(getCityPoolTile(t,s.tileMap)));
        const view=resolveAirViewState(s,me),guardView=resolveAirViewState(s,s.factions.guard);
        const preview=resolveTargetingPreview(s,{cardId:'air_command_bombing',targeting:'anyTileGlobal',
            launcherQ:launch.q,launcherR:launch.r},{myCamp:me,hoveredTile:defender.tile});
        for(const t of covered) {
            const key=t.q+','+t.r;
            const aa=resolveAntiAirCoverage(t,me,s.tileMap,{state:s,includeSources:true});
            if(aa.reduction!==1 || aa.sources[0]?.kind!=='ward'
                || !view.hostileCells.some(c=>c.tile===t&&c.level===2&&c.reduction===1)
                || !guardView.friendlyCells.some(c=>c.tile===t&&c.level===2&&c.reduction===1)
                || preview.air?.aaLayersByTileKey.get(key)!==2) throw Error('missing ward air coverage: '+key);
        }
        const {campaignProtected}=await import('/rules/campaignCombat.js');
        const visitor=wardAudit.gun;
        const occupied=covered.find(t=>!t.unit);
        const origin=visitor.tile;
        origin.unit=null;
        occupied.unit=visitor;
        visitor.tile=occupied;
        const hpBefore=visitor.hp;
        if (campaignProtected(s,occupied,visitor)
            || resolveAntiAirCoverage(occupied,s.factions.guard,s.tileMap,{state:s}).reduction===1)
            throw Error('ward protected an intruder');
        visitor.applyDamage(5,{source:'true',sourceCampKey:'guard'});
        if(visitor.hp!==hpBefore-5) throw Error('ward absorbed damage for a Crown intruder');
        visitor.tile=origin;origin.unit=visitor;occupied.unit=null;
        const airspace=resolveAntiAirCoverage(occupied,me,s.tileMap,{state:s,includeSources:true,airspace:true});
        if(airspace.sources.some(src=>src.kind==='ward')) throw Error('extra warded airdrop penalty');
        const guardCity=outer;
        const pre=TACTICAL_CARD_CONFIG.orbitalStrike.execute(guardCity,s,{getMyCamp:()=>me});
        if (pre.results.length || outer.hp!==cityHp) throw Error('orbital damage preview bypass');
        if (gl.estimateAirCommandDamage('bombing',launch,defender,1,s.tileMap)!==0) throw Error('incorrect estimate');
        const used=gl.executeAirCommand('bombing',launch,defender.tile);
        if (!used || defender.hp!==guardHp || outer.hp!==cityHp || defender.fireSea) throw Error('bombing bypass');
        s.playerHands.crown=['lightning','poison'];
        s.playerUsesThisTurn.crown=0;
        const count=blocks().length;
        gl.executeTacticalCard('lightning',defender.tile);
        gl.executeTacticalCard('poison',defender.tile);
        if(s.playerHands.crown.length || blocks().length!==count+2 || defender._poison || visibleDodge.length)
            throw Error('warded attack cards: did not consume/block');
        defender._poison={remainingTicks:2,lastResolvedTurnCounter:null,sourceCampKey:me.id};
        const spread=gl.resolvePoisonAtTurnStart(defender.camp);
        if(spread.infected || defender.hp!==guardHp || defender._poison.remainingTicks!==1)
            throw Error('pre-existing poison crossed ward');
        defender._poison=null;
        return [covered.length,guardCity.hp,visibleDodge.length,gl.BURN_MS];
    });
    assert.equal(probe[0],28);
    assert.equal(probe[1],600);
    await page.waitForTimeout(probe[3]+200);
    assert.ok(await page.evaluate(()=>wardAudit.defender.hp===wardAudit.guardHp && !wardAudit.defender._poison
        && wardAudit.outer.hp===wardAudit.cityHp && wardAudit.shieldCues.length>=2));
    await page.evaluate(()=>wardAudit.demolish());
    await page.locator('.iris-theatre[data-cut="wounded"]').waitFor();
    for(let n=0;n<4;n++)await page.locator('.iris-theatre[data-scene="battle"] .next').click();
    await page.waitForFunction(()=>!s._campaignSequence&&!s._campaignInputLock);
    const open=await page.evaluate(async()=>{
        const {campaignProtected}=await import('/rules/campaignCombat.js');
        const {gl,gate,gun,defender,guardHp,barracks,visibleDodge,blocks,outer}=wardAudit;
        const {resolveAirViewState}=await import('/rules/airView.js');
        const view=resolveAirViewState(s,s.factions.crown);
        if(view.hostileCells.some(c=>c.tile===outer&&c.reduction===1)
            || !view.hostileCells.some(c=>c.tile===barracks&&c.reduction===1)
            || view.hostileCells.filter(c=>c.reduction===1).length!==7)throw Error('stale split ward in air view');
        gun.canAct=true;
        const count=blocks().length;
        gl.attackUnit(gun,defender);
        return [gate.closed,campaignProtected(s,barracks),defender.hp<guardHp,blocks().length===count,visibleDodge.length];
    });
    assert.deepEqual(open,[false,true,true,true,0]);
    assert.deepEqual(errors,[]);
    console.log('✓ infinite ward blocks with a shield cue: melee, artillery, strafe, bombing, lightning, poison/ticks, orbital, two air-view wards (28→7), no Crown immunity; actual damage after breach');
} finally {
    await browser?.close();
    await vite.close();
}
