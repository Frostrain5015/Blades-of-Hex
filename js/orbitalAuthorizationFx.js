import { emit } from './eventBus.js';
import { COMMANDER_WINDUP_MS, presentCommanderWindup } from './commanderImpactFx.js';
import { enqueueResultFloatText } from './floatTexts.js';

// The rules grant cards atomically at the threshold. Only the hand's presentation
// is gated; snapshots, RNG, and AI see the same hand they did before.
const boards = new WeakMap();
const SIGNAL_MS = 285;
const LABEL_GAP_MS = 104;
const REVEAL_HIGHLIGHT_MS = 475;
const easeOut = t => 1-(1-Math.min(1, Math.max(0,t)))**3;
function getBoard(state) {
    let view=boards.get(state.tiles);
    if (!view) boards.set(state.tiles,view={events:new Map(),active:[]});
    return view;
}
function clockFor(state) { return boards.get(state.tiles); }

export function presentOrbitalAuthorization(state, event, { visible = true, still = false, sourceUnit = null } = {}) {
    if (!state?.tiles || !event?.presentationEventId) return null;
    const view=getBoard(state);
    if (view.events.has(event.presentationEventId)) return null;
    const point=event.triggerTile;
    const anchor=point && Number.isFinite(point.x) && Number.isFinite(point.y);
    const impactAt=performance.now()+Math.max(0,event.delayMs||0);
    const previous=view.active.findLast(g=>g.campKey===event.campKey);
    const at=Math.max(impactAt,previous ? previous.revealAt+30:0);
    const launchAt=at+COMMANDER_WINDUP_MS;
    const revealAt=launchAt+SIGNAL_MS;
    const grant={...event, anchor:Boolean(visible&&anchor), at, launchAt, revealAt, point};
    // Snapshot replays of old matches may have no hit anchor: let the hand update
    // normally rather than inventing a receiver or playing at a random general.
    view.events.set(event.presentationEventId,grant);
    if(view.events.size>128)view.events.delete(view.events.keys().next().value);
    if(!anchor || !visible)return null;
    view.active.push(grant);
    const currentBoard=state.tiles;
    const signal={get aborted(){return state.tiles!==currentBoard;}};
    presentCommanderWindup('orbitalAuthorization',{ at, still, sourceUnit, sourceId:point.unitId, signal,
        fromX:point.x,fromY:point.y,x:point.x,y:point.y,q:point.q,r:point.r });
    const later=(when,fn)=>setTimeout(()=>{if(!signal.aborted)fn();},Math.max(0,when-performance.now()));
    later(launchAt,()=>emit('fx:orbitalAuthorizationSignal', { ...point, campKey:event.campKey }));
    later(revealAt,()=>emit('fx:orbitalAuthorizationRevealed', { ...point, campKey:event.campKey, cardsGranted:event.cardsGranted }));
    later(revealAt+LABEL_GAP_MS,()=>enqueueResultFloatText({result:'cardGained',...point},
        {gs:state,broadcast:false}));
    return grant;
}

export function getOrbitalCardGrantPose(state,campKey,index,cardEntry,now=performance.now()) {
    if ((typeof cardEntry==='object'?cardEntry?.id:cardEntry)!=='orbitalStrike')return null;
    const active=clockFor(state)?.active;
    if(!active?.length)return null;
    // Every authorized card is appended and cannot be copied or drawn normally.
    // Indexes to its left may move before reveal if the owner uses an old card.
    const hand=state.playerHands?.[campKey]||[];
    let rank=1;
    for(let i=index+1;i<hand.length;i++){
        const card=hand[i];
        if((typeof card==='object'?card?.id:card)==='orbitalStrike')rank++;
    }
    for(let i=active.length-1;i>=0;i--){
        const grant=active[i];
        if(grant.campKey!==campKey)continue;
        if(rank>grant.cardsGranted){rank-=grant.cardsGranted;continue;}
        if(now<grant.revealAt)return {hidden:true, glow:0};
        const t=(now-grant.revealAt)/REVEAL_HIGHLIGHT_MS;
        return t>=1?null:{hidden:false,glow:(1-t)**2};
    }
    return null;
}

export function drawOrbitalAuthorizationSignals(ctx,state,now,still=false) {
    const view=clockFor(state);if(!view?.active.length)return;
    view.active=view.active.filter(g=>now<g.revealAt+REVEAL_HIGHLIGHT_MS);
    for(const grant of view.active) {
        if(!grant.anchor || now<grant.launchAt || now>=grant.revealAt+130)continue;
        const age=now-grant.launchAt;
        const p=Math.min(1,age/SIGNAL_MS);
        const x=grant.point.x, y=grant.point.y-2;
        const strength=p<.72 ? easeOut(p/.12): Math.max(0,1-(age-SIGNAL_MS*.72)/(SIGNAL_MS*.28+130));
        const mat=ctx.getTransform();
        const ceiling=Math.max(620,Math.min(2400,y+mat.f/Math.max(.01,mat.d)+35));
        const height=still?235:ceiling*easeOut(p/.72), top=y-height;
        if(strength<.01||height<2)continue;
        ctx.save();ctx.globalCompositeOperation='screen';
        const beam=ctx.createLinearGradient(0,y,0,top);
        beam.addColorStop(0,'#e6feff');beam.addColorStop(.22,'#6cdeff');beam.addColorStop(.82,'#438efb');beam.addColorStop(1,'#293cd300');
        ctx.strokeStyle=beam;
        ctx.lineCap='butt';
        for (const [width,alpha] of [[26,.11],[11,.31],[5,.64],[1.8,.93]]) {
            ctx.globalAlpha=alpha*strength*(still?.58:1);ctx.lineWidth=width;
            ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x,top);ctx.stroke();
        }
        if(!still){
            for (let i=0;i<6;i++){
                const t=Math.max(0,Math.min(1,p*2.9-i*.13));
                if(t<=0||t>=1)continue;
                const yy=y-height*t;
                ctx.strokeStyle=i%2?'#bcf9ff':'#6b9fff';ctx.lineWidth=i%2?1.35:.9;
                ctx.globalAlpha=strength*(1-t)*.7;ctx.beginPath();
                ctx.moveTo(x+(i%2?1:-1)*(4+i*1.9), yy+20*(1-t));ctx.lineTo(x+(i%2?1:-1)*(2+i*.6), yy);ctx.stroke();
            }
        }
        const spark=ctx.createRadialGradient(x,y,1,x,y,25);
        spark.addColorStop(0,'#e8fdff');spark.addColorStop(.26,'#76deff');spark.addColorStop(1,'#447fff00');
        ctx.globalAlpha=strength*(1-p*.55);ctx.fillStyle=spark;
        ctx.beginPath();ctx.arc(x,y,25,0,Math.PI*2);ctx.fill();
        ctx.restore();
    }
}
