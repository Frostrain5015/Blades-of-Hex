import assert from 'node:assert/strict';
import test from 'node:test';
import { createRng } from '../core/rng.js';
import { getPlayableBoardCoordinates, isBoardCoordinatePlayable } from '../rules/boardLayout.js';
import { isLandTile, isLandTravelTile } from '../rules/surfaces.js';
import { isCoastalLandTile } from '../rules/naval.js';
import { buildRiverTopology } from '../rules/hydrography.js';
import { resolveMovementStep } from '../rules/movement.js';
import { HEX_NEIGHBORS } from '../rules/hex.js';
import { createDefaultLevel, normalizeLevel, validateLevel } from '../campaign/runtime/schema.js';
import { griffinBoard,griffinFactions,griffinObjectives,griffinStoryCommanders,griffinUnits,griffinFleetGroups,
    GRIFFIN_BRIDGE_CELLS,GRIFFIN_MINES,GRIFFIN_FERRY_CELLS,GRIFFIN_RAIDS,GRIFFIN_SALVO_BATTERIES,GRIFFIN_SITES,GRIFFIN_TOWER_SITES,
    isGriffinSalvoCenter } from '../campaign/content/irisBlood/griffinGateMap.js';
import { createGriffinClock,canAdvanceGriffin,griffinStars,persistedGriffinRoute,GRIFFIN_REQUIRED,chooseGriffinTowerSites,griffinTowerMatchesPhase }
    from '../campaign/content/irisBlood/griffinGateRules.js';

const key=({q,r})=>q+','+r;
const distance=(a,b)=>Math.max(Math.abs(a.q-b.q),Math.abs(a.r-b.r),Math.abs(a.q+a.r-b.q-b.r));
const landings=raid=>[raid.spawn,raid.fallback,raid.alternate].filter(Boolean);

test('Stage 14 has exact ordinary borderless geometry, legal deployments, and authored river banks',()=>{
    const level=normalizeLevel({...createDefaultLevel(),id:'iris-14',title:'铁花不开',localPlayerCamp:'crown',
        turnOrder:['crown','petra','guard'],factions:griffinFactions,storyCommanders:griffinStoryCommanders,
        board:griffinBoard,units:griffinUnits,unitGroups:griffinFleetGroups,objectives:griffinObjectives});
    assert.deepEqual(validateLevel(level),{errors:[],warnings:[]});
    assert.equal(level.factions.find(f=>f.id==='guard').name,'摄政府');
    assert.equal(griffinBoard.layout,'borderless');
    assert.deepEqual(griffinBoard.dimensions,{columns:19,rows:13});
    assert.equal(getPlayableBoardCoordinates(griffinBoard).length,247);
    const coords=[...GRIFFIN_TOWER_SITES,...Object.values(GRIFFIN_SITES),...griffinUnits,
        ...GRIFFIN_RAIDS.flatMap(landings)];
    assert.ok(coords.every(({q,r})=>isBoardCoordinatePlayable(griffinBoard,q,r)));
    const sites=GRIFFIN_TOWER_SITES;
    const opening=sites.filter(t=>griffinTowerMatchesPhase(t,false));
    assert.equal(opening.length,5);
    assert.equal(new Set(sites.map(key)).size,sites.length);
    assert.equal(new Set(sites.map(t=>t.id)).size,sites.length);
    assert.deepEqual(opening.reduce((n,t)=>({...n,[t.sector]:(n[t.sector]||0)+1}),{}),{west:1,north:2,river:2});
    assert.ok(sites.every(t=>t.maxHp===220));
    assert.deepEqual(griffinBoard.cities.filter(city=>city.camp==='guard').map(city=>city.hp),[600,600,200]);
    const town=griffinBoard.cities.find(city=>key(city)===key(GRIFFIN_SITES.bayTown));
    const port=griffinBoard.ports.find(port=>key(port)===key(GRIFFIN_SITES.bayPort));
    assert.equal(town.camp,'crown');
    assert.equal(town.radius,0);
    assert.equal(port.districtId,town.districtId);
    assert.deepEqual([port.landQ,port.landR],[town.q,town.r]);
    assert.ok(griffinBoard.surface.some(p=>key(p)===key(port)&&p.kind==='shallowWater'));
    const reserved=new Set([...Object.values(GRIFFIN_SITES),...griffinUnits,...griffinBoard.placeNames,
        ...griffinBoard.fortifications,...GRIFFIN_MINES,...GRIFFIN_BRIDGE_CELLS,...GRIFFIN_FERRY_CELLS,...GRIFFIN_RAIDS.flatMap(landings),
        {q:7,r:5},{q:6,r:6},{q:0,r:4},{q:3,r:4}].map(key));
    assert.ok(sites.every(t=>!reserved.has(key(t))),'candidate sites must not overlap fixed placements, causeways or entry points');
    assert.ok(sites.every(t=>griffinBoard.cities.every(city=>city.footprint ? !city.footprint.some(p=>key(p)===key(t)) : distance(t,city)>city.radius)),
        'no tower may be shielded by its own closed ward');
    assert.equal(griffinBoard.fortifications.find(f=>key(f)===key(GRIFFIN_SITES.market))?.type,'trench');
    const cato=griffinUnits.find(u=>u.id==='cato');
    assert.deepEqual([cato.camp,cato.type,cato.rank,cato.specializationKey],
        ['petra','archer',4,'antiAirArtillery']);
    assert.equal(key(cato),key(GRIFFIN_SITES.market));
    assert.equal(griffinUnits.filter(u=>u.camp==='petra'&&u.specializationKey==='antiAirArtillery').length,1);
    const land=griffinUnits.filter(u=>u.camp==='crown'&&!u.storyCommander&&!['destroyer','warship'].includes(u.type));
    assert.deepEqual(land.reduce((n,u)=>({...n,[u.type]:n[u.type]+1}),{infantry:0,cavalry:0,archer:0}),
        {infantry:2,cavalry:2,archer:4});
    const guards=griffinUnits.filter(u=>u.camp==='guard'&&!u.storyCommander);
    assert.equal(guards.length,20);
    assert.equal(guards.filter(u=>u.type==='destroyer'||u.type==='warship').length,3);
    const water=new Set(griffinBoard.surface.map(({q,r})=>q+','+r));
    const northern=GRIFFIN_RAIDS.filter(raid=>raid.target==='outwork');
    const pads=northern.flatMap(landings);
    const deployed=new Set(griffinUnits.map(key));
    assert.deepEqual(northern.map(raid=>raid.round),[7,7]);
    assert.deepEqual(northern.map(raid=>raid.rank),[1,1]);
    assert.equal(new Set(pads.map(key)).size,6);
    assert.ok(pads.every(p=>!water.has(key(p))&&!deployed.has(key(p))&&!griffinBoard.cities.some(city=>
        city.footprint ? city.footprint.some(cell=>key(p)===key(cell)) : distance(p,city)<=city.radius)));
    const control=new Map(griffinBoard.cities.map(city=>[city.districtId,city.camp]));
    const districts=new Map(griffinBoard.districts.map(t=>[key(t),t.districtId]));
    const landTiles=getPlayableBoardCoordinates(griffinBoard).filter(p=>!water.has(key(p)));
    assert.equal(districts.size,landTiles.length);
    assert.ok(landTiles.every(t=>control.get(districts.get(key(t)))==='petra' ? t.r>=5 : t.r<5));
    assert.ok(landTiles.filter(t=>t.r>=5).every(t=>!isGriffinSalvoCenter(t)));
    assert.equal(GRIFFIN_TOWER_SITES.filter(t=>t.q<0).length,3);
    assert.ok(!GRIFFIN_TOWER_SITES.some(t=>key(t)==='-5,-1'));
    assert.ok(GRIFFIN_TOWER_SITES.every(isGriffinSalvoCenter));
    assert.ok(GRIFFIN_SALVO_BATTERIES.every(t=>control.get(districts.get(key(t)))==='petra'&&t.r>=5
        &&griffinUnits.some(u=>u.id===t.id&&key(u)===key(t)&&u.camp==='petra'
            &&u.type==='archer'&&u.rank===2&&u.specializationKey==='fieldGun')));
    for(const city of griffinBoard.cities) {
        const group=landTiles.filter(t=>districts.get(key(t))===city.districtId);
        const seen=new Set([key(city)]);
        for(const at of seen) {
            const [q,r]=at.split(',').map(Number);
            for(const [dq,dr] of HEX_NEIGHBORS) {
                const k=key({q:q+dq,r:r+dr});
                if(districts.get(k)===city.districtId)seen.add(k);
            }
        }
        assert.equal(seen.size,group.length,'district is not connected: '+city.districtId);
    }
    assert.ok(sites.every(t=>!water.has(key(t))&&t.surface==='land'));
    const later=sites.filter(t=>t.phase!=='outer');
    const guardPads=later.filter(t=>control.get(districts.get(key(t)))==='guard');
    assert.deepEqual(guardPads,later,'all inner alternatives start in Guard districts');
    assert.ok(later.filter(t=>t.q>=7&&t.r<=-2).length>=2,'the northeast rear supplies real alternatives');
    for(const taken of [4,6]){
        const options=later.filter(t=>districts.get(key(t))!==taken);
        assert.ok(chooseGriffinTowerSites(options,[],createRng(6)),
            'retain a legal pair in the other district after '+taken+' falls');
    }
    assert.ok(!sites.some(t=>key(t)==='3,5'),'no occupied tower against Petra’s southern bank');
    const northBank=opening.find(t=>t.id==='griffin-river-1');
    assert.equal(key(northBank),'7,0');
    assert.ok(distance(northBank,GRIFFIN_SITES.market)>=5);
    const fleet=griffinUnits.filter(u=>u.camp==='crown'&&['destroyer','warship'].includes(u.type));
    assert.equal(fleet.length,4);
    assert.deepEqual(griffinFleetGroups.flatMap(g=>g.unitIds).sort(),fleet.map(u=>u.id).sort());
    assert.equal(new Set(griffinUnits.map(key)).size,griffinUnits.length);
    const [westFleet,eastFleet]=griffinFleetGroups.map(group=>group.unitIds.map(id=>fleet.find(u=>u.id===id)));
    for(const [ships,anchor] of [[westFleet,GRIFFIN_SITES.bayPort],[eastFleet,GRIFFIN_SITES.market]]) {
        assert.equal(distance(...ships),1);
        assert(ships.every(ship=>distance(ship,anchor)<=3 && water.has(key(ship))));
    }
    for(const gap of [...GRIFFIN_FERRY_CELLS,{q:2,r:4},{q:4,r:4},GRIFFIN_SITES.bayPort])
        assert(!fleet.some(ship=>key(ship)===key(gap)),'fleet blocks a port, ford or channel');
    for(const key of ['4,4','5,4','6,4','7,4','6,3','7,3','5,5','5,6'])assert.ok(water.has(key));
    for(const key of ['0,2','4,2','2,5','-1,5'])assert.ok(!water.has(key));
    const depths=new Map(griffinBoard.surface.map(t=>[key(t),t.kind]));
    const terrainKeys=new Set(getPlayableBoardCoordinates(griffinBoard).map(key));
    for(const tile of griffinBoard.surface){
        const touchesLand=HEX_NEIGHBORS.some(([q,r])=>{
            const k=key({q:tile.q+q,r:tile.r+r});
            return terrainKeys.has(k)&&!depths.has(k);
        });
        assert.equal(tile.kind,touchesLand||key(tile)==='1,3'?'shallowWater':'deepWater','shore depth at '+key(tile));
    }
    assert.equal(depths.get('1,3'),'shallowWater','Petra ford pocket is shallow');
    assert.ok([...depths.values()].includes('deepWater'),'interior water still exists');
    assert.ok(GRIFFIN_FERRY_CELLS.every(p=>griffinBoard.surface.some(t=>key(t)===key(p)&&t.kind==='shallowWater')));
    assert.deepEqual(GRIFFIN_BRIDGE_CELLS.map(key),['0,0','1,0','2,0','3,0']);
    for(const tile of GRIFFIN_BRIDGE_CELLS.slice(1,-1))assert.ok(water.has(key(tile)),'bridge deck spans real water');
    for(const tile of GRIFFIN_MINES)assert.ok(water.has(key(tile))&&!sites.some(site=>key(site)===key(tile)));
    for(const p of ['-4,2','-4,3','-3,3','-2,3','-1,3','0,3','1,3','2,3','3,3','4,3','5,3'])assert.ok(water.has(p),'widened Yser lacks water at '+p);
    const outwork=griffinBoard.cities.find(c=>key(c)===key(GRIFFIN_SITES.outwork));
    assert.equal(outwork.footprint.length,21);
    assert.ok(['-2,-4','-1,-3'].every(k=>outwork.footprint.some(t=>key(t)===k)));
    assert.ok(outwork.footprint.every(p=>!water.has(key(p))));
    const rider=griffinUnits.find(u=>u.id==='guard-south-rider');
    assert.ok(outwork.footprint.some(t=>key(t)===key(rider)),'rider belongs inside the gate district');
});

test('same-turn tower destruction opens after the whole action; failed rounds restore the same sites',()=>{
    const towers=[220,220].map(maxHp=>({maxHp,hp:maxHp}));
    const clock=createGriffinClock(towers);
    for(let n=1;n<=2;n++) {clock.beginRound();clock.endRound();}
    clock.beginRound();
    assert.equal(clock.view.round,3);
    clock.damage(towers[0],220);clock.damage(towers[1],219);
    assert.deepEqual(towers.map(t=>t.hp),[0,1]);
    assert.equal(clock.finishAction(),null);
    clock.endRound();
    assert.deepEqual(towers.map(t=>t.hp),[0,1]);
    assert.equal(clock.damage(towers[1],100),0,'cannot destroy the last tower during guard turns');
    const fixed=towers.map(t=>t.id);
    clock.beginGuard();
    assert.deepEqual(towers.map(t=>t.hp),[220,220],'partial repairs take effect on Guard entry');
    assert.equal(clock.beginGuard(),false,'the same Guard round cannot repair again');
    clock.beginRound();
    assert.deepEqual(towers.map(t=>t.hp),[220,220]);
    assert.deepEqual(towers.map(t=>t.id),fixed);
    for(const tower of towers)clock.damage(tower,999);
    assert.equal(clock.view.closed,true,'same attack splash still sees the closed ward');
    assert.deepEqual(clock.finishAction(),{first:true,round:4,reopenRound:6});
    assert.equal(clock.view.phase,2);
    assert.equal(clock.finishAction(),null);
    for(let n=4;n<=6;n++) {
        assert.equal(clock.view.round,n);
        assert.equal(clock.beginGuard(),false,'no early activation inside a Crown turn');
        clock.endRound();
        assert.equal(clock.view.closed,false,'the entire Petra turn stays open');
        assert.equal(clock.reclosureDue(),n===6);
        assert.equal(clock.beginGuard(),n===6);
        assert.equal(clock.beginGuard(),false,'Guard entry is idempotent');
        assert.deepEqual(towers.map(t=>t.hp),n===6?[220,220]:[0,0]);
        assert.equal(clock.damage(towers[0],5),0,'Guard reclosure cannot grant a Crown action');
        clock.beginRound();
    }
    for(const tower of towers)clock.damage(tower,999);
    assert.deepEqual(clock.finishAction(),{first:false,round:7,reopenRound:9});
    for(let n=7;n<=10;n++) {
        clock.endRound();
        clock.beginGuard({canReclose:false});
        clock.beginRound();
        assert.equal(clock.view.closed,false);
        assert.equal(clock.view.reopenRound,n<9?9:null);
    }
});

test('ordinary closure is not silently performed on a Crown turn',()=>{
    const towers=[220,220].map(maxHp=>({maxHp}));
    const clock=createGriffinClock(towers);
    for(const tower of towers)clock.damage(tower,999);
    clock.finishAction();
    for(let i=0;i<3;i++){clock.endRound();clock.beginRound();}
    assert.equal(clock.view.round,4);
    assert.equal(clock.view.closed,false);
    assert.deepEqual(towers.map(t=>t.hp),[0,0]);

    const partial=[220,220].map(maxHp=>({maxHp}));
    const damageClock=createGriffinClock(partial);
    damageClock.damage(partial[0],120);
    damageClock.endRound();
    damageClock.beginRound();
    assert.deepEqual(partial.map(t=>t.hp),[100,220],'Crown never silently repairs a damaged tower');
});

test('the capture reprisal cuts short only the current clock, even on the normal reclosure boundary',()=>{
    for(const capture of [1,2,3]) {
        const towers=[220,220].map(maxHp=>({maxHp}));
        const clock=createGriffinClock(towers);
        const breakTowers=()=>{
            for(const t of towers)clock.damage(t,t.hp);
            return clock.finishAction();
        };
        assert.equal(breakTowers().reopenRound,3);
        while(clock.view.round<capture) {clock.endRound();clock.beginGuard();clock.beginRound();}
        clock.endRound();
        assert.equal(clock.reclosureDue(),capture===3);
        assert.deepEqual(towers.map(t=>t.hp),[0,0]);
        assert.equal(clock.beginGuard({reprisal:true}),true);
        assert.equal(clock.beginGuard({reprisal:true}),false);
        assert.equal(clock.view.reopenRound,null);
        assert.equal(clock.view.closed,true);
        assert.deepEqual(towers.map(t=>t.hp),[220,220]);
        clock.beginRound();
        assert.equal(breakTowers().reopenRound,capture+3);
        for(let i=1;i<=3;i++) {
            clock.endRound();clock.beginGuard();
            assert.equal(clock.view.closed,i===3);
            clock.beginRound();
        }
    }
});

test('tower site draws favour less crowded ground without becoming fixed; a reclose avoids the previous pair',()=>{
    const rng=createRng(0x6514), positions=Array.from({length:8},()=>GRIFFIN_TOWER_SITES[0]);
    const initialPool=GRIFFIN_TOWER_SITES.filter(s=>griffinTowerMatchesPhase(s,false));
    const signature=sites=>sites.map(s=>s.id);
    const check=sites=>{
        assert.equal(sites.length,2);
        assert.equal(new Set(sites.map(s=>s.sector)).size,2);
        assert.equal(sites.filter(s=>s.sector==='river').length,1);
        assert.ok(sites.every((a,i)=>sites.slice(i+1).every(b=>distance(a,b)>=3)));
    };
    const first=chooseGriffinTowerSites(initialPool,positions,rng);
    check(first);
    assert.deepEqual(signature(first),signature(chooseGriffinTowerSites(initialPool,positions,createRng(0x6514))));
    const next=chooseGriffinTowerSites(initialPool,positions,rng,signature(first));
    check(next);
    assert.notDeepEqual(signature(next),signature(first));
    assert.deepEqual(signature(chooseGriffinTowerSites(first,positions,rng,signature(first))),signature(first),
        'retain the only safe pair if no other pair is available');
    assert.equal(chooseGriffinTowerSites(first.slice(0,1),positions,rng),null);
    const count=positions=>{
        const experiment=createRng(0x212);
        return Array.from({length:800},()=>chooseGriffinTowerSites(initialPool,positions,experiment))
            .filter(pair=>pair.includes(GRIFFIN_TOWER_SITES[0])).length;
    };
    const surfaceDraws=new Set(Array.from({length:80},()=>chooseGriffinTowerSites(initialPool,[],rng)[1].surface));
    assert.deepEqual([...surfaceDraws],['land'],'actual layout does not require any tower on water');
    const synthetic=initialPool.map(s=>s.id==='griffin-river-1'?{...s,surface:'water'}:s);
    const supported=new Set(Array.from({length:80},()=>chooseGriffinTowerSites(synthetic,[],rng)[1].surface));
    assert.deepEqual([...supported].sort(),['land','water'],'a different map can still use water');
    const pressured=count([]),crowded=count(positions);
    assert.ok(crowded>0 && crowded<pressured*.70,{pressured,crowded});
});

test('inner phase excludes conquered pads and never heals displaced towers in place',()=>{
    const guard={id:'guard'},crown={id:'crown'};
    assert.ok(griffinTowerMatchesPhase({phase:'outer',tile:{camp:crown}},false,guard));
    assert.ok(!griffinTowerMatchesPhase({phase:'outer',tile:{camp:guard}},true,guard));
    assert.ok(!griffinTowerMatchesPhase({phase:'inner',tile:{camp:guard}},false,guard));
    assert.ok(!griffinTowerMatchesPhase({phase:'both',tile:{camp:crown}},true,guard));
    assert.ok(griffinTowerMatchesPhase({phase:'inner',tile:{camp:guard}},true,guard));
    const towers=[{maxHp:220},{maxHp:220}];
    const clock=createGriffinClock(towers);
    clock.damage(towers[0],220);
    clock.endRound();
    clock.beginGuard({displaced:true,canReclose:false});
    assert.equal(clock.view.closed,false);
    assert.equal(clock.view.reopenRound,null);
    assert.deepEqual(towers.map(t=>t.hp),[0,220]);
});

test('mission outcome needs Griffin Gate and real boss defeat, not the barracks, independent stars and a non-overwriting route',()=>{
    assert.deepEqual(Object.keys(GRIFFIN_REQUIRED),['adrian','marcus']);
    const side={},outwork={camp:side},barracks={camp:side};
    assert.equal(canAdvanceGriffin({bossDefeated:false,outwork,barracks,crown:side}),false);
    assert.equal(canAdvanceGriffin({bossDefeated:true,outwork,barracks:{camp:{}},crown:side}),true);
    assert.equal(canAdvanceGriffin({bossDefeated:true,outwork,barracks,crown:side}),true);
    assert.equal(canAdvanceGriffin({bossDefeated:true,outwork:{camp:{}},barracks,crown:side}),false);
    assert.equal(griffinStars(true,{round:15,lastEnded:14,supplyLost:false}),3);
    assert.equal(griffinStars(true,{round:15,lastEnded:15,supplyLost:false}),2);
    assert.equal(griffinStars(true,{round:16,lastEnded:15,supplyLost:true}),1);
    assert.equal(griffinStars(false,{round:1,lastEnded:0,supplyLost:false}),0);
    assert.equal(persistedGriffinRoute(undefined,'north'),'north');
    assert.equal(persistedGriffinRoute('north','south'),'north');
});

test('reserved foundations leave both fleets connected and every tower has multiple reachable land firing hexes',()=>{
    const tileMap=new Map(getPlayableBoardCoordinates(griffinBoard).map(p=>[key(p),{...p,terrain:'plains'}]));
    const at=(q,r)=>tileMap.get(q+','+r);
    for(const p of griffinBoard.surface)tileMap.get(key(p)).surface=p.kind;
    for(const p of griffinBoard.terrain)tileMap.get(key(p)).terrain=p.type;
    for(const p of griffinBoard.ports)tileMap.get(key(p)).isPort=true;
    for(const tower of GRIFFIN_TOWER_SITES){
        tileMap.get(key(tower))._campaignStructure=tower;
    }
    assert.ok(griffinBoard.placeNames.every(p=>!p.text.includes('通往')));
    const state={tileMap,riverTopology:buildRiverTopology(griffinBoard.rivers,griffinBoard.crossings)};
    function connected(type,start,accept=()=>true){
        const seen=new Set([start]);
        for(const tile of seen)for(const [dq,dr] of HEX_NEIGHBORS){
            const to=at(tile.q+dq,tile.r+dr);
            if(to&&accept(to)&&resolveMovementStep(type,tile,to,state).allowed)seen.add(to);
        }
        return seen;
    }
    const city=new Set(griffinBoard.cities.find(c=>key(c)===key(GRIFFIN_SITES.outwork)).footprint.map(key));
    const west=at(GRIFFIN_SITES.camp.q,GRIFFIN_SITES.camp.r);
    const east=at(GRIFFIN_SITES.barracks.q,GRIFFIN_SITES.barracks.r);
    const landGroups=new Set([...tileMap.values()].filter(isLandTile));
    const bodies=[];
    for(const tile of landGroups){
        const body=new Set([tile]);
        for(const at of body)for(const [dq,dr] of HEX_NEIGHBORS){
            const adj=tileMap.get(key({q:at.q+dq,r:at.r+dr}));
            if(landGroups.has(adj))body.add(adj);
        }
        for(const at of body)landGroups.delete(at);
        bodies.push(body);
    }
    assert.equal(bodies.length,3,'both rivers must form exactly three dry bodies');
    const market=tileMap.get(key(GRIFFIN_SITES.market));
    assert.equal(new Set([west,east,market].map(tile=>bodies.findIndex(body=>body.has(tile)))).size,3);
    assert.ok(!connected('infantry',west,isLandTile).has(east),'no natural dry crossing of the branch');
    const deck=GRIFFIN_BRIDGE_CELLS.map(t=>tileMap.get(key(t)));
    deck.forEach((tile,i)=>{if(!isLandTile(tile))tile._campaignBridgeLinks=new Set([deck[i-1],deck[i+1]].filter(Boolean).map(key));});
    assert.ok(connected('infantry',west,isLandTravelTile).has(east),'tram bridge must open the only dry passage');
    assert.ok(!connected('infantry',west,t=>isLandTravelTile(t)&&!city.has(key(t))).has(east),'west-to-barracks dry route cannot bypass the outwork');
    for(let i=1;i<deck.length;i++){
        const hop=resolveMovementStep('infantry',deck[i-1],deck[i],state);
        assert.ok(hop.allowed&&!hop.embarking&&!hop.disembarking,'bridge is a dry lane');
    }
    assert.equal(resolveMovementStep('infantry',deck[1],at(1,1),state).allowed,false,'no sideways transport from the bridge');
    assert.ok(connected('warship',at(0,-5)).has(at(2,1)),'ships can pass under the tram bridge');
    const opening=GRIFFIN_TOWER_SITES.filter(t=>griffinTowerMatchesPhase(t,false));
    const [riverA,riverB]=opening.filter(t=>t.sector==='river');
    assert.ok(distance(riverA,riverB)>=3);
    // Native land units can carry themselves over water; this graph
    // deliberately excludes either shielded city and even Cato's busy city.
    const beforeCapture=p=>!city.has(key(p))&&distance(p,GRIFFIN_SITES.barracks)>1&&p!==market;
    const firingBanks=new Set([...connected('archer',at(-8,1),beforeCapture),
        ...connected('archer',at(-2,5),beforeCapture)].filter(isLandTile));
    const firingSitesFor=site=>[...firingBanks].filter(p=>distance(p,site)>0&&distance(p,site)<=2);
    assert.ok(opening.every(t=>firingSitesFor(t).length>=2),'no opening tower may require a naval survivor');
    const eastBank=connected('archer',at(4,2),beforeCapture);
    assert.ok(connected('archer',at(-2,5),beforeCapture).has(at(4,2))
        && firingSitesFor(riverA).some(t=>eastBank.has(t)),'land artillery can transport and fire before city capture');
    assert.ok(firingSitesFor(riverA).every(p=>distance(p,riverB)>2),'one cannon position must not cover both opening frontage towers');
    const innerApproaches=connected('archer',deck.at(-1),p=>isLandTravelTile(p)&&distance(p,GRIFFIN_SITES.barracks)>1);
    assert.ok(GRIFFIN_TOWER_SITES.filter(t=>t.phase==='inner').every(site=>
        [...innerApproaches].filter(t=>distance(t,site)>0&&distance(t,site)<=2).length>=2),
        'the tram bridge and rear routes offer at least two firing positions at each inner pad');
    const batteries=griffinUnits.filter(u=>u.type==='shoreBattery'&&u.camp==='guard');
    assert.equal(batteries.length,3);
    assert.ok(batteries.some(t=>key(t)==='2,-4'));
    assert.ok(batteries.every(u=>isCoastalLandTile(tileMap.get(key(u)),state)));
    const town=tileMap.get(key(GRIFFIN_SITES.bayTown)),port=tileMap.get(key(GRIFFIN_SITES.bayPort));
    const basin=connected('warship',port);
    assert.ok(basin.has(at(7,4)),'the western port must launch into the eastern estuary');
    const embark=resolveMovementStep('infantry',town,port,state);
    assert.ok(embark.allowed&&embark.embarking&&!embark.drainRemaining);
    const shore=resolveMovementStep('infantry',at(0,5),at(0,4),state);
    assert.ok(shore.allowed&&shore.embarking&&shore.drainRemaining);
    const channel=resolveMovementStep('infantry',at(-1,4),at(-1,3),state);
    assert.ok(channel.allowed&&!channel.disembarking);
    const land=resolveMovementStep('infantry',at(-1,3),at(-1,2),state);
    assert.ok(land.allowed&&land.disembarking);
    for (const waypoint of basin) {
        if (waypoint===port || waypoint===at(7,4)) continue;
        assert.ok(connected('warship',port,t=>t!==waypoint).has(at(7,4)), 'single occupied hex must not block the channel: '+key(waypoint));
    }
    const ships=griffinUnits.filter(u=>['destroyer','warship'].includes(u.type));
    assert.ok(ships.every(ship=>basin.has(tileMap.get(key(ship)))),'tower must not isolate either fleet');
    assert.ok([riverA,riverB].every(t=>[...basin].some(p=>distance(t,p)===1)),'both sites stay in ship firing range');
    assert.equal(key(riverB),'0,2','confluence tower sits at the peninsula tip');
    assert.ok(connected('warship',at(0,-5)).has(at(1,2))&&basin.has(at(-1,3))
        &&distance(riverB,at(1,2))===1&&distance(riverB,at(-1,3))===1,'separate Lotin and Yser firing approaches flank the peninsula');
});
