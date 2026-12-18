import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {launchBrowser,skipGriffinPrologue} from './lib/helpers.mjs';
import {CAST_MS} from '../campaign/content/irisBlood/griffinVaroArt.js';

const vite=await createServer({mode:'iris14-review',cacheDir:'.tmp-iris/vite-griffin-charge-handoff',
    server:{port:0,host:'127.0.0.1',hmr:false},logLevel:'error'});
await vite.listen();
let browser;
try {
    browser=await launchBrowser();
    for(const takeGate of [false,true]) {
        const page=await browser.newPage({viewport:{width:1440,height:900}});
        page.setDefaultTimeout(65000);
        const errors=[];
        page.on('pageerror',error=>errors.push(error.message));
        await page.goto(vite.resolvedUrls.local[0]+'iris-blood?stage=iris-14');
        await skipGriffinPrologue(page);
        await page.evaluate(async()=>{
            const {gameState:s}=await import('/js/state.js');
            const gl=await import('/js/gameLogic.js');
            const {on}=await import('/js/eventBus.js');
            const {drawFxLayer}=await import('/js/fxRegistry.js');
            const {getCityPoolTile}=await import('/rules/citySiege.js');
            const {campaignProtected,damageCampaignStructure,withCampaignCombatAction}
                =await import('/rules/campaignCombat.js');
            const gate=s._griffinGate,{crown,guard}=s.factions;
            const {outwork,barracks}=gate.sites;
            const rounds=[],cuts=[],flights=[];
            const find=id=>s.tiles.find(tile=>tile.unit?.id===id)?.unit;
            const liveState=()=>({round:gate.round,camp:s.currentCamp.id,charged:gate.recharge,
                closed:gate.closed,layout:gate.towerLayoutVersion,out:campaignProtected(s,outwork),
                inner:campaignProtected(s,barracks),atBarracks:gate.boss.tile===barracks,
                hp:gate.towers.map(t=>t.hp),due:gate.reopenRound,ts:performance.now()});
            on('turn:started',({camp})=>{
                rounds.push(liveState());
                if(camp!==crown) {
                    for(const {unit} of s.tiles)if(unit?.camp===camp)unit.canAct=false;
                    if(camp===guard)s.playerGold.guard=0;
                }
            });
            on('match:airCommandResolved',flight=>{
                if(flight.scripted)flights.push({ts:flight.startedAt,round:gate.round,layout:gate.towerLayoutVersion,camp:s.currentCamp.id});
            });
            let lastHost, lastCut;
            function readDialogue() {
                const host=document.querySelector('.iris-theatre[data-scene="battle"]');
                const next=host?.shadowRoot?.querySelector('.next');
                const cut=host?.dataset.cut;
                if(host&&cut&&next&&!host.inert&&!next.hasAttribute('aria-disabled')
                    && (host!==lastHost||cut!==lastCut)) {
                    cuts.push({cut,...liveState()});
                    lastHost=host;lastCut=cut;
                    next.click();
                }
                requestAnimationFrame(readDialogue);
            }
            requestAnimationFrame(readDialogue);
            const breach=()=>withCampaignCombatAction(s,'attack',()=>{
                for(const tower of gate.towers)damageCampaignStructure(s,tower.tile,tower.hp,{attacker:find('marcus')});
            });
            const ctx=document.createElement('canvas').getContext('2d');
            let wideIntakes=0;
            const radial=ctx.createRadialGradient;
            ctx.createRadialGradient=function(...args) {
                if(args[5]>500)wideIntakes++;
                return radial.apply(this,args);
            };
            const intake=()=>{
                wideIntakes=0;
                drawFxLayer('ground',ctx,performance.now());
                return wideIntakes;
            };
            const wardRows=(text)=>(s._pendingFloatTexts||[]).filter(f=>f.text===text&&f.kind==='shield'&&f.value===0);
            const occupy=centre=>s.tiles.filter(t=>t.unit?.hp>0&&getCityPoolTile(t,s.tileMap)===centre);
            window.handoff={s,gate,liveState,rounds,cuts,flights,breach,intake,wardRows,occupy,
                firstDefeat:()=>gate.boss.applyDamage(gate.boss.hp,{source:'true',sourceCampKey:'crown'}),
                takeGate:()=>gl.updateDistrictColor(outwork,crown),
                end:()=>{void gl.endTurn({skipConfirmation:true});}};
        });
        const idle=()=>page.waitForFunction(()=>!handoff.s._campaignSequence&&!handoff.s._campaignInputLock);
        const snap=()=>page.evaluate(()=>handoff.liveState());
        const turn=async round=>{
            await page.evaluate(()=>handoff.end());
            await page.waitForFunction(n=>{
                const {s,gate}=handoff;
                return gate.round===n&&s.currentCamp===s.factions.crown&&!s._campaignSequence;
            },round);
        };
        const shatter=await page.evaluate(()=>{
            const {gate,wardRows,occupy,breach}=handoff;
            const expected=occupy(gate.sites.outwork).map(({q,r})=>q+','+r).sort();
            const offset=wardRows('护盾失效').length;
            breach();
            const actual=wardRows('护盾失效').slice(offset);
            return {expected,actual:actual.map(({q,r})=>q+','+r).sort(),
                stagger:actual.every((f,i)=>i===0||f.delayMs>actual[i-1].delayMs)};
        });
        assert.ok(shatter.expected.length>1 && shatter.stagger);
        assert.deepEqual(shatter.actual,shatter.expected,'phase-one barracks stays protected');
        await idle();
        await turn(2);
        await turn(3);
        const before=await snap();
        assert.deepEqual([before.charged,before.closed,before.due,before.atBarracks],[true,false,3,false],
            'first life still charging on the originally scheduled close round');
        // Let the real opening intake settle before the no-capture handoff.
        // The underlying recharge must resume without replaying that wave.
        if(!takeGate)await page.waitForFunction(()=>handoff.intake()===0);
        await page.evaluate(()=>handoff.firstDefeat());
        await page.waitForFunction(()=>handoff.gate.varoRetreated&&!handoff.s._campaignSequence);
        const inherited=await snap();
        assert.deepEqual([inherited.charged,inherited.closed,inherited.due,inherited.atBarracks,inherited.layout],
            [true,false,3,true,1],'retreat carries charge and exact deadline, not a fresh cycle');
        if(!takeGate)assert.equal(await page.evaluate(()=>handoff.intake()),0,
            'the already settled charge does not replay its full-map intake after the recall');
        if(takeGate) {
            await page.evaluate(()=>handoff.takeGate());
            await idle();
            assert.deepEqual([(await snap()).inner,(await snap()).closed],[false,false]);
        }
        await turn(4);
        assert.ok(await page.evaluate(()=>handoff.wardRows('护盾').filter(f=>f.delayMs>=650).length>=2),
            'recast reports the newly covered occupants in the tower-scan window');
        const first=await page.evaluate(()=>{
            const {rounds,cuts,flights,liveState}=handoff;
            return {petra:rounds.find(e=>e.round===3&&e.camp==='petra'),
                guard:rounds.find(e=>e.round===3&&e.camp==='guard'),
                closed:cuts.filter(c=>c.cut==='reclosed-1'),reprisal:cuts.filter(c=>c.cut==='varo-reprisal'),
                flights,now:liveState()};
        });
        assert.deepEqual([first.petra.charged,first.petra.closed], [true,false]);
        assert.equal(first.closed.length,1);
        const guardRebuild=first.closed[0];
        assert.deepEqual([guardRebuild.round,guardRebuild.camp,guardRebuild.charged,guardRebuild.closed,
            guardRebuild.layout,guardRebuild.out,guardRebuild.inner,guardRebuild.hp,guardRebuild.due],
            [3,'guard',false,true,2,!takeGate,true,[220,220],null],
            'Guard 3 executes the scheduled cast once; only a still-owned ward is restored');
        assert.ok(guardRebuild.ts-(takeGate?first.reprisal[0].ts:first.guard.ts)>=CAST_MS-80,
            'the full cast finishes before the recast line');
        assert.equal(first.now.layout,2,'no redraw on Crown 4');
        assert.equal(first.reprisal.length,takeGate?1:0);
        assert.equal(first.flights.length,takeGate?3:0);
        if(takeGate) {
            const line=first.reprisal[0];
            assert.deepEqual([line.round,line.camp,line.charged,line.closed,line.layout],[3,'guard',true,false,1]);
            assert.equal(new Set(first.flights.map(f=>f.ts)).size,1);
            assert.ok(first.flights.every(f=>f.layout===2&&f.round===3&&f.camp==='guard'));
            assert.equal(first.now.out,false,'the former outer ward does not return');
            // A later ordinary second-life cycle must still charge and cast
            // independently from the first-capture reprisal.
            await page.evaluate(()=>handoff.breach());
            await idle();
            await turn(5);
            await turn(6);
            assert.deepEqual([(await snap()).charged,(await snap()).due],[true,6]);
            await turn(7);
            const later=await page.evaluate(()=>({
                close:handoff.cuts.filter(c=>c.cut==='reclosed-1').map(c=>c.round),
                charge:handoff.cuts.filter(c=>c.cut==='recall-charge-1').map(c=>c.round),
                planes:handoff.flights.length,state:handoff.liveState()
            }));
            assert.deepEqual([later.close,later.charge,later.planes,later.state.layout,later.state.out,later.state.inner],
                [[3,6],[2,5],3,3,false,true]);
            const oldPad=await page.evaluate(()=>{
                const {s,gate}=handoff;
                const tower=gate.towers[0],{q,r}=tower.tile;
                // Fixture a previously legal pad that lost Guard control.
                tower.tile.camp=s.factions.crown;
                return [q,r];
            });
            await turn(8);
            const displaced=await page.evaluate(([q,r])=>({
                line:handoff.cuts.find(c=>c.cut==='tower-relocate-1'),
                state:handoff.liveState(),
                oldVacant:!handoff.s.tileMap.get(q+','+r)._campaignStructure,
                guardOnly:handoff.gate.towers.every(t=>t.tile.camp===handoff.s.factions.guard)
            }),oldPad);
            assert.deepEqual([displaced.line?.round,displaced.line?.camp,displaced.line?.layout,
                displaced.state.layout,displaced.oldVacant,displaced.guardOnly],[7,'guard',3,4,true,true]);
        }
        assert.deepEqual(errors,[]);
        console.log('✓ first defeat during charge '+(takeGate?'with':'without')+
            ' same-round capture: inherited Guard 3 deadline and complete recast; no duplicate rebuild or dialogue');
        await page.close();
    }
} finally {
    await browser?.close();
    await vite.close();
}
