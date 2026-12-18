import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {launchBrowser,skipGriffinPrologue} from './lib/helpers.mjs';
const baseUrl=process.env.BOH_RESULT_TEST_URL;
const vite=baseUrl ? null : await createServer({mode:'iris14-review',cacheDir:'.tmp-iris/vite-orbital-authorization',server:{port:0,host:'127.0.0.1',hmr:false},logLevel:'error'});
await vite?.listen();let browser;
try{
 browser=await launchBrowser();
 const page=await browser.newPage({viewport:{width:1440,height:880},reducedMotion:'reduce'});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>{
        performance.setResourceTimingBufferSize(4096);
        window.resultImport=path=>import(performance.getEntriesByType('resource')
            .map(entry=>entry.name).find(url=>new URL(url).pathname===path)||path);
    });
 await page.goto((baseUrl||vite.resolvedUrls.local[0])+'iris-blood?stage=iris-14',{waitUntil:'domcontentloaded'});
 await skipGriffinPrologue(page);
 await page.evaluate(async()=>{window.gs=(await window.resultImport('/js/state.js')).gameState;});
 await page.waitForFunction(()=>gs._griffinGate?.closed&&!gs._campaignSequence&&!gs._campaignInputLock);
 const probe=await page.evaluate(async()=>{
    const s=window.gs, {ctx,frameInfo}=await window.resultImport('/js/config.js');
    const {on,emit}=await window.resultImport('/js/eventBus.js');
    const {getOrbitalCardGrantPose}=await window.resultImport('/js/orbitalAuthorizationFx.js');
    const {accrueEagleDamageTaken}=await window.resultImport('/rules/eagle.js');
    const {sampleDodgeMotion}=await window.resultImport('/js/dodgeMotion.js');
    const {drawUnitBadgeAboveFog}=await window.resultImport('/js/unitRenderer.js');
    const {enqueueFloatText}=await window.resultImport('/js/floatTexts.js');
    const t=s.tiles.find(t=>t.unit?.commander==='adrian')||s.tiles.find(t=>t.unit?.camp===s.factions.crown);
    if(!t)throw Error('missing fixture');
    const unit=t.unit;const previous=JSON.stringify([unit.hp,unit.activeShield,unit.tile.q,unit.tile.r]);
    const shields=[],sounds=[],events=[];
    on('fx:shieldBlock',e=>shields.push(e));
    on('audio:play',e=>sounds.push(e.soundName));
    on('fx:commanderImpact',e=>{if(e.kind==='orbitalAuthorization')events.push({phase:'charge',t:e.at,sourceId:e.sourceId,x:t.x,y:t.y});});
    on('fx:orbitalAuthorizationSignal',e=>events.push({phase:'beam',t:performance.now(),...e}));
    on('fx:orbitalAuthorizationRevealed',e=>events.push({phase:'reveal',t:performance.now(),...e}));
    enqueueFloatText({kind:'damage',value:1,x:t.x,y:t.y,q:t.q,r:t.r},{gs:s});
    const at=performance.now();
    // Use the same unit hook that actual hit paths use, not a mock DOM animation.
    unit._triggerDodge(s,70,{source:'fixture',durationMs:560});
    const label=s._pendingFloatTexts.findLast(f=>f.kind==='dodge');
    const pre=sampleDodgeMotion(s,unit.id,at+8);
    const realNow=frameInfo.now;frameInfo.now=at+260;
    const seen=[],native=ctx.drawImage;
    ctx.drawImage=function(img,...coords){
        if(img.width===180 && coords.length===4) {
            const mask=img.getContext('2d').getImageData(0,0,img.width,img.height).data;
            let solid=0;for(let i=3;i<mask.length;i+=4)if(mask[i]>180)solid++;
            seen.push({alpha:this.globalAlpha,coords,solid});
        }
        return native.apply(this,arguments);
    };
    try{drawUnitBadgeAboveFog(unit,s);}finally{frameInfo.now=realNow;ctx.drawImage=native;}
    const pose=sampleDodgeMotion(s,unit.id,at+260);
    const ended=sampleDodgeMotion(s,unit.id,at+700);
    const unchanged=previous===JSON.stringify([unit.hp,unit.activeShield,unit.tile.q,unit.tile.r]);
    s.playerHands.crown=['heal','orbitalStrike'];
    accrueEagleDamageTaken(s,'crown',399,{triggerUnit:unit});
    const event=accrueEagleDamageTaken(s,'crown',1,{triggerUnit:unit,delayMs:46});
    emit('fx:eagleSynergy', event);emit('fx:eagleSynergy',event);
    const before=[1,2].map(i=>getOrbitalCardGrantPose(s,'crown',i,s.playerHands.crown[i]));
    // Using an older card during the delay must not expose the new one early.
    s.playerHands.crown.shift();
    before.push(getOrbitalCardGrantPose(s,'crown',1,s.playerHands.crown[1]));
    window.orbitalFixture={at:performance.now(),event,t,unit,events,getOrbitalCardGrantPose};
    return {seen,pre,pose,ended,unchanged,label,shields,sounds,before,anchor:event.triggerTile,fixtureId:unit.id};
 });
 assert(probe.unchanged);assert.equal(probe.pre,null);assert.equal(probe.ended,null);
 assert(probe.pose.dx>6&&probe.pose.alpha<.45);assert.equal(probe.seen.length,2);
 const [echo,ghost]=probe.seen;
 assert(echo.alpha<ghost.alpha&&ghost.alpha<.5&&ghost.solid>3000&&ghost.solid===echo.solid);
 assert.deepEqual(ghost.coords.slice(1),echo.coords.slice(1));assert(ghost.coords[0] - echo.coords[0]>6);
 assert(probe.label.evadeImpactDelayMs===70 && probe.label.delayMs>250);
 assert.deepEqual(probe.shields,[]);assert(!probe.sounds.includes('shield'));
 assert.equal(probe.anchor.unitId,probe.fixtureId);
 assert.equal(probe.before[0],null);assert(probe.before[1]?.hidden);assert(probe.before[2]?.hidden);
 await page.waitForFunction(()=>gs.damageTexts?.some(f=>f.text==='获得对策卡'));
 const done=await page.evaluate(()=>{
    const f=window.orbitalFixture;
    return {events:f.events, reveal:f.getOrbitalCardGrantPose(gs,'crown',1,'orbitalStrike'),
        floats:gs.damageTexts.filter(e=>e.text==='获得对策卡').map(e=>({q:e.q,r:e.r})),
        hand:gs.playerHands.crown, more:gs.shieldTexts.some(e=>e.text==='闪避')};
 });
 assert.deepEqual(done.events.map(e=>e.phase),['charge','beam','reveal']);
 for(const e of done.events) {assert.equal(e.x,probe.anchor.x);assert.equal(e.y,probe.anchor.y);}
 const times=done.events.map(e=>e.t);
 assert(times[1]-times[0]>500 && times[2]-times[1]>240);
 assert(!done.reveal?.hidden);assert.deepEqual(done.floats,[{q:probe.anchor.q,r:probe.anchor.r}]);
 assert.deepEqual(done.hand,['orbitalStrike','orbitalStrike']);assert(!done.more);
 const copy=await page.evaluate(async()=>{
    const s=window.gs;
    const {executeTacticalCard}=await window.resultImport('/js/gameLogic.js');
    const {isLandTile}=await window.resultImport('/rules/surfaces.js');
    const ally=window.orbitalFixture.t;
    const diplomat=s.tiles.find(t=>t.unit?.camp===s.factions.guard&&!t.unit.commander&&isLandTile(t));
    if(!diplomat)return {missing:true};
    const rivalKey='guard';
    Object.assign(diplomat.unit,{commander:'diplomat'});
    diplomat.camp=s.factions.crown;
    s.playerHands[rivalKey]=[];
    s.playerHands.crown=['heal'];
    s.playerUsesThisTurn.crown=0;
    s._cardOverrides[rivalKey]={handSizeBonus:1,useBonus:1};
    ally.unit.hp-=18;
    const random=s.rng.chance;s.rng.chance=()=>true;
    try{executeTacticalCard('heal',ally);}finally{s.rng.chance=random;}
    return {hand:s.playerHands[rivalKey],at:s._pendingFloatTexts.filter(f=>f.q===diplomat.q&&f.r===diplomat.r&&f.text==='获得对策卡').length};
 });
 assert.deepEqual(copy,{hand:[{id:'heal',_copy:true}],at:1});
 assert.deepEqual(errors,[]);
 console.log('OK Stage 14 native Canvas dodge and orbital charge, upward launch, real hand reveal, single shared result.',times.map((t,i)=>Math.round(t-times[0])));
} finally {await browser?.close();await vite?.close();}
