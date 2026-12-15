import test from 'node:test';
import assert from 'node:assert/strict';
import { createBoardCamera, getBoardCamera, resetBoardCamera } from '../js/boardCamera.js';
import { axialToBoardPixel, getViewportHexCoordinates, isPointInBoardHex } from '../rules/boardLayout.js';
import { BOARD_RULES } from '../rules/constants.js';

const {logicalWidth:W,logicalHeight:H}=BOARD_RULES;
const epsilon=1e-7;
const near=(x,y)=>assert.ok(Math.abs(x-y)<epsilon,x+' vs '+y);
const samePoint=(p,q)=>{near(p.x,q.x);near(p.y,q.y);};
const pixels=({q,r})=>({q,r,...axialToBoardPixel(q,r)});
const real=getViewportHexCoordinates().map(pixels);
const visual=getViewportHexCoordinates({includePartial:true}).map(pixels);
const box={left:0,top:0,right:W,bottom:H};
const viewportCorners=[[0,0],[W,0],[0,H],[W,H]];
const makeState=(layout='borderless',tiles=[...real])=>({
    boardLayout:layout,tiles,tileMap:new Map(tiles.map(tile=>[tile.q+','+tile.r,tile]))
});

function assertBounds(camera,bounds=box) {
    for(const [x,y] of viewportCorners) {
        const point=camera.unproject(x,y);
        assert.ok(point.x>=bounds.left-epsilon && point.x<=bounds.right+epsilon &&
            point.y>=bounds.top-epsilon && point.y<=bounds.bottom+epsilon,JSON.stringify(point));
    }
}

test('ordinary home is identity; zoom stays anchored and drag is expressed in logical screen pixels',()=>{
    const c=createBoardCamera(),point={x:W*.4,y:H*.42};
    assert.deepEqual(c.view,{x:W/2,y:H/2,zoom:1,dx:0,dy:0});
    assert.equal(c.dragBy(500,100),false);
    assert.equal(c.zoomAt(point.x,point.y,1.25),true);
    samePoint(c.unproject(point.x,point.y),point);
    samePoint(c.project(point.x,point.y),point);
    c.dragBy(25,-18);
    samePoint(c.project(point.x,point.y),{x:point.x+25,y:point.y-18});
    assert.equal(c.zoomAt(W/2,H/2,100),true);
    assert.equal(c.view.zoom,3);
    assert.equal(c.zoomAt(W/2,H/2,2),false);
    for(const factor of [0,-1,Infinity,NaN]) assert.equal(c.zoomAt(50,50,factor),false);
    c.zoomAt(W,H,1/40);
    assert.deepEqual(c.view,c.home);
});

test('borderless corners always stay over rendered hexes, and all four original edges are reachable',()=>{
    const c=getBoardCamera(makeState());
    assertBounds(c);
    for(const gain of [1.03,1.5,3]) {
        c.reset();c.zoomAt(W/2,H/2,gain);
        for(const [dx,dy,edge] of [[1e8,1e8,[0,0]],[-1e8,1e8,[W,0]],
            [1e8,-1e8,[0,H]],[-1e8,-1e8,[W,H]]]) {
            c.dragBy(dx,dy);
            assertBounds(c);
            samePoint(c.unproject(...edge),{x:edge[0],y:edge[1]});
            for(const [x,y] of viewportCorners) {
                const at=c.unproject(x,y);
                assert.ok(visual.some(tile=>isPointInBoardHex(at.x,at.y,tile)),JSON.stringify(at));
            }
        }
    }
});

test('scripted pans stay within paint bounds even through a chequered sweep and shifted optics',()=>{
    const c=createBoardCamera(),from={x:-200,y:420,zoom:.4,dx:-26,dy:10};
    const to={x:1400,y:-530,zoom:4.7,dx:30,dy:-120};
    for(let i=0;i<=100;i++) {
        c.pan(from,to,i/100);
        assertBounds(c);
    }
    const point={x:500,y:120};
    samePoint(c.unproject(...Object.values(c.project(point.x,point.y))),point);
    const {x,y,dx,dy,zoom}=c.view;
    const calls=[];
    c.transform({translate:(a,b)=>calls.push(['translate',a,b]),scale:(a,b)=>calls.push(['scale',a,b])});
    assert.deepEqual(calls,[['translate',W/2+dx,H/2+dy],['scale',zoom,zoom],['translate',-x,-y]]);
});

test('framed play stays near the tile area at high zoom without cropping the identity home',()=>{
    const tiny=makeState('hex',[pixels({q:0,r:0})]);
    const c=getBoardCamera(tiny);
    samePoint(c.project(0,0),{x:0,y:0});
    assertBounds(c);
    c.zoomAt(W/2,H/2,3);
    c.dragBy(1e8,1e8);
    samePoint(c.unproject(W/2,H/2),{x:W/2-60,y:H/2-60});
    assertBounds(c);
    c.dragBy(-1e8,-1e8);
    samePoint(c.unproject(W/2,H/2),{x:W/2+60,y:H/2+60});
    assertBounds(c);
});

test('same-board multiplayer snapshots preserve client camera; reset or changed topology uses a fresh one',()=>{
    const s=makeState();
    const c=getBoardCamera(s);
    c.zoomAt(W/2,H/2,3);
    Object.assign(s,makeState('borderless',real.map(tile=>({...tile})).reverse()));
    assert.equal(getBoardCamera(s),c);
    resetBoardCamera(s);
    assert.notEqual(getBoardCamera(s),c);
    assert.equal(getBoardCamera(s).view.zoom,1);
    const framed=getBoardCamera(s);
    Object.assign(s,makeState('borderless',real.slice(1)));
    assert.notEqual(getBoardCamera(s),framed);
    const override={view:{zoom:0.77}};
    s._campaignCamera=override;
    assert.equal(getBoardCamera(s),override);
    delete s._campaignCamera;
    s.tiles=[];
    assert.equal(getBoardCamera(s),null);
});
