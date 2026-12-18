import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {launchBrowser,advanceIrisSurrender} from './lib/helpers.mjs';
import {nextRegentThreshold,regentPillarBurstTiles,regentRuptureTiles,regentRupturePower} from '../campaign/content/irisBlood/regencyPhaseThree.js';

assert.equal(nextRegentThreshold(600,400,600,new Set()),2);
assert.equal(nextRegentThreshold(600,199,600,new Set()),2);
assert.equal(nextRegentThreshold(201,200,600,new Set([2])),1);
assert.equal(nextRegentThreshold(350,390,600,new Set([2])),undefined);
const origin={q:0,r:0,s:0,districtId:1};
const grid=[];
for(let q=-7;q<=7;q++)for(let r=-7;r<=7;r++)grid.push({q,r,s:-q-r,districtId:q<0?2:undefined});
const footprint=regentRuptureTiles({tiles:grid},origin);
assert.deepEqual(Array.from({length:8},(_,i)=>footprint.filter(t=>
    Math.max(Math.abs(t.q),Math.abs(t.r),Math.abs(t.s))===i).length),[1,6,12,18,24,30,36,0]);
assert.ok(footprint.some(t=>t.districtId===2) && footprint.some(t=>t.districtId==null));
const powers=Array.from({length:7},(_,i)=>regentRupturePower(i));
assert.equal(powers[0],85);
assert.ok(Math.abs(powers[6]-46.75)<1e-9);
assert.ok(powers.every((v,i)=>i===0||v<powers[i-1]));

const shared={q:1,r:0}, first={q:0,r:0}, second={q:0,r:1};
assert.equal(regentPillarBurstTiles({tileMap:new Map([['0,0',first],['0,1',second],['1,0',shared]])},
    [{tile:first},{tile:second}]).filter(t=>t===shared).length,1,'overlapping pillars hit a tile only once');

const base=process.env.BOH_RESULT_TEST_URL;
const vite=base ? null : await createServer({cacheDir:'.tmp-iris/vite-regent-rupture',server:{port:0,host:'127.0.0.1',hmr:false},logLevel:'error'});
await vite?.listen();
let engine;
try {
    engine=await launchBrowser();
    const p=await engine.newPage({viewport:{width:1440,height:900},locale:'zh-CN'});
    await p.addInitScript(()=>{
        performance.setResourceTimingBufferSize(4096);
        // Reuse the actual match modules, including Vite's HMR timestamps.
        window.importMatchModule=path=>import(performance.getEntriesByType('resource')
            .findLast(entry=>new URL(entry.name).pathname===path)?.name||path);
    });
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    const url=new URL('/iris-blood?stage=iris-16',base||vite.resolvedUrls.local[0]).href;
    const open=async(phase=3)=>{
        await p.goto(url,{waitUntil:'domcontentloaded'});
        await p.locator('.iris-theatre[data-scene="palace"] .skip').click();
        for(let i=0;i<3;i++)await p.locator('.iris-theatre[data-scene="battle"] .next').click();
        await p.waitForFunction(()=>!document.querySelector('.iris-sequence-lock'));
        await p.evaluate(async phase=>{
            const {gameState:s}=await window.importMatchModule('/js/state.js');
            const {on}=await window.importMatchModule('/js/eventBus.js');
            const {Unit}=await window.importMatchModule('/js/Unit.js');
            const {updateDistrictColor}=await window.importMatchModule('/js/gameLogic.js');
            const {setPhase,relocate}=await window.importMatchModule('/campaign/content/irisBlood/palaceRules.js');
            const {palaceWallsInArea}=await window.importMatchModule('/campaign/content/irisBlood/palaceWalls.js');
            const {isBoardWallBetween}=await window.importMatchModule('/rules/movement.js');
            const {hexDistance}=await window.importMatchModule('/rules/hex.js');
            const at=(q,r)=>s.tileMap.get(q+','+r), find=id=>s.tiles.find(t=>t.unit?.id===id)?.unit;
            const boss=find('severus'), marcus=find('marcus');
            const starts=[],hits=[],raidWindups=[];
            on('fx:commanderImpact',cue=>{if(cue.kind==='regent')raidWindups.push({...cue,hidden:!!boss._campaignHidden});});
            on('match:regentRaid',e=>starts.push({...e,time:performance.now()}));
            on('match:unitHpChanged',e=>{if(e.effect==='regentRupture')hits.push([e.unit.id,performance.now(),e.oldHp-e.newHp]);});
            setPhase(boss,phase);
            relocate(s,boss,phase===3?at(6,0):at(0,0));
            const fresh=(tile,camp,id)=>{const u=new Unit('infantry',camp,tile,false,id);u.hp=u.displayHp=u.maxHp=200;return u;};
            for(const id of ['adrian','marcus','agrius','cato']) find(id).godMode=true;
            function prepare(q,r){
                const site=at(q,r);
                updateDistrictColor(site,s.factions.crown);
                const area=s.tiles.filter(t=>hexDistance(t,site)<=6);
                const allWalls=s._palacePartitions.walls.slice(), removed=palaceWallsInArea(s._palacePartitions,area);
                const first=removed[0], latter=allWalls.find(w=>!removed.includes(w));
                const pixel=w=>{
                    if(!w) return null;
                    const c=document.createElement('canvas'); c.width=c.height=41;
                    const ctx=c.getContext('2d');
                    ctx.translate(20-(w.a.x+w.b.x)/2,20-(w.a.y+w.b.y)/2);
                    s._campaignCamera.walls(ctx);
                    return ctx.getImageData(20,20,1,1).data[3];
                };
                if(site.unit)site.unit=null;
                const occupant=fresh(site,s.factions.crown,'raid-occupant-'+q);
                const visible=area.filter(t=>t!==site && !t.unit);
                const friendly=fresh(visible.find(t=>hexDistance(t,site)===1),s.factions.crown,'raid-friendly-'+q);
                const enemy=fresh(visible.find(t=>!t.unit&&hexDistance(t,site)===2),s.factions.guard,'raid-enemy-'+q);
                const edge=fresh(visible.find(t=>!t.unit&&hexDistance(t,site)===6&&t.districtId!==site.districtId),
                    s.factions.guard,'raid-edge-'+q);
                const exterior=s.tiles.find(t=>!t.unit && hexDistance(t,site)===7);
                const outside=fresh(exterior,s.factions.guard,'raid-exterior-'+q);
                window.R.fixture={site,occupant,friendly,enemy,edge,outside,allWalls,removed,first,latter,pixel,
                    initial:[pixel(first),pixel(latter)]};
                return {district:site.districtId,walls:removed.length,colors:window.R.fixture.initial};
            }
            function report(){
                const {site,occupant,friendly,enemy,edge,outside,first,latter,removed,allWalls,pixel,initial}=window.R.fixture;
                return {hp:boss.hp,camp:site.camp.id,at:[boss.tile.q,boss.tile.r],occupant:occupant.hp,
                    friendly:friendly.hp,enemy:enemy.hp,edge:edge.hp,outside:outside.hp,
                    hits:hits.filter(([id])=>[friendly.id,enemy.id].includes(id)).map(([id,time,lost])=>[id,time,lost]),
                    walls:{removed:allWalls.length-s._palacePartitions.walls.length,expected:removed.length,
                        broken:!isBoardWallBetween(s,first.a,first.b),intact:isBoardWallBetween(s,latter.a,latter.b),
                        initial,now:[pixel(first),pixel(latter)]}};
            }
            window.R={s,find,boss,marcus,starts,hits,raidWindups,at,prepare,report,
                hit:n=>boss.applyDamage(n,{source:'true',attacker:marcus})};
        },phase);
    };
    const settle=async()=>{
        for(let i=0;i<160;i++){
            if(await p.evaluate(()=>!R.s._campaignSequence))return;
            const next=p.locator('.iris-theatre[data-scene="battle"] .next').first();
            if(await next.isVisible())await next.click({timeout:700}).catch(()=>{});
            else await p.waitForTimeout(130);
        }
        throw Error('the regency attack did not release the board');
    };
    await open();
    for(const [i,point] of [[0,[-2,0]],[1,[-1,-4]]]) {
        if(i===1)await p.emulateMedia({reducedMotion:'reduce'});
        const prep=await p.evaluate(point=>R.prepare(...point),point);
        assert.ok(prep.walls>0 && prep.colors.every(v=>v===255),JSON.stringify(prep));
        assert.deepEqual(await p.evaluate(()=>{
            const hp=R.boss.hp;R.hit(5000);const struck=R.boss.hp;R.hit(3000);R.hit(999);
            return [hp,struck,R.boss.hp,R.boss.godMode,R.boss._campaignTargetable];
        }),[600-i*200,400-i*200,400-i*200,true,false],
            'damage loss is capped independently; multipart follow-ups cannot skip the pending reaction');
        await p.waitForFunction(n=>R.starts.length===n,i+1);
        assert.deepEqual(await p.evaluate(()=>[R.fixture.site.camp.id,R.fixture.occupant.hp]),['guard',0],
            'actual city capture and garrison annihilation land together');
        if(i===0 && process.env.IRIS_REGENT_RUPTURE_SHOT){
            await p.waitForTimeout(565);
            await p.screenshot({path:'.tmp-iris/regent-rupture-live.png'});
        }
        await settle();
        const raidTiming=await p.evaluate(()=>({arrival:R.starts.at(-1),charge:R.raidWindups.at(-1),count:R.raidWindups.length,hits:R.report().hits}));
        assert.equal(raidTiming.count,i+1);
        assert.ok(!raidTiming.charge.hidden && raidTiming.charge.at>=raidTiming.arrival.time);
        assert.ok(raidTiming.hits[0][1]>=raidTiming.charge.releaseAt-8);
        const result=await p.evaluate(()=>R.report());
        assert.deepEqual([result.camp,result.at,result.occupant,result.outside],['guard',point,0,200]);
        assert.ok([result.friendly,result.enemy].every(hp=>hp>110 && hp<160),JSON.stringify(result));
        assert.ok(result.edge>result.enemy && result.edge<200,'cross-district ring six is hit with reduced power');
        assert.deepEqual([result.walls.removed,result.walls.broken,result.walls.intact,result.walls.now[0],result.walls.now[1]],
            [result.walls.expected,true,true,0,255]);
        assert.ok(result.hits[1][1]-result.hits[0][1]>=390,'two native distance rings erupt about 0.5 s apart');
        assert.equal(await p.evaluate(()=>R.boss.godMode),false);
    }
    assert.deepEqual(await p.evaluate(()=>R.starts.map(e=>e.part)),[2,1]);
    assert.equal(await p.evaluate(()=>R.at(6,0).camp.id),'guard','the throne is not captured by the player');
    assert.equal(await p.evaluate(()=>R.hit(5000)),true,'Severus can fall away from his original throne');
    await advanceIrisSurrender(p);
    await p.locator('.iris-theatre[data-scene="dawn"]').waitFor();
    assert.equal(await p.evaluate(()=>!R.find('severus')),true);
    // Scene cancellation/fallback: the only red city is occupied by Adrian.
    await open();
    await p.evaluate(async()=>{
        const {Unit}=await window.importMatchModule('/js/Unit.js');
        const {on}=await window.importMatchModule('/js/eventBus.js');
        // Only these two adjacent units can defect. Their common neighbour
        // should receive one, not two, light cracks.
        for(const {unit} of R.s.tiles) {
            if(!unit)continue;
            if(['marcus','agrius'].includes(unit.id))unit._constructionScaffold=true;
            else if(!['severus','adrian','cato'].includes(unit.id))unit.tile.unit=null;
        }
        const red=R.s.factions.crown,purple=R.s.factions.guard;
        const add=(q,r,id,camp)=>{
            const u=new Unit('infantry',camp,R.at(q,r),false,id);
            u.hp=u.displayHp=u.maxHp=200;return u;
        };
        R.regular=[add(-5,2,'regular-mark-a',red),add(-4,2,'regular-mark-b',red),add(-5,3,'regular-overlap',purple)];
        R.regularHits=[];
        on('match:unitHpChanged',e=>{if(e.effect==='regentPillarBurst')R.regularHits.push(e.unit.id);});
        const old=R.s.rng.int.bind(R.s.rng);
        R.s.rng.int=n=>n===2?1:old(n);
        R.hit(5000);
    });
    await settle();
    assert.deepEqual(await p.evaluate(()=>[R.starts.length,R.boss.hp,R.boss.godMode,R.at(-8,0).unit.id]),
        [0,400,false,'adrian']);
    assert.ok(await p.evaluate(()=>R.regular.every(u=>u.camp.id==='guard' && u.hp>=164 && u.hp<179)));
    assert.equal(await p.evaluate(()=>R.regularHits.filter(id=>id==='regular-overlap').length),1);

    // P2 -> P3: the board must remain untouched until the interlude closes.
    await p.emulateMedia({reducedMotion:'no-preference'});
    await open(2);
    const {delayMs,removed,loaded}=await p.evaluate(async()=>{
        const {Unit}=await window.importMatchModule('/js/Unit.js');
        const {on}=await window.importMatchModule('/js/eventBus.js');
        const {hexDistance}=await window.importMatchModule('/rules/hex.js');
        const {palaceWallsInArea}=await window.importMatchModule('/campaign/content/irisBlood/palaceWalls.js');
        const throne=R.at(6,0), area=R.s.tiles.filter(t=>hexDistance(t,throne)<=6);
        const friends=R.s.factions.crown, guard=R.s.factions.guard;
        const fixture=[];
        for (const [i,dist] of [1,2,3,4].entries()) {
            const tile=area.find(t=>!t.unit && hexDistance(t,throne)===dist);
            const unit=new Unit('infantry',i===2?friends:guard,tile,false,'entry-hit-'+i);
            unit.hp=unit.displayHp=unit.maxHp=230;
            if(i===2) {unit._shield=140;unit._shieldTurns=2;}
            fixture.push(unit);
        }
        const outside=R.s.tiles.find(t=>!t.unit && !area.includes(t) && hexDistance(t,throne)===7);
        fixture.push(new Unit('infantry',guard,outside,false,'entry-outside'));
        R.entry={fixture,events:[],windup:[],throne,wallCount:R.s._palacePartitions.walls.length,
            wallChange:palaceWallsInArea(R.s._palacePartitions,area).length,outsideHp:fixture.at(-1).hp};
        on('fx:commanderImpact',e=>{if(e.kind==='regent')R.entry.windup.push({...e,
            hidden:!!R.boss._campaignHidden,atThrone:R.boss.tile===throne,
            theatre:!!document.querySelector('.iris-theatre[data-scene="throne"]')});});
        // The event runs on the strike callback, while the board is still
        // visible. The caster time and delayed theatre are separately tested.
        on('match:unitHpChanged',e=>{
            if(!['regentRupture','regentPillarBurst'].includes(e.effect))return;
            R.entry.events.push({id:e.unitId,kind:e.effect,throne:R.boss.tile===throne,
                theatre:!!document.querySelector('.iris-theatre[data-scene="throne"]'),time:performance.now()});
        });
        const delayMs=410, hit=performance.now();
        R.boss._deferImpactFxUntil=hit+delayMs;R.hit(5000);
        requestAnimationFrame(function waitForTransfer(now){
            if(R.boss._campaignHidden)R.entry.transferStarted=now;
            else if(!R.entry.events.length)requestAnimationFrame(waitForTransfer);
        });
        return {delayMs,removed:R.entry.wallChange,loaded:[R.boss.hp,R.boss._campaignHidden??false]};
    });
    assert.ok(removed>0);
    assert.deepEqual(loaded,[1,false]);
    const interlude=p.locator('.iris-theatre[data-scene="throne"]');
    await interlude.waitFor();
    await p.waitForTimeout(800);
    assert.deepEqual(await p.evaluate(()=>[
        R.entry.events.length,R.entry.windup.length,R.entry.fixture.slice(0,4).map(u=>u.hp),
        R.entry.fixture[2].activeShield,R.entry.wallCount-R.s._palacePartitions.walls.length
    ]),[0,0,[230,230,230,230],140,0],'no hits, shield loss or wall break during the interlude');
    await interlude.locator('.skip').click();
    await p.waitForFunction(()=>R.entry.events.some(e=>e.id==='entry-hit-0'));
    if(process.env.IRIS_REGENT_RUPTURE_SHOT)await p.screenshot({path:'.tmp-iris/regent-phase-three-entry.png'});
    await settle();
    const entry=await p.evaluate(()=>({
        hp:R.entry.fixture.map(u=>u.hp), shield:R.entry.fixture[2].activeShield, events:R.entry.events, windup:R.entry.windup,
        walls:R.entry.wallCount-R.s._palacePartitions.walls.length, before:R.boss._deferImpactFxUntil,
        outsideHp:R.entry.outsideHp, transferStarted:R.entry.transferStarted
    }));
    assert.ok(delayMs>0 && entry.transferStarted>=entry.before && entry.events.length>=3,JSON.stringify(entry));
    assert.equal(entry.windup.length,1);
    const [charge]=entry.windup;
    assert.ok(charge.atThrone && !charge.hidden && !charge.theatre);
    assert.equal(charge.releaseAt-charge.readyAt,130);
    assert.ok(entry.events[0].time>=charge.releaseAt-8);
    for(const event of entry.events)assert.ok(event.throne && !event.theatre && event.time>=entry.before);
    assert.ok(entry.events.find(e=>e.id==='entry-hit-1').time-entry.events.find(e=>e.id==='entry-hit-0').time>=350);
    assert.ok(entry.hp[0]<230 && entry.hp[1]<230 && entry.hp[3]<230);
    assert.equal(entry.hp[2],230,'native shield absorbs the hit instead of a percent subtraction');
    assert.ok(entry.shield>0 && entry.shield<140);
    assert.equal(entry.hp[4],entry.outsideHp);
    assert.equal(entry.walls,removed);
    assert.deepEqual(await p.evaluate(()=>[R.boss.hp,R.boss.tile===R.entry.throne,R.boss.godMode]),[600,true,false]);
    const cast=await p.evaluate(()=>[R.s.tiles.filter(t=>t.unit?._irisRegencyCamp).length,
        R.entry.events.filter(e=>e.kind==='regentPillarBurst').length,R.starts.length]);
    assert.ok(cast[0]>=1&&cast[0]<=2);
    assert.deepEqual(cast.slice(1),[0,0],'phase entry has only its landing shockwave, no threshold or duplicate splash');
    assert.deepEqual(errors,[]);
    console.log('✓ P3 landing and breakpoints, fixed-power armor/shields, delayed impact cue, 500ms rings, wall render+path update, full-motion + quiet, off-throne victory and no-site fallback');
} finally {await engine?.close();await vite?.close();}
