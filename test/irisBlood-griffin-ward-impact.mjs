// Opt-in real-board compositor regression. Uses a disposable browser context,
// not a user save. BOH_RESULT_TEST_URL points to an already running dev server.
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { mkdir } from 'node:fs/promises';
import {launchBrowser,skipGriffinPrologue} from './lib/helpers.mjs';

const local=process.env.BOH_RESULT_TEST_URL;
const server=local?null:await createServer({mode:'iris14-review',server:{host:'127.0.0.1',hmr:false},logLevel:'error'});
await server?.listen();
const browser=await launchBrowser();
try {
    const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'no-preference'});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>performance.setResourceTimingBufferSize(8192));
    await page.goto(new URL('/iris-blood?stage=iris-14',local||server.resolvedUrls.local[0]).href);
    await skipGriffinPrologue(page);
    // The live renderer, not merely an offscreen artwork sample, must paint
    // panes after real pawn art and before the original flag/label layer.
    const layerOrder=await page.evaluate(async()=> {
        const mod=path=>import(performance.getEntriesByType('resource').findLast(v=>new URL(v.name).pathname===path)?.name||path);
        const {gameState:s}=await mod('/js/state.js');
        const {registerFxLayer}=await mod('/js/fxRegistry.js');
        const bossTile=s._griffinGate.boss.tile,entries=[];
        const drawUnit=bossTile.drawUnit,drawFlag=bossTile.drawFlagFinial;
        return new Promise((resolve,reject)=>{
            let before,after,painted=false;
            const sample=c=>{
                const m=c.getTransform();
                window.wardProbeTransform=[m.a,m.b,m.c,m.d,m.e,m.f];
                const x=Math.round(m.a*bossTile.x+m.c*bossTile.y+m.e),y=Math.round(m.b*bossTile.x+m.d*bossTile.y+m.f);
                return [...c.getImageData(x-3,y-3,7,7).data];
            };
            function finish(error) {
                clearTimeout(timeout);offBefore();offAfter();
                bossTile.drawUnit=drawUnit;bossTile.drawFlagFinial=drawFlag;
                if(error)reject(error);
                else resolve({entries,painted,changed:before.some((byte,i)=>byte!==after[i]),
                    mean:before.reduce((sum,byte,i)=>sum+Math.abs(byte-after[i]),0)/before.length});
            }
            const offBefore=registerFxLayer('wardGlass',c=>{entries.push('before-glass');before=sample(c);},20);
            const offAfter=registerFxLayer('wardGlass',c=>{entries.push('after-glass');after=sample(c);},400);
            bossTile.drawUnit=function(...args){entries.push('pawn');painted=true;return drawUnit.apply(this,args);};
            bossTile.drawFlagFinial=function(...args){entries.push('flag');if(after)finish();return drawFlag.apply(this,args);};
            const timeout=setTimeout(()=>finish(new Error('No native Griffin ward draw')),2000);
        });
    });
    assert.deepEqual(layerOrder.entries,['pawn','before-glass','after-glass','flag']);
    assert(layerOrder.painted&&layerOrder.changed&&layerOrder.mean<24,JSON.stringify(layerOrder));
    const result=await page.evaluate(async(saveFrames)=>{
        const mod=path=>import(performance.getEntriesByType('resource').findLast(v=>new URL(v.name).pathname===path)?.name||path);
        const {gameState:s}=await mod('/js/state.js');
        const {settings}=await mod('/js/settingsRuntime.js');
        const {ctx}=await mod('/js/canvasRuntime.js');
        const {getCityPoolTile}=await mod('/rules/citySiege.js');
        const {drawFxLayer}=await mod('/js/fxRegistry.js');
        const {presentCampaignWardBlock}=await mod('/js/wardBlockPresentation.js');
        const {wardImpactContact,makeWardImpact,makeWardImpactQueue}=await mod('/campaign/content/irisBlood/griffinWardContact.js');
        const {buildGateEnvelope}=await mod('/campaign/content/irisBlood/griffinGateArt.js');
        const gate=s._griffinGate,src=gate.sites.barracks;
        const area=s.tiles.filter(t=>getCityPoolTile(t,s.tileMap)===gate.sites.barracks);
        const target=area.find(t=>t.unit&&t!==gate.sites.barracks)||area[0];
        const envelope=buildGateEnvelope(area),edge=wardImpactContact(src,target,envelope);
        const c=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
        c.canvas.width=1400;c.canvas.height=1000;
        const dx=c.canvas.width/2-src.x,dy=c.canvas.height/2-src.y;
        const normal={x:(edge.x-src.x)/Math.hypot(edge.x-src.x,edge.y-src.y),y:(edge.y-src.y)/Math.hypot(edge.x-src.x,edge.y-src.y)};
        const length=Math.hypot(edge.x-src.x,edge.y-src.y);
        const mask=new OffscreenCanvas(c.canvas.width,c.canvas.height).getContext('2d',{willReadFrequently:true});
        mask.translate(dx,dy);mask.fill(edge.ward.path);
        const cover=mask.getImageData(0,0,c.canvas.width,c.canvas.height).data;
        let shots=[],points=[],strokes=0;
        const oldEllipse=c.ellipse.bind(c);c.ellipse=function(x,y,r,...args){ points.push([x,y,r]);oldEllipse(x,y,r,...args); };
        const oldStroke=c.stroke.bind(c);c.stroke=function(...args){strokes++;oldStroke(...args);};
        function draw(at) {
            points=[];strokes=0;c.resetTransform();c.clearRect(0,0,c.canvas.width,c.canvas.height);
            c.translate(dx,dy);drawFxLayer('combatFx',c,at);
            const d=c.getImageData(0,0,c.canvas.width,c.canvas.height).data;
            let lit=0,localInk=0,supportInk=0,midSpan=0,outsideInk=0;
            for(let i=0;i<d.length;i+=4)if(d[i+3]>10&&d[i+2]>d[i]+6){
                lit++;if(!cover[i+3])outsideInk++;const n=i/4,x=n%c.canvas.width-dx,y=Math.floor(n/c.canvas.width)-dy;
                const u=((x-src.x)*normal.x+(y-src.y)*normal.y)/length;
                if(Math.hypot(x-target.x,y-target.y)<25)localInk++;
                if(u>.1&&u<.36)supportInk++;
                if(u>=.31&&u<=.41&&Math.abs((x-src.x)*normal.y-(y-src.y)*normal.x)>8)midSpan++;
            }
            return {lit,localInk,supportInk,midSpan,strokes,outsideInk,
                points:[...new Set(points.map(([x,y])=>x.toFixed(1)+','+y.toFixed(1)))].length};
        }
        const frames={};
        const snap=(name,at)=>{
            const canvas=document.createElement('canvas');
            canvas.width=ctx.canvas.width;canvas.height=ctx.canvas.height;
            const brush=canvas.getContext('2d');
            brush.setTransform(...window.wardProbeTransform);
            drawFxLayer('combatFx',brush,at);
            frames[name]=canvas.toDataURL('image/png');
        };
        const block=air=>presentCampaignWardBlock(s,target,320,{air}).wardBlocked;
        settings.performanceProfile='high';settings.reducedMotion=false;
        const first=performance.now()+320;
        const before=gate.personalWard.hp;
        const used=block(false);
        for(const t of [-20,26,105,192,275,520])shots.push(draw(first+t));
        if(saveFrames)for(const [name,time] of [['brace',26],['share',105],['fade',275]])snap(name,first+time);
        const at=performance.now()+320;
        const air=block('strafe');
        const airShot=draw(at+152);
        draw(at+520);
        settings.reducedMotion=true;
        const final=performance.now()+320;
        const last=block('bomb');
        const quiet=draw(final+82),expired=draw(final+535);
        // Queue remains capped even for simultaneous damage and accepts the
        // same-tile director hit without a divide-by-zero or outward jump.
        const q=makeWardImpactQueue(),self=makeWardImpact(target,target,envelope,{at:0,air:true});
        for(let i=0;i<30;i++)q.push(self);
        let bounded=0;q.draw(c,65,false,()=>{bounded++;return false;});
        q.clear();q.draw(c,65,false,()=>{bounded++;return false;});
        const {left,top,width,height}=ctx.canvas.getBoundingClientRect();
        return {used,air,last,before,after:gate.personalWard.hp,shots,frames,clip:{left,top,width,height},
            airPoints:airShot.points,quiet:quiet.points,expired:expired.lit,bounded};
    },process.env.BOH_WARD_SNAPSHOTS==='1');
    const {frames,clip,...metrics}=result;
    if(Object.keys(frames).length){
        await mkdir('.tmp-iris',{recursive:true});
        const baseline='data:image/png;base64,'+(await page.screenshot({scale:'css'})).toString('base64');
        await page.evaluate(async({baseline,clip})=>{
            const base=document.createElement('img'),overlay=document.createElement('img');
            base.style='position:fixed;inset:0;width:100vw;height:100vh;z-index:2147483646;pointer-events:none';
            overlay.style=`position:fixed;left:${clip.left}px;top:${clip.top}px;width:${clip.width}px;height:${clip.height}px;z-index:2147483647;pointer-events:none`;
            document.body.append(base,overlay);base.src=baseline;
            await base.decode();window.wardProbeOverlay=overlay;
        },{baseline,clip});
        for(const [name,src] of Object.entries(frames)){
            await page.evaluate(async src=>{window.wardProbeOverlay.src=src;await window.wardProbeOverlay.decode();},src);
            await page.screenshot({path:'.tmp-iris/iris14-ward-'+name+'.png',scale:'css'});
        }
    }
    assert.equal(result.used,true);assert.equal(result.air,true);assert.equal(result.last,true);assert.equal(result.before,0);assert.equal(result.after,0);
    const [delay,brace,shared,settle,fade,gone]=result.shots;
    assert.equal(delay.lit,0);assert(brace.localInk>60&&brace.supportInk===0,JSON.stringify(brace));
    assert(shared.supportInk>70&&shared.localInk>180&&shared.midSpan>15,JSON.stringify(shared));
    assert(settle.supportInk>25&&settle.localInk>40,JSON.stringify(settle));
    assert(fade.lit<shared.lit*.65&&gone.lit===0,JSON.stringify([fade,gone]));
    assert(result.shots.every(frame=>frame.strokes===0&&frame.points===0),'absorption is filled glass, never a bolt outline or dot');
    assert(result.shots.every(frame=>frame.outsideInk===0),'the stressed patch and connecting glass cannot light adjacent hexes');
    assert.equal(result.airPoints,4);assert.equal(result.quiet,2);assert.equal(result.expired,0);assert.equal(result.bounded,12);
    assert.deepEqual(errors,[]);
    console.log('Real Griffin Gate contact, delayed impermeable shield blocks and air contact; brace-first stationary membrane, air ripple sites and cleanup:',JSON.stringify(metrics));
}finally{await browser.close();await server?.close();}
