import { playSound, preloadSound } from '../../../js/audio.js';
import { getBoardCamera } from '../../../js/boardCamera.js';
import { ctx as boardCtx } from '../../../js/canvasRuntime.js';
import { triggerRecoil } from '../../../js/effects.js';
import { registerFxLayer } from '../../../js/fxRegistry.js';
import { settings } from '../../../js/settingsRuntime.js';
import { getUnitVisualPos, UNIT_BADGE_CENTER_Y, UNIT_HUD_OUTER_RADIUS } from '../../../js/unitRenderer.js';
import { isUnitWaitingForAirdrop } from '../../../rules/attackPresentation.js';
import { PETRA_GUN_GAP_MS, drawPetraRound, petraArc } from './griffinPetraMortarArt.js';
import { animate, delay } from './sequence.js';

const motion=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
const quietMotion=()=>settings.reducedMotion || !!motion?.matches;
const READY_RADIUS=6.6;
const PRIME_MS=1100;
const reloadAfterImpact=quiet=>quiet?80:145;
// Axial q alone ignores row staggering. Match the board order after the roll.
const westFirst=(a,b)=>a.x-b.x || a.y-b.y;
const projectileAudio=Object.freeze({fire:'petraFire',impact:'petraImpact'});

function drawReadySeal(ctx,unit,glow) {
    const {x,y}=getUnitVisualPos(unit);
    ctx.save();
    // The open shoulder beside the HP ring keeps the seal clear of the flag,
    // portrait, nameplate, rank and effects row above the piece.
    ctx.translate(x+UNIT_HUD_OUTER_RADIUS+READY_RADIUS, y+UNIT_BADGE_CENTER_Y);
    ctx.beginPath();
    ctx.arc(0,0,READY_RADIUS,0,2*Math.PI);
    ctx.fillStyle='#2c2017';
    ctx.fill();
    ctx.strokeStyle='#f3d48b';
    ctx.lineWidth=1;
    if(glow) {
        ctx.shadowColor='#ffba45';
        ctx.shadowBlur=glow;
    }
    ctx.stroke();
    ctx.shadowBlur=0;
    // A brass signal horn to match Adrian's active-skill symbol. Draw it
    // as vectors so the board camera never magnifies a raster emoji.
    ctx.fillStyle='#ffe6ad';
    ctx.beginPath();
    ctx.moveTo(-4.15,-1);
    ctx.lineTo(-1.85,-1);
    ctx.quadraticCurveTo(0.7,-1.15,2.75,-3.25);
    ctx.lineTo(3.7,-3.25);
    ctx.lineTo(3.7,2.45);
    ctx.lineTo(2.75,2.45);
    ctx.quadraticCurveTo(0.75,0.7,-1.85,0.7);
    ctx.lineTo(-4.15,0.7);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-2.75,0.35);
    ctx.lineTo(-1.95,2.45);
    ctx.quadraticCurveTo(-1.65,3.25,-0.65,2.95);
    ctx.lineTo(0.5,2.4);
    ctx.lineWidth=1;
    ctx.lineCap='round';
    ctx.strokeStyle='#ffe6ad';
    ctx.stroke();
    ctx.restore();
}

// The native objective ring is reserved for the main objective. Use Petra's
// gold on the flanks, clear of the battery's flag, HP and place name.
function drawReliefMarker(ctx,battery,now) {
    const {x,y}=getUnitVisualPos(battery);
    const r=UNIT_HUD_OUTER_RADIUS+2+(quietMotion()?0:1+Math.sin(now/340));
    ctx.save();
    ctx.translate(x,y+UNIT_BADGE_CENTER_Y);
    ctx.lineJoin='round';
    ctx.strokeStyle='#65370e';
    ctx.fillStyle='#ffe18a';
    ctx.lineWidth=1;
    ctx.beginPath();
    for(const side of [-1,1]) {
        ctx.moveTo(side*r,0);
        ctx.lineTo(side*(r+6),-7);
        ctx.lineTo(side*(r+5),0);
        ctx.lineTo(side*(r+6),7);
        ctx.closePath();
    }
    ctx.stroke();
    ctx.fill();
    ctx.restore();
}

export function registerPetraSalvoReady({adrian,cato,battery,underFire,visible}) {
    preloadSound(projectileAudio.fire);
    preloadSound(projectileAudio.impact);
    const units=[adrian,cato];
    return registerFxLayer('aboveUnits',(ctx,now)=>{
        if(ctx!==boardCtx)return;
        if(underFire())return drawReliefMarker(ctx,battery,now);
        if(!visible())return;
        const glow=quietMotion() ? 0 : 1.7+Math.sin(now/420)*1.25;
        for(const unit of units) {
            if(unit._campaignHidden || unit._airliftLandAt>now || unit._soulRecallLandAt>now
                || isUnitWaitingForAirdrop(unit,now))continue;
            drawReadySeal(ctx,unit,glow);
        }
    },190);
}

// Keep the battery on one presentation clock. The same frame that first
// paints a launch or a strike plays its sound, even at a low refresh rate.
function fire(shots,signal,quiet,onLand,audio=projectileAudio) {
    const lastImpact=shots.at(-1).at+shots.at(-1).flightMs;
    let remove;
    return new Promise(resolve=>{
        let fired=0,landed=0,latestFire=-Infinity,latestImpact=-Infinity;
        function finish() {
            clearTimeout(timer);
            signal?.removeEventListener('abort',finish);
            resolve();
        }
        // A suspended render loop must not strand the campaign input lock.
        const land=now=>{
            const shot=shots[landed++];
            shot.landedAt=now;
            // Don't mutate board state mid-render; commit before the next frame.
            queueMicrotask(()=>{if(!signal?.aborted)onLand(shot);});
        };
        const timer=setTimeout(()=>{
            while(landed<shots.length)land(performance.now());
            finish();
        },lastImpact-performance.now()+300);
        signal?.addEventListener('abort',finish,{once:true});
        remove=registerFxLayer('projectiles',(ctx,now)=>{
            if(ctx!==boardCtx)return;
            while(fired<shots.length && now>=shots[fired].at) {
                const {source,to}=shots[fired++];
                if(!audio.stagger || now-latestFire>=190) {
                    latestFire=now;playSound(audio.fire,{requireReady:true});
                }
                if(!quiet)triggerRecoil(source.x,source.y,to.x,to.y);
            }
            while(landed<shots.length && now>=shots[landed].at+shots[landed].flightMs) {
                land(now);
                if(!audio.stagger || now-latestImpact>=190) {
                    latestImpact=now;playSound(audio.impact,{requireReady:true});
                }
                if(landed===shots.length)finish();
            }
        },180);
    }).finally(()=>remove());
}

export async function playPetraSalvo({state,firingGuns,signal,pickTargets,impact,splashAt=()=>[]}) {
    if(signal?.aborted) return false;
    const quiet=quietMotion();
    const camera=getBoardCamera(state);
    const origin=camera && camera.view.zoom>camera.home.zoom+0.01 ? {...camera.view} : null;
    const pan=(from,to,ms)=>quiet ? camera.pan(from,to,1) : animate(ms,t=>camera.pan(from,to,t/ms),signal);
    const shots=[];
    // Keep the last flames alive during the post-impact beat, not the input
    // lock: the next target selection waits for the entire volley.
    const removeShots=registerFxLayer('projectiles',(ctx,now)=>{
        if(ctx!==boardCtx)return;
        for(const shot of shots) {
            const age=shot.landedAt===undefined ? now-shot.at : shot.flightMs+now-shot.landedAt;
            drawPetraRound(ctx,shot,age,shot.index,quiet);
        }
    },190);
    try {
        if(origin) await pan(origin,camera.home,330);
        for(let round=0;round<3;round++) {
            if(signal?.aborted) return false;
            const sources=firingGuns().map(gun=>gun.tile).sort(westFirst);
            if(!sources.length)return false;
            const targets=pickTargets(round,sources.length).slice().sort(westFirst);
            const top=camera?.unproject(0,0).y??0;
            const first=performance.now()+(quiet?100:PRIME_MS);
            const volley=sources.map((source,i)=>({
                ...petraArc({x:source.x,y:source.y-15},targets[i],top,i,quiet),
                source,splash:splashAt(targets[i]),index:i,at:first+i*PETRA_GUN_GAP_MS
            }));
            shots.push(...volley);
            await fire(volley,signal,quiet,shot=>impact(shot.to,round,shot.index));
            if(signal?.aborted) return false;
            await delay(!quiet && round===2 ? 370 : reloadAfterImpact(quiet),signal);
        }
        if(signal?.aborted) return false;
        if(origin) await pan(camera.home,origin,295);
        return !signal?.aborted;
    } finally {
        removeShots();
        if(origin) camera.pan(origin,origin,1);
    }
}

// The Yser battery uses the same impact-to-reload beat as Petra.
const fordAudio={fire:'fordMortarFire',impact:'fordMortarImpact',stagger:true};
export function preloadFordBattery() {
    preloadSound(fordAudio.fire);preloadSound(fordAudio.impact);
}
export async function playFordBattery({state,signal,plan,impact,splashAt}) {
    if(!plan.length||signal.aborted)return;
    const quiet=quietMotion(), camera=getBoardCamera(state);
    const top=camera?.unproject(0,0).y??0;
    const batches=new Map();
    for(const shot of plan) {
        if(!batches.has(shot.batch)) batches.set(shot.batch,[]);
        batches.get(shot.batch).push(shot);
    }
    const shots=[];
    const remove=registerFxLayer('projectiles',(ctx,now)=>{
        if(ctx!==boardCtx)return;
        for(const shot of shots) {
            const age=shot.landedAt===undefined ? now-shot.at : shot.flightMs+now-shot.landedAt;
            drawPetraRound(ctx,shot,age,shot.index,quiet);
        }
    },190);
    try {
        let first=performance.now()+280;
        for(const batch of batches.values()) {
            if(signal.aborted)return;
            const volley=batch.map(({gun,tile,unit,barrel})=>{
                const index=barrel,source=gun.tile,from={x:source.x,y:source.y-15};
                const arc=petraArc(from,tile,top,index,quiet);
                const flightMs=petraArc(from,tile,top,0,quiet).flightMs;
                // Keep the barrel offsets on impact, not just on firing.
                return {...arc,flightMs,crestAt:arc.crestAt*flightMs/arc.flightMs,gun,unit,source,
                    splash:splashAt(tile),index,at:first+barrel*PETRA_GUN_GAP_MS};
            });
            shots.push(...volley);
            await fire(volley,signal,quiet,impact,fordAudio);
            // Start the next firing clock only after the final shell lands.
            first=performance.now()+reloadAfterImpact(quiet);
        }
        await delay(quiet?100:220,signal);
    } finally {remove();}
}
