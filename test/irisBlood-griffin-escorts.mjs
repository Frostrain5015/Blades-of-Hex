import assert from 'node:assert/strict';
import {createServer} from 'vite';
import { launchBrowser, skipGriffinPrologue } from './lib/helpers.mjs';

const vite=await createServer({mode:'iris14-review',cacheDir:'.tmp-iris/vite-griffin-escorts',
    server:{port:0,host:'127.0.0.1',hmr:false},logLevel:'error'});
await vite.listen();
let browser;
try {
    browser=await launchBrowser();
    const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
    page.setDefaultTimeout(60000);
    await page.addInitScript(()=>{
        const native=crypto.getRandomValues.bind(crypto);
        crypto.getRandomValues=a=>a instanceof Uint32Array&&a.length===1?a.fill(1):native(a);
    });
    await page.goto(vite.resolvedUrls.local[0]+'iris-blood?stage=iris-14',{waitUntil:'domcontentloaded'});
    await skipGriffinPrologue(page);
    await page.waitForFunction(()=>!document.querySelector('.iris-sequence-lock'));

    const initial=await page.evaluate(async()=>{
        const {gameState:s}=await import('/js/state.js');
        const {hexDistance}=await import('/rules/hex.js');
        const {canUnitOccupyTile}=await import('/rules/movement.js');
        const {GRIFFIN_FERRY_CELLS,griffinUnits}=await import('/campaign/content/irisBlood/griffinGateMap.js');
        const {createGriffinGarrison,nextTowerEscortStep}=await import('/campaign/content/irisBlood/griffinGarrison.js');
        const {on}=await import('/js/eventBus.js');
        const gl=await import('/js/gameLogic.js');
        const gate=s._griffinGate;
        const guard=s.factions.guard,crown=s.factions.crown;
        const units=()=>s.tiles.flatMap(t=>t.unit?[t.unit]:[]);
        const watch=tower=>units().filter(u=>String(u.id).startsWith('tower-escort-'+tower.id+'-'));
        const at=(q,r)=>s.tileMap.get(q+','+r);
        const campUnit=(u,camp)=>u?.camp===camp&&u.hp>0;
        const ferry=new Set([...GRIFFIN_FERRY_CELLS.map(t=>t.q+','+t.r),'-1,2','4,2']);
        const legal=(u,tower)=>u.camp===guard && hexDistance(u.tile,tower.tile)<=2
            && canUnitOccupyTile(u,u.tile,s) && !u.tile._campaignBridgeLinks && !u.tile._minePlanted
            && !u.tile.isPort && !ferry.has(u.tile.q+','+u.tile.r);
        const opened=gate.towers.map(tower=>[
            griffinUnits.filter(u=>u.camp==='guard'&&hexDistance({...u,s:-u.q-u.r},tower.tile)===1).length,
            watch(tower).length,watch(tower).every(u=>legal(u,tower))
        ]);
        const relocate=(unit,tile)=>{
            if(tile.unit||!canUnitOccupyTile(unit,tile,s))throw Error('Escort fixture blocked');
            unit.tile.unit=null;tile.unit=unit;unit.tile=tile;unit.movePath=null;
        };
        const tower=gate.towers.find(t=>watch(t).some(u=>u.type==='infantry'));
        const infantry=watch(tower).find(u=>u.type==='infantry');
        // Leave just the required Crown generals far enough away to avoid
        // the enemy-presence trigger; this escort must move to its idle post.
        for(const unit of units())if(campUnit(unit,crown)&&!['adrian','marcus'].includes(unit.id))unit.tile.unit=null;
        const generals=units().filter(u=>campUnit(u,crown));
        generals.forEach((u,i)=>relocate(u,[at(-9,0),at(-8,0)][i]));
        for(const city of [gate.sites.outwork,gate.sites.barracks])
            city.installation.airCommandReadyRound={bombing:999,strafe:999};
        infantry.isNewRecruit=false;
        infantry.canAct=true;
        const original=infantry.tile;
        const range=infantry.getEffectiveSpeed();
        let idlePost;
        // Use any real traversable approach several hexes away, not a
        // magic coordinate that breaks on the next authored map pass.
        for(const t of s.tiles) {
            if(t.unit||!canUnitOccupyTile(infantry,t,s)||hexDistance(t,tower.tile)<3||hexDistance(t,tower.tile)>4)continue;
            relocate(infantry,t);
            infantry.remainingMP=range;
            if(nextTowerEscortStep(s,infantry,tower)) {idlePost=t;break;}
        }
        if(!idlePost)throw Error('No legal escort approach');
        const moves=[],petraEntries=[];
        on('turn:started',({camp})=>{
            if(camp===s.factions.petra)petraEntries.push(tower.hp);
            if(camp!==crown)for(const unit of units())if(unit.camp===camp&&unit!==infantry)unit.canAct=false;
        });
        on('match:unitMoved',({unit,targetTile})=>{if(unit===infantry)moves.push(targetTile);});
        window.post={s,gl,gate,guard,tower,infantry,original,idlePost,moves,petraEntries,watch,units,hexDistance,legal,
            createGriffinGarrison};
        return {opened,emptyOfEnemy:generals.every(u=>hexDistance(u.tile,tower.tile)>3)};
    });
    assert.deepEqual(initial,{opened:[[0,2,true],[0,2,true]],emptyOfEnemy:true});
    await page.evaluate(async()=>{
        const {damageCampaignStructure,withCampaignCombatAction}=await import('/rules/campaignCombat.js');
        const {s,tower}=post;
        withCampaignCombatAction(s,'attack',()=>damageCampaignStructure(s,tower.tile,tower.hp,{sourceCampKey:'crown'}));
        void post.gl.endTurn({skipConfirmation:true});
    });
    await page.locator('.iris-theatre[data-cut="tower-restore-1"]').waitFor();
    assert.deepEqual(await page.evaluate(()=>[post.s.currentCamp.id,post.gate.round,post.petraEntries]),['guard',1,[0]]);
    for(const cut of ['tower-restore-1','tower-restore-2'])
        await page.locator('.iris-theatre[data-cut="'+cut+'"] .next').click();
    await page.waitForFunction(()=>post.gate.round===2&&post.s.currentCamp===post.s.factions.crown&&!post.s._campaignSequence);
    assert.deepEqual(await page.evaluate(()=>{
        const {gate,tower,infantry,idlePost,moves,watch,hexDistance}=post;
        return [gate.towerLayoutVersion===1,tower.hp===tower.maxHp,
            gate.towers.map(t=>watch(t).length),moves.length>0,
            hexDistance(infantry.tile,tower.tile)<hexDistance(idlePost,tower.tile)];
    }),[true,true,[2,2],true,true]);
    console.log('✓ real opening deploys twins on both empty sites; native Guard marches without enemy pressure, and a same-site repair does not spawn');

    const moved=await page.evaluate(async()=>{
        const {s,gate,guard,hexDistance,legal,units,createGriffinGarrison}=post;
        // Independent slot fixture on the real terrain: no nearby Guard
        // pieces, two fresh positions, then the same slots must redeploy.
        for(const u of units())if(u.camp===guard)u.tile.unit=null;
        const dry=gate.towerSites.filter(t=>t.phase==='outer'&&t.sector!=='river');
        // The scenario no longer deploys water towers; use a real
        // navigable water tile for the reusable mixed-domain machinery.
        const wet=s.tileMap.get('3,5');
        const start=dry.sort((a,b)=>b.q-a.q)[0],finish=dry.sort((a,b)=>a.q-b.q)[0];
        const tower={id:'test-relocation',siteId:start.id,sector:start.sector,tile:start.tile,hp:220};
        const mock={sites:gate.sites,boss:gate.boss,towers:[tower]};
        const garrison=createGriffinGarrison(s,mock);
        const created=garrison.reinforceFreshSites([tower],{present:false});
        const prior=units().filter(u=>String(u.id).startsWith('tower-escort-test-relocation-'));
        for(const u of prior)u.hp-=21;
        Object.assign(tower,{siteId:finish.id,tile:finish.tile});
        const transferred=garrison.reinforceFreshSites([tower],{present:false});
        const after=units().filter(u=>String(u.id).startsWith('tower-escort-test-relocation-'));
        const sameSlots=after.length===2&&after.every(u=>prior.includes(u)&&u.hp===u.maxHp-21&&legal(u,tower));
        const repeat=garrison.reinforceFreshSites([tower],{present:false});
        const water={id:'test-waterfront',sector:'river',tile:wet,hp:220};
        const emptyWater=garrison.reinforceFreshSites([water],{present:false});
        const ships=units().filter(u=>String(u.id).startsWith('tower-escort-test-waterfront-'));
        const shipsLegal=ships.length===2&&ships.every(u=>u.type==='destroyer'&&legal(u,water));
        // The bounded slot can change domain if there is no shoreline at
        // its new station; old hulls must vanish, not become a bonus fleet.
        const {isWaterTile}=await import('/rules/surfaces.js');
        const inland=dry.find(candidate=>!s.tiles.some(t=>isWaterTile(t)&&hexDistance(t,candidate.tile)<=2));
        if(!inland)throw Error('No inland berth fallback fixture');
        for(const u of after)u.tile.unit=null;
        for(const u of ships)u.hp=Math.ceil(u.maxHp/2);
        Object.assign(water,{sector:inland.sector,tile:inland.tile});
        const converted=garrison.reinforceFreshSites([water],{present:false});
        const land=units().filter(u=>String(u.id).startsWith('tower-escort-test-waterfront-'));
        return [created,transferred,sameSlots,repeat,emptyWater,shipsLegal,
            hexDistance(start.tile,finish.tile)>1,converted,land.length===2
                &&land.every(u=>u.type==='infantry'&&legal(u,water)
                    &&Math.abs(u.hp/u.maxHp-.5)<.02)
                &&ships.every(u=>u.tile.unit!==u)];
    });
    assert.deepEqual(moved,[2,2,true,0,2,true,true,2,true]);
    console.log('✓ empty replacement stations reuse two living detachments without free healing or duplicate spawns');
} finally {
    await browser?.close();
    await vite.close();
}
