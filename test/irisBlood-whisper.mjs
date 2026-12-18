// Real turn/rules regression for native morale stacking, expiry and the first phase break.
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { launchBrowser } from './lib/helpers.mjs';

const external=process.env.BOH_RESULT_TEST_URL;
const vite=external ? null : await createServer({cacheDir:'.tmp-iris/vite-whisper',server:{port:0,host:'127.0.0.1',hmr:false},logLevel:'error'});
await vite?.listen();
let browser;
try {
    browser=await launchBrowser();
    const page=await browser.newPage({reducedMotion:'reduce'});
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(new URL('/iris-blood?stage=iris-16',external || vite.resolvedUrls.local[0]).href,{waitUntil:'domcontentloaded'});
    await page.locator('.iris-theatre[data-scene="palace"] .skip').click();
    const next=()=>page.locator('.iris-theatre[data-scene="battle"] .next').click();
    for(let i=0;i<3;i++)await next();
    await page.waitForFunction(()=>!document.querySelector('.iris-sequence-lock'));
    await page.evaluate(async()=>{
        // A long-running Vite preview may hydrate modules with a timestamp query.
        // Import the loaded URL so probes see the active game, not a fresh singleton.
        window.whisperImport=path=>import(performance.getEntriesByType('resource')
            .findLast(({name})=>new URL(name).pathname===path)?.name || path);
        const {gameState:s}=await whisperImport('/js/state.js');
        const {endTurn,getMovableTiles,getAttackableTiles}=await whisperImport('/js/gameLogic.js');
        const {getBaseMorale}=await whisperImport('/rules/morale.js');
        const {selectTargets}=await whisperImport('/campaign/content/irisBlood/palaceRules.js');
        const {createRng}=await whisperImport('/core/rng.js');
        const {on}=await whisperImport('/js/eventBus.js');
        const find=id=>s.tiles.find(t=>t.unit?.id===id)?.unit;
        const unit=find('crown-north-gun'),boss=find('severus');
        unit._shield=unit._shieldMax=200;
        unit._shieldTurns=999;
        window.whisperProbe={s,unit,boss,find,end:()=>{void endTurn({skipConfirmation:true});},casts:[], hits:[], windups:[], timing:[],
            thunder:[],whisperDamage:[],

            check:()=>({base:getBaseMorale(unit),visible:unit.morale,penalty:unit.moralePenaltyUntil,
                whisper:!!unit._irisWhisperUntil,act:unit.canAct,mp:unit.remainingMP,
                moves:getMovableTiles(unit).length,attacks:getAttackableTiles(unit).length,
                timed:unit.getTimedEffects(s).map(e=>e.label)})};
        const play=Howl.prototype.play;
        Howl.prototype.play=function(...args) {
            if (typeof this._src==='string' && this._src.endsWith('/lightning.mp3')) whisperProbe.thunder.push(performance.now());
            return play.apply(this,args);
        };
        on('fx:commanderImpact',e=>{
            if(e.kind==='regent')whisperProbe.windups.push({...e,phase:boss._regentPhase,hidden:!!boss._campaignHidden});
        });
        on('match:unitHpChanged',({unit,oldHp,newHp,source,effect,sourceUnit})=>{
            if(effect==='regentWhisper')whisperProbe.whisperDamage.push({id:unit.id,source,time:performance.now(),cast:whisperProbe.windups.length});
            if(effect?.startsWith('regent'))whisperProbe.timing.push({effect,time:performance.now(),charge:whisperProbe.windups.at(-1)});
            if(effect?.startsWith('regent')) whisperProbe.hits.push(
                [unit.id,oldHp-newHp,effect,sourceUnit?.id]);
        });
        const shouldHit=[true,false,true,false,false];
        on('turn:started',({camp,campKey})=>{
            if(campKey==='petra'||campKey==='guard') {
                for(const {unit:u} of s.tiles) if(u?.camp===camp) u.canAct=false;
            }
            if(campKey!=='guard'||boss._regentPhase!==1)return;
            const wanted=shouldHit[whisperProbe.casts.length];
            for(let seed=1;seed<=128;seed++) {
                const draw=selectTargets({...s,rng:createRng(seed)},boss);
                if(draw.includes(unit)!==wanted)continue;
                s.rng.setState(seed);
                whisperProbe.casts.push(draw.map(u=>u.id));
                return;
            }
            throw Error('No seed for whisper turn '+whisperProbe.casts.length);
        });
    });
    const d=[];
    for(let i=0;i<5;i++) {
        await page.evaluate(()=>whisperProbe.end());
        if(!i) {await next();await next();}
        await page.waitForFunction(n=>{
            const {s}=whisperProbe;
            return s.turnCounter===n*s.turnOrder.length && !s._campaignSequence;
        },i+1);
        d.push(await page.evaluate(()=>whisperProbe.check()));
    }
    assert.deepEqual(d.map(s=>[s.base,s.whisper]),[[1,true],[1,true],[0,false],[0,false],[2,false]]);
    assert.equal(d[0].penalty,d[1].penalty,'a missed cast must not extend the original debuff');
    assert.ok(d[0].moves>0 && d[0].timed.includes('士气下降'));
    assert.deepEqual([d[2].act,d[2].moves,d[2].attacks,d[2].timed.includes('混乱')],[false,0,0,true]);
    assert.deepEqual(await page.evaluate(()=>whisperProbe.casts.map(ids=>[new Set(ids).size,ids.includes(whisperProbe.unit.id)])),
        [[3,true],[3,false],[3,true],[3,false],[3,false]]);

    const whisper=await page.evaluate(()=>({hits:whisperProbe.hits.filter(([id])=>id===whisperProbe.unit.id),
        expected:Math.round(whisperProbe.unit.maxHp*.1)}));
    assert.deepEqual(whisper.hits,Array.from({length:2},()=>[
        'crown-north-gun',whisper.expected,'regentWhisper','severus']));
    const magic=await page.evaluate(()=>{
        const {s,unit,thunder,whisperDamage}=whisperProbe;
        return {shield:unit._shield,thunder,damage:whisperDamage,
            defense:(s._pendingFloatTexts||[]).filter(f=>f.q===unit.tile.q && f.r===unit.tile.r
                && (f.tone==='statReduced'||f.tone==='auraGain')).map(f=>f.text),
            typed:(s._pendingFloatTexts||[])
            .filter(f=>f.damageType==='magic' && f.q===unit.tile.q && f.r===unit.tile.r)
            .map(f=>[f.value,f.isCrit||false])};
    });
    assert.equal(magic.shield,200,'P1 magic bypasses the ordinary shield');
    assert.equal(magic.thunder.length,5,'one original lightning sound per P1 cast, not per target');
    for(const cue of magic.thunder)
        assert.ok(magic.damage.some(hit=>hit.source==='true'&&Math.abs(hit.time-cue)<22),'thunder belongs to the damage frame');
    assert.deepEqual(magic.typed,[[whisper.expected,false],[whisper.expected,false]]);
    assert.deepEqual(magic.defense,['防御降低'],'only the actual Whisper-specific defense loss is announced');

    // A real flank remains when the spell is cleared; remove those troops
    // during the cut and the later board refresh clears only that new penalty.
    await page.evaluate(async()=>{
        const {s,unit,boss,find}=whisperProbe;
        const {Unit}=await whisperImport('/js/Unit.js');
        const {q,r}=unit.tile;
        whisperProbe.flank=[-1,1].map(d=>{
            const at=s.tileMap.get((q+d)+','+r);
            if(!at || at.unit)throw Error('Expected empty flank');
            return new Unit('infantry',s.factions.guard,at,false,'whisper-flank-'+d);
        });
        unit.morale=0;unit.moralePenaltyUntil=50;unit.canAct=false;unit.remainingMP=1;
        boss.applyDamage(2000,{source:'true',attacker:find('marcus')});
    });
    const scene=page.locator('.iris-theatre[data-scene="throne"]');
    await scene.waitFor();
    const during=await page.evaluate(()=>whisperProbe.check());
    assert.deepEqual([during.base,during.visible,during.penalty,during.act,during.mp],[2,1,0,false,1]);
    const edict=await page.evaluate(async()=>{
        const {s,flank,boss,find}=whisperProbe;
        const {Unit}=await whisperImport('/js/Unit.js');
        const {hexDistance}=await whisperImport('/rules/hex.js');
        const {edictSplashTiles,relocate}=await whisperImport('/campaign/content/irisBlood/palaceRules.js');
        for(const u of flank)u.tile.unit=null;
        const center=s.tiles.find(t=>!t.unit&&!t.isCity&&t.q<=0&&edictSplashTiles(s,t).filter(n=>!n.unit&&!n.isCity).length>=3
            && s.tiles.some(n=>!n.unit&&!n.isCity&&hexDistance(t,n)===2));
        if(!center)throw Error('No empty area for Edict fixture');
        const marcus=find('marcus');
        relocate(s,marcus,center);
        boss._irisPreviousLock='agrius';
        const neighbors=edictSplashTiles(s,center).filter(n=>!n.unit&&!n.isCity);
        const outside=s.tiles.find(t=>!t.unit&&!t.isCity&&hexDistance(center,t)===2);
        const spawn=(tile,camp,id)=>tile.unit=new Unit('infantry',camp,tile,false,id);
        const units=[marcus,spawn(neighbors[0],s.factions.crown,'edict-crown'),
            spawn(neighbors[1],s.factions.petra,'edict-petra'),
            spawn(neighbors[2],s.factions.guard,'edict-guard'),spawn(outside,s.factions.crown,'edict-outside')];
        return units.map((u,i)=>[u.id,Math.round(u.maxHp*(i===0?.2:.1))]);
    });
    await scene.locator('.skip').click();
    await next();await next();
    await page.waitForFunction(()=>!document.querySelector('.iris-sequence-lock'));
    const after=await page.evaluate(()=>whisperProbe.check());
    assert.deepEqual([after.base,after.visible,after.penalty,after.act,after.mp],[2,2,0,false,1]);
    const impact=await page.evaluate(ids=>{
        const {s,find,hits}=whisperProbe;
        return {hits:hits.filter(([, ,effect])=>effect.startsWith('regentEdict')),
            locks:ids.map(id=>Boolean(find(id)?._irisLock)),
            labels:ids.map(id=>{
                const {q,r}=find(id).tile;
                return (s._pendingFloatTexts||[]).filter(f=>f.q===q && f.r===r && f.tone==='imprison')
                    .map(f=>[f.text,f.kind]);
            })};
    },edict.map(([id])=>id));
    const timing=await page.evaluate(()=>({windups:whisperProbe.windups,timing:whisperProbe.timing}));
    assert.equal(timing.windups.filter(e=>e.phase===1).length,5);
    assert.equal(timing.windups.filter(e=>e.phase===2).length,1);
    for(const {effect,time,charge} of timing.timing){
        assert.ok(charge && !charge.hidden && time>=charge.releaseAt-8,effect);
        assert.equal(charge.releaseAt-charge.readyAt,130);
        assert.equal(charge.phase,effect==='regentWhisper'?1:2);
    }
    const fixtureHits=impact.hits.filter(([id])=>edict.some(([candidate])=>candidate===id));
    assert.deepEqual(fixtureHits.map(row=>row[0]).sort(),edict.slice(0,3).map(([id])=>id).sort());
    for(const [i,[id,hp]] of edict.slice(0,3).entries()) assert.deepEqual(
        fixtureHits.find(row=>row[0]===id),[id,hp,i===0?'regentEdict':'regentEdictSplash','severus']);
    assert.deepEqual(impact.locks,[true,false,false,false,false]);
    assert.deepEqual(impact.labels,[[['禁锢','status']],[],[],[],[]],
        'only the center target announces the applied lock through the shared result queue');

    const beforeFallback=await page.evaluate(async()=>{
        const {s,boss,find}=whisperProbe;
        const {selectTargets}=await whisperImport('/campaign/content/irisBlood/palaceRules.js');
        const {bindGeneral,clearPalaceLock}=await whisperImport('/campaign/content/irisBlood/royal.js');
        const choose=()=>selectTargets(s,boss).map(u=>u.id);
        const [adrian,agrius,marcus]=['adrian','agrius','marcus'].map(find);
        const normal=choose();
        bindGeneral(agrius,3);
        const fallback=choose();
        bindGeneral(adrian,3);
        const duringLock=choose();
        clearPalaceLock(adrian);
        clearPalaceLock(agrius);
        const afterCleanse=choose();
        bindGeneral(agrius,3);
        if(!marcus._irisLock) throw Error('The first cast must still hold Marcus');
        return {normal,fallback,duringLock,afterCleanse,expected:Math.round(adrian.maxHp*.2)};
    });
    assert.deepEqual([beforeFallback.normal,beforeFallback.fallback,beforeFallback.duringLock,beforeFallback.afterCleanse],
        [['agrius'],['adrian'],[],['agrius']]);
    await page.evaluate(()=>whisperProbe.end());
    try {
        await page.waitForFunction(()=>whisperProbe.hits.some(([id,,effect])=>id==='adrian' && effect==='regentEdict'));
    } catch(error) {
        const diagnostic=await page.evaluate(()=>({round:whisperProbe.s.turnCounter,camp:whisperProbe.s.currentCamp.id,
            gameOver:whisperProbe.s.gameOver, sequence:whisperProbe.s._campaignSequence,
            dialogue:document.querySelector('.iris-theatre')?.innerText,
            locks:['adrian','marcus','agrius'].map(id=>[id,whisperProbe.find(id)?._irisLock]),
            recent:whisperProbe.hits.slice(-6)}));
        throw Error(JSON.stringify(diagnostic),{cause:error});
    }
    const punished=await page.evaluate(()=>{
        const {s,find,hits}=whisperProbe, king=find('adrian');
        const {q,r}=king.tile;
        return {lock:king._irisLock, hit:hits.find(([id,,effect])=>id==='adrian' && effect==='regentEdict'),
            tooltip:king._campaignEffects.find(e=>e.id==='palace-edict')?.desc,
            labels:(s._pendingFloatTexts||[]).filter(f=>f.q===q && f.r===r && f.tone==='imprison').map(f=>f.text)};
    });
    assert.equal(punished.lock,3);
    assert.deepEqual(punished.labels,['禁锢']);
    assert.deepEqual(punished.hit,['adrian',beforeFallback.expected,'regentEdict','severus']);
    assert.equal(punished.tooltip,'受到塞维鲁的【紫电镇殿之律】压制，无法移动');
    console.log('Edict fallback: live Guard turn can strike and lock Adrian once; cleansing restores standard priority');
    assert.deepEqual(errors,[]);
    console.log('✓ live P1: random 3, morale stacks across a miss while active, expires normally; phase break clears it but keeps genuine flank and spent action');
    console.log('Edict: center damage and lock, adjacent Crown/Petra damage only; Guard and distance-two units unharmed');
} finally {
    await browser?.close();
    await vite?.close();
}
