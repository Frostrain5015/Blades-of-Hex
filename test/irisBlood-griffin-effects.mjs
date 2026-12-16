import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { createServer } from 'vite';
import { launchBrowser, skipGriffinPrologue } from './lib/helpers.mjs';
import { GRIFFIN_PERSONAL_SHIELD } from '../campaign/content/irisBlood/griffinGateRules.js';

const root='.tmp-iris';
await mkdir(root,{recursive:true});
const vite=await createServer({mode:'iris14-review',cacheDir:root+'/vite-griffin-effects',
    server:{port:0,host:'127.0.0.1',hmr:false},logLevel:'error'});
await vite.listen();
let browser;
try {
    browser=await launchBrowser();
    const page=await browser.newPage({viewport:{width:1440,height:880}});
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(vite.resolvedUrls.local[0]+'iris-blood?stage=iris-14');
    await skipGriffinPrologue(page);
    const hud=page.locator('#campaignInfoBar > #griffinShieldHud');
    const varo=page.locator('#campaignInfoBar > #griffinBossHud');
    const hudMode=mode=>(mode==='open'?varo:hud).waitFor({state:'visible'});
    await hudMode('closed');
    await page.evaluate(async()=>{window.griffinTestState=(await import('/js/state.js')).gameState;});
    const released=()=>page.waitForFunction(()=>
        !griffinTestState._campaignInputLock&&!griffinTestState._campaignSequence&&!document.querySelector('.iris-theatre'));
    await released();
    const settle=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    await settle(); // State release can precede the next composited frame.
    const royalPoints=await page.evaluate(async()=>{
        const {ctx}=await import('/js/canvasRuntime.js');
        const {getBoardCamera}=await import('/js/boardCamera.js');
        const s=griffinTestState, camera=getBoardCamera(s);
        const rect=ctx.canvas.getBoundingClientRect(), original=ctx.stroke;
        const probe=window.royalPreview={brackets:0,hexGlows:0,restore:()=>{ctx.stroke=original;}};
        ctx.stroke=function(...args){
            if(this.strokeStyle==='#fbd65e')probe.brackets++;
            if(this.strokeStyle==='#ffe885'&&this.shadowBlur===11)probe.hexGlows++;
            return original.apply(this,args);
        };
        return ['adrian','marcus'].map(id=>{
            const tile=s.tiles.find(t=>t.unit?.id===id);
            const {x,y}=camera.project(tile.x,tile.y);
            return [rect.left+x*rect.width/1000,rect.top+y*rect.height/750];
        });
    });
    await page.mouse.click(...royalPoints[0]);
    await page.mouse.move(...royalPoints[1]);
    await page.waitForFunction(()=>royalPreview.brackets>=6);
    assert.deepEqual(await page.evaluate(()=>{
        royalPreview.restore();
        const s=griffinTestState;
        return [s.selectedUnit?.id,s.hoveredTile?.unit?.id,!!s.cardTargeting,royalPreview.hexGlows];
    }),['adrian','marcus',false,0],'Royal Order uses the yellow unit reticle, not the ground glow or artillery aim');
    await page.keyboard.press('Escape');
    const readSet=()=>page.evaluate(()=>griffinTestState._griffinGate.towers.map(t=>({
        id:t.id,siteId:t.siteId,name:t.name,q:t.tile.q,r:t.tile.r,max:t.maxHp,hp:t.hp
    })));
    const openingSet=await readSet();
    assert.equal(new Set(openingSet.map(t=>t.q+','+t.r)).size,2);
    assert.equal(await varo.count(),0,'only the tower cards occupy this slot while the shield is up');
    assert.equal(await hud.locator('.griffin-tower-glyph').count(),2);
    const initialValues=openingSet.map(t=>t.max+' / '+t.max);
    assert.deepEqual(await hud.locator('.griffin-tower-value').allTextContents(),initialValues);
    assert.equal((await hud.innerText()).trim().replace(/\n+/g,'|'),initialValues.join('|'),'tower cards contain only HP numbers');
    const towerFont=await hud.locator('.griffin-tower-value').first().evaluate(el=>getComputedStyle(el).font);

    // Sample the real in-scene FX callbacks on an isolated transparent canvas.
    // Use the actual positions, not screenshot pixels tied to a device size.
    await page.evaluate(async()=>{
        const {gameState:s}=await import('/js/state.js');
        const {getBoardCamera}=await import('/js/boardCamera.js');
        const {drawFxLayer}=await import('/js/fxRegistry.js');
        const combat=await import('/rules/campaignCombat.js');
        const {emit}=await import('/js/eventBus.js');
        const {drawMapPlaceNames}=await import('/campaign/runtime/mapPlaceNames.js');
        const {buildGateEnvelope,nearestWardEdge}=await import('/campaign/content/irisBlood/griffinGateArt.js');
        const {getCityPoolTile}=await import('/rules/citySiege.js');
        const {updateDistrictColor}=await import('/js/gameLogic.js');
        const {relocate}=await import('/campaign/content/irisBlood/palaceRules.js');
        const sample=(at,layer='ground',offset=1200,camera=null)=>{
            const canvas=document.createElement('canvas');
            canvas.width=1000;canvas.height=750;
            const c=canvas.getContext('2d',{willReadFrequently:true});
            const xy=camera?camera.project(at.x,at.y):at;
            if(camera)camera.transform(c);
            drawFxLayer(layer,c,performance.now()+offset);
            const pixels=c.getImageData(Math.round(xy.x)-10,Math.round(xy.y)-10,21,21).data;
            let richBlue=0,coverage=0;
            for(let i=0;i<pixels.length;i+=4){
                if(!pixels[i+3])continue;
                coverage+=pixels[i+3];
                if(pixels[i+2]-pixels[i]>38&&pixels[i+3]>25)richBlue++;
            }
            return {richBlue,coverage};
        };
        window.griffinVisualProbe={
            sample,camera:getBoardCamera(s),s,refs:[...s._griffinGate.towers],
            feedMatches(which) {
                const city=s._griffinGate.sites[which];
                const envelope=buildGateEnvelope(s.tiles.filter(t=>getCityPoolTile(t,s.tileMap)===city));
                const expected=s._griffinGate.towers.map(t=>nearestWardEdge(t.tile,envelope));
                const curves=[], c=document.createElement('canvas').getContext('2d');
                const path=c.quadraticCurveTo.bind(c);
                c.quadraticCurveTo=(cx,cy,x,y)=>{curves.push({x,y});path(cx,cy,x,y);};
                drawFxLayer('ground',c,performance.now()+1200);
                return expected.every(end=>curves.some(point=>Math.hypot(end.x-point.x,end.y-point.y)<1e-4));
            },
            occupyOuter() {updateDistrictColor(s._griffinGate.sites.outwork,s.factions.crown);},
            moveBossOffCenter() {
                const {boss,sites}=s._griffinGate;
                // Fixture only: choose a safe empty neighbor in the scripted city.
                const empty=s.tiles.find(t=>!t.unit && getCityPoolTile(t,s.tileMap)===sites.barracks && t!==sites.barracks);
                if(!empty)throw new Error('No empty recall origin');
                relocate(s,boss,empty);
                return [empty.q,empty.r];
            },
            watchRecall() {
                const gate=s._griffinGate, trace=[];
                this.recallTrace=trace;
                const stamp=()=>{
                    if(!s._campaignSequence && gate.recharge)return;
                    trace.push({q:gate.boss.tile.q,r:gate.boss.tile.r,hidden:!!gate.boss._campaignHidden,recharge:gate.recharge});
                    requestAnimationFrame(stamp);
                };
                requestAnimationFrame(stamp);
            },
            places:()=>{
                const canvas=document.createElement('canvas'),c=canvas.getContext('2d'),names=[];
                c.fillText=(text)=>names.push(text);
                drawFxLayer('ground',c,performance.now()+1200);
                drawMapPlaceNames(c,s._campaignFactionConfig.board,s.tileMap);
                return names;
            },
            damage:(which,damage)=>combat.withCampaignCombatAction(s,{type:'griffin-effects-test'},()=>{
                for(const i of which)combat.damageCampaignStructure(s,s._griffinGate.towers[i].tile,damage,{kind:'attack'});
            }),
            round:()=>{
                const camp=s.factions.crown;
                emit('turn:ended',{camp,campKey:camp.id,turnCounter:s.turnCounter});
                const next=()=>emit('turn:started',{camp,campKey:camp.id,turnCounter:s.turnCounter});
                if(!s._griffinGate.recharge){next();return;}
                // Isolate the actual Guard entry beat from unit AI on this
                // FX bench. The native 3-camp loop is covered by griffin.mjs.
                const guard=s.factions.guard;
                emit('turn:started',{camp:guard,campKey:guard.id,turnCounter:s.turnCounter});
                s._campaignSequence.then(next);
            }
        };
    });
    assert.equal(await page.evaluate(()=>{
        const {camera,s}=griffinVisualProbe;
        const {camp,bayTown,bayPort,outwork,barracks}=s._griffinGate.sites;
        return ['x','y','zoom','dx','dy'].every(key=>camera.view[key]===camera.home[key])
            && [camp,bayTown,bayPort,outwork,barracks].every(tile=>{
                const {x,y}=camera.project(tile.x,tile.y);
                return x>=0&&y>=0&&x<=1000&&y<=750;
            });
    }),true,'opening returns to the compact home view, showing the western bases and both ward objectives');
    const pixels=()=>page.evaluate(()=>{
        const q=window.griffinVisualProbe,{outwork,barracks}=q.s._griffinGate.sites;
        return [q.sample(outwork),q.sample(barracks)];
    });
    const nativePlaceNames=()=>page.evaluate(()=>griffinVisualProbe.places());
    const mapLabels=['伊瑟河','洛汀河','狮鹫门','近卫军营'];
    assert.deepEqual(await nativePlaceNames(),mapLabels,'active towers add no labels');
    const scan=await page.evaluate(async()=>{
        const q=griffinVisualProbe, {outwork,barracks}=q.s._griffinGate.sites;
        const {getCityPoolTile}=await import('/rules/citySiege.js');
        const {buildGateEnvelope,drawShieldFootprint,nearestWardEdge,drawGriffinEnergy}=await import('/campaign/content/irisBlood/griffinGateArt.js');
        const cover=q.s.tiles.filter(t=>[outwork,barracks].includes(getCityPoolTile(t,q.s.tileMap)));
        const zones=buildGateEnvelope(cover);
        const canvas=document.createElement('canvas');canvas.width=1000;canvas.height=750;
        const c=canvas.getContext('2d',{willReadFrequently:true});
        const read=()=>c.getImageData(0,0,1000,750).data;
        const makeMask=zones=>{
            c.clearRect(0,0,1000,750);c.beginPath();
            for(const {loop} of zones){
                c.moveTo(loop[0].x,loop[0].y);
                for(const p of loop.slice(1))c.lineTo(p.x,p.y);
                c.closePath();
            }
            c.fill();return read();
        };
        const mask=makeMask(zones);
        const frame=(quiet,now,ripples=[])=>{
            c.clearRect(0,0,1000,750);
            drawShieldFootprint(c,zones,1,1,{quiet,now,start:0,closed:true,ripples});
            return read();
        };
        const a=frame(false,700),b=frame(false,2200),stillA=frame(true,700),stillB=frame(true,2200);
        const tower=q.s._griffinGate.towers[0], contact=nearestWardEdge(tower.tile,zones);
        const route={tower,index:0,contact};
        const onEdge=contact.ward.loop.some((g,i,loop)=>{
            const k=loop[(i+1)%loop.length], dx=k.x-g.x,dy=k.y-g.y;
            const cross=(contact.x-g.x)*dy-(contact.y-g.y)*dx;
            const dot=(contact.x-g.x)*dx+(contact.y-g.y)*dy;
            return Math.abs(cross)<1e-4&&dot>-1e-4&&dot<=dx*dx+dy*dy+1e-4;
        });
        const edgeEmissions=drawGriffinEnergy(c,[route],{quiet:false,now:820,start:0,gain:1});
        const quietEmissions=drawGriffinEnergy(c,[route],{quiet:true,now:820,start:0,gain:1});
        const destroyedEmissions=drawGriffinEnergy(c,[{...route,tower:{...tower,hp:0}}],
            {quiet:false,now:820,start:0,gain:1});
        const receivingMask=makeMask([contact.ward]);
        const rippleFrame=frame(false,2200,[{at:contact,progress:.32}]);
        const different=(u,v,i)=>[0,1,2,3].some(k=>u[i+k]!==v[i+k]);
        let sweep=0,spill=0,quietChanges=0,ripple=0,rippleSpill=0;
        for(let i=0;i<a.length;i+=4){
            if(different(a,b,i)){sweep++;if(!mask[i+3])spill++;}
            if(different(stillA,stillB,i))quietChanges++;
            if(different(b,rippleFrame,i)){ripple++;if(!receivingMask[i+3])rippleSpill++;}
        }
        return {sweep,spill,quietChanges,ripple,rippleSpill,onEdge,emits:edgeEmissions.length,
            quietEmits:quietEmissions.length,destroyedEmits:destroyedEmissions.length};
    });
    assert.ok(scan.sweep>4000,'periodic scan illuminates substantial protected ground');
    assert.equal(scan.spill,0,'scan must not touch a single pixel outside the exact covered tiles');
    assert.equal(scan.quietChanges,0,'reduced motion preserves the shape with no sweep or flicker');
    assert.equal(scan.onEdge,true,'power lands on an exact receiving frame edge');
    assert.ok(scan.emits>0 && scan.ripple>150,'edge arrival creates visible ward ripples');
    assert.equal(scan.rippleSpill,0,'ripple does not leave its receiving hex contour');
    assert.deepEqual([scan.quietEmits,scan.destroyedEmits],[0,0]);
    let [outer,inner]=await pixels();
    assert.ok(outer.richBlue>200 && inner.richBlue>200,'closed Phase 1 paints both independently protected areas');
    assert.equal(await page.evaluate(()=>griffinVisualProbe.feedMatches('outwork')),true,'both native feed paths hit the nearest outer edge');
    await page.screenshot({path:root+'/iris14-shield-closed.png'});
    await page.evaluate(()=>griffinVisualProbe.damage([0],999));
    assert.equal(await hud.locator('.griffin-tower [role=meter]').first().getAttribute('aria-valuenow'),'0');
    assert.equal(await hud.locator('.griffin-tower-value').first().textContent(),'0 / '+openingSet[0].max);
    assert.doesNotMatch(await hud.innerText(),/第|轮|供能|击破/);
    assert.deepEqual(await nativePlaceNames(),mapLabels,'destroyed tower does not affect map labels');
    [outer,inner]=await pixels();
    assert.ok(outer.richBlue>200&&inner.richBlue>200,'one destroyed source does not open the shield');
    await settle();
    await page.screenshot({path:root+'/iris14-shield-one-tower-destroyed.png'});
    await page.evaluate(()=>griffinVisualProbe.round());
    for(const cut of ['tower-restore-1','tower-restore-2']) {
        await page.locator('.iris-theatre[data-scene="battle"][data-cut="'+cut+'"] .next').click();
    }
    await released();
    assert.deepEqual(await readSet(),openingSet,'incomplete ordinary turn restores the same sites');
    await page.evaluate(()=>griffinVisualProbe.damage([0,1],999));
    await hudMode('closed');
    assert.equal(await varo.count(),0,'Varo remains warded by the independent barracks');
    assert.deepEqual(await hud.locator('.griffin-tower-value').allTextContents(),openingSet.map(t=>'0 / '+t.max));
    [outer,inner]=await pixels();
    assert.ok(outer.richBlue<35&&inner.richBlue>200,'only the outer footprint falls with its towers');
    for(const cut of ['wounded','passage','soldier','cover']) {
        await page.locator('.iris-theatre[data-scene="battle"][data-cut="'+cut+'"] .next').click();
    }
    await released();
    await settle();
    await page.screenshot({path:root+'/iris14-outer-open-barracks-standing.png'});
    await page.evaluate(()=>griffinVisualProbe.occupyOuter());
    for(const cut of ['amnesty','retreat','plea','stand']) {
        await page.locator('.iris-theatre[data-scene="battle"][data-cut="'+cut+'"] .next').click();
    }
    await released();
    await hudMode('open');
    assert.deepEqual(await nativePlaceNames(),mapLabels,'opening a ward leaves the geography labels stable');
    [outer,inner]=await pixels();
    assert.ok(outer.richBlue<35 && inner.richBlue<35,'no blue domes after both towers break');
    assert.equal(await hud.count(),0,'Varo replaces the complete tower strip');
    assert.equal(await varo.locator('.regent-name-label').textContent(),'瓦罗');
    assert.equal(await varo.locator('.regent-title').textContent(),'奥雷利亚王国近卫军统领');
    assert.match(await varo.locator('.regent-faction-flag').getAttribute('src'),/aurelia-regency\.svg$/);
    const maximum=await page.evaluate(()=>griffinVisualProbe.s._griffinGate.boss.maxHp);
    assert.equal(await varo.locator('.regent-value').textContent(),maximum+' / '+maximum);
    assert.equal(await varo.locator('.regent-percent').textContent(),'100%');
    assert.equal(await varo.locator('.regent-track').evaluate(el=>getComputedStyle(el).font),towerFont,'tower and boss HP use the exact same numeral typography');
    assert.match(await varo.locator('.regent-effects [role=img]').first().getAttribute('aria-label'),new RegExp('铁卫护盾 '+GRIFFIN_PERSONAL_SHIELD));
    assert.doesNotMatch(await varo.innerText(),/第|轮|复盾|攻击窗口/);
    await settle();
    await page.screenshot({path:root+'/iris14-shield-open.png'});
    await page.setViewportSize({width:650,height:390});
    await settle();
    assert.equal(await varo.evaluate(el=>{
        const meter=el.querySelector('.regent-track');
        const a=meter.querySelector('.regent-value').getBoundingClientRect();
        const b=meter.querySelector('.regent-percent').getBoundingClientRect();
        return el.clientWidth>150&&el.scrollWidth<=el.clientWidth+1&&a.right<b.left;
    }),true,'Varo name and native numerals fit in phone landscape');
    await page.screenshot({path:root+'/iris14-varo-quiet-landscape.png'});
    await page.setViewportSize({width:1440,height:880});
    // The first fall of the outer district interrupts this window. Walk
    // its actual counterattack, then break the new trio for a regular cycle.
    await page.evaluate(()=>griffinVisualProbe.round());
    await page.locator('.iris-theatre[data-cut="varo-reprisal"] .next').click();
    await released();
    await hudMode('closed');
    const counterSet=await readSet();
    assert.notDeepEqual(counterSet,openingSet);
    assert.equal(await page.evaluate(()=>griffinVisualProbe.feedMatches('barracks')),true);
    await page.evaluate(()=>griffinVisualProbe.damage([0,1],999));
    await hudMode('open');
    const origin=await page.evaluate(()=>griffinVisualProbe.moveBossOffCenter());
    await page.evaluate(()=>{
        const q=griffinVisualProbe;
        q.round();
        q.watchRecall();
        q.round();
    });
    await page.waitForFunction(()=>griffinVisualProbe.s._griffinGate.boss._campaignHidden===true);
    await page.waitForFunction(()=>griffinVisualProbe.s._griffinGate.recharge===true);
    for(const cut of ['recall-charge-1','recall-charge-2']) {
        await page.locator('.iris-theatre[data-scene="battle"][data-cut="'+cut+'"] .next').click();
    }
    await released();
    const recall=await page.evaluate(()=>{
        const q=griffinVisualProbe, gate=q.s._griffinGate;
        const {x,y}=gate.boss.tile;
        return {
            trace:q.recallTrace,
            position:[gate.boss.tile.q,gate.boss.tile.r],
            center:[gate.sites.barracks.q,gate.sites.barracks.r],
            under:q.sample({x,y:y-25},'underUnits').richBlue,
            top:q.sample({x,y:y-25},'top').richBlue
        };
    });
    assert.deepEqual(recall.position,recall.center);
    assert.ok(recall.trace.some(({q,r,hidden})=>q===origin[0]&&r===origin[1]&&hidden),'Varo disappears from origin before committing');
    assert.ok(recall.trace.some(({q,r,hidden})=>q===recall.center[0]&&r===recall.center[1]&&hidden),'destination settles after placement while sprite is hidden');
    assert.ok(recall.under>40&&recall.top===0,'recharge glow is blue and drawn below the pawn');
    // Keep the cue legible beyond Varo's sprite, even if the camera
    // points at the other flank. It must settle once, not flash in a loop.
    const field=await page.evaluate(async()=>{
        const {drawVaroIntake,drawVaroRecharge}=await import('/campaign/content/irisBlood/griffinVaroArt.js');
        const {camera,s}=griffinVisualProbe, at=s._griffinGate.boss.tile;
        const canvas=document.createElement('canvas');canvas.width=400;canvas.height=300;
        const c=canvas.getContext('2d',{willReadFrequently:true});
        const draw=(t,quiet=false)=>{
            c.clearRect(0,0,400,300);c.save();c.scale(.4,.4);camera.transform(c);
            drawVaroIntake(c,at,t,quiet,camera);drawVaroRecharge(c,at,t,quiet);
            c.restore();return c.getImageData(0,0,400,300).data;
        };
        const corners=data=>[0,399,400*299,400*300-1].map(i=>data[4*i+3]);
        const burst=draw(880),steady=draw(5000),quietA=draw(400,true),quietB=draw(3300,true);
        let streams=0,sustained=0;
        for(let i=0;i<burst.length;i+=4) {
            if (i/4%400<100 && burst[i+2]>190 && burst[i+1]>130)streams++;
            if (i/4%400<100 && steady[i+2]>190 && steady[i+1]>130 && steady[i+3]>80)sustained++;
        }
        return {burst:corners(burst),steady:corners(steady),streams,sustained,still:quietA.every((v,i)=>v===quietB[i])};
    });
    assert.ok(field.burst.every(a=>a>105)&&field.streams>25,'the initial intake reaches the edges and sends bright currents from the far flank');
    assert.ok(field.steady.every(a=>a<50),'sustained charge restores normal battlefield legibility');
    assert.ok(field.sustained>10,'the steady intake still reaches across the far flank');
    assert.equal(field.still,true,'the reduced-motion signal is static');
    await page.screenshot({path:root+'/iris14-varo-recharge.png'});
    assert.doesNotMatch(await varo.innerText(),/第|轮|复盾|禁锢/,'warning remains outside the boss HUD');
    const release=await page.evaluate(()=>{
        const q=griffinVisualProbe,gate=q.s._griffinGate;
        q.round();
        const tips=gate.towers.map(({tile})=>({x:tile.x,y:tile.y-35}));
        const reading=(at,ms)=>q.sample(at,'ground',ms).richBlue;
        return {
            lock:!!q.s._campaignInputLock,closed:gate.closed,charge:gate.recharge,
            focus:reading(gate.boss.tile,170),
            ignitions:tips.map((at,i)=>reading(at,485+85*i)),
            seal:reading(gate.sites.barracks,1190),
        };
    });
    assert.ok(release.lock&&release.closed&&!release.charge,'the cast holds the Guard turn with the rule already active');
    assert.ok(release.focus>200 && release.ignitions.every(n=>n>200)&&release.seal>200,
        'the release lights Varo, both real tower crystals, then the inner ward: '+JSON.stringify(release));
    await hudMode('closed');
    for(const cut of ['reclosed-1','reclosed-2']) {
        await page.locator('.iris-theatre[data-scene="battle"][data-cut="'+cut+'"] .next').click();
    }
    await released();
    [outer,inner]=await pixels();
    assert.ok(outer.richBlue<145 && inner.richBlue>200,'only the inner barracks receives a Phase 2 shield (a feeder may cross the outer court)');
    assert.equal(await page.evaluate(()=>griffinVisualProbe.feedMatches('barracks')),true,'all live beams move to the exact barracks edge after outer capture');
    const rebuilt=await readSet();
    assert.ok(rebuilt.some((t,i)=>t.q!==counterSet[i].q||t.r!==counterSet[i].r),'a real reclosure draws a different set');
    assert.equal(await page.evaluate(()=>griffinVisualProbe.refs.every((t,i)=>t===griffinVisualProbe.s._griffinGate.towers[i])),true);
    assert.equal(await varo.count(),0);
    assert.deepEqual(await hud.locator('.griffin-tower-value').allTextContents(),rebuilt.map(t=>t.max+' / '+t.max));
    assert.deepEqual(await nativePlaceNames(),mapLabels,'new tower sites do not add any labels');

    await page.evaluate(()=>{
        const {camera,s}=griffinVisualProbe,{x,y}=s._griffinGate.sites.barracks;
        const point=camera.project(x,y);
        camera.zoomAt(point.x,point.y,1.82);
    });
    await page.waitForFunction(()=>griffinVisualProbe.camera.view.zoom>1.5);
    const over=await page.evaluate(()=>{
        const q=griffinVisualProbe, {barracks}=q.s._griffinGate.sites;
        return q.sample(barracks,'ground',1200,q.camera).richBlue;
    });
    assert.ok(over>200,'blue shield remains centered at the barracks under camera zoom');
    await settle();
    await page.screenshot({path:root+'/iris14-shield-rebuilt-zoom.png'});

    await page.evaluate(()=>griffinVisualProbe.camera.reset());
    await page.setViewportSize({width:650,height:390});
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.waitForFunction(()=>document.querySelector('#griffinShieldHud')?.dataset.still==='true');
    assert.equal(await hud.evaluate(el=>{
        const bar=el.closest('#topBar'), b=el.getBoundingClientRect(), r=bar.getBoundingClientRect();
        return b.width>250&&b.left>=r.left&&b.right<=r.right+1&&
            [...el.querySelectorAll('.griffin-tower')].every(t=>t.scrollWidth<=t.clientWidth+1);
    }),true,'compact battle HUD remains visible with both labels in supported phone landscape');
    await settle();
    await page.screenshot({path:root+'/iris14-shield-quiet-landscape.png'});
    await page.evaluate(()=>{
        const q=griffinVisualProbe;
        q.damage([0,1],999);
        q.moveBossOffCenter();
        q.round();q.round();
    });
    await released();
    await page.waitForFunction(()=>{
        const gate=griffinVisualProbe.s._griffinGate;
        return gate.recharge&&gate.boss.tile===gate.sites.barracks&&!gate.boss._campaignHidden;
    });
    assert.equal(await varo.getAttribute('data-still'),'true','reduced-motion landing is immediate and the static recharge remains');
    await page.evaluate(()=>griffinVisualProbe.round());
    await hudMode('closed');
    await page.setViewportSize({width:390,height:844});
    assert.equal(await page.locator('#portraitWarning').isVisible(),true,'portrait preserves the existing rotation prompt');
    assert.equal(await hud.isVisible(),false);
    await page.setViewportSize({width:844,height:390});
    assert.equal(await hud.isVisible(),true,'HUD returns on rotation without reinstalling the effect');
    assert.deepEqual(errors,[]);
    console.log('✓ Stage 14 live shield: moving tower HP cards, native Varo panel swap/typography, exact edge supply, scoped reclosure and desktop/mobile layouts');
} finally {
    await browser?.close();
    await vite.close();
}
