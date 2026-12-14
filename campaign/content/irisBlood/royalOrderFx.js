// VFX-5 · 真王敕令. Presentation only: read the existing royal.js timeline.
// The tip arrives at 320 ms; the actual heal/unlock is still applied by the
// rule at 550 ms, and the last traces fade before input returns at 1080 ms.
import { BOARD_RULES } from '../../../rules/constants.js';
import { settings } from '../../../js/settingsRuntime.js';
import { drawAureliaEmblem } from '../../../js/unitBadgeRenderer.js';

const H = BOARD_RULES.hexSize;
const TAU = Math.PI*2;
const gold = '#ffe885';
const arrive = 320, release = 550, end = 1080;
const phase = (t,a,b) => Math.min(1,Math.max(0,(t-a)/(b-a)));
const open = p => 1-(1-p)**3;
const motionPreference = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
const still = () => settings.reducedMotion || settings.performanceProfile==='low' || motionPreference?.matches;

// Local gradients, never a full-canvas blur. A dense formation should remain
// readable behind the light, including the health number raised by Unit.heal.
function light(c,x,y,r,alpha) {
    if (alpha<=0) return;
    c.save();
    c.globalAlpha *= alpha;
    const glow=c.createRadialGradient(x,y,0,x,y,r);
    glow.addColorStop(0,'#fffce2');
    glow.addColorStop(.21,'#ffe47edb');
    glow.addColorStop(.54,'#ffb52676');
    glow.addColorStop(1,'#ff9b1800');
    c.fillStyle=glow;
    c.fillRect(x-r,y-r,2*r,2*r);
    c.restore();
}

function star(c,x,y,r) {
    c.beginPath(); c.moveTo(x,y-r);
    c.quadraticCurveTo(x+.09*r,y-.09*r,x+r*.8,y);
    c.quadraticCurveTo(x+.09*r,y+.09*r,x,y+r);
    c.quadraticCurveTo(x-.09*r,y+.09*r,x-r*.8,y);
    c.quadraticCurveTo(x-.09*r,y-.09*r,x,y-r);
    c.fillStyle='#fffef0'; c.fill();
}

export function drawOrderGround(c,order) {
    const {elapsed:t,unit,target}=order;
    const source=unit.tile, dest=target.tile;
    const charge=phase(t,0,85)*(1-phase(t,140,455));
    const bloom=phase(t,arrive-65,release)*(1-phase(t,780,end));
    light(c,source.x,source.y,1.85*H,charge);
    if (!bloom) return;
    c.save();
    c.translate(dest.x,dest.y+7);
    c.scale(1,.54);
    light(c,0,0,2.1*H,bloom);
    c.globalAlpha*=bloom*.8;
    c.beginPath(); c.arc(0,0,36,0,TAU);
    c.strokeStyle=gold; c.lineWidth=2; c.stroke();
    c.restore();
}

// A tapering ribbon follows the travelling point, then withdraws from the
// caster. Bow sideways on north/south shots so they never fold into a line.
function flight(c,from,to,t,quiet) {
    const dx=to.x-from.x,dy=to.y-from.y;
    const sx=from.x, sy=from.y-4;
    const bx=dx/2+(dx<0?1:-1)*Math.max(0,65-Math.abs(dx));
    // A tall arc between immediate horizontal neighbours would run right
    // through the next row's badge and falsely suggest that unit was hit.
    const bow=Math.min(47+Math.hypot(dx,dy)*.34,25+Math.abs(dx)*.24+Math.abs(dy)*.8);
    const by=Math.min(dy,0)-bow;
    const head=quiet?1:phase(t,35,arrive), tail=quiet?0:phase(t,230,485);
    const x=sx+dx*head*head+2*bx*(1-head)*head;
    const y=sy+dy*head*head+2*by*(1-head)*head;
    c.save();
    c.globalAlpha*=phase(t,0,65)*(1-phase(t,arrive,485));
    light(c,sx,sy,35,.76*(1-head));
    c.lineCap='round';
    const ribbon=(lift,width,color)=>{
        // Exact sub-curve between tail and head (quadratic subdivision).
        const bend=by+lift;
        const ax=sx+dx*tail*tail+2*bx*(1-tail)*tail;
        const ay=sy+dy*tail*tail+2*bend*(1-tail)*tail;
        c.beginPath(); c.moveTo(ax,ay);
        c.quadraticCurveTo(ax+(head-tail)*(bx+(dx-2*bx)*tail),
            ay+(head-tail)*(bend+(dy-2*bend)*tail),x,y+2*lift*(1-head)*head);
        c.lineWidth=width; c.strokeStyle=color; c.stroke();
    };
    if (!quiet) {
        ribbon(0,12,'#ffb22f48');
        ribbon(-10,1.4,'#fff2adab');
        ribbon(9,1.6,'#ffd168ad');
    }
    ribbon(0,4,gold);
    ribbon(0,1.6,'#fffef1');
    if (!quiet) {
        light(c,x,y,23,.94);
        star(c,x,y,13);
    }
    c.restore();
}

// The central blade and its two curling standards open from one point.
// Hold out the unit's centre instead of washing out its crest and HP dial.
function iris(c,t,quiet) {
    const growth=quiet?1:open(phase(t,arrive,660));
    const spread=quiet?1:open(phase(t,arrive+35,780));
    c.save();
    c.globalAlpha*=phase(t,arrive,495)*(1-phase(t,730,end))*(quiet ? .55 : .86);
    c.beginPath(); c.rect(-90,-148,180,167); c.moveTo(18,1); c.arc(0,1,18,0,TAU); c.clip('evenodd');
    c.translate(0,11);
    c.scale(.44+.56*spread,.12+.88*growth);
    light(c,0,-61,71,.56);
    const glass=c.createLinearGradient(0,0,0,-129);
    glass.addColorStop(0,'#ffb02010');
    glass.addColorStop(.23,'#ffd246be');
    glass.addColorStop(.48,'#fff4bbb0');
    glass.addColorStop(.72,'#ffe48575');
    glass.addColorStop(1,'#f8bc2838');
    c.fillStyle=glass;
    c.strokeStyle='#ffec98'; c.lineWidth=1.65;
    c.beginPath(); c.moveTo(0,0);
    c.bezierCurveTo(8,-48,-36,-78,0,-129);
    c.bezierCurveTo(36,-78,-8,-48,0,0);
    c.fill(); c.stroke();
    c.beginPath(); c.moveTo(0,-18); c.lineTo(-3,-74); c.lineTo(0,-123);
    c.lineTo(3,-74); c.closePath();
    c.fillStyle='#fffdd9cb'; c.fill();
    for (const dir of [-1,1]) {
        c.save(); c.scale(dir,1);
        c.beginPath(); c.moveTo(1,-5);
        c.bezierCurveTo(20,-30,10,-79,57,-86);
        c.bezierCurveTo(49,-66,72,-46,42,-39);
        c.bezierCurveTo(31,-37,32,-55,44,-51);
        c.bezierCurveTo(25,-62,21,-15,1,-5);
        c.fillStyle=glass; c.fill(); c.stroke();
        c.beginPath(); c.moveTo(8,-20);
        c.bezierCurveTo(25,-45,17,-63,54,-82);
        c.strokeStyle='#fffbd8'; c.lineWidth=1.3; c.stroke();
        c.restore();
    }
    if (!quiet) {
        const rim=phase(t,360,760);
        star(c,0,-124,7*Math.sin(rim*Math.PI));
        for (const dir of [-1,1]) star(c,dir*54,-82,5*Math.sin(rim*Math.PI));
    }
    c.restore();
}

export function chainJitter(order) {
    if (!order || still()) return 0;
    const strength=phase(order.elapsed,arrive,480);
    return Math.sin(order.elapsed*.092)*4.3*strength;
}

// Light propagates from the knot to the same four anchors as edictFx.js.
// At release each diagonal breaks into nine motes, never a second particle
// system or a delayed timer. Lower density scales the number in pairs.
function breakChains(c,t) {
    const half=H*Math.sqrt(3)/2;
    const rise=phase(t,release,end);
    c.save();
    if (t<release) {
        const reach=phase(t,arrive+30,release);
        c.globalAlpha*=reach;
        c.lineCap='round';
        for (const sign of [-1,1]) {
            c.beginPath();
            c.moveTo(-half*reach,-sign*H*.5*reach);
            c.lineTo(half*reach,sign*H*.5*reach);
            c.strokeStyle='#ffcd4da6'; c.lineWidth=6.5; c.stroke();
            c.strokeStyle='#fff5cf'; c.lineWidth=2; c.stroke();
        }
    } else {
        const count=Math.round(9*Math.min(1,Math.max(0,settings.particleDensity)));
        c.globalAlpha*=(1-rise*rise);
        for (const sign of [-1,1]) {
            for (let i=0;i<count;i++) {
                const f=count===1?0:i*2/(count-1)-1;
                const seed=i*7.71+sign*2.9;
                const x=half*f*(1+.66*open(rise))+Math.sin(seed+rise*5)*13*rise;
                const y=sign*H*.5*f-(83+37*Math.sin(seed))*rise;
                const r=(2.7+.61*Math.cos(seed))*(1-.76*rise);
                c.beginPath(); c.ellipse(x,y,r*.76,r*1.55,seed*(1-rise),0,TAU);
                c.fillStyle=i%2?'#fffbd7':'#ffd45b'; c.fill();
            }
        }
    }
    c.restore();
}

function renewed(c,t,quiet,oath) {
    const fill=quiet?1:open(phase(t,release,775));
    const fade=1-phase(t,829,end);
    c.save();
    c.globalAlpha*=fade;
    const tip=TAU*fill-Math.PI/2;
    c.beginPath(); c.arc(0,1,21,-Math.PI/2,tip);
    c.lineWidth=4.2; c.strokeStyle='#f6b533'; c.stroke();
    c.lineWidth=2; c.strokeStyle='#fff7c2'; c.stroke();
    if (!quiet) {
        if (fill<1) star(c,21*Math.cos(tip),1+21*Math.sin(tip),7);
        if (t<746) {
            c.save();
            c.globalAlpha*=Math.sin(Math.PI*phase(t,release,746));
            c.beginPath(); c.arc(0,1,16,0,TAU);
            c.fillStyle='#ffffff63'; c.fill();
            c.lineWidth=1.8; c.strokeStyle='#ffffff'; c.stroke();
            c.restore();
        }
    }
    if (oath) {
        // Only a real second action with the Cross earns the golden flame.
        c.globalAlpha*=phase(t,release,650);
        c.translate(0,-85);
        light(c,0,0,35,.95);
        for (let i=-2;i<=2;i++) {
            const x=i*7, wave=quiet?0:Math.sin(t/54+i)*5;
            c.beginPath(); c.moveTo(x-6,9);
            c.bezierCurveTo(x-15,-9,x+wave,-16,x+wave,-36+Math.abs(i)*7);
            c.bezierCurveTo(x+13,-13,x+3,-8,x+6,10); c.closePath();
            c.fillStyle='#ffae2b91'; c.fill();
        }
        c.shadowColor='#883708'; c.shadowBlur=5; c.shadowOffsetY=1;
        drawAureliaEmblem(c,0,0,33);
    }
    c.restore();
}

export function drawRoyalOrder(c,order) {
    const {elapsed:t,unit,target,locked,applied,oath}=order;
    const quiet=still();
    c.save();
    if (t<485) flight(c,unit.tile,target.tile,t,quiet);
    if (t>=arrive) {
        c.translate(target.tile.x,target.tile.y);
        iris(c,t,quiet);
        if (locked && !quiet) breakChains(c,t);
        if (applied) renewed(c,t,quiet,oath);
    }
    c.restore();
}
