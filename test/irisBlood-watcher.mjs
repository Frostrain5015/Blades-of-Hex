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
        await page.goto(new URL('/iris-blood?stage=iris-'+stage,root).href);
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
            const { HEX_SIZE }=await actual('/js/config.js');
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
            const effects=()=>buildUnitEffectItems(foe,s).filter(it=>it.key==='campaign:watcher-mark').map(it=>it.icon);
            const beam=()=>{
                const ctx=document.querySelector('#gameCanvas').getContext('2d');
                const previous={moveTo:ctx.moveTo,lineTo:ctx.lineTo,stroke:ctx.stroke};
                let moveTo,lineTo,got=null;
                ctx.moveTo=function(x,y){moveTo=[x,y];return previous.moveTo.call(this,x,y);};
                ctx.lineTo=function(x,y){lineTo=[x,y];return previous.lineTo.call(this,x,y);};
                ctx.stroke=function(...args){
                    if(this.strokeStyle==='#ff8e94')got={moveTo,lineTo,scale:this.getTransform().a};
                    return previous.stroke.apply(this,args);
                };
                try{renderGame();}finally{Object.assign(ctx,previous);}
                const anchor=u=>{
                    const p=getUnitVisualPos(u);return [p.x,p.y-HEX_SIZE*.24];
                };
                return {got,from:anchor(king),to:anchor(foe),zoom:getBoardCamera(s).view.zoom};
            };
            window.qa={king,ally,foe,far,original,mousePos,measure,move,beam,effects,nextSampleRound,getBoardCamera};
        });
        const click=async key=>{
            const {x,y}=await page.evaluate(key=>qa.mousePos(qa[key].tile),key);
            await page.mouse.click(x,y);
        };
        const stance=page.locator('#boardRoyalStance');
        await click('king');
        assert.equal(await stance.getAttribute('aria-disabled'),'false');
        assert.match(await stance.getAttribute('aria-label'),/守望者/);
        await click('ally');
        await idle();
        const normal=await page.evaluate(()=>({
            hp:qa.ally.hp, canAct:qa.ally.canAct, kingSpent:!qa.king.canAct,
            watching:s._royalWatcher.watching(), allies:s._royalWatcher.allowsOrder(),
            aura:qa.ally._campaignEffects.some(fx=>fx.id==='true-king-blessing')
        }));
        assert.deepEqual(normal,{hp:114,canAct:true,kingSpent:true,watching:false,allies:false,aura:true});
        await click('king');
        assert.equal(await stance.getAttribute('aria-disabled'),'true','an order leaves no opening for a mark');
        await page.evaluate(async()=>{
            qa.nextSampleRound();
            (await actual('/js/state.js')).updateUI();
        });
        await stance.click();
        await page.waitForFunction(()=>s._royalWatcher.watching());
        assert.match(await stance.getAttribute('aria-label'),/敕令/);
        assert.equal(await stance.getAttribute('aria-disabled'),'true','not again this turn');
        const before=await page.evaluate(()=>[qa.foe.hp,qa.measure(),qa.king.hp]);
        await click('far');
        assert.equal(await page.evaluate(()=>s._royalWatcher.currentTarget()),null,'not outside 3 hex');
        await click('king');await click('foe');
        const marked=await page.evaluate(()=>({
            target:s._royalWatcher.currentTarget()?.id,
            HP:qa.foe.hp,kingHP:qa.king.hp,measure:qa.measure(),
            attack:qa.king._campaignCanAttack,noCounter:qa.king._campaignNoCounter,
            noOrder:!s._royalWatcher.allowsOrder(),
            marker:qa.effects(),aura:qa.ally._campaignEffects.some(fx=>fx.id==='true-king-blessing')
        }));
        assert.equal(marked.target,'watcher-test-foe');
        assert.equal(marked.HP,before[0]);assert.equal(marked.kingHP,before[2]);
        assert.equal(marked.attack,false);assert.equal(marked.noCounter,true);
        assert.equal(marked.noOrder,true);assert.equal(marked.aura,true);
        assert.deepEqual(marked.marker,['🎯']);
        assert.ok(Math.abs(before[1]-60)<.001 && Math.abs(marked.measure-72)<.001,
            '40% defense becomes 28%; measured '+before[1]+' to '+marked.measure);
        assert.equal(await page.locator('.iris-theatre,.drill-tip').count(),0,'no additional tutorial');
        const a=await page.evaluate(()=>qa.beam());
        assert.deepEqual(a.got.moveTo,a.from);assert.deepEqual(a.got.lineTo,a.to);
        const where=await page.evaluate(()=>qa.mousePos(qa.king.tile));
        await page.mouse.move(where.x,where.y);await page.mouse.wheel(0,-640);
        await page.waitForFunction(zoom=>qa.getBoardCamera(s).view.zoom>zoom,a.zoom);
        await page.mouse.move(where.x+22,where.y+22);
        await page.mouse.down();await page.mouse.move(where.x-38,where.y+57,{steps:6});await page.mouse.up();
        const b=await page.evaluate(()=>qa.beam());
        assert.deepEqual(b.got.moveTo,b.from);assert.deepEqual(b.got.lineTo,b.to);
        assert.ok(b.got.scale>a.got.scale);
        if(process.env.IRIS_WATCHER_SHOTS) await page.screenshot({path:'.tmp-iris/watcher-'+stage+'.png'});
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
        assert.deepEqual(await page.evaluate(()=>[s._royalWatcher.currentTarget(),qa.effects(),qa.beam().got]),[null,[],null]);
        await page.evaluate(()=>qa.move(qa.foe,qa.original));
        assert.equal(await page.evaluate(()=>s._royalWatcher.currentTarget()),null);
        // Pick the same unit afresh, then cut it by switching back next turn.
        await page.evaluate(()=>{
            qa.nextSampleRound();
            const cam=qa.getBoardCamera(s);
            cam.pan(cam.home,cam.home,1);
        });
        await click('king');await click('foe');
        await page.waitForFunction(()=>s._royalWatcher.currentTarget()===qa.foe);
        await page.evaluate(()=>qa.nextSampleRound());
        await click('king');await stance.click();
        assert.deepEqual(await page.evaluate(()=>[s._royalWatcher.watching(),s._royalWatcher.allowsOrder(),
            s._royalWatcher.currentTarget(),qa.effects(),Math.round(qa.measure())]),[false,true,null,[],60]);
        assert.deepEqual(errors,[]);
        console.log('Native royal stance, order, defense and board-space beam passed:',stage);
        await page.close();
    }
} finally {
    await browser.close();
    await vite?.close();
}
