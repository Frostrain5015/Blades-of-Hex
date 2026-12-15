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
    for(let i=0;i<3;i++)await p.locator('.iris-theatre .next').click();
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

    await p.evaluate(()=>{
        // Capture the real Canvas2D wake, not only the flight's math. Each row
        // is [x at tip, x at tail, direction], in unprojected board units.
        window.trackColumns=c=>{
            const readings=[], gradient=c.createLinearGradient.bind(c);
            c.createLinearGradient=(x,y,tx,ty)=>{
                if (Math.abs(ty-y)>1) readings.push([x,tx,Math.sign(y-ty)]);
                return gradient(x,y,tx,ty);
            };
            return readings;
        };
    });
    await p.emulateMedia({reducedMotion:'no-preference'});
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
        const initialTile=boss.tile;
        relocate(s,boss,s.tileMap.get('6,0')); setPhase(boss,2);
        const camera=s._campaignCamera;
        Object.assign(camera.view,{x:target.tile.x,y:target.tile.y,zoom:2});
        const original={...camera.view};
        const fx=createFinaleFx(s,boss,new AbortController().signal);
        const observe=()=>{
            const c=document.createElement('canvas').getContext('2d');
            const tags=[], rays=trackColumns(c), anchors=[];
            c.fillText=(g,x,y)=>{ if(g.includes('王庭禁令')) tags.push([g,x===boss.tile.x]); };
            c.strokeRect=(_x,_y,w,h)=>{
                if (w!==h) return;
                const m=c.getTransform();
                anchors.push([Math.round(m.e-target.tile.x),Math.round(m.f-target.tile.y)]);
            };
            drawFxLayer('aboveUnits',c,800);
            const lock=getUnitStatusIcons(target,s,1).find(icon=>icon.glyph==='🔒');
            return {tags,rays,anchors,count:lock?.count||'',moving:!!target._chainFalling};
        };
        // Feed only this isolated animation deterministic frame timestamps.
        // Never patch the running game loop or wait on real GPU timing.
        const originalRAF=window.requestAnimationFrame;
        let frame, hits=0;
        try {
            window.requestAnimationFrame=fn=>{frame=fn;return -1;};
            const volley=async (kind,layer,targets,up,down)=>{
                let hits=0;
                const task=fx[kind](kind==='whisper'?targets:targets[0],()=>hits++);
                const start=performance.now();
                const sample=ms=>{
                    frame(start+ms);
                    const c=document.createElement('canvas').getContext('2d');
                    const rays=trackColumns(c);
                    drawFxLayer(layer,c,ms);
                    return rays;
                };
                const rise=sample(up),fall=sample(down);
                if(kind==='defect'){
                    for(const time of [830,1455]){
                        const strike=sample(time);
                        if(hits || strike.length!==1 || strike[0][0]!==targets[0].tile.x)throw Error('defection advanced before all lightning pulses');
                    }
                }
                frame(start+(kind==='defect'?2400:805)); await task;
                return hits===1 && rise.length===1 && rise[0][0]===boss.tile.x &&
                    rise[0][1]===boss.tile.x && rise[0][2]===-1 && fall.length===targets.length &&
                    fall.every(([x,tx,d],i)=>x===tx && x===targets[i].tile.x && d===1);
            };
            const whisper=await volley('whisper','preFog',[king,target,unit('marcus')],110,240);
            const defect=await volley('defect','aboveUnits',[target],135,270);
            const task=fx.chain(target,()=>{hits++;bindGeneral(target,3);});
            const start=performance.now();
            frame(start+210); const charge=observe();
            frame(start+430); const rise=observe();
            frame(start+610); const drop=observe();
            const aimed=rise.rays.length===1 && drop.rays.length===1 &&
                rise.rays.every(([x,tx,d])=>x===tx && x===boss.tile.x && d===-1) &&
                drop.rays.every(([x,tx,d])=>x===tx && x===target.tile.x && d===1);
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
            return {whisper,defect,charge,aimed,framed,fall,hit,hits,held,freed,restored:JSON.stringify(camera.view)===JSON.stringify(original)};
        } finally {
            window.requestAnimationFrame=originalRAF;
            fx.dispose();
            relocate(s,boss,initialTile); setPhase(boss,1);
        }
    });
    assert.deepEqual(cast.charge.tags,[['塞维鲁 · 王庭禁令',true]]);
    assert.equal(cast.charge.count,'');
    assert.ok(cast.whisper && cast.defect, 'the three whispers and the lightning descend vertically on their own targets');
    assert.ok(cast.aimed&&cast.framed&&cast.restored,JSON.stringify(cast));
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
    console.log('✓ Severus: three vertical casts, four chain anchors land once, zoom returns and royal order breaks the lock');

    // The trigger owns the gameplay effect, not the next RAF. Check during
    // the same JS stack, including a re-entrant attempt in the heal callback.
    const castNow=await p.evaluate(async()=>{
        const {gameState:s}=await import('/js/state.js');
        const {on}=await import('/js/eventBus.js');
        const {drawFxLayer}=await import('/js/fxRegistry.js');
        const {bindGeneral}=await import('/campaign/content/irisBlood/royal.js');
        const unit=id=>s.tiles.find(t=>t.unit?.id===id).unit;
        const king=unit('adrian'),target=unit('agrius');
        king.canAct=true; king.remainingMP=king.getEffectiveSpeed();
        target.hp=60; target.remainingMP=0; target.canAct=false;
        bindGeneral(target,3);
        let casts=0,heals=0,repeated;
        const offCast=on('input:commanderSkillUsed',e=>{ if (e.skill==='royal-order') casts++; });
        const offHeal=on('match:unitHpChanged',e=>{
            if (e.unit!==target || e.source!=='heal') return;
            if (++heals===1) repeated=s._royalOrder(king,target);
        });
        try {
            const accepted=s._royalOrder(king,target);
            const c=document.createElement('canvas').getContext('2d');
            let petals=0;
            c.stroke=()=>{
                const m=c.getTransform();
                if (c.strokeStyle==='#ffec98' && c.globalAlpha>.4 && Math.hypot(m.e-target.tile.x,m.f-target.tile.y-11)<.01) petals++;
            };
            drawFxLayer('aboveUnits',c,performance.now());
            const snapshot=()=>[target.hp,target.remainingMP===target.getEffectiveSpeed(),target.canAct,!!target._irisLock,
                king.canAct,king.remainingMP,casts,heals];
            const now=snapshot(), locked=!!s._campaignInputLock;
            await s._campaignSequence;
            return {accepted,repeated,locked,petals,now,after:snapshot(),released:!s._campaignInputLock,
                blocked:!s._royalOrder(king,target),expected:60+Math.round(.33*target.maxHp)};
        } finally { offCast(); offHeal(); }
    });
    assert.ok(castNow.accepted && castNow.locked && castNow.released && castNow.blocked);
    assert.equal(castNow.repeated,false);
    assert.equal(castNow.petals,3);
    assert.deepEqual(castNow.now,[castNow.expected,true,true,false,false,0,1,1]);
    assert.deepEqual(castNow.after,castNow.now);
    console.log('✓ Adrian: instant single heal, unlock and action refill, three visible petals before the first RAF');

    // With no caster in the presentation object, all light must originate
    // at the receiving tile. Count the motes separately from the lock links.
    const order=await p.evaluate(async()=>{
        const {settings}=await import('/js/settingsRuntime.js');
        const {drawRoyalOrder,drawOrderGround,chainJitter,ORDER_DURATION}=await import('/campaign/content/irisBlood/royalOrderFx.js');
        const target={tile:{x:244,y:212}};
        const sample=(elapsed,locked=true,oath=false)=>{
            const order={target,elapsed,locked,oath};
            const c=document.createElement('canvas').getContext('2d');
            const rays=trackColumns(c);
            let motes=0,petals=0,tip=0,flash=0,crest=0,arc=null,links=0;
            c.ellipse=(_x,_y,rx)=>rx<3?motes++:links++;
            c.arc=(_x,_y,r,from,to)=>{arc={r,from,to};};
            c.fillText=g=>{if(g==='⚜️')crest++;};
            c.stroke=()=>{
                if (c.strokeStyle==='#ffec98') petals++;
                if (c.strokeStyle==='#f6b533' && arc?.r===21) tip=(arc.to-arc.from)/(Math.PI*2);
                if (c.strokeStyle==='#ffffff' && arc?.r===16) flash=c.globalAlpha;
            };
            drawOrderGround(c,order);
            drawRoyalOrder(c,order);
            return {motes,petals,tip,flash,crest,links,jitter:chainJitter(order),rays};
        };
        const before={...settings};
        try {
            Object.assign(settings,{reducedMotion:false,performanceProfile:'high',particleDensity:1});
            const normal={start:sample(0),shake:sample(86),impact:sample(192),restored:sample(425,true,true),
                ordinary:sample(425,false),done:sample(ORDER_DURATION)};
            settings.reducedMotion=true;
            const quiet=sample(0),stable=sample(86);
            settings.reducedMotion=false;settings.performanceProfile='low';
            return {...normal,quiet,stable,low:sample(0)};
        } finally { Object.assign(settings,before); }
    });
    // The only linear gradient belongs to the iris itself, not a projectile.
    for (const [phase,frame] of Object.entries(order)) {
        assert.deepEqual(frame.rays,phase==='done'?[]:[[0,0,1]],phase);
    }
    assert.equal(order.start.petals,3);
    assert.ok(order.shake.jitter && order.shake.links && !order.shake.motes);
    assert.equal(order.impact.links,0);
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
    console.log('✓ Adrian: no flight, lock shatters into 18 motes, one white pulse, full action ring, oath and reduced motion');

    // Exercise both real lethal hits, including P2 -> P3 when the boss is
    // already on the throne. A fresh top pass with the depleted boss and his escorts must be
    // shown on the board before the full-screen novel may cover it.
    for (const phase of [2,3]) {
        const transition=await p.evaluate(async phase=>{
            const {gameState:s}=await import('/js/state.js');
            const {registerFxLayer}=await import('/js/fxRegistry.js');
            const {PHASES}=await import('/campaign/content/irisBlood/palaceRules.js');
            const find=id=>s.tiles.find(t=>t.unit?.id===id).unit;
            const boss=find('severus'),throne=s.tileMap.get('6,0');
            const start=performance.now(),initial=boss.tile.q;
            let hidden=false,clear=false,unlocked=false;
            const off=registerFxLayer('top',()=>{
                if (document.querySelector('.iris-theatre')) return;
                hidden ||= !!boss._campaignHidden;
                unlocked ||= !s._campaignInputLock;
                if (boss._regentPhase===phase && !boss._campaignHidden && boss.tile===throne &&
                    boss.hp===1 && boss._campaignTargetable===false &&
                    s.tiles.filter(t=>t.unit?.id?.startsWith('bodyguard-'+phase+'-')).length===PHASES[phase].guards.length) {
                    clear=true;
                }
            },1100);
            const scene=new Promise(resolve=>{
                const observer=new MutationObserver(()=>{
                    if (!document.querySelector('.iris-theatre[data-scene="throne"]')) return;
                    observer.disconnect(); off();
                    resolve({initial,hidden,clear,unlocked,ms:performance.now()-start});
                });
                observer.observe(document.body,{childList:true});
            });
            boss.applyDamage(2000,{source:'true',attacker:find('marcus')});
            return scene;
        },phase);
        assert.equal(transition.initial,phase===2?0:6);
        assert.ok(transition.hidden && transition.clear && !transition.unlocked && transition.ms>=1240,
            'complete transfer before the novel '+JSON.stringify(transition));
        console.log('✓ P'+phase+' throne return: restored board painted before theatre at '+Math.round(transition.ms)+' ms');
        if (phase===2) {
            await p.locator('.iris-theatre .skip').click();
            for(let i=0;i<2;i++) await p.locator('.iris-theatre .next').click();
            await p.waitForFunction(()=>!document.querySelector('.iris-sequence-lock'));
        }
    }
    assert.deepEqual(errors,[]);
} finally {
    await browser?.close();
    await vite.close();
}
