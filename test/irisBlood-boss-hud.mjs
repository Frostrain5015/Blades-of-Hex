import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { launchBrowser, skipGriffinPrologue } from './lib/helpers.mjs';

const vite=await createServer({mode:'iris14-review',cacheDir:'.tmp-iris/vite-boss-hud',
    server:{port:0,host:'127.0.0.1',hmr:false},logLevel:'error'});
await vite.listen();
let browser;
try {
    browser=await launchBrowser();
    const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    page.setDefaultTimeout(20000);
    const entry=stage=>vite.resolvedUrls.local[0]+'iris-blood?stage='+stage;
    const griffin=page.locator('#campaignInfoBar > #griffinShieldHud');
    const varo=page.locator('#campaignInfoBar > #griffinBossHud');
    const regent=page.locator('#campaignInfoBar > #regentHud');
    const meter=(view)=>view.getByRole('meter');
    const dots=(view)=>view.locator('.regent-life-dot');
    const ready=()=>page.waitForFunction(()=>!window.hudState?._campaignInputLock&&!window.hudState?._campaignSequence);
    const step=()=>page.locator('.iris-theatre[data-scene="battle"] .next').click();
    const skip=()=>page.locator('.iris-theatre .skip').click();
    const skipInterlude=()=>page.locator('.iris-theatre[data-scene="throne"] .skip').click();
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
            return rail.width>=10&&rail.left>track.left&&rail.right+2<value.left
                &&value.right+2<percent.left&&percent.right<track.right&&rail.height<track.height;
        });
        assert.ok(layout,'reserve lamps, total HP and percentage fit at '+width+'px');
    }

    await page.goto(entry('iris-14'));
    await skipGriffinPrologue(page);
    await page.evaluate(async()=>{
        const {gameState:s}=await import('/js/state.js');
        const {withCampaignCombatAction,damageCampaignStructure}=await import('/rules/campaignCombat.js');
        const {updateDistrictColor}=await import('/js/gameLogic.js');
        const {emit}=await import('/js/eventBus.js');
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
    await page.evaluate(()=>griffinHudProbe.hitVaro());
    await page.waitForFunction(()=>hudState._griffinGate.varoRetreated);
    await life(varo,[false]);
    await ready();
    assert.equal(await meter(varo).getAttribute('aria-valuenow'),await meter(varo).getAttribute('aria-valuemax'),
        'Varo actually refills after spending his only reserve');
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

    await page.goto(entry('iris-16'));
    await page.evaluate(async()=>{
        const {gameState:s}=await import('/js/state.js');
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
    await page.evaluate(()=>hitRegent());
    await life(regent,[false,true]);
    assert.equal(await meter(regent).getAttribute('aria-valuenow'),'0');
    await skipInterlude();
    await step();await step();
    await ready();
    assert.equal(await meter(regent).getAttribute('aria-valuenow'),'500');
    await page.evaluate(()=>hitRegent());
    await life(regent,[false,false]);
    assert.equal(await meter(regent).getAttribute('aria-valuenow'),'0');
    await skipInterlude();
    await page.waitForFunction(()=>document.querySelector('#regentHud .regent-track')?.getAttribute('aria-valuenow')==='600');
    await life(regent,[false,false]);
    await fit(regent,540);
    assert.deepEqual(errors,[]);
    console.log('✓ Stage 14 both wards and reserve spent; Stage 16 extra lives 2→1→0; narrow/desktop HUD fits');
} finally {
    await browser?.close();
    await vite.close();
}
