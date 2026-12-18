import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { launchBrowser, skipGriffinPrologue } from './lib/helpers.mjs';
import { UNIT_SPECIALIZATION_CONFIG } from '../rules/units.js';
import { FRONTEND_TEXT } from '../rules/uiText.js';
import { GRIFFIN_RECOVERY, GRIFFIN_PERSONAL_SHIELD } from '../campaign/content/irisBlood/griffinGateRules.js';

const vite=await createServer({mode:'iris14-review', cacheDir:'.tmp-iris/vite-unit-passives',
    server:{port:0,host:'127.0.0.1',hmr:false},logLevel:'error'});
let browser;
try {
    await vite.listen();
    browser=await launchBrowser();
    const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    page.setDefaultTimeout(15000);
    const buttons=page.locator('#canvasPassiveButtons');
    const command=buttons.locator('[data-ability-key^="commander:"]');
    const spec=buttons.locator('[data-ability-key^="specialization:"]');
    const ready=()=>page.waitForFunction(()=>!window.gs._campaignInputLock&&!window.gs._campaignSequence);
    const step=()=>page.locator('.iris-theatre[data-scene="battle"] .next').click();
    const inspect=id=>page.evaluate(id=>window.select(window.gs.tiles.find(t=>t.unit?.id===id)),id);
    async function enter(stage) {
        await page.goto(vite.resolvedUrls.local[0]+'iris-blood?stage=iris-'+stage);
        if(stage===14) await skipGriffinPrologue(page);
        else {
            await page.locator('.iris-theatre .skip').click();
            for(let i=0;i<3;i++)await step();
        }
        await page.evaluate(async()=>{
            window.gs=(await import('/js/state.js')).gameState;
            window.select=(await import('/js/input.js')).showSelectionHudForTile;
        });
        await ready();
    }
    async function detail(button) {
        await button.click();
        const popover=page.locator('#boardDetailPopover.visible');
        await popover.waitFor();
        const text=await popover.locator('#boardDetailDesc').textContent();
        await popover.locator('#boardDetailClose').click();
        return text;
    }

    await enter(16);
    const phasePassives = [null, '窃座惑众之言', '紫电镇殿之律', '逆旌夺心之冕'];
    for (const phase of [1,2,3]) {
        await page.evaluate(async phase=>{
            const {setPhase}=await import('/campaign/content/irisBlood/palaceRules.js');
            setPhase(gs.tiles.find(t=>t.unit?.id==='severus').unit,phase);
        },phase);
        await inspect('severus');
        assert.equal(await command.count(),0,'no stock advisor passive in phase '+phase);
        assert.equal(await spec.count(),1);
        const bossPassive = buttons.locator('[data-ability-key="campaign-unit:regent-phase-'+phase+'"]');
        assert.equal(await bossPassive.count(),1,'Severus shows phase '+phase+' unit passive');
        assert.match(await bossPassive.getAttribute('aria-label'),new RegExp('^'+phasePassives[phase]));
        assert.equal(await buttons.locator('[data-ability-key="unit:passive:cannonSiege"]').count(),0);
    }
    const desc=await detail(spec);
    assert.match(desc,/无视敌人12%防御；位于山地或风天时效果翻倍；/);
    assert.ok(desc.endsWith(FRONTEND_TEXT.unitPassives.cannonSiege.desc+'。'));
    await inspect('marcus');
    assert.ok(await command.count()>0,'ordinary commanders remain visible');
    console.log('Severus 1–3, combined field gun tooltip and Marcus passed.');

    // Drive the same selection HUD with ordinary, non-campaign Unit instances.
    const cases=await page.evaluate(async()=>{
        const {Unit}=await import('/js/Unit.js');
        const {UNIT_SPECIALIZATION_CONFIG}=await import('/rules/units.js');
        const tile=gs.tiles.find(t=>t.unit?.id==='marcus');
        const {unit,surface}=tile, mode=gs.campaignMode, results=[];
        function inspect(type,branch,rank,commander=null) {
            tile.surface=['destroyer','warship'].includes(type)?'shallowWater':surface;
            const u=new Unit(type,unit.camp,tile,false,'hud-probe',commander);
            u._rank=rank;
            u.specializationKey=branch;
            u.moveDistance=2;
            tile.unit=u;
            select(tile);
            const buttons=[...document.querySelectorAll('#canvasPassiveButtons button')];
            const labels=buttons.filter(el=>/^(unit|specialization):/.test(el.dataset.abilityKey))
                .map(el=>el.getAttribute('aria-label'));
            const commanderLabels=buttons.filter(el=>el.dataset.abilityKey.startsWith('commander:'))
                .map(el=>el.getAttribute('aria-label'));
            results.push({type,branch,rank,labels,commanderLabels});
        }
        try {
            gs.campaignMode=false;
            for(const [type,branches] of Object.entries(UNIT_SPECIALIZATION_CONFIG))
                for(const branch of Object.keys(branches))for(const rank of [1,3])inspect(type,branch,rank);
            inspect('archer',null,0,'advisor');
            inspect('infantry',null,0,'ironGuard');
            inspect('shoreBattery',null,0);
        } finally {
            tile.unit=unit;
            tile.surface=surface;
            gs.campaignMode=mode;
        }
        return results;
    });
    const branched=cases.filter(entry=>entry.branch);
    assert.equal(branched.length,Object.values(UNIT_SPECIALIZATION_CONFIG).flatMap(Object.keys).length*2);
    for(const {type,branch,labels} of branched) {
        assert.equal(labels.length,1,branch);
        assert.equal(labels[0].includes('攻城火力'),['archer','warship'].includes(type),branch);
        if(branch==='lightCavalry')assert.match(labels[0],/2\/3 层/);
    }
    assert.match(cases.at(-3).labels[0],/^攻城火力/);
    assert.match(cases.at(-3).commanderLabels[0],/^攻心/);
    assert.equal(cases.at(-2).commanderLabels.length,2);
    assert.equal(cases.at(-1).labels.length,2);
    console.log('All '+branched.length+' specialization/rank combinations plus ordinary commanders passed.');

    await enter(14);
    await inspect('varo');
    assert.equal(await command.count(),0,'Varo has no personal shield at the gate');
    assert.equal(await spec.count(),1);
    await page.evaluate(async()=>{
        const {withCampaignCombatAction,damageCampaignStructure}=await import('/rules/campaignCombat.js');
        for (const tower of gs._griffinGate.towers)
            withCampaignCombatAction(gs,{type:'hud-regression'},()=>damageCampaignStructure(gs,tower.tile,999,{kind:'attack'}));
    });
    for(let i=0;i<4;i++)await step();
    await ready();
    await page.evaluate(()=>gs._griffinGate.boss.applyDamage(2000,{source:'true'}));
    await page.waitForFunction(()=>gs._griffinGate.varoRetreated);
    await ready();
    await inspect('varo');
    assert.equal(await command.count(),2,'native shield and aura return on withdrawal');
    const shield=await detail(command.first());
    assert.ok(shield.includes(GRIFFIN_PERSONAL_SHIELD+'点护盾'));
    assert.ok(shield.includes('回复'+GRIFFIN_RECOVERY+'点'));
    await page.evaluate(()=>{ gs._griffinGate.boss._shield=0; });
    await inspect('varo');
    assert.equal(await command.count(),2,'depletion is not phase one');
    assert.equal(await command.first().evaluate(el=>el.classList.contains('is-active')),false);
    assert.deepEqual(errors,[]);
    console.log('Varo personal shield phase, actual pool/recovery and depletion passed.');
} finally {
    await browser?.close();
    await vite.close();
}
