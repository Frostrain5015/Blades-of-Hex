import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fordBoard, fordUnits, fordFactions, FORD_MORTARS, FORD_VETERANS, FORD_DOCK, FORD_RUNES, FORD_WEST_WAVES, FORD_WIN_ROUND, FORD_OCCUPIED_NORTH, FORD_OCCUPIED_DISTRICT } from '../campaign/content/irisBlood/fordMap.js';
import { fordTimeLeft, fordExpired, fordStars, fordCappedDamage, fordBarrageDelay, planFordSalvo } from '../campaign/content/irisBlood/fordRules.js';
import { getPlayableBoardCoordinates } from '../rules/boardLayout.js';
import { hexDistance, HEX_NEIGHBORS } from '../rules/hex.js';

const k=({q,r})=>q+','+r;
test('the chartered retreat uses one winding road, dry dock, broad river and reusable native board',()=>{
    const grid=getPlayableBoardCoordinates(fordBoard);
    assert.equal(grid.length,247);
    const all=new Set(grid.map(k)), wet=new Map(fordBoard.surface.map(p=>[k(p),p.kind]));
    assert.ok(fordUnits.every(u=>all.has(k(u))));
    assert.equal(new Set(fordUnits.map(k)).size,fordUnits.length);
    assert.ok(FORD_DOCK.every(t=>!wet.has(k(t))));
    const occupied=new Set(FORD_OCCUPIED_NORTH.map(k));
    assert.ok(occupied.size>=35 && occupied.has('3,-3') && occupied.has('4,-4'));
    const portCity=fordBoard.cities.find(c=>c.districtId===4);
    assert.equal(portCity.radius,0);
    assert.equal(portCity.footprint,undefined);
    assert.deepEqual(fordBoard.districts.filter(p=>p.districtId===4).map(k),['7,-1','8,-1','9,-1']);
    assert.ok(FORD_DOCK.filter(t=>occupied.has(k(t))).length>=3,'other boarding apron tiles do not become a larger city');
    assert.ok(fordBoard.cities.every(c=>!occupied.has(k(c))&&c.districtId!==FORD_OCCUPIED_DISTRICT));
    const reached=[FORD_OCCUPIED_NORTH[0]], visited=new Set(reached.map(k));
    for(const p of reached)for(const [dq,dr] of HEX_NEIGHBORS) {
        const next={q:p.q+dq,r:p.r+dr}, nk=k(next);
        if(occupied.has(nk)&&!visited.has(nk)){visited.add(nk);reached.push(next);}
    }
    assert.equal(visited.size,occupied.size);
    assert.equal(FORD_MORTARS.length,4);
    assert.deepEqual(FORD_MORTARS.map(t=>t.q),[-9,-4,1,6]);
    assert.ok(FORD_MORTARS.every(t=>t.r===4&&!wet.has(k(t))&&wet.get(k({q:t.q,r:t.r-1}))==='shallowWater'));
    assert.ok(FORD_MORTARS.every(t=>!fordBoard.terrain.some(p=>k(p)===k(t))));
    assert.deepEqual(fordBoard.fortifications.filter(p=>p.r>=4).map(k),FORD_MORTARS.map(k));
    assert.ok(FORD_MORTARS.every(m=>fordUnits.some(u=>u.id===m.id&&k(u)===k(m))));
    for(const p of fordBoard.surface) {
        if(HEX_NEIGHBORS.some(([dq,dr])=>all.has(k({q:p.q+dq,r:p.r+dr}))&&!wet.has(k({q:p.q+dq,r:p.r+dr}))))
            assert.equal(p.kind,'shallowWater');
    }
    assert.equal(wet.get('-6,2'),'deepWater');
    const roadKeys=new Set(fordBoard.roads[0].cells.map(p=>p.join()));
    assert.equal(FORD_RUNES.length,2);
    assert.ok(FORD_RUNES.every(t=>roadKeys.has(k(t))&&!wet.has(k(t))));
    assert.ok(FORD_WEST_WAVES.every(w=>w.members.every(([, ,q,r])=>all.has(k({q,r})))));
    assert.equal(fordUnits.find(u=>u.id==='rufus').r>=4,true);
    assert.ok(!fordBoard.bridge?.length);
    const path=fordBoard.roads[0].cells.map(([q,r])=>({q,r,s:-q-r}));
    assert.ok(path.slice(1).every((p,i)=>hexDistance(p,path[i])===1 && !wet.has(k(p))));
    assert.ok(fordBoard.terrain.filter(t=>t.type==='mountain').length>20);
    assert.equal(fordFactions.find(f=>f.id==='fleet').participatesInTurns,false);
});
test('ten inclusive rounds and two optional profits',()=>{
    assert.equal(FORD_WIN_ROUND,10);
    assert.equal(fordTimeLeft(1),10);
    assert.equal(fordTimeLeft(8),3);
    assert.equal(fordTimeLeft(10),1);
    assert.equal(fordExpired(FORD_WIN_ROUND-1),false);
    assert.equal(fordExpired(FORD_WIN_ROUND),true);
    for(const [a,b] of [[false,false],[false,true],[true,false],[true,true]]) {
        assert.equal(fordStars(true,{veterans:a,cutoff:b}),1+Number(a)+Number(b));
        assert.equal(fordStars(false,{veterans:a,cutoff:b}),0);
    }
});
test('four guns reload three times; only the active front and the quay are shelled',()=>{
    const at=(q,r)=>({q,r,s:-q-r,x:38*(q+r/2)});
    const guns=FORD_MORTARS.map(({id,q,r})=>({id,tile:at(q,r)}));
    const units=Array.from({length:7},(_,i)=>({id:'unit-'+i,hp:150,tile:at(i-6,-1)}));
    const empty=Array.from({length:15},(_,i)=>at(i-7,-3));
    const fleet={id:'fleet',hp:150,tile:at(7,0)};
    const quay=[at(8,1),at(9,0),at(8,-1)];
    const rng={int:n=>3%n};
    const plan=planFordSalvo(guns,units,empty,new Set(),rng,{harborScenery:quay,fleetTarget:fleet});
    assert.equal(plan.length,12);
    assert.deepEqual(plan.map(p=>p.batch),[0,0,0,0,1,1,1,1,2,2,2,2]);
    assert.deepEqual(plan.map(p=>fordBarrageDelay(p.batch,p.barrel)),[0,95,190,285,660,755,850,945,1320,1415,1510,1605]);
    for(const gun of guns)assert.equal(plan.filter(p=>p.gun===gun).length,3);
    assert.deepEqual(plan.filter(p=>p.unit).length,6);
    assert.equal(new Set(plan.filter(p=>p.unit).map(p=>p.unit)).size,6);
    assert.equal(plan.filter(p=>p.unit===fleet).length,1);
    assert.ok(plan.filter(p=>p.sector==='quay').every(p=>p.gun===guns[3]&&(p.tile===fleet.tile||quay.includes(p.tile))));
    assert.ok(plan.filter(p=>p.sector==='north').every(p=>p.gun!==guns[3]&&(p.unit||p.tile.q<=1)));
    for(const b of [0,1,2]) {
        const targets=plan.filter(p=>p.sector==='north'&&p.batch===b);
        assert.ok(targets.slice(1).every((p,i)=>p.tile.x>=targets[i].tile.x));
    }
    const afterLoss=planFordSalvo(guns.slice(1),units,empty,new Set(),rng,{harborScenery:quay,fleetTarget:fleet});
    assert.equal(afterLoss.length,9);
    assert.deepEqual(afterLoss.map(p=>p.barrel),[1,2,3,1,2,3,1,2,3]);
    assert.equal(planFordSalvo(guns.slice(0,3),units,empty,new Set(),rng,{harborScenery:quay,fleetTarget:fleet})
        .filter(p=>p.sector==='quay').length,0);
    assert.equal(fordCappedDamage(180,999),40);
    assert.equal(fordCappedDamage(100,28),22);
    assert.equal(fordCappedDamage(100,12),12);
    assert.equal(fordCappedDamage(100,0),0);
    assert.equal(FORD_VETERANS.length,2);

    const wide=Array.from({length:19},(_,i)=>at(i-9,i%2?-1:-4));
    const westPack=Array.from({length:2},(_,i)=>({id:'west-'+i,hp:100,tile:at(-9+i,-2)}));
    const nearWest=planFordSalvo(guns,westPack,wide,new Set(),rng,{harborScenery:quay,fleetTarget:fleet});
    assert.equal(nearWest.length,12);
    assert.equal(nearWest.filter(p=>p.unit).length,3);
    assert.ok(nearWest.filter(p=>p.sector==='north').every(p=>p.tile.q<=-6),
        'the whole western column focuses on the real fight, never the empty east');
    assert.ok(nearWest.filter(p=>p.sector==='quay').every(p=>p.tile.q>=7));
});
