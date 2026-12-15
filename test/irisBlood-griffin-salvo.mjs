import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { launchBrowser } from './lib/helpers.mjs';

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
    await page.goto(vite.resolvedUrls.local[0]+'iris-blood?stage=iris-14',{waitUntil:'domcontentloaded'});
    await page.locator('.iris-theatre[data-scene="griffin-gate"] .skip').click();
    await page.evaluate(async()=>{window.s=(await import('/js/state.js')).gameState;});
    const idle=()=>page.waitForFunction(()=>s._griffinGate&&!s._campaignSequence&&!s._campaignInputLock);
    await idle();
    await page.evaluate(async()=>{
        const {getBoardCamera}=await import('/js/boardCamera.js');
        const {pickPetraTargets}=await import('/campaign/content/irisBlood/griffinPetraSalvo.js');
        const {campaignProtected,damageCampaignStructure,withCampaignCombatAction}=await import('/rules/campaignCombat.js');
        const {resolveTargetingPreview,isResolvedTargetingCandidate}=await import('/rules/targeting.js');
        const check=(ok,msg)=>{if(!ok)throw Error(msg);};
        const gate=s._griffinGate,skill=s._campaignCombat.skill,at=id=>s.tiles.find(t=>t.unit?.id===id).unit;
        const king=at('adrian'),cato=at('cato'),enemy=at('guard-east-screen'),victim=at('crown-north-gun-a');
        const point=tile=>{
            const pos=getBoardCamera(s).project(tile.x,tile.y);
            const rect=document.getElementById('gameCanvas').getBoundingClientRect();
            return [rect.left+pos.x*rect.width/1000,rect.top+pos.y*rect.height/750];
        };
        for(const n of [0,1,2,6])for(let trial=0;trial<50;trial++) {
            const roll=pickPetraTargets([0,1,2,3,4,5],x=>x<n,s.rng);
            check(roll.length===4&&new Set(roll).size===(n===1?3:4),'unexpected repeat');
            check(!n||roll.filter(x=>x<n).length>=2,'hidden guarantee');
        }
        const guards=Array.from({length:4},()=>({guard:true}));
        const wreck={_campaignStructure:{hp:0}}, tower={_campaignStructure:{hp:120}};
        const firstIndex={int:()=>0}, effective=t=>t.guard||t._campaignStructure?.hp>0;
        const mixed=[...guards,wreck,tower];
        const withTower=pickPetraTargets(mixed,effective,firstIndex);
        check(withTower.includes(tower)&&withTower.some(t=>t.guard),'live tower lost to other effective targets');
        check(new Set(withTower).size===4,'tower should reserve only one shot when guards are present');
        const towerOnly=pickPetraTargets([...guards.map(()=>({})),tower],effective,firstIndex);
        check(towerOnly.filter(t=>t===tower).length===2,'lone tower must keep the double tap');
        const anotherTower={_campaignStructure:{hp:150}};
        tower._campaignStructure.hp=0;
        const nextVolley=pickPetraTargets([...mixed,anotherTower],effective,firstIndex);
        check(!nextVolley.includes(tower)&&nextVolley.includes(anotherTower),'next volley must reserve the remaining live tower');
        anotherTower._campaignStructure.hp=0;
        check(pickPetraTargets([...mixed,anotherTower],effective,firstIndex).every(t=>t.guard),'destroyed tower affected later reserves');
        const charge=()=>{
            victim.hp=victim.maxHp;
            while(skill.charge<450) {
                const before=skill.charge;
                victim.applyDamage(Math.min(450-before,victim.maxHp-1),{source:'true',attacker:enemy});
                check(skill.charge>before,'hostile HP loss not counted');
                victim.hp=victim.maxHp;
            }
        };
        victim._shield=40;victim._shieldTurns=1;
        victim.applyDamage(40,{source:'ranged',attacker:enemy});
        victim.applyDamage(18,{source:'true',attacker:king});
        victim.applyDamage(20,{source:'true',attacker:cato});
        cato.applyDamage(5,{source:'true',attacker:enemy});
        check(skill.charge===0,'shield or friendly damage credited');
        const expendable=at('crown-center-screen');
        expendable.hp=7;
        expendable.applyDamage(300,{source:'true',attacker:enemy});
        check(skill.charge===7,'overkill');
        const {attackUnit}=await import('/js/gameLogic.js');
        const home=enemy.tile,rifle=at('crown-center-rider'),prior=rifle.hp;
        home.unit=null;enemy.tile=s.tileMap.get('-7,1');enemy.tile.unit=enemy;
        s.currentCamp=s.factions.guard;enemy.canAct=true;
        attackUnit(enemy,rifle,{forAiAction:true,holdPosition:true});
        s.currentCamp=s.factions.crown;
        check(prior>rifle.hp && skill.charge===7+prior-rifle.hp,'normal attack attribution');
        enemy.tile.unit=null;enemy.tile=home;home.unit=enemy;
        charge();
        victim.applyDamage(50,{source:'true',attacker:enemy});
        check(skill.charge===450,'stockpiling');
        const [west,...others]=gate.towers;
        for(const tower of others)withCampaignCombatAction(s,'attack',()=>
            damageCampaignStructure(s,tower.tile,999,{sourceCampKey:'crown'}));
        const zone=skill.area(west.tile);
        check(!!west.hp&&gate.closed&&zone.length>0,'invalid fixture');
        check(skill.area(gate.sites.outwork).length===19,'radius must be two');
        check(!skill.area(s.tileMap.get('2,4')).includes(cato.tile),'impact zone crossed the river');
        for(const tile of zone)if(tile.unit?.camp===s.factions.guard&&!campaignProtected(s,tile,tile.unit)) {
            const dest=s.tiles.find(t=>t.r===-6&&!t.unit&&!t._campaignStructure&&!zone.includes(t));
            dest.unit=tile.unit;dest.unit.tile=dest;tile.unit=null;
        }
        // Leave an exposed competitor for the tower during the real cast.
        const gunTarget=zone.find(t=>!t.unit&&!t._campaignStructure&&!campaignProtected(s,t)
            && t.terrain!=='mountain' && !t.isCity && !t.isUrban);
        check(!!gunTarget,'no legal competing target in live fixture');
        enemy.tile.unit=null;
        gunTarget.unit=enemy;enemy.tile=gunTarget;
        const enemyHp=enemy.hp;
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
        window.a={skill,point,validate,charge,king,cato,west,gate,enemy,enemyHp,victim,hp,start:hp(),
            marker:[king.canAct,king.remainingMP,cato.canAct,cato.remainingMP],empty:s.tileMap.get('-7,0')};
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
    await controls.click();
    await page.evaluate(()=>a.validate());
    await click('cato');
    assert.equal(await page.evaluate(()=>s.cardTargeting?.cardId),'campaign_skill');
    await page.keyboard.press('Escape');
    assert.deepEqual(await page.evaluate(()=>[!!s.cardTargeting,a.skill.charge]),[false,450]);
    await click('king');await controls.click();await click('west');
    await page.waitForFunction(()=>a.skill.charge===0);
    await read(['wounded','passage','soldier','cover']);
    await idle();
    assert.equal(await page.evaluate(()=>a.enemy.hp<a.enemyHp),true,'second reserve should still hit the exposed guard');
    assert.deepEqual(await page.evaluate(()=>[a.gate.closed,a.west.hp,a.skill.charge,a.hp(),a.king.canAct,
        a.king.remainingMP,a.cato.canAct,a.cato.remainingMP]),
        [false,0,0,...await page.evaluate(()=>[a.start,...a.marker])]);
    await page.evaluate(()=>{a.king.canAct=false;a.charge();});
    assert.equal(await page.evaluate(()=>!!s._campaignSequence),false,'repeated first tutorial');
    await click('king');await controls.click();
    assert.equal(await page.evaluate(()=>s.cardTargeting?.cardId),'campaign_skill','after spending a royal order');
    await click('empty');
    assert.equal(await page.evaluate(()=>!!s.cardTargeting),false,'friendly-only area should still accept impact');
    await page.waitForFunction(()=>a.skill.charge===0);
    await idle();
    assert.equal(await page.evaluate(()=>a.king.canAct),false,'spent royal action was reset');
    assert.equal(await page.evaluate(()=>{
        a.charge();
        // The first lethal hit can trigger the joint oath instead of killing Cato.
        for(let i=0;i<10 && a.cato.hp>0;i++)a.cato.applyDamage(9999,{source:'true',attacker:a.enemy});
        if(a.cato.hp>0)throw Error('Cato survived fixture');
        return a.skill.action(a.king);
    }),null,'Cato no longer present');
    assert.deepEqual(errors,[]);
    console.log('Griffin Gate: actual HP, single tutorial, board selection, salvo, ward, independent actions and Cato verified.');
} catch(error) {console.error(error.message);throw error;}
finally { await browser?.close();await vite.close(); }
