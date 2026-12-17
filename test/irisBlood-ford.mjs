import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { chromium } from 'playwright';
import { AI_ACTION_DELAY_MS } from '../ai/presentationTiming.js';
import { FORD_BINDING_HP_FRACTION } from '../campaign/content/irisBlood/fordMap.js';
import { FORD_HP_FRACTION } from '../campaign/content/irisBlood/fordRules.js';

const external=process.env.IRIS_FORD_URL;
const vite=external?null:await createServer({mode:'iris14-review',cacheDir:'.tmp-iris/vite-ford',server:{port:0,host:'127.0.0.1',hmr:false},logLevel:'error'});
await vite?.listen();
const base=external||vite.resolvedUrls.local[0];
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined});
const failures=[];
async function advance(page,ready,{touch=false,inspect}={}) {
    const timeout=Date.now()+28000;
    while(!await ready()) {
        if(Date.now()>timeout)throw Error('Campaign interaction did not settle');
        const stage=page.locator('.iris-theatre');
        if(inspect&&await stage.count()) {
            // A full-screen frame may mount under black before it has a beat.
            // Let the ordering probe see that beat before the skip button can fire.
            if(!await stage.first().getAttribute('data-cut')) { await page.waitForTimeout(140); continue; }
            await inspect(stage.first());
        }
        const skip=stage.locator('.skip').first(),next=stage.locator('.next').first();
        const button=await skip.isVisible()?skip:await next.isVisible()?next:null;
        if(button)await (touch?button.tap({timeout:1300}):button.click({timeout:1300})).catch(()=>{});
        else await page.waitForTimeout(140);
    }
}

async function verifyFordAtlas(browser) {
    const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
    page.on('pageerror',error=>failures.push(error.message));
    try {
        await page.goto(new URL('/iris-blood#10',base).href);
        await page.locator('#enter').waitFor();
        for(const [width,height] of [[1440,900],[1600,720],[844,390],[390,844],[320,680]]) {
            await page.setViewportSize({width,height});
            await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
            for(const detail of [true,false]) {
                await page.waitForFunction(key=>document.querySelector('#geo')?.dataset.base===key,detail?'ford':'chart');
                const atlas=await page.evaluate(async()=>{
                    await document.fonts.ready;
                    const wrap=document.querySelector('#surface').getBoundingClientRect();
                    const faces=[...document.querySelectorAll('#orders .general')];
                    const banners=[...document.querySelectorAll('#orders .banner')];
                    const labels=[...document.querySelectorAll('#geo .loc:not(.small),#geo .loc:not(.small) span')]
                        .filter(e=>e.offsetWidth&&getComputedStyle(e).visibility!=='hidden');
                    const rect=e=>e.getBoundingClientRect();
                    const intersects=(a,b)=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>.35
                        &&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>.35;
                    const marks=[...faces,...banners], boxes=marks.map(rect);
                    const collisions=boxes.flatMap((a,i)=>[...boxes.slice(i+1),...labels.map(rect)].filter(b=>intersects(a,b)));
                    const image=new Image();
                    image.src=getComputedStyle(document.querySelector('#geo')).backgroundImage.slice(5,-2);
                    await image.decode();
                    const order=(id,kind)=>document.querySelector('#orders [data-source="'+id+'"][data-sign="'+kind+'"]');
                    const marcus=rect(faces.find(e=>e.dataset.idol==='M'));
                    const rufus=rect(faces.find(e=>e.dataset.idol==='R'));
                    const nia=rect(faces.find(e=>e.dataset.idol==='N'));
                    return {
                        faces:faces.map(e=>e.dataset.idol),
                        clean:!collisions.length&&boxes.every(b=>b.left>=wrap.left-1&&b.right<=wrap.right+1
                            &&b.top>=wrap.top-1&&b.bottom<=wrap.bottom+1),
                        flanks:!!order('W','attack')&&!!order('R','bombard')&&!!order('M','retreat')
                            &&rufus.top>marcus.bottom&&nia.left>marcus.right,
                        bridge:!!document.querySelector('[data-place=bridge].brokenBridge')
                    };
                });
                assert.deepEqual(atlas,{faces:['M','T','A','N','R'],clean:true,flanks:true,bridge:detail},
                    `Stage10 ${detail?'river':'kingdom'} map at ${width}×${height}`);
                if(detail)await page.locator('#backBtn').click();
            }
            await page.locator('#enter').click();
        }
        await page.locator('#enter').click();
        assert.equal(await page.locator('.brief-chart svg [data-cell]').count(),247);
    } finally { await page.close(); }
}
try {
    await verifyFordAtlas(browser);
    const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:process.env.IRIS_FORD_MOTION==='full'?'no-preference':'reduce'});
    page.setDefaultTimeout(25000);
    page.on('pageerror',error=>{failures.push(error.message);console.error('Page error:',error.stack);});
    await page.addInitScript(()=>performance.setResourceTimingBufferSize(4096));
    await page.goto(new URL('/iris-blood?stage=iris-10',base).href);
    await page.locator('#gameCanvas').waitFor({state:'visible'});
    if(process.env.IRIS_FORD_CHECK_ART)assert.equal(await page.evaluate(async()=>{
        const files=['/img/campaign/iris-blood/iris-ford-dawn.webp','/img/campaign/iris-blood/iris-ford-departure.webp',
            '/img/commander_tr/妮娅.webp','/img/commander/妮娅.webp'];
        return (await Promise.all(files.map(async file=>{
            const art=new Image();art.src=file;await art.decode();return art.naturalWidth>=768;
        }))).every(Boolean);
    }),true);
    await page.evaluate(async()=>{
        window.actual=path=>import(performance.getEntriesByType('resource').map(r=>r.name).find(url=>new URL(url).pathname===path) || path);
        window.s=(await actual('/js/state.js')).gameState;
        window.u=id=>s.tiles.find(t=>t.unit?.id===id)?.unit;
        const { boardPointToClient }=await actual('/js/boardOverlay.js');
        const { getBoardCamera }=await actual('/js/boardCamera.js');
        window.cam=()=>getBoardCamera(s);
        window.point=(tile)=>boardPointToClient(tile,document.querySelector('#gameCanvas').getBoundingClientRect());
        const {invalidateBoard}=await actual('/js/config.js');
        const {getMovableTiles}=await actual('/js/gameLogic.js');
        const {clearselection,updateUI}=await actual('/js/state.js');
        window.gate=([q,r])=>s.tileMap.get(q+','+r);
        window.pose=(id,qr)=>{const unit=u(id),tile=gate(qr);if(tile.unit&&tile.unit!==unit)throw Error('Occupied fixture '+qr);
            unit.tile.unit=null;unit.tile=tile;tile.unit=unit;unit.remainingMP=unit.getEffectiveSpeed();unit.canAct=true;};
        window.paint=()=>{clearselection();invalidateBoard();updateUI();};
        window.isMove=(id,qr)=>getMovableTiles(u(id)).includes(gate(qr));
        const {buildUnitEffectItems}=await actual('/js/effectItems.js');
        window.effectsFor=id=>buildUnitEffectItems(u(id),s);
        window.oath=await actual('/rules/aurelia.js');
        const {getRelation}=await actual('/rules/diplomacy.js');
        window.relation=(a,b)=>getRelation(s,a,b);
        const {isMechanicEnabled}=await actual('/rules/mechanics.js');
        window.isMechanicEnabled=isMechanicEnabled;
        window.fordDamage=[];
        const {on}=await actual('/js/eventBus.js');
        on('match:unitHpChanged',({unit,oldHp,newHp})=>fordDamage.push([unit?.id,oldHp,newHp,s._ford?.round]));
        window.fordOrders=[];
        const recordOrder=(type,unit,camp)=>{
            if(camp!==s.factions.guard||s.currentCamp!==camp)return;
            const time=performance.now();
            const movementEnd=unit?.movePath&&unit.movePathDuration
                ? Math.max(time,unit.movePathStart+unit.movePathDuration):time;
            fordOrders.push({type,time,movementEnd,round:s._ford?.round});
        };
        window.bindSpawned=false;
        on('match:unitMoved',({unit})=>{
            recordOrder('move',unit,unit.camp);
            if(unit.id==='ford-shield'&&s._ford?.runeFlashes.some(o=>o.unit===unit&&o.tile.q===-1))bindSpawned=true;
        });
        on('match:combatResolved',({attackerId,attackerCamp})=>recordOrder('attack',u(attackerId),attackerCamp));
    });
    const inCrown=()=>page.evaluate(()=>s._ford&&!s.gameOver&&!s._campaignInputLock&&!s._campaignSequence&&s.currentCamp===s.factions.crown);
    const idle=()=>advance(page,inCrown);
    await idle();
    const clock=()=>page.locator('#campaignObjectiveHud').innerText();
    assert.match(await clock(),/在10回合内抵达货运码头/);
    const board=await page.evaluate(()=>({
        n:s.tiles.length,round:s._ford.round,clock:s.turnOrder,keys:Object.keys(s.factions),
        noBuy:!isMechanicEnabled(s,'recruitment')&&!isMechanicEnabled(s,'reinforcement'),
        fired:s.tiles.filter(t=>t.unit?.id.startsWith('ford-mortar-')).length,
        aligned:s.tiles.filter(t=>t.r>=4&&t.fieldFortification?.type==='trench').map(t=>t.unit?.id||null),
        noBorrow:s._irisMedals.length===0, fleet:u('nia')?.camp.id, watcher:s._royalWatcher.unit.id,
        alive:['adrian','marcus','titus','nia','rufus'].every(id=>u(id)?.hp>0),
        district:[[-5,-1],[3,-3],[4,-4],[8,-1],[8,-2],[7,-3]].map(key=>{const t=gate(key);return [t.camp.id,t.districtId];}),
        wharf:s.tiles.filter(tile=>tile.districtId===4&&tile.isCity).map(tile=>[tile.q,tile.r,tile.isUrban]),
        purple:s.tiles.filter(tile=>tile.districtId===6).every(tile=>tile.currentColor===s.factions.guard.color),
        fires:s._ford.fire.length, span:s._ford.brokenBridge.map(t=>[t.q,t.r,t.surface])
    }));
    console.log('Stage10 opened:',JSON.stringify(board));
    assert.deepEqual([board.n,board.round,board.fired,board.fleet,board.watcher,board.noBuy,board.alive,board.fires],
        [247,1,4,'fleet','titus',true,true,10]);
    assert.equal(board.noBorrow,true);
    assert.equal(board.aligned.length,4);
    assert.ok(board.aligned.every(id=>id?.startsWith('ford-mortar-')));
    assert.deepEqual(board.district,[['crown',2],['guard',6],['guard',6],['fleet',4],['guard',6],['guard',6]]);
    assert.deepEqual(board.wharf.map(([q,r])=>[q,r]),[[8,-1]]);
    assert.equal(board.purple,true);
    assert.deepEqual(board.clock,['crown','guard']);
    assert.deepEqual(await page.evaluate(()=>{
        const budget=oath.getIrisOathBudget(u('marcus'),s);
        return [s.factions.veterans===undefined,!s.tiles.some(t=>t.unit?.id.startsWith('ford-veteran')),
            relation('crown','fleet'),s.factionRuleMode,oath.hasAureliaOathPassive(u('marcus'),s),
            budget.remaining,budget.commanders.map(a=>a.id).sort(),
            !('healthyLeaders' in s.objectiveStates)&&!('veterans' in s.objectiveStates)];
    }),[true,true,'ally','synergy',true,2,['adrian','marcus','nia','titus'],true]);
    if(process.env.IRIS_FORD_SHOTS) {
        await page.screenshot({path:'.tmp-iris/ford-aligned-wide.png'});
        await page.evaluate(()=>{
            const t=u('ford-mortar-2').tile;
            cam().pan(cam().home,{x:t.x,y:t.y-70,zoom:cam().home.zoom*1.44},1);paint();
        });
        await page.waitForTimeout(150);
        await page.screenshot({path:'.tmp-iris/ford-aligned-detail.png'});
        await page.evaluate(()=>{cam().reset();paint();});
    }
    const tap=async key=>{
        const p=await page.evaluate(key=>point(typeof key==='string'?u(key).tile:s.tileMap.get(key.join())),key);
        if(process.env.IRIS_FORD_TRACE)console.log('Click',key,p,await page.evaluate(p=>document.elementFromPoint(p.x,p.y)?.id,p));
        await page.mouse.click(p.x,p.y);
        await page.waitForTimeout(180);
    };
    await tap('nia');
    assert.deepEqual(await page.evaluate(()=>[s.selectedTile?.unit?.id,s.movableTiles.length,s.attackableTiles.length]),
        ['nia',0,0],'red-faction fleet can be inspected but never ordered');
    await tap('titus');
    const toggle=page.locator('#boardRoyalStance');
    const watcherIcon=toggle.locator('.canvas-action-icon');
    assert.equal(await toggle.getAttribute('aria-label'),'切换到守望者');
    assert.equal(await watcherIcon.textContent(),'🎯');
    await toggle.click();
    assert.equal(await toggle.getAttribute('aria-label'),'切换到普通武器');
    assert.equal(await watcherIcon.textContent(),'🎯');
    assert.equal(await page.evaluate(()=>s._royalWatcher.watching()&&!u('titus')._campaignCanAttack&&u('adrian')._royalBadge==='king'),true);
    assert.match(await page.locator('#selectionHudStats').textContent(),/📡\s*3/);
    // Put a test unit exactly three hexes away. Clicking it from
    // the Watcher stance is a mark, not an attack or a movement curse.
    const markProbe=await page.evaluate(()=>{
        const foe=u('ford-west-front-b');const prior=[foe.hp,foe.getEffectiveSpeed()];
        pose(foe.id,[-1,0]);paint();return prior;
    });
    await tap('titus');await tap('ford-west-front-b');
    assert.deepEqual(await page.evaluate(()=>{
        const foe=u('ford-west-front-b');return [s._royalWatcher.currentTarget()?.id,foe.hp,foe.getEffectiveSpeed(),
            effectsFor(foe.id).find(e=>e.key==='campaign:watcher-mark')?.icon];
    }),['ford-west-front-b',...markProbe,'🎯']);
    const watcherBeam=()=>page.evaluate(async()=>{
        const {renderGame}=await actual('/js/renderer.js');
        const ctx=document.querySelector('#gameCanvas').getContext('2d');
        const nativeStroke=ctx.stroke;
        let red=false, core=false;
        ctx.stroke=function(...args){
            red ||= this.strokeStyle==='#ff702c' && Math.abs(this.lineWidth-2.53)<.001;
            core ||= this.strokeStyle==='#fff8d6' && Math.abs(this.lineWidth-1.27)<.001;
            return nativeStroke.apply(this,args);
        };
        try {renderGame();} finally {ctx.stroke=nativeStroke;}
        return [red,core];
    });
    assert.deepEqual(await watcherBeam(),[true,true],'Titus projects the live red Watcher beam, not only a target marker');
    if(process.env.IRIS_FORD_SHOTS)await page.screenshot({path:'.tmp-iris/ford-titus-watcher.png'});
    await page.evaluate(()=>{pose('ford-west-front-b',[-7,-1]);paint();});
    assert.equal(await page.evaluate(()=>s._royalWatcher.currentTarget()),null);
    await page.waitForTimeout(260); // normal motion can first retract the released light
    assert.deepEqual(await watcherBeam(),[false,false],'leaving the three-hex Watcher range also clears the beam');
    await page.evaluate(()=>{pose('ford-west-front-b',[-7,0]);paint();});
    if(process.env.IRIS_FORD_SHOTS)await page.screenshot({path:'.tmp-iris/ford-overview.png'});
    const positions=await page.evaluate(()=>['nia','ford-ship','ford-harbor-watch'].map(id=>[u(id).tile.q,u(id).tile.r]));
    const end=async()=>{
        const prev=await page.evaluate(()=>s._ford.round);
        await page.locator('#endTurnBtn').click();
        const confirm=page.getByRole('button',{name:'确认',exact:true}).first();
        if(await confirm.isVisible())await confirm.click({timeout:1200}).catch(()=>{});
        await advance(page,()=>page.evaluate(before=>s.gameOver||s._ford.round>before&&!s._campaignSequence&&!s._campaignInputLock,prev));
    };
    const hp=()=>page.evaluate(()=>['nia','ford-ship'].map(id=>u(id)?.hp||0).reduce((a,b)=>a+b,0));
    const baseNia=await hp();
    const activeNorth=await page.evaluate(()=>s.tiles.filter(t=>t.r<=0&&t.unit?.camp===s.factions.crown)
        .map(({q,r})=>[q,r]));
    await end();
    const fire=await page.evaluate(()=>s._ford.plan);
    console.log('First barrage:',JSON.stringify(fire));
    assert.equal(fire.length,12);
    assert.deepEqual(fire.map(shot=>shot.batch),[0,0,0,0,1,1,1,1,2,2,2,2]);
    assert.deepEqual(fire.map(shot=>shot.barrel),[0,1,2,3,0,1,2,3,0,1,2,3]);
    assert.deepEqual(fire.filter(s=>s.unit).length,6);
    assert.equal(new Set(fire.filter(s=>s.unit).map(s=>s.unit)).size,6);
    const areaDistance=(a,[q,r])=>Math.max(Math.abs(a.q-q),Math.abs(a.r-r),Math.abs(a.q+a.r-q-r));
    assert.ok(fire.filter(s=>s.sector==='north').every(s=>activeNorth.some(p=>areaDistance(s,p)<=2)),
        'not a single northern shell goes into a remote empty sector');
    assert.ok(fire.filter(s=>s.sector==='quay').every(s=>s.gun==='ford-mortar-4'&&areaDistance(s,[8,0])<=2));
    assert.ok(await hp()<baseNia,'the eastern gun visits the fleet on the first enemy turn');
    const orders=await page.evaluate(()=>fordOrders.filter(o=>o.round===1));
    assert.ok(orders.some(o=>o.type==='move')&&orders.some(o=>o.type==='attack')&&orders.length>=3);
    const pace=process.env.IRIS_FORD_MOTION==='full'?AI_ACTION_DELAY_MS:500;
    assert.ok(orders.slice(1).every((o,i)=>o.time>=orders[i].movementEnd+pace-25),
        'ordinary orders do not overlap and keep their pause after movement');
    assert.match(await clock(),/在9回合内抵达货运码头/);
    // Keep this barrage-only fixture clear of the advancing west column.
    // The full tactical playtest starts from the authored opening.
    await page.evaluate(()=>{pose('titus',[-1,0]);pose('marcus',[-1,-1]);pose('adrian',[-1,-2]);paint();});
    await end();
    await idle();
    assert.equal(await page.evaluate(()=>s.gameOver),false);
    assert.ok(await hp()<baseNia);
    assert.deepEqual(await page.evaluate(()=>['nia','ford-ship','ford-harbor-watch'].map(id=>[u(id).tile.q,u(id).tile.r])),positions);
    assert.equal(await page.evaluate(()=>u('rufus').tile.r>=4),true);

    // Arrange a late-save situation, then use only native click commands to
    // cross the rune and board the ship. The test does not force victory.
    await page.evaluate(()=>{
        if(gate([0,-3]).unit)pose(gate([0,-3]).unit.id,[0,-5]);
        if(gate([-2,-3]).unit)pose(gate([-2,-3]).unit.id,[-4,-4]);
        if(gate([-1,-3]).unit)pose(gate([-1,-3]).unit.id,[-3,0]);
        pose('ford-shield',[-2,-3]);
        paint();
    });
    assert.equal(await page.evaluate(()=>isMove('ford-shield',[0,-3])),true);
    const beforeRune=await page.evaluate(()=>[u('ford-shield').hp,u('ford-shield').maxHp]);
    await tap('ford-shield');
    if(process.env.IRIS_FORD_TRACE)console.log('Rune setup',await page.evaluate(()=>{
        const a=u('ford-shield');return [s.selectedTile?.q,s.selectedTile?.r,s.currentCamp.id,s.aiActing,s._campaignInputLock,
            a.canAct,a.morale,a.isNewRecruit,a.remainingMP,a.tile.q,a.tile.r];
    }));
    assert.equal(await page.evaluate(()=>s.selectedUnit?.id),'ford-shield','rally fixture allows native Selection');
    await tap([0,-3]);
    await page.waitForFunction(()=>u('ford-shield').tile===gate([0,-3]));
    if(process.env.IRIS_FORD_SHOTS)await page.screenshot({path:'.tmp-iris/ford-bind-flame.png'});
    assert.deepEqual(await page.evaluate(()=>{
        const unit=u('ford-shield');
        const speed=unit.getEffectiveSpeed(),effects=unit._campaignEffects;
        unit._campaignEffects=effects.filter(e=>e.id!=='ford-binding');
        const reduction=unit.getEffectiveSpeed()-speed;
        unit._campaignEffects=effects;
        return [unit.hp,reduction,s._ford.runes.has('-1,-3'),effects.some(e=>e.id==='ford-binding')];
    }),[beforeRune[0]-Math.round(beforeRune[1]*FORD_BINDING_HP_FRACTION),2,false,true]);
    assert.equal(await page.evaluate(()=>bindSpawned),true,'the rune trap still springs');
    await idle();
    const blood=await page.evaluate(()=>{
        s._ford.round=10;
        for(const [target,spare] of [[[6,-2],[-1,-6]],[[6,-3],[0,-6]]]){
            if(gate(target).unit)pose(gate(target).unit.id,spare);
        }
        pose('adrian',[7,-1]);pose('marcus',[6,-2]);pose('titus',[6,-3]);
        for (const id of ['adrian','marcus','titus']) {const hero=u(id);hero.hp=hero.displayHp=hero.maxHp;}
        const titus=u('titus'),half=titus.maxHp/2;
        titus.applyDamage(half+1,{source:'effect',skipIrisBloodline:true,skipAura:true,ignoreShield:true});
        const low=titus.hp;
        titus.heal(1);
        const dock=gate([7,-2]);cam().pan(cam().home,{x:dock.x,y:dock.y,zoom:cam().home.zoom+.28},1);
        paint();
        return [low,titus.hp,titus.maxHp];
    });
    assert.deepEqual(blood,[blood[2]/2-1,blood[2]/2,blood[2]],'actual HP recovers to exactly half');
    assert.equal(await page.evaluate(()=>isMove('marcus',[7,-2])),true);
    await tap('marcus');await tap([7,-2]);await idle();
    assert.equal(await page.evaluate(()=>s._ford.result),null,'two generals at the quay do not win');
    assert.equal(await page.locator('.iris-theatre[data-scene="iris-ford-departure"]').count(),0);
    assert.equal(await page.evaluate(()=>isMove('titus',[7,-3])),true);
    await tap('titus');
    const boardedAt=Date.now();
    await tap([7,-3]);
    assert.equal(await page.locator('#campaignResultOverlay.show,.iris-theatre-curtain').count(),0);
    const epilogueCuts=new Set();
    const beforeEpilogue=await page.evaluate(()=>['adrian','marcus','titus','nia'].map(id=>{
        const a=u(id);return [id,a.tile.q,a.tile.r,a.hp,a.camp.id];
    }));
    await advance(page,()=>page.locator('#campaignResultOverlay.show').isVisible(),{inspect:async stage=>{
        const cut=await stage.getAttribute('data-cut');
        if(!cut||epilogueCuts.has(cut))return;
        epilogueCuts.add(cut);
        assert.equal(await page.locator('#campaignResultOverlay.show').count(),0);
        if(cut==='ford-quay-arrival') {
            assert.ok(Date.now()-boardedAt>=2400,'the victory objective stays on the board before the farewell');
            assert.equal(await stage.getAttribute('data-scene'),'battle');
            assert.equal(await stage.locator('.stage-art').count(),0);
            assert.ok(await page.locator('#gameCanvas').isVisible());
            if(process.env.IRIS_FORD_SHOTS)await page.screenshot({path:'.tmp-iris/ford-quay-check.png'});
        }
        if(cut==='ford-quay-cut-rope') {
            assert.ok(epilogueCuts.has('ford-quay-oath-medal'));
            assert.equal(await stage.getAttribute('data-scene'),'battle');
            assert.ok(await stage.locator('.dialogue').isHidden(), 'the board shows the break without a duplicate text beat');
        }
        if(cut==='ford-river-silence') {
            assert.ok(epilogueCuts.has('ford-quay-cut-rope')&&epilogueCuts.has('ford-quay-stairs'));
            assert.equal(await stage.getAttribute('data-scene'),'iris-ford-departure');
            assert.deepEqual(await page.evaluate(()=>['adrian','marcus','titus','nia'].map(id=>{
                const a=u(id);return [id,a.tile.q,a.tile.r,a.hp,a.camp.id];
            })),beforeEpilogue,'the cinematic does not alter combatants, their faction or the health snapshot');
            if(process.env.IRIS_FORD_SHOTS)await page.screenshot({path:'.tmp-iris/ford-departure-check.png'});
        }
    }});
    assert.ok(epilogueCuts.has('ford-quay-arrival')&&epilogueCuts.has('ford-river-silence'));
    assert.equal(await page.locator('#campaignResultStars').textContent(),'★★☆');
    assert.equal(await page.evaluate(()=>s._ford.result.healthyLeaders),true,
        'the hidden star uses HP at the end, not the historical low');
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('bladesOfHex.campaign.irisBlood')||'{}').scenarioStars?.['iris-10']),undefined);
    await page.locator('#campaignRetryBtn').click();
    await idle();
    assert.match(await clock(),/在10回合内抵达货运码头/);
    await page.evaluate(()=>{s._ford.round=10;});
    await page.locator('#endTurnBtn').click();
    const confirm=page.getByRole('button',{name:'确认',exact:true}).first();
    if(await confirm.isVisible())await confirm.click({timeout:1200}).catch(()=>{});
    await page.waitForFunction(()=>s.gameOver);
    const timeoutAt=Date.now();
    assert.ok(await page.locator('#endTurnBtn').isDisabled(),'no extra action while the battlefield holds');
    assert.equal(await page.locator('.iris-theatre-curtain,#campaignResultOverlay.show').count(),0);
    await page.locator('#campaignResultOverlay.show').waitFor();
    assert.ok(Date.now()-timeoutAt>=2200,'the timeout must not immediately cover the board');
    assert.match(await page.locator('#campaignResultText').textContent(),/未能及时抵达/);
    assert.equal(await page.evaluate(()=>s._ford.lastBarrageRound),0);
    await page.locator('#campaignRetryBtn').click();
    await idle();
    const rescue=await page.evaluate(async()=>{
        const {on}=await actual('/js/eventBus.js');
        const events=[];const stop=on('fx:aureliaOath',e=>events.push(e));
        const hits=[];
        for(const target of [u('marcus'),u('nia')]) {
            const rescuer=oath.chooseAureliaRescuer(target,s),before=rescuer.hp;
            target.applyDamage(target.maxHp*3,{source:'ranged',effect:'fordTestNativeDamage',skipAura:true});
            hits.push([oath.getIrisOathBudget(target,s).remaining,target.hp,Math.round(target.maxHp*.4),
                rescuer.hp,Math.round(before*.8),oath.hasAureliaOathEffect(target,s),oath.hasAureliaOathEffect(rescuer,s),
                oath.canTriggerAureliaRescue(target,s)]);
        }
        stop();
        return {hits,events:events.length,targetable:oath.canTriggerAureliaRescue(u('titus'),s),
            turnOrder:s.turnOrder,attack:oath.AURELIA_OATH_EFFECT.attackBonusPct,defense:oath.AURELIA_OATH_EFFECT.defenseBonusPct};
    });
    assert.deepEqual(rescue.hits.map(([n])=>n),[1,0]);
    for(const [,hp,expected,donor,donorExpected,targetEffect,donorEffect,repeat] of rescue.hits)
        assert.deepEqual([hp,donor,targetEffect,donorEffect,repeat],[expected,donorExpected,true,true,false]);
    assert.deepEqual([rescue.events,rescue.targetable,rescue.turnOrder,rescue.attack,rescue.defense],
        [2,false,['crown','guard'],.30,.30]);

    // Stage the army at the waterline, then let the
    // normal move handler embark it. One unit is already safe at the quay.
    const evacuation=await page.evaluate(async()=>{
        const {moveUnit}=await actual('/js/gameLogic.js');
        const {isWaterTile}=await actual('/rules/surfaces.js');
        const escaped='ford-rear-horse';
        pose(escaped,[8,-2]);
        const afloat=[['adrian',-6],['ford-road-gun',-5],['titus',-4],
            ['marcus',-3],['ford-guard',-2],['ford-shield',0]];
        window.fordTransportDamage=[];
        for (const [id,q] of afloat) {
            pose(id,[q,0]);
            const unit=u(id), apply=unit.applyDamage;
            unit.hp=unit.displayHp=unit.maxHp;
            unit.applyDamage=function(amount,options) {
                if(options?.effect==='fordBarrage')fordTransportDamage.push({
                    id,amount,maxHp:this.maxHp,q:this.tile.q,r:this.tile.r,at:performance.now()
                });
                return apply.call(this,amount,options);
            };
            moveUnit(unit,gate([q,1]));
            if(!unit.isEmbarked||!isWaterTile(unit.tile))throw Error('native embark failed: '+id);
        }
        paint();
        return {escaped,afloat:afloat.map(([id])=>id)};
    });
    await idle(); // Native embark may cross the immediate ambush trigger.
    await end();
    const afloatSalvo=await page.evaluate(async()=>{
        const {isPlayableBoardTile}=await actual('/rules/boardLayout.js');
        const {isWaterTile}=await actual('/rules/surfaces.js');
        return {plan:s._ford.plan.map(shot=>{
            const tile=gate([shot.q,shot.r]);
            return {...shot,water:isWaterTile(tile),playable:isPlayableBoardTile(tile)};
        }),damage:fordTransportDamage};
    });
    const pursuit=afloatSalvo.plan.filter(shot=>shot.sector==='north');
    const targets=pursuit.filter(shot=>shot.unit);
    assert.equal(pursuit.length,9);
    assert.equal(new Set(targets.map(shot=>shot.unit)).size,5);
    assert.ok(targets.every(shot=>shot.water&&evacuation.afloat.includes(shot.unit)&&shot.unit!==evacuation.escaped));
    assert.ok(pursuit.every(shot=>shot.playable)&&pursuit.some(shot=>!shot.unit&&shot.water));
    assert.ok(afloatSalvo.plan.filter(shot=>shot.sector==='quay').every(shot=>shot.gun==='ford-mortar-4'));
    const blastDamage=afloatSalvo.damage;
    assert.ok(blastDamage.some(hit=>blastDamage.some(center=>center.id!==hit.id&&Math.abs(center.at-hit.at)<20
        &&areaDistance(center,[hit.q,hit.r])===1&&targets.some(shot=>shot.unit===center.id))),
    'a real shell damages both its primary and an adjacent transport');
    for(const hit of blastDamage) {
        assert.ok(evacuation.afloat.includes(hit.id)&&pursuit.some(shot=>areaDistance(shot,[hit.q,hit.r])<=1));
        const charged=blastDamage.filter(other=>other.id===hit.id).reduce((sum,other)=>sum+other.amount,0);
        assert.ok(charged<=Math.round(hit.maxHp*FORD_HP_FRACTION),'overlapping blasts still respect the per-volley cap');
    }
    assert.deepEqual(failures,[]);
    console.log('Native pointer route: allied fleet, two opening salvos, crossed rune, inclusive R10 escape, no-save retry, R10 expiry and bombardment of transports.');

    const mobile=await browser.newPage({viewport:{width:844,height:390},isMobile:true,hasTouch:true,deviceScaleFactor:1,reducedMotion:'reduce'});
    mobile.on('pageerror',error=>failures.push(error.message));
    await mobile.goto(new URL('/iris-blood#10',base).href);
    await mobile.locator('#enter').click();
    const briefing=mobile.locator('#drawer');
    assert.match(await briefing.innerText(),/在10回合内抵达货运码头/);
    assert.equal(await briefing.locator('.prebattle-medal').count(),0);
    await briefing.locator('[data-launch="iris-10"]').tap();
    await mobile.locator('#gameCanvas').waitFor({state:'visible'});
    await advance(mobile,()=>mobile.evaluate(()=>!document.querySelector('.iris-theatre,.iris-sequence-lock')
        &&document.querySelector('#endTurnBtn')?.disabled===false),{touch:true});
    assert.match(await mobile.locator('#campaignObjectiveHud').innerText(),/在10回合内抵达货运码头/);
    assert.ok(await mobile.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    if(process.env.IRIS_FORD_SHOTS)await mobile.screenshot({path:'.tmp-iris/ford-mobile.png'});
    await mobile.close();
    assert.deepEqual(failures,[]);
    console.log('Landscape touch: isolated atlas briefing, no borrowed medals, touch launch, readable deadline and no document overflow.');
} finally {
    await browser.close();await vite?.close();
}
