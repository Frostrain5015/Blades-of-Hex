import test from 'node:test';
import assert from 'node:assert/strict';
import { usePose, drawFlight } from '../js/cardPresentation.js';

const fx = {
    x:500, y:375, fromX:1080, fromY:670,
    phaseDuration:600, pauseDuration:500, duration:1600
};

test('本地展示从手牌原尺寸进入，远端亮牌始终居中且先露出牌背', () => {
    const local = { ...fx, isLocal:true };
    const start = usePose(local,0,false,1.2);
    assert.deepEqual([start.x,start.y,start.scale,start.turn],[1080,670,1.2,1]);
    assert.ok(usePose(fx,100,false,1).turn<0);
    assert.equal(usePose(fx,450,false,1).turn,1);
    for (let t=0;t<=1600;t+=10) {
        const remote = usePose(fx,t,false,1);
        assert.deepEqual([remote.x,remote.y],[500,375]);
        if (t>=600) assert.deepEqual(usePose(local,t,false,1.2),remote);
        if (t>=600 && t<=1100) assert.deepEqual([remote.scale,remote.turn,remote.fire],[1.3,1,0]);
    }
    assert.equal(usePose(local,1350,false,1).fire,.5);
    assert.equal(usePose(fx,1600,false,1).fire,1);
});

test('减少动态效果时不飞行或翻转，保留阅读时间并在结算前淡出', () => {
    for (const t of [0,300,600,1100,1350,1600]) {
        const pose = usePose({...fx,isLocal:true},t,true,1);
        assert.deepEqual([pose.x,pose.y,pose.angle,pose.turn],[500,375,0,1]);
        assert.equal(pose.alpha,t===0 || t===1600 ? 0 : t===1350 ? .5 : 1);
    }
});

test('抽牌从牌堆出发，翻面后落在当前手牌槽位', () => {
    const flight = { x:207,y:73,start:100,duration:460 };
    const context = {
        save(){}, restore(){}, rotate(){}, transform(){},
        translate(x,y){ this.center = [x,y]; }
    };
    const sides = [];
    for (const time of [100,560]) {
        drawFlight(context,flight,53,505,time,false,back=>sides.push(back));
        assert.deepEqual(context.center,time===100 ? [207,73] : [53,505]);
    }
    assert.deepEqual(sides,[true,false]);
});
