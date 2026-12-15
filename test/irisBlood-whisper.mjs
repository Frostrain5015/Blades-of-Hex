// Real turn/rules regression for native morale stacking, expiry and the first phase break.
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { launchBrowser } from './lib/helpers.mjs';

const vite=await createServer({cacheDir:'.tmp-iris/vite-whisper',server:{port:0,host:'127.0.0.1',hmr:false},logLevel:'error'});
await vite.listen();
let browser;
try {
    browser=await launchBrowser();
    const page=await browser.newPage({reducedMotion:'reduce'});
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(vite.resolvedUrls.local[0]+'iris-blood?stage=iris-16',{waitUntil:'domcontentloaded'});
    await page.locator('.iris-theatre[data-scene="palace"] .skip').click();
    const next=()=>page.locator('.iris-theatre[data-scene="battle"] .next').click();
    for(let i=0;i<3;i++)await next();
    await page.waitForFunction(()=>!document.querySelector('.iris-sequence-lock'));
    await page.evaluate(async()=>{
        const {gameState:s}=await import('/js/state.js');
        const {endTurn,getMovableTiles,getAttackableTiles}=await import('/js/gameLogic.js');
        const {getBaseMorale}=await import('/rules/morale.js');
        const {selectTargets}=await import('/campaign/content/irisBlood/palaceRules.js');
        const {createRng}=await import('/core/rng.js');
        const {on}=await import('/js/eventBus.js');
        const find=id=>s.tiles.find(t=>t.unit?.id===id)?.unit;
        const unit=find('crown-north-gun'),boss=find('severus');
        window.whisperProbe={s,unit,boss,find,end:()=>{void endTurn({skipConfirmation:true});},casts:[],
            check:()=>({base:getBaseMorale(unit),visible:unit.morale,penalty:unit.moralePenaltyUntil,
                whisper:!!unit._irisWhisperUntil,act:unit.canAct,mp:unit.remainingMP,
                moves:getMovableTiles(unit).length,attacks:getAttackableTiles(unit).length,
                timed:unit.getTimedEffects(s).map(e=>e.label)})};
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

    // A real flank remains when the spell is cleared; remove those troops
    // during the cut and the later board refresh clears only that new penalty.
    await page.evaluate(async()=>{
        const {s,unit,boss,find}=whisperProbe;
        const {Unit}=await import('/js/Unit.js');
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
    await page.evaluate(()=>{for(const u of whisperProbe.flank)u.tile.unit=null;});
    await scene.locator('.skip').click();
    await next();await next();
    await page.waitForFunction(()=>!document.querySelector('.iris-sequence-lock'));
    const after=await page.evaluate(()=>whisperProbe.check());
    assert.deepEqual([after.base,after.visible,after.penalty,after.act,after.mp],[2,2,0,false,1]);
    assert.deepEqual(errors,[]);
    console.log('✓ live P1: random 3, morale stacks across a miss while active, expires normally; phase break clears it but keeps genuine flank and spent action');
} finally {
    await browser?.close();
    await vite.close();
}
