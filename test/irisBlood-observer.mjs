// Observe two real script-controlled factions without giving the player
// control of either. Drive the same pointer handlers as a normal battle.
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { launchBrowser } from './lib/helpers.mjs';

const vite = await createServer({ cacheDir:'node_modules/.vite-iris-observer',
    server:{ host:'127.0.0.1', port:0, hmr:false }, logLevel:'error' });
let browser;
try {
    await vite.listen();
    browser = await launchBrowser();
    const page = await browser.newPage({ viewport:{width:1290,height:840}, reducedMotion:'reduce' });
    page.setDefaultTimeout(45000);
    const errors = [];
    page.on('pageerror', e=>errors.push(e.message));
    await page.goto(vite.resolvedUrls.local[0]+'iris-blood?stage=iris-16',{waitUntil:'domcontentloaded'});
    await page.locator('.iris-theatre .skip').waitFor();
    await page.evaluate(async () => {
        window.s = (await import('/js/state.js')).gameState;
        window.logic = await import('/js/gameLogic.js');
        window.cam = s._campaignCamera;
        window.unit = id => s.tiles.find(t=>t.unit?.id===id)?.unit;
        window.point = tile => {
            const p=cam.project(tile.x,tile.y), r=document.getElementById('gameCanvas').getBoundingClientRect();
            return [r.left+p.x*r.width/1000,r.top+p.y*r.height/750];
        };
        window.moves = [];
        const {on} = await import('/js/eventBus.js');
        on('match:unitMoved',({unit})=>moves.push([unit.camp.id,unit.id]));
        window.issued = [];
        on('input:commanderSkillUsed',e=>issued.push(e.skill));
        on('match:combatResolved',e=>{ if(e.attackerCamp==='crown') issued.push('attack'); });
    });
    const pos = id => page.evaluate(id=>point(unit(id).tile),id);
    const view = () => page.evaluate(()=>({...cam.view}));
    const inspect = async id => {
        await page.mouse.click(...await pos(id));
        assert.deepEqual(await page.evaluate(()=>[
            s.inspectionTarget?.unitId,s.selectedTile?.unit?.id,!!s.selectedUnit,!!s.selectedCityTile,
            document.getElementById('selectionHud').classList.contains('visible'),
            document.getElementById('selectionHudHpText').innerText.includes('/')
        ]),[id,id,false,false,true,true],'view only: '+id);
    };
    const camera = async (side,amount) => {
        const start = await view();
        const [x,y] = await pos('severus');
        await page.mouse.move(x,y);
        await page.mouse.wheel(0,-70);
        await page.waitForFunction(z=>cam.view.zoom>z,start.zoom,{timeout:2000});
        const zoomed=await view();
        await page.mouse.down();
        await page.mouse.move(x+amount,y+20,{steps:2});
        await page.mouse.up();
        assert.notEqual((await view()).x,zoomed.x,side+' drag changes the view');
        assert.equal(await page.evaluate(()=>s.currentCamp.id),side);
    };
    const lockState = () => page.evaluate(()=>[
        !!s._campaignSequence,!!s._campaignInputLock,!!document.querySelector('.iris-sequence-lock')
    ]);
    const locked = async () => {
        assert.deepEqual(await lockState(),[true,true,true]);
        const before=await view();
        await page.mouse.move(...await pos('severus'));
        await page.mouse.wheel(0,-150);
        await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
        assert.deepEqual(await view(),before);
    };
    const buttons = async () => {
        assert.ok(await page.locator('#endTurnBtn').isDisabled());
        assert.ok(await page.locator('#recruitInfantry').isDisabled());
        assert.equal(await page.evaluate(()=>s.selectedCityTile==null && !s.cardTargeting),true);
        await page.keyboard.press('1');
        await page.keyboard.press('e');
        await page.keyboard.press('Enter');
    };
    const next = () => page.locator('.iris-theatre .next').click();
    await locked();
    await page.locator('.iris-theatre .skip').click();
    for(let i=0;i<3;i++) await next();
    await page.waitForFunction(()=>!s._campaignSequence);
    await page.locator('#endTurnBtn').click();
    await page.locator('#confirmYes').click();
    await page.waitForFunction(()=>s.currentCamp===s.factions.petra && !!s._campaignSequence);
    assert.deepEqual(await lockState(),[true,false,false]);
    await camera('petra',26);
    await inspect('adrian');
    assert.match(await page.locator('#selectionHudTitle').innerText(),/奥雷利亚王国/);
    await page.locator('#canvasPassiveButtons [data-ability-key="campaign-unit:royal-order"]').click({timeout:2500});
    assert.match(await page.locator('#boardDetailTitle').innerText(),/真王敕令/);
    await page.locator('#boardDetailClose').click();
    await inspect('agrius');
    await buttons();
    await inspect('cato');
    assert.equal(await page.evaluate(()=>s.currentCamp===s.factions.petra && !issued.length),true);
    await page.waitForFunction(()=>moves.some(([side])=>side==='petra'));
    assert.equal(await page.evaluate(()=>s.inspectionTarget?.unitId),'cato');
    console.log('✓ Petra: wheel, drag, friendly & allied unit details, live passive tooltip; no orders or hotkeys');

    await page.locator('.iris-theatre[data-scene=battle]').waitFor();
    await locked();
    await next(); await next();
    await page.waitForFunction(()=>s.currentCamp===s.factions.guard && s.aiActing);
    assert.deepEqual(await lockState(),[true,false,false]);
    await camera('guard',-18);
    await inspect('severus');
    assert.match(await page.locator('#selectionHudTitle').innerText(),/摄政府/);
    await page.locator('#selectionEffectButtons [data-ability-key*="regency"]').click({timeout:2500});
    assert.match(await page.locator('#boardDetailTitle').innerText(),/摄政余威/);
    await page.locator('#boardDetailClose').click();
    await buttons();
    const card = await page.locator('#cardCanvas').boundingBox();
    const gold = await page.evaluate(()=>s.playerGold.crown);
    await page.mouse.click(card.x+card.width-42,card.y+55);
    await page.mouse.click(...await pos('adrian'),{button:'right'});
    assert.deepEqual(await page.evaluate(()=>[s.currentCamp.id,s.playerGold.crown,s.inspectionTarget.unitId,!!s.cardTargeting]),
        ['guard',gold,'severus',false]);
    await page.waitForFunction(()=>moves.some(([side])=>side==='guard'));
    assert.equal(await page.evaluate(()=>s.inspectionTarget?.unitId),'severus');
    const before = await view();
    // A held observer click surviving the turn boundary must not issue an order.
    await page.mouse.move(...await pos('adrian'));
    await page.mouse.down();
    await page.waitForFunction(()=>s.currentCamp===s.factions.crown && !s._campaignSequence);
    await page.mouse.up();
    assert.deepEqual(await view(),before);
    assert.deepEqual(await page.evaluate(()=>[
        s.inspectionTarget?.unitId,moves.some(([camp])=>camp==='crown'),issued,
        document.getElementById('endTurnBtn').disabled
    ]),['severus',false,[],false]);
    await page.mouse.click(...await pos('adrian'));
    assert.equal(await page.evaluate(()=>s.selectedUnit?.id),'adrian');
    console.log('✓ Guard: view and inspect during enemy movement; dialogue locks, no card use or cross-turn click; player control resumes');
    // Phase-two's directed shot temporarily owns the camera even when it
    // starts in a previously inspectable Guard turn, then returns that view.
    await page.emulateMedia({reducedMotion:'no-preference'});
    const initial = await page.evaluate(async () => {
        const {setPhase} = await import('/campaign/content/irisBlood/palaceRules.js');
        setPhase(unit('severus'),2);
        cam.zoomAt(955,565,4);
        window.shots=[];
        const pan=cam.pan;
        cam.pan=(...args)=>{
            shots.push(s._campaignInputLock===true && !!document.querySelector('.iris-sequence-lock'));
            pan(...args);
        };
        window.stopMonitoring=()=>{ cam.pan=pan; };
        void logic.endTurn({skipConfirmation:true});
        return {...cam.view};
    });
    await page.waitForFunction(()=>s.currentCamp===s.factions.guard && s.aiActing);
    assert.ok(await page.evaluate(()=>{ stopMonitoring(); return shots.length && shots.every(Boolean); }));
    assert.deepEqual(await view(),initial);
    assert.deepEqual(await lockState(),[true,false,false]);
    console.log('✓ directed Guard camera shot locks only its own frames and restores the observed view');
    assert.deepEqual(errors,[]);
} finally {
    await browser?.close();
    await vite.close();
}
