import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {launchBrowser,skipGriffinPrologue} from './lib/helpers.mjs';

const vite=await createServer({mode:'iris14-review',cacheDir:'.tmp-iris/vite-griffin-petra-batteries',
    server:{port:0,host:'127.0.0.1',hmr:false},logLevel:'error'});
await vite.listen();
let browser;
try {
    browser=await launchBrowser();
    const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
    page.setDefaultTimeout(45000);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(vite.resolvedUrls.local[0]+'iris-blood?stage=iris-14');
    await skipGriffinPrologue(page);
    const deployed=await page.evaluate(async()=>{
        const {gameState:s}=await import('/js/state.js');
        const {on}=await import('/js/eventBus.js');
        const {getMovableTiles,getAttackableTiles}=await import('/js/gameLogic.js');
        const {getBoardCamera}=await import('/js/boardCamera.js');
        const {resolveUnitRankProfile}=await import('/rules/units.js');
        const gate=s._griffinGate,{crown,guard,petra}=s.factions;
        const by=id=>s.tiles.find(t=>t.unit?.id===id)?.unit;
        const guns=[by('petra-salvo-west'),by('petra-salvo-east')];
        const [west,east]=guns,market=gate.sites.market,adrian=by('adrian'),cato=by('cato'),ship=by('guard-river-cruiser');
        const relief=by('guard-bridge-battery'),skill=s._campaignCombat.skill;
        const fieldHp=resolveUnitRankProfile('archer',2,'fieldGun').hp;
        const point=t=>{
            const pos=getBoardCamera(s).project(t.x,t.y),box=document.getElementById('gameCanvas').getBoundingClientRect();
            return [box.left+pos.x*box.width/1000,box.top+pos.y*box.height/750];
        };
        const firingHex=s.tileMap.get('-5,4');
        if(firingHex.unit)throw Error('Ship fixture collision');
        ship.tile.unit=null;ship.tile=firingHex;firingHex.unit=ship;
        const origins=guns.map(u=>u.tile);
        const shot=[],turns=[],stale=[];
        let heirs;
        on('turn:started',({camp})=>{
            turns.push(camp.id);
            if(camp!==guard)return;
            s.playerGold.guard=0;
            for(const {unit} of s.tiles)if(unit?.camp===guard)unit.canAct=false;
        });
        for(const site of [gate.sites.outwork,gate.sites.barracks])site.installation.airCommandReadyRound={bombing:999,strafe:999};
        on('match:combatResolved',({attackerId,defenderId,damage})=>{
            if(guns.some(u=>u.id===attackerId)&&defenderId===ship.id&&damage>0)shot.push(attackerId);
            if(s.currentCamp===petra && heirs?.includes(by(attackerId)))stale.push(attackerId);
        });
        on('match:unitMoved',({unit})=>{if(s.currentCamp===petra && heirs?.includes(unit))stale.push(unit.id);});
        function killCato() {
            west.hp=west.displayHp=400;
            heirs=s.tiles.map(t=>t.unit).filter(u=>u?.camp===petra&&u!==cato);
            for(let i=0;i<8&&cato.hp>0;i++)cato.applyDamage(9999,{source:'true',attacker:ship});
            return [cato.hp,s.currentCamp.id,heirs.every(u=>u.camp===crown),market.camp.id,
                petra.active,petra.participatesInTurns,west.hp,east.hp,skill.action(adrian),s.objectiveStates.relief];
        }
        window.f={s,gate,west,east,guns,cato,fieldHp,origins,point,shot,turns,stale,killCato,skill,adrian,
            clearRelief:()=>relief.applyDamage(9999,{source:'true',attacker:adrian})};
        return [guns.map(g=>[g.type,g._rank,g.specializationKey,g.hp,g.maxHp,g.camp.id,getMovableTiles(g).length]),
            getAttackableTiles(west).includes(firingHex),[cato._rank,cato.specializationKey]];
    });
    assert.deepEqual(deployed,[
        [['archer',2,'fieldGun',800,800,'petra',0],['archer',2,'fieldGun',800,800,'petra',0]],
        true,[4,'antiAirArtillery']
    ]);
    const end=async()=>{await page.locator('#endTurnBtn').click();await page.locator('#confirmYes').click();};
    const idleRound=n=>page.waitForFunction(n=>f.gate.round===n && f.s.currentCamp===f.s.factions.crown
        && !f.s._campaignSequence,n);
    await end();await idleRound(2);
    assert.ok(await page.evaluate(()=>f.shot.includes(f.west.id)
        && f.guns.every((u,i)=>u.tile===f.origins[i])),'the fixed field gun must still fire when Petra acts');
    await page.evaluate(()=>f.clearRelief());
    for(const cut of ['petra-salvo-1','petra-salvo-2','petra-salvo-3'])await page.locator('.iris-theatre[data-cut="'+cut+'"] .next').click();
    await idleRound(2);
    assert.equal(await page.evaluate(()=>f.skill.action(f.adrian)?.canUse),true);
    await end();
    await page.waitForFunction(()=>f.s.currentCamp===f.s.factions.petra && f.s.aiActing);
    assert.deepEqual(await page.evaluate(()=>f.killCato()),[0,'petra',true,'crown',false,false,
        ...await page.evaluate(()=>[Math.round(f.fieldHp/2),f.fieldHp]),null,'completed']);
    await idleRound(3);
    assert.deepEqual(await page.evaluate(()=>[f.stale,f.turns.slice(-3)]),[[],['petra','guard','crown']]);
    await page.mouse.click(...await page.evaluate(()=>f.point(f.west.tile)));
    await page.waitForFunction(()=>f.s.selectedUnit===f.west);
    const dest=await page.evaluate(()=>{
        const t=f.s.movableTiles.find(t=>t.r>=5&&!t.unit&&t!==f.west.tile&&t!==f.east.tile);
        if(!t)throw Error('Normal Crown gun has no reachable tile');
        return {key:t.q+','+t.r,point:f.point(t)};
    });
    await page.mouse.click(...dest.point);
    assert.equal(await page.evaluate(key=>f.s.tileMap.get(key).unit===f.west,dest.key),true);
    await end();await idleRound(4);
    assert.deepEqual(await page.evaluate(()=>f.turns.slice(-2)),['guard','crown']);
    assert.deepEqual(errors,[]);
    console.log('✓ Petra fields both real 800-HP guns: hold, fire, inherit proportionate damage, skip the retired turn, move the red gun using the board');
} finally {
    await browser?.close();
    await vite.close();
}
