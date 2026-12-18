import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { launchBrowser, skipGriffinPrologue } from './lib/helpers.mjs';

const review=process.env.IRIS_WATCHER_URL;
const vite=review ? null : await createServer({mode:'iris14-review',cacheDir:'.tmp-iris/vite-watcher',
    server:{port:0,host:'127.0.0.1',hmr:false},logLevel:'error'});
await vite?.listen();
const root=review||vite.resolvedUrls.local[0];
const browser=await launchBrowser();
try {
    for(const stage of [14,16]) {
        const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
        page.setDefaultTimeout(18000);
        const errors=[];
        page.on('pageerror',error=>errors.push(error.message));
        await page.addInitScript(()=>performance.setResourceTimingBufferSize(4096));
        await page.goto(new URL('/iris-blood?stage=iris-'+stage,root).href,{waitUntil:'domcontentloaded',timeout:45000});
        if(stage===14) await skipGriffinPrologue(page);
        else {
            await page.locator('.iris-theatre[data-scene="palace"] .skip').click();
            for(let i=0;i<3;i++) await page.locator('.iris-theatre[data-scene="battle"] .next').click();
        }
        await page.evaluate(async()=>{
            window.actual=async path=>import(performance.getEntriesByType('resource').map(r=>r.name)
                .find(url=>new URL(url).pathname===path) || path);
            window.s=(await actual('/js/state.js')).gameState;
        });
        const idle=()=>page.waitForFunction(()=>s._royalWatcher && !s._campaignSequence && !s._campaignInputLock);
        await idle();
        await page.evaluate(async()=>{
            const { Unit }=await actual('/js/Unit.js');
            const { hexDistance }=await actual('/rules/hex.js');
            const { campaignProtected }=await actual('/rules/campaignCombat.js');
            const { boardPointToClient }=await actual('/js/boardOverlay.js');
            const { getBoardCamera }=await actual('/js/boardCamera.js');
            const { on, emit }=await actual('/js/eventBus.js');
            const { buildUnitEffectItems }=await actual('/js/effectItems.js');
            const { renderGame }=await actual('/js/renderer.js');
            const { getUnitVisualPos }=await actual('/js/unitRenderer.js');
            const { UNIT_BADGE_CENTER_Y }=await actual('/js/unitBadgeRenderer.js');
            const { settings }=await actual('/js/settingsRuntime.js');
            settings.reducedMotion=true;
            const king=s._royalWatcher.unit;
            const mousePos=tile=>boardPointToClient(tile,document.querySelector('#gameCanvas').getBoundingClientRect());
            const open=(tile,dist)=>!tile.unit && !tile.isCity && !tile.isUrban && !tile.fortification
                && tile.terrain==='plains' && !campaignProtected(s,tile)
                && hexDistance(tile,king.tile)===dist;
            const add=(c,dist,id)=>{
                const tile=s.tiles.find(t=>open(t,dist));
                if(!tile) throw Error('No '+dist+'-hex placement for '+id);
                return new Unit('infantry',c,tile,false,id);
            };
            const ally=add(s.factions.crown,1,'watcher-test-ally');
            emit('match:unitRecruited',{unit:ally});
            ally.hp=ally.displayHp=55;ally.canAct=false;ally.remainingMP=0;
            const foe=add(s.factions.guard,2,'watcher-test-foe');
            foe._rankPanelDefenseBonus=.35;
            const far=add(s.factions.guard,4,'watcher-test-far');
            const original=foe.tile;
            // The fixture is inactive in the real AI turn: use the live
            // turn loop without letting a random target break this test link.
            on('turn:started',({camp})=>{if(camp===foe.camp){foe.canAct=false;far.canAct=false;}});
            on('match:combatStarted',({attackerUnit,defenderUnit})=>{
                if(attackerUnit===foe || defenderUnit===foe)window.fixtureCombat=true;
            });
            const move=(u,t)=>{
                u.tile.unit=null;u.tile=t;t.unit=u;
                emit('match:unitMoved',{unit:u,targetTile:t});
            };
            const nextSampleRound=()=>{
                s.turnCounter++;king.canAct=true;king.remainingMP=king.getEffectiveSpeed();
            };
            const measure=()=>ally._resolveDamage(ally,foe,1,0,false,false,false,0,0,true,0,0,{
                attackPower:100,floatOverride:1,ignoreCounterRelation:true,ignoreCommanderOffense:true
            }).dmg;
            const curse=()=>buildUnitEffectItems(foe,s).find(it=>it.key==='campaign:watcher-mark');
            const effects=()=>curse()?[curse().icon]:[];
            const { getUnitStatusIcons }=await actual('/js/unitStatusIcons.js');
            const overhead=()=>getUnitStatusIcons(foe,s,0).map(it=>it.glyph);
            const { registerFxLayer }=await actual('/js/fxRegistry.js');
            const { UNIT_BADGE_RADIUS }=await actual('/js/unitBadgeRenderer.js');
            const trace=(clock,shots)=>{
                const ctx=document.querySelector('#gameCanvas').getContext('2d');
                const old={moveTo:ctx.moveTo,lineTo:ctx.lineTo,stroke:ctx.stroke};
                let start,end,legs,segment=null,entry,badgeCount=0;
                const breaks=[];
                const off=registerFxLayer('badgeLight',c=>{entry=c.getTransform();},181);
                const nativeClock=Object.getOwnPropertyDescriptor(performance,'now');
                if(clock!=null) Object.defineProperty(performance,'now',{configurable:true,value:()=>clock});
                ctx.moveTo=function(x,y){legs=0;start={x,y};return old.moveTo.call(this,x,y);};
                ctx.lineTo=function(x,y){legs++;end={x,y};return old.lineTo.call(this,x,y);};
                ctx.stroke=function(...args){
                    if (Math.abs(this.lineWidth-3.6)<.001 && /13, *14, *12/.test(this.strokeStyle)) badgeCount++;
                    if(this.strokeStyle==='#6f1516' && Math.abs(this.lineWidth-2.55)<.001 && entry) {
                        const {e:x,f:y}=entry.inverse().multiply(this.getTransform());
                        breaks.push({x,y,legs});
                    }
                    if(this.strokeStyle==='#fff8d6' && Math.abs(this.lineWidth-1.27)<.001 && entry) {
                        const matrix=entry.inverse().multiply(this.getTransform());
                        const point=p=>{const {x,y}=matrix.transformPoint(p);return {x,y};};
                        segment={from:point(start),to:point(end),scale:entry.a,badgeCount};
                    }
                    return old.stroke.apply(this,args);
                };
                try{renderGame();}finally{
                    off();Object.assign(ctx,old);
                    if(nativeClock) Object.defineProperty(performance,'now',nativeClock);
                    else delete performance.now;
                }
                const center=u=>{const {x,y}=getUnitVisualPos(u);return {x,y:y+UNIT_BADGE_CENTER_Y};};
                const src=center(king),dst=center(foe);
                const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
                const rim=UNIT_BADGE_RADIUS*1.12,span=distance(src,dst)-rim*2;
                if(shots) {
                    const a=entry.transformPoint(src),b=entry.transformPoint(dst);
                    const rect=document.createElement('canvas');
                    rect.width=360;rect.height=240;
                    const size=Math.max(Math.abs(a.x-b.x)+62*entry.a,(Math.abs(a.y-b.y)+62*entry.a)*1.5);
                    rect.getContext('2d').drawImage(ctx.canvas,(a.x+b.x-size)/2,(a.y+b.y)/2-size/3,
                        size,size*2/3,0,0,360,240);
                    shots.push(rect.toDataURL().split(',')[1]);
                }
                return {segment,breaks:breaks.map(p=>({x:p.x-dst.x,y:p.y-dst.y,legs:p.legs})),zoom:getBoardCamera(s).view.zoom,
                    sourceError:segment && Math.abs(distance(src,segment.from)-rim),
                    targetError:segment && Math.abs(distance(dst,segment.to)-rim),
                    fraction:segment && distance(segment.from,segment.to)/span};
            };
            window.qa={king,open,ally,foe,far,original,mousePos,measure,move,trace,effects,curse,overhead,nextSampleRound,getBoardCamera,settings};
        });
        // Scope this test to live local units. Use deterministic samples and
        // restore HP, shield, position and RNG before the mouse-play scenario.
        const bloodline=await page.evaluate(async()=>{
            const {renderGame}=await actual('/js/renderer.js');
            const {iconEffects}=await actual('/js/effects.js');
            const {getBoardCamera}=await actual('/js/boardCamera.js');
            const {buildUnitEffectItems}=await actual('/js/effectItems.js');
            const {hexDistance}=await actual('/rules/hex.js');
            const {king,ally,foe,move}=qa;
            const fx=u=>buildUnitEffectItems(u,s).find(e=>e.key.includes('iris-bloodline'));
            const policy=s._campaignCombat;
            const next=s.rng.next;
            const origin=ally.tile;
            const beforeIcons=iconEffects.slice();
            const old={hp:ally.hp,shield:ally._shield,action:ally.canAct,mp:ally.remainingMP,kingHp:king.hp};
            let rolls=0,random=.15999;
            s.rng.next=()=>{rolls++;return random;};
            const damage=(u,source,attacker,sourceCampKey)=>{
                const start=u.hp, snapshot=rolls;
                u.hp=u.maxHp;
                u.applyDamage(40,{source,attacker,sourceCampKey});
                const hpLoss=u.maxHp-u.hp;
                u.hp=start;
                return [hpLoss,rolls-snapshot];
            };
            const paint=()=>{
                const ctx=document.querySelector('#gameCanvas').getContext('2d');
                const old=ctx.fillText;
                const imprints=[];
                ctx.fillText=function(glyph,x,y,...rest) {
                    if(glyph==='⚜️' && x===king.tile.x && y===king.tile.y && this.shadowBlur>=17) {
                        const m=this.getTransform();
                        imprints.push([m.a,m.e+x*m.a,m.f+y*m.d,this.globalAlpha]);
                    }
                    return old.call(this,glyph,x,y,...rest);
                };
                try {renderGame();}finally {ctx.fillText=old;}
                return imprints;
            };
            try {
                const stats=[fx(king),fx(ally),fx(foe)].map(e=>e?[e.label,e.desc]:null);
                const normalBoard=!getBoardCamera(s)?.floor;
                s._pendingFloatTexts=[];
                const aura=paint();
                const self=damage(king,'melee',foe);
                const irisShield=s._pendingFloatTexts.some(e=>e.x===king.tile.x&&e.y===king.tile.y&&e.shieldImpact);
                foe.commander='ironGuard';
                foe._shield=40;
                const nativeShieldDamage=damage(foe,'melee',king);
                const ironShield=s._pendingFloatTexts.some(e=>e.x===foe.tile.x&&e.y===foe.tile.y&&e.shieldImpact);
                foe.commander=null;
                const splash=damage(ally,'ranged',foe);
                const air=damage(ally,'air',null,s.factions.guard.id);
                const scheduledAir=damage(ally,'ranged',null,s.factions.guard.id);
                random=.16;
                const boundary=damage(ally,'ranged',foe);
                random=0;
                const sources=[damage(ally,'true',foe),damage(ally,'effect',foe),
                    damage(ally,'ranged',king),damage(ally,'ranged',ally),damage(ally,'ranged',null)];
                ally._shield=12;
                const shield=damage(ally,'ranged',foe);
                if(ally._shield!==12) throw Error('True evasions must not consume existing shields');
                ally._shield=0;
                s._campaignCombat={...policy,protects:(tile,unit)=>unit===king};
                const ward=damage(king,'ranged',foe);
                s._campaignCombat=policy;
                const out=s.tiles.find(t=>!t.unit&&!t.isCity&&t.terrain==='plains'&&hexDistance(king.tile,t)>2);
                ally.remainingMP=3;
                const inside=ally.getEffectiveSpeed();
                move(ally,out);
                const far=[damage(ally,'ranged',foe),fx(ally),inside-ally.getEffectiveSpeed(),ally.remainingMP];
                move(ally,origin);
                const back=[ally.remainingMP,!!fx(ally)];
                const dodges=s._pendingFloatTexts.filter(e=>e.kind==='dodge').map(e=>e.text);
                const auraResults=s._pendingFloatTexts.filter(e=>['获得闪避','失去闪避','行动力上限提高','行动力上限降低'].includes(e.text)).map(e=>e.text);
                return {stats,normalBoard,aura,self,splash,air,scheduledAir,boundary,sources,shield,ward,far,back,dodges,auraResults,irisShield,ironShield,nativeShieldDamage};
            } finally {
                if (ally.tile!==origin) move(ally,origin);
                ally.hp=ally.displayHp=old.hp;
                ally._shield=old.shield;ally.remainingMP=old.mp;ally.canAct=old.action;
                king.hp=king.displayHp=old.kingHp;
                s.rng.next=next;
                iconEffects.splice(0,iconEffects.length,...beforeIcons);
                s._campaignCombat=policy;
            }
        });
        const hud=['鸢尾血脉','行动力上限+2且受到敌人攻击时有16%概率闪避全部伤害'];
        assert.deepEqual(bloodline.stats,[hud,hud,null]);
        assert.equal(bloodline.normalBoard,stage===14);
        assert.equal(bloodline.aura.length,1,'one floor crest on each board type');
        assert.ok(bloodline.aura[0][3]>.2);
        for(const hit of [bloodline.self,bloodline.splash,bloodline.air,bloodline.scheduledAir])assert.deepEqual(hit,[0,1]);
        assert.deepEqual(bloodline.boundary,[40,1]);
        assert.deepEqual(bloodline.sources,[[40,0],[40,0],[40,0],[40,0],[40,0]]);
        assert.deepEqual(bloodline.shield,[0,1],'evasion bypasses shield and HP entirely');
        assert.deepEqual(bloodline.ward,[0,0],'full ward blocks before any dodge roll');
        assert.deepEqual(bloodline.dodges,Array(5).fill('闪避'),'ordinary dodge cue, not a new UI concept');
        assert.deepEqual(bloodline.nativeShieldDamage,[0,0]);
        assert.equal(bloodline.irisShield,false,'true evasion does not use a shield cue');
        assert.equal(bloodline.ironShield,true,'shield absorption still has a shield cue');
        assert.deepEqual(bloodline.far,[[40,0],undefined,2,1]);
        assert.deepEqual(bloodline.back,[3,true],'moving out and back preserves spent movement');
        assert.deepEqual(bloodline.auraResults,['行动力上限降低','失去闪避','行动力上限提高','获得闪避']);
        if(process.env.IRIS_WATCHER_SHOTS) await page.screenshot({path:'.tmp-iris/iris-bloodline-floor-'+stage+'.png'});
        const click=async key=>{
            const {x,y}=await page.evaluate(key=>qa.mousePos(qa[key].tile),key);
            await page.mouse.click(x,y);
        };
        await click('king');
        const bloodButton=page.locator('#selectionEffectButtons [aria-label^="鸢尾血脉"]');
        await bloodButton.click();
        assert.equal(await page.locator('#boardDetailTitle').textContent(),'👑 '+hud[0]);
        assert.equal(await page.locator('#boardDetailDesc').textContent(),hud[1]);
        await page.locator('#boardDetailClose').click();
        assert.equal(await page.locator('#boardRoyalStance').count(),0,'no stance control');
        assert.equal(await page.evaluate(()=>s._royalWatcher.canMark(qa.foe)),true);
        if(process.env.IRIS_WATCHER_SHOTS) await page.screenshot({path:'.tmp-iris/watcher-target-choices-'+stage+'.png'});
        await click('ally');
        await idle();
        const normal=await page.evaluate(()=>({
            hp:qa.ally.hp, canAct:qa.ally.canAct, kingSpent:!qa.king.canAct,mp:qa.king.remainingMP,
            watcherReady:s._royalWatcher.canMark(qa.foe),
            aura:qa.ally._campaignEffects.some(fx=>fx.id==='iris-bloodline')
        }));
        assert.deepEqual(normal,{hp:114,canAct:true,kingSpent:true,mp:0,watcherReady:true,aura:true});
        const before=await page.evaluate(()=>{qa.foe.remainingMP=2;return [qa.foe.hp,qa.measure(),qa.king.hp,qa.foe.getEffectiveSpeed()];});
        await click('king');await click('far');
        assert.equal(await page.evaluate(()=>s._royalWatcher.currentTarget()),null,'not outside 3 hex');
        await click('king');await click('foe');
        const marked=await page.evaluate(()=>({
            target:s._royalWatcher.currentTarget()?.id,
            HP:qa.foe.hp,kingHP:qa.king.hp,measure:qa.measure(),
            attack:qa.king._campaignCanAttack,noCounter:qa.king._campaignNoCounter,
            kingSpent:!qa.king.canAct,mp:qa.king.remainingMP,
            guardMP:qa.foe.remainingMP,guardCap:qa.foe.getEffectiveSpeed(),overhead:qa.overhead(),
            marker:qa.effects(),aura:qa.ally._campaignEffects.some(fx=>fx.id==='iris-bloodline')
        }));
        assert.equal(marked.target,'watcher-test-foe');
        assert.equal(marked.HP,before[0]);assert.equal(marked.kingHP,before[2]);
        assert.equal(marked.attack,false);assert.equal(marked.noCounter,true);
        assert.equal(marked.kingSpent,true);assert.equal(marked.mp,0);assert.equal(marked.aura,true);
        assert.deepEqual(marked.marker,['⬇️']);
        assert.ok(!marked.overhead.includes('⬇️'),'only the generic head status is hidden');
        assert.equal(marked.guardCap,Math.max(0,before[3]-3));
        assert.equal(marked.guardMP,0);
        const curse=page.locator('#selectionEffectButtons [aria-label^="鸢尾花的诅咒"]');
        await curse.click();
        assert.match(await page.locator('#boardDetailTitle').textContent(),/鸢尾花的诅咒$/);
        assert.equal(await page.locator('#boardDetailDesc').textContent(),'行动力上限-3，防御力降低30%');
        await page.locator('#boardDetailClose').click();
        assert.ok(Math.abs(before[1]-60)<.001 && Math.abs(marked.measure-90)<.001,
            '40% defense becomes 10%; measured '+before[1]+' to '+marked.measure);
        assert.match(await page.locator('#selectionHudStats').textContent(),/🛡 10%/);
        const low=await page.evaluate(()=>{
            qa.foe._rankPanelDefenseBonus=.11;
            const dmg=qa.measure();
            qa.foe._rankPanelDefenseBonus=.35;
            return dmg;
        });
        assert.ok(Math.abs(low-114)<.001,'16% defense becomes -14%, not clamped');
        assert.equal(await page.locator('.iris-theatre,.drill-tip').count(),0,'no additional tutorial');
        const a=await page.evaluate(()=>qa.trace());
        const anchored=m=>assert.ok(m.segment && m.sourceError<.01 && m.targetError<.01 && Math.abs(m.fraction-1)<.001,JSON.stringify(m));
        anchored(a);
        assert.ok(a.segment.badgeCount>2,'ray painted after troop badges');
        if(process.env.IRIS_WATCHER_SHOTS) await page.screenshot({path:'.tmp-iris/watcher-beam-overview-'+stage+'.png'});
        const where=await page.evaluate(()=>qa.mousePos(qa.king.tile));
        await page.mouse.move(where.x,where.y);await page.mouse.wheel(0,-640);
        await page.waitForFunction(zoom=>qa.getBoardCamera(s).view.zoom>zoom,a.zoom);
        await page.mouse.move(where.x+22,where.y+22);
        await page.mouse.down();await page.mouse.move(where.x+(stage===16?122:-38),where.y+57,{steps:6});await page.mouse.up();
        const b=await page.evaluate(()=>qa.trace());
        anchored(b);
        assert.ok(b.segment.scale>a.segment.scale);
        if(process.env.IRIS_WATCHER_SHOTS) await page.screenshot({path:'.tmp-iris/watcher-beam-zoom-'+stage+'.png'});
        if(stage===16) {
            const turn=await page.evaluate(()=>s.turnCounter);
            await page.evaluate(async()=>{
                const {on}=await actual('/js/eventBus.js');
                window.turnLinks=[];
                on('turn:started',({campKey})=>turnLinks.push([campKey,s._royalWatcher.currentTarget()?.id]));
            });
            await page.locator('#endTurnBtn').click();
            const confirm=page.getByRole('button',{name:'确认',exact:true}).first();
            if(await confirm.isVisible()) await confirm.click();
            const until=Date.now()+60000;
            const line=page.locator('.iris-theatre[data-scene="battle"] .next:not([aria-disabled="true"])');
            while(!await page.evaluate(turn=>s.turnCounter>turn && s.currentCamp===s.factions.crown
                && !s._campaignSequence && !s._campaignInputLock,turn)) {
                if(Date.now()>until) throw Error('Native turn stalled: '+JSON.stringify(await page.evaluate(()=>[
                    s.turnCounter,s.currentCamp.id,!!s._campaignSequence,document.querySelector('.iris-theatre')?.dataset.cut
                ])));
                if(await line.isVisible()) await line.click();
                else await page.waitForTimeout(300);
            }
            const links=await page.evaluate(()=>turnLinks);
            assert.ok(links.some(([camp])=>camp==='guard'));
            assert.ok(links.every(([,target])=>target==='watcher-test-foe'),'a valid link survives AI and turn reset');
        }
        await page.evaluate(()=>{
            const original=qa.original;
            const within=s.tiles.find(t=>!t.unit && t.r===original.r && Math.abs(t.q-qa.king.tile.q)<=2 && t.terrain==='plains');
            if(within) qa.move(qa.foe,within);
        });
        await page.waitForFunction(()=>s._royalWatcher.currentTarget()===qa.foe);
        await page.evaluate(()=>{
            const out=qa.far.tile;
            qa.far.tile.unit=null;
            qa.move(qa.foe,out);
        });
        assert.deepEqual(await page.evaluate(()=>[s._royalWatcher.currentTarget(),qa.effects(),qa.trace().segment]),[null,[],null]);
        await page.evaluate(()=>qa.move(qa.foe,qa.original));
        assert.equal(await page.evaluate(()=>s._royalWatcher.currentTarget()),null);
        // Mark first on the next Crown turn. It does not spend the Edict,
        // and a Regent-controlled ally goes to Edict, never hostile aiming.
        const ready=await page.evaluate(()=>{
            qa.nextSampleRound();
            const cam=qa.getBoardCamera(s);
            cam.pan(cam.home,cam.home,1);
            qa.ally.hp=qa.ally.displayHp=55;
            return [qa.king.canAct,qa.king.remainingMP];
        });
        await click('king');await click('foe');
        await page.waitForFunction(()=>s._royalWatcher.currentTarget()===qa.foe);
        assert.deepEqual(await page.evaluate(()=>[qa.king.canAct,qa.king.remainingMP]),ready);
        if(stage===16) await page.evaluate(async()=>{
            const {markRegentPressure,turnToRegent}=await actual('/campaign/content/irisBlood/palaceRules.js');
            markRegentPressure(s,qa.ally);turnToRegent(s,qa.ally);
            if(qa.ally.camp!==s.factions.guard)throw Error('No Regent control in fixture');
        });
        await click('king');await click('ally');
        await idle();
        assert.deepEqual(await page.evaluate(()=>[
            s._royalWatcher.currentTarget()===qa.foe,!qa.king.canAct,qa.ally.hp,
            qa.ally.camp===s.factions.crown,!!qa.ally._irisRegencyCamp,Math.round(qa.measure())
        ]),[true,true,114,true,false,90]);
        // Sample one real render turn synchronously. Rule changes don't wait
        // for the drawing, and the old ray never follows a missing unit.
        const sequence=await page.evaluate(capture=>{
            const shots=capture?[]:null;
            const clock=performance.now();
            const w=s._royalWatcher;
            w.clear();
            qa.trace(clock);
            qa.settings.reducedMotion=false;
            qa.nextSampleRound();
            if(!w.mark(qa.foe)) throw Error('Unable to reapply mark');
            const sample=t=>qa.trace(clock+t,shots);
            const frames=[sample(0),sample(25),sample(56),sample(108),sample(1050)];
            w.clear();
            const cleared=!w.currentTarget() && !qa.effects().length && Math.round(qa.measure())===60;
            frames.push(sample(1080),sample(1140),sample(1210),sample(1340));
            qa.nextSampleRound(); w.mark(qa.foe); qa.trace(clock+1400);
            const early=qa.trace(clock+1433);
            w.clear();
            const cancelled=qa.trace(clock+1490);
            const later=qa.trace(clock+1560);
            const done=qa.trace(clock+1780);
            qa.nextSampleRound();
            if(!w.mark(qa.foe)) throw Error('Missing original target');
            qa.trace(clock+1800);
            const previous=qa.trace(clock+2200);
            qa.move(qa.far,s.tiles.find(t=>qa.open(t,2)||qa.open(t,3)));
            qa.nextSampleRound();
            if(!w.mark(qa.far)) throw Error('Unable to change target');
            const reel=qa.trace(clock+2250);
            const partial=qa.trace(clock+2320);
            const newLink=qa.trace(clock+2860);
            const changed=w.currentTarget()===qa.far && !qa.effects().length;
            return {frames,cleared,shots,early,cancelled,later,done,previous,reel,partial,newLink,changed};
        },!!process.env.IRIS_WATCHER_SHOTS);
        if(sequence.shots) {
            const {writeFileSync}=await import('node:fs');
            sequence.shots.forEach((b64,i)=>writeFileSync('.tmp-iris/watcher-'+stage+'-frame-'+i+'.png',Buffer.from(b64,'base64')));
        }
        const [spawn,flight,approach,contact,held,released,returning,falloff,end]=sequence.frames;
        assert.ok(sequence.cleared,'defense and icon clear without waiting for the return');
        assert.equal(spawn.segment,null);
        assert.equal(held.breaks.length,5);
        assert.equal(released.breaks.length,0,'remove arrows immediately while the return plays');
        assert.ok(held.breaks.every(p=>p.legs===2),'each icon is one stemless chevron');
        const radii=held.breaks.map(p=>Math.hypot(p.x,p.y));
        assert.ok(radii.some(r=>r<12) && radii.some(r=>r>16) && radii.every(r=>r<24),
            'scatter across the face and just beyond the bezel');
        assert.ok(new Set(held.breaks.map(p=>p.x.toFixed(1))).size===5,'no rows or columns');
        assert.ok(contact.breaks.some((p,i)=>p.y>approach.breaks[i].y+.19),'arrows descend');
        assert.ok(a.breaks.every((p,i)=>Math.abs(p.y-b.breaks[i].y)<.01),'reduced motion is static');
        assert.ok(flight.fraction>0 && flight.fraction<approach.fraction && approach.fraction<.99);
        assert.ok(contact.fraction>.999,'beam has already struck by 108ms');
        for(const frame of [contact,held,released]) anchored(frame);
        assert.ok(returning.fraction<1 && returning.fraction>falloff.fraction && falloff.fraction>0);
        assert.ok(returning.sourceError<.01 && falloff.sourceError<.01);
        assert.equal(end.segment,null);
        assert.ok(Math.abs(sequence.early.fraction-sequence.cancelled.fraction)<.01,'a half-shot does not jump forward');
        assert.ok(sequence.later.fraction<sequence.cancelled.fraction);
        assert.equal(sequence.done.segment,null);
        assert.ok(sequence.changed);
        assert.deepEqual(sequence.reel.segment?.to,sequence.previous.segment.to,'reel the previous ray in first');
        assert.ok(sequence.partial.fraction>0 && sequence.partial.fraction<1);
        assert.notDeepEqual(sequence.newLink.segment?.to,sequence.previous.segment.to);
        assert.ok(sequence.newLink.segment && sequence.newLink.breaks.length===5);
        assert.deepEqual(errors,[]);
        console.log('Native Edict and Watcher in both orders, flat defense and beam lifecycle passed:',stage);
        await page.close();
    }
} finally {
    await browser.close();
    await vite?.close();
}
