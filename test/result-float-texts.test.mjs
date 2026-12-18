import assert from 'node:assert/strict';
import test from 'node:test';
import {
    drainPendingFloatTexts, enqueueResultFloatText, flushFloatTexts, replayFloatTexts,
    withFloatTextImpactTiming
} from '../js/floatTexts.js';

const shield = {result:'shield', x:30, y:70, q:1, r:2};
const read = gs => drainPendingFloatTexts(gs) || [];

test('fortifications use the tool glyph plus actual name without a generic build label', () => {
    const gs={};
    for (const name of ['碉堡','战壕','高射机枪']) {
        enqueueResultFloatText({result:'fortificationBuilt',name,x:30,y:70,q:1,r:2},{gs,stagger:false});
    }
    assert.deepEqual(read(gs).map(f=>f.text),['🛠️碉堡','🛠️战壕','🛠️高射机枪']);
});

test('poison and imprisonment share the reverse condition-result interface', () => {
    const gs={}, point={x:12,y:40,q:1,r:0};
    enqueueResultFloatText({...point,result:'statusApplied',status:'poison',before:1,after:1},{gs});
    enqueueResultFloatText({...point,result:'statusApplied',status:'poison',before:1,after:3},{gs});
    enqueueResultFloatText({...point,result:'statusRemoved',status:'poison'},{gs});
    enqueueResultFloatText({...point,result:'statusRemoved',status:'imprison'},{gs});
    assert.deepEqual(read(gs).map(e=>e.text),['中毒','解除中毒','解除禁锢']);
});

test('action restoration uses one result label for every source', () => {
    const gs={};
    enqueueResultFloatText({result:'actAgain',x:30,y:70,q:1,r:2,delayMs:200},{gs,stagger:false});
    enqueueResultFloatText({result:'continueMoving',x:30,y:70,q:1,r:2,delayMs:200},{gs,stagger:false});
    assert.deepEqual(read(gs).map(entry=>[entry.kind,entry.text,entry.tone,Math.round(entry.delayMs)]),[
        ['status','再次行动','actAgain',200],['status','继续行动','continueMoving',200]
    ]);
});

test('card acquisition uses the same result text independently of card source', () => {
    const gs={};
    enqueueResultFloatText({result:'cardGained',x:30,y:70,q:1,r:2,delayMs:200},{gs,stagger:false});
    const [text]=read(gs);
    assert.deepEqual([text.kind,text.text,text.tone,text.q,text.r],['status','获得对策卡','card',1,2]);
});

test('a new shield displays its blue label and then the gain; the packet preserves both', () => {
    const gs={};
    enqueueResultFloatText({...shield, before:0, after:50, delayMs:1600}, {gs, stagger:false});
    const packet = read(gs);
    assert.deepEqual(packet.map(t=>[t.text,t.sign,t.value,Math.round(t.delayMs),t.tone]), [
        ['护盾',undefined,0,1600,undefined], [undefined,'+',50,2000,undefined]
    ]);
    const peer={};
    replayFloatTexts(packet,{gs:peer,startedAt:100});
    flushFloatTexts(1701,peer);
    assert.deepEqual(peer.shieldTexts.map(t=>t.text), ['护盾']);
    flushFloatTexts(2101,peer);
    assert.deepEqual(peer.shieldTexts.map(t=>t.value), [0,50]);
    assert.deepEqual(read(peer), []);
});

test('existing shield shows only deltas, duration expiry shows only the grey cue', () => {
    const gs={}, options={gs,stagger:false};
    for(const change of [
        {before:30,after:50}, {before:50,after:0,shieldImpact:true},
        {before:30,after:10,expired:true}, {before:0,after:0,expired:true}
    ]) enqueueResultFloatText({...shield,...change},options);
    const packet=read(gs);
    assert.deepEqual(packet.map(t=>[t.text,t.sign,t.value,t.tone]), [
        [undefined,'+',20,undefined], [undefined,'-',50,undefined], ['护盾失效',undefined,0,'muted']
    ]);
    assert.equal(packet[1].shieldImpact,true);
});

test('shared impact grouping does not merge shield cue into a number or erase its delay', () => {
    const gs={};
    withFloatTextImpactTiming(100,700,()=>{
        enqueueResultFloatText({...shield,before:0,after:25},{gs});
        enqueueResultFloatText({...shield,before:25,after:40},{gs});
        enqueueResultFloatText({...shield,result:'damage',amount:87,isCrit:true},{gs});
    });
    const packet=read(gs);
    assert.deepEqual(packet.map(t=>[t.kind,t.text,t.value,t.delayMs]),[
        ['shield','护盾',0,700], ['shield',undefined,40,1100], ['damage',undefined,87,700]
    ]);
    assert.equal(packet[2].isCrit,true);
});

test('tile cadence is isolated between states and between boards, but retained across in-match snapshot replacement',async()=>{
    const {createMatchState,resetMatchState}=await import('../engine/matchState.js');
    const point={q:762,r:543,x:54,y:91,result:'heal',amount:2};
    const match=createMatchState(), independent=createMatchState();
    enqueueResultFloatText({...point,delayMs:4000},{gs:match});
    drainPendingFloatTexts(match);
    enqueueResultFloatText(point,{gs:independent});
    assert.equal(drainPendingFloatTexts(independent)[0].delayMs,0);
    match.tiles=[...match.tiles];
    enqueueResultFloatText(point,{gs:match});
    assert.ok(drainPendingFloatTexts(match)[0].delayMs>=3900);
    resetMatchState(match);
    enqueueResultFloatText(point,{gs:match});
    assert.equal(drainPendingFloatTexts(match)[0].delayMs,0);
    const bare={tiles:[]};
    enqueueResultFloatText({...point,delayMs:4000},{gs:bare});
    drainPendingFloatTexts(bare);
    bare.tiles=[];
    enqueueResultFloatText(point,{gs:bare});
    assert.equal(drainPendingFloatTexts(bare)[0].delayMs,0);
});
