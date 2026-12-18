import test from 'node:test';
import assert from 'node:assert/strict';
import { createPhysicalCriticalImpactLayer } from '../js/rendering/physicalCriticalImpact.js';

const fixture = {x:100,y:150,fromX:50,fromY:150,q:2,r:3,at:100};
function context() {
    const operations = [];
    const ctx = new Proxy({globalAlpha:0.8}, {
        get(props,key) {
            if (key in props) return props[key];
            return (...args) => operations.push([key,...args]);
        },
        set(props,key,val) {
            props[key] = val;
            operations.push([key,val]);
            return true;
        }
    });
    return {ctx,operations};
}

test('an assault makes one directional, pinned cut and then dissipates into sparks', () => {
    const layer = createPhysicalCriticalImpactLayer();
    assert.equal(layer.add(fixture),true);
    const pre = context();
    layer.draw(pre.ctx,99);
    assert.equal(pre.operations.length,0);
    assert.equal(layer.size,1);
    const peak = context();
    layer.draw(peak.ctx,152);
    assert.deepEqual(peak.operations.find(([op])=>op==='rotate'),['rotate',0]);
    assert.equal(peak.operations.filter(([op])=>op==='bezierCurveTo').length,6); // three contours, one cut
    const after = context();
    layer.draw(after.ctx,300);
    assert.ok(after.operations.some(([op])=>op==='lineTo'));
    assert.ok(!after.operations.some(([op])=>op==='bezierCurveTo'));
    layer.draw(context().ctx,392);
    assert.equal(layer.size,0);
});

test('projectile contacts are compact shot wedges, rotated from the projectile source', () => {
    const layer = createPhysicalCriticalImpactLayer();
    layer.add({...fixture,fromX:100,fromY:200,kind:'shot'});
    const {ctx,operations}=context();
    layer.draw(ctx,142);
    assert.deepEqual(operations.find(([op])=>op==='rotate'),['rotate',-Math.PI/2]);
    assert.ok(operations.some(([op])=>op==='lineTo'));
    assert.ok(!operations.some(([op])=>op==='bezierCurveTo'));
    assert.ok(!operations.some(([op])=>/gradient/i.test(op)));
});

test('quiet motion shows only a still arc; hidden coordinates never paint; queue expires and clears', () => {
    const layer = createPhysicalCriticalImpactLayer();
    layer.add({...fixture,reducedMotion:true});
    const hidden=context();
    layer.draw(hidden.ctx,110,(q,r)=>{assert.deepEqual([q,r],[2,3]);return false;});
    assert.equal(hidden.operations.length,0);
    const a=context(),b=context();
    layer.draw(a.ctx,118);
    layer.draw(b.ctx,235);
    const geometry = ops => ops.filter(([op])=>op==='ellipse'||op==='translate'||op==='rotate');
    assert.deepEqual(geometry(a.operations),geometry(b.operations));
    assert.equal(geometry(a.operations).filter(([op])=>op==='ellipse').length,1);
    assert.ok(!a.operations.some(([op])=>op==='lineTo'));
    layer.draw(context().ctx,276);
    assert.equal(layer.size,0);
    for(let i=0;i<90;i++) layer.add(fixture);
    assert.equal(layer.size,32);
    layer.clear();
    assert.equal(layer.size,0);
    assert.equal(layer.add({...fixture,x:NaN}),false);
});
