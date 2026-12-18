import assert from 'node:assert/strict';
import test from 'node:test';
import { createCombatResultPainter } from '../js/rendering/combatResultPainter.js';

function fixture(options={}) {
    const calls=[], fonts=new Map();
    const makeContext=surface=>({
        textBaseline:'alphabetic',canvas:surface,
        save(){},restore(){},translate(...args){calls.push(['translate',surface,...args]);},
        scale(){},setTransform(){},measureText(){return {width:40,actualBoundingBoxLeft:20,
            actualBoundingBoxRight:21,actualBoundingBoxAscent:12,actualBoundingBoxDescent:2};},
        strokeText(...args){calls.push(['stroke',surface,...args,this.lineWidth,this.strokeStyle]);},
        fillText(...args){calls.push(['fill',surface,...args,this.font,this.fillStyle]);},
        drawImage(...args){calls.push(['blit',surface,...args]);}
    });
    const board=makeContext('board');
    let created=0;
    const painter=createCombatResultPainter({
        ...options,fonts:{addEventListener:(event,fn)=>fonts.set(event,fn)},
        canvasFactory:()=>{const surface={id:++created};surface.getContext=()=>makeContext(surface);return surface;}
    });
    return {painter,board,calls,fonts};
}

test('one stable outline raster serves many positions without copying time, scale, or coordinates',()=>{
    const {painter,board,calls}=fixture();
    painter.beginFrame(1);
    for(let n=0;n<35;n++)painter.draw(board,'士气上升',24+n,40+n,'#84d930',14);
    const rasters=calls.filter(row=>row[0]==='stroke'||row[0]==='fill');
    const blits=calls.filter(row=>row[0]==='blit');
    assert.equal(rasters.length,2);
    assert.equal(blits.length,35);
    assert.ok(blits.every(row=>row[2]===blits[0][2]));
    assert.deepEqual(rasters[0].slice(5),[1.6,'#22202a']);
    assert.match(rasters[1][5],/bold 14px "Noto Serif SC"/);
    assert.equal(blits[1][3]-blits[0][3],1);
    assert.equal(blits[1][4]-blits[0][4],1);
    painter.beginFrame(1);
    painter.draw(board,'士气上升',40,60,'#84d930',14,undefined,1.16);
    assert.ok(Math.abs(calls.at(-1)[5]-blits[0][5]*1.16)<1e-8);
});

test('DPR, font loads and bounded eviction cannot leave stale/overlarge bitmaps',()=>{
    const {painter,board,calls,fonts}=fixture({maxSprites:2,maxPixels:20000});
    const strokeCount=()=>calls.filter(row=>row[0]==='stroke').length;
    painter.beginFrame(1);
    painter.draw(board,'A',0,0,'#fff',16);
    painter.draw(board,'B',0,0,'#fff',16);
    painter.draw(board,'A',0,0,'#fff',16); // make B oldest
    painter.draw(board,'C',0,0,'#fff',16);
    painter.draw(board,'B',0,0,'#fff',16);
    assert.equal(strokeCount(),4);
    fonts.get('loadingdone')();
    painter.draw(board,'B',0,0,'#fff',16);
    assert.equal(strokeCount(),5);
    painter.beginFrame(2);
    painter.draw(board,'B',0,0,'#fff',16);
    assert.equal(strokeCount(),6);
    painter.beginFrame(8);
    painter.draw(board,'B',0,0,'#fff',16);
    assert.equal(calls.filter(row=>row[0]==='stroke').at(-1)[1],'board','extreme zoom uses original vector paint');
});

test('cold one-off labels over the allocation quota still render that same frame',()=>{
    const {painter,board,calls}=fixture({maxNewPerFrame:1});
    painter.beginFrame(1);
    painter.draw(board,'-77',0,0,'#fff',16);
    painter.draw(board,'-88',0,0,'#fff',16);
    assert.ok(calls.some(row=>row[0]==='fill'&&row[1]==='board'&&row[2]==='-88'));
    painter.beginFrame(1);
    painter.draw(board,'-88',0,0,'#fff',16);
    assert.equal(calls.at(-1)[0],'blit');
});
