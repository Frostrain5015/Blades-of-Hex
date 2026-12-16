import assert from 'node:assert/strict';
import {createServer} from 'vite';
import { launchBrowser, skipGriffinPrologue } from './lib/helpers.mjs';

const vite=await createServer({mode:'iris14-review',cacheDir:'.tmp-iris/vite-griffin-air-reprisal',
    server:{port:0,host:'127.0.0.1',hmr:false},logLevel:'error'});
await vite.listen();
let browser;
try {
    browser=await launchBrowser();
    const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
    page.setDefaultTimeout(60000);
    const errors=[];
    page.on('pageerror',error=>{errors.push(error.message);console.error(error);});
    async function enter() {
        await page.goto(vite.resolvedUrls.local[0]+'iris-blood?stage=iris-14',{waitUntil:'domcontentloaded'});
        await skipGriffinPrologue(page);
        await page.waitForFunction(()=>!document.querySelector('.iris-sequence-lock'));
    }
    await enter();
    const normal=await page.evaluate(async()=>{
        const {gameState:s}=await import('/js/state.js');
        const gl=await import('/js/gameLogic.js');
        const {airstrikeEffects}=await import('/js/effects.js');
        const {on}=await import('/js/eventBus.js');
        const {AIR_COMMAND_CONFIG,getAirCommandAvailability,getAirCommandRange}=await import('/rules/airCommands.js');
        const {hexDistance}=await import('/rules/hex.js');
        const {getRoundIndex}=await import('/rules/turns.js');
        const {sites:{outwork,barracks},boss}=s._griffinGate,guard=s.factions.guard;
        const initial=[boss.tile===outwork,boss.activeShield,!barracks.unit];
        const airports=[outwork,barracks].map(tile=>[tile.isCity,tile.installation?.type,tile.installation?.status,tile.installation?.campKey]);
        const flights=[],hires=[];
        let gold;
        on('turn:started',({camp})=>{if(camp===guard)gold=s.playerGold.guard;});
        on('match:unitRecruited',({unit})=>{
            if(unit.camp===guard) {hires.push(unit.tile===barracks);gold=s.playerGold.guard;}
        });
        on('match:airCommandResolved',({kind,camp,launcherTile,targetTile,scripted,cost,results})=>{
            if(camp!==guard)return;
            const config=AIR_COMMAND_CONFIG[kind];
            flights.push({
                controlled:[outwork,barracks].includes(launcherTile)&&launcherTile.camp===guard,
                inRange:hexDistance(launcherTile,targetTile)<=getAirCommandRange(launcherTile),
                cost:!scripted&&cost===config.cost&&gold-s.playerGold.guard===cost,
                cooldown:launcherTile.installation.airCommandReadyRound[kind]===getRoundIndex(s)+config.cooldown+1
                    &&!getAirCommandAvailability(kind,launcherTile,s).available,
                hit:results.some(x=>x.unitId&&x.hpDamage>0),
                standardPath:airstrikeEffects.some(f=>f.camp===guard&&!f.bomberWing&&f.q===targetTile.q&&f.r===targetTile.r)
            });
        });
        await gl.endTurn({skipConfirmation:true});
        return {airports,initial,flights,hires};
    });
    assert.deepEqual(normal,{
        airports:[[true,'airfield','ready','guard'],[true,'airfield','ready','guard']],
        initial:[true,0,true],
        flights:[{controlled:true,inRange:true,cost:true,cooldown:true,hit:true,standardPath:true}],
        hires:[true]
    });
    console.log('✓ physical airports at both sites; Varo holds the outwork without personal shielding; a real guard turn recruits at the empty barracks and launches one paid native sortie');

    await enter();
    await page.emulateMedia({reducedMotion:'no-preference'});
    const scripted=await page.evaluate(async()=>{
        const {gameState:s}=await import('/js/state.js');
        const {on}=await import('/js/eventBus.js');
        const gl=await import('/js/gameLogic.js');
        const {airstrikeEffects,spawnAirstrikeEffect}=await import('/js/effects.js');
        const {getAirCommandRange,getAirCommandAvailability,AIR_COMMAND_IMPACT_DELAY_MS}=await import('/rules/airCommands.js');
        const {AIRSTRIKE_FLIGHT,getBombardmentWedgePosition,getWedgeBombPosition}=await import('/rules/attackPresentation.js');
        const {ctx}=await import('/js/canvasRuntime.js');
        const {getBoardCamera}=await import('/js/boardCamera.js');
        const {getTargetingAreaTiles}=await import('/rules/targeting.js');
        const {hexDistance}=await import('/rules/hex.js');
        const {planGriffinReprisal,launchGriffinReprisal,planGriffinGuardAir}=await import('/campaign/content/irisBlood/griffinAir.js');
        const gate=s._griffinGate,{outwork,barracks}=gate.sites;
        const {guard,crown,petra}=s.factions;
        const at=(q,r)=>s.tileMap.get(q+','+r);
        const pieces=new Map(s.tiles.filter(t=>t.unit).map(t=>[t.unit.id,t.unit]));
        // Fixed separated formations to test targeting and damage independent
        // of the live first-capture scheduling covered by the story test.
        for(const tile of s.tiles)if(tile.unit&&tile.unit!==gate.boss)tile.unit=null;
        const place=(id,q,r)=>{
            const unit=pieces.get(id),tile=at(q,r);
            if(!tile||tile.unit||tile._campaignStructure)throw Error('bad formation: '+id);
            unit.tile=tile;tile.unit=unit;
        };
        place('crown-center-screen',-8,0);
        place('crown-center-gun',-7,0);
        place('crown-south-gun',-8,-1);
        place('crown-north-screen',-9,0);
        place('cato',0,5);
        place('petra-mill-screen',-1,5);
        place('petra-market-lancers',0,6);
        place('crown-north-gun-a',7,-5);
        place('crown-north-gun-b',8,-5);
        const cover=at(-8,0);
        cover.fortification='flak';
        cover.fieldFortification={type:'flak',campKey:crown.id};
        const flakExpected=gl.estimateAirCommandDamage('bombing',barracks,cover.unit,1,s.tileMap);
        cover.fortification=null;cover.fieldFortification=null;
        const bareExpected=gl.estimateAirCommandDamage('bombing',barracks,cover.unit,1,s.tileMap);
        cover.fortification='flak';cover.fieldFortification={type:'flak',campKey:crown.id};

        const aims=planGriffinReprisal(s);
        const count=(tile,camp)=>getTargetingAreaTiles(s,tile).filter(t=>t.unit?.camp===camp).length;
        s.currentCamp=guard;
        const deniedBeforeCapture=gl.executeCampaignBombardment(barracks,aims)===0;
        s.currentCamp=crown;
        const withOnly=keep=>{
            const hidden=s.tiles.filter(t=>t.unit&&t.unit!==gate.boss&&!keep(t.unit)).map(t=>[t,t.unit]);
            for(const [t] of hidden)t.unit=null;
            const planned=planGriffinReprisal(s);
            for(const [t,u] of hidden)t.unit=u;
            return planned;
        };
        const noPetra=withOnly(u=>u.camp!==petra);
        const sparse=withOnly(u=>u.id==='crown-center-screen'||u.id==='cato');
        const noTargets=withOnly(()=>false);
        // Fixture starts after Varo's withdrawal so the authored retreat
        // and reprisal do not race the manually launched inspection wave.
        gate.boss.tile.unit=null;
        gate.boss.tile=barracks;barracks.unit=gate.boss;
        gate.varoRetreated=true;
        gate.outerBroken=true;
        gl.updateDistrictColor(outwork,crown);
        const owner=outwork.installation.campKey;
        const worksForCrown=getAirCommandAvailability('bombing',outwork,s).available;
        const deniedOnCrown=gl.executeCampaignBombardment(barracks,aims)===0;
        s.currentCamp=guard;
        barracks.installation.airCommandReadyRound={bombing:99,strafe:99};
        const noCapturedField=planGriffinGuardAir(s,gate)===null;
        s.playerGold.guard=0;

        const history=[];
        on('match:airCommandResolved',event=>history.push(event));
        const camera=getBoardCamera(s);
        camera.zoomAt(500,375,1.3);
        const view={...camera.view};
        let maxGroupedSprites=0,bombTrail=false,payloadDrawn=false;
        const drawImage=ctx.drawImage,stroke=ctx.stroke,ellipse=ctx.ellipse;
        const normalSize=(54*.9+8)*2;
        let standardSprite=null,standardAngle=null;
        const isPlaneBox=(x,y,w,h)=>x===-normalSize/2&&y===x&&w===normalSize&&h===w;
        ctx.drawImage=function(bitmap,x,y,w,h){
            if(isPlaneBox(x,y,w,h)) {
                standardSprite=bitmap;
                const m=this.getTransform();
                standardAngle=Math.atan2(m.b,m.a);
            }
            return drawImage.apply(this,arguments);
        };
        // Sample the ordinary bomber sheet before the scripted pass, at the
        // same camera/DPR. The wedge must draw this very same cached image.
        spawnAirstrikeEffect(cover.x,cover.y,[],'carpetBomb',cover.q,cover.r,
            null,null,guard,performance.now()-440,{aaSources:[],antiAir:0});
        const standard=airstrikeEffects.at(-1);
        await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
        ctx.drawImage=drawImage;
        airstrikeEffects.splice(airstrikeEffects.indexOf(standard),1);
        let spriteCalls=[];
        ctx.drawImage=function(bitmap,x,y,w,h,...rest){
            if(bitmap===standardSprite&&isPlaneBox(x,y,w,h)&&this.globalAlpha>.85) {
                const transform=this.getTransform();
                if(Math.abs(Math.atan2(transform.b,transform.a)-standardAngle)<1e-6)
                    spriteCalls.push({x:transform.e,y:transform.f});
                if(spriteCalls.length===3) {
                    // Three ordinary horizontal planes, the middle ahead.
                    const [top,lead,bottom]=[...spriteCalls].sort((a,b)=>a.y-b.y);
                    if(lead.x>Math.max(top.x,bottom.x) && Math.abs(top.x-bottom.x)<2
                        && Math.abs((top.y+bottom.y)/2-lead.y)<2)
                        maxGroupedSprites=Math.max(maxGroupedSprites,spriteCalls.length);
                    spriteCalls=[];
                }
            }
            return drawImage.apply(this,arguments);
        };
        ctx.stroke=function(...args){
            if(this.strokeStyle==='#ffdc9bbd'||this.strokeStyle.startsWith('rgba(255, 220, 155,'))bombTrail=true;
            return stroke.apply(this,args);
        };
        ctx.ellipse=function(x,y,rx,ry,...rest){
            if(x===0&&y===0&&rx===6&&ry===3)payloadDrawn=true;
            return ellipse.apply(this,arguments);
        };
        const started=launchGriffinReprisal(s,gate);
        const stagedImpact=cover.unit?._hpBarDelayUntil===history[0].startedAt+AIR_COMMAND_IMPACT_DELAY_MS.bombing;
        const visualWave=airstrikeEffects.filter(f=>f.camp===guard&&f.type==='carpetBomb');
        const sameTimestamp=visualWave.length===3&&new Set(visualWave.map(f=>f.startTime)).size===1;
        await started;
        ctx.drawImage=drawImage;ctx.stroke=stroke;ctx.ellipse=ellipse;
        const formation=visualWave.every(f=>f.bomberWing)&&visualWave.length===3;
        const slots=[...visualWave].sort((a,b)=>a.y-b.y||a.x-b.x).map(f=>f.bomberWing?.slot);
        const aligned=formation&&visualWave.every(f=>{
            const wing=f.bomberWing,release=getWedgeBombPosition(wing,f.x,f.y,wing.releaseMs);
            const pilot=getBombardmentWedgePosition(wing,wing.releaseMs);
            const arrival=getWedgeBombPosition(wing,f.x,f.y,wing.impactMs);
            const later=getBombardmentWedgePosition(wing,wing.releaseMs+160);
            return later.x>pilot.x && later.y===pilot.y && pilot.angle===0
                &&wing.impactMs===AIR_COMMAND_IMPACT_DELAY_MS.bombing
                &&wing.duration===AIRSTRIKE_FLIGHT.durationMs
                &&(release.x===pilot.x&&release.y===pilot.y)
                &&Math.hypot(arrival.x-f.x,arrival.y-f.y)<1e-8;
        });
        const coveredHit=history[0]?.results.find(h=>h.unitId==='crown-center-screen');
        return {
            owner,worksForCrown,noCapturedField,deniedBeforeCapture,deniedOnCrown,
            counts:[count(aims[0],crown),count(aims[1],petra),count(aims[2],crown)],
            spaced:aims.every((a,i)=>aims.slice(i+1).every(b=>hexDistance(a,b)>=6)),
            beyondRange:aims.some(t=>hexDistance(barracks,t)>getAirCommandRange(barracks)),
            three:history.length===3&&history.every((e,i)=>e.targetTile===aims[i]
                &&e.kind==='bombing'&&e.scripted&&e.camp===guard&&e.cost===0&&e.launcherTile===barracks),
            sameTimestamp:sameTimestamp&&new Set(history.map(e=>e.startedAt)).size===1,
            noPetra:noPetra.length===3&&noPetra.every(t=>count(t,crown)>0&&count(t,petra)===0),
            sparse:sparse.map(t=>getTargetingAreaTiles(s,t).some(x=>x===cover||x===at(0,5))),
            sparseSpaced:sparse.every((a,i)=>sparse.slice(i+1).every(b=>hexDistance(a,b)>=3)),
            noTargets:noTargets.length,
            slots,aligned,drawnWedge:maxGroupedSprites===3,bombTrail,payloadDrawn,stagedImpact,
            viewRestored:Object.keys(view).every(k=>Math.abs(camera.view[k]-view[k])<1e-6),
            usesAa:flakExpected<bareExpected&&coveredHit?.hpDamage>0&&coveredHit.hpDamage<bareExpected
                &&history[0].aaSources.some(src=>src.q===cover.q&&src.r===cover.r),
            normalSplash:history[1]?.results.filter(hit=>hit.unitId&&hit.hpDamage>0).length===3,
            resources:[s.playerGold.guard,barracks.installation.airCommandReadyRound.bombing,
                barracks.installation.airCommandReadyRound.strafe,s.currentCamp.id,outwork.installation.campKey]
        };
    });
    assert.deepEqual(scripted,{
        owner:'crown',worksForCrown:true,noCapturedField:true,deniedBeforeCapture:true,deniedOnCrown:true,
        counts:[4,3,2],spaced:true,beyondRange:true,three:true,sameTimestamp:true,
        noPetra:true,sparse:[true,true,false],sparseSpaced:true,noTargets:0,
        slots:[-1,0,1],aligned:true,drawnWedge:true,bombTrail:true,payloadDrawn:true,stagedImpact:true,viewRestored:true,
        usesAa:true,normalSplash:true,resources:[0,99,99,'guard','crown']
    });
    assert.deepEqual(errors,[]);
    console.log('✓ captured airport transfers; the native bomber sprite flies left-to-right in a wedge; three simultaneous separated impacts keep native AA and damage');
} finally {
    await browser?.close();
    await vite.close();
}
