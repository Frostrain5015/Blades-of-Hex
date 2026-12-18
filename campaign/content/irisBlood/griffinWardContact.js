// A finite, world-space response to a confirmed absorption. No match RNG, timers,
// full-board masks, per-frame geometry searches or new permanent icon layer.
import { BOARD_RULES } from '../../../rules/constants.js';
import { makeGriffinArtwork, paintWardGlow } from './griffinGateArt.js';

const H=BOARD_RULES.hexSize, TAU=Math.PI*2;
const clamp=n=>Math.max(0,Math.min(1,n));
const out=n=>1-(1-clamp(n))**2;
const ease=n=>{const p=clamp(n);return p*p*(3-2*p);};
const fade=(ms,open,hold,close)=>ease(ms/open)*(1-ease((ms-hold)/(close-hold)));
const cross=(ax,ay,bx,by)=>ax*by-ay*bx;
const MAX_CONTACTS=12;
const paint=(c,color,width)=>{c.strokeStyle=color;c.lineWidth=width;c.stroke();};
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);

function inside(loop,{x,y}) {
    let hit=false;
    for(let i=0,j=loop.length-1;i<loop.length;j=i++) {
        const a=loop[i],b=loop[j];
        if((a.y>y)!==(b.y>y)&&x<(b.x-a.x)*(y-a.y)/(b.y-a.y)+a.x)hit=!hit;
    }
    return hit;
}

// The receiver can be deep inside a concave court, on a detached ward, or
// sitting on the emitter itself. Find the FIRST exit beyond the actual receiver
// in the arriving direction, never the near shore of an entirely different ward.
export function wardImpactContact(source,target,envelopes) {
    if(!source||!target||!envelopes?.length)return null;
    const distanceToUnit=distance(source,target);
    const dx=distanceToUnit>.01?(target.x-source.x)/distanceToUnit:.82;
    const dy=distanceToUnit>.01?(target.y-source.y)/distanceToUnit:-Math.sqrt(1-.82**2);
    let best=null;
    for(const ward of envelopes){
        if(!inside(ward.loop,target))continue;
        const {loop}=ward;
        for(let i=0;i<loop.length;i++){
            const a=loop[i],b=loop[(i+1)%loop.length],ex=b.x-a.x,ey=b.y-a.y;
            const det=cross(dx,dy,ex,ey);
            if(Math.abs(det)<1e-6)continue;
            const ax=a.x-target.x,ay=a.y-target.y;
            const t=cross(ax,ay,ex,ey)/det,u=cross(ax,ay,dx,dy)/det;
            if(t<-.002||u<-.001||u>1.001||best&&t>=best.t)continue;
            best={ward,index:i,t,x:target.x+dx*t,y:target.y+dy*t};
        }
    }
    return best;
}

const splashes=[
    [-.31,-.12,0,.37],[.25,-.27,38,.31],[.36,.21,78,.39],[-.13,.31,104,.29]
];

export function makeWardImpact(source,target,envelopes,{air=false,at=0}={}) {
    if(![source?.x,source?.y,target?.x,target?.y,at].every(Number.isFinite))return null;
    const edge=wardImpactContact(source,target,envelopes);
    if(!edge)return null;
    const length=distance(source,edge);

    const sequence=(17*(target.q||0)+23*(target.r||0)+Math.floor(at*.071))%32;
    const angle=sequence*TAU/32,sa=Math.sin(angle),ca=Math.cos(angle);
    return {at,x:source.x,y:source.y,angle:Math.atan2(edge.y-source.y,edge.x-source.x),
        length,span:distance(source,target),end:at+(air?470:390),
        width:Math.min(H*.92,H*.59+length*.038),edge,
        drops:air?splashes.map(([x,y,delay,size])=>({x:target.x+H*(x*ca-y*sa),y:target.y+H*(x*sa+y*ca),
            delay,reach:H*size})):null,source,target};
}

function clipWard(c,{path,loop}) {
    if(path)c.clip(path);
    else {
        c.beginPath();c.moveTo(loop[0].x,loop[0].y);
        for(let i=1;i<loop.length;i++)c.lineTo(loop[i].x,loop[i].y);
        c.closePath();c.clip();
    }
}

const veilStops={
    brace:[[0,'#b4edff64'],[.33,'#a9e5ff69'],[.61,'#76cfff43'],[.83,'#569be523'],[1,'#569be500']],
    body:[[0,'#82c9f556'],[.46,'#82cbff4c'],[.71,'#60b9fb30'],[1,'#60b9fb00']],
    fold:[[0,'#b4edff59'],[.5,'#88d8ff25'],[1,'#72bcf200']]
};
const veils=new Map();
function drawVeil(c,key) {
    const fill=(ctx,size)=>{
        const gradient=ctx.createRadialGradient(0,0,0,0,0,size);
        for(const [at,color] of veilStops[key])gradient.addColorStop(at,color);
        ctx.fillStyle=gradient;ctx.fillRect(-size,-size,size*2,size*2);
    };
    if(!veils.has(key))veils.set(key,makeGriffinArtwork(-24,-24,24,24,ctx=>fill(ctx,24)));
    const tile=veils.get(key);
    if(tile)c.drawImage(tile.bitmap,-1,-1,2,2);
    else fill(c,1);
}

// The stress patch starts at the defended spot. It opens sideways like a
// membrane shouldering a blow, staying tied to the same contact throughout.
function brace(c,v,ms,quiet) {
    const level=(quiet?.68:1)*fade(ms,30,88,quiet?205:294);
    if(level<=0)return;
    const {target,edge}=v,stretch=quiet?.9:.64+.52*out(ms/135);
    const reach=H*.94;
    c.save();clipWard(c,edge.ward);c.globalAlpha*=level;
    c.translate(target.x+(edge.x-target.x)*.24,target.y+(edge.y-target.y)*.24);
    c.rotate(v.angle);c.scale(.72*reach,stretch*reach);drawVeil(c,'brace');
    c.restore();
}

// Only after the hit snugs the glass down does the support become visible.
// This whole band opens in place from BOTH anchors. Two opposing soft lobes
// redistribute the light; there is no moving cap, hard silhouette or tail.
function distribute(c,v,ms) {
    const t=ms-29;
    const light=fade(t,61,108,322);
    if(light<=0||v.span<H*.56)return;
    const width=v.width*(.78+.22*out(t/116)),span=v.span;
    c.save();clipWard(c,v.edge.ward);c.translate(v.x,v.y);c.rotate(v.angle);
    c.scale(span*.5,width);c.globalAlpha*=light;
    c.save();c.translate(1,0);drawVeil(c,'body');c.restore();
    // Softest illumination rises toward the strained end. Its progression is
    // an intensity change on the stationary pane, not a streak on the move.
    for(const side of [-1,1]){
        const swell=out((t-15)/124);
        c.save();c.translate(1.25+side*.17,side*(.22+.19*swell));c.rotate(side*.24);
        c.scale(.83,.43+.13*swell);c.globalAlpha*=.72;
        drawVeil(c,'fold');c.restore();
    }
    c.restore();
}

function rim(c,v,ms,quiet){
    const time=ms-(quiet?0:8);
    if(time<0||time>245)return;
    const level=(quiet?.63:.82)*fade(time,24,69,245);
    if(level<=0)return;
    const reach=H*1.8;
    if(!v.contactCanvas) {
        const dim=Math.ceil(reach*2);
        const surface=typeof OffscreenCanvas==='function'?new OffscreenCanvas(dim,dim):document.createElement('canvas');
        surface.width=surface.height=dim;
        v.contactCanvas=surface.getContext('2d');
    }
    const b=v.contactCanvas;
    if(!b)return;
    const {x,y,ward}=v.edge,left=x-reach,top=y-reach;
    const r=quiet?H*.75:H*(.45+1.17*out(time/161));
    b.resetTransform();b.clearRect(0,0,b.canvas.width,b.canvas.height);
    b.save();b.translate(-left,-top);
    const glow=b.createRadialGradient(x,y,0,x,y,r);
    glow.addColorStop(0,'#ffffffff');glow.addColorStop(.52,'#ffffffbb');glow.addColorStop(1,'#ffffff00');
    b.fillStyle=glow;b.fillRect(x-r,y-r,2*r,2*r);
    b.globalCompositeOperation='source-in';paintWardGlow(b,ward);
    b.restore();
    // Local strain illuminates the SAME soft band, not a temporary
    // white stroke superimposed on its contour.
    c.save();c.globalCompositeOperation='screen';c.globalAlpha*=level;
    c.drawImage(b.canvas,left,top);c.restore();
}
// Direct aircraft contact makes several small displaced surface disturbances,
// not one explosion over the entire victim. Airborne glints fall back into the
// leading lip; the nested recovery ring remains a flat, fading blue reflection.
function droplets(c,v,ms,quiet) {
    if(!v.drops)return;
    c.save();c.lineJoin='round';
    for(let i=0;i<(quiet?2:v.drops.length);i++){
        const d=v.drops[i],p=(ms-(quiet?0:d.delay))/(quiet?225:355);
        if(p<0||p>=1)continue;
        const radius=quiet?d.reach*.6:1.15+d.reach*out(p);
        c.save();c.globalAlpha*=(quiet?.57:1)*(1-p)**1.3;
        c.beginPath();c.ellipse(d.x,d.y,radius,radius*.86,0,0,TAU);
        paint(c,'#216ba8b0',2.7);paint(c,'#96e6ffef',1.35);
        if(!quiet) {
            c.beginPath();c.ellipse(d.x,d.y,radius,radius*.86,0,Math.PI*1.1,Math.PI*1.65);
            paint(c,'#efffffed',1.25);
            if(p>.18) {
                const r=1+d.reach*.67*out((p-.18)/.82);
                c.beginPath();c.ellipse(d.x,d.y,r,r*.86,0,0,TAU);paint(c,'#73cfffad',.8);
            }
        }
        c.restore();
    }
    c.restore();
}

export function drawWardImpact(c,v,now,quiet=false) {
    if(now<v.at||now>=v.end)return;
    const ms=now-v.at;
    if(!quiet)distribute(c,v,ms);
    brace(c,v,ms,quiet);rim(c,v,ms,quiet);droplets(c,v,ms,quiet);
}

export function makeWardImpactQueue() {
    const active=[];
    return {
        push(effect){if(!effect)return; if(active.length>=MAX_CONTACTS)active.shift();active.push(effect);},
        draw(c,now,quiet,visible){
            // In-place compaction. No idle board traversal or screen-sized
            // surface allocation, even when using trigger-heavy aircraft fire.
            let write=0;
            for(const v of active) {
                if(now>=v.end)continue;
                active[write++]=v;
                if(now>=v.at&&(!visible||visible(v,now)))drawWardImpact(c,v,now,quiet);
            }
            active.length=write;
        },
        clear(){active.length=0;}
    };
}
