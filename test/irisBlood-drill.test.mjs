import assert from 'node:assert/strict';
import test from 'node:test';
import { getPlayableBoardCoordinates } from '../rules/boardLayout.js';
import { HEX_NEIGHBORS } from '../rules/hex.js';
import { buildRiverTopology } from '../rules/hydrography.js';
import { resolveRiverMovement } from '../rules/movement.js';
import { beginExercise, checkColors, drillRating, takeFlag } from '../campaign/content/irisBlood/drillRules.js';
import { drillBoard, drillFlags, drillUnits, drillSpectators, drillFactions, DRILL_GALLERY_EDGE } from '../campaign/content/irisBlood/drillMap.js';
import { rollCall, command, rideOut, oath, orders } from '../campaign/content/irisBlood/drillScript.js';
import { griffinPreview } from '../campaign/atlas/griffinPreview.js';

test('the parade ground has six combat actors, two passable bridge edges and a fordable ditch',()=>{
    const cells=getPlayableBoardCoordinates(drillBoard);
    assert.equal(cells.length,117);
    const inside=p=>cells.some(c=>c.q===p.q && c.r===p.r);
    assert.ok([...drillUnits,...Object.values(drillFlags),...drillBoard.terrain].every(inside));
    assert.equal(drillUnits.filter(t=>t.camp==='crown' && t.id!=='marcus').length,3);
    assert.equal(drillUnits.filter(t=>t.camp==='guard').length,2);
    const marcus=drillUnits.find(t=>t.id==='marcus');
    const titus=drillUnits.find(t=>t.id==='titus');
    assert.deepEqual([marcus.type,marcus.rank,marcus.specializationKey],['cavalry',2,undefined]);
    assert.deepEqual([titus.type,titus.rank,titus.specializationKey],['infantry',1,'assaultInfantry']);
    const riverTopology=buildRiverTopology(drillBoard.rivers,drillBoard.crossings);
    const crossings=Array.from({length:9},(_,i)=>i-4).flatMap(q=>[q,q-1].map(col=>
        resolveRiverMovement({q,r:0},{q:col,r:1},{riverTopology})));
    assert.equal(crossings.filter(x=>x.kind==='bridge').length,2);
    assert.equal(crossings.filter(x=>x.drainRemaining).length,16);
    assert.ok(crossings.every(x=>!x.blocked));
    assert.equal(drillBoard.cities.length,3);
    assert.equal(drillBoard.autoDistricts,false);
    for (const city of drillBoard.cities) {
        assert.equal(city.hp,0);
        assert.equal(city.maxHp,0);
        assert.equal(city.income,false);
        assert.ok(inside(city));
    }
    assert.ok(drillUnits.every(t=>Math.abs(t.r)<DRILL_GALLERY_EDGE));
    assert.equal(drillSpectators.length,14);
    assert.equal(new Set(drillSpectators.map(t=>t.q+','+t.r)).size,14);
    assert.ok(drillSpectators.every(t=>inside(t) && Math.abs(t.r)===DRILL_GALLERY_EDGE && !t.canAct && t.camp==='neutral'));
    assert.equal(drillFactions.find(f=>f.id==='neutral').participatesInTurns,false);
    const map=griffinPreview({board:drillBoard,units:drillUnits,label:'陆军操场'});
    assert.equal([...map.matchAll(/data-city=/g)].length,3);
    assert.match(map,/陆军操场/);
    assert.doesNotMatch(map,/rider|狮鹫门|NaN/);
});

test('every field hex belongs to one connected district around its point, never the stands',()=>{
    const key=({q,r})=>q+','+r;
    const real=getPlayableBoardCoordinates(drillBoard);
    const authored=new Map(drillBoard.districts.map(p=>[key(p),p.districtId]));
    assert.deepEqual([...authored.keys()].sort(),real.filter(c=>Math.abs(c.r)<DRILL_GALLERY_EDGE).map(key).sort());
    assert.equal(authored.size,drillBoard.districts.length);
    for (const {q,r,districtId} of drillBoard.cities) {
        assert.equal(authored.get(key({q,r})),districtId);
        const seen=new Set([key({q,r})]), queue=[[q,r]];
        for (let i=0; i<queue.length; i++) {
            const [q,r]=queue[i];
            for (const [dq,dr] of HEX_NEIGHBORS) {
                const p={q:q+dq,r:r+dr}, k=key(p);
                if (authored.get(k)===districtId && !seen.has(k)) {
                    seen.add(k);queue.push([p.q,p.r]);
                }
            }
        }
        assert.equal(seen.size,[...authored.values()].filter(id=>id===districtId).length);
    }
    assert.match(command[0].text,/拿下中旗，线里这一片就归咱们/);
});

test('opponent checks, not empty squares or repeated callbacks, control the two-round clock',()=>{
    const field=beginExercise();
    assert.equal(checkColors(field),undefined);
    field.round++;
    assert.ok(takeFlag(field,'center','crown'));
    assert.equal(checkColors(field),'ride');
    assert.equal(field.held,1);
    assert.equal(checkColors(field),undefined);
    assert.equal(takeFlag(field,'center',null),false);
    assert.equal(takeFlag(field,'center','crown'),false);
    assert.equal(field.held,1);
    assert.ok(takeFlag(field,'center','guard'));
    assert.equal(field.held,0);
    assert.ok(takeFlag(field,'center','crown'));
    field.round++;
    assert.equal(checkColors(field),undefined, 'no second reserve wave on recapture');
    assert.equal(field.held,1);
    field.round++;
    assert.equal(checkColors(field),'won');
});

test('both optional stars are independent, and a recaptured west flag stays lost for scoring',()=>{
    const field=beginExercise();
    field.round=7;
    assert.equal(drillRating(field,true).stars,3);
    field.round=8;
    assert.equal(drillRating(field,true).stars,2);
    assert.ok(takeFlag(field,'west','guard'));
    assert.ok(takeFlag(field,'west','crown'));
    assert.equal(drillRating(field,true).stars,1);
    field.round=7;
    assert.equal(drillRating(field,true).stars,2);
    assert.deepEqual(drillRating(field,true).completedOptionalObjectives,['speed']);
    assert.equal(drillRating(field,false).stars,0);
});

test('the interlude respects retirement, an already defended camp, and the two halves of the oath',()=>{
    const tilt=rollCall.beats.at(-1);
    assert.match(tilt.text,/盔沿/);
    assert.equal(rideOut(true,false)[2].name,'提图斯');
    assert.equal(rideOut(false,true).some(b=>b.name==='提图斯'),false);
    assert.match(rideOut(false,true).at(-1).text,/稳住/);
    assert.match(rideOut(true,false).at(-1).text,/回去/);
    const wording=oath.beats.map(b=>b.text).join('');
    assert.match(wording,/第一枚朱印.*我效忠奥雷利亚.*奥雷利亚亦不负于我.*由谁来押印.*第二枚朱印/);
    assert.match(orders.beats.map(b=>b.text).join(''),/伊瑟渡.*只有你这一连/);
});
