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
        const {on}=await import('/js/eventBus.js');
        const {AIR_COMMAND_CONFIG,getAirCommandAvailability,getAirCommandRange}=await import('/rules/airCommands.js');
        const {hexDistance}=await import('/rules/hex.js');
        const {getRoundIndex}=await import('/rules/turns.js');
        const {outwork,barracks}=s._griffinGate.sites,guard=s.factions.guard;
        const airports=[outwork,barracks].map(tile=>[tile.isCity,tile.installation?.type,tile.installation?.status,tile.installation?.campKey]);
        const flights=[],hires=[];
        let gold;
        on('turn:started',({camp})=>{if(camp===guard)gold=s.playerGold.guard;});
        on('match:unitRecruited',({unit})=>{
            if(unit.camp===guard) {hires.push(unit.tile===outwork);gold=s.playerGold.guard;}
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
                hit:results.some(x=>x.unitId&&x.hpDamage>0)
            });
        });
        await gl.endTurn({skipConfirmation:true});
        return {airports,flights,hires};
    });
    assert.deepEqual(normal,{
        airports:[[true,'airfield','ready','guard'],[true,'airfield','ready','guard']],
        flights:[{controlled:true,inRange:true,cost:true,cooldown:true,hit:true}],
        hires:[true]
    });
    console.log('✓ physical airports at both sites; a real guard turn recruits and launches exactly one paid native sortie');

    await enter();
    const scripted=await page.evaluate(async()=>{
        const {gameState:s}=await import('/js/state.js');
        const {on}=await import('/js/eventBus.js');
        const gl=await import('/js/gameLogic.js');
        const {airstrikeEffects}=await import('/js/effects.js');
        const {getAirCommandRange,getAirCommandAvailability}=await import('/rules/airCommands.js');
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
        const deniedBeforeCapture=gl.executeCampaignBombardment(barracks,aims)===0;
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
        gate.outerBroken=true; // Do not kick off the authored follow-up in this isolated fixture.
        gl.updateDistrictColor(outwork,crown);
        const owner=outwork.installation.campKey;
        const worksForCrown=getAirCommandAvailability('bombing',outwork,s).available;
        const oldCamp=s.currentCamp;
        s.currentCamp=guard;
        barracks.installation.airCommandReadyRound={bombing:99,strafe:99};
        const noCapturedField=planGriffinGuardAir(s,gate)===null;
        s.currentCamp=oldCamp;
        s.playerGold.guard=0;

        const history=[];
        on('match:airCommandResolved',event=>history.push(event));
        const started=launchGriffinReprisal(s,gate);
        const visualWave=airstrikeEffects.filter(f=>f.camp===guard&&f.type==='carpetBomb');
        const sameTimestamp=visualWave.length===3&&new Set(visualWave.map(f=>f.startTime)).size===1;
        await started;
        const coveredHit=history[0]?.results.find(h=>h.unitId==='crown-center-screen');
        return {
            owner,worksForCrown,noCapturedField,deniedBeforeCapture,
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
            usesAa:flakExpected<bareExpected&&coveredHit?.hpDamage>0&&coveredHit.hpDamage<bareExpected
                &&history[0].aaSources.some(src=>src.q===cover.q&&src.r===cover.r),
            normalSplash:history[1]?.results.filter(hit=>hit.unitId&&hit.hpDamage>0).length===3,
            resources:[s.playerGold.guard,barracks.installation.airCommandReadyRound.bombing,
                barracks.installation.airCommandReadyRound.strafe,s.currentCamp.id,outwork.installation.campKey]
        };
    });
    assert.deepEqual(scripted,{
        owner:'crown',worksForCrown:true,noCapturedField:true,deniedBeforeCapture:true,
        counts:[4,3,2],spaced:true,beyondRange:true,three:true,sameTimestamp:true,
        noPetra:true,sparse:[true,true,false],sparseSpaced:true,noTargets:0,
        usesAa:true,normalSplash:true,resources:[0,99,99,'crown','crown']
    });
    assert.deepEqual(errors,[]);
    console.log('✓ captured airport transfers; three separated formations receive simultaneous native bombing with AA, normal damage and no cost or cooldown');
} finally {
    await browser?.close();
    await vite.close();
}
