// 摄政威压 · the regent's rising signal returns as one heavy column per
// victim. Draw in board space; only the flow changes allegiance and flags.
import { UNIT_BADGE_CENTER_Y } from '../../../js/unitBadgeRenderer.js';
import { UNIT_FLAG_LAYOUT } from '../../../js/flagLayout.js';
import { drawSkyRay, quietSky, skyFrame, skyPass } from './skyFlight.js';

const step=(t,start,ms)=>Math.max(0,Math.min(1,(t-start)/ms));
export const PILLAR_RELEASE=270;
export const PILLAR_IMPACT=585;
const REVEAL_DURATION=135;
export const PILLAR_END=1280;
export const SMOKE_END=1510;
export const PILLAR_DURATION=1780;

const aperture=UNIT_BADGE_CENTER_Y-UNIT_FLAG_LAYOUT.poleTop+9;

export function planPillars(source,targets,view) {
    const quiet=quietSky();
    const origin={x:source.x,y:source.y+UNIT_BADGE_CENTER_Y};
    const marks=targets.map(({x,y},i)=>({x,y:y+UNIT_BADGE_CENTER_Y,seed:i*7+x*.013+y*.031}));
    // Keep a manually composed shot if everyone fits. Otherwise include the
    // caster, both victims and a stretch of clear sky above the highest one.
    const xs=[origin.x,...marks.map(m=>m.x)],ys=[origin.y,...marks.map(m=>m.y)];
    const frame=quiet ? null : skyFrame(
        {x:Math.min(...xs),y:Math.min(...ys)},{x:Math.max(...xs),y:Math.max(...ys)},view,160);
    return {origin,marks,quiet,frame};
}

function bloom(c,x,y,r,core,edge) {
    const g=c.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,core); g.addColorStop(.46,edge); g.addColorStop(1,'#6508bd00');
    c.fillStyle=g; c.fillRect(x-r,y-r,2*r,2*r);
}

// A dark shaft between two incandescent seams. The whole shaft follows its
// leading point down, then recedes from the unit first. The badge and flag
// emerge together while the upper shaft is still very much present.
function pillar(c,mark,t) {
    const {x,y,seed}=mark;
    const top=skyPass(c,mark,0,false).y;
    const fall=step(t,PILLAR_RELEASE,PILLAR_IMPACT-PILLAR_RELEASE);
    const head=top+(y-top)*fall*(.55+.45*fall);
    const hit=step(t,PILLAR_IMPACT,165);
    // The ray must actually reach its target on impact before the lower
    // edge can lift away; shrinking during the descent would fake the hit.
    const reveal=step(t,PILLAR_IMPACT,REVEAL_DURATION);
    const decay=step(t,PILLAR_END-180,180);
    const width=(.8+.2*fall+.18*Math.sin(hit*Math.PI))*(1-.52*reveal)*(1-.24*decay);
    const foot=head-aperture*reveal;
    c.save();
    c.globalAlpha*=1-decay;
    c.translate(x,foot); c.scale(width,1);
    const h=foot-top;
    // Mask the glowing debris and the column alike; otherwise long ray tails
    // would overdraw the newly committed faction's small flag on some frames.
    c.beginPath(); c.rect(-70,-h-6,140,h+6); c.clip();
    const drawBody=()=>{
        const body=c.createLinearGradient(-46,0,46,0);
        for(const [d,color] of [[0,'#7e16e000'],[.18,'#6426c680'],[.26,'#961fffcf'],
            [.31,'#e7bcff'],[.335,'#9227f6'],[.39,'#2c0348'],[.5,'#0e021c']]) {
            body.addColorStop(d,color);
            if(d<.5) body.addColorStop(1-d,color);
        }
        c.fillStyle=body;
    };
    drawBody();
    if(!reveal || h<48) c.fillRect(-46,-h,92,h);
    else {
        // Pinch the exposed end rather than hard-cut a rectangle above the
        // flag; strength higher up remains constant until actual dissipation.
        const tip=25*reveal;
        c.fillRect(-46,-h,92,h-tip);
        for(let i=0;i<6;i++) {
            const level=(6-i)/6;
            c.save(); c.scale(.32+.68*level,1); c.globalAlpha*=level;
            drawBody(); c.fillRect(-46,-tip*level,92,tip/6+.35);
            c.restore();
        }
    }
    // Curling black-violet vapour, drifting downward over the core and
    // feathering the outer edges. No random numbers from the battle RNG.
    const rows=Math.ceil(h/48);
    for(let i=0;i<rows;i++) {
        const u=((i+(t-PILLAR_RELEASE)/187)%rows)*48;
        const side=i%2?1:-1, drift=Math.sin(seed+i*4.1+t/127);
        bloom(c,side*(21+drift*6),-u,22+5*drift,'#270548c4','#5806a163');
        bloom(c,drift*6,-u,11,'#721198b3','#3e00685e');
    }
    // Parallel fine rays stream down either side of the black centre.
    for(let i=0;i<12;i++) {
        const side=i%2?1:-1;
        const dx=side*(10+((i*11)%22)+3*Math.sin(seed+i*5.4+t/143));
        const tip=-((i*.618+t/355+Math.abs(seed))%1)*h;
        const tail=tip-44-((i*19)%76);
        const glint=c.createLinearGradient(dx,tip,dx,tail);
        glint.addColorStop(0,'#f4dfffed'); glint.addColorStop(1,'#963dff00');
        c.fillStyle=glint; c.fillRect(dx,tail,i%3?.95:1.75,tip-tail);
    }
    c.restore();
    if(reveal>=1) return;
    // One compressed flash at contact, never a spreading ring.
    c.save(); c.translate(x,head); c.scale(width,1);
    c.globalAlpha*=(1-decay)*(1-reveal);
    c.save(); c.scale(1,.37);
    bloom(c,0,0,48+15*Math.sin(hit*Math.PI),'#edcfff','#9a31ffca');
    c.restore();
    if(hit>0 && hit<1) {
        c.globalAlpha*=1-hit;
        c.beginPath(); c.moveTo(-58,0); c.lineTo(-5,-4); c.lineTo(0,-47);
        c.lineTo(5,-4); c.lineTo(58,0); c.lineTo(4,4); c.lineTo(0,13);
        c.lineTo(-4,4); c.closePath(); c.fillStyle='#f6e2ff'; c.fill();
    }
    c.restore();
}

// Interleave a dark trailing plume and a narrow, illuminated curl. Their
// edges part over the badge as they rise and thin out, never a solid mask.
function smoke(c,seed,p,quiet,reveal) {
    c.save();
    c.globalAlpha*=step(p,0,.17)*(1-step(p,.5,.5));
    if(reveal) {
        // Peel the nearest smoke up behind the newly purple flagpole.
        // Leave the higher trail instead of hiding the allegiance change.
        c.beginPath(); c.rect(-63,-158,126,158-aperture*reveal); c.clip();
        c.globalAlpha*=1-.35*reveal;
    }
    const rise=quiet ? .44 : p;
    const count=quiet?4:14;
    for(let i=0;i<count;i++) {
        const h=(i+1)/count, side=i%2 ? 1:-1;
        const roll=seed+rise*4+h*4.7;
        const x=side*(7+6*Math.sin(roll))+7*Math.cos(roll*.81);
        const y=11-14*rise-h*(19+74*rise)+4*Math.sin(roll);
        const r=(19+6*Math.cos(i*7.2+seed))*(.86+.42*rise-.27*h);
        const g=c.createRadialGradient(x,y,0,x,y,r);
        g.addColorStop(0,i%3?'#461064cf':'#7922b6da');
        g.addColorStop(.56,'#7113b687'); g.addColorStop(1,'#53097800');
        c.fillStyle=g; c.fillRect(x-r,y-r,2*r,2*r);
    }
    if (!quiet) {
        for(let i=0;i<3;i++) {
            const angle=seed+rise*4+i*1.73;
            const x=(i-1)*9, top=-(22+70*rise)*(1-.12*i);
            const bend=15*Math.sin(angle), curl=10*Math.cos(angle);
            const strand=c.createLinearGradient(0,0,0,top);
            strand.addColorStop(0,'#7f2fbe00');
            strand.addColorStop(.38,'#c16bff86');
            strand.addColorStop(.69,'#be73ff6d');
            strand.addColorStop(1,'#dcc4ff00');
            c.beginPath(); c.moveTo(x,9);
            c.bezierCurveTo(x+bend,top*.35,x-curl,top*.42,x+bend,top*.71);
            c.quadraticCurveTo(x+bend+curl,top*.86,x-curl,top);
            c.quadraticCurveTo(x+bend+curl+1,top*.86,x+bend+2,top*.71);
            c.bezierCurveTo(x-curl+5,top*.42,x+bend+7,top*.35,x,9);
            c.fillStyle=strand; c.fill();
        }
    }
    c.restore();
}

export function drawRegencyPillars(c,cast,t) {
    const {origin,quiet,marks}=cast;
    if(t<PILLAR_RELEASE) {
        if(quiet) bloom(c,origin.x,origin.y,41,'#52147088','#a638da90');
        else drawSkyRay(c,skyPass(c,origin,t/PILLAR_RELEASE,true),false,15);
        return;
    }
    if(t>=SMOKE_END) return;
    const reveal=quiet ? 0 : step(t,PILLAR_IMPACT,REVEAL_DURATION);
    for(const mark of marks) {
        if(quiet) {
            c.save(); c.globalAlpha*=1-step(t,PILLAR_END,SMOKE_END-PILLAR_END);
            // Quiet mode keeps both landmarks legible without moving shafts.
            bloom(c,mark.x,mark.y,43,'#29044247','#9526cb71');
            c.restore();
        } else if(t<PILLAR_END) pillar(c,mark,t);
        if(t>=PILLAR_IMPACT) {
            c.save(); c.translate(mark.x,mark.y);
            smoke(c,mark.seed,step(t,PILLAR_IMPACT,SMOKE_END-PILLAR_IMPACT),quiet,reveal);
            c.restore();
        }
    }
}
