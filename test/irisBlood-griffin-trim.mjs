import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {launchBrowser} from './lib/helpers.mjs';
const server=await createServer({mode:'iris14-review',cacheDir:'.tmp-iris/vite-griffin-trim',server:{host:'127.0.0.1',port:0,hmr:false},logLevel:'error'});
await server.listen();
let browser;
try {
 browser=await launchBrowser();
 const p=await browser.newPage({viewport:{width:1440,height:880},reducedMotion:'reduce'});
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto(server.resolvedUrls.local[0]+'iris-blood#14');
 await p.locator('#enter').click();
 await p.locator('[data-launch="iris-14"]').click();
 await p.locator('.iris-theatre[data-scene="griffin-gate"] .skip').click();
 await p.waitForFunction(()=>!document.querySelector('.iris-theatre') && document.querySelector('#canvasStage')?.dataset.renderBackend);
 const info=await p.evaluate(async()=>{
  const {gameState:s}=await import('/js/state.js');
  const {getBoardCamera}=await import('/js/boardCamera.js');
  const {getBorderlessVisualGrid}=await import('/js/militaryMap.js');
  const {getBorderlessPaintBounds,getBorderlessTrimRows}=await import('/rules/boardLayout.js');
  const {buildBattlefieldSnapshot}=await import('/js/rendering/battlefieldSnapshot.js');
  const {getTerrainPaintBounds,renderTerrainSnapshot}=await import('/js/renderer.js');
  const cam=getBoardCamera(s),original=getBorderlessPaintBounds(s.tiles);
  const grid=getBorderlessVisualGrid(s.tiles,s.tileMap,getBorderlessTrimRows(s));
  const oldGrid=getBorderlessVisualGrid(s.tiles,s.tileMap);
  const next=buildBattlefieldSnapshot(s),r=grid.bounds,b=getTerrainPaintBounds();
  const layers=()=>{
    const g=document.createElement('canvas'),ratio=1.25;
    g.width=Math.ceil((r.right-r.left)*ratio);g.height=Math.ceil((r.bottom-r.top)*ratio);
    const c=g.getContext('2d',{willReadFrequently:true});
    c.setTransform(ratio,0,0,ratio,-r.left*ratio,-r.top*ratio);
    renderTerrainSnapshot(c,performance.now(),ratio);
    return {g,c,ratio};
  };
  window.probe={
    cam,s,r,pixels(side,factor){
      cam.reset();cam.zoomAt(500,375,factor);
      cam.dragBy(0,side*1e6);
      const {g,c,ratio}=layers(),alphas=[];
      for(let x=1;x<1000;x+=15){
        const w=cam.unproject(x,side>0?1:749);
        const ix=Math.round((w.x-r.left)*ratio),iy=Math.round((w.y-r.top)*ratio);
        if(ix<0||ix>=g.width||iy<0||iy>=g.height)throw Error('Camera exceeded paint bounds.');
        alphas.push(c.getImageData(ix,iy,1,1).data[3]);
      }
      return {min:Math.min(...alphas),zoom:cam.view.zoom,world:cam.unproject(500,side>0?0:750).y};
    }
  };
  return {base:[original.top,original.bottom],bounds:[b.top,b.bottom],camera:cam.bounds,grid:r,
    size:s.tiles.length,helper:getBorderlessTrimRows(s),
    openingWestern:s.tiles.filter(t=>t.unit?.camp===s.factions.crown && t.r<4).every(t=>cam.project(t.x,t.y).x>=0),
    westPortVisible:s.ports.some(port=>{
      const tile=s.tileMap.get(port.q+','+port.r);
      const pos=cam.project(tile.x,tile.y);
      return pos.x>=0 && pos.x<=1000 && pos.y>=0 && pos.y<=750;
    }),
    oldRows:[Math.min(...oldGrid.fillers.map(t=>t.r)),Math.max(...oldGrid.fillers.map(t=>t.r))],
    newRows:[Math.min(...grid.fillers.map(t=>t.r)),Math.max(...grid.fillers.map(t=>t.r))],
    dto:next.board.renderOnlyKeys.length,
    dtoMatches:grid.fillers.every(t=>next.board.renderOnlyKeys.includes(t.q+','+t.r))
  };
 });
 assert.equal(info.size,247);
 assert.equal(info.helper,1);
 assert.ok(info.openingWestern && info.westPortVisible);
 assert.deepEqual(info.newRows,[info.oldRows[0]+1,info.oldRows[1]-1]);
 assert.deepEqual(info.bounds,[info.base[0]+45,info.base[1]-45]);
 assert.deepEqual(info.camera,info.grid);
 assert.equal(info.dtoMatches,true);

 assert.deepEqual(await p.evaluate(()=>{
   const {cam}=probe;
   cam.reset();
   cam.dragBy(1e6,0);
   const left=cam.unproject(0,375).x;
   cam.dragBy(-1e6,0);
   const right=cam.unproject(1000,375).x;
   return [left,right].map(x=>Number(x.toFixed(5)));
 }),[info.grid.left,info.grid.right].map(x=>Number(x.toFixed(5))));
 for(const factor of [0.01,1.5,20])for(const side of [1,-1]){
   const r=await p.evaluate(([side,factor])=>probe.pixels(side,factor),[side,factor]);
   assert.ok(r.min>=140,'paint remains present even on antialiased hex seams');
   assert.ok(Math.abs(r.world-(side>0?info.bounds[0]:info.bounds[1]))<1e-6);
   if(factor===1.5)await p.screenshot({path:'.tmp-iris/griffin-paint-trim-'+(side>0?'north':'south')+'.png'});
 }
 // Also drive native pointer input, rather than only the camera methods above.
 await p.evaluate(()=>probe.cam.reset());
 const rect=await p.locator('#gameCanvas').boundingBox();
 const client=(x,y)=>[rect.x+x*rect.width/1000,rect.y+y*rect.height/750];
 const drag=async (from,to)=>{
   await p.mouse.move(...client(...from));
   await p.mouse.down();
   await p.mouse.move(...client(...to),{steps:8});
   await p.mouse.up();
 };
 await p.mouse.move(...client(500,375));
 await p.mouse.wheel(0,-1300);
 await p.waitForFunction(()=>probe.cam.view.zoom===3);
 await drag([510,75],[510,690]);
 await drag([510,75],[510,690]);
 assert.ok(Math.abs((await p.evaluate(()=>probe.cam.unproject(500,0).y))-info.bounds[0])<1e-6);
 await drag([510,690],[510,40]);
 await drag([510,690],[510,40]);
 await drag([510,690],[510,40]);
 assert.ok(Math.abs((await p.evaluate(()=>probe.cam.unproject(500,750).y))-info.bounds[1])<1e-6);
 assert.deepEqual(errors,[]);
 console.log('✓ Stage 14 alone trims one row north and south, keeps 247 playable hexes and the western opening visible, and pans to all four painted edges');
}finally{await browser?.close();await server.close();}
