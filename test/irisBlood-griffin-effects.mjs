import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { createServer } from 'vite';
import { launchBrowser, skipGriffinPrologue } from './lib/helpers.mjs';
import { GRIFFIN_SHARED_WARD_HP, GRIFFIN_VARO_PHASE_HP } from '../campaign/content/irisBlood/griffinGateRules.js';
import { WARD_HAIRLINE } from '../campaign/content/irisBlood/griffinGateArt.js';
import { towerIgnition, WARD_SCAN_START, WARD_SCAN_MS } from '../campaign/content/irisBlood/griffinVaroArt.js';

const root='.tmp-iris';
await mkdir(root,{recursive:true});
const local=process.env.BOH_RESULT_TEST_URL;
const vite=local?null:await createServer({mode:'iris14-review',cacheDir:root+'/vite-griffin-effects',
    server:{port:0,host:'127.0.0.1',hmr:false},logLevel:'error'});
await vite?.listen();
let browser;
try {
    browser=await launchBrowser();
    const page=await browser.newPage({viewport:{width:1440,height:880}});
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.addInitScript(()=>{performance.setResourceTimingBufferSize(8192);window.griffinModule=path=>
        import(performance.getEntriesByType('resource').findLast(e=>new URL(e.name).pathname===path)?.name||path);});
    await page.goto(new URL('/iris-blood?stage=iris-14',local||vite.resolvedUrls.local[0]).href);
    await skipGriffinPrologue(page);
    const hud=page.locator('#campaignInfoBar > #griffinShieldHud');
    const varo=page.locator('#campaignInfoBar > #griffinBossHud');
    const hudMode=mode=>(mode==='open'?varo:hud).waitFor({state:'visible'});
    await hudMode('closed');
    await page.evaluate(async()=>{window.griffinTestState=(await griffinModule('/js/state.js')).gameState;});
    const released=()=>page.waitForFunction(()=>
        !griffinTestState._campaignInputLock&&!griffinTestState._campaignSequence&&!document.querySelector('.iris-theatre'))
        .catch(async error=>{
            const pending=await page.evaluate(()=>({camp:griffinTestState.currentCamp?.id,
                round:griffinTestState._griffinGate.round, cut:document.querySelector('.iris-theatre')?.dataset.cut,
                towers:griffinTestState._griffinGate.towers.map(t=>t.hp)}));
            throw new Error('Battle sequence did not release: '+JSON.stringify(pending),{cause:error});
        });
    await released();
    const settle=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    await settle(); // State release can precede the next composited frame.
    const royalPoints=await page.evaluate(async()=>{
        const {ctx}=await griffinModule('/js/canvasRuntime.js');
        const {getBoardCamera}=await griffinModule('/js/boardCamera.js');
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
    assert.equal((await hud.innerText()).trim().replace(/\n+/g,'|'),[...initialValues,'群盾 '+GRIFFIN_SHARED_WARD_HP[0]+' / '+GRIFFIN_SHARED_WARD_HP[0]].join('|'),'tower and shared shield gauges, no duplicate unit shield');
    const towerFont=await hud.locator('.griffin-tower-value').first().evaluate(el=>getComputedStyle(el).font);

    // Sample the real in-scene FX callbacks on an isolated transparent canvas.
    // Use the actual positions, not screenshot pixels tied to a device size.
    await page.evaluate(async()=>{
        const {gameState:s}=await griffinModule('/js/state.js');
        const {getBoardCamera}=await griffinModule('/js/boardCamera.js');
        const {drawFxLayer}=await griffinModule('/js/fxRegistry.js');
        const combat=await griffinModule('/rules/campaignCombat.js');
        const {emit}=await griffinModule('/js/eventBus.js');
        const {drawMapPlaceNames}=await griffinModule('/campaign/runtime/mapPlaceNames.js');
        const {buildGateEnvelope,nearestWardEdge}=await griffinModule('/campaign/content/irisBlood/griffinGateArt.js');
        const {getCityPoolTile}=await griffinModule('/rules/citySiege.js');
        const {updateDistrictColor}=await griffinModule('/js/gameLogic.js');
        const {relocate}=await griffinModule('/campaign/content/irisBlood/palaceRules.js');
        const sample=(at,layer='wardGlass',offset=1200,camera=null,stamp=performance.now())=>{
            const canvas=document.createElement('canvas');
            canvas.width=1000;canvas.height=750;
            const c=canvas.getContext('2d',{willReadFrequently:true});
            const xy=camera?camera.project(at.x,at.y):at;
            if(camera)camera.transform(c);
            drawFxLayer(layer,c,stamp+offset);
            const pixels=c.getImageData(Math.round(xy.x)-10,Math.round(xy.y)-10,21,21).data;
            let richBlue=0,coverage=0;
            for(let i=0;i<pixels.length;i+=4){
                if(!pixels[i+3])continue;
                coverage+=pixels[i+3];
                if(pixels[i+2]-pixels[i]>38&&pixels[i+3]>7)richBlue++;
            }
            return {richBlue,coverage};
        };
        const makeProbe=()=>{
            const canvas=document.createElement('canvas');canvas.width=1000;canvas.height=750;
            const c=canvas.getContext('2d',{willReadFrequently:true});
            return {canvas,c};
        };
        const maskedArt=new WeakMap();
        window.griffinVisualProbe={
            sample,camera:getBoardCamera(s),s,refs:[...s._griffinGate.towers],
            foundations() {
                const {c}=makeProbe(), shown=[];
                const native=c.drawImage.bind(c);
                c.drawImage=(...args)=>{
                    const [_,left,top,width,height]=args;
                    if(width===40&&height===24)shown.push([left+20,top+10].join(','));
                    return native(...args);
                };
                drawFxLayer('ground',c,performance.now()+1200);
                const eligible=s._griffinGate.towerSites.map(site=>site.tile).filter(tile=>tile._campaignReservedForTower);
                return JSON.stringify(shown.sort())===JSON.stringify(eligible.map(({x,y})=>[x,y].join(',')).sort());
            },
            attackProfile(stamp,ms,tile,colors,layer='underUnits',housing=false) {
                // Let the real renderer set its clip masks and transforms,
                // but capture only the chosen world-space stroke passes.
                const {canvas,c}=makeProbe(), native=c.stroke.bind(c);
                const styles=colors.map(value=>{c.strokeStyle=value;return c.strokeStyle;});
                c.stroke=(...args)=>{if(styles.includes(c.strokeStyle))native(...args);};
                // Pre-rendered wards and tower housings no longer issue a
                // live stroke per frame. Select their resolved pixels from
                // the native blit as well, without changing runtime artwork.
                const blit=c.drawImage.bind(c),wanted=colors.map(hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)));
                c.drawImage=(bitmap,...args)=>{
                    // Spell strands remain vector paths. Pale pixels in a
                    // resting tower sprite are not an airborne recast beam.
                    if(!colors.includes('#b8e9f9ad')&&!colors.includes('#122542'))return;
                    if(!bitmap.width||!bitmap.height)return;
                    const immutable=bitmap instanceof ImageBitmap,key=colors.join('|');
                    let variants=immutable?maskedArt.get(bitmap):null;
                    if(variants?.has(key))return blit(variants.get(key),...args);
                    const raster=new OffscreenCanvas(bitmap.width,bitmap.height);
                    const brush=raster.getContext('2d',{willReadFrequently:true});
                    brush.drawImage(bitmap,0,0);
                    const data=brush.getImageData(0,0,raster.width,raster.height),rgba=data.data;
                    for(let i=0;i<rgba.length;i+=4) {
                        // Edges are already antialiased against their blue
                        // undercoat; exact RGB equality would drop that ink.
                        if(rgba[i+3]&&!wanted.some(([r,g,b])=>
                            Math.abs(rgba[i]-r)<17&&Math.abs(rgba[i+1]-g)<17&&Math.abs(rgba[i+2]-b)<17))rgba[i+3]=0;
                    }
                    brush.putImageData(data,0,0);
                    if(immutable) {
                        if(!variants){variants=new Map();maskedArt.set(bitmap,variants);}
                        variants.set(key,raster);
                    }
                    blit(raster,...args);
                };
                c.fill=()=>{};c.fillRect=()=>{};c.fillText=()=>{};c.strokeRect=()=>{};
                drawFxLayer(layer,c,stamp+ms);
                const span=tile?44:1000, y0=housing?Math.max(0,Math.round(tile.y)-90):0, x0=tile?Math.max(0,Math.round(tile.x)-22):0;
                const height=housing?Math.min(canvas.height-y0,118):canvas.height;
                const data=c.getImageData(x0,y0,span,height).data;
                let bottom=-1,top=Infinity,count=0,xSum=0,coverage=0;
                for(let i=0;i<data.length;i+=4) {
                    if(data[i+3]<24)continue;
                    const y=y0+Math.floor(i/4/span),x=x0+i/4%span;
                    bottom=Math.max(bottom,y);top=Math.min(top,y);count++;xSum+=x;coverage+=data[i+3];
                }
                return {top,bottom,count,coverage,meanX:count?xSum/count:0};
            },
            envelope(which) {
                const gate=s._griffinGate,city=gate.sites[which];
                const cells=s.tiles.filter(t=>getCityPoolTile(t,s.tileMap)===city);
                if(which==='barracks'&&gate.varoRetreated&&gate.sharedWard.hp>0){
                    const aura=s.tiles.filter(t=>s._campaignCombat.wardZone(t,gate.boss)==='varo');
                    const dist=(a,b)=>Math.max(Math.abs(a.q-b.q),Math.abs(a.r-b.r),Math.abs(a.q+a.r-b.q-b.r));
                    if(cells.some(t=>aura.some(a=>dist(a,t)<=1)))for(const t of aura)if(!cells.includes(t))cells.push(t);
                }
                return buildGateEnvelope(cells);
            },
            feedMatches(which) {
                const envelope=this.envelope(which);
                const expected=s._griffinGate.towers.map(t=>nearestWardEdge(t.tile,envelope));
                const curves=[], c=document.createElement('canvas').getContext('2d');
                const path=c.quadraticCurveTo.bind(c);
                c.quadraticCurveTo=(cx,cy,x,y)=>{curves.push({x,y});path(cx,cy,x,y);};
                drawFxLayer('ground',c,performance.now()+1200);
                return expected.every(end=>curves.some(point=>Math.hypot(end.x-point.x,end.y-point.y)<1e-4));
            },
            occupyOuter() {
                const gate=s._griffinGate;
                updateDistrictColor(gate.sites.outwork,s.factions.crown);
                // Isolate the shield art from independent Guard raid cutscenes.
                gate.outerCapturedRound=Infinity;
                gate.sites.market.camp=s.factions.guard;
            },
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
                const next=async()=>{
                    while(s._campaignSequence)await s._campaignSequence;
                    s.currentCamp=camp;
                    emit('turn:started',{camp,campKey:camp.id,turnCounter:s.turnCounter});
                };
                // Keep scripted effects native and suppress ordinary orders
                // on this FX bench. griffin.mjs covers the full three-camp loop.
                const guard=s.factions.guard;
                s.currentCamp=guard;
                s.playerGold[guard.id]=0;
                for(const {unit} of s.tiles)if(unit?.camp===guard)unit.canAct=false;
                emit('turn:started',{camp:guard,campKey:guard.id,turnCounter:s.turnCounter});
                void next();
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
        const {getCityPoolTile}=await griffinModule('/rules/citySiege.js');
        const {buildGateEnvelope,drawShieldFootprint,nearestWardEdge,drawGriffinEnergy}=await griffinModule('/campaign/content/irisBlood/griffinGateArt.js');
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
    assert.ok(outer.richBlue>200 && inner.richBlue>200,'closed Phase 1 paints both independently protected areas: '+JSON.stringify([outer,inner]));
    assert.equal(await page.evaluate(()=>griffinVisualProbe.feedMatches('outwork')),true,'both native feed paths hit the nearest outer edge');
    await page.screenshot({path:root+'/iris14-shield-closed.png'});
    assert.equal(await page.evaluate(()=>griffinVisualProbe.foundations()),true,'initial phase shows every and only blocked tower pad');
    const crumble=await page.evaluate(()=>{
        const q=griffinVisualProbe, tower=q.s._griffinGate.towers[0].tile;
        q.damage([0],999);
        const stamp=performance.now();
        const shell=['#122542','#c9e1e9','#c7fcff'];
        return {
            start:q.attackProfile(stamp,8,tower,shell),
            halfway:q.attackProfile(stamp,235,tower,shell),
            gone:q.attackProfile(stamp,499,tower,shell),
            foot:q.foundations(),
        };
    });
    assert.ok(crumble.start.count>0&&crumble.halfway.count>0&&crumble.halfway.top>crumble.start.top+13,JSON.stringify(crumble));
    assert.equal(crumble.gone.count,0,'destroyed tower crumbles all the way to the fixed base');
    assert.equal(crumble.foot,true,'destroyed tower leaves a visible impassable pad');
    assert.equal(await hud.locator('.griffin-tower [role=meter]').first().getAttribute('aria-valuenow'),'0');
    assert.equal(await hud.locator('.griffin-tower-value').first().textContent(),'0 / '+openingSet[0].max);
    assert.equal(await hud.locator('.griffin-tower-glyph').first().evaluate(icon=>
        icon.getContext('2d').getImageData(0,0,icon.width,icon.height).data.some((v,i)=>i%4===3&&v>40)),true,
        'destroyed tower HUD shows the socket instead of a blank glyph');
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
    await page.evaluate(()=>{griffinVisualProbe.damage([0],999);griffinVisualProbe.round();});
    await page.locator('.iris-theatre[data-scene="battle"][data-cut="tower-restore-1"] .next').click();
    await released();
    assert.deepEqual(await readSet(),openingSet,'second failed attempt still announces an in-place repair');
    const failing=await page.evaluate((hairline)=>{
        const q=griffinVisualProbe,{outwork}=q.s._griffinGate.sites;
        const east={x:Math.max(...q.envelope('barracks').map(region=>region.right))-6};
        q.damage([0,1],999);
        const stamp=performance.now();
        return {outer:[45,120,175,237,275,525].map(ms=>q.sample(outwork,'wardGlass',ms,null,stamp).coverage),
            inner:[45,120,175,237,275,525].map(ms=>q.attackProfile(stamp,ms,east,[hairline],'wardGlass').coverage)};
    },WARD_HAIRLINE);
    const [bright,dip,again,secondDip,residual]=failing.outer.map(v=>v-failing.outer.at(-1));
    assert.ok(bright>dip*1.6 && again>dip*1.55 && again>secondDip*1.55 && residual>secondDip*1.15,
        'collapsing outer ward flickers over the unchanged road before disappearing: '+JSON.stringify(failing));
    assert.ok(failing.inner[0]>2500&&failing.inner.every(n=>n===failing.inner[0]),'independent barracks perimeter does not flicker with the outer ward');
    await hudMode('open');
    assert.equal(await varo.count(),1,'Varo at the gate is exposed after the outer circuit falls');
    assert.equal(await varo.locator('.regent-value').textContent(),GRIFFIN_VARO_PHASE_HP[0]+' / '+GRIFFIN_VARO_PHASE_HP[0]);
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
    // Retreat leaves charge particles over the barracks; distinguish
    // those from an active ward rather than rejecting all blue pixels.
    assert.deepEqual(await page.evaluate(async()=>{
        const {s}=griffinVisualProbe;
        return ['outwork','barracks'].map(id=>s._campaignCombat.wardZone(s._griffinGate.sites[id],null));
    }),[null,'varo']);
    assert.equal(await hud.count(),0,'Varo replaces the complete tower strip');
    assert.equal(await varo.locator('.regent-name-label').textContent(),'瓦罗');
    assert.equal(await varo.locator('.regent-title').textContent(),'奥雷利亚王国近卫军统领');
    assert.match(await varo.locator('.regent-faction-flag').getAttribute('src'),/aurelia-regency\.svg$/);
    const maximum=await page.evaluate(()=>griffinVisualProbe.s._griffinGate.boss.maxHp);
    assert.equal(await varo.locator('.regent-value').textContent(),maximum+' / '+maximum);
    assert.equal(await varo.locator('.regent-percent').textContent(),'100%');
    assert.equal(await varo.locator('.regent-track').evaluate(el=>getComputedStyle(el).font),towerFont,'tower and boss HP use the exact same numeral typography');
    assert.equal(await varo.locator('.griffin-shared-ward').textContent(),'群盾 '+GRIFFIN_SHARED_WARD_HP[1]+' / '+GRIFFIN_SHARED_WARD_HP[1]);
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
    }),true,'Varo name and native numerals fit in a narrow desktop window');
    await page.screenshot({path:root+'/iris14-varo-quiet-landscape.png'});
    await page.setViewportSize({width:1440,height:880});
    // The first fall of the outer district interrupts this window. Walk
    // its actual counterattack, then break the rebuilt pair for a regular cycle.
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
    await page.evaluate(()=>griffinVisualProbe.round());
    await released();
    await page.evaluate(()=>{
        const q=griffinVisualProbe;
        q.watchRecall();
        q.round();
    });
    await page.waitForFunction(()=>griffinVisualProbe.recallTrace.some(frame=>frame.hidden));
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
        const {drawVaroIntake,drawVaroRecharge}=await griffinModule('/campaign/content/irisBlood/griffinVaroArt.js');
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
    const release=await page.evaluate(({ignition,scanAt,scanMs,hairline})=>{
        const q=griffinVisualProbe,gate=q.s._griffinGate;
        q.round();
        const stamp=performance.now(), sites=gate.towers.map(({tile})=>tile);
        const edges=[hairline], violet=['#fff0ff'], blue=['#e4ffff'];
        const rim=ms=>q.attackProfile(stamp,ms,null,edges,'wardGlass');
        return {
            lock:!!q.s._campaignInputLock,closed:gate.closed,charge:gate.recharge,
            focus:q.sample(gate.boss.tile,'ground',170,null,stamp).richBlue,
            descents:sites.map((tile,i)=>[ignition[i]-90,ignition[i]-27].map(ms=>({
                violet:q.attackProfile(stamp,ms,tile,violet),
                blue:q.attackProfile(stamp,ms,tile,blue),
            }))),
            assembly:sites.map((tile,i)=>[ignition[i]+125,ignition[i]+237].map(ms=>
                q.attackProfile(stamp,ms,tile,['#122542','#c9e1e9','#c7fcff'],'underUnits',true))),
            rim:[scanAt-32,scanAt+scanMs*.36,scanAt+scanMs*.71,scanAt+scanMs+37].map(rim),
            foundation:q.foundations(),
        };
    },{ignition:[towerIgnition(0),towerIgnition(1)],scanAt:WARD_SCAN_START,scanMs:WARD_SCAN_MS,hairline:WARD_HAIRLINE});
    assert.ok(release.lock&&release.closed&&!release.charge,'the cast holds the Guard turn with the rule already active');
    assert.ok(release.focus>200,'Varo initiates the spell visibly: '+JSON.stringify(release));
    assert.ok(release.descents.every(([early,late])=>['violet','blue'].every(color=>
        (early[color].count>10||(early[color].count===0&&late[color].top===0&&late[color].count>10))
            &&late[color].bottom>early[color].bottom+38)),
        'both distinct strands descend together on both real pads: '+JSON.stringify(release.descents));
    assert.ok(release.assembly.every(([early,late])=>early.count>0&&late.top<early.top-12),
        'tower housing grows from its fixed base toward the crystal: '+JSON.stringify(release.assembly));
    const [before,near,mid,full]=release.rim;
    assert.ok(before.count===0&&near.count>0&&mid.count>near.count*1.24&&full.count>mid.count&&full.meanX>near.meanX+24,
        'first directional scan draws the true boundary from near to far instead of jumping to the full zone: '+JSON.stringify(release.rim));
    assert.equal(release.foundation,true,'phase change keeps exactly the still-blocked pads marked');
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
        return q.sample(barracks,'wardGlass',1200,q.camera).richBlue;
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
    }),true,'compact battle HUD remains visible with both labels in a short desktop window');
    await settle();
    await page.screenshot({path:root+'/iris14-shield-quiet-landscape.png'});
    await page.evaluate(()=>{
        const q=griffinVisualProbe;
        q.damage([0,1],999);
        q.moveBossOffCenter();
        q.round();
    });
    await released();
    await page.evaluate(()=>griffinVisualProbe.round());
    await page.locator('.iris-theatre[data-scene="battle"][data-cut="recall-charge-1"] .next').click();
    await released();
    await page.waitForFunction(()=>{
        const gate=griffinVisualProbe.s._griffinGate;
        return gate.recharge&&gate.boss.tile===gate.sites.barracks&&!gate.boss._campaignHidden;
    });
    assert.equal(await varo.getAttribute('data-still'),'true','reduced-motion landing is immediate and the static recharge remains');
    const quietRebuild=await page.evaluate(()=>{
        const q=griffinVisualProbe,{barracks}=q.s._griffinGate.sites;
        q.round();
        const stamp=performance.now();
        return {
            ward:[50,180,260].map(ms=>q.sample(barracks,'wardGlass',ms,null,stamp).coverage),
            strands:q.s._griffinGate.towers.map(({tile})=>q.attackProfile(stamp,180,tile,['#fff0ff','#e4ffff']).count),
        };
    });
    assert.ok(quietRebuild.ward[0]<quietRebuild.ward[1]&&quietRebuild.ward[1]<quietRebuild.ward[2],
        'quiet mode settles with a brief fade');
    assert.deepEqual(quietRebuild.strands,[0,0],'reduced motion avoids the high-energy downrushing beams');
    await hudMode('closed');
    await page.locator('.iris-theatre[data-scene="battle"][data-cut="reclosed-1"] .next').click();
    await released();
    await page.setViewportSize({width:390,height:844});
    assert.equal(await page.locator('#portraitWarning').isVisible(),true,'portrait preserves the existing rotation prompt');
    assert.equal(await hud.isVisible(),false);
    await page.setViewportSize({width:844,height:390});
    assert.equal(await hud.isVisible(),true,'HUD returns on rotation without reinstalling the effect');
    assert.deepEqual(errors,[]);
    console.log('✓ Stage 14 live shield: moving tower HP cards, native Varo panel swap/typography, fixed foundations, top-down collapse, synchronized twin beams and first scan, desktop viewport sizes');
} finally {
    await browser?.close();
    await vite?.close();
}
