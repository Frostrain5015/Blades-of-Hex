import assert from 'node:assert/strict';
import {createServer} from 'vite';
import { launchBrowser, skipGriffinPrologue } from './lib/helpers.mjs';

const northernRaid=['griffin-north-raid','griffin-north-raid-center','griffin-north-raid-flank'];
const vite=await createServer({mode:'iris14-review',cacheDir:'.tmp-iris/vite-griffin-guards',
    server:{port:0,host:'127.0.0.1',hmr:false},logLevel:'error'});
await vite.listen();
let browser;
try {
    browser=await launchBrowser();
    const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
    page.setDefaultTimeout(45000);
    const errors=[];
    page.on('pageerror',error=>{errors.push(error.message);console.error(error);});
    async function enter() {
        await page.goto(vite.resolvedUrls.local[0]+'iris-blood?stage=iris-14',{waitUntil:'domcontentloaded'});
        await skipGriffinPrologue(page);
        await page.waitForFunction(()=>!document.querySelector('.iris-sequence-lock'));
    }
    // Keep the ferry open and take the ships out of range. Cato should
    // decline the crossing, cover a threatened ford, then return home.
    await enter();
    await page.evaluate(async()=>{
        const {gameState:s}=await import('/js/state.js');
        const gl=await import('/js/gameLogic.js');
        const {on}=await import('/js/eventBus.js');
        const {isLandTile}=await import('/rules/surfaces.js');
        const gate=s._griffinGate,home=gate.sites.market,cato=home.unit;
        const ship=s.tileMap.get('4,5').unit;
        const {resolveAntiAirCoverage}=await import('/rules/antiAir.js');
        window.marketCover={home,cato,
            airCover:()=>resolveAntiAirCoverage(home,s.factions.guard,s.tileMap,{state:s,includeSources:true})};
        function place(unit,key) {
            const tile=s.tileMap.get(key);
            if(!unit || !tile || tile.unit)throw Error('South bank fixture: '+key);
            unit.tile.unit=null;unit.tile=tile;tile.unit=unit;
        }
        place(ship,'6,5');
        place(s.tileMap.get('1,5').unit,'-4,5');
        const paths=[],hits=[];
        for(const city of [gate.sites.outwork,gate.sites.barracks])
            city.installation.airCommandReadyRound={bombing:999,strafe:999};
        on('turn:started',({camp})=>{
            if(camp===s.factions.crown)return;
            for(const {unit} of s.tiles)if(unit?.camp===camp && unit!==cato)unit.canAct=false;
            if(camp===s.factions.petra && gate.round===1)
                window.bank.ferryOpen=gl.getMovableTiles(cato).includes(s.tileMap.get('3,4'));
        });
        on('match:unitMoved',({unit,targetTile})=>{
            if(unit===cato)paths.push(!unit.isEmbarked && isLandTile(targetTile) && targetTile.r>=home.r
                && unit.movePath.every(({q,r})=>r>=home.r && isLandTile(s.tileMap.get(q+','+r))));
        });
        on('match:combatResolved',e=>{if(e.attackerId==='cato' && e.damage>0)hits.push(e.defenderId);});
        window.bank={s,gate,home,cato,ship,place,paths,hits};
    });
    async function pass(nextRound) {
        await page.locator('#endTurnBtn').click();
        await page.locator('#confirmYes').click();
        await page.waitForFunction(n=>bank.gate.round===n && bank.s.currentCamp===bank.s.factions.crown
            && !bank.s._campaignSequence,nextRound);
    }
    assert.deepEqual(await page.evaluate(()=>{
        const {home,cato,airCover}=marketCover;
        const aa=airCover().sources.find(source=>source.unitId===cato.id);
        return [home.fieldFortification?.type,cato._rank,cato.specializationKey,aa?.radius,aa?.reduction];
    }),['trench',4,'antiAirArtillery',2,.5]);
    await pass(2);
    assert.deepEqual(await page.evaluate(()=>[bank.ferryOpen,bank.home.unit?.id,bank.paths,bank.hits]),[true,'cato',[],[]]);
    await page.evaluate(()=>bank.place(bank.ship,'0,4'));
    await pass(3);
    assert.deepEqual(await page.evaluate(()=>[bank.paths,bank.hits]),[[true],['guard-river-cruiser']]);
    await page.evaluate(()=>bank.place(bank.ship,'6,5'));
    await pass(4);
    assert.deepEqual(await page.evaluate(()=>[bank.home.unit?.id,bank.paths]),['cato',[true,true]]);
    console.log('✓ Cato declines an open ferry, shifts on dry land to cover the ford and returns to the market');

    await enter();
    // Run the real opening from the player's review route, without Crown
    // movement or staged troops. Port access must not maroon the allied column.
    const opening=await page.evaluate(async()=>{
        const {gameState:s}=await import('/js/state.js');
        const gl=await import('/js/gameLogic.js');
        const {on}=await import('/js/eventBus.js');
        const {UNIT_CONFIG}=await import('/rules/units.js');
        const {getTileSurface,isLandTravelTile,SURFACE_KIND}=await import('/rules/surfaces.js');
        const {GRIFFIN_FERRY_CELLS}=await import('/campaign/content/irisBlood/griffinGateMap.js');
        const gate=s._griffinGate,city=gate.sites.outwork;
        const moves=[],fired=[],bought=[],misses=[];
        const ferryCells=GRIFFIN_FERRY_CELLS.map(({q,r})=>q+','+r);
        const northBank=Math.min(...GRIFFIN_FERRY_CELLS.map(({r})=>r));
        const hasNonFerryShallows=s.tiles.some(t=>getTileSurface(t)===SURFACE_KIND.SHALLOW_WATER && !t.isPort
            && !ferryCells.includes(t.q+','+t.r));
        const find=id=>s.tiles.find(t=>t.unit?.id===id)?.unit;
        let before;
        on('turn:started',({camp})=>{if(camp===s.factions.guard)before=s.playerGold.guard;});
        on('match:unitRecruited',({unit})=>{
            bought.push({id:unit.id,round:gate.round,legal:unit.camp===s.factions.guard
                && unit.tile===gate.sites.barracks && unit.isNewRecruit && before-s.playerGold.guard===UNIT_CONFIG[unit.type].cost});
        });
        on('match:unitMoved',({unit,targetTile,fromR})=>moves.push({
            r:gate.round,id:unit.id,fromR,toR:targetTile.r,wet:unit.isEmbarked,
            water:(unit.movePath||[]).map(({q,r})=>q+','+r).filter(key=>!isLandTravelTile(s.tileMap.get(key)))
        }));
        on('match:combatResolved',e=>{
            if(e.attackerCamp===s.factions.petra && e.damage>0)fired.push(e.attackerId);
        });
        on('fx:dodge',e=>{if(s.currentCamp===s.factions.petra)misses.push(e.unitId);});
        const boards=id=>moves.find(move=>move.id===id&&move.wet&&move.fromR>=5&&move.toR===4);
        const landed=()=>{
            const screen=boards('petra-mill-screen');
            return !!screen&&moves.some(({r,id,toR,wet})=>id===screen.id
                && r>screen.r&&r<=screen.r+2&&toR<northBank&&!wet);
        };
        await gl.endTurn({skipConfirmation:true});
        await gl.endTurn({skipConfirmation:true});
        if(!landed()||!boards('petra-market-lancers'))await gl.endTurn({skipConfirmation:true});
        window.column={s,gate,city,gl,find,misses,bought,openingHires:bought.length};
        const allFordOnly=moves.filter(({id})=>id==='cato'||String(id).startsWith('petra-'))
            .every(({water})=>water.every(key=>ferryCells.includes(key)));
        return {
            bought:bought.slice(0,2).map(b=>[b.round,b.legal]),cleared:bought[0]?.id!==bought[1]?.id
                &&moves.some(({r,id})=>r===2&&id===bought[0]?.id),
            screen:landed()&&new Set(moves.filter(m=>m.id==='petra-mill-screen')
                .flatMap(m=>m.water)).size>=2,
            horse:!!boards('petra-market-lancers'),fords:hasNonFerryShallows&&allFordOnly,
            catoFired:fired.includes('cato'),
            catoDry:moves.filter(m=>m.id==='cato').every(m=>m.toR>=5&&!m.wet&&!m.water.length),misses
        };
    });
    assert.deepEqual(opening,{bought:[[1,true],[2,true]],cleared:true,
        screen:true,horse:true,fords:true,catoFired:true,catoDry:true,misses:[]});
    console.log('✓ two native paid hires; Petra crosses at the short ferries while Cato fires from the south bank');

    // Leave Cato a clear shot at the covered southern garrison. The AI
    // should withhold fire, then use the very same shot once the ward falls.
    const protectedTargets=await page.evaluate(async()=>{
        const {s,gate,city,gl,find}=column;
        // Isolate ground targeting and raids from ordinary airport support.
        for(const city of [gate.sites.outwork,gate.sites.barracks]) {
            city.installation.airCommandReadyRound={bombing:999,strafe:999};
        }
        const {on}=await import('/js/eventBus.js');
        const {campaignProtected}=await import('/rules/campaignCombat.js');
        const {getCityPoolTile}=await import('/rules/citySiege.js');
        const {isLandTile}=await import('/rules/surfaces.js');
        const cato=find('cato');
        for(const t of s.tiles)if(t.unit?.camp===s.factions.guard&&!campaignProtected(s,t,t.unit))t.unit=null;
        // The riverbank moved: use a true dry firing hex outside the gate,
        // rather than teleporting the artillery into the widened river.
        const at=s.tiles.find(tile=>!tile.unit&&!tile.isUrban&&isLandTile(tile)
            && !tile._campaignReservedForTower && gl.getAttackableTilesFrom(cato,tile)
                .some(hit=>hit.unit?.camp===s.factions.guard && getCityPoolTile(hit,s.tileMap)===city
                    && campaignProtected(s,hit,hit.unit)));
        if(!at)throw Error('No legal dry siege fixture');
        cato.tile.unit=null;cato.tile=at;at.unit=cato;
        cato._campaignCanMove=false;
        on('turn:started',({camp})=>{
            if(camp===s.factions.crown)return;
            for(const {unit} of s.tiles)if(unit?.camp===camp && unit!==cato)unit.canAct=false;
        });
        const targets=gl.getAttackableTiles(cato);
        await gl.endTurn({skipConfirmation:true});
        return [targets.some(t=>t.unit && campaignProtected(s,t,t.unit)),column.misses,city.hp,column.bought.length===column.openingHires];
    });
    assert.deepEqual(protectedTargets,[true,[],600,true]);
    await page.evaluate(async()=>{
        const {withCampaignCombatAction,damageCampaignStructure}=await import('/rules/campaignCombat.js');
        const {s,gate,find}=column;
        withCampaignCombatAction(s,'attack',()=>{
            for(const t of gate.towers)damageCampaignStructure(s,t.tile,999,{attacker:find('marcus')});
        });
    });
    await page.locator('.iris-theatre[data-cut="wounded"]').waitFor();
    for(let n=0;n<4;n++)await page.locator('.iris-theatre[data-scene="battle"] .next').click();
    await page.waitForFunction(()=>!column.s._campaignSequence);
    assert.deepEqual(await page.evaluate(async()=>{
        await column.gl.endTurn({skipConfirmation:true});
        return [column.city.hp<600,column.misses,column.city.camp.id];
    }),[true,[],'guard']);
    console.log('✓ Petra withholds fire against shielded troops and walls, then bombards the exposed gate');

    await enter();

    const initial=await page.evaluate(async()=>{
        const {gameState:s}=await import('/js/state.js');
        const gl=await import('/js/gameLogic.js');
        const {on}=await import('/js/eventBus.js');
        const {getCityPoolTile}=await import('/rules/citySiege.js');
        const {hexDistance}=await import('/rules/hex.js');
        const {getTileSurface,isLandTravelTile,isWaterTile,SURFACE_KIND}=await import('/rules/surfaces.js');
        const {GRIFFIN_FERRY_CELLS,GRIFFIN_RAIDS}=await import('/campaign/content/irisBlood/griffinGateMap.js');
        const gate=s._griffinGate;
        // Isolate ground targeting and raids from ordinary airport support.
        for(const city of [gate.sites.outwork,gate.sites.barracks]) {
            city.installation.airCommandReadyRound={bombing:999,strafe:999};
        }
        const units=()=>s.tiles.flatMap(t=>t.unit?[t.unit]:[]);
        const find=id=>units().find(u=>u.id===id);
        const at=(q,r)=>s.tileMap.get(q+','+r);
        function stage(id,q,r) {
            const u=find(id),tile=at(q,r);
            if(!u || !tile || tile.unit)throw Error('Fixture collision: '+id+' at '+[q,r]);
            u.tile.unit=null;u.tile=tile;tile.unit=u;
        }
        // Native ship orders must close to firing range of a land target,
        // even with hostile ships well away from the estuary.
        stage('crown-river-cruiser',-10,3);
        stage('crown-river-destroyer',-9,3);
        stage('guard-river-cruiser',6,5);
        const cruiser=find('guard-river-cruiser'),victim=find('cato');
        const upstream=find('guard-upstream-battery'),patrol=find('crown-estuary-cover');
        const channel=s.tiles.find(t=>getTileSurface(t)===SURFACE_KIND.SHALLOW_WATER
            && !t.isPort&&!t._minePlanted&&!t._campaignReservedForTower&&!t.unit
            && !isLandTravelTile(t)&&hexDistance(t,upstream.tile)===1);
        if(!channel)throw Error('Upstream battery needs a playable shallow firing hex');
        stage(patrol.id,channel.q,channel.r);
        const before=victim.hp,marketHp=gate.sites.market.hp,patrolHp=patrol.hp;
        const moves=[],attacks=[];
        on('match:unitMoved',({unit,targetTile})=>moves.push([gate.round,unit.id,targetTile.q,targetTile.r,unit.isEmbarked,
            (unit.movePath||[]).filter(p=>!isLandTravelTile(at(p.q,p.r))).map(p=>p.q+','+p.r)]));
        on('match:combatResolved',event=>attacks.push([event.attackerId,event.defenderId]));
        on('turn:started',({camp})=>{
            if(camp===s.factions.crown)return;
            for(const u of units())if(u.camp===camp && !(gate.round===1 && (u===cruiser||u===upstream))
                && u.id!=='griffin-south-raid')u.canAct=false;
        });
        const raidIds=new Set(GRIFFIN_RAIDS.map(raid=>raid.id));
        const raiders=()=>units().filter(u=>raidIds.has(u.id)).map(u=>u.id).sort();
        const notices=()=>s.logHistory.filter(line=>/突袭|侧袭|侧翼|逼近|预警|骑兵将/.test(line));
        const extras=()=>units().filter(u=>String(u.id).startsWith('griffin-')).map(u=>u.id).sort();
        window.g={s,gl,gate,units,find,stage,at,extras,raiders,notices,moves,attacks,cruiser,victim,before,marketHp,upstream,patrol,patrolHp,
            hexDistance,isWaterTile,withinOutwork:t=>getCityPoolTile(t,s.tileMap)===gate.sites.outwork,fordKeys:GRIFFIN_FERRY_CELLS.map(({q,r})=>q+','+r)};
        return [!!gate.supplyLost,GRIFFIN_RAIDS.some(raid=>!!raid.label),
            raiders(),notices(),gl.getAttackableTiles(cruiser).length];
    });
    assert.deepEqual(initial,[false,false,[],[],0]);
    async function advance(round,cuts=[]) {
        await page.evaluate(()=>{void g.gl.endTurn({skipConfirmation:true});});
        for(const cut of cuts) {
            await page.locator('.iris-theatre[data-cut="'+cut+'"] .next').click();
        }
        await page.waitForFunction(n=>g.gate.round===n && g.s.currentCamp===g.s.factions.crown && !g.s._campaignSequence,round);
    }
    await advance(2);
    assert.deepEqual(await page.evaluate(()=>[
        g.moves.some(([,id])=>id===g.cruiser.id), g.isWaterTile(g.cruiser.tile),
        g.hexDistance(g.cruiser.tile,g.victim.tile),g.victim.hp<g.before||g.gate.sites.market.hp<g.marketHp,
        g.upstream.type==='shoreBattery' && g.patrol.hp<g.patrolHp
            && g.attacks.some(([id,target])=>id===g.upstream.id && target===g.patrol.id)
    ]),[true,true,2,true,true]);
    console.log('✓ real guard turn: cruiser closes on the shore; the upstream battery hits a native ship in the shallows');

    // Occupy a city hex without forcing the next reserves onto the top rows.
    await page.evaluate(()=>g.stage('crown-center-gun',-3,-1));
    await advance(3);
    assert.deepEqual(await page.evaluate(()=>g.extras()),[]);
    await advance(4);
    assert.deepEqual(await page.evaluate(()=>{
        const units=['griffin-north-relief','griffin-east-relief'].map(g.find);
        return [g.at(-3,-1).unit.id,units.every(u=>u&&g.withinOutwork(u.tile)&&u.tile.r>=-3),
            units[0].tile.r===units[1].tile.r,g.raiders(),g.notices()];
    }),['crown-center-gun',true,true,[],[]]);
    await advance(5);
    assert.deepEqual(await page.evaluate(()=>[g.raiders(),g.notices()]),[[],[]]);
    // Occupy one preferred landing rather than let the whole flight land
    // uncontested. Strip incidental tower escorts from the other landing
    // cells so the randomized opening ward cannot change the fixture.
    await page.evaluate(()=>{
        for(const [q,r] of [[-3,-3],[-4,-3],[-5,-3],[-6,-3]]) {
            const tile=g.at(q,r);
            if(tile.unit?.id.startsWith('tower-escort-'))tile.unit=null;
        }
        g.stage('guard-pass-rider',-4,-3);
    });
    await page.evaluate(()=>{void g.gl.endTurn({skipConfirmation:true});});
    await page.locator('.iris-theatre[data-cut="north-raid-1"]').waitFor();
    assert.deepEqual(await page.evaluate(ids=>ids.map(id=>{
        const unit=g.find(id);
        return [unit.tile.q,unit.tile.r,unit.camp.id,unit.type,unit.specializationKey,unit._rank,unit.isNewRecruit,unit._xp];
    }),northernRaid),[
        [-3,-3,'guard','cavalry','lightCavalry',3,false,0],
        [-6,-3,'guard','cavalry','lightCavalry',3,false,0],
        [-5,-3,'guard','cavalry','lightCavalry',3,false,0]
    ]);
    for(const cut of ['north-raid-1','north-raid-2'])await page.locator('.iris-theatre[data-cut="'+cut+'"] .next').click();
    await page.waitForFunction(()=>g.gate.round===6 && g.s.currentCamp===g.s.factions.crown && !g.s._campaignSequence);
    assert.deepEqual(await page.evaluate(()=>[g.raiders(),g.notices().length,
        // Direct city siege grants XP but does not emit unit-vs-unit combat.
        g.raiders().every(id=>g.moves.some(([round,actor])=>round===5 && actor===id)
            || g.find(id)._xp>0),g.gate.sites.camp.hp===g.gate.sites.camp.maxHp]),[northernRaid,1,true,true]);
    await advance(7);
    assert.deepEqual(await page.evaluate(()=>[g.find('griffin-estuary-relief').type,
        g.withinOutwork(g.find('griffin-north-gun').tile),g.extras().length]),
        ['destroyer',true,7]);
    // Freeing a blocked city hex does not replay a wave.
    await page.evaluate(()=>{if(g.find('crown-center-gun'))g.stage('crown-center-gun',-7,0);});
    await advance(8);await advance(9);
    // The combat log is bounded; the previous "arrived" entry may
    // already be gone. No advance notice about a second raid is allowed.
    assert.deepEqual(await page.evaluate(()=>[g.extras().length,g.raiders(),
        g.notices().filter(line=>!line.includes('已从侧翼杀入'))]),[7,northernRaid,[]]);
    // Open the western shallow landing to test that the south flank group
    // can reach the market over multiple orders, without water shortcuts.
    await page.evaluate(async()=>{
        const {canUnitOccupyTile}=await import('/rules/movement.js');
        const fixtures=[['agrius',-7,-4],['petra-mill-screen',-6,-4],['crown-south-rider',-8,-1]];
        for(const [id,q,r] of fixtures) {
            const old=g.at(q,r).unit;
            if(old?.id===id)continue;
            if(old) {
                const spare=g.s.tiles.find(t=>!t.unit&&!t.isCity&&!t.installation&&t.r<=-4
                    &&!fixtures.some(([,x,y])=>t.q===x&&t.r===y)&&canUnitOccupyTile(old,t,g.s));
                if(!spare)throw Error('No staging hex for displaced fixture');
                g.stage(old.id,spare.q,spare.r);
            }
            g.stage(id,q,r);
        }
    });
    await advance(10,['south-raid-1','south-raid-2']);
    assert.deepEqual(await page.evaluate(()=>[g.withinOutwork(g.find('griffin-east-relief').tile),g.withinOutwork(g.find('griffin-last-relief').tile),
        g.moves.some(([round,id])=>round===9 && id==='griffin-south-raid'),
        g.extras().length,!!g.find('griffin-north-gun')]),
        [true,true,true,9,true]);
    await advance(11);
    assert.equal(await page.evaluate(()=>g.extras().length),9);
    for(let round=12;round<=16;round++) {
        if(await page.evaluate(()=>g.attacks.some(([id,defender])=>id==='griffin-south-raid'&&defender==='cato')))break;
        await advance(round);
    }
    const southernRaid=await page.evaluate(()=>({
        moves:g.moves.filter(([,id])=>id==='griffin-south-raid'),
        attack:g.attacks.some(([id,defender])=>id==='griffin-south-raid'&&defender==='cato'),
        fordKeys:g.fordKeys
    }));
    const crossing=southernRaid.moves.find(([,id,q,r,wet])=>wet&&southernRaid.fordKeys.includes(q+','+r));
    assert.ok(crossing,JSON.stringify(southernRaid));
    assert.ok(southernRaid.moves.some(([round,id,q,r,wet])=>round>crossing[0]&&r>=5&&!wet),JSON.stringify(southernRaid));
    assert.ok(southernRaid.moves.every(([,id,q,r,wet,water])=>water.every(key=>southernRaid.fordKeys.includes(key))),
        JSON.stringify(southernRaid));
    assert.ok(southernRaid.attack,JSON.stringify(southernRaid));
    assert.deepEqual(errors,[]);
    console.log('✓ no advance raid notices; three active western raiders land even with a blocked tile; the southern raid crosses and attacks Cato');
} finally {
    await browser?.close();
    await vite.close();
}
