// The palace model and its Canvas facade use the same immutable edge list.
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { launchBrowser } from './lib/helpers.mjs';

const vite=await createServer({cacheDir:'node_modules/.vite-iris-walls',server:{host:'127.0.0.1',port:0,hmr:false},logLevel:'error'});
let browser;
try {
    await vite.listen();
    browser=await launchBrowser();
    const page=await browser.newPage({viewport:{width:1450,height:910},reducedMotion:'reduce'});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(vite.resolvedUrls.local[0]+'iris-blood?stage=iris-16');
    await page.locator('.iris-theatre .skip').click();
    for(let i=0;i<3;i++)await page.locator('.iris-theatre .next').click();
    await page.waitForFunction(()=>!document.querySelector('.iris-sequence-lock'));
    const checks=await page.evaluate(async()=>{
        const {gameState:s}=await import('/js/state.js');
        const {getMovableTiles,getAttackableTiles,moveUnit,attackUnit}=await import('/js/gameLogic.js');
        const {relocate}=await import('/campaign/content/irisBlood/palaceRules.js');
        const {resolveMovementStep}=await import('/rules/movement.js');
        const find=id=>s.tiles.find(t=>t.unit?.id===id)?.unit;
        const at=(q,r)=>s.tileMap.get(q+','+r);
        const actor=find('marcus'), guard=find('reserve-line-south');
        const west=at(-4,2),east=at(-3,2);
        relocate(s,actor,west);
        actor.remainingMP=2;
        const shortReach=getMovableTiles(actor).includes(east);
        moveUnit(actor,east);
        const stayed=actor.tile===west && actor.remainingMP===2;
        actor.remainingMP=8;
        const longReach=getMovableTiles(actor).includes(east);
        const byDoor=s.moveParents.get(east)?.parent!==west;
        const wall=resolveMovementStep(actor,west,east,s).reason;
        relocate(s,guard,east);
        const hp=guard.hp, meleePreview=getAttackableTiles(actor).includes(east);
        attackUnit(actor,guard);
        const hpUnchanged=guard.hp===hp && actor.canAct;
        const cannon=find('crown-north-gun');
        const gate=at(-4,-4), through=at(-3,-4);
        relocate(s,cannon,west);
        const bombard=getAttackableTiles(cannon).includes(east);
        relocate(s,actor,gate);
        actor.remainingMP=3;
        const door=resolveMovementStep(actor,gate,through,s).allowed;
        moveUnit(actor,through);
        const crossed=actor.tile===through;
        // Return units to their own formation for the full-board render snapshot.
        relocate(s,actor,at(-7,0));
        relocate(s,cannon,at(-8,-4));
        relocate(s,guard,at(0,2));
        return [s._palacePartitions.walls.length,s._palacePartitions.doors.length,
            shortReach,stayed,longReach,byDoor,wall,meleePreview,hpUnchanged,bombard,door,crossed,
            typeof s._campaignCamera.walls];
    });
    assert.deepEqual(checks,[74,18,false,true,true,true,'wall',false,true,true,true,true,'function']);
    assert.deepEqual(errors,[]);
    console.log('Palace walls block direct orders and melee; long routes use doorways and artillery can fire over masonry');
} finally { await browser?.close(); await vite.close(); }
