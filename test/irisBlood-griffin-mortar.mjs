import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { createServer } from 'vite';
import { launchBrowser,skipGriffinPrologue } from './lib/helpers.mjs';
import { PETRA_FLIGHT_MS,petraArc,petraPosition } from '../campaign/content/irisBlood/griffinPetraMortarArt.js';

// The crest must remain above the target even on the very top row.
const from={x:753,y:605};
for(const to of [{x:220,y:384},{x:753,y:390},{x:802,y:14}]) {
    const arc=petraArc(from,to,0,0),at=t=>petraPosition(arc,t);
    assert.deepEqual(at(0),from);
    assert.deepEqual(at(PETRA_FLIGHT_MS),to);
    assert(at(180).y<=to.y-40);
    assert.deepEqual(at(180),at(250));
    assert(at(90).y<from.y-(from.y-arc.peakY)*.7);
    assert(at(320).y<arc.peakY+(to.y-arc.peakY)*.3);
}

const vite=await createServer({mode:'iris14-review',cacheDir:'.tmp-iris/vite-griffin-mortar',
    server:{port:0,host:'127.0.0.1',hmr:false},logLevel:'error'});
await vite.listen();
let browser;
try {
    browser=await launchBrowser();
    for(const reducedMotion of ['no-preference','reduce']) {
        const quiet=reducedMotion==='reduce',errors=[];
        const page=await browser.newPage({viewport:quiet?{width:932,height:430}:{width:1440,height:900},reducedMotion});
        page.setDefaultTimeout(60000);
        page.on('pageerror',e=>errors.push(e.message));
        await page.goto(vite.resolvedUrls.local[0]+'iris-blood?stage=iris-14',{waitUntil:'domcontentloaded'});
        await skipGriffinPrologue(page);
        await page.waitForFunction(()=>Howler.ctx.state==='running'&&Howler._howls.filter(h=>
            /\/(?:cannon|explosion)\.mp3$/.test(h._src)&&h.state()==='loaded').length===4);
        const trace=await page.evaluate(async capture=>{
            const {gameState:s}=await import('/js/state.js');
            const {playPetraSalvo}=await import('/campaign/content/irisBlood/griffinPetraSalvoFx.js');
            const {drawPetraRound,petraArc,PETRA_FLIGHT_MS}=await import('/campaign/content/irisBlood/griffinPetraMortarArt.js');
            const {getBoardCamera}=await import('/js/boardCamera.js');
            const {getFxRegistryStats,registerFxLayer}=await import('/js/fxRegistry.js');
            const {heavyCannonShells,recoils}=await import('/js/effects.js');
            const {ctx}=await import('/js/canvasRuntime.js');
            const camera=getBoardCamera(s);
            const cato=s.tiles.find(t=>t.unit?.id==='cato').unit;
            const targets=[[-2,0],[0,0],[-1,-1],[-1,1]].map(x=>s.tileMap.get(x.join(',')));
            const ordered=targets.slice().sort((a,b)=>a.x-b.x || a.y-b.y);
            const out={events:[],kick:[],hits:[],rounds:[],before:getFxRegistryStats(),images:[]};
            const arc=petraArc(cato.tile,targets[0],camera.unproject(0,0).y,0);
            // Read the actual hot core, apex and upward spray independently of
            // terrain colors. The 2x transform checks local, not screen, units.
            function probe(age,x,y,quiet=false) {
                const tile=document.createElement('canvas');
                tile.width=240;tile.height=240;
                const c=tile.getContext('2d');
                c.setTransform(2,0,0,2,120-x*2,120-y*2);
                drawPetraRound(c,arc,age,0,quiet);
                const pixels=c.getImageData(0,0,240,240).data;
                let warm=0,high=0;
                for(let i=0;i<pixels.length;i+=4) {
                    if(pixels[i+3]>65 && pixels[i]>220 && pixels[i+2]<230) {
                        warm++;
                        if(i<240*4*85)high++;
                    }
                }
                return {warm,high};
            }
            out.apex=probe(215,arc.peakX,arc.peakY);
            out.hit=probe(PETRA_FLIGHT_MS+95,arc.to.x,arc.to.y);
            out.quiet=probe(215,arc.peakX,arc.peakY,true);
            out.cold=probe(PETRA_FLIGHT_MS+551,arc.to.x,arc.to.y);
            const kick=recoils.push.bind(recoils);
            recoils.push=(...items)=>{
                out.kick.push(...items.map(r=>({x:r.x,y:r.y,t:r.startTime})));
                return kick(...items);
            };
            const play=Howl.prototype.play,start=AudioBufferSourceNode.prototype.start;
            let file='',frame=0;
            Howl.prototype.play=function(...args) {
                file=String(this._src).split('/').pop();
                try{return play.apply(this,args);}finally{file='';}
            };
            AudioBufferSourceNode.prototype.start=function(...args) {
                if(/^(cannon|explosion|heavy-cannon-|petra-)/.test(file))
                    out.events.push({file,offset:args[1],t:performance.now(),frame});
                return start.apply(this,args);
            };
            const unframe=registerFxLayer('projectiles',(c,now)=>{if(c===ctx)frame=now;},160);
            const frames=[],at=[70,205,355,493,659];
            let historical=false;
            const unwatch=registerFxLayer('projectiles',(c,now)=>{
                if(c!==ctx)return;
                historical ||= !!heavyCannonShells.length;
                if(!capture || !out.events.length || now-out.events[0].frame<at[frames.length] || frames.length>=at.length)return;
                const copy=document.createElement('canvas');
                copy.width=c.canvas.width;copy.height=c.canvas.height;
                copy.getContext('2d').drawImage(c.canvas,0,0);
                frames.push({copy,ms:Math.round(now-out.events[0].frame)});
            },210);
            camera.zoomAt(405,314,1.42);
            out.origin={...camera.view};
            out.ok=await playPetraSalvo({state:s,cato,signal:new AbortController().signal,
                pickTargets:r=>{out.rounds.push(r);return targets;},
                impact:(tile,r,i)=>out.hits.push([r,i,tile===ordered[i],out.events.length])});
            out.restored={...camera.view};
            out.historical=historical;
            unframe();unwatch();
            const controller=new AbortController();
            out.cancelled=await playPetraSalvo({state:s,cato,signal:controller.signal,
                pickTargets:()=>{queueMicrotask(()=>controller.abort());return targets;},
                impact:()=>{throw Error('cancelled shot did damage');}});
            out.after=getFxRegistryStats();
            out.images=frames.map(({copy,ms})=>({ms,data:copy.toDataURL().split(',')[1]}));
            return out;
        },!!process.env.SAVE_PETRA_FX&&!quiet);
        if(trace.images.length) {
            for(const {ms,data} of trace.images)await writeFile('.tmp-iris/mortar-'+ms+'.png',Buffer.from(data,'base64'));
            await writeFile('.tmp-iris/mortar-trace.json',JSON.stringify({...trace,images:trace.images.map(i=>i.ms)},null,2));
        }
        assert(trace.ok&&!trace.historical&&!trace.cancelled);
        assert(trace.apex.warm>1500&&trace.hit.high>250&&trace.hit.warm>1500);
        assert.equal(trace.quiet.warm+trace.cold.warm,0);
        assert.deepEqual(trace.rounds,[0,1,2]);
        assert.deepEqual(trace.hits,Array.from({length:12},(_,i)=>[i>>2,i%4,true,((i>>2)+1)*8]));
        trace.before.layers.projectiles??=0; // An emptied FX bucket stays registered.
        assert.deepEqual(trace.after,trace.before);
        for(const k of Object.keys(trace.origin))assert(Math.abs(trace.restored[k]-trace.origin[k])<.001);
        const volley=[...Array(4).fill('cannon.mp3'),...Array(4).fill('explosion.mp3')];
        assert.deepEqual(trace.events.map(e=>e.file),[...volley,...volley,...volley]);
        assert(trace.events.every(e=>e.offset===(e.file==='cannon.mp3'?.060:.040)));
        assert.equal(trace.kick.length,quiet?0:12);
        if(!quiet) {
            const fired=trace.events.filter(e=>e.file==='cannon.mp3');
            assert(trace.kick.every(({t},i)=>Math.abs(t-fired[i].t)<30));
            const kickX=trace.kick.slice(0,4).map(r=>r.x);
            assert.deepEqual(kickX,kickX.slice().sort((a,b)=>a-b));
            assert.deepEqual(trace.kick.map(r=>r.x),[...kickX,...kickX,...kickX]);
            assert.equal(new Set(trace.kick.map(r=>r.x+','+r.y)).size,4);
        }
        assert.deepEqual(errors,[]);
        const offsets=trace.events.map((e,i)=>Math.round(e.frame-trace.events[i-i%8].frame));
        console.log('Petra arcs, crest, burst, audio, recoil, zoom restore and abort:',reducedMotion,offsets);
        await page.close();
    }
} finally {await browser?.close();await vite.close();}
