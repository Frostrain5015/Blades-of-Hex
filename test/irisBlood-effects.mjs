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
        const {planEdict}=await import('/campaign/content/irisBlood/edictFx.js');
        const {PILLAR_RELEASE,PILLAR_IMPACT,PILLAR_END,SMOKE_END,PILLAR_DURATION}=
            await import('/campaign/content/irisBlood/regencyPillarFx.js');
        const {settings}=await import('/js/settingsRuntime.js');
        const {bindGeneral,releaseOrder}=await import('/campaign/content/irisBlood/royal.js');
        const {relocate,setPhase,markRegentPressure,turnToRegent,clearRegentPressure}=
            await import('/campaign/content/irisBlood/palaceRules.js');
        const {collectBattlefieldFlags}=await import('/js/flagRenderer.js');
        const {UNIT_FLAG_LAYOUT}=await import('/js/flagLayout.js');
        const unit=id=>s.tiles.find(t=>t.unit?.id===id).unit;
        const boss=unit('severus'), target=unit('agrius'), king=unit('adrian');
        const initialTile=boss.tile;
        relocate(s,boss,s.tileMap.get('6,0')); setPhase(boss,2);
        const camera=s._campaignCamera;
        Object.assign(camera.view,{x:target.tile.x,y:target.tile.y,zoom:2});
        const original={...camera.view};
        const fx=createFinaleFx(s,boss,new AbortController().signal);
        await window.Howler.ctx.resume();
        await new Promise(resolve=>{
            const ready=()=>window.Howler._howls.find(h=>String(h._src).endsWith('/regent-impact.mp3') ||
                String(h._src).endsWith('sounds/regent-impact.mp3'))?.state()==='loaded';
            if(ready())return resolve();
            const timer=setInterval(()=>{if(ready()){clearInterval(timer);resolve();}},25);
            setTimeout(()=>{clearInterval(timer);resolve();},3500);
        });
        const impactHowl=window.Howler._howls.find(h=>String(h._src).endsWith('regent-impact.mp3'));
        if(impactHowl?.state()!=='loaded')throw Error('The frame-critical sound was not decoded in advance');
        const realPlay=impactHowl.play;
        const soundFrames=[];
        let paintedPhase='';
        impactHowl.play=function(...args){
            soundFrames.push(paintedPhase);
            return realPlay.apply(this,args);
        };
        const clipResponse=await fetch('/sounds/regent-impact.mp3');
        const clip=await window.Howler.ctx.decodeAudioData(await clipResponse.arrayBuffer());
        const rmsAt=begin=>{
            const samples=clip.getChannelData(0), start=Math.round(begin*clip.sampleRate);
            const n=Math.round(.01*clip.sampleRate);
            return Math.sqrt(samples.slice(start,start+n).reduce((sum,v)=>sum+v*v,0)/n);
        };
        const attackRms=rmsAt(0);
        // Inspect the transformed paths: a leader must enter from above the
        // viewport, terminate on this badge, and leave only local arcs behind.
        const observe=(now=800)=>{
            const c=document.createElement('canvas').getContext('2d');
            camera.transform(c);
            const tags=[],paths=[],rings=[],smoke=[];
            let path=[];
            c.fillText=g=>tags.push(g);
            c.beginPath=()=>{path=[];};
            const point=(x,y)=>{
                const m=c.getTransform();
                return [Math.round(x*m.a+y*m.c+m.e),Math.round(y*m.d+x*m.b+m.f)];
            };
            c.moveTo=c.lineTo=(x,y)=>path.push(point(x,y));
            c.stroke=()=>{
                if(c.strokeStyle==='#fff5ff' && path.length) {
                    path.width=c.lineWidth;path.strength=c.globalAlpha;paths.push(path);
                }
            };
            const gradient=c.createRadialGradient.bind(c);
            c.createRadialGradient=(x,y,r,tx,ty,tr)=>{
                if(tr>90)rings.push([...point(x,y),Math.round(tr)]);
                if(tr<34 && r===0)smoke.push(point(0,0));
                return gradient(x,y,r,tx,ty,tr);
            };
            drawFxLayer('underUnits',c,now);
            drawFxLayer('aboveUnits',c,now);
            const lock=getUnitStatusIcons(target,s,1).find(icon=>icon.glyph==='⚡');
            const {x,y}=camera.project(target.tile.x,target.tile.y+1);
            const leader=paths.find(v=>v[0][1]<0 && v.at(-1)[0]===Math.round(x) && v.at(-1)[1]===Math.round(y));
            return {tags,leader:leader?.slice(0,4),arcs:paths.length,rings,smoke,
                spreading:paths.filter(v=>v.length===3 && Math.abs(v.width-1.45*.65)<.001).length,
                width:leader?.width,strength:leader?.strength,dy:camera.view.dy,
                count:lock?.count||'',casting:!!target._edictCasting};
        };
        // Feed only these isolated animations deterministic frame timestamps.
        const originalRAF=window.requestAnimationFrame, reduced=settings.reducedMotion;
        let frame,hits=0;
        try {
            window.requestAnimationFrame=fn=>{frame=fn;return -1;};
            const targets=[king,target,unit('marcus')];
            let whispered=0;
            const volley=fx.whisper(targets,()=>whispered++);
            const first=performance.now();
            const sample=ms=>{
                frame(first+ms);
                const c=document.createElement('canvas').getContext('2d');
                const rays=trackColumns(c);
                drawFxLayer('preFog',c,ms);
                return rays;
            };
            const rise=sample(110),fall=sample(240);
            frame(first+805);await volley;
            const whisper=whispered===1 && rise.length===1 &&
                rise[0][0]===boss.tile.x && rise[0][1]===boss.tile.x && rise[0][2]===-1 &&
                fall.length===targets.length && fall.every(([x,tx,d],i)=>x===tx&&x===targets[i].tile.x&&d===1);
            const savedShake=settings.screenShake;
            settings.screenShake=true;
            const edict=planEdict(boss.tile,target.tile,camera.view);
            const {edictSplashTiles}=await import('/campaign/content/irisBlood/palaceRules.js');
            const splash=edictSplashTiles(s,target.tile);
            const task=fx.chain(target,()=>{hits++;bindGeneral(target,3);},splash);
            const start=performance.now();
            paintedPhase='P2 charge';
            frame(start+edict.impact-17); const charge=observe();
            frame(start+edict.impact+6);
            const beforeFirstPaint=soundFrames.slice();
            const samples=[6,146,311].map(offset=>{
                paintedPhase=offset===6?'P2 first contact':'P2 echo';
                frame(start+edict.impact+offset);return observe();
            });
            const framed=[boss,target].every(unit=>{
                const {x,y}=camera.project(unit.tile.x,unit.tile.y);
                return x>0&&x<1000&&y>0&&y<750;
            });
            frame(start+edict.duration+5); await task;
            const held=observe(790);
            releaseOrder(s,king,target);
            const freed=observe(),restored=()=>JSON.stringify(camera.view)===JSON.stringify(original);
            const chainRestored=restored();
            // At the default view both participants are already visible. Even
            // a dropped frame must present the main hit, not a dying echo.
            camera.reset();
            const directPlan=planEdict(boss.tile,target.tile,camera.view);
            settings.screenShake=false;
            let directHits=0;
            paintedPhase='P2 dropped frame';
            const direct=fx.chain(target,()=>directHits++);
            const directStart=performance.now();
            frame(directStart+directPlan.impact-18);const beforeHit=observe();
            frame(directStart+directPlan.impact+152);const lateHit=observe();
            frame(directStart+directPlan.duration+10);await direct;
            Object.assign(camera.view,original);
            settings.screenShake=true;settings.reducedMotion=true;
            paintedPhase='P2 reduced motion';
            const quietCast=fx.chain(target,()=>directHits++,splash);
            const quietStart=performance.now();
            frame(quietStart+92); const subdued=observe(),steady=restored();
            frame(quietStart+1000);await quietCast;
            settings.reducedMotion=reduced;settings.screenShake=savedShake;
            const edictQA={reframe:edict.impact,direct:directPlan.impact,samples,directHits,beforeHit,lateHit,subdued,steady,splashCount:splash.length};
            setPhase(boss,3);
            const sent=[target,unit('petra-chapel-horse')];
            const events=[];
            const openCampaign=events=>fx.defect(sent,()=>{
                events.push('impact');
                for (const unit of sent) {
                    markRegentPressure(s,unit);
                    turnToRegent(s,unit);
                }
            });
            const pillars=openCampaign(events);
            const castAt=performance.now();
            const allegiance=()=>{
                const flags=collectBattlefieldFlags(s,performance.now());
                return sent.map(u=>{
                    const {x,y}=u.getVisualPos();
                    const cloth=flags.find(f=>f.x===x+UNIT_FLAG_LAYOUT.poleX+UNIT_FLAG_LAYOUT.clothOffsetX &&
                        f.y===y+UNIT_FLAG_LAYOUT.poleTop+UNIT_FLAG_LAYOUT.clothOffsetY);
                    return [u.camp.id,cloth?.flagUrl,u._campaignEffects.some(e=>e.name==='逆旌夺心之冕')];
                });
            };
            const castAtMs=ms=>{
                frame(castAt+ms);
                return {...observe(ms),events:events.slice(),units:allegiance()};
            };
            // Sample real pixels above each projected badge. The first
            // frame enters from the sky without touching the targets yet;
            // the second leaves a dark core with a broad violet edge.
            const crossSection=units=>{
                const canvas=document.createElement('canvas');
                canvas.width=1000; canvas.height=750;
                const c=canvas.getContext('2d',{willReadFrequently:true});
                camera.transform(c);
                drawFxLayer('underUnits',c,performance.now());
                return units.map(u=>{
                    const {x,y}=camera.project(u.tile.x,u.tile.y+1);
                    const pixel=(dx,py)=>c.getImageData(Math.round(x+dx*camera.view.zoom),Math.round(py),1,1).data;
                    const [r,g,b,alpha]=pixel(0,22);
                    const rim=Array.from({length:11},(_,i)=>pixel(i+11,22));
                    return {sky:alpha>160,foot:pixel(0,y)[3]>60,
                        dark:r<110&&g<52&&b<168&&b>r,
                        violet:rim.some(([r,g,b,a])=>b>175&&b>g+44&&r>g+20&&a>140)};
                });
            };
            const early=castAtMs((PILLAR_RELEASE+PILLAR_IMPACT)/2);
            const descent=crossSection(sent);
            const framedCast=[boss,...sent].every(u=>{
                const {x,y}=camera.project(u.tile.x,u.tile.y+1);
                return x>0&&x<1000&&y>0&&y<750;
            });
            const beforeFlip=castAtMs(PILLAR_IMPACT-21);
            const beforePillarSound=soundFrames.length;
            paintedPhase='P3 first contact';
            const landed=castAtMs(PILLAR_IMPACT+8);
            const firstPillarSound=soundFrames.slice(beforePillarSound);
            paintedPhase='P3 followthrough';
            const strikes=crossSection(sent);
            const mist=castAtMs(PILLAR_IMPACT+180);
            const overlap=crossSection(sent);
            const stillHeld=castAtMs(PILLAR_IMPACT+400);
            const laterOverlap=crossSection(sent);
            const shaftGone=castAtMs(PILLAR_END+24);
            const onlySmoke=crossSection(sent);
            const clear=castAtMs(SMOKE_END+5);
            frame(castAt+PILLAR_DURATION+10); await pillars;
            const pillarRestored=restored();
            for (const unit of sent) clearRegentPressure(unit);
            const missedEvents=[];
            const missed=openCampaign(missedEvents);
            const missedAt=performance.now();
            frame(missedAt+PILLAR_END+70);
            const recreated=crossSection(sent);
            const recreatedUnits=allegiance();
            frame(missedAt+PILLAR_DURATION+10);await missed;
            for (const unit of sent) clearRegentPressure(unit);
            const jumpedEvents=[];
            const jumped=openCampaign(jumpedEvents);
            const jumpedAt=performance.now();
            frame(jumpedAt+PILLAR_DURATION+50);await jumped;
            for (const unit of sent) clearRegentPressure(unit);
            settings.reducedMotion=true;
            const quietEvents=[];
            const quiet=openCampaign(quietEvents);
            const quietAt=performance.now();
            frame(quietAt+PILLAR_IMPACT+22); const still=observe(),noPan=restored(),quietUnits=allegiance();
            const [stationary]=crossSection([target]);
            frame(quietAt+PILLAR_DURATION+40); await quiet;
            for (const unit of sent) clearRegentPressure(unit);
            return {whisper,charge,framed,edictQA,hits,held,freed,chainRestored,
                beforeFirstPaint,soundFrames,firstPillarSound,attackRms,
                early,descent,landed,strikes,framedCast,beforeFlip,mist,overlap,stillHeld,laterOverlap,shaftGone,onlySmoke,
                clear,events,pillarRestored,still,stationary,noPan,quietEvents,quietUnits,missedEvents,recreated,
                recreatedUnits,jumpedEvents,overlapDuration:PILLAR_END-PILLAR_IMPACT};
        } finally {
            settings.reducedMotion=reduced;
            window.requestAnimationFrame=originalRAF;
            impactHowl.play=realPlay;
            fx.dispose();
            relocate(s,boss,initialTile); setPhase(boss,1);
        }
    });
    assert.deepEqual(cast.charge.tags,[],'the edict must not paint a skill title');
    assert.ok(cast.whisper && cast.framed && cast.chainRestored);
    assert.equal(cast.beforeFirstPaint.length,0,'no sound from animation logic before the bolt paints');
    assert.deepEqual(cast.soundFrames.slice(0,1),['P2 first contact']);
    assert.ok(!cast.soundFrames.includes('P2 echo'),'echoes must not repeat the explosion');
    assert.deepEqual(cast.firstPillarSound,['P3 first contact']);
    assert.ok(cast.attackRms>.045,'the actual decoded cue has no quiet lead-in');
    console.log('✓ P2/P3: decoded explosion starts on first contact paint, with no charge or repeat echo cue');
    const qa=cast.edictQA,[main,echo,last]=qa.samples;
    assert.ok(qa.direct<=80 && qa.reframe<=180);
    assert.ok(!cast.charge.count && !cast.charge.leader && !qa.beforeHit.leader);
    assert.ok(qa.samples.every(s=>s.leader) && new Set(qa.samples.map(s=>JSON.stringify(s.leader))).size===3);
    assert.equal(main.count,'3');
    assert.ok(main.width>echo.width && echo.width>last.width && main.strength===1 && echo.strength>last.strength);
    assert.ok(main.dy>0 && main.dy<=3.5 && echo.dy===0 && last.dy===0);
    assert.ok(qa.lateHit.leader && qa.lateHit.width===main.width && qa.lateHit.strength===1 && !qa.lateHit.dy);
    assert.ok(qa.subdued.arcs && !qa.subdued.leader && !qa.subdued.dy && qa.steady);
    assert.equal(qa.directHits,2);
    assert.ok(qa.splashCount>0);
    assert.deepEqual([cast.charge.spreading,main.spreading,echo.spreading,last.spreading,qa.subdued.spreading],
        [0,qa.splashCount,qa.splashCount,0,0],'splash spreads at impact, fades before the last echo, and is static in reduced motion');
    assert.equal(cast.hits,1);
    assert.ok(cast.held.arcs && !cast.held.leader && !cast.held.casting);
    assert.equal(cast.held.count,'3');
    assert.equal(cast.freed.arcs,0);
    assert.equal(cast.freed.count,'');
    console.log('✓ P2: instantaneous 70/180 ms bolt, single recoil, two weaker echoes, low-motion and dropped-frame handling; cleanse ends current');
    assert.ok(cast.framedCast && cast.descent.every(v=>v.sky&&!v.foot),JSON.stringify(cast.descent));
    assert.ok(cast.strikes.every(v=>v.sky&&v.foot&&v.dark&&v.violet),JSON.stringify(cast.strikes));
    const purple=[['guard','img/flags/aurelia-regency.svg',true],['guard','img/flags/aurelia-regency.svg',true]];
    assert.deepEqual(cast.early.events,[]);
    assert.deepEqual(cast.beforeFlip.events,[]);
    assert.deepEqual(cast.beforeFlip.units,[['crown','img/flags/aurelia-kingdom.svg',false],
        ['petra','img/flags/petra-autonomy.svg',false]]);
    assert.deepEqual(cast.landed.events,['impact']);
    assert.deepEqual(cast.landed.units,purple,'both faction badges/flags must change at the first contact');
    assert.deepEqual(cast.mist.events,['impact']);
    assert.deepEqual(cast.mist.units,purple);
    assert.deepEqual(cast.stillHeld.units,purple);
    assert.ok(cast.overlapDuration>=250 && cast.overlap.every(v=>v.sky&&!v.foot) &&
        cast.laterOverlap.every(v=>v.sky&&!v.foot),JSON.stringify([cast.overlap,cast.laterOverlap]));
    assert.ok(cast.onlySmoke.every(v=>!v.sky&&!v.foot));
    assert.ok(cast.shaftGone.smoke.length && !cast.clear.smoke.length);
    assert.deepEqual(cast.events,cast.clear.events);
    assert.ok(cast.pillarRestored && cast.noPan && !cast.stationary.sky && cast.stationary.foot);
    assert.ok([cast.early,cast.landed,cast.mist,cast.clear,cast.still].every(v=>!v.arcs&&!v.rings.length));
    assert.deepEqual(cast.quietEvents,['impact']);
    assert.deepEqual(cast.quietUnits,purple);
    assert.deepEqual(cast.missedEvents,['impact']);
    assert.ok(cast.recreated.every(v=>v.sky&&!v.foot));
    assert.deepEqual(cast.recreatedUnits,purple);
    assert.deepEqual(cast.jumpedEvents,['impact']);
    console.log('✓ P3: pressure, camps and original faction flags change on first contact; live shafts, residual smoke, quiet and dropped-frame handling');
    // The order has one locked charge; all existing effects start together at
    // release. Include re-entrant attempts on input and in the heal callback.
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
        let casts=0,heals=0,repeated,releaseAt,healedAt,petals=0;
        const c=document.createElement('canvas').getContext('2d');
        c.stroke=()=>{
            const m=c.getTransform();
            if (c.strokeStyle==='#ffec98' && c.globalAlpha>.4 && Math.hypot(m.e-target.tile.x,m.f-target.tile.y-11)<.01) petals++;
        };
        const offCharge=on('fx:commanderImpact',e=>{if(e.kind==='decree')releaseAt=e.releaseAt;});
        const offCast=on('input:commanderSkillUsed',e=>{
            if(e.skill!=='royal-order')return;
            casts++;
            drawFxLayer('aboveUnits',c,performance.now());
        });
        const offHeal=on('match:unitHpChanged',e=>{
            if (e.unit!==target || e.source!=='heal') return;
            healedAt=performance.now();
            if (++heals===1) repeated=s._royalOrder(king,target);
        });
        try {
            const accepted=s._royalOrder(king,target);
            const earlyRepeat=s._royalOrder(king,target);
            const snapshot=()=>[target.hp,target.remainingMP===target.getEffectiveSpeed(),target.canAct,!!target._irisLock,
                king.canAct,king.remainingMP,casts,heals];
            const now=snapshot(), locked=!!s._campaignInputLock;
            await s._campaignSequence;
            return {accepted,repeated,earlyRepeat,releaseAt,healedAt,locked,petals,now,after:snapshot(),released:!s._campaignInputLock,
                blocked:!s._royalOrder(king,target),expected:60+Math.round(.33*target.maxHp)};
        } finally { offCharge(); offCast(); offHeal(); }
    });
    assert.ok(castNow.accepted && castNow.locked && castNow.released && castNow.blocked);
    assert.equal(castNow.repeated,false);assert.equal(castNow.earlyRepeat,false);
    assert.ok(castNow.healedAt>=castNow.releaseAt-9);
    assert.equal(castNow.petals,3);
    assert.deepEqual(castNow.now,[60,false,false,true,true,castNow.now[5],0,0]);
    assert.ok(castNow.now[5]>0);
    assert.deepEqual(castNow.after,[castNow.expected,true,true,false,false,0,1,1]);
    console.log('✓ Adrian: locked charge, one synchronized heal, unlock, action refill and three visible petals at release');

    // With no caster in the presentation object, all light must originate
    // at the receiving tile. Track the current and released motes separately.
    const order=await p.evaluate(async()=>{
        const {settings}=await import('/js/settingsRuntime.js');
        const {drawRoyalOrder,drawOrderGround,ORDER_DURATION}=await import('/campaign/content/irisBlood/royalOrderFx.js');
        const target={tile:{x:244,y:212}};
        const sample=(elapsed,locked=true,oath=false)=>{
            const order={target,elapsed,locked,oath};
            const c=document.createElement('canvas').getContext('2d');
            const rays=trackColumns(c);
            let motes=0,petals=0,tip=0,flash=0,crest=0,arc=null,current=0;
            c.ellipse=(_x,_y,rx)=>{if(rx<3) motes++;};
            c.arc=(_x,_y,r,from,to)=>{arc={r,from,to};};
            c.fillText=g=>{if(g==='⚜️')crest++;};
            c.stroke=()=>{
                if (c.strokeStyle==='#ffec98') petals++;
                if (c.strokeStyle==='#fff5ff') current++;
                if (c.strokeStyle==='#f6b533' && arc?.r===21) tip=(arc.to-arc.from)/(Math.PI*2);
                if (c.strokeStyle==='#ffffff' && arc?.r===16) flash=c.globalAlpha;
            };
            drawOrderGround(c,order);
            drawRoyalOrder(c,order);
            return {motes,petals,tip,flash,crest,current,rays};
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
    assert.ok(order.shake.current && !order.shake.motes);
    assert.equal(order.impact.current,0);
    assert.equal(order.impact.motes,18);
    assert.ok(order.impact.tip>0 && order.impact.tip<1 && order.impact.flash>0);
    assert.equal(order.restored.tip,1);
    assert.equal(order.restored.flash,0);
    assert.equal(order.restored.crest,1);
    assert.equal(order.ordinary.crest,0);
    assert.equal(order.ordinary.motes,0);
    assert.equal(order.stable.current,0);
    assert.ok(order.quiet.petals===3 && order.quiet.tip===1 && !order.quiet.flash && !order.quiet.motes);
    assert.deepEqual(order.low,order.quiet);
    assert.deepEqual(errors,[]);
    console.log('✓ Adrian: no flight, current breaks into 18 motes, one white pulse, full action ring, oath and reduced motion');

    // Exercise both real lethal hits. The regent returns alone before the
    // interlude; the escort and one local particle burst per unit wait for
    // the last line (or skip), never appearing behind the theatre or curtain.
    for (const phase of [2,3]) {
        const transition=await p.evaluate(async phase=>{
            const {gameState:s}=await import('/js/state.js');
            const {registerFxLayer}=await import('/js/fxRegistry.js');
            const {particles}=await import('/js/effects.js');
            const find=id=>s.tiles.find(t=>t.unit?.id===id).unit;
            const boss=find('severus'),throne=s.tileMap.get('6,0');
            const start=performance.now(),initial=boss.tile.q;
            const audit=window.irisEscortAudit={early:false,arrival:null};
            const escorts=()=>s.tiles.filter(t=>t.unit?.id?.startsWith('bodyguard-'+phase+'-'));
            window.irisEscortCount=()=>escorts().length;
            let hidden=false,clear=false,unlocked=false,mounted=false;
            const off=registerFxLayer('top',()=>{
                const guards=escorts();
                const obscured=!!document.querySelector('.iris-theatre[data-scene="throne"], .iris-theatre-curtain');
                if (guards.length && obscured) audit.early=true;
                if (guards.length && !obscured) {
                    audit.arrival=guards.map(t=>[t.q,t.r,t.unit._rank,
                        particles.some(p=>p.gravity===60 && Math.hypot(p.x-t.x,p.y-t.y)<32)]);
                    audit.refilling=!!boss._campaignRefilling;
                    off();
                }
                if (obscured || mounted) return;
                hidden ||= !!boss._campaignHidden;
                unlocked ||= !s._campaignInputLock;
                if (boss._regentPhase===phase && !boss._campaignHidden && boss.tile===throne &&
                    boss.hp===1 && boss._campaignTargetable===false && !guards.length) {
                    clear=true;
                }
            },1100);
            const scene=new Promise(resolve=>{
                const observer=new MutationObserver(()=>{
                    if (!document.querySelector('.iris-theatre[data-scene="throne"]')) return;
                    observer.disconnect(); mounted=true;
                    resolve({initial,hidden,clear,unlocked,guards:escorts().length,ms:performance.now()-start});
                });
                observer.observe(document.body,{childList:true});
            });
            boss.applyDamage(2000,{source:'true',attacker:find('marcus')});
            return scene;
        },phase);
        assert.equal(transition.initial,phase===2?0:6);
        assert.ok(transition.hidden && transition.clear && !transition.unlocked && !transition.guards && transition.ms>=1240,
            'complete transfer before the novel '+JSON.stringify(transition));
        const film=p.locator('.iris-theatre[data-scene="throne"]');
        if (phase===2) {
            await film.locator('.skip').click();
        } else {
            const {count,blocked}=await p.evaluate(async()=>{
                const {gameState:s}=await import('/js/state.js');
                const {Unit}=await import('/js/Unit.js');
                const {scenes}=await import('/campaign/content/irisBlood/finaleScript.js');
                const {planBodyguard}=await import('/campaign/content/irisBlood/palaceRules.js');
                const {tile}=planBodyguard(s,3)[0];
                new Unit('infantry',s.factions.neutral,tile,false,'escort-tile-probe');
                return {count:scenes.letter.beats.length,blocked:[tile.q,tile.r]};
            });
            for(let i=0;i<count;i++) {
                assert.equal(await p.evaluate(()=>irisEscortCount()),0,'no escort anywhere during the dialogue');
                await film.locator('.next').click();
            }
            await p.waitForFunction(()=>irisEscortAudit.arrival);
            assert.ok(await p.evaluate(([q,r])=>!irisEscortAudit.arrival.some(([a,b])=>a===q&&b===r),blocked));
        }
        const seen=await p.waitForFunction(()=>irisEscortAudit.arrival && irisEscortAudit);
        const audit=await seen.jsonValue();
        assert.equal(audit.early,false);
        assert.equal(audit.refilling,true);
        assert.equal(audit.arrival.length,2);
        assert.ok(audit.arrival.every((row)=>row.at(-1)),'each escort has its own recruitment particles');
        if (phase===2) {
            for(let i=0;i<2;i++) await p.locator('.iris-theatre[data-scene="battle"] .next').click();
            await p.waitForFunction(()=>!document.querySelector('.iris-sequence-lock'));
        }
        console.log('✓ P'+phase+' throne return: regent arrives alone, two escorts appear with particles after '+(phase===2?'skip':'last line'));
    }
    // Aborting a mounted interlude (not skipping it) must never reinstate
    // a board whose required commander is already dead.
    const aborted=await browser.newPage({reducedMotion:'reduce'});
    aborted.on('pageerror',e=>errors.push(e.message));
    await aborted.goto(vite.resolvedUrls.local[0]+'iris-blood?stage=iris-16',{waitUntil:'domcontentloaded'});
    await aborted.locator('.iris-theatre[data-scene="palace"] .skip').click();
    for(let i=0;i<3;i++)await aborted.locator('.iris-theatre[data-scene="battle"] .next').click();
    await aborted.waitForFunction(()=>!document.querySelector('.iris-sequence-lock'));
    await aborted.evaluate(async()=>{
        window.escortState=(await import('/js/state.js')).gameState;
        window.escortUnit=id=>escortState.tiles.find(t=>t.unit?.id===id)?.unit;
        escortUnit('severus').applyDamage(2000,{source:'true',attacker:escortUnit('marcus')});
    });
    await aborted.locator('.iris-theatre[data-scene="throne"][data-cut]').waitFor();
    await aborted.evaluate(()=>{
        escortState._aureliaOathUsed={crown:99};
        escortUnit('adrian').applyDamage(2000,{source:'true',attacker:escortUnit('severus')});
    });
    await aborted.locator('#campaignResultOverlay.show').waitFor();
    assert.deepEqual(await aborted.evaluate(()=>[
        escortState.tiles.filter(t=>t.unit?.id?.startsWith('bodyguard-2-')).length,
        escortUnit('severus').hp,!!escortState._campaignSequence
    ]),[0,1,false]);
    await aborted.close();
    console.log('✓ aborting in the interlude does not spawn the escort or refill the regent');
    assert.deepEqual(errors,[]);
} finally {
    await browser?.close();
    await vite.close();
}
