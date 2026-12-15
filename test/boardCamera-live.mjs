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
    await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:false});

    // A content-authored map spans all four sides of the legacy world. Use
    // the real schema/runtime and compositor, not a stand-alone camera mock.
    const extra=await page.evaluate(async()=>{
        const {s}=boardProbe;
        const {resetGameState}=await import('/js/state.js');
        const {createDefaultLevel}=await import('/campaign/runtime/schema.js');
        const {scenarioFromConfig}=await import('/campaign/runtime/scenarioFromConfig.js');
        const {getPlayableBoardCoordinates}=await import('/rules/boardLayout.js');
        const {initInput}=await import('/js/input.js');
        const level=createDefaultLevel();
        level.board.layout='borderless';
        level.board.dimensions={columns:25,rows:17};
        const east=getPlayableBoardCoordinates(level.board).filter(t=>t.r===0).at(-1);
        level.board.cities=[{q:-8,r:0,districtId:1,camp:'player1'},{...east,districtId:2,camp:'player2'}];
        level.units=[];
        resetGameState();
        Object.assign(s,{campaignMode:true,campaignId:'__render-test__',scenarioId:'wide-tall',
            gameMode:'pve',commanderPhase:'done'});
        scenarioFromConfig(level).buildBattlefield();
        initInput();
        const target=s.tileMap.get(east.q+','+east.r), camera=boardProbe.camera();
        window.extraProbe={ target, camera };
        return {extent:camera.bounds, home:camera.home.zoom, x:target.x, tiles:s.tiles.length};
    });
    assert.equal(extra.tiles,25*17);
    assert.ok(extra.home<1 && extra.x>1000 && extra.extent.left<0 && extra.extent.top<0
        && extra.extent.right>1000 && extra.extent.bottom>750);
    await page.waitForFunction(backend=>backend!=='pixi-webgl' ||
        lastGPUView.renderer._terrainSprite?.x===extraProbe.camera.bounds.left,backend);
    await page.evaluate(()=>extraProbe.camera.zoomAt(500,375,10));
    const mouseCanReach=await page.evaluate(()=>{
        const {target,camera}=extraProbe;
        for(let i=0;i<3;i++)camera.dragBy(-650,0);
        const p=camera.project(target.x,target.y);
        return p.x>0&&p.x<1000&&p.y>0&&p.y<750;
    });
    assert.ok(mouseCanReach,'pan reaches a real tile outside the ordinary viewport');
    await frame();

    const worldPixels=await page.evaluate(async backend=>{
        const {board}=boardProbe, {target,camera}=extraProbe;
        const {renderGame,getTerrainPaintBounds}=await import('/js/renderer.js');
        const {battlefieldDelegation,setBattlefieldDelegation}=await import('/js/rendering/delegation.js');
        const saved={...battlefieldDelegation};
        const c=board.getContext('2d');
        const read=(width,height,sample)=>[[2,2],[width-3,2],[2,height-3],[width-3,height-3]]
            .map(([x,y])=>sample(x,y));
        const testGpu=backend==='pixi-webgl';
        const gpu=testGpu?(lastGPUView.renderer.canvas.getContext('webgl2')||lastGPUView.renderer.canvas.getContext('webgl')):null;
        const renderer=testGpu?lastGPUView.renderer:null;
        try {
            const {left,top,right,bottom}=getTerrainPaintBounds();
            const source=testGpu?renderer._terrainSource:null;
            const texture=testGpu?[renderer._terrainSprite.x,renderer._terrainSprite.y,source.width,source.height]:null;
            if(testGpu)renderer._app.render();
            const gpuCorners=gpu?read(gpu.drawingBufferWidth,gpu.drawingBufferHeight,(x,y)=>{
                const rgba=new Uint8Array(4);gpu.readPixels(x,y,1,1,gpu.RGBA,gpu.UNSIGNED_BYTE,rgba);return rgba[3];
            }):null;
            // Force the real CPU path and trace the cached border surfaces.
            setBattlefieldDelegation({terrain:false});
            const draw=c.drawImage,borderDest=[];
            c.drawImage=function(...args) {
                if(args.length===5 && args[3]>right-left && args[4]>bottom-top)borderDest.push(args.slice(1));
                return draw.apply(this,args);
            };
            try {renderGame();} finally {c.drawImage=draw;}
            const cpuCorners=read(board.width,board.height,(x,y)=>c.getImageData(x,y,1,1).data[3]);
            window.extraColor=()=> {
                if(!gpu)return null;
                const point=camera.project(target.x,target.y);
                const rgba=new Uint8Array(4);
                renderer._app.render();
                gpu.readPixels(Math.floor(point.x*gpu.drawingBufferWidth/1000),
                    Math.floor((750-point.y)*gpu.drawingBufferHeight/750),1,1,gpu.RGBA,gpu.UNSIGNED_BYTE,rgba);
                return [...rgba];
            };
            return {texture,gpuCorners,cpuCorners,borderDest,world:[left,top,right,bottom],beforeFade:window.extraColor()};
        } finally {setBattlefieldDelegation(saved);}
    },backend);
    assert.ok(worldPixels.cpuCorners.every(a=>a>220),JSON.stringify(worldPixels.cpuCorners));
    assert.ok(worldPixels.borderDest.some(([left,top,width,height])=>left<extra.extent.left && top<extra.extent.top
        && width>extra.extent.right-extra.extent.left && height>extra.extent.bottom-extra.extent.top));
    if(backend==='pixi-webgl'){
        assert.deepEqual(worldPixels.texture.slice(0,2),worldPixels.world.slice(0,2));
        assert.ok(worldPixels.texture[2]>1000 && worldPixels.texture[3]>750);
        assert.ok(worldPixels.gpuCorners.every(a=>a>220),JSON.stringify(worldPixels.gpuCorners));
        await page.evaluate(async()=>{
            const {updateDistrictColor}=await import('/js/gameLogic.js');
            updateDistrictColor(extraProbe.target,boardProbe.s.factions.player1);
        });
        await page.waitForFunction(()=>lastGPUView.renderer._terrainFade?.sprite?.alpha>.12);
        const blending=await page.evaluate(()=>{
            const fade=lastGPUView.renderer._terrainFade.sprite;
            return {alpha:fade.alpha,x:fade.x,y:fade.y,rgba:extraColor()};
        });
        assert.deepEqual([blending.x,blending.y],worldPixels.world.slice(0,2));
        assert.ok(blending.alpha<1 && blending.rgba[3]>235);
        await page.waitForFunction(()=>!lastGPUView.renderer._terrainFade);
        const after=await page.evaluate(()=>extraColor());
        const before=worldPixels.beforeFade;
        assert.ok(after[3]>235 && before[3]>235 && before.slice(0,3).some((value,i)=>Math.abs(value-after[i])>18),
            'capture colour changes on the same visible world cell beyond x=1000: '+before+' → '+after);
    }
    console.log('✓ extended world: outer hexes, CPU/GPU edge coverage, board borders and a capture crossfade beyond x=1000');
    assert.deepEqual(faults,[]);
    console.log('✓ live ordinary match, observer selection, edge pixels and three-player reset; renderer '+backend);
} finally {
    await browser?.close();
    await vite.close();
}
