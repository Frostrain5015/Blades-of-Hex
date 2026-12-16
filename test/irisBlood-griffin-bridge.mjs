import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {launchBrowser} from './lib/helpers.mjs';

const vite=await createServer({mode:'iris14-review',cacheDir:'.tmp-iris/vite-griffin-bridge',
    server:{host:'127.0.0.1',port:0,hmr:false},logLevel:'error'});
await vite.listen();
let browser;
try {
    browser=await launchBrowser();
    const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
    page.setDefaultTimeout(60000);
    const errors=[];
    page.on('pageerror',error=>{errors.push(error.message);console.error(error);});
    const url=vite.resolvedUrls.local[0]+'iris-blood?stage=';
    async function enter14() {
        await page.goto(url+'iris-14',{waitUntil:'domcontentloaded'});
        await page.locator('.iris-theatre[data-scene="griffin-gate"] .skip').click();
        await page.waitForFunction(()=>!document.querySelector('.iris-sequence-lock'));
    }
    await enter14();
    const layout=await page.evaluate(async()=>{
        const {gameState:s}=await import('/js/state.js');
        const gl=await import('/js/gameLogic.js');
        const {getBoardCamera}=await import('/js/boardCamera.js');
        const {getTileSurface,isCampaignBridgeDeckTile,isLandTravelTile,isWaterTile,SURFACE_KIND}=await import('/rules/surfaces.js');
        const {canUnitAssaultOccupiedTile,canUnitOccupyTile,resolveMovementStep}=await import('/rules/movement.js');
        const {HEX_NEIGHBORS}=await import('/rules/hex.js');
        const {getAntiAirReduction,FLAK_SELF_REDUCTION}=await import('/rules/antiAir.js');
        const {getCrossDomainDamageBonus}=await import('/rules/naval.js');
        const {GRIFFIN_MINES}=await import('/campaign/content/irisBlood/griffinGateMap.js');
        const at=(q,r)=>s.tileMap.get(q+','+r);
        const [west,first,second,east]=s._griffinGate.bridge;
        const step=(unit,from,to)=>resolveMovementStep(unit,from,to,s);
        const mine=at(2,-1),otherMine=at(2,2);
        const find=id=>s.tiles.find(t=>t.unit?.id===id)?.unit;
        const infantry=find('crown-center-screen'),ship=find('crown-river-cruiser');
        const deckDefender=find('guard-gate-screen');
        const stage=s._griffinGate;
        // Fixture is after capture. Do not schedule the story reprisals: this
        // test exercises walking/sailing across the same real cells and mines.
        stage.outerBroken=true;
        gl.updateDistrictColor(stage.sites.outwork,s.factions.crown);
        for(const tile of s.tiles)if(tile.unit?.camp===s.factions.guard&&tile.unit!==stage.boss)tile.unit=null;
        function relocate(unit,tile) {
            if(tile.unit&&tile.unit!==unit)throw Error('Bridge fixture blocked');
            unit.tile.unit=null;tile.unit=unit;unit.tile=tile;
        }
        relocate(infantry,west);
        const camera=getBoardCamera(s);
        const point=tile=>{
            const pos=camera.project(tile.x,tile.y),rect=document.getElementById('gameCanvas').getBoundingClientRect();
            return [rect.left+pos.x*rect.width/1000,rect.top+pos.y*rect.height/750];
        };
        function dryReachable(removeDeck) {
            const seen=new Set([west]);
            for(const tile of seen)for(const [dq,dr] of HEX_NEIGHBORS) {
                const next=at(tile.q+dq,tile.r+dr);
                if(!next||seen.has(next)||!isLandTravelTile(next)||removeDeck&&isCampaignBridgeDeckTile(next))continue;
                if(step(infantry,tile,next).allowed)seen.add(next);
            }
            return seen.has(east);
        }
        const riverTower=stage.towers.find(t=>t.hp>0&&isWaterTile(t.tile));
        const dry=step(infantry,west,first);
        const secondDry=step(infantry,first,second);
        const under=step(ship,at(2,1),second);
        const across=step(ship,second,mine);
        window.cross={s,gl,west,first,second,east,at,infantry,ship,mine,otherMine,deckDefender,relocate,point,isCampaignBridgeDeckTile};
        return {
            deck:[first,second].every(t=>isCampaignBridgeDeckTile(t)&&isWaterTile(t)&&isLandTravelTile(t)
                && canUnitOccupyTile(infantry,t,s)&&canUnitOccupyTile(ship,t,s)),
            dry:dry.allowed&&secondDry.allowed&&!dry.embarking&&!secondDry.drainRemaining,
            onlyDryWay:!(s._campaignBlockedEdges?.size)&&dryReachable(false)&&!dryReachable(true),
            newShallows:[first,second].every(t=>getTileSurface(t)===SURFACE_KIND.SHALLOW_WATER),
            side:!step(infantry,first,at(1,-1)).allowed&&!step(infantry,at(3,-1),second).allowed
                &&!canUnitAssaultOccupiedTile({type:'infantry',tile:second},at(3,-1),s),
            flak:!!riverTower && getAntiAirReduction(riverTower.tile,s.factions.crown,s.tileMap,{state:s})>=FLAK_SELF_REDUCTION,
            wet:under.allowed&&across.allowed&&!under.embarking&&!across.disembarking,
            wetReasons:[under.reason,across.reason],
            landDef:getCrossDomainDamageBonus(ship,{type:'infantry',tile:first})===getCrossDomainDamageBonus(ship,{type:'infantry',tile:west})
                &&getCrossDomainDamageBonus({type:'shoreBattery'},{type:'infantry',tile:first})
                    ===getCrossDomainDamageBonus({type:'shoreBattery'},{type:'infantry',tile:west}),
            mines:GRIFFIN_MINES.map(({q,r})=>[at(q,r)._mineType,at(q,r)._mineCampKey,at(q,r)._minePlanted])
        };
    });
    assert.deepEqual(layout,{deck:true,dry:true,onlyDryWay:true,newShallows:true,side:true,flak:true,wet:true,wetReasons:[null,null],landDef:true,
        mines:[['water','guard',true],['water','guard',true]]});
    // Real player pointer movement onto a deck hex must preserve the unit's
    // land state and action points, not merely the pathfinding preview.
    await page.mouse.click(...await page.evaluate(()=>cross.point(cross.west)));
    await page.waitForFunction(()=>cross.s.selectedUnit===cross.infantry&&cross.s.movableTiles.includes(cross.first));
    await page.mouse.click(...await page.evaluate(()=>cross.point(cross.first)));
    await page.waitForFunction(()=>cross.infantry.tile===cross.first);
    assert.deepEqual(await page.evaluate(()=>{
        const {infantry,gl,east}=cross;
        return [infantry.isEmbarked,!!infantry._transportTransitionedThisTurn,
            infantry.remainingMP>0,gl.getMovableTiles(infantry).includes(east)];
    }),[false,false,true,true]);

    const motion=await page.evaluate(()=>{
        const {infantry,ship,gl,at,second,east,mine,otherMine,relocate}=cross;
        gl.moveUnit(infantry,east);
        const ground=infantry.tile===east&&!infantry.isEmbarked&&!infantry._transportTransitionedThisTurn;
        relocate(ship,at(2,1));
        const sailing=gl.getMovableTiles(ship);
        const under=sailing.includes(second)&&sailing.includes(mine);
        if(!under)throw Error('Mine not reachable through the navigable branch');
        const hp=ship.hp;
        gl.moveUnit(ship,mine);
        const path=ship.movePath?.some(p=>p.q===second.q&&p.r===second.r);
        const sailed=ship.tile===mine&&path;
        return {ground,under,sailed,mineHits:ship.hp<hp&&!mine._minePlanted,
            otherIntact:otherMine._minePlanted};
    });
    assert.deepEqual(motion,{ground:true,under:true,sailed:true,mineHits:true,otherIntact:true});
    assert.ok(await page.evaluate(()=>{
        const {s,gl,first,deckDefender,relocate}=cross;
        relocate(deckDefender,first);
        const hp=deckDefender.hp;
        return gl.executeAirCommand('bombing',s._griffinGate.sites.outwork,first)
            && deckDefender.hp<hp && !deckDefender.isEmbarked;
    }),'airfield bombing should hit a deck occupant without treating it as embarked');
    console.log('✓ actual ground orders use the dry deck, native ships sail below, the water mine detonates, and bombing still hits deck troops');

    assert.deepEqual(await page.evaluate(async()=>{
        const {stopCampaignRuntime}=await import('/js/campaignController.js');
        stopCampaignRuntime();
        return [cross.isCampaignBridgeDeckTile(cross.first),cross.isCampaignBridgeDeckTile(cross.second),!!cross.s._griffinGate];
    }),[false,false,false]);
    await page.goto(url+'iris-16',{waitUntil:'domcontentloaded'});
    await page.evaluate(async()=>{window.otherState=(await import('/js/state.js')).gameState;});
    await page.waitForFunction(()=>otherState.scenarioId==='iris-16'&&otherState.tiles.length>150);
    assert.ok(await page.evaluate(()=>otherState.tiles.every(t=>!t._campaignBridgeLinks)));
    await enter14();
    assert.equal(await page.evaluate(async()=>{
        const {gameState:s}=await import('/js/state.js');
        return s.tiles.filter(t=>t._campaignBridgeLinks).length;
    }),2);
    assert.deepEqual(errors,[]);
    console.log('✓ bridge opt-in clears when leaving Stage 14, does not leak into Stage 16, and reapplies on re-entry');
} finally {
    await browser?.close();
    await vite.close();
}