import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { launchBrowser, skipGriffinPrologue } from './lib/helpers.mjs';
import { bossRefillProgress } from '../campaign/content/irisBlood/bossRefill.js';

assert.deepEqual([0,.5,1].map(bossRefillProgress),[0,.5,1]);
const stepSize=(a,b)=>bossRefillProgress(b)-bossRefillProgress(a);
assert.ok(stepSize(0,.2)<stepSize(.4,.6) && stepSize(.8,1)<stepSize(.4,.6));

const base=process.env.BOH_RESULT_TEST_URL;
const vite=base ? null : await createServer({mode:'iris14-review',cacheDir:'.tmp-iris/vite-boss-hud',
    server:{port:0,host:'127.0.0.1',hmr:false},logLevel:'error'});
await vite?.listen();
let browser;
try {
    browser=await launchBrowser();
    const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
    await page.addInitScript(()=>{
        performance.setResourceTimingBufferSize(4096);
        window.importMatchModule=path=>import(performance.getEntriesByType('resource')
            .findLast(entry=>new URL(entry.name).pathname===path)?.name||path);
    });
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    page.setDefaultTimeout(20000);
    const entry=stage=>new URL('/iris-blood?stage='+stage,base||vite.resolvedUrls.local[0]).href;
    const griffin=page.locator('#campaignInfoBar > #griffinShieldHud');
    const varo=page.locator('#campaignInfoBar > #griffinBossHud');
    const regent=page.locator('#campaignInfoBar > #regentHud');
    const meter=(view)=>view.locator('.regent-track');
    const dots=(view)=>view.locator('.regent-life-dot');
    const ready=()=>page.waitForFunction(()=>!window.hudState?._campaignInputLock&&!window.hudState?._campaignSequence);
    const step=()=>page.locator('.iris-theatre[data-scene="battle"] .next').click();
    const skip=()=>page.locator('.iris-theatre .skip').click();
    const skipInterlude=()=>page.locator('.iris-theatre[data-scene="throne"] .skip').click();
    const watchRefill=(id,selector)=>page.evaluate(({id,selector})=>{
        const boss=hudState.tiles.find(t=>t.unit?.id===id).unit;
        const track=document.querySelector(selector+' .regent-track');
        const frames=[];
        const watch=new MutationObserver(()=>{
            const hud=Number(track.style.getPropertyValue('--remaining'));
            if(hud>0 && (hud<1 || frames.length) && frames.at(-1)?.hud!==hud) {
                frames.push({hud,board:boss.displayHp/boss.maxHp,time:performance.now(),
                    heal:hudState.healTexts?.length||0,locked:!!hudState._campaignInputLock});
            }
        });
        watch.observe(track,{attributes:true,attributeFilter:['style']});
        window.refillSamples=()=>{watch.disconnect();return frames;};
    },{id,selector});
    async function verifyRefill(minMs) {
        const frames=await page.evaluate(()=>refillSamples());
        assert.ok(frames.length>=5,JSON.stringify(frames));
        assert.ok(frames.at(-1).time-frames[0].time>=minMs,JSON.stringify(frames));
        assert.equal(frames.at(-1).hud,1);
        assert.ok(frames.every((f,i)=>Math.abs(f.hud-f.board)<1e-9 &&
            !f.heal && (f.locked || f.hud===1) && (i===0||f.hud>frames[i-1].hud)),JSON.stringify(frames));
    }
    async function life(view,lamps) {
        await view.waitFor({state:'attached'});
        const selector='#'+await view.getAttribute('id');
        await page.waitForFunction(({selector,lamps})=>[...document.querySelectorAll(selector+' .regent-life-dot')]
            .map(el=>el.dataset.lit).join('|')===lamps.join('|'),{selector,lamps:lamps.map(String)});
        assert.deepEqual(await dots(view).evaluateAll(nodes=>nodes.map(node=>node.dataset.lit==='true')),lamps);
        const rail=view.locator('.regent-lives');
        assert.equal(await rail.getAttribute('aria-label'),'剩余额外命数：'+lamps.filter(Boolean).length+' / '+lamps.length);
        assert.equal(await rail.locator('[title]').count(),0,'not hidden behind hover');
    }
    async function fit(view,width) {
        await page.setViewportSize({width,height:width>1000?900:340});
        await page.evaluate(()=>new Promise(requestAnimationFrame));
        const layout=await view.evaluate(el=>{
            const bounds=(part)=>el.querySelector(part).getBoundingClientRect();
            const rail=bounds('.regent-lives'), track=bounds('.regent-track');
            const value=bounds('.regent-value'), percent=bounds('.regent-percent');
            const hp=el.querySelector('.regent-track');
            const lit=el.querySelector('.regent-life-dot[data-lit="true"]');
            return rail.width>=10&&rail.right+2<track.left
                &&value.right+2<percent.left&&percent.right<track.right&&rail.height<track.height
                &&getComputedStyle(hp,'::before').content==='none'&&getComputedStyle(hp,'::after').content==='none'
                &&(!lit||getComputedStyle(lit,'::after').backgroundImage.startsWith('radial-gradient'));
        });
        assert.ok(layout,'reserve lamps, total HP and percentage fit at '+width+'px');
    }

    await page.goto(entry('iris-14'),{waitUntil:'domcontentloaded'});
    await skipGriffinPrologue(page);
    await page.evaluate(async()=>{
        const {gameState:s}=await window.importMatchModule('/js/state.js');
        const {withCampaignCombatAction,damageCampaignStructure}=await window.importMatchModule('/rules/campaignCombat.js');
        const {updateDistrictColor}=await window.importMatchModule('/js/gameLogic.js');
        const {emit}=await window.importMatchModule('/js/eventBus.js');
        window.hudState=s;
        const gate=s._griffinGate, crown=s.factions.crown;
        window.griffinHudProbe={
            hitTower:i=>withCampaignCombatAction(s,{type:'hud-regression'},()=>
                damageCampaignStructure(s,gate.towers[i].tile,999,{kind:'attack'})),
            hitVaro:()=>gate.boss.applyDamage(gate.boss.hp+gate.boss.activeShield+5,{source:'true'}),
            capture:()=>updateDistrictColor(gate.sites.outwork,crown),
            round:()=>{
                emit('turn:ended',{camp:crown,campKey:crown.id,turnCounter:s.turnCounter});
                emit('turn:started',{camp:crown,campKey:crown.id,turnCounter:s.turnCounter});
            }
        };
    });
    await ready();
    assert.equal(await griffin.count(),1);
    await page.evaluate(()=>griffinHudProbe.hitTower(0));
    assert.equal(await griffin.count(),1,'a single surviving tower keeps both tower cards mounted');
    assert.deepEqual(await page.evaluate(()=>{
        griffinHudProbe.hitTower(1);
        const stage=hudState._griffinGate;
        return [stage.outerBroken,stage.varoRetreated,!!document.querySelector('#griffinBossHud')];
    }),[false,false,true],'both towers empty switches the real DOM synchronously in the outer phase');
    await life(varo,[true]);
    await fit(varo,1440);
    await fit(varo,540);
    await fit(varo,1440);
    for(let i=0;i<4;i++)await step();
    await ready();
    await page.emulateMedia({reducedMotion:'no-preference'});
    await watchRefill('varo','#griffinBossHud');
    await page.evaluate(()=>griffinHudProbe.hitVaro());
    await page.waitForFunction(()=>hudState._griffinGate.varoRetreated);
    await life(varo,[false]);
    await ready();
    assert.equal(await meter(varo).getAttribute('aria-valuenow'),await meter(varo).getAttribute('aria-valuemax'),
        'Varo actually refills after spending his only reserve');
    await verifyRefill(950);
    await page.emulateMedia({reducedMotion:'reduce'});
    if(!process.argv.includes('--refill-only')) {
        await page.evaluate(()=>griffinHudProbe.capture());
        for(let i=0;i<4;i++)await step();
        await ready();
        await page.evaluate(()=>griffinHudProbe.round());
        await page.locator('.iris-theatre[data-cut="varo-reprisal"] .next').click();
        await ready();
        assert.equal(await griffin.count(),1,'restored towers replace the boss panel');
        await page.evaluate(()=>griffinHudProbe.hitTower(0));
        assert.equal(await griffin.count(),1);
        assert.deepEqual(await page.evaluate(()=>{
            griffinHudProbe.hitTower(1);
            return [hudState._griffinGate.outerBroken,!!document.querySelector('#griffinBossHud')];
        }),[true,true],'both towers empty switches the real DOM synchronously in the inner phase');
        await life(varo,[false]);
    }

    await page.goto(entry('iris-16'),{waitUntil:'domcontentloaded'});
    await life(regent,[true,true]);
    await page.evaluate(async()=>{
        const {gameState:s}=await window.importMatchModule('/js/state.js');
        window.hudState=s;
        window.hitRegent=()=>s.tiles.find(t=>t.unit?.id==='severus').unit.applyDamage(2000,{source:'true'});
    });
    await life(regent,[true,true]);
    await skip();
    for(let i=0;i<3;i++)await step();
    await ready();
    await fit(regent,1440);
    await fit(regent,540);
    await fit(regent,1440);
    await watchRefill('severus','#regentHud');
    await page.evaluate(()=>hitRegent());
    await life(regent,[false,true]);
    assert.equal(await meter(regent).getAttribute('aria-valuenow'),'0');
    await skipInterlude();
    await step();await step();
    await ready();
    assert.equal(await meter(regent).getAttribute('aria-valuenow'),'500');
    await verifyRefill(300);
    await watchRefill('severus','#regentHud');
    await page.evaluate(()=>hitRegent());
    await life(regent,[false,false]);
    assert.equal(await meter(regent).getAttribute('aria-valuenow'),'0');
    await skipInterlude();
    await page.waitForFunction(()=>document.querySelector('#regentHud .regent-track')?.getAttribute('aria-valuenow')==='600');
    await life(regent,[false,false]);
    await verifyRefill(300);
    await fit(regent,540);
    assert.deepEqual(errors,[]);
    console.log('✓ Stage 14 both wards and reserve spent; Stage 16 extra lives 2→1→0; narrow/desktop HUD fits');
} finally {
    await browser?.close();
    await vite?.close();
}
