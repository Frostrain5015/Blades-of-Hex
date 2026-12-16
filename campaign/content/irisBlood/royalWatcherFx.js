import { getUnitVisualPos, UNIT_BADGE_CENTER_Y, UNIT_BADGE_RADIUS } from '../../../js/unitRenderer.js';

const clamp=t=>Math.max(0,Math.min(1,t));
const smooth=t=>t*t*(3-2*t);
const tau=2*Math.PI;
// Metal bezel width is .24R, not the larger reserved shield/overlay clearance.
const rimRadius=UNIT_BADGE_RADIUS*1.12;

function anchor(unit,now) {
    const {x,y}=getUnitVisualPos(unit);
    const float=unit._isDrone || unit.type==='drone' ? Math.sin(now*.0025)*3 : 0;
    return {x,y:y+UNIT_BADGE_CENTER_Y+float};
}

// Express the shot in board space, from the facing edge of one badge to the other.
// Only a live mark can read positions. A released beam is a photograph, never a
// means of following a retreating, dead or fogged enemy.
function geometry(from,to) {
    const dx=to.x-from.x,dy=to.y-from.y;
    const distance=Math.hypot(dx,dy),radius=Math.min(distance*.4,rimRadius);
    return {x:from.x,y:from.y,angle:Math.atan2(dy,dx),radius,length:distance-2*radius};
}

function glow(c,x,y,r,strength) {
    const g=c.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,'#fff9cf');
    g.addColorStop(.12,'#ffdb85');
    g.addColorStop(.34,'#ff923499');
    g.addColorStop(.67,'#ec361b42');
    g.addColorStop(1,'#df171000');
    c.save();c.globalAlpha*=strength;
    c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r);
    c.restore();
}

function glint(c,x,y,size,tilt,brightness) {
    c.save();c.translate(x,y);c.rotate(tilt);
    c.globalAlpha*=brightness;
    c.fillStyle='#fffae3';
    c.beginPath();
    c.moveTo(-size,0);c.lineTo(-.68,-.58);c.lineTo(0,-size*.55);c.lineTo(.68,-.58);
    c.lineTo(size,0);c.lineTo(.68,.58);c.lineTo(0,size*.55);c.lineTo(-.68,.58);
    c.closePath();c.fill();
    c.beginPath();c.arc(0,0,1.05,0,tau);c.fill();
    c.restore();
}

// Red glass edges, a brighter core and one travelling glint. The path passes
// over the badges but stays behind cloth, unit names and status icons.
function path(c,f) {
    const width=f.tip;
    if(width<.1) return;
    const veil=c.createLinearGradient(0,-6.45,0,6.45);
    veil.addColorStop(0,'#ca321800');
    veil.addColorStop(.31,'#ef371d65');
    veil.addColorStop(.5,'#ff943ad9');
    veil.addColorStop(.69,'#ef371d65');
    veil.addColorStop(1,'#ca321800');
    c.fillStyle=veil;c.fillRect(0,-6.45,width,12.9);
    c.beginPath();c.moveTo(0,0);c.lineTo(width,0);
    c.strokeStyle='#9f2019c2';c.lineWidth=3.44;c.stroke();
    c.strokeStyle='#ff702c';c.lineWidth=2.53;c.stroke();
    c.strokeStyle='#fff8d6';c.lineWidth=1.27;c.stroke();
    if(f.tip<f.length) {
        if (f.returning) {
            glow(c,width,0,8,.94);
            glint(c,width,0,6,.1,.98);
        } else {
            // A bright head and a short tapered wake make the direction legible
            // even during the four to six frames of the outgoing sweep.
            const tail=Math.min(18,width);
            const wake=c.createLinearGradient(width-tail,0,width,0);
            wake.addColorStop(0,'#ffc76a00');
            wake.addColorStop(.58,'#ffd47084');
            wake.addColorStop(1,'#fff2b7e8');
            c.fillStyle=wake;
            c.beginPath();c.moveTo(width-tail,0);c.lineTo(width,-2.4);
            c.lineTo(width,2.4);c.closePath();c.fill();
            glow(c,width,0,9.5,1);
            glint(c,width,0,7.8,.05,1);
        }
    } else if(!f.reduced) {
        const t=(f.sustain%1500)/1500;
        const x=width*t,alpha=.78*Math.sin(Math.PI*t);
        glow(c,x,0,4.6,alpha);
        glint(c,x,0,3.7,0,alpha);
    }
}

// Local +x points out from the badge. Light grazes the curved rim rather than
// flooding the glyph or covering the health dial with a second progress ring.
function contact(c,f,receiver) {
    const age=receiver?f.sustain:f.age;
    const flash=f.reduced || f.returning ? 0 : (1-clamp(age/(receiver ? 134 : 102)))**2;
    const shimmer=f.reduced ? 0 : Math.sin(f.age*.006+(receiver?1.4:0));
    const r=f.radius;
    const spread=(receiver ? .47 : .28)+.20*flash;
    const bright=.84+.08*shimmer;
    c.save();
    if(receiver) {
        c.translate(f.length,0);
        c.rotate(Math.PI);
        c.globalAlpha*=f.reflection;
    }
    const rim=c.createLinearGradient(0,-r*spread,0,r*spread);
    rim.addColorStop(0,'#ff922000');rim.addColorStop(.5,'#fff9ce');rim.addColorStop(1,'#ff922000');
    c.strokeStyle=rim;c.lineWidth=1.55+flash*(receiver ? 1.75 : 1.25);
    c.beginPath();c.arc(-r,0,r,-spread,spread);c.stroke();
    glow(c,0,0,(receiver?9:12)+10*flash,bright+.10*flash);
    glint(c,0,0,(receiver?5.8:8)+(receiver?8:7)*flash+.55*shimmer,receiver?1.42:.12,1);
    if(receiver) {
        // A faint reflected highlight slides across the polished glass.
        const a=.23+.09*shimmer;
        glint(c,(r-3.6)*Math.cos(a)-r,(r-3.6)*Math.sin(a),3.6+1.2*flash,a+Math.PI/2,.69);
    }
    if(flash>0) {
        c.globalAlpha*=Math.sqrt(flash);
        c.fillStyle='#fff8c2';
        for(let i=0;i<6;i++) {
            const a=(i%2?-1:1)*(.63+i*.23);
            const d=2+age*(.071+.009*(i%3));
            c.beginPath();c.arc(d*Math.cos(a),d*Math.sin(a),.54,0,tau);c.fill();
        }
    }
    c.restore();
}

// Scatter some light on the face and some beyond the bezel, but leave the
// center glyph legible. Generate the offsets once per mark: no frame jitter.
const breakScatter=[
    [-10.8,-6.4,.29],[6.0,-12.0,.78],[16.9,-1.2,.12],[-6.3,8.4,.56],[11.7,9.2,.41]
];
function makeBreak(unit,now) {
    let seed=0;
    for(const char of String(unit.id)) seed=(Math.imul(seed,31)+char.charCodeAt(0))|0;
    const noise=()=>{
        seed=(Math.imul(seed,1664525)+1013904223)|0;
        return (seed>>>0)/4294967296;
    };
    return {since:now,sparks:breakScatter.map(([x,y,phase])=>({
        x:x+(noise()-.5)*2.2,y:y+(noise()-.5)*3.2,phase:phase+noise()*.11,
        fall:7+noise()*4,period:1060+noise()*280,size:.89+noise()*.24
    }))};
}

function drawBreak(c,center,mark,now,reduced) {
    c.save();
    c.translate(center.x,center.y);
    c.lineJoin='round';
    c.lineCap='round';
    const age=Math.max(0,now-mark.since);
    for(const p of mark.sparks) {
        const t=reduced ? .5 : (age/p.period+p.phase)%1;
        const y=p.y+(t-.5)*p.fall;
        const alpha=reduced ? .88 : Math.min(1,t*4,(1-t)*4);
        c.save();c.translate(p.x,y);c.globalAlpha*=alpha;
        c.beginPath();
        c.moveTo(-2.4*p.size,-1.15*p.size);c.lineTo(0,1.57*p.size);
        c.lineTo(2.4*p.size,-1.15*p.size);
        c.lineWidth=2.55;c.strokeStyle='#6f1516';c.stroke();
        c.lineWidth=1.25;c.strokeStyle='#ffd178';c.stroke();
        c.restore();
    }
    c.restore();
}

function draw(c,f,surface) {
    c.save();
    c.translate(f.x,f.y);c.rotate(f.angle);c.translate(f.radius,0);
    c.globalAlpha*=f.opacity;
    if(surface) {
        contact(c,f,false);
        if(f.reflection>0) contact(c,f,true);
    } else path(c,f);
    c.restore();
}

// Two passes share one frame snapshot. No extra RAF, timers or queued effects.
// A retarget reels in the previous light before casting along the new bearing.
export function createWatcherLight() {
    let locked=null, started=0, flight=0, frame=null, release=null, marked=null, breakFx=null;
    function drawPath(c,now,source,target,reduced) {
        marked=target ? anchor(target,now) : null;
        if(reduced) release=null;
        if(locked!==target) {
            if(!reduced && locked && frame && !frame.returning) {
                release={...frame,start:now,duration:160+frame.tip*.34};
            }
            locked=target;
            breakFx=target ? makeBreak(target,now) : null;
            flight=0;
            started=release?release.start+release.duration:now;
        }
        if(release) {
            const t=clamp((now-release.start)/release.duration);
            if(t<1) {
                frame={...release,now,returning:true,tip:release.tip*(1-smooth(t)),
                    reflection:release.reflection*(1-clamp(t*4)),opacity:1-smooth(clamp((t-.64)/.36))};
                draw(c,frame,false);
                return;
            }
            release=null;
        }
        if(!target) { frame=null;return; }
        const track=geometry(anchor(source,now),marked);
        const age=Math.max(0,now-started);
        if(!flight) flight=74+Math.min(26,track.length*.22);
        const t=reduced?1:clamp(age/flight);
        frame={...track,now,age,reduced,opacity:1,returning:false,
            tip:track.length*(t*(1.24-.24*t)),reflection:t===1?1:0,sustain:Math.max(0,age-flight)};
        draw(c,frame,false);
    }
    function drawContacts(c,now) {
        if(!frame || frame.now!==now) return;
        draw(c,frame,true);
        if(marked) drawBreak(c,marked,breakFx,now,frame.reduced);
    }
    return {drawPath,drawContacts};
}
