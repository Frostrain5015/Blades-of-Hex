import { COMMANDER_WINDUP_MS } from '../js/commanderImpactFx.js';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { launchBrowser, skipGriffinPrologue } from './lib/helpers.mjs';

const local=process.env.BOH_RESULT_TEST_URL;
const vite=local?null:await createServer({mode:'iris14-review',cacheDir:'.tmp-iris/vite-qixue-siege',server:{port:0,host:'127.0.0.1',hmr:false},logLevel:'error'});
await vite?.listen();
let browser;
try {
    browser=await launchBrowser();
    const page=await browser.newPage({viewport:{width:1440,height:880}});
    page.setDefaultTimeout(40000);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>{
        performance.setResourceTimingBufferSize(4096);
        window.qixueModule=path=>import(performance.getEntriesByType('resource').findLast(({name})=>new URL(name).pathname===path)?.name||path);
    });
    await page.goto(new URL('/iris-blood?stage=iris-14',local||vite.resolvedUrls.local[0]).href);
    await skipGriffinPrologue(page);
    await page.evaluate(async()=>{
        const {gameState:s}=await qixueModule('/js/state.js');
        const {ctx}=await qixueModule('/js/canvasRuntime.js');
        const {Unit}=await qixueModule('/js/Unit.js');
        const {on}=await qixueModule('/js/eventBus.js');
        const {getBoardCamera}=await qixueModule('/js/boardCamera.js');
        const {getAttackableTilesFrom,getAttackableTiles}=await qixueModule('/js/gameLogic.js');
        const {getCityPoolTile}=await qixueModule('/rules/citySiege.js');
        const {drawFxLayer}=await qixueModule('/js/fxRegistry.js');
        const {qixueFan}=await qixueModule('/rules/qixue.js');
        const {damageCampaignStructure,withCampaignCombatAction,campaignProtected}=await qixueModule('/rules/campaignCombat.js');
        const {canUnitOccupyTile}=await qixueModule('/rules/movement.js');
        const {isLandTile}=await qixueModule('/rules/surfaces.js');
        const gate=s._griffinGate, camera=getBoardCamera(s);
        const state={gate,s,fans:[],crit:[]};
        const u=s.tiles.find(t=>t.unit?.id==='agrius').unit;
        on('fx:qixueSlash',e=>state.fans.push(e));
        const tileAt=(q,r)=>s.tileMap.get(q+','+r);
        const ui=t=>{
            const {x,y}=camera.project(t.x,t.y),r=ctx.canvas.getBoundingClientRect();
            return [r.left+x*r.width/1000,r.top+y*r.height/750];
        };
        function readyFixture(type) {
            for(const t of s.tiles)if(String(t.unit?.id).startsWith('qixue-probe-'))t.unit=null;
            state.fans.length=state.crit.length=0;
            u.canAct=true;u.isNewRecruit=false;u.activeSkillCD=u.activeSkillDur=0;u.morale=2;
            u.hp=u.displayHp=u.maxHp;u._berserkerQixue=false;
            u._calcFloat=(_counter,_city,crit)=>{state.crit.push(crit);return 1;};
            const tower=type==='tower'?gate.towers.find(t=>isLandTile(t.tile)):null;
            const targets=tower?[tower.tile]:s.tiles.filter(t=>!t.unit&&getCityPoolTile(t,s.tileMap)===gate.sites.outwork);
            const options=[];
            for(const target of targets) {
                for(const from of s.tiles) {
                    if(from.unit || !canUnitOccupyTile(u,from,s) || !getAttackableTilesFrom(u,from).includes(target))continue;
                    const slots=qixueFan(from,target).map(({q,r})=>tileAt(q,r))
                        .filter(tile=>tile && isLandTile(tile)&&!tile.unit&&!tile._campaignStructure&&!tile._campaignReservedForTower&&!campaignProtected(s,tile));
                    if(slots.length>=2)options.push({from,target,slots});
                }
            }
            options.sort((a,b)=>a.target.q-b.target.q);
            const choice=options[0];
            if(!choice) throw Error('no legal '+type+' fixture');
            const {from,target,slots}=choice;
            u.tile.unit=null;u.tile=from;from.unit=u;u.movePath=null;
            const [hit,friend]=slots;
            const foe=new Unit('infantry',s.factions.guard,hit,false,'qixue-probe-foe');
            const ally=new Unit('infantry',s.factions.petra,friend,false,'qixue-probe-ally');
            const pool=tower||getCityPoolTile(target,s.tileMap);
            state.inspect={u,target,pool,foe,ally,poolHp:pool.hp,foeHp:foe.hp,allyHp:ally.hp};
            if(!getAttackableTiles(u).includes(target))throw Error('missing regular target');
            return {from:ui(from),to:ui(target)};
        }
        Object.assign(state,{readyFixture,peek(){
            const {u,target,foe,ally}=this.inspect;
            const c=document.createElement('canvas').getContext('2d'),labels=[],outlines=[];
            c.fillText=c.strokeText=text=>{if(/^[0-9]+%$/.test(text))labels.push(text);};
            c.strokeStyle='#ff715dcc';
            const previewStroke=c.strokeStyle;
            c.strokeStyle='#000';
            let vertices=[];
            c.beginPath=()=>{vertices=[];};
            c.moveTo=c.lineTo=(x,y)=>vertices.push([x,y]);
            c.stroke=()=>{
                if(c.strokeStyle!==previewStroke||vertices.length!==6)return;
                outlines.push(vertices.reduce(([cx,cy],[x,y])=>[cx+x/6,cy+y/6],[0,0]));
            };
            drawFxLayer('aboveUnits',c,performance.now());
            const outlined=tile=>outlines.some(([x,y])=>Math.hypot(x-tile.x,y-tile.y)<.01);
            return {labels,outlineCount:outlines.length,foeOutlined:outlined(foe.tile),allyOutlined:outlined(ally.tile),
                selected:s.selectedUnit?.id,legal:s.attackableTiles.includes(target),armed:u._berserkerQixue,power:u.getEffectiveAttack()};
        },report(){
            const {u,pool,foe,ally,poolHp,foeHp,allyHp,target}=this.inspect;
            return {direct:poolHp-pool.hp,foe:foeHp-foe.hp,ally:allyHp-ally.hp,armed:u._berserkerQixue,
                spent:!u.canAct,fans:this.fans.map(e=>({
                    q:e.q,r:e.r,hit:e.berserkerSplash.map(v=>v.unitId||'structure'),delay:e.qixueImpactMs
                })),rate:this.crit[0],at:[target.q,target.r]};
        },breakWards(){
            withCampaignCombatAction(s,'attack',()=>{
                for(const tower of gate.towers) if(tower.hp>0)damageCampaignStructure(s,tower.tile,999,{kind:'attack'});
            });
        }});
        window.qixueSiege=state;
    });
    async function strike(type) {
        const points=await page.evaluate(type=>qixueSiege.readyFixture(type),type);
        await page.mouse.click(...points.from);
        await page.locator('#canvasActionButtons [data-board-action-key^="commander:agrius:"]').click();
        await page.mouse.move(...points.to);
        const preview=await page.evaluate(()=>qixueSiege.peek());
        assert.equal(preview.selected,'agrius');
        assert.ok(preview.legal&&preview.armed,'activation keeps the normal attack target selectable');
        assert.deepEqual(preview.labels,[],'no numerical labels in the direction preview');
        await page.mouse.click(...points.to);
        const out=await page.evaluate(()=>qixueSiege.report());
        assert.ok(out.spent&&!out.armed,'normal action and one-shot 泣血 are consumed');
        return {preview,out};
    }

    let {preview,out}=await strike('tower');
    assert.equal(out.direct,Math.round(preview.power*1.35),'the active tower takes the boosted primary hit');
    assert.ok(out.rate>=.5&&out.foe>0&&out.ally===0);
    assert.equal(out.fans.length,1);
    assert.deepEqual([out.fans[0].q,out.fans[0].r,out.fans[0].delay],[...out.at,COMMANDER_WINDUP_MS]);
    assert.ok(out.fans[0].hit.includes('qixue-probe-foe')&&!out.fans[0].hit.includes('qixue-probe-ally'));
    assert.ok(preview.foeOutlined&&!preview.allyOutlined,'the tower fan highlights the living enemy, not the ally');

    ({preview,out}=await strike('ward'));
    assert.deepEqual([out.direct,out.foe,out.ally,out.fans.length,preview.outlineCount],[0,0,0,0,0],
        'warded city is a selectable miss with no false fan preview or spill');
    await page.evaluate(()=>qixueSiege.breakWards());
    for(const cut of ['wounded','passage','soldier','cover'])await page.locator('.iris-theatre[data-cut="'+cut+'"] .next').click();
    await page.waitForFunction(()=>!qixueSiege.s._campaignSequence&&!qixueSiege.s._campaignInputLock);
    ({preview,out}=await strike('city'));
    assert.equal(out.direct,Math.round(preview.power*1.35),'multiple wall hexes share one primary hit, never extra splashes into that same pool');
    assert.ok(out.rate>=.5&&out.foe>0&&out.ally===0);
    assert.equal(out.fans.length,1);
    assert.deepEqual([out.fans[0].q,out.fans[0].r,out.fans[0].delay],[...out.at,COMMANDER_WINDUP_MS]);
    assert.ok(out.fans[0].hit.includes('qixue-probe-foe')&&!out.fans[0].hit.includes('qixue-probe-ally'));
    assert.ok(preview.foeOutlined&&!preview.allyOutlined,'the exposed wall fan highlights the living enemy, not the ally');
    assert.deepEqual(errors,[]);
    console.log('✓ 泣血 via real stage clicks: energy tower, shielded city miss, exposed wall, direction preview, single pool and expected damage');
} finally {
    await browser?.close();
    await vite?.close();
}
