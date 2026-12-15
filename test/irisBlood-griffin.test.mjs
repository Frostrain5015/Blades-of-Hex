import assert from 'node:assert/strict';
import test from 'node:test';
import { createRng } from '../core/rng.js';
import { getPlayableBoardCoordinates, isBoardCoordinatePlayable } from '../rules/boardLayout.js';
import { canonicalHexEdgeKey, isLandTile } from '../rules/surfaces.js';
import { isCoastalLandTile } from '../rules/naval.js';
import { buildRiverTopology } from '../rules/hydrography.js';
import { sharedHexEdgeSegmentKey, resolveMovementStep } from '../rules/movement.js';
import { HEX_NEIGHBORS } from '../rules/hex.js';
import { createDefaultLevel, normalizeLevel, validateLevel } from '../campaign/runtime/schema.js';
import { griffinBoard,griffinFactions,griffinObjectives,griffinStoryCommanders,griffinUnits,
    GRIFFIN_FERRY_CELLS,GRIFFIN_RAIDS,GRIFFIN_SALVO_BATTERIES,GRIFFIN_SITES,GRIFFIN_TOWER_SITES,GRIFFIN_WALLS,
    isGriffinSalvoCenter } from '../campaign/content/irisBlood/griffinGateMap.js';
import { createGriffinClock,canAdvanceGriffin,griffinStars,persistedGriffinRoute,GRIFFIN_REQUIRED,chooseGriffinTowerSites }
    from '../campaign/content/irisBlood/griffinGateRules.js';

const key=({q,r})=>q+','+r;
const distance=(a,b)=>Math.max(Math.abs(a.q-b.q),Math.abs(a.r-b.r),Math.abs(a.q+a.r-b.q-b.r));

test('Stage 14 has exact ordinary borderless geometry, legal deployments, and authored river banks',()=>{
    const level=normalizeLevel({...createDefaultLevel(),id:'iris-14',title:'铁花不开',localPlayerCamp:'crown',
        turnOrder:['crown','petra','guard'],factions:griffinFactions,storyCommanders:griffinStoryCommanders,
        board:griffinBoard,units:griffinUnits,objectives:griffinObjectives});
    assert.deepEqual(validateLevel(level),{errors:[],warnings:[]});
    assert.equal(griffinBoard.layout,'borderless');
    assert.deepEqual(griffinBoard.dimensions,{columns:19,rows:13});
    assert.equal(getPlayableBoardCoordinates(griffinBoard).length,247);
    const coords=[...GRIFFIN_TOWER_SITES,...Object.values(GRIFFIN_SITES),...griffinUnits,
        ...GRIFFIN_RAIDS.flatMap(raid=>[raid.spawn,raid.fallback])];
    assert.ok(coords.every(({q,r})=>isBoardCoordinatePlayable(griffinBoard,q,r)));
    const sites=GRIFFIN_TOWER_SITES;
    assert.equal(sites.length,8);
    assert.equal(new Set(sites.map(key)).size,8);
    assert.equal(new Set(sites.map(t=>t.id)).size,8);
    assert.deepEqual(sites.reduce((n,t)=>({...n,[t.sector]:(n[t.sector]||0)+1}),{}),{west:2,north:2,east:2,river:2});
    assert.ok(sites.every(t=>t.maxHp===(t.sector==='river'?120:150)));
    assert.deepEqual(griffinBoard.cities.filter(city=>city.camp==='guard').map(city=>city.hp),[600,600,200]);
    const town=griffinBoard.cities.find(city=>key(city)===key(GRIFFIN_SITES.bayTown));
    const port=griffinBoard.ports.find(port=>key(port)===key(GRIFFIN_SITES.bayPort));
    assert.equal(town.camp,'crown');
    assert.equal(town.radius,0);
    assert.equal(port.districtId,town.districtId);
    assert.deepEqual([port.landQ,port.landR],[town.q,town.r]);
    assert.ok(griffinBoard.surface.some(p=>key(p)===key(port)&&p.kind==='shallowWater'));
    const reserved=new Set([...Object.values(GRIFFIN_SITES),...griffinUnits,...griffinBoard.placeNames,
        ...griffinBoard.fortifications,...GRIFFIN_RAIDS.flatMap(raid=>[raid.spawn,raid.fallback]),
        {q:2,r:-6},{q:3,r:-6},{q:7,r:5},{q:6,r:6},{q:0,r:4},{q:3,r:4}].map(key));
    assert.ok(sites.every(t=>!reserved.has(key(t))),'candidate sites must not overlap fixed placements, causeways or entry points');
    assert.ok(sites.every(t=>griffinBoard.cities.every(city=>distance(t,city)>city.radius)),
        'no tower may be shielded by its own closed ward');
    const land=griffinUnits.filter(u=>u.camp==='crown'&&!u.storyCommander&&!['destroyer','warship'].includes(u.type));
    assert.deepEqual(land.reduce((n,u)=>({...n,[u.type]:n[u.type]+1}),{infantry:0,cavalry:0,archer:0}),
        {infantry:2,cavalry:2,archer:4});
    const guards=griffinUnits.filter(u=>u.camp==='guard'&&!u.storyCommander);
    assert.equal(guards.length,19);
    assert.equal(guards.filter(u=>u.type==='destroyer'||u.type==='warship').length,3);
    const water=new Set(griffinBoard.surface.map(({q,r})=>q+','+r));
    const control=new Map(griffinBoard.cities.map(city=>[city.districtId,city.camp]));
    const districts=new Map(griffinBoard.districts.map(t=>[key(t),t.districtId]));
    const landTiles=getPlayableBoardCoordinates(griffinBoard).filter(p=>!water.has(key(p)));
    assert.equal(districts.size,landTiles.length);
    assert.ok(landTiles.every(t=>control.get(districts.get(key(t)))==='petra' ? t.r>=5 : t.r<5));
    assert.ok(landTiles.filter(t=>t.r>=5).every(t=>!isGriffinSalvoCenter(t)));
    assert.ok(GRIFFIN_TOWER_SITES.every(isGriffinSalvoCenter));
    assert.ok(GRIFFIN_SALVO_BATTERIES.every(t=>control.get(districts.get(key(t)))==='petra'&&t.r>=5
        &&!griffinUnits.some(u=>key(u)===key(t))));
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
    assert.ok(sites.every(t=>water.has(key(t))===(t.sector==='river')));
    assert.equal(griffinUnits.filter(u=>u.camp==='crown'&&['destroyer','warship'].includes(u.type)).length,3);
    for(const key of ['4,4','5,4','6,4','7,4','6,3','7,3','5,5','5,6'])assert.ok(water.has(key));
    for(const key of ['4,3','5,3','2,5','-1,5'])assert.ok(!water.has(key));
    assert.ok(GRIFFIN_FERRY_CELLS.every(p=>griffinBoard.surface.some(t=>key(t)===key(p)&&t.kind==='shallowWater')));
    const topo=buildRiverTopology(griffinBoard.rivers,griffinBoard.crossings);
    for(const [[aq,ar],[bq,br]] of [[[-2,-4],[-1,-4]],[[-1,-2],[0,-3]],[[0,0],[1,0]]]) {
        const a={q:aq,r:ar}, b={q:bq,r:br};
        assert.equal(topo.crossingsBySegment.get(sharedHexEdgeSegmentKey(a,b))?.[0]?.kind,'bridge');
        assert.equal(resolveMovementStep('infantry',a,b,{riverTopology:topo}).drainRemaining,false);
    }
    assert.equal(GRIFFIN_WALLS.length,4);
});

test('same-turn tower destruction opens after the whole action; failed rounds restore the same sites',()=>{
    const towers=GRIFFIN_TOWER_SITES.filter((spec,i)=>i===0||i===3||i===6).map(s=>({...s,hp:s.maxHp}));
    const clock=createGriffinClock(towers);
    for(let n=1;n<=2;n++) {clock.beginRound();clock.endRound();}
    clock.beginRound();
    assert.equal(clock.view.round,3);
    clock.damage(towers[0],150);clock.damage(towers[1],149);clock.damage(towers[2],120);
    assert.deepEqual(towers.map(t=>t.hp),[0,1,0]);
    assert.equal(clock.finishAction(),null);
    clock.endRound();
    assert.deepEqual(towers.map(t=>t.hp),[0,1,0]);
    assert.equal(clock.damage(towers[1],100),0,'cannot destroy the last tower during guard turns');
    const fixed=towers.map(t=>t.id);
    clock.beginRound();assert.deepEqual(towers.map(t=>t.hp),[150,150,120]);
    assert.deepEqual(towers.map(t=>t.id),fixed);
    for(const tower of towers)clock.damage(tower,999);
    assert.equal(clock.view.closed,true,'same attack splash still sees the closed ward');
    assert.deepEqual(clock.finishAction(),{first:true,round:4,reopenRound:7});
    assert.equal(clock.view.phase,2);
    assert.equal(clock.finishAction(),null);
    for(let n=5;n<=7;n++) {
        clock.endRound();clock.beginRound();
        assert.equal(clock.view.closed,n===7);
    }
    assert.deepEqual(towers.map(t=>t.hp),[150,150,120]);
    for(const tower of towers)clock.damage(tower,999);
    assert.deepEqual(clock.finishAction(),{first:false,round:7,reopenRound:10});
    for(let n=8;n<=11;n++) {
        clock.endRound();clock.beginRound({canReclose:false});
        assert.equal(clock.view.closed,false);
        assert.equal(clock.view.reopenRound,n<10?10:null);
    }
});

test('the capture reprisal cuts short only the current clock, even on the normal reclosure boundary',()=>{
    for(const capture of [1,2,3]) {
        const towers=[150,150,120].map(maxHp=>({maxHp}));
        const clock=createGriffinClock(towers);
        const breakTowers=()=>{
            for(const t of towers)clock.damage(t,t.hp);
            return clock.finishAction();
        };
        assert.equal(breakTowers().reopenRound,4);
        while(clock.view.round<capture) {clock.endRound();clock.beginRound();}
        clock.endRound();
        assert.equal(clock.reclosureDue(),capture===3);
        assert.equal(clock.reclosureDue(true),true);
        assert.deepEqual(towers.map(t=>t.hp),[0,0,0]);
        clock.beginRound({reprisal:true});
        assert.equal(clock.view.reopenRound,null);
        assert.equal(clock.view.closed,true);
        assert.deepEqual(towers.map(t=>t.hp),[150,150,120]);
        assert.equal(breakTowers().reopenRound,capture+4);
        for(let i=1;i<=3;i++) {
            clock.endRound();clock.beginRound();
            assert.equal(clock.view.closed,i===3);
        }
    }
});

test('tower site draws favour less crowded ground without becoming fixed; a reclose avoids the previous trio',()=>{
    const rng=createRng(0x6514), positions=Array.from({length:8},()=>GRIFFIN_TOWER_SITES[0]);
    const signature=sites=>sites.map(s=>s.id);
    const check=sites=>{
        assert.equal(sites.length,3);
        assert.equal(new Set(sites.map(s=>s.sector)).size,3);
        assert.equal(sites.filter(s=>s.sector==='river').length,1);
        assert.ok(sites.every((a,i)=>sites.slice(i+1).every(b=>distance(a,b)>=3)));
    };
    const first=chooseGriffinTowerSites(GRIFFIN_TOWER_SITES,positions,rng);
    check(first);
    assert.deepEqual(signature(first),signature(chooseGriffinTowerSites(GRIFFIN_TOWER_SITES,positions,createRng(0x6514))));
    const next=chooseGriffinTowerSites(GRIFFIN_TOWER_SITES,positions,rng,signature(first));
    check(next);
    assert.notDeepEqual(signature(next),signature(first));
    assert.deepEqual(signature(chooseGriffinTowerSites(first,positions,rng,signature(first))),signature(first),
        'retain the only safe triple if no other triple is available');
    assert.equal(chooseGriffinTowerSites(first.slice(0,2),positions,rng),null);
    const count=positions=>{
        const experiment=createRng(0x212);
        return Array.from({length:800},()=>chooseGriffinTowerSites(GRIFFIN_TOWER_SITES,positions,experiment))
            .filter(trio=>trio.includes(GRIFFIN_TOWER_SITES[0])).length;
    };
    const pressured=count([]),crowded=count(positions);
    assert.ok(crowded>0 && crowded<pressured*.70,{pressured,crowded});
});

test('mission outcome needs both captures and real boss defeat, independent stars and a non-overwriting route',()=>{
    assert.deepEqual(Object.keys(GRIFFIN_REQUIRED),['adrian','marcus']);
    const side={},outwork={camp:side},barracks={camp:side};
    assert.equal(canAdvanceGriffin({bossDefeated:false,outwork,barracks,crown:side}),false);
    assert.equal(canAdvanceGriffin({bossDefeated:true,outwork,barracks:{camp:{}},crown:side}),false);
    assert.equal(canAdvanceGriffin({bossDefeated:true,outwork,barracks,crown:side}),true);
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
    const state={tileMap,riverTopology:buildRiverTopology(griffinBoard.rivers,griffinBoard.crossings),
        _campaignBlockedEdges:new Set(GRIFFIN_WALLS.map(([a,b])=>canonicalHexEdgeKey(at(...a),at(...b))))};
    function connected(type,start,accept=()=>true){
        const seen=new Set([start]);
        for(const tile of seen)for(const [dq,dr] of HEX_NEIGHBORS){
            const to=at(tile.q+dq,tile.r+dr);
            if(to&&accept(to)&&resolveMovementStep(type,tile,to,state).allowed)seen.add(to);
        }
        return seen;
    }
    const [riverA,riverB]=GRIFFIN_TOWER_SITES.filter(t=>t.sector==='river');
    assert.ok(distance(riverA,riverB)>=3);
    const firingBanks=connected('archer',at(-8,1),isLandTile);
    const firingSitesFor=site=>[...firingBanks].filter(p=>distance(p,site)>0&&distance(p,site)<=2&&isLandTile(p));
    assert.ok(GRIFFIN_TOWER_SITES.every(t=>firingSitesFor(t).length>=2),'no tower may require a naval survivor');
    assert.ok(firingSitesFor(riverA).every(p=>distance(p,riverB)>2),'one cannon position must not cover both river towers');
    const batteries=griffinUnits.filter(u=>u.type==='shoreBattery'&&u.camp==='guard');
    assert.equal(batteries.length,2);
    assert.ok(batteries.every(u=>isCoastalLandTile(tileMap.get(key(u)),state)));
    const town=tileMap.get(key(GRIFFIN_SITES.bayTown)),port=tileMap.get(key(GRIFFIN_SITES.bayPort));
    const basin=connected('warship',port);
    assert.ok(basin.has(at(7,4)),'the western port must launch into the eastern estuary');
    const embark=resolveMovementStep('infantry',town,port,state);
    assert.ok(embark.allowed&&embark.embarking&&!embark.drainRemaining);
    const shore=resolveMovementStep('infantry',at(1,5),at(1,4),state);
    assert.ok(shore.allowed&&shore.embarking&&shore.drainRemaining);
    const land=resolveMovementStep('infantry',at(1,4),at(1,3),state);
    assert.ok(land.allowed&&land.disembarking);
    const ships=griffinUnits.filter(u=>['destroyer','warship'].includes(u.type));
    assert.ok(ships.every(ship=>basin.has(tileMap.get(key(ship)))),'tower must not isolate either fleet');
    assert.ok([riverA,riverB].every(t=>[...basin].some(p=>distance(t,p)===1)),'both sites stay in ship firing range');
});
