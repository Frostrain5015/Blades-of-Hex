// Opt-in real-board compositor regression. Uses a disposable browser context,
// not a user save. BOH_RESULT_TEST_URL points to an already running dev server.
import assert from 'node:assert/strict';
import { createServer } from 'vite';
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
    const result=await page.evaluate(async()=>{
        const mod=path=>import(performance.getEntriesByType('resource').findLast(v=>new URL(v.name).pathname===path)?.name||path);
        const {gameState:s}=await mod('/js/state.js');
        const {settings}=await mod('/js/settingsRuntime.js');
        const {getCityPoolTile}=await mod('/rules/citySiege.js');
        const {drawFxLayer}=await mod('/js/fxRegistry.js');
        const {absorbCampaignWard}=await mod('/rules/campaignCombat.js');
        const {wardImpactContact,makeWardImpact,makeWardImpactQueue}=await mod('/campaign/content/irisBlood/griffinWardContact.js');
        const {buildGateEnvelope}=await mod('/campaign/content/irisBlood/griffinGateArt.js');
        const gate=s._griffinGate,src=gate.sites.outwork;
        const area=s.tiles.filter(t=>getCityPoolTile(t,s.tileMap)===gate.sites.barracks);
        const target=area.find(t=>t.unit&&t!==gate.sites.barracks)||area[0];
        const envelope=buildGateEnvelope(area),edge=wardImpactContact(src,target,envelope);
        const c=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
        c.canvas.width=1400;c.canvas.height=1000;
        const dx=c.canvas.width/2-src.x,dy=c.canvas.height/2-src.y;
        let shots=[],points=[];
        const oldEllipse=c.ellipse.bind(c);c.ellipse=function(x,y,r,...args){ points.push([x,y,r]);oldEllipse(x,y,r,...args); };
        function draw(at) {
            points=[];c.resetTransform();c.clearRect(0,0,c.canvas.width,c.canvas.height);
            c.translate(dx,dy);drawFxLayer('combatFx',c,at);
            const d=c.getImageData(0,0,c.canvas.width,c.canvas.height).data;
            let lit=0,sx=0,sy=0,alpha=0;
            for(let i=0;i<d.length;i+=4)if(d[i+3]>10&&d[i+2]>d[i]+6){
                lit++;const a=d[i+3],n=i/4;sx+=(n%c.canvas.width-dx)*a;sy+=(Math.floor(n/c.canvas.width)-dy)*a;alpha+=a;
            }
            return {lit,x:sx/(alpha||1),y:sy/(alpha||1),points:[...new Set(points.map(([x,y])=>x.toFixed(1)+','+y.toFixed(1)))].length};
        }
        const opts={sourceCampKey:'crown',delayMs:320};
        settings.performanceProfile='high';settings.reducedMotion=false;
        const first=performance.now()+320;
        const before=gate.sharedWard.hp;
        const used=absorbCampaignWard(s,target,target.unit,7,opts);
        for(const t of [-20,30,90,195,310,520])shots.push(draw(first+t));
        const at=performance.now()+320;
        const air=absorbCampaignWard(s,target,target.unit,7,{...opts,air:'strafe'});
        const airShot=draw(at+152);
        draw(at+520);
        settings.reducedMotion=true;
        const final=performance.now()+320;
        const last=absorbCampaignWard(s,target,target.unit,999,{...opts,air:'bomb'});
        const quiet=draw(final+82),expired=draw(final+535);
        const len=Math.hypot(edge.x-src.x,edge.y-src.y);
        const project=v=>((v.x-src.x)*(edge.x-src.x)+(v.y-src.y)*(edge.y-src.y))/(len*len);
        // Queue remains capped even for simultaneous damage and accepts the
        // same-tile director hit without a divide-by-zero or outward jump.
        const q=makeWardImpactQueue(),self=makeWardImpact(target,target,envelope,{at:0,air:true});
        for(let i=0;i<30;i++)q.push(self);
        let bounded=0;q.draw(c,65,false,()=>{bounded++;return false;});
        q.clear();q.draw(c,65,false,()=>{bounded++;return false;});
        return {used,air,last,before,after:gate.sharedWard.hp,shots:shots.map(v=>[v.lit,Number(project(v).toFixed(2)),v.points]),
            airPoints:airShot.points,quiet:quiet.points,expired:expired.lit,bounded};
    });
    assert.equal(result.used,7);assert.equal(result.air,7);assert.equal(result.last,result.before-14);assert.equal(result.after,0);
    const [delay,near,far,contact,fade,gone]=result.shots;
    assert.equal(delay[0],0);assert(near[0]>22);assert(far[1]>near[1]+.16);assert(contact[0]>10&&contact[1]>.81);
    assert(fade[0]>0);assert.equal(gone[0],0);assert.equal(near[2],0);
    assert.equal(result.airPoints,4);assert.equal(result.quiet,2);assert.equal(result.expired,0);assert.equal(result.bounded,12);
    assert.deepEqual(errors,[]);
    console.log('Real Griffin Gate contact, native delayed/air/last absorption; directed pixels, distinct ripple sites and cleanup:',JSON.stringify(result));
}finally{await browser.close();await server?.close();}
