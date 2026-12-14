// VFX-5 · 真王敕令. The order has already healed and freed the target.
// All artwork, including the first frame, is local to the recipient.
import { BOARD_RULES } from '../../../rules/constants.js';
import { settings } from '../../../js/settingsRuntime.js';
import { drawAureliaEmblem } from '../../../js/unitBadgeRenderer.js';
import { quietSky as still } from './skyFlight.js';
import { crossedChains } from './edictFx.js';

const H = BOARD_RULES.hexSize;
const TAU = Math.PI*2;
const gold = '#ffe885';
export const ORDER_DURATION = 760;
const shatter = 145;
const phase = (t,a,b) => Math.min(1,Math.max(0,(t-a)/(b-a)));
const open = p => 1-(1-p)**3;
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
    const {elapsed:t,target}=order;
    const dest=target.tile;
    const bloom=(still() ? .62 : .78+.22*phase(t,0,105))*(1-phase(t,460,ORDER_DURATION));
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

// The central blade and its two curling standards open from one point.
// Hold out the unit's centre instead of washing out its crest and HP dial.
function iris(c,t,quiet) {
    const growth=quiet?1:open(phase(t,0,210));
    const spread=quiet?1:open(phase(t,0,290));
    c.save();
    c.globalAlpha*=(quiet ? .55 : .72+.14*phase(t,0,78))*(1-phase(t,410,ORDER_DURATION));
    c.beginPath(); c.rect(-90,-148,180,167); c.moveTo(18,1); c.arc(0,1,18,0,TAU); c.clip('evenodd');
    c.translate(0,11);
    // Even at t=0 all three petals extend beyond the badge and its HP ring.
    c.scale(.56+.44*spread,.57+.43*growth);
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
        const rim=phase(t,0,380);
        star(c,0,-124,7*Math.sin(rim*Math.PI));
        for (const dir of [-1,1]) star(c,dir*54,-82,5*Math.sin(rim*Math.PI));
    }
    c.restore();
}

export function chainJitter(order) {
    if (!order?.locked || still() || order.elapsed>=shatter) return 0;
    const strength=phase(order.elapsed,0,65);
    return Math.sin(order.elapsed*.092)*4.3*strength;
}

// The rule has already removed the lock; draw a short-lived afterimage
// so the two diagonals can still shatter into nine motes apiece.
function breakChains(c,order) {
    const half=H*Math.sqrt(3)/2;
    const t=order.elapsed;
    const rise=phase(t,shatter,ORDER_DURATION);
    c.save();
    if (t<shatter) {
        const reach=phase(t,0,shatter);
        c.globalAlpha*=1-.56*reach;
        crossedChains(c,{x:0,y:0},1,chainJitter(order));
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
    const fill=quiet?1:open(phase(t,0,285));
    const fade=1-phase(t,509,ORDER_DURATION);
    c.save();
    c.globalAlpha*=fade;
    const tip=TAU*fill-Math.PI/2;
    c.beginPath(); c.arc(0,1,21,-Math.PI/2,tip);
    c.lineWidth=4.2; c.strokeStyle='#f6b533'; c.stroke();
    c.lineWidth=2; c.strokeStyle='#fff7c2'; c.stroke();
    if (!quiet) {
        if (fill<1) star(c,21*Math.cos(tip),1+21*Math.sin(tip),7);
        if (t<230) {
            c.save();
            c.globalAlpha*=Math.sin(Math.PI*phase(t,0,230));
            c.beginPath(); c.arc(0,1,16,0,TAU);
            c.fillStyle='#ffffff63'; c.fill();
            c.lineWidth=1.8; c.strokeStyle='#ffffff'; c.stroke();
            c.restore();
        }
    }
    if (oath) {
        // Only a real second action with the Cross earns the golden flame.
        c.globalAlpha*=phase(t,60,180);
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
    const {elapsed:t,target,locked,oath}=order;
    if (t>=ORDER_DURATION) return;
    const quiet=still();
    c.save();
    c.translate(target.tile.x,target.tile.y);
    iris(c,t,quiet);
    if (locked && !quiet) breakChains(c,order);
    renewed(c,t,quiet,oath);
    c.restore();
}
