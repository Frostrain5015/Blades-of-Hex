import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { launchBrowser, skipGriffinPrologue } from './lib/helpers.mjs';

const vite=await createServer({mode:'iris14-review',cacheDir:'.tmp-iris/vite-griffin-salvo',
    server:{port:0,host:'127.0.0.1',hmr:false},logLevel:'error'});
await vite.listen();
let browser;
try {
    browser=await launchBrowser();
    const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
    page.setDefaultTimeout(60000);
    const errors=[];
    page.on('pageerror',error=>{errors.push(error.message);console.error(error);});
    await page.addInitScript(()=>{
        const draw=crypto.getRandomValues.bind(crypto);
        crypto.getRandomValues=v=>v instanceof Uint32Array && v.length===1?v.fill(7):draw(v);
    });
    const idle=()=>page.waitForFunction(()=>s._griffinGate&&!s._campaignSequence&&!s._campaignInputLock);
    const reload=async()=>{
        await page.goto(vite.resolvedUrls.local[0]+'iris-blood?stage=iris-14',{waitUntil:'domcontentloaded'});
        await skipGriffinPrologue(page);
        await page.evaluate(async()=>{window.s=(await import('/js/state.js')).gameState;});
        await idle();
    };
    await reload();
    await page.locator('#campaignObjectiveHud').click();
    const relief=page.locator('.mission-group[data-kind="secondary"] [data-objective="relief"]');
    assert.match(await relief.innerText(),/摧毁东边海岸的近卫军岸防设施，以使卡托能够利用佩特拉的炮兵部队为您提供支援。/);
    assert.equal(await relief.locator('.mission-reward').count(),0,'artillery is not a star');
    await page.locator('#missionClose').click();
    await page.evaluate(async()=>{
        const {getBoardCamera}=await import('/js/boardCamera.js');
        const {pickPetraTargets,petraBlastHits,petraSplashTiles}=await import('/campaign/content/irisBlood/griffinPetraSalvo.js');
        const {campaignProtected,damageCampaignStructure,withCampaignCombatAction}=await import('/rules/campaignCombat.js');
        const {resolveTargetingPreview,isResolvedTargetingCandidate}=await import('/rules/targeting.js');
        const check=(ok,msg)=>{if(!ok)throw Error(msg);};
        const gate=s._griffinGate,skill=s._campaignCombat.skill,at=id=>s.tiles.find(t=>t.unit?.id===id).unit;
        const king=at('adrian'),cato=at('cato'),enemy=at('guard-east-screen'),victim=at('crown-north-gun-a');
        const guns=[at('petra-salvo-west'),at('petra-salvo-east')];
        const point=tile=>{
            const pos=getBoardCamera(s).project(tile.x,tile.y);
            const rect=document.getElementById('gameCanvas').getBoundingClientRect();
            return [rect.left+pos.x*rect.width/1000,rect.top+pos.y*rect.height/750];
        };
        for(const n of [0,1,2,6])for(let trial=0;trial<50;trial++) {
            const roll=pickPetraTargets([0,1,2,3,4,5],x=>x<n,s.rng);
            check(roll.length===3&&new Set(roll).size===Math.min(n||3,3),'unexpected repeat');
            check(!n||roll.filter(x=>x<n).length>=3,'three aimed shots when possible');
        }
        const guards=Array.from({length:4},()=>({guard:true}));
        const wreck={_campaignStructure:{hp:0}}, tower={_campaignStructure:{hp:120}};
        const firstIndex={int:()=>0}, effective=t=>t.guard||t._campaignStructure?.hp>0;
        const mixed=[...guards,wreck,tower];
        const withTower=pickPetraTargets(mixed,effective,firstIndex);
        check(withTower.includes(tower)&&withTower.some(t=>t.guard),'live tower lost to other effective targets');
        check(new Set(withTower).size===3,'tower should reserve only one shot when guards are present');
        const towerOnly=pickPetraTargets([...guards.map(()=>({})),tower],effective,firstIndex);
        check(towerOnly.filter(t=>t===tower).length===3,'lone tower still receives three aimed shots when viable');
        const almostGone={_campaignStructure:{hp:30}},otherTarget={unit:{hp:130}};
        const knownPool=t=>t._campaignStructure||t.unit;
        const capacities=pickPetraTargets([almostGone,otherTarget,...guards.map(()=>({}))],
            t=>!!knownPool(t),firstIndex,knownPool);
        check(capacities.filter(t=>t===almostGone).length===1
            &&capacities.filter(t=>t===otherTarget).length===2,'do not waste locked shots on already-lost HP');
        const cells=Array.from({length:7},()=>({}));
        const full=petraBlastHits(cells[0],cells.slice(1),tile=>tile);
        check(full.length===7 && full[0].damage===88 && full.slice(1).every(hit=>hit.damage===9),
            'one shell must splash six neighbours');
        check(Math.abs(3*full.reduce((sum,hit)=>sum+hit.damage,0)/(4*88)-1.2)<.02,
            'the full-coverage volley should be about 20% stronger');
        const city={};
        const overlap=petraBlastHits(cells[0],cells.slice(1),tile=>cells.indexOf(tile)<4?city:null);
        check(overlap.length===1 && overlap[0].tile===cells[0] && overlap[0].damage===88,
            'one shared city pool must take its strongest hit once per shell');
        const oneCity={hp:80},footprintA={},footprintB={},footprintC={};
        const cityCells=[footprintA,footprintB,footprintC];
        const shared=pickPetraTargets([...cityCells,otherTarget,{},{}],
            t=>cityCells.includes(t)||t===otherTarget,firstIndex,t=>cityCells.includes(t)?oneCity:otherTarget.unit);
        check(shared.filter(t=>t===otherTarget).length===2,'shared city tiles count as one pool for reserved hits');
        const anotherTower={_campaignStructure:{hp:150}};
        tower._campaignStructure.hp=0;
        const nextVolley=pickPetraTargets([...mixed,anotherTower],effective,firstIndex);
        check(!nextVolley.includes(tower)&&nextVolley.includes(anotherTower),'next volley must reserve the remaining live tower');
        anotherTower._campaignStructure.hp=0;
        check(pickPetraTargets([...mixed,anotherTower],effective,firstIndex).every(t=>t.guard),'destroyed tower affected later reserves');
        const battery=at('guard-bridge-battery');
        const takeLosses=()=>{
            for(let lost=0;lost<500;) {
                victim.hp=victim.maxHp;
                victim.applyDamage(victim.maxHp-1,{source:'true',attacker:enemy});
                check(victim.hp<victim.maxHp,'loss fixture did not take damage');
                lost+=victim.maxHp-victim.hp;
                victim.hp=victim.maxHp;
            }
        };
        takeLosses();
        check(s.objectiveStates.relief==='active'&&skill.isSuppressor(battery),'missing side objective');
        check(!skill.action(king).canUse && skill.action(king).reason.includes('东岸炮台'),'old damage unlock');
        check(!campaignProtected(s,battery.tile,battery),'battery must be vulnerable in stage one');
        const other=at('guard-north-battery');
        other.applyDamage(9999,{source:'true',attacker:king});
        check(s.objectiveStates.relief==='active'&&!skill.action(king).canUse,'wrong battery completed objective');
        const {getAttackableTiles,attackUnit}=await import('/js/gameLogic.js');
        const ship=at('crown-river-cruiser'),river=s.tileMap.get('2,4');
        check(!river.unit&&!river._campaignStructure,'occupied firing fixture');
        ship.tile.unit=null;
        ship.tile=river;river.unit=ship;
        battery.hp=1;
        check(getAttackableTiles(ship).includes(battery.tile),'Crown ship cannot engage the east battery');
        attackUnit(ship,battery,{holdPosition:true});
        check(!battery.hp && s.objectiveStates.relief==='completed','no reward from real naval attack');
        const [west,...others]=gate.towers;
        for(const tower of others)withCampaignCombatAction(s,'attack',()=>
            damageCampaignStructure(s,tower.tile,999,{sourceCampKey:'crown'}));
        const zone=skill.area(west.tile);
        check(!!west.hp&&gate.closed&&zone.length>0,'invalid fixture');
        check(skill.area(gate.sites.outwork).length===19,'radius must be two');
        check(!skill.area(s.tileMap.get('2,4')).includes(cato.tile),'south bank cannot be a direct target');
        const splashAcross=petraSplashTiles(river,s.tileMap);
        check(splashAcross.length===6 && splashAcross.includes(cato.tile),
            'visual blast must reach all six playable neighbours, including the south bank');
        // Even an externally relocated commander must not put his own
        // position in the preview or the randomized impact pool.
        const originalCatoTile=cato.tile;
        const displacedCatoTile=skill.area(river).find(t=>t!==river&&!t.unit&&!t._campaignStructure);
        check(!!displacedCatoTile,'Cato safety fixture missing');
        originalCatoTile.unit=null;cato.tile=displacedCatoTile;displacedCatoTile.unit=cato;
        check(!skill.canTarget(displacedCatoTile)&&!skill.area(river).includes(displacedCatoTile),
            'cannot target the firing instructor');
        displacedCatoTile.unit=null;cato.tile=originalCatoTile;originalCatoTile.unit=cato;
        for(const tile of zone)if(tile.unit?.camp===s.factions.guard&&!campaignProtected(s,tile,tile.unit)) {
            const dest=s.tiles.find(t=>t.r===-6&&!t.unit&&!t._campaignStructure&&!zone.includes(t));
            dest.unit=tile.unit;dest.unit.tile=dest;tile.unit=null;
        }
        // Leave an exposed competitor for the tower during the real cast.
        const gunTarget=zone.find(t=>Math.max(Math.abs(t.q-west.tile.q),Math.abs(t.r-west.tile.r),
            Math.abs(t.q-west.tile.q+t.r-west.tile.r))===1 && !t.unit&&!t._campaignStructure&&!campaignProtected(s,t)
            && t.terrain!=='mountain' && !t.isCity && !t.isUrban);
        check(!!gunTarget,'no legal competing target in live fixture');
        enemy.tile.unit=null;
        gunTarget.unit=enemy;enemy.tile=gunTarget;
        enemy.hp=300; // Survive until both the direct and splash hits are observed.
        const enemyHp=enemy.hp, salvoDamage=[];
        const applyDamage=enemy.applyDamage;
        enemy.applyDamage=function(amount,options) {
            if(options?.effect==='petraSalvo')salvoDamage.push(amount);
            return applyDamage.call(this,amount,options);
        };
        const covered=zone.filter(t=>campaignProtected(s,t,t.unit));
        check(covered.length,'no protected tiles in fixture');
        const hp=()=>covered.map(t=>[t.hp,t.unit?.hp]);
        const validate=()=>{
            const p=resolveTargetingPreview(s,s.cardTargeting,{hoveredTile:west.tile});
            check(p.affectedTileKeys.size===zone.length,'preview differs from actual impact area');
            check(isResolvedTargetingCandidate(p,west.tile),'tower missing');
            check(isResolvedTargetingCandidate(p,gate.towerSites.find(t=>t.sector==='river').tile),'river missing');
            check(!isResolvedTargetingCandidate(p,cato.tile),'south bank selectable');
        };
        window.a={skill,point,validate,takeLosses,king,cato,west,gate,enemy,enemyHp,salvoDamage,victim,hp,start:hp(),
            guns,placements:guns.map(u=>u.tile),
            marker:[king.canAct,king.remainingMP,cato.canAct,cato.remainingMP,cato.hp],empty:s.tileMap.get('-7,0')};
    });
    const read=async cuts=>{
        for(const cut of cuts)await page.locator('.iris-theatre[data-cut="'+cut+'"] .next').click();
    };
    await read(['petra-salvo-1','petra-salvo-2']);
    assert.match(await page.locator('.iris-theatre[data-cut="petra-salvo-3"] .speaker i').innerText(),/阿德里安.*呼叫炮援.*指定区域/);
    await read(['petra-salvo-3']);
    await idle();
    const controls=page.locator('#boardPetraSalvo');
    const click=async key=>page.mouse.click(...await page.evaluate(key=>a.point(a[key].tile||a[key]),key));
    await click('king');
    await page.locator('#boardRoyalStance').click();
    assert.equal(await page.evaluate(()=>s._royalWatcher.watching()),true);
    await controls.click();
    await page.evaluate(()=>a.validate());
    await click('cato');
    assert.equal(await page.evaluate(()=>s.cardTargeting?.cardId),'campaign_skill');
    await page.keyboard.press('Escape');
    assert.deepEqual(await page.evaluate(()=>[!!s.cardTargeting,a.skill.action(a.king).canUse]),[false,true]);
    await click('king');await controls.click();
    // Observe actual decoded sounds, not just the shell's sound keys. The
    // caller must not fall back to Petra's old whistles or the sci-fi charge.
    await page.evaluate(()=>{
        const play=Howl.prototype.play;
        a.shots=[];
        a.salvoTextTile={x:a.enemy.tile.x,y:a.enemy.tile.y};
        s._pendingFloatTexts=[];

        Howl.prototype.play=function(...args) {
            const id=play.apply(this,args);
            const file=String(this._src).split('/').pop();
            if(/^(cannon|explosion|heavy-cannon-|petra-)/.test(file)&&this.playing(id))a.shots.push(file);
            return id;
        };
    });
    await click('west');
    await read(['wounded','passage','soldier','cover']);
    await idle();
    const volley=[...Array(3).fill('cannon.mp3'),...Array(3).fill('explosion.mp3')];
    assert.deepEqual(await page.evaluate(()=>a.shots),[...volley,...volley,...volley]);
    assert.deepEqual(await page.evaluate(()=>a.guns.map((u,i)=>[u.tile===a.placements[i],u.tile.unit===u,u.hp,u.maxHp,u._rank])),
        [[true,true,800,800,2],[true,true,800,800,2]],'barrage uses the starting guns without replacing or healing them');
    assert.equal(await page.evaluate(()=>a.enemy.hp<a.enemyHp),true,'second reserve should still hit the exposed guard');
    const floatTexts=await page.evaluate(()=>s._pendingFloatTexts.filter(t=>
        t.kind==='damage'&&t.x===a.salvoTextTile.x&&t.y===a.salvoTextTile.y));
    assert(floatTexts.length>=2 && floatTexts.every(t=>t.isCrit===true),
        'direct and splash damage both use the red crit display');
    const incoming=await page.evaluate(()=>a.salvoDamage);
    assert(incoming.includes(88) && incoming.includes(9) && incoming.every(amount=>amount===88 || amount===9),
        'the exposed guard must receive both the direct hit and the tower hit splash');
    assert.deepEqual(await page.evaluate(()=>[a.gate.closed,a.west.hp,a.skill.action(a.king).canUse,a.hp(),a.king.canAct,
        a.king.remainingMP,a.cato.canAct,a.cato.remainingMP,a.cato.hp]),
        [false,0,false,...await page.evaluate(()=>[a.start,...a.marker])]);
    assert.equal(await page.evaluate(()=>{
        a.takeLosses();
        a.skill.onUnitKilled('guard-bridge-battery');
        a.skill.onCrownTurn();
        a.skill.begin('adrian');
        return !s.cardTargeting && !s._campaignSequence && !a.skill.action(a.king).canUse
            && a.skill.action(a.king).reason==='第 4 个王国军回合补给'
            && s.objectiveStates.relief==='completed';
    }),true,'losses or repeated deaths altered the first supply round');

    // An incidental allied last hit still releases the reserve. Defer the
    // tutorial until the player can give the order, even if Adrian has acted.
    await reload();
    await page.evaluate(async()=>{
        const {endTurn}=await import('/js/gameLogic.js');
        const {on}=await import('/js/eventBus.js');
        const unit=id=>s.tiles.find(t=>t.unit?.id===id).unit;
        const skill=s._campaignCombat.skill,king=unit('adrian');
        const gate=s._griffinGate;
        // Isolate the turn clock from raids or city captures, while keeping
        // all round transitions in the real endTurn path.
        const keep=['adrian','marcus','cato','petra-mill-screen','petra-salvo-west','petra-salvo-east','guard-bridge-battery','varo'];
        for(const tile of s.tiles)if(tile.unit&&!keep.includes(tile.unit.id))tile.unit=null;
        gate.sites.barracks.camp=s.factions.petra;
        for(const site of [gate.sites.barracks,gate.sites.outwork])
            site.installation.airCommandReadyRound={bombing:999,strafe:999};
        let allies;
        on('turn:started',({camp})=>{
            if(camp===s.factions.crown)return;
            if(camp===s.factions.guard)s.playerGold.guard=0;
            for(const {unit} of s.tiles)if(unit?.camp===camp)unit.canAct=false;
            if(camp===s.factions.petra&&!allies) {
                unit('guard-bridge-battery').applyDamage(9999,{source:'true',attacker:unit('petra-mill-screen')});
                allies=[gate.round,s.objectiveStates.relief,skill.action(king).canUse,
                    !!document.querySelector('.iris-theatre[data-cut^="petra-salvo"]')];
            }
        });
        window.a={skill,king,endTurn,gate,allies:()=>allies};
    });
    const turn=async n=>{
        await page.evaluate(()=>{void a.endTurn({skipConfirmation:true});});
        await page.waitForFunction(n=>a.gate.round===n&&s.currentCamp===s.factions.crown,n);
    };
    const reason=()=>page.evaluate(()=>a.skill.action(a.king).reason);
    await turn(2);
    assert.deepEqual(await page.evaluate(()=>a.allies()),[1,'completed',false,false]);
    await read(['petra-salvo-1','petra-salvo-2','petra-salvo-3']);
    await idle();
    assert.equal(await reason(),'','allied relief was available at the next Crown turn');
    for(const n of [3,4,5]) {
        await turn(n);
        await idle();
        assert.equal(await reason(),'','stored cannon support vanished on turn '+n);
    }
    assert.equal(await page.evaluate(()=>{
        a.king.canAct=false;
        a.skill.begin('adrian');
        if(s.cardTargeting?.cardId!=='campaign_skill')return false;
        const empty=s.tiles.find(tile=>a.skill.canTarget(tile)&&
            a.skill.area(tile).every(t=>!t._campaignStructure&&t.camp!==s.factions.guard));
        if(!empty)return false;
        a.skill.cast(empty);
        return !s.cardTargeting && !!s._campaignSequence;
    }),true,'friendly-only area should still accept impact');
    await idle();
    assert.deepEqual(await page.evaluate(()=>[a.king.canAct,a.skill.action(a.king).reason]),
        [false,'第 7 个王国军回合补给'],
        'empty-zone cast did not preserve spent royal action or a full reserve stacked');
    await turn(6);
    await idle();
    assert.equal(await reason(),'第 7 个王国军回合补给','support replenished a turn early');
    await turn(7);
    await idle();
    assert.equal(await reason(),'','support did not replenish on its fixed delivery round');
    assert.equal(await page.locator('.iris-theatre[data-cut^="petra-salvo"]').count(),0,'support tutorial replayed');

    await reload();
    assert.deepEqual(await page.evaluate(()=>{
        const unit=id=>s.tiles.find(t=>t.unit?.id===id).unit;
        const cato=unit('cato'),battery=unit('guard-bridge-battery'),king=unit('adrian');
        // The first lethal hit can trigger the joint oath instead of killing Cato.
        for(let i=0;i<10&&cato.hp>0;i++)cato.applyDamage(9999,{source:'true',attacker:battery});
        if(cato.hp>0)throw Error('Cato survived fixture');
        battery.applyDamage(9999,{source:'true',attacker:king});
        return [s.objectiveStates.relief,s._campaignCombat.skill.action(king),!!s._campaignSequence];
    }),['failed',null,false],'no reward or dialogue without Cato');
    // Exercise the real console and inspection input, not a synthetic death event.
    await reload();
    const batteryPoint=await page.evaluate(async()=>{
        const {getBoardCamera}=await import('/js/boardCamera.js');
        const {on}=await import('/js/eventBus.js');
        const battery=s._griffinGate.sites.reliefBattery.unit;
        const point=getBoardCamera(s).project(battery.tile.x,battery.tile.y);
        const rect=document.getElementById('gameCanvas').getBoundingClientRect();
        const deaths=[];
        on('match:unitKilled',event=>{if(event.unitId===battery.id)deaths.push(event);});
        window.killQa={battery,deaths};
        return [rect.left+point.x*rect.width/1000,rect.top+point.y*rect.height/750];
    });
    await page.mouse.click(...batteryPoint);
    await page.waitForFunction(()=>s.selectedUnit===killQa.battery);
    await page.keyboard.press('Control+Backquote');
    await page.locator('#cheatInput').fill('/kill');
    await page.locator('#cheatInput').press('Enter');
    await page.locator('#cheatInput').waitFor({state:'hidden'});
    await read(['petra-salvo-1','petra-salvo-2','petra-salvo-3']);
    await idle();
    assert.deepEqual(await page.evaluate(()=>{
        const adrian=s.tiles.find(t=>t.unit?.id==='adrian').unit;
        return [killQa.battery.hp,killQa.battery.tile.unit,killQa.deaths.length,s.objectiveStates.relief,
            s._campaignCombat.skill.action(adrian)?.canUse];
    }),[0,null,1,'completed',true],'/kill must complete the real relief flow exactly once');
    assert.deepEqual(errors,[]);
    console.log('Griffin Gate: relief quest, actual naval kill, native fixed +3 round resupply at cap one, allied fallback, single tutorial, salvo, ward and Cato verified.');
} catch(error) {console.error(error.message);throw error;}
finally { await browser?.close();await vite.close(); }
