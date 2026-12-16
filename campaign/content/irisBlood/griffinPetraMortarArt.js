import { makeGriffinArtwork } from './griffinGateArt.js';

// World coordinates only. The stage camera, not the projectile, handles scale.
// Form a visible three-shell canopy, then close up the spacing on descent.
const FIRST_IMPACT_MS=860, FALL_GAP_MS=50;
export const PETRA_GUN_GAP_MS=95;
export const PETRA_QUIET_FLIGHT_MS=395;
const TAU=Math.PI*2;
const clamp=t=>Math.max(0,Math.min(1,t));

export function petraArc(from,to,top,index,quiet=false) {
    const dx=to.x-from.x;
    const above=Math.min(from.y,to.y);
    // Keep some horizontal travel across a near-vertical route, with the
    // three tracks fanning in their west-to-east order, even on one target.
    const travel=Math.sign(Math.abs(dx)>8 ? dx : index===0 ? -1 : 1);
    const flightMs=quiet ? PETRA_QUIET_FLIGHT_MS : FIRST_IMPACT_MS-index*(PETRA_GUN_GAP_MS-FALL_GAP_MS);
    const crestAt=flightMs*(.558-index*.012);
    return {from,to,flightMs,crestAt,
        peakX:from.x+dx*.69+(index-1)*16,
        // At the north rim, let the curve clip rather than land uphill.
        peakY:Math.min(above-26,Math.max(top+23,above-54-Math.min(Math.abs(dx)*.04,18)-index*2)),
        drift:travel*(.088+Math.min(Math.abs(dx)*.00016,.071))};
}

// Cubic interpolation of one coordinate, with explicit start/end slopes.
// The crest has one continuous tangent, not a time interval at a fixed point.
function travelX(a,b,k0,k1,t) {
    const d=b-a;
    return a+t*d+t*(1-t)*((1-t)*(k0-d)-t*(k1-d));
}

export function petraPosition(arc,ms) {
    const {from,to,peakX,peakY,crestAt,flightMs,drift}=arc;
    if(ms<=0)return {x:from.x,y:from.y};
    if(ms>=flightMs)return {x:to.x,y:to.y};
    if(ms<=crestAt) {
        const t=ms/crestAt;
        return {x:travelX(from.x,peakX,1.36*(peakX-from.x),drift*crestAt,t),
            y:peakY+(from.y-peakY)*(1-t)**3};
    }
    const time=flightMs-crestAt, t=(ms-crestAt)/time;
    return {x:travelX(peakX,to.x,drift*time,1.48*(to.x-peakX),t),
        y:peakY+(to.y-peakY)*t**3};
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

function shell(c,arc,age,index) {
    const {x,y}=petraPosition(arc,age);
    const before=petraPosition(arc,age-9), after=petraPosition(arc,age+9);
    const dx=after.x-before.x, dy=after.y-before.y;
    const pace=Math.hypot(dx,dy)/18;
    const angle=Math.atan2(dy,dx);
    const heat=clamp(1-Math.abs(age-arc.crestAt-(index-1)*9)/64);
    // Use short broken sparks and low-opacity soot, not dots resembling a
    // chain of beads or a beam that joins the cannon to the target.
    for(let i=6;i>0;i--) {
        const t=age-i*16;
        if(t<0)continue;
        const p=petraPosition(arc,t), b=petraPosition(arc,t-6);
        const tip=1-i/7;
        c.globalAlpha=.43*tip;
        if(i>2)puff(c,p.x,p.y,6+i*.72,true);
        c.globalAlpha=tip*.88;
        c.strokeStyle=i<3?'#ffe3a0':'#e77637';
        c.lineWidth=1.17+tip*1.17;
        const flicker=Math.sin(age*.034+i*4+index)*i*.54;
        c.beginPath();
        c.moveTo(b.x+flicker,b.y-i*.3);
        c.lineTo(p.x+flicker,p.y-i*.3);
        c.stroke();
    }
    // A thin incandescent wedge, steered by the real velocity. The glow
    // warms only the tip at the crest, and does not obscure its movement.
    c.translate(x,y);
    c.rotate(angle);
    c.scale(1.08,1.14);
    const tail=12+Math.min(pace*10,13), nose=3+heat*1.8, width=2.85+heat*.7;
    c.save();
    c.scale(1.42,.33);
    c.globalAlpha=.32+heat*.19;
    puff(c,-1,0,11+heat*3.5);
    c.restore();
    c.globalAlpha=1;
    c.fillStyle='#c66029';
    c.beginPath();
    c.moveTo(-tail,0);
    c.quadraticCurveTo(-tail*.32,-width*1.32,nose,-width*.47);
    c.quadraticCurveTo(nose+3.5,0,nose,width*.44);
    c.quadraticCurveTo(-tail*.34,width,-tail,0);
    c.fill();
    c.fillStyle=heat>.36?'#fff0ad':'#ffd386';
    c.beginPath();
    c.moveTo(-tail*.63,0);
    c.quadraticCurveTo(-tail*.04,-width*.55,nose+1.55,-.24);
    c.quadraticCurveTo(nose*.3,width*.51,-tail*.63,0);
    c.fill();
}

// Layered, wind-torn fans: a hot contact point, rising lobes, then cinders.
// The angles and offsets are authored, never drawn from the match RNG.
function burst(c,ms,index) {
    const t=ms/550;
    if(t>=1)return;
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
    c.translate(tile.x,tile.y);
    c.scale(1.15,1.18);
    c.save();burst(c,ms,index);c.restore();
    const x=0,y=0,t=ms/550;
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

function splashFire(c,from,tiles,ms,index,quiet) {
    if(!tiles?.length || ms<0 || ms>=380)return;
    c.save();
    c.lineCap='round';
    for(const tile of tiles) {
        const dx=tile.x-from.x,dy=tile.y-from.y;
        if(quiet) {
            c.globalAlpha=.22*(1-clamp(ms/150));
            puff(c,tile.x,tile.y,16);
            continue;
        }
        const age=ms-26;
        if(age<0)continue;
        const t=clamp(age/350), fade=1-t;
        const front=.43+.66*(1-(1-clamp(age/135))**2);
        const x=from.x+dx*front,y=from.y+dy*front;
        // The pressure front carries flames across the cell edge before
        // breaking into shorter tongues and glowing fragments in the hex.
        c.globalAlpha=.76*fade;
        puff(c,x,y-5,14+12*t);
        const length=Math.hypot(dx,dy)||1, ux=dx/length,uy=dy/length;
        const swell=Math.sin(Math.PI*clamp((age+24)/280))*fade;
        for(let n=-1;n<=1;n++) {
            const offset=7*n;
            const fx=x-uy*offset,fy=y+ux*offset;
            const height=(25-Math.abs(n)*5)*swell;
            c.fillStyle=n===0?'#ffbd56':'#ed5e27';
            c.beginPath();
            c.moveTo(fx-5,fy+2);
            c.quadraticCurveTo(fx-8+ux*height*.3,fy-height*.4,fx+ux*height*.65,fy-height);
            c.quadraticCurveTo(fx+8+ux*height*.32,fy-height*.32,fx+5,fy+2);
            c.fill();
        }
        for(let i=0;i<5;i++) {
            const seed=i*2.4+index*1.3+tile.x*.04+tile.y*.067;
            const way=(13+i*4)*t;
            const side=Math.sin(seed)*(6+i*2)*t;
            const sx=tile.x+ux*way-uy*side,sy=tile.y+uy*way+ux*side;
            const lift=(16+i*3)*4*t*(1-t);
            c.globalAlpha=.93*fade;
            c.strokeStyle=i%2?'#ff923b':'#fff3a8';
            c.lineWidth=i%2?1.35:1.8;
            c.beginPath();
            c.moveTo(sx-ux*(3+i),sy-lift-uy*(3+i)+2);
            c.lineTo(sx,sy-lift);
            c.stroke();
        }
    }
    c.restore();
}

export function drawPetraRound(c,arc,age,index,quiet) {
    const {flightMs}=arc;
    if(age < -360 || age>=flightMs+550)return;
    c.save();
    const {from,to}=arc;
    const {x,y}=from;
    if(quiet) {
        // Keep local source and destination cues, not a reduced-speed flash.
        const landed=age>=flightMs;
        const since=landed ? age-flightMs : age;
        if(since>=0 && since<150) {
            if(landed)splashFire(c,to,arc.splash,since,index,true);
            c.globalAlpha=.7*(1-since/150);
            puff(c,landed?to.x:x,landed?to.y:y,landed?24:14);
        }
    } else {
        if(age<0) {
            const heat=(age+360)/360;
            c.globalAlpha=heat;
            puff(c,x,y,5+heat*12);
            for(let i=-1;i<=1;i++)disc(c,x+i*(9-heat*6),y+3-heat*(8-i*4),1.35,'#ffda83');
        } else if(age<flightMs) {
            if(age<145) {
                c.globalAlpha=1-age/145;
                flash(c,x,y-age*.08,16);
            }
            shell(c,arc,age,index);
        } else {
            const elapsed=age-flightMs;
            splashFire(c,to,arc.splash,elapsed,index,false);
            impact(c,to,elapsed,index);
        }
    }
    c.restore();
}
