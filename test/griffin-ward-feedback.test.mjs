import test from 'node:test';
import assert from 'node:assert/strict';
import {presentGriffinWardChanges} from '../campaign/content/irisBlood/griffinWardFeedback.js';
import {WARD_SCAN_START,WARD_SCAN_MS} from '../campaign/content/irisBlood/griffinVaroArt.js';

const hex=(q,unit={hp:100})=>({q,r:0,x:q*40,y:0,unit});
test('group ward only announces changed occupied hexes, without touching personal shields',()=>{
    const crown={hp:45,_shield:30,camp:'crown'};
    const guard={hp:50,_shield:80,camp:'guard'};
    const east=hex(4,crown), west=hex(1,guard), retained=hex(5);
    const south=hex(0,null),down=hex(2,{hp:0});
    const full=new Set([retained,east,west,south,down]), partial=new Set([retained]);
    const gs={};
    presentGriffinWardChanges(gs,null,full);
    assert.equal(gs._pendingFloatTexts,undefined);
    const opening={};
    presentGriffinWardChanges(opening,null,full,{opening:true,quiet:true});
    assert.deepEqual(opening._pendingFloatTexts.map(f=>[f.q,f.text]),[[1,'护盾'],[4,'护盾'],[5,'护盾']]);
    presentGriffinWardChanges(opening,full,full,{opening:true});
    assert.equal(opening._pendingFloatTexts.length,3);
    presentGriffinWardChanges(gs,full,partial,{quiet:true});
    assert.deepEqual(gs._pendingFloatTexts.map(f=>[f.q,f.text,f.tone,f.value,Boolean(f.shieldImpact)]),
        [[1,'护盾失效','muted',0,false],[4,'护盾失效','muted',0,false]]);
    assert.ok(gs._pendingFloatTexts[0].delayMs<gs._pendingFloatTexts[1].delayMs);
    assert.deepEqual([crown._shield,guard._shield],[30,80]);
    const restored={};
    presentGriffinWardChanges(restored,partial,full,{recast:true});
    assert.deepEqual(restored._pendingFloatTexts.map(f=>[f.q,f.text,f.value,Math.round(f.delayMs)]),
        [[1,'护盾',0,WARD_SCAN_START],[4,'护盾',0,WARD_SCAN_START+WARD_SCAN_MS]]);
    presentGriffinWardChanges(restored,full,full,{recast:true});
    assert.equal(restored._pendingFloatTexts.length,2);
});
