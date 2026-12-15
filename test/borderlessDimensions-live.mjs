import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { launchBrowser } from './lib/helpers.mjs';
import { axialToBoardPixel } from '../rules/boardLayout.js';
import { createDefaultLevel } from '../campaign/runtime/schema.js';

const vite=await createServer({
    cacheDir:'node_modules/.vite-borderless-dimensions',
    server:{host:'127.0.0.1',port:0,hmr:false},logLevel:'error'
});
let browser;
try {
    await vite.listen();
    browser=await launchBrowser();
    const page=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1.5});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(vite.resolvedUrls.local[0],{waitUntil:'domcontentloaded'});
    await page.locator('#editorBtn').click();
    const editor=page.locator('#editorCanvas');
    await editor.waitFor();
    const row=label=>page.locator('.ed-row', {hasText:label});
    await editor.evaluate(canvas=>{
        const c=canvas.getContext('2d'), base=c.fillText;
        c.fillText=function(label,...args) {
            if(label==='0,0') {
                const {a,e,f}=c.getTransform(),ratio=canvas.width/1000;
                window.dimensionsEditorPose={scale:a/ratio,x:e/ratio,y:f/ratio};
            }
            return base.call(this,label,...args);
        };
    });
    await row('显示坐标').locator('input').check();
    await row('地图布局').locator('select').selectOption('borderless');
    assert.equal((await page.evaluate(()=>dimensionsEditorPose)).scale,1);
    await row('自定义宽高').locator('input').check();
    assert.equal(await row('列数').locator('input').inputValue(),'19');
    assert.equal(await row('行数').locator('input').inputValue(),'13');
    assert.ok((await page.evaluate(()=>dimensionsEditorPose)).scale<1);
    async function setNumber(label, value) {
        const field=row(label).locator('input');
        await field.fill(String(value));
        await field.dispatchEvent('change');
    }
    await setNumber('列数',21);
    await setNumber('行数',15);
    assert.equal(await row('列数').locator('input').inputValue(),'21');
    assert.equal(await row('行数').locator('input').inputValue(),'15');

    const p=await editor.evaluate((canvas,tile)=>{
        const {scale,x,y}=dimensionsEditorPose, r=canvas.getBoundingClientRect();
        return [
            r.left+canvas.clientLeft+(tile.x*scale+x)*(r.width-2*canvas.clientLeft)/1000,
            r.top+canvas.clientTop+(tile.y*scale+y)*(r.height-2*canvas.clientTop)/750
        ];
    },axialToBoardPixel(14,-7));
    await page.mouse.move(...p);
    assert.match(await page.locator('#editorCanvasHint').innerText(),/\(14, -7\)/,
        'far edge must be editable at the fitted viewport');
    await page.getByRole('button',{name:'地形',exact:true}).click();
    await page.mouse.click(...p); // default forest brush on the far edge
    await page.mouse.move(p[0]-4,p[1]);
    assert.match(await page.locator('#editorCanvasHint').innerText(),/森林/);
    assert.ok(await editor.evaluate(canvas=>{
        const c=canvas.getContext('2d');
        return [0,canvas.width-1].every(x=>[0,canvas.height-1].every(y=>c.getImageData(x,y,1,1).data[3]>0));
    }), 'expanded editor bounds are painted at all viewport corners');

    const imported=createDefaultLevel();
    imported.id='rectangular-borderless';
    imported.title='自定义无边框试玩';
    imported.board.layout='borderless';
    imported.board.dimensions={columns:21,rows:15};
    imported.board.terrain=[{q:14,r:-7,type:'forest'}];
    imported.units.push({id:'edge-unit',type:'infantry',camp:'player1',q:14,r:-7,hpPct:100,morale:2,canAct:true});
    imported.result.eliminateEnemy=false;
    await page.locator('#editorImportInput').setInputFiles({
        name:'rectangular.level.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(imported))
    });
    await page.waitForFunction(()=>document.getElementById('editorLevelTitle').value==='自定义无边框试玩');
    assert.deepEqual(await page.locator('.ed-row').filter({hasText:'列数'}).locator('input').inputValue(),'21');
    await page.locator('#editorPlaytestBtn').click();
    await page.locator('#missionContinue').click();
    await page.locator('#campaignObjectivePanel').waitFor({state:'hidden'});
    const gameBoard=page.locator('#gameCanvas');
    await gameBoard.waitFor();
    const world=await page.evaluate(async()=>{
        const {gameState:s}=await import('/js/state.js');
        const {getBoardCamera}=await import('/js/boardCamera.js');
        const {getBorderlessVisualGrid}=await import('/js/militaryMap.js');
        const {buildBattlefieldSnapshot}=await import('/js/rendering/battlefieldSnapshot.js');
        const camera=getBoardCamera(s), tile=s.tileMap.get('14,-7');
        const grid=getBorderlessVisualGrid(s.tiles,s.tileMap);
        const filler=grid.fillers.find(t=>!s.tileMap.has(t.q+','+t.r));
        const snapshot=buildBattlefieldSnapshot(s);
        const dtoFillers=new Set(snapshot.board.renderOnlyKeys);
        window.dimensionGame={s,camera,tile,grid};
        return {count:s.tiles.length,zoom:camera.home.zoom,terrain:tile.terrain,
            sideTileOutsideOldView:tile.x>1000,fillerNotPlayable:filler?.playable===false,
            boundsMatch:JSON.stringify(grid.bounds)===JSON.stringify(camera.bounds),
            sameFillerKeys:dtoFillers.size===grid.fillers.length && grid.fillers.every(t=>dtoFillers.has(t.q+','+t.r))};
    });
    assert.equal(world.count,315);
    assert.ok(world.zoom<1 && world.sideTileOutsideOldView && world.fillerNotPlayable && world.boundsMatch && world.sameFillerKeys);
    assert.equal(world.terrain,'forest');
    const clickAt=await gameBoard.evaluate(canvas=>{
        const {tile,camera}=dimensionGame;
        const at=camera.project(tile.x,tile.y),r=canvas.getBoundingClientRect();
        return [r.left+at.x*r.width/1000,r.top+at.y*r.height/750];
    });
    await page.mouse.click(...clickAt);
    assert.equal(await page.evaluate(()=>dimensionGame.s.selectedUnit?.id),'edge-unit',
        'real turn input must reach a tile outside the former world width');
    assert.deepEqual(errors,[]);
    console.log('✓ custom borderless editor: 19×13 defaults, 21×15 edited/imported/played, far edge paint and real input');
} finally {
    await browser?.close();
    await vite.close();
}
