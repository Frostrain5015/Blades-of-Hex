import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { launchBrowser, advanceIrisSurrender } from './lib/helpers.mjs';

const vite=await createServer({cacheDir:'.tmp-iris/vite-final-petra-defeat',
    server:{port:0,host:'127.0.0.1',hmr:false},logLevel:'error'});
await vite.listen();
let browser;
try {
    browser=await launchBrowser();
    const page=await browser.newPage({viewport:{width:1360,height:870},reducedMotion:'reduce'});
    page.setDefaultTimeout(30000);
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    const battle=vite.resolvedUrls.local[0]+'iris-blood?stage=iris-16';
    const ready=()=>page.waitForFunction(()=>!window.finaleProbe.s._campaignSequence&&!window.finaleProbe.s._campaignInputLock);
    const line=id=>page.locator('.iris-theatre[data-cut="'+id+'"]');
    const click=async(...cuts)=>{for(const id of cuts)await line(id).locator('.next').click();};
    async function start() {
        await page.goto(battle);
        await page.locator('.iris-theatre[data-scene="palace"] .skip').click();
        for(let i=0;i<3;i++)await page.locator('.iris-theatre[data-scene="battle"] .next').click();
        await page.evaluate(async()=>{
            const {gameState:s}=await import('/js/state.js');
            const {getBaseMorale}=await import('/rules/morale.js');
            const {getActiveTurnFactionKeys,getRound}=await import('/rules/turns.js');
            const {setPhase,markRegentPressure,turnToRegent}=await import('/campaign/content/irisBlood/palaceRules.js');
            const {emit,on}=await import('/js/eventBus.js');
            const {endTurn,getMovableTiles}=await import('/js/gameLogic.js');
            const {ctx}=await import('/js/canvasRuntime.js');
            const find=id=>s.tiles.find(({unit})=>unit?.id===id)?.unit;
            const view=tile=>{
                const {x,y}=s._campaignCamera.project(tile.x,tile.y), rect=ctx.canvas.getBoundingClientRect();
                return [rect.left+x/1000*rect.width,rect.top+y/750*rect.height];
            };
            const killCato=(details={})=>{
                const cato=find('cato');
                if(!cato)return false;
                cato.hp=cato.displayHp=1;
                s._aureliaOathUsed={crown:99,petra:true};
                return cato.applyDamage(999,{source:'true',...details});
            };
            window.finaleProbe={s,find,getBaseMorale,getActiveTurnFactionKeys,getRound,killCato,view,
                setPhase,markRegentPressure,turnToRegent,emit,on,endTurn,getMovableTiles};
        });
        await ready();
    }

    await start();
    const casualty=await page.evaluate(()=>{
        const {s,find,getBaseMorale,getRound,getActiveTurnFactionKeys,killCato,markRegentPressure,turnToRegent,emit}=finaleProbe;
        const {crown,petra,guard}=s.factions;
        const enemies=s.tiles.map(t=>t.unit).filter(u=>u?.camp===guard);
        const people=s.tiles.map(t=>t.unit).filter(u=>u?.camp===crown||u?.camp===petra).filter(u=>u.id!=='cato');
        find('adrian').morale=3;find('adrian').moraleBoostUntil=9;
        find('petra-chapel-gun').morale=1;
        const coerced=find('petra-chapel-horse');
        markRegentPressure(s,coerced);turnToRegent(s,coerced);
        s.objectiveStates.petra='active';
        const expected=people.map(unit=>[unit.id,Math.max(0,getBaseMorale(unit)-1)]);
        const foeBefore=enemies.map(getBaseMorale);
        const killed=killCato(); // no attacker: cannot credit the allied Crown
        emit('match:unitKilled',{unitId:'cato'}); // same event must not stack
        return {
            killed,inspected:people.map(u=>[u.id,getBaseMorale(u)]),expected,
            flags:people.filter(u=>u.id.startsWith('petra')).map(u=>[u.camp.id,u.camp.colorId,u.camp.flagUrl,!!u._irisRegencyCamp]),
            foes:enemies.map(getBaseMorale),foeBefore,
            confused:[find('petra-chapel-gun').canAct,find('petra-chapel-gun').moralePenaltyUntil],
            chapel:s.tileMap.get('-5,4').camp.id,active:getActiveTurnFactionKeys(s),round:getRound(s),
            onlyGuardTerritoryHeld: s.tiles.some(t=>t.camp===guard),
            objective:s.objectiveStates.petra,fallen:s._campaignFlags.has('petra:catoFallen'),
            current:s.currentCamp.id,defeated:s.gameOver,petraHand:s.playerHands.petra??null,
        };
    });
    assert.ok(casualty.killed&&casualty.fallen&&!casualty.defeated);
    assert.deepEqual(casualty.inspected,casualty.expected,'exactly one native morale step for allies, including a previously coerced Petra troop');
    assert.deepEqual(casualty.foes,casualty.foeBefore,'unattributed ally death does not award either side kill morale');
    assert.deepEqual(casualty.confused,[false,2]);
    assert.deepEqual(casualty.flags,Array.from({length:3},()=>['crown','red','img/flags/aurelia-kingdom.svg',false]));
    assert.deepEqual([casualty.chapel,casualty.current,casualty.round,casualty.objective,casualty.petraHand],['crown','crown',1,'failed',null]);
    assert.ok(casualty.onlyGuardTerritoryHeld);
    assert.deepEqual(casualty.active,['crown','guard']);
    await click('cato-1','cato-2','cato-3');
    await ready();
    const command=await page.evaluate(()=>{
        const {find,getMovableTiles,view}=finaleProbe;
        const unit=find('petra-chapel-screen'),goal=getMovableTiles(unit)[0];
        return {from:view(unit.tile),to:view(goal),coords:[goal.q,goal.r]};
    });
    await page.mouse.click(...command.from);
    assert.equal(await page.evaluate(()=>finaleProbe.s.selectedUnit?.id),'petra-chapel-screen');
    await page.mouse.click(...command.to);
    assert.deepEqual(await page.evaluate(()=>{
        const tile=finaleProbe.find('petra-chapel-screen').tile;
        return [tile.q,tile.r];
    }),command.coords,'the player moves the former AI unit using board clicks on the same Crown turn');

    await start();
    const why=await page.evaluate(()=>{
        const {s,find,setPhase,on,killCato,endTurn}=finaleProbe,events=[];
        setPhase(find('severus'),2);
        window.finaleProbe.events=events;
        on('turn:started',({campKey,turnCounter})=>{
            events.push([campKey,turnCounter]);
            if(campKey==='petra')killCato({sourceCampKey:'guard'});
            if(campKey==='guard')for(const tile of s.tiles)if(tile.unit?.camp===s.factions.guard)tile.unit.canAct=false;
        });
        void endTurn({skipConfirmation:true});
        return s.turnCounter;
    });
    assert.equal(why,1,'native endTurn reached and then retired the already-starting Petra seat');
    await click('cato-1','cato-2','cato-3');
    await page.waitForFunction(()=>{
        const {s,getRound}=finaleProbe;
        return s.currentCamp===s.factions.crown&&getRound(s)===2&&!s._campaignSequence;
    });
    assert.deepEqual(await page.evaluate(()=>finaleProbe.events),[['petra',1],['guard',2],['crown',3]],
        'the active Petra seat exits naturally; both Guard and Crown still act in order');
    await page.evaluate(()=>{void finaleProbe.endTurn({skipConfirmation:true});});
    await page.waitForFunction(()=>{
        const {s,getRound}=finaleProbe;
        return s.currentCamp===s.factions.crown&&getRound(s)===3&&!s._campaignSequence;
    });
    assert.deepEqual(await page.evaluate(()=>finaleProbe.events.slice(3)),[['guard',5],['crown',6]],
        'subsequent rounds skip Petra but retain authored timer cadence');
    await page.evaluate(()=>{
        const {find,setPhase}=finaleProbe, boss=find('severus');
        setPhase(boss,3);boss.hp=200;boss.applyDamage(2000,{source:'true',attacker:find('marcus')});
    });
    await advanceIrisSurrender(page);
    const dawn=page.locator('.iris-theatre[data-scene="dawn"]');
    for(const cut of [279,281,284,286,288])await click(cut);
    assert.doesNotMatch(await line(290).locator('article p').innerText(),/卡托/,'the surviving-court seal instruction never returns');
    await dawn.locator('.skip').click();
    for(const cut of [304,306,308,311])await click(cut);
    const court=await line(313).locator('article p').innerText();
    assert.match(court,/阿格利乌斯立在一旁/);
    assert.doesNotMatch(court,/卡托/);
    assert.deepEqual(errors,[]);
    console.log('✓ Cato true death: morale, native red unit control, inactive Petra turns without clock drift, and no Cato in postwar court/seal');
} finally {
    await browser?.close();
    await vite.close();
}
