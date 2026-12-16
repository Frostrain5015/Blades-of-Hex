// Actual player entry, native moves, counterattacks, flag checks and result.
// Test data is confined to disposable local Chromium guest profiles.
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { launchBrowser } from './lib/helpers.mjs';
import { drillBoard, drillObjectives } from '../campaign/content/irisBlood/drillMap.js';

const vite = await createServer({
    mode:'development', cacheDir:'.tmp-iris/vite-drill',
    server:{host:'127.0.0.1',port:0,hmr:false}, logLevel:'error'
});
let browser;
try {
    await vite.listen();
    browser=await launchBrowser();
    const base=vite.resolvedUrls.local[0];
    const failures=[];
    const profileKey='blades-of-hex.player-profile.v2';
    const storageKey='bladesOfHex.campaign.irisBlood';
    const sites=drillBoard.cities;
    const cities=(camps)=>sites.map(site=>[true,true,0,0,camps[site.districtId-1],
        drillBoard.districts.filter(t=>t.districtId===site.districtId).length]);
    const ownership=(grid,camps)=>grid.map(([q,r,districtId])=>
        [q,r,districtId,districtId!=null ? camps[districtId-1] : 'neutral']);
    async function run({mobile=false, western=false, late=false, debug=false}={}) {
        const page=await browser.newPage({
            viewport:mobile ? {width:844,height:390} : {width:1440,height:900},
            reducedMotion:mobile||late||debug ? 'reduce' : 'no-preference', hasTouch:mobile
        });
        page.setDefaultTimeout(15000);
        page.on('pageerror',e=>failures.push(e.message));
        page.on('response',r=>{if(r.status()>=400 && r.url().startsWith(base) && !r.url().includes('/api/')) failures.push(r.url());});
        const hit=async selector=>page.locator(selector).first().click();
        const shot=async name=>{
            if (process.env.IRIS_DRILL_SHOTS) await page.screenshot({path:'.tmp-iris/one-'+name+'.png'});
        };
        const scene=async id=>{
            const host=page.locator('.iris-theatre[data-scene="'+id+'"]');
            await host.waitFor();
            await page.waitForFunction(()=>!document.querySelector('.iris-theatre-curtain') || getComputedStyle(document.querySelector('.iris-theatre-curtain')).opacity==='0');
            if(id!=='battle') assert.ok(await host.evaluate(async el=>{
                const image=el.shadowRoot.querySelector('.stage-art');
                await image.decode();return image.naturalWidth>=1280 && image.naturalHeight>=720;
            }));
            return host;
        };
        const next=()=>hit('.iris-theatre .next');
        const skip=()=>hit('.iris-theatre .skip');
        const ready=()=>page.waitForFunction(()=>!host() && !s._campaignSequence && !s._campaignInputLock
            && !s.aiActing && s.currentCamp===s.factions.crown);
        const opening=async()=>{
            await scene('drill-dawn');
            if(western) {
                await shot('start');
                await next();
                assert.deepEqual(await page.locator('.iris-theatre').evaluate(el=>[...el.shadowRoot.querySelectorAll('.people img:not([hidden])')].map(i=>i.alt)),['马库斯','提图斯']);
                for(let i=1;i<16;i++) await next();
                assert.equal(await page.locator('.iris-theatre .people img.active').getAttribute('alt'),'瓦罗');
                await shot('friends');
            }
            await skip();
            const openingLine=await scene('battle');
            assert.match(await openingLine.locator('article').innerText(),/左右两头都有桥。看清边线：拿下中旗，线里这一片就归咱们/);
            await next();
            await ready();
        };
        async function load(url) {
            await page.goto(url);
            await page.locator('.iris-theatre').waitFor();
            await setup();
        }
        async function setup(){
            await page.evaluate(async()=>{
                window.s=(await import('/js/state.js')).gameState;
                window.point=(await import('/js/boardOverlay.js')).boardPointToClient;
                window.host=()=>document.querySelector('.iris-theatre');
                window.actor=id=>s.tiles.find(t=>t.unit?.id===id)?.unit;
            });
        }
        const guidance = () => page.evaluate(async()=>{
            const moduleUrl=performance.getEntriesByType('resource').map(r=>r.name).find(url=>url.includes('/js/renderer.js'));
            const {renderGame} = await import(moduleUrl || '/js/renderer.js');
            const ctx=document.querySelector('#gameCanvas').getContext('2d');
            const tiles=s.tiles.filter(t=>t.isCity);
            const rings=[],labels=[];
            const original={arc:ctx.arc,stroke:ctx.stroke,fillText:ctx.fillText,beginPath:ctx.beginPath};
            let point=null;
            ctx.beginPath=function(...args){point=null;return original.beginPath.apply(this,args);};
            ctx.arc=function(x,y,...rest){point=[x,y];return original.arc.call(this,x,y,...rest);};
            ctx.stroke=function(...args){
                if(point && this.strokeStyle==='#ffdb77' && this.shadowColor==='#b76906') {
                    rings.push(tiles.find(t=>t.x===point[0] && t.y===point[1])?.districtId);
                }
                return original.stroke.apply(this,args);
            };
            ctx.fillText=function(text,...rest){
                if(['中旗','西营','南营'].includes(text)) labels.push(text);
                return original.fillText.call(this,text,...rest);
            };
            try{renderGame();}finally{Object.assign(ctx,original);}
            return {rings,labels};
        });
        const profile=()=>page.evaluate(([key,id])=>JSON.parse(localStorage.getItem(key)||'{}').campaigns?.[id]?.scenarioStars || {},[profileKey,storageKey]);
        const read=()=>page.evaluate(()=>{
            const {center,west,held,westLost,riders,round}=s._drill;
            return {center,west,held,westLost,riders,round};
        });
        const auditField=()=>page.evaluate(()=>{
            const plots=s.tiles.filter(t=>t.isCity).sort((a,b)=>a.districtId-b.districtId);
            return {
                cities:plots.map(t=>[t.isCity,t.isUrban,t.hp,t.maxHp,t.camp.id,
                    s.tiles.filter(other=>other.districtId===t.districtId).length]),
                audience:s.tiles.filter(t=>t.unit?.camp===s.factions.neutral).map(t=>[
                    t.unit.id,t.q,t.r,t.unit.hp,t.unit.maxHp,t.unit.canAct,t.unit._campaignTargetable
                ]),
                camps:s.turnOrder,
                gold:[s.playerGold.crown,s.playerGold.guard,s.playerGold.neutral],
                claims:s.tiles.map(t=>[t.q,t.r,t.districtId,t.camp.id]),
                fightingEdges:s.campBorderEdges.filter(({qa,ra,qb,rb})=>{
                    const a=s.tileMap.get(qa+','+ra), b=s.tileMap.get(qb+','+rb);
                    return a?.districtId!=null && b?.districtId!=null;
                }).length
            };
        });
        const tap=async id=>{
            const p=await page.evaluate(id=>{
                const tile=typeof id==='string'?actor(id)?.tile:s.tileMap.get(id.join());
                if(!tile) throw Error('No board target: '+id);
                return point(tile,document.querySelector('#gameCanvas').getBoundingClientRect());
            },id);
            if(mobile) await page.touchscreen.tap(p.x,p.y); else await page.mouse.click(p.x,p.y);
            await page.waitForTimeout(190);
        };
        const order=async(...ids)=>{for(const id of ids) await tap(id);};
        const end=async()=>{
            const before=await page.evaluate(()=>s.turnCounter);
            await hit('#endTurnBtn');
            const confirm=page.getByRole('button',{name:'确认',exact:true}).first();
            if(await confirm.isVisible()) await confirm.click();
            await page.waitForFunction(turn=>host()||s.gameOver||(s.turnCounter>turn&&s.currentCamp===s.factions.crown&&!s._campaignSequence&&!s.aiActing),before);
        };
        const cheat=async command=>{
            await page.keyboard.press('Control+Backquote');
            await page.locator('#cheatInput').fill(command);
            await page.keyboard.press('Enter');
        };
        async function acceptRaid(){
            const line=await scene('battle');
            assert.match(await line.locator('article').innerText(),/手杖/);
            assert.equal(await page.evaluate(()=>!!actor('rider-a')),false);
            await next();
            await page.waitForFunction(()=>actor('rider-a') && actor('rider-b'));
            assert.deepEqual(await page.evaluate(()=>['rider-a','rider-b'].map(id=>{
                const u=actor(id);return [u.tile.q,u.tile.r,u.canAct];
            })),[[-5,-2,false],[-4,-3,false]]);
            await page.locator('.iris-theatre .next:not([aria-disabled="true"])').waitFor();
            assert.equal(await page.evaluate(()=>s._drill.flags.center.unit?.camp===s.factions.guard),false);
            if(western || mobile) await shot(mobile ? 'riders-touch' : 'riders');
            await next();await next();await next();
            await ready();
        }
        async function finish(stars){
            await scene('drill-oath');
            assert.equal(await page.locator('#campaignResultOverlay.show').count(),0);
            assert.deepEqual(await profile(),{});
            if(western) {
                for(let i=0;i<11;i++) await next();
                assert.match(await page.locator('.iris-theatre article').innerText(),/由谁来押印/);
                assert.ok(await page.locator('.iris-theatre').evaluate(el=>{
                    const scene=el.shadowRoot.querySelector('main');
                    const title=scene.querySelector('h1').getBoundingClientRect();
                    return !el.scrollLeft && !scene.scrollLeft && title.left>0;
                }),'travelling cast does not displace the frame');
                await shot('seal');
            }
            await skip();
            await scene('drill-night');
            assert.equal(await page.locator('#campaignResultOverlay.show').count(),0);
            await next();
            if(western) await shot('orders');
            await skip();
            await page.locator('#campaignResultOverlay.show').waitFor();
            await page.waitForFunction(()=>!document.querySelector('.iris-theatre-curtain'));
            assert.equal(await page.locator('#campaignResultStars').textContent(),'★'.repeat(stars)+'☆'.repeat(3-stars));
            assert.ok(!await page.locator('#opponentTurnBanner').isVisible());
            assert.ok(!await page.locator('#campaignObjectiveHud').isVisible());
            if (!debug) await shot('finished-'+stars);
            assert.deepEqual(await profile(),debug ? {} : {'iris-01':stars});
        }
        if (western) {
            await page.goto(base+'iris-blood');
            await page.locator('#enter').waitFor();
            assert.equal(await page.locator('.titles h2').textContent(),'花与剑');
            await hit('#enter');
            if(!await page.locator('[data-launch="iris-01"]').count())await hit('#enter');
            assert.equal(await page.locator('.prebattle-medal').count(),0);
            assert.equal(await page.locator('.brief-goal strong').textContent(),drillObjectives.center.title);
            assert.equal(await page.locator('.brief-goal p').textContent(),drillObjectives.center.detail);
            assert.equal(await page.locator('.brief-chart [data-troop]').count(),6);
            assert.equal(await page.locator('.brief-chart [data-cell]').count(),117);
            assert.equal(await page.locator('.brief-chart [data-city]').count(),3);
            const preview=page.locator('.brief-chart');
            assert.equal(await preview.locator('[data-place-label]').count(),0);
            assert.doesNotMatch(await preview.locator('svg').getAttribute('aria-label'),/中旗|西营|南营/);
            assert.equal(await preview.locator('[data-cell="-1,-2"]').getAttribute('fill'),'#54465d');
            assert.equal(await preview.locator('[data-cell="-5,2"]').getAttribute('fill'),'#674643');
            assert.equal(await preview.locator('[data-cell="2,3"]').getAttribute('fill'),'#674643');
            assert.equal(await preview.locator('[data-cell="2,-4"]').getAttribute('fill'),'#554c3e');
            assert.doesNotMatch(await page.locator('#drawer').innerText(),/守住西营|星级|7 回合|[★☆]/);
            await shot('before');
            await hit('[data-launch="iris-01"]');
            await page.waitForURL(/stage=iris-01$/);
            await page.locator('.iris-theatre').waitFor();
            await setup();
        } else await load(base+'iris-blood?stage=iris-01');
        await opening();
        assert.deepEqual(await read(),{center:'guard',west:'crown',held:0,westLost:false,riders:false,round:1});
        assert.equal(await page.locator('.drill-tip').getAttribute('data-topic'),'select');
        assert.deepEqual(await guidance(),{rings:[1],labels:[]},'only the current objective gets a ring at the start');
        assert.equal(await page.evaluate(()=>actor('titus').specializationKey),'assaultInfantry');
        assert.deepEqual(await page.evaluate(()=>{
            const u=actor('marcus');
            return [u._rank,u.specializationKey,u.pendingSpecialization,u.hp,u.getEffectiveAttack(),u.getEffectiveSpeed()];
        }),[2,null,false,160,70,9],'Marcus has a visible rank without a specialization prompt during the drill');
        const field=await auditField();
        assert.deepEqual(field.cities,cities(['guard','crown','crown']));
        assert.deepEqual(field.claims,ownership(field.claims,['guard','crown','crown']));
        assert.ok(field.fightingEdges>0);
        assert.equal(field.claims.filter(([,r,d])=>Math.abs(r)===4 && d==null).length,26);
        assert.deepEqual(field.gold,[0,0,0]);
        assert.deepEqual(field.camps,['crown','guard']);
        assert.equal(field.audience.length,14);
        assert.ok(field.audience.every(([,q,r,hp,maxHp,canAct,targetable])=>
            Number.isInteger(q) && Math.abs(r)===4 && hp===maxHp && !canAct && !targetable));
        if(western) {
            await shot('district-initial');
            const wall=await page.evaluate(async()=>{
                const {resolveMovementStep}=await import('/rules/movement.js');
                const {HEX_NEIGHBORS}=await import('/rules/hex.js');
                const {canAttack}=await import('/rules/diplomacy.js');
                const {hasAureliaOathPassive}=await import('/rules/aurelia.js');
                const {getMovableTiles,getAttackableTiles}=await import('/js/gameLogic.js');
                const {getBoardCamera}=await import('/js/boardCamera.js');
                const {getBorderlessVisualGrid}=await import('/js/militaryMap.js');
                const {buildBattlefieldSnapshot}=await import('/js/rendering/battlefieldSnapshot.js');
                const active=actor('marcus'), crossing=[];
                for(const a of s.tiles.filter(t=>Math.abs(t.r)===3)) {
                    for(const [dq,dr] of HEX_NEIGHBORS) {
                        const b=s.tileMap.get((a.q+dq)+','+(a.r+dr));
                        if(b && Math.abs(b.r)===4){
                            crossing.push([resolveMovementStep(active,a,b,s).reason,resolveMovementStep(active,b,a,s).reason]);
                        }
                    }
                }
                const varro=actor('varro'), severus=actor('severus');
                const unchanged=varro.hp;
                varro.applyDamage(100,{source:'effect',effect:'test'});
                const peaceful=['crown','guard'].every(c=>!canAttack(s,c,'neutral') && !canAttack(s,'neutral',c));
                const grid=getBorderlessVisualGrid(s.tiles,s.tileMap,2,true);
                const packed=buildBattlefieldSnapshot(s).tiles.filter(t=>t.renderOnly);
                const neutralEdges=grid.fillers.length>0 && packed.length===grid.fillers.length
                    && grid.fillers.every(t=>t.camp.id==='neutral' && t.districtId==null && t.currentColor==='#afaf7c')
                    && packed.every(t=>t.campKey==='neutral' && !t.districtId && t.surface.color==='#afaf7c');
                return {crossing,rails:getBoardCamera(s).walls!=null,peaceful,neutralEdges,
                    oath:hasAureliaOathPassive(active,s) || hasAureliaOathPassive(severus,s),
                    varro:[varro.commanderName,varro.getCommanderPortraitId(),varro.hp===unchanged,getMovableTiles(varro).length,getAttackableTiles(varro).length],
                    severus:[severus.commanderName,severus.getCommanderPortraitId()]};
            });
            assert.equal(wall.crossing.length,50);
            assert.ok(wall.crossing.every(pair=>pair.every(reason=>reason==='wall')));
            assert.equal(wall.rails,true);
            assert.equal(wall.peaceful,true);
            assert.equal(wall.neutralEdges,true,'decorative and snapshot margins both stay outside control');
            assert.equal(wall.oath,false);
            assert.deepEqual(wall.varro,['瓦罗','ironGuard',true,0,0]);
            assert.deepEqual(wall.severus,['塞维鲁','advisor']);
            // A spectator is an ordinary inspectable unit, never a player order.
            await tap('varro');
            assert.deepEqual(await page.evaluate(()=>[s.selectedUnit?.id,s.movableTiles.length,s.attackableTiles.length]),['varro',0,0]);
            await tap([2,-3]);
            assert.deepEqual(await auditField(),field);
        }
        await shot(mobile ? 'mobile' : 'review');
        if(debug) {
            await tap('marcus');
            const stamp=Date.now();
            await cheat('/kill');
            await page.locator('#campaignResultOverlay.show').waitFor();
            assert.ok(Date.now()-stamp>=2300,'retirement is not an instant modal');
            assert.match(await page.locator('#campaignResultText').textContent(),/判退场/);
            assert.deepEqual(await profile(),{});
            await hit('#campaignRetryBtn');
            await opening();
            assert.equal(await page.locator('.drill-help').count(),1);
            await cheat('/win');
            await acceptRaid();
            await cheat('/win');
            await finish(3);
            assert.doesNotMatch(await page.locator('#campaignResultText').textContent(),/获授/);
        } else {
            if(late) for(let i=0;i<5;i++) await end();
            // The four orders below are pointer input only, including
            // the melee advance into the newly empty flag hex.
            await tap('marcus');
            const rankBadge=page.locator('#selectionHudTitle .selection-hud-rank');
            await rankBadge.waitFor();
            assert.equal(await rankBadge.evaluate(cv=>cv.height),13,'two chevrons in the native rank HUD');
            if(western) await shot('marcus-rank');
            await tap([0,0]);
            assert.equal(await page.evaluate(()=>actor('marcus').remainingMP),0);
            assert.ok(await page.evaluate(()=>actor('marcus').canAct));
            await tap('flag-guard');
            assert.ok(await page.evaluate(()=>actor('marcus').hp<actor('marcus').maxHp));
            await order('west-recruits',[-1,0],'flag-guard');
            await order('titus',[2,-1],'wing-guard');
            await end();
            await order('marcus','flag-guard');
            assert.equal((await read()).center,'crown');
            const captured=await auditField();
            assert.deepEqual(captured.cities,cities(['crown','crown','crown']));
            assert.deepEqual(captured.claims,ownership(field.claims,['crown','crown','crown']));
            assert.equal(captured.fightingEdges,0);
            if(western) {
                const paint=await page.evaluate(()=>s.tiles.filter(t=>t.districtId===1).map(t=>
                    [t.startColor,t.targetColor,t.fadeStartTime!==null]));
                assert.ok(paint.every(([from,to,fading])=>from!==to && fading),'every hex in the flag zone begins the native fade');
                await page.waitForFunction(()=>s.tiles.every(t=>t.districtId!==1 || t.currentColor===s.factions.crown.color));
                await shot('district-captured');
            }
            assert.equal(await page.locator('#selectionHudCityHp').getAttribute('hidden'),'');
            await order('titus','wing-guard');
            if(western) await order('west-recruits',[-3,1]);
            await end();
            await acceptRaid();
            assert.equal((await read()).held,1);
            assert.deepEqual(await guidance(),{rings:[1,2],labels:[]},'west camp receives a ring only after the raid starts');
            if(western) await shot('raid-guidance');
            if(western) {
                // A native inspection may survive the faction change. Don't
                // toggle a unit off if its move preview was already restored.
                if (!await page.evaluate(()=>s.selectedUnit===actor('west-recruits') && s.movableTiles.includes(s._drill.flags.west))) {
                    await tap('west-recruits');
                }
                await tap([-5,2]);
                assert.equal(await page.evaluate(()=>s._drill.flags.west.unit?.id),'west-recruits');
            } else if (late) {
                // The wing guard is still alive after the delayed opening.
                // Rotate the wounded Marcus out; no oath or spectators save him.
                await order('marcus',[0,0],'west-recruits',[0,-1]);
                assert.equal(await page.evaluate(()=>s._drill.flags.center.unit?.id),'west-recruits');
            }
            await end();
            const facts=await read();
            assert.equal(facts.held,2);
            assert.equal(facts.westLost,!western);
            assert.equal(facts.round,late ? 8 : 3);
            const secured=await auditField();
            const owners=['crown',western?'crown':'guard','crown'];
            assert.deepEqual(secured.cities,cities(owners));
            assert.deepEqual(secured.claims,ownership(field.claims,owners));
            assert.equal(secured.fightingEdges>0,!western);
            assert.deepEqual(secured.gold,[0,0,0]);
            assert.deepEqual(secured.camps,['crown','guard']);
            assert.deepEqual(secured.audience,field.audience,'the whole gallery stays idle through every turn');
            await finish(western ? 3 : late ? 1 : 2);
            assert.match(await page.locator('#campaignResultText').textContent(),/鸢尾花誓章/);
            if(western){
                await hit('#campaignReturnBtn');
                await page.locator('#case').waitFor();
                await hit('#case');
                assert.equal(await page.locator('.medal-slot.unlocked[data-wear="1"]').count(),1);
                assert.equal(await page.locator('.medal-slot.unlocked').count(),1);
            }
        }
        console.log('Field exercise passed', {mobile,western,late,debug});
        await page.close();
    }
    await run({western:true});
    await run({mobile:true});
    await run({late:true});
    await run({debug:true});
    assert.deepEqual(failures,[]);
} finally {
    await browser?.close();
    await vite.close();
}
