import { makeGriffinArtwork } from './griffinGateArt.js';

// World coordinates only. The stage camera, not the projectile, handles scale.
// The four staggered launches all precede the first landing.
const RISE=180, HANG=70, DROP=145;
export const PETRA_FLIGHT_MS=RISE+HANG+DROP;
const TAU=Math.PI*2;
const clamp=t=>Math.max(0,Math.min(1,t));

export function petraArc(from,to,top,index) {
    // Even on a nearly vertical crossing, show the bend against the sky.
    // Fan the arcs slightly so repeated hits on one tower remain legible.
    const dx=to.x-from.x;
    const bend=(index-1.5)*24;
    const above=Math.min(from.y,to.y);
    // At the northernmost rim a clipped crown beats an upward "landing".
    return {from,to,peakX:from.x+dx*.61+bend,
        peakY:Math.min(above-40,Math.max(top+34,above-94-Math.min(Math.abs(dx)*.14,78)-index*7))};
}

export function petraPosition(arc,ms) {
    const {from,to,peakX,peakY}=arc;
    const rising=ms<RISE;
    const end=rising?from:to;
    // Both halves have a horizontal tangent at the crown. The shell hangs
    // there for a few frames rather than drifting through its highlight.
    const t=clamp(rising ? 1-ms/RISE : (ms-RISE-HANG)/DROP);
    return {x:peakX+(end.x-peakX)*t,y:peakY+(end.y-peakY)*t*t};
}

function disc(c,x,y,r,color) {
    c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,TAU);c.fill();
}

// Reuse these two soft edges. No per-frame gradients, filters or full-board
// intermediate surfaces for the four concurrent projectiles.
let ember,ash;
function makePuff(dark) {
    return makeGriffinArtwork(-24,-24,24,24,p=>{
        const g=p.createRadialGradient(0,0,0,0,0,24);
        g.addColorStop(0,dark?'#412f2a':'#ffef94');
        g.addColorStop(.42,dark?'#4c3531be':'#ff731b92');
        g.addColorStop(1,dark?'#65483a00':'#ff501000');
        p.fillStyle=g;p.fillRect(-24,-24,48,48);
    });
}
function puff(c,x,y,r,smoke=false) {
    const art=smoke ? (ash??=makePuff(true)) : (ember??=makePuff(false));
    if(art)c.drawImage(art.bitmap,x-r,y-r,r*2,r*2);
}

function flash(c,x,y,r) {
    puff(c,x,y,r*1.4);
    c.beginPath();
    c.moveTo(x-r,y);
    c.quadraticCurveTo(x,y-1,x,y-r*.8);
    c.quadraticCurveTo(x+1,y,x+r,y);
    c.quadraticCurveTo(x,y+1,x,y+r*.8);
    c.quadraticCurveTo(x-1,y,x-r,y);
    c.fillStyle='#fffbd8';c.fill();
}

function shell(c,arc,age) {
    // Interrupted soot and copper sparks, never a luminous line to the target.
    for(let i=7;i>0;i--) {
        const t=age-i*10;
        if(t<0 || (t>=RISE && t<RISE+HANG))continue;
        const p=petraPosition(arc,t);
        c.globalAlpha=(8-i)*.095;
        puff(c,p.x,p.y,6+i*.8,true);
        disc(c,p.x+Math.sin(i*2)*2,p.y,3.8-i*.43,i<4?'#ffe890':'#fe7124');
    }
    c.globalAlpha=1;
    const {x,y}=petraPosition(arc,age);
    puff(c,x,y,14);
    disc(c,x,y,6.1,'#ffdb85');
    disc(c,x,y,5.1,'#2e2020');
    disc(c,x-.7,y-1.1,3.8,'#8b4827');
    disc(c,x-1.7,y-2,2.1,'#ffbc55');
    disc(c,x-2.1,y-2.7,1,'#fffde5');
    const glint=1-Math.abs(age-RISE-HANG/2)/48;
    if(glint>0)flash(c,x,y,10+glint*22);
}

// Layered, wind-torn fans: a hot contact point, rising lobes, then cinders.
// The angles and offsets are authored, never drawn from the match RNG.
function burst(c,tile,ms,index) {
    const t=ms/550;
    if(t>=1)return;
    c.translate(tile.x,tile.y);
    const open=1-(1-clamp((ms+12)/140))**3;
    const fade=clamp((1-t)*1.85);
    const lift=56*t;
    c.globalAlpha=.72*fade;
    for(let i=-1;i<=1;i++)
        puff(c,i*(7+14*t),-lift-11+(i*i)*9,14+17*t,true);
    c.globalAlpha=fade;
    puff(c,0,-6,31+open*18);
    if(ms<190) {
        c.globalAlpha=1-ms/190;
        c.strokeStyle='#ffe59c';c.lineWidth=2.4;
        c.beginPath();c.ellipse(0,0,29*open,10*open,0,0,TAU);c.stroke();
    }
    if(ms<350) {
        const burn=1-ms/350;
        c.globalAlpha=clamp(burn*2.5);
        c.translate(0,-lift*.6);
        for(const color of ['#a62b0c','#ff5913','#ffbc18','#fff1a5']) {
            c.fillStyle=color;c.beginPath();
            for(let i=-2;i<=2;i++) {
                const s=Math.sin(i*4+index+ms*.032);
                const x=i*(7+6*t)*open, y=-(51-6*i*i+8*s)*open*burn;
                c.moveTo(-8+i*1.7,1);
                c.quadraticCurveTo(x-11,y*.46,x+s*5,y);
                c.quadraticCurveTo(x+8,y*.38,8+i*1.7,1);
                c.closePath();
            }
            c.fill();c.scale(.82,.79);
        }
    }
}

function impact(c,tile,ms,index) {
    if(ms>=550)return;
    c.save();burst(c,tile,ms,index);c.restore();
    const {x,y}=tile,t=ms/550;
    if(ms<86)flash(c,x,y-4,29*(1-ms/86));
    c.lineCap='round';
    for(let i=0;i<12;i++) {
        const p=clamp(t*(1+(i%4)*.19));
        if(p===1)continue;
        const dx=Math.sin(i*2.4+index)*41;
        const h=31+(i*13+index*7)%43;
        const u=Math.max(0,p-.044);
        c.globalAlpha=1-p*p;
        c.strokeStyle=i%3?'#ff9526':'#fffcb6';
        c.lineWidth=1.6+(i%3)*.6;
        c.beginPath();
        c.moveTo(x+dx*u,y-h*4*u*(1-u));
        c.lineTo(x+dx*p,y-h*4*p*(1-p));
        c.stroke();
    }
}

export function drawPetraRound(c,arc,age,index,quiet) {
    if(age < -360 || age>=PETRA_FLIGHT_MS+550)return;
    c.save();
    const {from,to}=arc;
    const x=from.x, y=from.y-15;
    if(quiet) {
        // Keep local source and destination cues, not a reduced-speed flash.
        const landed=age>=PETRA_FLIGHT_MS;
        const since=landed ? age-PETRA_FLIGHT_MS : age;
        if(since>=0 && since<150) {
            c.globalAlpha=.7*(1-since/150);
            puff(c,landed?to.x:x,landed?to.y:y,landed?24:14);
        }
    } else {
        if(age<0) {
            const heat=(age+360)/360;
            c.globalAlpha=heat;
            puff(c,x,y,5+heat*12);
            for(let i=-1;i<=1;i++)disc(c,x+i*(9-heat*6),y+3-heat*(8-i*4),1.35,'#ffda83');
        } else if(age<PETRA_FLIGHT_MS) {
            if(age<145) {
                c.globalAlpha=1-age/145;
                flash(c,x,y-age*.08,16);
            }
            shell(c,arc,age);
        } else impact(c,to,age-PETRA_FLIGHT_MS,index);
    }
    c.restore();
}
