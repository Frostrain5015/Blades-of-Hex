import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { launchBrowser, skipGriffinPrologue } from './lib/helpers.mjs';

const vite=await createServer({mode:'iris14-review',cacheDir:'.tmp-iris/vite-griffin',
    server:{port:0,host:'127.0.0.1',hmr:false},logLevel:'error'});
await vite.listen();
let browser;
try {
    browser=await launchBrowser();
    const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
    page.setDefaultTimeout(50000);
    const errors=[];
    page.on('pageerror',error=>{errors.push(error.message);console.error(error);});
    const url=vite.resolvedUrls.local[0]+'iris-blood?stage=iris-14';
    const scene=key=>page.locator('.iris-theatre[data-scene="'+key+'"]');
    const ready=()=>page.waitForFunction(()=>!document.querySelector('.iris-sequence-lock'));
    const next=()=>scene('battle').locator('.next').click();
    const readCuts=async(...cuts)=>{
        for(const cut of cuts) {
            await page.locator('.iris-theatre[data-cut="'+cut+'"]').waitFor();
            await next();
        }
        await ready();
    };
    await page.goto(url,{waitUntil:'domcontentloaded'});
    await skipGriffinPrologue(page);
    await ready();
    const setup=await page.evaluate(async()=>{
        const {gameState:s}=await import('/js/state.js');
        const gl=await import('/js/gameLogic.js');
        const rf=await import('/rules/citySiege.js');
        const {on}=await import('/js/eventBus.js');
        const {getBoardCamera}=await import('/js/boardCamera.js');
        const {currentMainObjective}=await import('/campaign/runtime/objectiveHighlights.js');
        const {campaignProtected,withCampaignCombatAction,damageCampaignStructure}=await import('/rules/campaignCombat.js');
        const {hexDistance}=await import('/rules/hex.js');
        const {canUnitOccupyTile,isLandDeploymentTile,resolveMovementStep}=await import('/rules/movement.js');
        const {canBuildBunkerAt,canBuildFieldFortificationAt}=await import('/rules/construction.js');
        const {canAirCommandAirdropAt}=await import('/rules/airCommands.js');
        const {resolveTargetingPreview,isResolvedTargetingCandidate}=await import('/rules/targeting.js');
        const {Unit}=await import('/js/Unit.js');
        const find=id=>s.tiles.find(t=>t.unit?.id===id)?.unit;
        const at=(q,r)=>s.tileMap.get(q+','+r);
        const place=(unit,tile)=>{
            if(!tile || tile.unit && tile.unit!==unit)throw Error('Occupied fixture hex '+tile?.q+','+tile?.r);
            unit.tile.unit=null;unit.tile=tile;tile.unit=unit;
        };
        const gate=s._griffinGate, {outwork,barracks}=gate.sites;
        const refs=[...gate.towers], layout=()=>gate.towers.map(t=>t.siteId);
        const reserved=gate.towerSites.filter(site=>site.phase!=='inner').map(site=>site.tile);
        const sleeping=gate.towerSites.filter(site=>site.phase==='inner').map(site=>site.tile);
        const vacantFireHex=(unit,target)=>{
            if(gl.getAttackableTiles(unit).includes(target)) return unit.tile;
            return s.tiles.filter(tile=>!tile.unit && !tile.isCity && canUnitOccupyTile(unit,tile,s)
                && hexDistance(tile,target)<=unit.getEffectiveRange())
                .sort((a,b)=>hexDistance(a,target)-hexDistance(b,target))
                .find(tile=>gl.getAttackableTilesFrom(unit,tile).includes(target));
        };
        const fire=(id,i)=>{
            const tower=gate.towers[i], unit=find(id);
            if(!tower.hp)return false;
            const hex=vacantFireHex(unit,tower.tile);
            if(!hex)throw Error('No legal firing hex: '+id+' for '+tower.siteId);
            if(hex!==unit.tile)place(unit,hex);
            const oldHp=tower.hp;
            if(!gl.attackCityTile(unit,tower.tile))throw Error(id+' could not fire at '+tower.siteId);
            if(tower.hp>=oldHp)throw Error(id+' fired without damaging '+tower.siteId);
            return true;
        };
        // These are fixtures for the rest of a coordinated volley, not a
        // replacement for firing each of the real land, naval and shore shots.
        const otherFire=(i,amount=999)=>withCampaignCombatAction(s,'attack',()=>damageCampaignStructure(
            s,gate.towers[i].tile,amount,{attacker:find('marcus')}));
        const fireLand=()=>{
            for(const id of ['crown-north-gun-a','crown-north-gun-b'])fire(id,0);
            otherFire(0);
        };
        const reprisal=[];
        on('match:airCommandResolved',({scripted,kind,startedAt,cost,camp,results,targetTile})=>{
            if(!scripted)return;
            const flight={startedAt,kind,cost,aim:[targetTile.q,targetTile.r],camp:camp.id,round:gate.round,player:s.currentCamp.id,
                locked:!!s._campaignInputLock&&!!document.querySelector('.iris-sequence-lock'),shield:campaignProtected(s,barracks),
                city:outwork.camp.id,layout:gate.towerLayoutVersion,hp:gate.towers.map(t=>t.hp),
                hits:results.filter(hit=>hit.hpDamage>0&&hit.unitId).map(hit=>find(hit.unitId)?.camp.id)};
            reprisal.push(flight);
            s._campaignSequence?.then(()=>{flight.lockDuration=performance.now()-startedAt;});
        });
        const shieldEdges=[];
        function edge(camp,event) {
            shieldEdges.push([gate.round,camp.id,event,gate.recharge,gate.closed,gate.towerLayoutVersion,
                campaignProtected(s,gate.sites.barracks),!!s._campaignInputLock]);
        }
        on('turn:ended',({camp})=>edge(camp,'end'));
        const holdAi=on('turn:started',({camp})=>{
            edge(camp,'start');
            // Isolate the once-only scripted wave from ordinary paid air sorties.
            if(camp===s.factions.guard)s.playerGold[camp.id]=0;
            if(camp!==s.factions.crown)for(const {unit} of s.tiles)if(unit?.camp===camp)unit.canAct=false;
        });
        window.g={s,gl,rf,find,at,place,fire,fireLand,otherFire,gate,Unit,hexDistance,canUnitOccupyTile,refs,layout,
            holdAi,shieldEdges,reprisal,protects:(tile,unit)=>campaignProtected(s,tile,unit),
            end:()=>{void gl.endTurn({skipConfirmation:true});},
            hitOutsideAction:i=>damageCampaignStructure(s,gate.towers[i].tile,999,{attacker:find('marcus')}),
            batch:op=>withCampaignCombatAction(s,'attack',op),hp:()=>gate.towers.map(t=>t.hp),
            names:()=>s._campaignDynamicPlaceNames?.map(p=>p.text)??[],
            primary:()=>{
                const config=s._campaignFactionConfig,active=currentMainObjective(config,s.objectiveStates);
                return [s.objectiveStates.gateway,s.objectiveStates.vanguard,config.objectives[active]?.title??null];
            },
            count:site=>s.tiles.filter(t=>rf.getCityPoolTile(t,s.tileMap)===site).length};
        const land=gate.towerSites.find(site=>site.sector!=='river' && !site.tile._campaignStructure).tile;
        const originalCamp=land.camp;land.camp=s.factions.crown;
        const landProtected=[isLandDeploymentTile(land),canBuildBunkerAt(s.factions.crown,land,s),
            canBuildFieldFortificationAt(land,'trench',s.factions.crown,s),canAirCommandAirdropAt(land)];
        land.camp=originalCamp;
        const ship=find('crown-river-destroyer');
        // Tactical fixture only: the map has no reserved site in water, but
        // a future authored water foundation should still screen off mines.
        const waterFixture=at(3,5);
        const support=s.tiles.find(tile=>!tile.unit&&hexDistance(tile,waterFixture)===1&&canUnitOccupyTile(ship,tile,s));
        const old=ship.tile;if(support)place(ship,support);
        const minePreview=()=>resolveTargetingPreview(s,{cardId:'landmine',targeting:'emptyFriendlyLandmine'});
        const otherwiseLegal=!!support&&isResolvedTargetingCandidate(minePreview(),waterFixture);
        waterFixture._campaignReservedForTower=true;
        const noMine=otherwiseLegal&&!isResolvedTargetingCandidate(minePreview(),waterFixture);
        delete waterFixture._campaignReservedForTower;
        if(support)place(ship,old);
        const camera=getBoardCamera(s);
        const trimmedView=s.boardLayout==='borderless' && camera.home.zoom>1;
        return {size:s.tiles.length,trimmedView,seed:gate.towerSeed,
            phase:gate.phase,round:gate.round,closed:gate.closed,ids:layout(),reserved:reserved.length,
            sleeping:sleeping.length>0&&sleeping.every(t=>!t._campaignReservedForTower),
            eligible:reserved.every(t=>t._campaignReservedForTower && !t.unit
                && !canUnitOccupyTile('drone',t,s) && !canUnitOccupyTile('infantry',t,s)
                && !canUnitOccupyTile('destroyer',t,s)),
            landProtected,noMine,markers:gate.towers.every(t=>t.tile._campaignStructure===t),
            geometry:[outwork.hp,barracks.hp,gate.boss.hp,gate.boss._shield,g.count(outwork),g.count(barracks)],
            domains:resolveMovementStep(find('crown-south-rider'),at(1,5),at(1,4),s).allowed,trial:!!s._irisTrial};
    });
    assert.deepEqual([setup.size,setup.trimmedView,setup.phase,setup.round,setup.closed,setup.reserved,setup.trial],
        [247,true,1,1,true,5,true]);
    assert.deepEqual(setup.geometry,[600,600,279,0,21,7]);
    assert.deepEqual(setup.landProtected,[false,false,false,false]);
    assert.ok(setup.eligible && setup.sleeping && setup.noMine && setup.markers && setup.domains);
    assert.equal(new Set(setup.ids).size,2);
    assert.deepEqual(await page.evaluate(()=>g.primary()),['active','hidden','占领狮鹫门']);
    const turn=async(n,cuts=[])=>{
        await page.evaluate(()=>g.end());
        if(cuts.length)await readCuts(...cuts);
        await page.waitForFunction(n=>g.gate.round===n && g.s.currentCamp===g.s.factions.crown && !g.s._campaignSequence,n);
    };
    const partial=await page.evaluate(()=>{
        const {s,gate,find,gl}=g,tower=gate.towers[1];
        const raw=g.hitOutsideAction(1);
        gate.boss.applyDamage(999,{source:'true',attacker:find('marcus')});
        g.rf.damageCityPool(gate.sites.outwork,500,s.tileMap);
        gl.updateDistrictColor(gate.sites.outwork,s.factions.crown);
        g.fire('crown-river-destroyer',1);
        g.fire('crown-river-cruiser',1);
        g.otherFire(1);
        return [raw,gate.boss.hp,gate.sites.outwork.hp,gate.sites.outwork.camp.id,g.hp(),
            gate.closed,!!tower.tile._campaignStructure,g.names().length,gate.towerLayoutVersion];
    });
    assert.deepEqual(partial,[0,279,600,'guard',[220,0],true,false,0,1]);
    await turn(2,['tower-restore-1','tower-restore-2']);
    assert.deepEqual(await page.evaluate(()=>[g.hp(),g.layout(),g.gate.towerLayoutVersion,g.names().length]),
        [[220,220],setup.ids,1,0]);
    const opened=await page.evaluate(()=>{
        const {s,gate,Unit,hexDistance,canUnitOccupyTile}=g,river=gate.towers[1].tile;
        const dry=s.tiles.find(tile=>!tile.unit && !tile.isCity && canUnitOccupyTile('archer',tile,s)
            && hexDistance(tile,river)===2);
        if(!dry)throw Error('No legal dry gun fixture site beside '+gate.towers[1].siteId);
        const shore=new Unit('archer',s.factions.crown,dry,false,'griffin-test-shore');
        shore._rank=2;shore.specializationKey='fieldGun';shore._rebuildRankProfile({adjustResources:false});
        g.fireLand();
        const shoreOrder=g.fire(shore.id,1);
        g.otherFire(1,Math.max(0,gate.towers[1].hp-10));
        const before=gate.sites.outwork.hp,remaining=g.hp();
        let sameStrike;
        g.batch(()=>{
            g.fire('crown-river-cruiser',1);
            g.rf.damageCityPool(gate.sites.outwork,30,s.tileMap);
            sameStrike=before-gate.sites.outwork.hp;
        });
        return [shoreOrder,remaining[0],remaining[1]>0,sameStrike,g.hp(),
            [gate.phase,gate.closed,gate.reopenRound],gate.boss._shield,g.names().length];
    });
    assert.deepEqual(opened,[true,0,true,0,[0,0],[2,false,4],0,0]);
    await page.locator('.iris-theatre[data-cut="wounded"]').waitFor();
    for(let n=0;n<4;n++)await next();
    await ready();
    const firstOpening=await page.evaluate(()=>{
        const {s,gate,find,gl,rf}=g;
        const {outwork,barracks}=gate.sites;
        const escort=find('guard-barracks-screen'),escortHp=escort.hp;
        escort.applyDamage(270,{source:'ranged',attacker:find('marcus')});
        rf.damageCityPool(barracks,999,s.tileMap);
        gl.updateDistrictColor(barracks,s.factions.crown);
        rf.damageCityPool(outwork,41,s.tileMap);
        return [gate.outerBroken,g.protects(outwork),g.protects(barracks),gate.boss.hp,gate.boss._shield,
            outwork.hp,barracks.hp,barracks.camp.id,escortHp-escort.hp];
    });
    assert.deepEqual(firstOpening,[false,false,true,279,0,559,600,'guard',0]);
    await page.evaluate(()=>{
        const {gate,find}=g;
        if(gate.boss.tile!==gate.sites.outwork)throw Error('Varo must stand at the outer gate in phase one');
        gate.boss.applyDamage(2000,{source:'true',attacker:find('marcus')});
    });
    await ready();
    assert.deepEqual(await page.evaluate(()=>[
        g.gate.boss===g.find('varo'),g.gate.boss.tile===g.gate.sites.barracks,g.gate.boss.hp,g.gate.boss._shield,
        g.gate.varoRetreated,g.gate.recharge
    ]),[true,true,279,240,true,false]);
    assert.deepEqual(await page.evaluate(()=>g.primary()),['active','hidden','占领狮鹫门'],'tower breach alone does not advance the objective');
    const captureMorale=await page.evaluate(async()=>{
        const {getBaseMorale}=await import('/rules/morale.js');
        const {gate,s,find,gl}=g;
        const leaders=['marcus','cato','varo'].map(find);
        for(const unit of leaders)unit.morale=2;
        gl.updateDistrictColor(gate.sites.outwork,s.factions.crown,find('marcus'));
        return leaders.map(getBaseMorale);
    });
    assert.deepEqual(captureMorale,[3,3,2]);
    await readCuts('amnesty','retreat','plea','stand');
    assert.deepEqual(await page.evaluate(()=>g.primary()),['completed','active','击败瓦罗的近卫军']);
    const after=await page.evaluate(()=>{
        const {s,gate,find}=g;
        const escort=find('guard-barracks-screen'),escortHp=escort.hp;
        escort.applyDamage(270,{source:'ranged',attacker:find('marcus')});
        gate.boss.applyDamage(30,{source:'ranged',attacker:find('marcus')});
        g.rf.damageCityPool(gate.sites.barracks,39,s.tileMap);
        return [gate.outerBroken,g.protects(gate.sites.barracks),gate.boss.hp,gate.boss._shield,
            gate.sites.outwork.hp,gate.sites.barracks.hp,escortHp-escort.hp];
    });
    assert.deepEqual(after,[true,false,249,0,559,561,30]);
    await page.evaluate(()=>g.end());
    await page.locator('.iris-theatre[data-cut="varo-reprisal"]').waitFor();
    assert.deepEqual(await page.evaluate(()=>g.shieldEdges.filter(([r,c])=>r===2&&c==='guard').map(row=>row.slice(2,5))),
        [['start',false,false]],'first-capture reprisal happens inside the same round’s Guard');
    assert.deepEqual(await page.evaluate(()=>[g.s.currentCamp.id,g.gate.lastEnded,g.gate.closed,g.hp(),
        g.gate.towerLayoutVersion,g.reprisal.length,!!g.s._campaignInputLock,g.gate.recharge]),
        ['guard',2,false,[0,0],1,0,true,true],'no reclosure or scripted bombing until Varo finishes his Guard-turn line');
    await next();
    await page.waitForFunction(()=>g.reprisal.length===3);
    const flights=await page.evaluate(()=>g.reprisal);
    assert.ok(flights.every(f=>f.startedAt===flights[0].startedAt));
    for(const [i,a] of flights.entries())for(const b of flights.slice(i+1)) {
        const dq=a.aim[0]-b.aim[0],dr=a.aim[1]-b.aim[1];
        assert.ok(Math.max(Math.abs(dq),Math.abs(dr),Math.abs(dq+dr))>=3);
    }
    const hitCamps=flights.flatMap(f=>f.hits);
    assert.ok(hitCamps.includes('crown')&&hitCamps.includes('petra'),'both armies take ordinary native damage');
    for(const flight of flights){
        assert.deepEqual([flight.kind,flight.camp,flight.cost,flight.round,flight.player,flight.locked,
            flight.shield,flight.city,flight.layout,flight.hp],['bombing','guard',0,2,'guard',true,true,'crown',2,[220,220]]);
    }
    await page.waitForFunction(()=>g.gate.round===3&&g.s.currentCamp===g.s.factions.crown&&!g.s._campaignSequence);
    const counterLayout=await page.evaluate(()=>g.layout());
    assert.notDeepEqual(counterLayout,setup.ids);
    assert.ok(await page.evaluate(()=>{
        const {gate,s}=g;
        return gate.towers.every(t=>t.tile.camp===s.factions.guard &&
            gate.towerSites.find(site=>site.id===t.siteId)?.phase!=='outer')
            && gate.towerSites.filter(site=>site.phase==='outer')
                .every(site=>!site.tile._campaignReservedForTower);
    }),'reprisal must use only Guard-controlled inner pads and free the old approaches');
    assert.deepEqual(await page.evaluate(async()=>{
        const {AIRSTRIKE_FLIGHT}=await import('/rules/attackPresentation.js');
        const {s,gate,gl}=g;
        const heldThroughFlight=g.reprisal.every(f=>f.lockDuration>=AIRSTRIKE_FLIGHT.durationMs-2);
        const wards=[g.protects(gate.sites.outwork),g.protects(gate.sites.barracks)];
        // Lose and retake the outer city. No repeat line, early close, or new bombers.
        gl.updateDistrictColor(gate.sites.outwork,s.factions.guard);
        const recaptured=gate.sites.outwork.camp===s.factions.guard;
        gl.updateDistrictColor(gate.sites.outwork,s.factions.crown);
        for(let i=0;i<gate.towers.length;i++)g.otherFire(i);
        return [heldThroughFlight,wards,recaptured,gate.sites.outwork.camp.id,gate.reopenRound];
    }),[true,[false,true],true,'crown',5]);
    await turn(4);
    assert.deepEqual(await page.evaluate(()=>[g.reprisal.length,g.gate.closed,g.gate.reopenRound,g.gate.recharge]),[3,false,5,false]);
    console.log('✓ first outer capture → same round Guard line, barracks reclosure and simultaneous free strikes; no repeat on recapture');
    await page.evaluate(()=>{
        const {at,gate,find,place}=g;
        place(gate.boss,at(2,-3));
        gate.boss._campaignImprisoned=true;
        const occupant=find('crown-north-screen');
        place(occupant,gate.sites.barracks);
        g.displaced=occupant;g.oldDistrictCamp=gate.sites.barracks.camp;g.oldOrigin=at(2,-3);
    });
    await turn(5,['recall-charge-1','recall-charge-2']);
    assert.deepEqual(await page.evaluate(()=>{
        const {gate,find,hexDistance,displaced,oldDistrictCamp,oldOrigin}=g;
        return [gate.recharge,gate.boss===find('varo'),gate.boss.tile===gate.sites.barracks,
            gate.boss._campaignImprisoned,gate.boss._campaignCanMove,gate.boss._shield,gate.boss.hp,
            gate.sites.barracks.camp===oldDistrictCamp,oldOrigin.unit===null||oldOrigin.unit===displaced,
            displaced.tile.unit===displaced,hexDistance(displaced.tile,gate.sites.barracks)];
    }),[true,true,true,true,false,90,249,true,true,true,1]);
    const preContainment=await page.evaluate(()=>{
        const {find,place,at,gate}=g;
        // Scheduled reserves now land inside the barracks. Keep the
        // confinement check independent of those incidental occupants.
        for(const [id,q,r] of [['crown-north-screen',4,-4],['agrius',2,-3],['marcus',3,-2],['cato',2,-2],['adrian',1,-3]]){
            const near=at(q,r);
            if(near.unit?.camp===g.s.factions.guard)near.unit=null;
            place(find(id),near);
        }
        // Production never allows this construction; simulate one future
        // unavailable authored foundation to exercise safe layout fallback.
        const previous=gate.towers[0];
        g.blocked=previous.tile;g.blockedSite=previous.siteId;
        g.blocked.fieldFortification={type:'trench'};
        return ['agrius','marcus','crown-north-screen','cato','adrian'].map(id=>find(id)._imprisoned);
    });
    assert.deepEqual(preContainment,[false,false,false,false,false]);
    await turn(6,['reclosed-trapped-1','reclosed-trapped-2']);
    assert.deepEqual(await page.evaluate(()=>g.shieldEdges.filter(([n,c,event])=>n===4)),[
        [4,'crown','start',false,false,2,false,false],
        [4,'crown','end',false,false,2,false,false],
        [4,'petra','start',false,false,2,false,false],
        [4,'petra','end',false,false,2,false,false],
        [4,'guard','start',true,false,2,false,true],
        [4,'guard','end',true,false,2,false,false],
    ],'inner charge starts on the preceding Guard turn');
    assert.deepEqual(await page.evaluate(()=>g.shieldEdges.filter(([n,c,event])=>
        n===5&&!(c==='crown'&&event==='start') || n===6&&c==='crown'&&event==='start')),[
        [5,'crown','end',true,false,2,false,false],
        [5,'petra','start',true,false,2,false,false],
        [5,'petra','end',true,false,2,false,false],
        [5,'guard','start',false,true,3,true,true],
        [5,'guard','end',false,true,3,true,false],
        [6,'crown','start',false,true,3,true,false],
    ],'charge survives Petra, then the Guard inherits the closed ward before its raid; Crown 6 does not recast');
    const rebuilt=await page.evaluate(()=>{
        const {gate,refs}=g;
        const stable=gate.towers.every((tower,i)=>tower===refs[i] && tower.tile._campaignStructure===tower);
        const clean=gate.towerSites.every(({tile})=>!tile._campaignStructure||gate.towers.some(t=>t.tile===tile));
        const selected=g.layout();
        return {ids:selected,skipBlocked:!selected.includes(g.blockedSite)&&!g.blocked._campaignStructure,
            stable,clean,cycle:gate.towerLayoutVersion,closed:gate.closed,levels:g.hp(),
            names:g.names(),expectedNames:[],
            wards:[g.protects(gate.sites.outwork),g.protects(gate.sites.barracks)],
            remaining:[gate.boss.hp,gate.boss._shield,gate.sites.outwork.hp,gate.sites.barracks.hp]};
    });
    assert.notDeepEqual(rebuilt.ids,counterLayout);
    assert.ok(rebuilt.stable && rebuilt.clean && rebuilt.skipBlocked && rebuilt.closed);
    assert.deepEqual([rebuilt.cycle,rebuilt.levels,rebuilt.wards,rebuilt.remaining],[3,[220,220],[false,true],[249,90,600,561]]);
    assert.deepEqual(rebuilt.names,rebuilt.expectedNames);
    const held=await page.evaluate(async()=>{
        const {find,place,at,gl,s}=g,agrius=find('agrius');
        const before=['agrius','marcus','crown-north-screen','cato','adrian'].map(id=>{
            const unit=find(id);return [unit._imprisoned,unit.canAct];
        });
        place(find('cato'),at(4,-5));
        const newcomer=find('crown-south-rider');
        place(newcomer,at(2,-2));
        const effect=agrius.getTimedEffects(s).find(e=>e.label==='禁锢')?.status;
        const cast=s._royalOrder(find('adrian'),agrius);
        await s._campaignSequence;
        return [before,newcomer._imprisoned,effect,cast,
            agrius._imprisoned,agrius.canAct,agrius.remainingMP,gl.getMovableTiles(agrius).length,s.gameOver];
    });
    assert.deepEqual(held,[[[true,false],[true,false],[true,false],[false,true],[false,true]],
        false,'破盾时解除',true,true,false,0,0,false]);
    await ready();
    await turn(7);
    assert.deepEqual(await page.evaluate(()=>[g.layout(),g.gate.towerLayoutVersion,
        ...['agrius','marcus','crown-north-screen','crown-south-rider'].map(id=>{
            const unit=g.find(id);return [unit._imprisoned,unit.canAct,unit.remainingMP>0];
        })]),[rebuilt.ids,3,[true,false,false],[true,false,false],[true,false,false],[false,true,true]]);
    console.log('✓ dynamic real tower damage, persistent positions on partial rounds, legal construction exclusions, relocated layout & seven-hex Crown-only ward');
    const captured=await page.evaluate(()=>{
        const {gate,s,find,gl}=g;
        find('crown-north-screen')._imprisoned=true;
        // Native shore and fleet attacks were verified on the first cycle.
        // This late-round fixture isolates prison release from a raider killing a gun.
        g.otherFire(0);
        g.otherFire(1);
        const released=['agrius','marcus','crown-north-screen'].map(id=>{
            const unit=find(id);return [unit._imprisoned,unit.canAct,unit.remainingMP>0];
        });
        gl.updateDistrictColor(gate.sites.market,s.factions.guard);
        gl.updateDistrictColor(gate.sites.market,s.factions.petra);
        gl.updateDistrictColor(gate.sites.outwork,s.factions.guard);
        gate.boss.applyDamage(2000,{source:'true',attacker:find('marcus')});
        return [gate.supplyLost,!find('varo'),s.gameOver,gate.sites.barracks.camp.id,released,g.names().length];
    });
    assert.deepEqual(captured,[true,true,false,'guard',[[false,true,true],[false,true,true],[true,false,false]],0]);
    assert.deepEqual(await page.evaluate(()=>g.primary()),['active','active','占领狮鹫门'],'without the gate, defeating Varo is not yet victory');
    await readCuts('varo-fallen-1','varo-fallen-2');
    await turn(8);await turn(9);
    assert.deepEqual(await page.evaluate(()=>[g.gate.recharge,g.gate.boss.hp,!!g.find('varo'),g.gate.boss.tile.unit===g.gate.boss,g.gate.closed]),
        [false,0,false,false,false],'a dead Varo must not recall or enter recharge on the last turn');
    assert.equal(await page.evaluate(()=>g.s.gameOver),false);
    await page.evaluate(()=>g.gl.updateDistrictColor(g.gate.sites.outwork,g.s.factions.crown));
    // Varo spoke on falling earlier. On recapture, continue with the litter
    // rather than replaying his lines or going directly to the illustration.
    await scene('battle').waitFor();
    assert.equal(await scene('battle').getAttribute('data-cut'),'steps');
    await next();
    await scene('griffin-steps').locator('.skip').click();
    await scene('griffin-crossing').locator('[data-route="south"]').click();
    await page.locator('#campaignResultOverlay.show').waitFor();
    assert.deepEqual(await page.evaluate(()=>g.primary()),['completed','completed',null]);
    assert.equal(await page.locator('#campaignResultStars').innerText(),'★★☆');
    assert.match(await page.locator('#campaignResultText').innerText(),/海关码头的破口/);
    assert.deepEqual(await page.evaluate(async()=>{
        const {readProgress}=await import('/campaign/progress.js');
        const {IRIS_BLOOD_STORAGE_KEY}=await import('/campaign/content/irisBlood/chronicle.js');
        const profile=readProgress(IRIS_BLOOD_STORAGE_KEY);
        return [g.gate.route,profile.scenarioStars['iris-14']||null,profile.variables.iris14Route||null];
    }),['south',null,null]);
    assert.equal(await page.evaluate(()=>g.gate.sites.barracks.camp.id),'guard');
    console.log('✓ ward release preserves ordinary prison; true boss defeat and Griffin Gate win without taking the barracks');
    await page.emulateMedia({reducedMotion:'no-preference'});
    await page.goto(url,{waitUntil:'domcontentloaded'});
    await skipGriffinPrologue(page);
    await ready();
    const second=await page.evaluate(async()=>{
        const {gameState:s}=await import('/js/state.js');
        const gl=await import('/js/gameLogic.js');
        const {on}=await import('/js/eventBus.js');
        const {campaignProtected,withCampaignCombatAction,damageCampaignStructure}=await import('/rules/campaignCombat.js');
        const gate=s._griffinGate;
        const find=id=>s.tiles.find(tile=>tile.unit?.id===id)?.unit;
        const at=(q,r)=>s.tileMap.get(q+','+r);
        const place=(unit,tile)=>{
            if(tile.unit)throw Error('Occupied fixture hex');
            unit.tile.unit=null;unit.tile=tile;tile.unit=unit;
        };
        const {drawFxLayer}=await import('/js/fxRegistry.js');
        const sample=document.createElement('canvas');
        sample.width=sample.height=64;
        const ctx=sample.getContext('2d',{willReadFrequently:true});
        const chargePixels=()=>{
            const {x,y}=gate.sites.outwork;
            ctx.setTransform(1,0,0,1,0,0);
            ctx.clearRect(0,0,64,64);
            ctx.translate(32-x,32-y+10);
            drawFxLayer('underUnits',ctx,performance.now()+650);
            const pixels=ctx.getImageData(0,0,64,64).data;
            let blue=0;
            for(let i=0;i<pixels.length;i+=4)if(pixels[i+2]-pixels[i]>36&&pixels[i+3]>70)blue++;
            return blue;
        };
        const edges=[];
        function edge(camp,step) {
            if(gate.round<2||gate.round>3)return;
            edges.push([gate.round,camp.id,step,gate.recharge,gate.closed,gate.boss.tile===gate.sites.outwork,
                gate.boss.activeShield,camp!==s.factions.guard&&chargePixels()>40]);
        }
        on('turn:started',({camp})=>{
            if(camp!==s.factions.crown)for(const {unit} of s.tiles)if(unit?.camp===camp)unit.canAct=false;
            edge(camp,'start');
        });
        on('turn:ended',({camp})=>edge(camp,'end'));
        const {getCityPoolTile}=await import('/rules/citySiege.js');
        const vacantInside=city=>s.tiles.find(t=>!t.unit&&getCityPoolTile(t,s.tileMap)===city);
        window.g={s,gate,find,at,place,vacantInside,edges,chargePixels,protects:tile=>campaignProtected(s,tile),
            end:()=>{void gl.endTurn({skipConfirmation:true});}};
        withCampaignCombatAction(s,'attack',()=>{
            for(const tower of gate.towers)damageCampaignStructure(s,tower.tile,tower.hp,{attacker:find('marcus')});
        });
        return gate.towerSeed;
    });
    assert.notEqual(second,setup.seed,'each run receives a fresh tower RNG seed');
    await page.locator('.iris-theatre[data-cut="wounded"]').waitFor();
    for(let n=0;n<4;n++)await next();
    await ready();
    await turn(2);
    assert.equal(await page.evaluate(()=>g.gate.recharge),false,'no early charge on the first full open round');
    await turn(3,['recall-charge-1']);
    assert.deepEqual(await page.evaluate(()=>g.edges.filter(([r])=>r===2).map(([,c,e,charging])=>[c,e,charging])),[
        ['crown','start',false],['crown','end',false],['petra','start',false],['petra','end',false],
        ['guard','start',true],['guard','end',true]
    ]);
    assert.deepEqual(await page.evaluate(()=>[g.gate.recharge,g.gate.boss.tile===g.gate.sites.outwork,
        g.gate.boss.activeShield,g.gate.varoRetreated,g.chargePixels()>40]),[true,true,0,false,true],
        'before his first defeat, Varo visibly charges the city ward from the gate without a personal shield');
    await page.evaluate(()=>{
        // Already present in each ward footprint at reclosure (the latter
        // would not be reachable in regular play before the first capture).
        g.place(g.find('marcus'),g.vacantInside(g.gate.sites.outwork));
        g.place(g.find('agrius'),g.vacantInside(g.gate.sites.barracks));
    });
    await turn(4,['reclosed-trapped-1','reclosed-trapped-2']);
    assert.deepEqual(await page.evaluate(()=>g.edges.filter(([r])=>r===3).map(row=>row.slice(1))),[
        ['crown','start',true,false,true,0,true],
        ['crown','end',true,false,true,0,true],
        ['petra','start',true,false,true,0,true],
        ['petra','end',true,false,true,0,true],
        ['guard','start',false,true,true,0,false],
        ['guard','end',false,true,true,0,false],
    ],'the gate charge stays visible through all of Petra, and only closes at Guard entry');
    assert.deepEqual(await page.evaluate(()=>[g.gate.outerBroken,g.protects(g.gate.sites.outwork),
        g.protects(g.gate.sites.barracks),g.find('marcus')._imprisoned,g.find('agrius')._imprisoned,g.s.gameOver]),
        [false,true,true,true,false,false],'the permanent barracks must not newly imprison a unit when only the outer ward returns');
    console.log('✓ before outer capture, reclosure only imprisons Crown troops in the outer ward');
    await page.evaluate(()=>{
        g.s._aureliaOathUsed={crown:99};
        g.fatal=performance.now();
        g.find('marcus').applyDamage(9999,{source:'true'});
    });
    await page.waitForTimeout(1050);
    assert.deepEqual(await page.evaluate(()=>[g.s.gameOver,!!g.find('marcus'),!!g.s._campaignInputLock]),[false,false,true]);
    await page.locator('#campaignResultOverlay.show').waitFor();
    assert.ok(await page.evaluate(()=>performance.now()-g.fatal>=2450),'show death in battle before defeat');
    assert.match(await page.locator('#campaignResultText').innerText(),/马库斯阵亡/);
    assert.deepEqual(errors,[]);
} finally {
    await browser?.close();
    await vite.close();
}
