import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {createServer} from 'vite';
import {launchBrowser} from './lib/helpers.mjs';

const base = process.env.BOH_RESULT_TEST_URL;
const vite = base ? null : await createServer({mode:'iris14-review',server:{port:0,host:'127.0.0.1',hmr:false},logLevel:'error'});
await vite?.listen();
const browser = await launchBrowser();
try {
    const page = await browser.newPage({viewport:{width:1440,height:900}});
    const errors = [];
    page.on('pageerror',error=>errors.push(error.message));
    await page.addInitScript(()=>{
        performance.setResourceTimingBufferSize(4096);
        window.realModule = path => import(performance.getEntriesByType('resource')
            .map(entry=>entry.name).find(url=>new URL(url).pathname.toLowerCase()===path.toLowerCase())||path);
    });
    await page.goto(new URL('/iris-blood?stage=iris-10',base||vite.resolvedUrls.local[0]).href,{waitUntil:'domcontentloaded',timeout:60000});
    await page.locator('#gameCanvas').waitFor({state:'visible'});
    await page.evaluate(async captureEnabled=>{
        const {gameState:s} = await realModule('/js/state.js');
        const {settings} = await realModule('/js/config.js');
        const gl = await realModule('/js/gameLogic.js');
        const fx = await realModule('/js/effects.js');
        const {Unit} = await realModule('/js/unit.js');
        const {canUnitOccupyTile} = await realModule('/rules/movement.js');
        const {hexDistance} = await realModule('/rules/hex.js');
        const {COMBAT_BALANCE} = await realModule('/rules/constants.js');
        const paints=[];
        const palette=['#4e221e','#a9482c','#e8bb85','#ffe5af'];
        for(const method of ['fill','stroke']) {
            const original=CanvasRenderingContext2D.prototype[method];
            CanvasRenderingContext2D.prototype[method]=function(...args) {
                const value=method==='fill'?this.fillStyle:this.strokeStyle;
                if (this.canvas.id==='gameCanvas'&&palette.includes(value)) {
                    const m=this.getTransform();
                    const paint={value,at:performance.now(),x:m.e,y:m.f,angle:Math.atan2(m.b,m.a)};
                    paints.push(paint);
                    if(captureEnabled&&paints.length===1) queueMicrotask(()=>{paint.capture=capture();});
                }
                return original.apply(this,args);
            };
        }
        const capture=() => {
            const canvas=document.querySelector('#gameCanvas');
            const {x,y}=paints[0];
            const c=document.createElement('canvas');c.width=340;c.height=240;
            c.getContext('2d').drawImage(canvas,x-85,y-60,170,120,0,0,340,240);
            return c.toDataURL('image/png').split(',')[1];
        };
        window.qa={s,settings,gl,fx,Unit,canUnitOccupyTile,hexDistance,COMBAT_BALANCE,paints};
    },Boolean(process.env.BOH_CRIT_CAPTURE_PREFIX));
    for(let i=0;i<125;i++){
        if(await page.evaluate(()=>qa.s._ford && !qa.s._campaignSequence && !qa.s._campaignInputLock))break;
        const theater=page.locator('.iris-theatre').first();
        const skip=theater.locator('.skip'), next=theater.locator('.next');
        const btn=await skip.isVisible()?skip:await next.isVisible()?next:null;
        if(btn)await btn.click({timeout:1200}).catch(()=>{});
        else await page.waitForTimeout(100);
    }
    async function attack({type='infantry',critical=true,quiet=false,dodge=false,counterCrit=false}={}) {
        return page.evaluate(({type,critical,quiet,dodge,counterCrit})=>{
            const {s,settings,gl,fx,Unit,canUnitOccupyTile,hexDistance,COMBAT_BALANCE,paints}=qa;
            for(const fixture of qa.fixtures||[]) if(fixture.tile.unit===fixture)fixture.tile.unit=null;
            fx.clearTransientEffects();
            paints.length=0;
            settings.reducedMotion=quiet;
            s.currentCamp=s.factions.crown;
            const ground=s.tiles.filter(t=>!t.unit&&!t.isCity&&!t.isVillage&&t.camp===s.factions.crown
                && canUnitOccupyTile('infantry',t,s));
            let from,to;
            for(const a of ground) {
                const b=ground.find(t=>hexDistance(a,t)===(type==='archer'?2:1) && t.x>a.x && t.y===a.y);
                if(b){from=a;to=b;break;}
            }
            if(!from||!to) throw Error('No fixture terrain');
            const attacker=new Unit(type,s.factions.crown,from,false,'crit-live-source');
            const defender=new Unit('infantry',s.factions.guard,to,false,'crit-live-target');
            qa.fixtures=[attacker,defender];
            const threshold=COMBAT_BALANCE.float.attack.critThreshold;
            attacker._calcFloat=()=>critical?threshold+.12:1;
            defender._calcFloat=()=>counterCrit?COMBAT_BALANCE.float.counter.critThreshold+.1:1;
            defender.rollDodge=()=>dodge;
            attacker.rollDodge=()=>false;
            const before=defender.hp;
            if(!gl.getAttackableTiles(attacker).includes(to))throw Error('Fixture target not attackable');
            qa.startedAt=performance.now();
            gl.attackUnit(attacker,defender,{holdPosition:true});
            return {before,hp:defender.hp,flight:fx.getProjectileFlightMs(from.x,from.y,to.x,to.y)};
        },{type,critical,quiet,dodge,counterCrit});
    }
    const slash=await attack();
    assert.ok(slash.hp<slash.before);
    await page.waitForFunction(()=>qa.paints.some(p=>p.value==='#4e221e'));
    assert.ok(await page.evaluate(()=>qa.paints.find(p=>p.value==='#4e221e').at>=qa.startedAt+25));
    if(process.env.BOH_CRIT_CAPTURE_PREFIX) {
        const cap=await page.evaluate(()=>qa.paints[0].capture);
        await writeFile(process.env.BOH_CRIT_CAPTURE_PREFIX+'-melee.png',Buffer.from(cap,'base64'));
    }
    const shot=await attack({type:'archer'});
    assert.ok(shot.hp<shot.before);
    await page.waitForFunction(()=>qa.paints.some(p=>p.value==='#a9482c'));
    assert.ok(await page.evaluate(flight=>qa.paints.find(p=>p.value==='#a9482c').at>=qa.startedAt+flight-8,shot.flight));
    assert.ok(await page.evaluate(()=>qa.paints.every(p=>p.value!=='#4e221e')));
    if(process.env.BOH_CRIT_CAPTURE_PREFIX) {
        const cap=await page.evaluate(()=>qa.paints[0].capture);
        await writeFile(process.env.BOH_CRIT_CAPTURE_PREFIX+'-shot.png',Buffer.from(cap,'base64'));
    }
    await attack({quiet:true});
    await page.waitForFunction(()=>qa.paints.some(p=>p.value==='#e8bb85'));
    assert.ok(await page.evaluate(()=>qa.paints.every(p=>p.value==='#e8bb85')));
    await attack({critical:false,counterCrit:true});
    await page.waitForFunction(()=>qa.paints.some(p=>p.value==='#4e221e'));
    assert.ok(await page.evaluate(()=>Math.abs(qa.paints.find(p=>p.value==='#4e221e').angle)>3));
    await attack({critical:false});
    await page.waitForTimeout(400);
    assert.deepEqual(await page.evaluate(()=>qa.paints),[]);
    const dodged=await attack({type:'archer',dodge:true});
    assert.equal(dodged.hp,dodged.before);
    await page.waitForTimeout(400);
    assert.deepEqual(await page.evaluate(()=>qa.paints),[]);
    assert.deepEqual(errors,[]);
    console.log('Stage 10: native melee, ranged arrival, melee counter, reduced motion, ordinary hit and dodged shot verified');
} finally {
    await browser.close();
    await vite?.close();
}
