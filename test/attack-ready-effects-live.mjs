import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { launchBrowser, skipGriffinPrologue } from './lib/helpers.mjs';

const base=process.env.BOH_RESULT_TEST_URL;
const vite=base?null:await createServer({mode:'iris14-review',cacheDir:'.tmp-iris/vite-attack-ready-effects',
    server:{host:'127.0.0.1',port:0,hmr:false},logLevel:'error'});
await vite?.listen();
let browser;
try {
    browser=await launchBrowser();
    const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.addInitScript(()=>{
        performance.setResourceTimingBufferSize(4096);
        window.readyTestImport=path=>import(performance.getEntriesByType('resource')
            .map(e=>e.name).find(url=>new URL(url).pathname===path)||path);
    });
    await page.goto((base||vite.resolvedUrls.local[0])+'iris-blood?stage=iris-14',{waitUntil:'domcontentloaded'});
    await skipGriffinPrologue(page);
    await page.evaluate(async()=>{window.qa={s:(await window.readyTestImport('/js/state.js')).gameState};});
    await page.waitForFunction(()=>qa.s._griffinGate?.closed&&!qa.s._campaignSequence&&!qa.s._campaignInputLock);
    const points=await page.evaluate(async()=>{
        const {s}=qa;
        const {Unit}=await window.readyTestImport('/js/Unit.js');
        const {campaignProtected}=await window.readyTestImport('/rules/campaignCombat.js');
        const {HEX_NEIGHBORS}=await window.readyTestImport('/rules/hex.js');
        const {canUnitOccupyTile}=await window.readyTestImport('/rules/movement.js');
        const {getUnitStatusIcons}=await window.readyTestImport('/js/unitStatusIcons.js');
        const {getBoardCamera}=await window.readyTestImport('/js/boardCamera.js');
        const {canvas,LOGICAL_W,LOGICAL_H}=await window.readyTestImport('/js/config.js');
        const {on}=await window.readyTestImport('/js/eventBus.js');
        const available=t=>t&&!t.unit&&!t.isCity&&!t.isUrban&&!t._campaignReservedForTower&&!t.isPort
            && s.currentCamp===t.camp&&canUnitOccupyTile('infantry',t,s)&&!campaignProtected(s,t);
        const camera=getBoardCamera(s),rect=canvas.getBoundingClientRect();
        const locate=tile=>{
            const p=camera.project(tile.x,tile.y);
            return {x:rect.left+p.x/LOGICAL_W*rect.width,y:rect.top+p.y/LOGICAL_H*rect.height};
        };
        const pairs=['berserker','paladin'].map(leader=>{
            const tile=s.tiles.find(t=>available(t)&&HEX_NEIGHBORS.some(([q,r])=>available(s.tileMap.get(`${t.q+q},${t.r+r}`))));
            if(!tile)throw Error(`No adjacent fixture tiles for ${leader}`);
            const adjacent=HEX_NEIGHBORS.map(([q,r])=>s.tileMap.get(`${tile.q+q},${tile.r+r}`)).find(available);
            const source=new Unit('infantry',s.currentCamp,tile,false,leader+'-ready',leader);
            const victim=new Unit('infantry',s.factions.guard,adjacent,false,leader+'-victim');
            source.canAct=true;source.isNewRecruit=false;source._faith=2;source._calcFloat=()=>1;
            victim.rollDodge=()=>leader==='paladin';
            return {source,victim,points:[locate(tile),locate(adjacent)]};
        });
        qa.pairs=pairs;
        qa.phases=[];
        qa.floats=[];
        qa.icons=unit=>getUnitStatusIcons(unit,s,1).map(f=>f.glyph);
        on('fx:commanderImpact',event=>{if(event.phase==='windup')qa.phases.push(event.kind);});
        const fill=CanvasRenderingContext2D.prototype.fillText;
        CanvasRenderingContext2D.prototype.fillText=function(text,...args){
            if(['伤害提高','攻击范围扩大','暴击率提高','附带魔法伤害'].includes(text))qa.floats.push(text);
            return fill.call(this,text,...args);
        };
        return pairs.map(p=>p.points);
    });
    const [[berserker,firstTarget],[paladin,secondTarget]]=points;
    const select=p=>page.mouse.click(p.x,p.y);
    const activate=()=>page.locator('#boardActiveSkill').click();
    await select(berserker);
    await activate();
    await page.waitForFunction(()=>qa.floats.includes('伤害提高')&&qa.floats.includes('攻击范围扩大')&&qa.floats.includes('暴击率提高')
        && qa.icons(qa.pairs[0].source).includes('💥'));
    assert.deepEqual(await page.evaluate(()=>qa.phases),[],'preparing must not play the release windup');
    await select(firstTarget);
    await page.waitForFunction(()=>!qa.pairs[0].source._berserkerQixue&&!qa.icons(qa.pairs[0].source).includes('💥'));
    await select(paladin);
    await activate();
    await page.waitForFunction(()=>qa.floats.includes('附带魔法伤害')&&qa.icons(qa.pairs[1].source).includes('🗡️'));
    await activate();
    await page.waitForFunction(()=>qa.pairs[1].source._smiteCharged);
    await select(secondTarget);
    await page.waitForFunction(()=>!qa.pairs[1].source._smiteReady&&!qa.icons(qa.pairs[1].source).includes('🗡️'));
    assert.equal(await page.evaluate(()=>qa.pairs[1].victim.hp),await page.evaluate(()=>qa.pairs[1].victim.maxHp));
    assert.deepEqual(errors,[]);
    console.log('Stage 14 board action clicks: Qixue result pair, Smite added magic, persistent icons consumed with attacks (including dodge).');
} finally {
    await browser?.close();
    await vite?.close();
}
