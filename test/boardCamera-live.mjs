// Ordinary gameplay uses the same camera for input, terrain and Pixi overlays.
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { launchBrowser } from './lib/helpers.mjs';

const vite=await createServer({cacheDir:'.tmp-iris/vite-board-live',server:{host:'127.0.0.1',port:0,hmr:false},logLevel:'error'});
await vite.listen();
let browser;
try {
    browser=await launchBrowser();
    const page=await browser.newPage({viewport:{width:1360,height:950},deviceScaleFactor:1.25,reducedMotion:'reduce'});
    const faults=[];
    page.on('pageerror',error=>faults.push(error.message));
    await page.goto(vite.resolvedUrls.local[0],{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>document.querySelector('#canvasStage')?.dataset.renderBackend);
    const backend=await page.locator('#canvasStage').getAttribute('data-render-backend');
    await page.evaluate(async()=>{
        const {gameState:s,resetGameState,configureSkirmishState}=await import('/js/state.js');
        const {initMap}=await import('/js/gameLogic.js');
        const {initInput}=await import('/js/input.js');
        const {getBoardCamera}=await import('/js/boardCamera.js');
        const {screenShake}=await import('/js/effects.js');
        const {PixiBattlefieldRenderer}=await import('/js/rendering/PixiBattlefieldRenderer.js');
        const set=PixiBattlefieldRenderer.prototype.setBoardView;
        PixiBattlefieldRenderer.prototype.setBoardView=function(...v){
            window.lastGPUView={v,renderer:this};
            return set.apply(this,v);
        };
        const board=document.querySelector('#gameCanvas');
        const stage=document.querySelector('#canvasStage');
        window.boardProbe={
            s,board,stage,screenShake,
            camera:()=>getBoardCamera(s),
            setup(id,extra={}){
                resetGameState();
                configureSkirmishState({playerCount:extra.players??2});
                s.standardMapId=id;
                s.commanderPhase='done';
                s.gameMode=extra.mode??'pve';
                s._replayMode=extra.replay??false;
                initMap();
                Object.assign(s,{currentCamp:s.factions.player1});
                document.querySelector('#gameWrapper').style.display='';
                document.querySelector('#lobbyOverlay')?.style.setProperty('display','none');
                initInput();
            },
            client(x,y){
                const b=board.getBoundingClientRect();
                return [b.left+x*b.width/1000,b.top+y*b.height/750];
            },
            tileAt(key){
                const t=s.tileMap.get(key),p=getBoardCamera(s).project(t.x,t.y);
                return this.client(p.x,p.y);
            }
        };
        boardProbe.setup('crown-ring');
    });
    const canvas=page.locator('#gameCanvas');
    await canvas.waitFor({state:'visible'});
    const coord=(x,y)=>page.evaluate(([x,y])=>boardProbe.client(x,y),[x,y]);
    const cameraView=()=>page.evaluate(()=>({...boardProbe.camera().view}));
    const frame=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
    const drag=async (from,to)=>{
        await page.mouse.move(...await coord(...from));
        await page.mouse.down();
        await page.mouse.move(...await coord(...to),{steps:6});
        await page.mouse.up();
    };
    // Hide lobby through its real starting DOM, not from the game canvas.
    await page.evaluate(()=>{
        const wrapper=boardProbe.board.closest('#gameWrapper');
        for(const node of ['#homeOverlay','#mainMenu','#lobbyScreen','#lobbyContainer','#mainMenuOverlay','#loadingOverlay']){
            const el=document.querySelector(node);
            if(el&&!el.contains(wrapper))el.style.display='none';
        }
    });
    const focus=[420,335];
    await page.mouse.move(...await coord(...focus));
    await page.mouse.wheel(0,-1150);
    await page.waitForFunction(()=>boardProbe.camera().view.zoom>2);
    const atZoom=await cameraView();
    assert.equal(atZoom.zoom,3);
    const actualAnchor=await page.evaluate(([x,y])=>boardProbe.camera().unproject(x,y),focus);
    assert.ok(Math.hypot(actualAnchor.x-focus[0],actualAnchor.y-focus[1])<2);
    await drag([710,500],[515,365]);
    const afterDrag=await cameraView();
    assert.ok(afterDrag.x>atZoom.x+40 && afterDrag.y>atZoom.y+30);
    assert.equal(await page.evaluate(()=>boardProbe.s.selectedTile?.q??null),null,'drag cannot issue a board click');
    await frame();
    if(backend==='pixi-webgl'){
        const gpu=await page.evaluate(()=>{
            const { renderer }=lastGPUView;
            const camera=boardProbe.camera();
            const origin=camera.project(0,0);
            return [renderer._root.scale.x,renderer._root.x,renderer._root.y,camera.view.zoom,origin.x,origin.y];
        });
        assert.deepEqual(gpu.slice(0,3),gpu.slice(3),'Pixi and Canvas camera stay aligned');
    }
    await page.evaluate(()=>{boardProbe.s._replayMode=true;});
    const visibleKey=await page.evaluate(()=>{
        const {s}=boardProbe;
        const c=boardProbe.camera();
        return s.tiles.filter(t=>t.unit).find(t=>{const p=c.project(t.x,t.y);return p.x>200&&p.x<800&&p.y>180&&p.y<570;}).q;
    });
    const key=await page.evaluate(q=>{
        const c=boardProbe.camera();
        const t=boardProbe.s.tiles.find(t=>t.unit&&t.q===q&&(()=>{const p=c.project(t.x,t.y);return p.x>200&&p.x<800&&p.y>180&&p.y<570;})());
        return t.q+','+t.r;
    },visibleKey);
    await page.mouse.click(...await page.evaluate(key=>boardProbe.tileAt(key),key));
    assert.equal(await page.evaluate(()=>{const t=boardProbe.s.selectedTile;return t&&t.q+','+t.r;}),key,
        'zoomed replay/observer clicks inspect the exact board hex');
    // Extreme pushes at fixed zoom still only reveal the painted home viewport.
    for(const destination of [[35,35],[960,720]]){
        for(let i=0;i<6;i++)await drag([500,375],destination);
        const corners=await page.evaluate(()=>[[0,0],[1000,0],[0,750],[1000,750]].map(([x,y])=>boardProbe.camera().unproject(x,y)));
        assert.ok(corners.every(p=>p.x>=-1e-7&&p.y>=-1e-7&&p.x<=1000+1e-7&&p.y<=750+1e-7));
        await frame();
        const opaque=await page.evaluate(backend=>{
            const read = (width,height,sample) => [[2,2],[width-3,2],[2,height-3],[width-3,height-3]]
                .map(([x,y])=>sample(x,y));
            if (backend !== 'pixi-webgl') {
                const {board}=boardProbe,c=board.getContext('2d');
                return read(board.width,board.height,(x,y)=>c.getImageData(x,y,1,1).data[3]);
            }
            const {renderer}=lastGPUView;
            const gpu=renderer.canvas.getContext('webgl2') || renderer.canvas.getContext('webgl');
            renderer._app.render(); // read before the GPU's next implicit default-framebuffer clear
            return read(gpu.drawingBufferWidth,gpu.drawingBufferHeight,(x,y)=>{
                const rgba=new Uint8Array(4);
                gpu.readPixels(x,y,1,1,gpu.RGBA,gpu.UNSIGNED_BYTE,rgba);
                return rgba[3];
            });
        },backend);
        assert.ok(opaque.every(alpha=>alpha>235),'no transparent viewport edges: '+JSON.stringify(opaque));
    }
    await page.evaluate(()=>boardProbe.setup('crown-ring',{players:3,mode:'training'}));
    assert.equal((await cameraView()).zoom,1,'same-map new match starts at home');
    assert.ok(await page.evaluate(()=>boardProbe.s.isThreePlayer));
    // Real Chromium touch events: pinch zoom must not leave a synthetic tap.
    const cdp=await page.context().newCDPSession(page);
    await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
    const touchPair=async (distance)=> {
        const left=await coord(500-distance,375),right=await coord(500+distance,375);
        return [left,right].map(([x,y],id)=>({x,y,id}));
    };
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:await touchPair(68)});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:await touchPair(142)});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await page.waitForFunction(()=>boardProbe.camera().view.zoom>1.75);
    assert.equal(await page.evaluate(()=>boardProbe.s.selectedTile),null);
    assert.deepEqual(faults,[]);
    console.log('✓ live ordinary match, observer selection, edge pixels and three-player reset; renderer '+backend);
} finally {
    await browser?.close();
    await vite.close();
}
