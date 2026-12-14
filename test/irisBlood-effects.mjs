// Browser regression for the final chapter's low floor pass, original crest
// and source-to-target edict. Uses a fresh profile and no player saves.
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { launchBrowser } from './lib/helpers.mjs';

const vite=await createServer({server:{port:0,host:'127.0.0.1',hmr:false},logLevel:'error'});
await vite.listen();
let browser;
try {
    browser=await launchBrowser();
    const p=await browser.newPage({viewport:{width:1440,height:900}});
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    await p.goto(vite.resolvedUrls.local[0]+'iris-blood?stage=iris-16',{waitUntil:'domcontentloaded'});
    await p.waitForSelector('.iris-theatre[data-scene="palace"]');
    const crest=await p.evaluate(async()=>{
        const {drawUnitBadge}=await import('/js/unitBadgeRenderer.js');
        const c=document.createElement('canvas').getContext('2d');
        const flags=await Promise.all(['kingdom','regency'].map(async side=>{
            const svg=await (await fetch('./img/flags/aurelia-'+side+'.svg')).text();
            return new DOMParser().parseFromString(svg,'image/svg+xml').querySelector('text').textContent;
        }));
        const prints=[], strokes=[];
        c.fillText=g=>prints.push([g,c.font.includes('Segoe UI Emoji')]);
        c.strokeText=g=>strokes.push(g);
        for (const royalBadge of ['king','regent']) drawUnitBadge(c,{royalBadge,hpRatio:1});
        return {flags,prints,strokes};
    });
    assert.deepEqual(crest,{flags:['⚜️','⚜️'],prints:[['⚜️',true],['⚜️',true]],strokes:[]});
    console.log('✓ both royal lenses use the original colour flag emblem');
    await p.locator('.iris-theatre .skip').click();
    for(let i=0;i<6;i++)await p.locator('.iris-theatre .next').click();
    await p.waitForFunction(()=>!document.querySelector('.iris-sequence-lock'));

    const aura=await p.evaluate(async()=>{
        const {gameState:s}=await import('/js/state.js');
        const {drawFxLayer}=await import('/js/fxRegistry.js');
        const {relocate}=await import('/campaign/content/irisBlood/palaceRules.js');
        const king=s.tiles.find(t=>t.unit?.id==='adrian').unit;
        const initial=king.tile;
        const capture=()=>{
            const c=document.createElement('canvas').getContext('2d');
            let moves=0, lines=0, clipped=false;
            const marks=[], outlines=[];
            c.beginPath=()=>{moves=lines=0;};
            c.moveTo=()=>moves++; c.lineTo=()=>lines++;
            c.clip=()=>{clipped=true;};
            c.stroke=()=>outlines.push([moves,lines+1]);
            c.fillText=(glyph,x,y)=>marks.push([glyph,x===king.tile.x && y===king.tile.y,
                clipped && c.globalAlpha>0 && c.globalAlpha<.5 && c.shadowBlur>0]);
            drawFxLayer('palaceFloor',c,500);
            return {marks,outlines};
        };
        const edge=capture();
        relocate(s,king,s.tileMap.get('1,0'));
        const centre=capture();
        relocate(s,king,initial);
        return {edge,centre,returned:capture()};
    });
    const imprint=[['⚜️',true,true]];
    assert.deepEqual(aura.centre,{marks:imprint,outlines:[[1,30],[1,30]]});
    assert.deepEqual(aura.edge.marks,imprint);
    assert.ok(aura.edge.outlines.every(([loops,edges])=>loops===1&&edges<30));
    assert.deepEqual(aura.edge,aura.returned);
    console.log('✓ one translucent floor crest and only the outside of the two-hex aura, including at the gate');

    const cast=await p.evaluate(async()=>{
        const {gameState:s}=await import('/js/state.js');
        const {drawFxLayer}=await import('/js/fxRegistry.js');
        const {getUnitStatusIcons}=await import('/js/unitStatusIcons.js');
        const {createFinaleFx}=await import('/campaign/content/irisBlood/finaleFx.js');
        const {EDICT_IMPACT,EDICT_DURATION}=await import('/campaign/content/irisBlood/edictFx.js');
        const {bindGeneral,releaseOrder}=await import('/campaign/content/irisBlood/royal.js');
        const {relocate,setPhase}=await import('/campaign/content/irisBlood/palaceRules.js');
        const unit=id=>s.tiles.find(t=>t.unit?.id===id).unit;
        const boss=unit('severus'), target=unit('agrius'), king=unit('adrian');
        relocate(s,boss,s.tileMap.get('6,0')); setPhase(boss,2);
        const camera=s._campaignCamera;
        Object.assign(camera.view,{x:target.tile.x,y:target.tile.y,zoom:2});
        const original={...camera.view};
        const fx=createFinaleFx(s,boss,new AbortController().signal);
        const observe=()=>{
            const c=document.createElement('canvas').getContext('2d');
            const tags=[], arcs=[], anchors=[];
            c.fillText=(g,x,y)=>{ if(g.includes('王庭禁令')) tags.push([g,x===boss.tile.x]); };
            c.quadraticCurveTo=(_x,_y,x,y)=>arcs.push([x,y]);
            c.strokeRect=(_x,_y,w,h)=>{
                if (w!==h) return;
                const m=c.getTransform();
                anchors.push([Math.round(m.e-target.tile.x),Math.round(m.f-target.tile.y)]);
            };
            drawFxLayer('aboveUnits',c,800);
            const lock=getUnitStatusIcons(target,s,1).find(icon=>icon.glyph==='🔒');
            return {tags,arcs,anchors,count:lock?.count||'',moving:!!target._chainFalling};
        };
        // Feed only this isolated animation deterministic frame timestamps.
        // Never patch the running game loop or wait on real GPU timing.
        const originalRAF=window.requestAnimationFrame;
        let frame, hits=0;
        try {
            window.requestAnimationFrame=fn=>{frame=fn;return -1;};
            const task=fx.chain(target,()=>{hits++;bindGeneral(target,3);});
            const start=performance.now();
            frame(start+210); const charge=observe();
            frame(start+550); const flight=observe();
            const aimed=flight.arcs.some(([x,y])=>x>target.tile.x && x<boss.tile.x && y<target.tile.y);
            const framed=[boss,target].every(unit=>{
                const {x,y}=camera.project(unit.tile.x,unit.tile.y);
                return x>0&&x<1000&&y>0&&y<750;
            });
            frame(start+EDICT_IMPACT-95); const fall=observe();
            frame(start+EDICT_IMPACT+65); const hit=observe();
            frame(start+EDICT_DURATION+5);
            await task;
            const held=observe();
            releaseOrder(s,king,target);
            const freed=observe();
            return {charge,aimed,framed,fall,hit,hits,held,freed,restored:JSON.stringify(camera.view)===JSON.stringify(original)};
        } finally {
            window.requestAnimationFrame=originalRAF;
            fx.dispose();
        }
    });
    assert.deepEqual(cast.charge.tags,[['塞维鲁 · 王庭禁令',true]]);
    assert.equal(cast.charge.count,'');
    assert.ok(cast.aimed&&cast.framed&&cast.restored);
    assert.equal(cast.fall.count,'');
    assert.ok(cast.fall.anchors.some(([,y])=>y < -15));
    assert.equal(cast.hits,1);
    const corners=[[-26,-15],[26,15],[26,-15],[-26,15]];
    assert.deepEqual(cast.hit.anchors,corners);
    assert.deepEqual(cast.held.anchors,corners);
    assert.equal(cast.held.count,'3');
    assert.equal(cast.held.moving,false);
    assert.deepEqual(cast.freed.anchors,[]);
    assert.equal(cast.freed.count,'');
    console.log('✓ Severus casts, chain crosses the board, four anchors land once, zoom returns and royal order breaks the lock');

    // The full-route suite checks real clicks and the resulting HP/action.
    // Sample the matching visual timeline independently of the GPU frame rate.
    await p.emulateMedia({reducedMotion:'no-preference'});
    const order=await p.evaluate(async()=>{
        const {gameState:s}=await import('/js/state.js');
        const {settings}=await import('/js/settingsRuntime.js');
        const {drawRoyalOrder,chainJitter}=await import('/campaign/content/irisBlood/royalOrderFx.js');
        const unit=id=>s.tiles.find(t=>t.unit?.id===id).unit;
        const king=unit('adrian'),target=unit('agrius');
        const sample=(elapsed,locked=true,oath=false)=>{
            const order={unit:king,target,elapsed,applied:elapsed>=550,locked,oath};
            const c=document.createElement('canvas').getContext('2d');
            let motes=0,petals=0,tip=0,flash=0,crest=0,flight=false,arc=null;
            c.ellipse=()=>motes++;
            c.arc=(_x,_y,r,from,to)=>{arc={r,from,to};};
            c.fillText=g=>{if(g==='⚜️')crest++;};
            c.stroke=()=>{
                if (c.strokeStyle==='#ffe885') flight=true;
                if (c.strokeStyle==='#ffec98') petals++;
                if (c.strokeStyle==='#f6b533' && arc?.r===21) tip=(arc.to-arc.from)/(Math.PI*2);
                if (c.strokeStyle==='#ffffff' && arc?.r===16) flash=c.globalAlpha;
            };
            drawRoyalOrder(c,order);
            return {flight,motes,petals,tip,flash,crest,jitter:chainJitter(order)};
        };
        const before={...settings};
        try {
            Object.assign(settings,{reducedMotion:false,performanceProfile:'high',particleDensity:1});
            const normal={start:sample(180),shake:sample(505),impact:sample(635),restored:sample(802,true,true),
                ordinary:sample(802,false)};
            settings.reducedMotion=true;
            const quiet=sample(635),stable=sample(505);
            settings.reducedMotion=false;settings.performanceProfile='low';
            return {...normal,quiet,stable,low:sample(635)};
        } finally { Object.assign(settings,before); }
    });
    assert.ok(order.start.flight && !order.start.petals && !order.start.motes);
    assert.ok(order.shake.jitter && !order.shake.motes && !order.shake.tip);
    assert.equal(order.impact.petals,3);
    assert.equal(order.impact.motes,18);
    assert.ok(order.impact.tip>0 && order.impact.tip<1 && order.impact.flash>0);
    assert.equal(order.restored.tip,1);
    assert.equal(order.restored.flash,0);
    assert.equal(order.restored.crest,1);
    assert.equal(order.ordinary.crest,0);
    assert.equal(order.ordinary.motes,0);
    assert.equal(order.stable.jitter,0);
    assert.ok(order.quiet.petals===3 && order.quiet.tip===1 && !order.quiet.flash && !order.quiet.motes);
    assert.deepEqual(order.low,order.quiet);
    assert.deepEqual(errors,[]);
    console.log('✓ Adrian: golden arc, three petals, 18 motes, one white pulse, full action ring, oath and reduced motion');
} finally {
    await browser?.close();
    await vite.close();
}
