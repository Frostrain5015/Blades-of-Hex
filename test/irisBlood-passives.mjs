// Independent browser contexts, real trial loadouts and both campaign stages.
// A medal's rule is permanent; the effects it triggers remain transient.
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { launchBrowser, skipGriffinPrologue } from './lib/helpers.mjs';
import { medals } from '../campaign/irisMedalData.js';
import { IRIS_BLOOD_STORAGE_KEY } from '../campaign/content/irisBlood/chronicle.js';

const vite = await createServer({ mode:'iris14-review', cacheDir:'.tmp-iris/vite-passives',
    server:{port:0,host:'127.0.0.1',hmr:false}, logLevel:'error' });
const errors = [];
let browser;
try {
    await vite.listen();
    browser = await launchBrowser();
    const runs = [[16,[1,14]],[16,[5,10]],[14,[17,18]],[16,[19,20]]];
    assert.deepEqual(runs.flatMap(([,ids])=>ids).sort((a,b)=>a-b),medals.map(m=>m.id));
    for (const [stage, ids] of runs) {
        const phone = stage === 14;
        const p = await browser.newPage({ reducedMotion:'reduce',
            ...(phone ? {viewport:{width:844,height:390},isMobile:true,hasTouch:true}
                      : {viewport:{width:1440,height:900}}) });
        p.setDefaultTimeout(10000);
        p.on('pageerror',error=>errors.push(error.message));
        await p.addInitScript(({key,ids})=>sessionStorage.setItem(key,JSON.stringify(ids)), {
            key:IRIS_BLOOD_STORAGE_KEY+'.trial.iris-'+stage, ids });
        await p.goto(vite.resolvedUrls.local[0]+'iris-blood?stage=iris-'+stage);
        if(stage===14) await skipGriffinPrologue(p);
        else {
            await p.locator('.iris-theatre .skip').click();
            for(let i=0;i<3;i++) await p.locator('.iris-theatre .next').click();
        }
        await p.evaluate(async()=>{
            const {gameState:s}=await import('/js/state.js');
            const {showSelectionHudForTile}=await import('/js/input.js');
            const {buildUnitEffectItems}=await import('/js/effectItems.js');
            const {getUnitStatusIcons}=await import('/js/unitStatusIcons.js');
            const find=id=>s.tiles.find(tile=>tile.unit?.id===id)?.unit;
            window.passiveTest={s,find,select(id) {
                const unit=find(id);
                showSelectionHudForTile(unit.tile);
                return {
                    labels:buildUnitEffectItems(unit,s).map(e=>e.label),
                    glyphs:getUnitStatusIcons(unit,s,0).map(icon=>icon.glyph),
                    hp:unit.maxHp
                };
            }};
        });
        await p.waitForFunction(()=>!passiveTest.s._campaignSequence&&!passiveTest.s._campaignInputLock);
        assert.deepEqual(await p.evaluate(()=>passiveTest.s._irisMedals),ids);
        const select=id=>p.evaluate(id=>passiveTest.select(id),id);
        const buttons=p.locator('#canvasPassiveButtons [data-ability-key^="iris-medal:"]');
        const effects=p.locator('#selectionEffectButtons');
        const marcus=await select('marcus');
        assert.equal(await buttons.count(),2);
        for(const [slot,id] of ids.entries()) {
            const button=buttons.nth(slot);
            const medal=medals.find(m=>m.id===id);
            assert.ok((await button.getAttribute('aria-label')).includes(medal.name+'：'+medal.effect));
            assert.ok(await button.locator('use[href="#award-'+id+'"]').evaluate(use=>use.getBBox().width>0));
            assert.ok(!marcus.labels.includes(medal.name));
            assert.equal(await effects.locator('[aria-label^="'+medal.name+'"]').count(),0);
            if (phone) await button.tap(); else await button.click();
            await p.locator('#boardDetailPopover.visible').waitFor();
            assert.equal(await p.locator('#boardDetailTitle').textContent(),medal.name);
            assert.equal(await p.locator('#boardDetailDesc').textContent(),medal.effect);
            await p.locator('#boardDetailClose').click();
        }
        if(ids.includes(1)) {
            assert.equal(marcus.hp,244);
            assert.ok(marcus.glyphs.includes('👑') && !marcus.glyphs.includes('✨'));
            const readDefense=async()=>Number((await p.locator('#selectionHudStats').textContent()).match(/🛡 (-?\d+)%/)[1]);
            const originalDefense=await readDefense();
            const cast=await p.evaluate(()=>{
                const {s,find}=passiveTest;
                find('marcus').canAct=false;
                return s._royalOrder(find('adrian'),find('marcus'));
            });
            assert.ok(cast);
            await p.waitForFunction(()=>!passiveTest.s._campaignSequence&&!passiveTest.s._campaignInputLock);
            const blessed=await select('marcus');
            assert.ok(blessed.glyphs.includes('👑')&&blessed.glyphs.includes('⚜️'));
            assert.ok(blessed.labels.includes('鸢尾花的加护')&&blessed.labels.includes('鸢尾血脉'));
            assert.equal(await readDefense(),originalDefense+30);
            await effects.locator('[aria-label^="鸢尾花的加护"]').click();
            assert.equal(await p.locator('#boardDetailDesc').textContent(),'攻击力和防御力各提高30%');
            await p.locator('#boardDetailClose').click();
            await p.locator('#canvasPassiveButtons [data-ability-key="faction:aurelia:oath"]').click();
            assert.match(await p.locator('#boardDetailDesc').textContent(),/攻击力和防御力各提高30%/);
            assert.match(await p.locator('#boardDetailDesc').textContent(),/每场战斗最多触发2次，每位将领最多获救1次/);
            await p.locator('#boardDetailClose').click();
            assert.match(await buttons.nth(1).getAttribute('aria-label'),/本回合已触发/);
            await select('cato');
            assert.equal(await buttons.count(),0);
        }
        if(ids.includes(17)||ids.includes(19)) {
            assert.match(await buttons.first().getAttribute('aria-label'),/不适用/);
            await select(ids.includes(17)?'crown-river-cruiser':'crown-north-gun');
            assert.ok(await buttons.first().evaluate(button=>button.classList.contains('is-active')));
        }
        await select(stage===14?'varo':'severus');
        assert.equal(await buttons.count(),0);
        await p.close();
    }
    assert.deepEqual(errors,[]);
    console.log('Iris passives: 8 original medals, touch/pointer detail, ally/enemy isolation, transient lily & royal crown passed.');
} finally {
    await browser?.close();
    await vite.close();
}
