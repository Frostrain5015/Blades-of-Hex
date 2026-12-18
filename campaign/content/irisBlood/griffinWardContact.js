// A finite, world-space response to a confirmed absorption. No match RNG, timers,
// full-board masks, per-frame geometry searches or new permanent icon layer.
import { BOARD_RULES } from '../../../rules/constants.js';

const H=BOARD_RULES.hexSize, TAU=Math.PI*2;
const clamp=n=>Math.max(0,Math.min(1,n));
const out=n=>1-(1-clamp(n))**2;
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

// Freeze a small exact polyline on each side of contact; illumination actually
// turns the hex corners rather than painting an unrelated circle over the edge.
function edgeWalk(hit,direction) {
    const pts=[{x:hit.x,y:hit.y,d:0}],loop=hit.ward.loop;
    let i=hit.index+(direction>0?1:0),d=0;
    for(let n=0;n<=loop.length&&d<H*1.65;n++,i+=direction) {
        const p=loop[(i+loop.length)%loop.length];
        d+=distance(pts.at(-1),p);
        if(d>pts.at(-1).d+.0001)pts.push({x:p.x,y:p.y,d});
    }
    return pts;
}
const splashes=[
    [-.31,-.12,0,.37],[.25,-.27,38,.31],[.36,.21,78,.39],[-.13,.31,104,.29]
];

export function makeWardImpact(source,target,envelopes,{air=false,at=0}={}) {
    if(![source?.x,source?.y,target?.x,target?.y,at].every(Number.isFinite))return null;
    const edge=wardImpactContact(source,target,envelopes);
    if(!edge)return null;
    const length=distance(source,edge);
    const travel=100+Math.min(75,length*.15);
    const sequence=(17*(target.q||0)+23*(target.r||0)+Math.floor(at*.071))%32;
    const angle=sequence*TAU/32,sa=Math.sin(angle),ca=Math.cos(angle);
    return {at,x:source.x,y:source.y,tx:target.x,ty:target.y,angle:Math.atan2(edge.y-source.y,edge.x-source.x),
        length,travel,end:at+Math.max(travel+245,air?470:0),
        width:Math.min(13,6+length*.038),ward:edge.ward,sides:[edgeWalk(edge,-1),edgeWalk(edge,1)],
        drops:air?splashes.map(([x,y,delay,size])=>({x:target.x+H*(x*ca-y*sa),y:target.y+H*(x*sa+y*ca),
            delay,reach:H*size})):null,source,target};
}

// One weakly bowed transverse crest carried by a broad, translucent ribbon of
// glass. The widest part is at the vanishing front. No needle-like projectile.
function transfer(c,v,ms) {
    const p=clamp(ms/v.travel),head=v.length*(1-(1-p)**1.4);
    const tail=Math.max(0,head-Math.min(72,16+v.length*.46));
    const light=clamp(ms/22)*(1-clamp((ms-v.travel)/52));
    if(light<=0||head<=tail)return;
    const width=v.width*(.48+.52*p),span=head-tail;
    c.save();c.translate(v.x,v.y);c.rotate(v.angle);c.globalAlpha*=light;
    c.beginPath();c.moveTo(tail,0);
    c.quadraticCurveTo(tail+span*.6,-width*.22,head-width*.36,-width);
    c.quadraticCurveTo(head+width*.41,0,head-width*.36,width);
    c.quadraticCurveTo(tail+span*.64,width*.29,tail,0);
    c.fillStyle='#66b3f740';c.fill();
    c.beginPath();c.moveTo(tail+span*.18,0);
    c.quadraticCurveTo(tail+span*.81,-width*.12,head-width*.13,-width*.73);
    c.quadraticCurveTo(head+width*.28,0,head-width*.13,width*.73);
    c.quadraticCurveTo(tail+span*.78,width*.15,tail+span*.18,0);
    c.fillStyle='#adf0ff56';c.fill();
    c.beginPath();c.moveTo(head-width*.36,-width);
    c.quadraticCurveTo(head+width*.41,0,head-width*.36,width);
    paint(c,'#9adfffc2',2.15);paint(c,'#def9ffdf',.75);
    c.restore();
}

function traceSide(c,side,limit) {
    c.moveTo(side[0].x,side[0].y);
    for(let i=1;i<side.length;i++){
        const a=side[i-1],b=side[i];
        if(b.d<limit){c.lineTo(b.x,b.y);continue;}
        const p=clamp((limit-a.d)/(b.d-a.d));
        c.lineTo(a.x+(b.x-a.x)*p,a.y+(b.y-a.y)*p);
        break;
    }
}
function rim(c,v,ms,quiet){
    const time=ms-(quiet?0:v.travel-20);
    if(time<0||time>245)return;
    const level=(quiet?.63:1)*clamp((time+4)/28)*(1-clamp((time-55)/190))**1.55;
    const limit=quiet?H*.64:H*(.14+1.44*out(time/158));
    c.save();c.globalAlpha*=level;c.lineCap='round';c.lineJoin='round';
    if(v.ward.path)c.clip(v.ward.path);
    else {
        const [first,...points]=v.ward.loop;
        c.beginPath();c.moveTo(first.x,first.y);
        for(const p of points)c.lineTo(p.x,p.y);
        c.closePath();c.clip();
    }
    c.beginPath();for(const side of v.sides)traceSide(c,side,limit);
    paint(c,'#49acff21',16);paint(c,'#87e6ff62',7);paint(c,'#c4f4ffb0',3);paint(c,'#efffffee',1.65);
    c.restore();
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
    if(!quiet)transfer(c,v,ms);
    rim(c,v,ms,quiet);droplets(c,v,ms,quiet);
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
