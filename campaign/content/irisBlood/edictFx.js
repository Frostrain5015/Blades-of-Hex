// 王庭禁令. A single timeline drives the visible strike, lock sound and rule
// callback. All coordinates are in board space, including the flying links.
import { BOARD_RULES } from '../../../rules/constants.js';
import { drawAureliaEmblem } from '../../../js/unitBadgeRenderer.js';

const H = BOARD_RULES.hexSize;
const TAU = 2*Math.PI;
const corner = Math.sqrt(3)*H/2;
const step = (t,start,ms) => Math.min(1,Math.max(0,(t-start)/ms));
const travelStart = 260;
const split = 810;
export const EDICT_IMPACT = 1170;
export const EDICT_DURATION = 1640;

function circle(c,x,y,r) {
    c.beginPath();
    c.arc(x,y,r,0,TAU);
}
function flare(c,x,y,r) {
    const light = c.createRadialGradient(x,y,0,x,y,r);
    light.addColorStop(0,'#fff7dd');
    light.addColorStop(.14,'#ffd793');
    light.addColorStop(.36,'#d7aaffbd');
    light.addColorStop(1,'#a022ff00');
    c.fillStyle=light;
    c.fillRect(x-r,y-r,2*r,2*r);
}

// Alternating broad faces and edge-on links, with dark metal in the joints.
// No per-link shadow filter: a single glow runs under the entire flying chain.
function link(c,x,y,angle,i,scale) {
    const flat = i%2;
    c.beginPath();
    c.ellipse(x,y,5.4*scale,(flat?1.55:3.45)*scale,angle,0,TAU);
    c.strokeStyle='#431c6b'; c.lineWidth=3.45*scale; c.stroke();
    c.strokeStyle=flat?'#edc473':'#e0c3fc'; c.lineWidth=1.32*scale; c.stroke();
    c.beginPath();
    c.ellipse(x,y,5.4*scale,(flat?1.55:3.45)*scale,angle,Math.PI*1.1,Math.PI*1.85);
    c.strokeStyle=flat?'#ffebae':'#fff4ff'; c.lineWidth=.85*scale; c.stroke();
}

function anchor(c,x,y) {
    c.save();
    c.translate(x,y);
    c.rotate(Math.PI/4);
    c.fillStyle='#2a113e'; c.fillRect(-4.4,-4.4,8.8,8.8);
    c.strokeStyle='#e2bc78'; c.lineWidth=1.5; c.strokeRect(-3.9,-3.9,7.8,7.8);
    c.fillStyle='#edd7ff'; c.fillRect(-1.5,-1.5,3,3);
    c.restore();
}

// The two diagonals end at the actual four side corners of the hex. The
// second follows a beat behind the first, then both stay taut until freed.
export function crossedChains(c,{x,y},progress=1,jitter=0) {
    for (const dir of [-1,1]) {
        const p = step(progress,dir===-1?0:.15,.85);
        if (!p) continue;
        const drop = p*p;
        const ax = x + dir*corner + jitter;
        const ay = y-H/2-2.2*H*(1-drop);
        const bx = x - dir*corner - jitter;
        const by = y+H/2-2.95*H*(1-drop);
        const angle = Math.atan2(by-ay,bx-ax);
        for (let k=0;k<8;k++) {
            const f = (k+.5)/8;
            link(c,ax+(bx-ax)*f,ay+(by-ay)*f,angle,k,.9);
        }
        anchor(c,ax,ay); anchor(c,bx,by);
        if (p<1) {
            flare(c,bx,by,14);
            c.beginPath(); c.moveTo(bx,by); c.lineTo(bx,by-32*p);
            c.lineWidth=2.2; c.strokeStyle='#f6ccffb3'; c.stroke();
        }
    }
}

export function gear(c,{x,y},now) {
    c.save();
    c.translate(x,y); c.rotate(now/3100);
    c.shadowColor='#ad4afe'; c.shadowBlur=6;
    circle(c,0,0,25); c.lineWidth=5; c.strokeStyle='#32114d'; c.stroke();
    c.shadowBlur=0;
    for (let i=0; i<12; i++) {
        c.rotate(TAU/12);
        c.fillStyle='#39174f'; c.fillRect(-3.5,-30,7,6);
        c.fillStyle='#efc980'; c.fillRect(-2.2,-29.3,4.4,2.4);
    }
    circle(c,0,0,26); c.lineWidth=1.25; c.strokeStyle='#deb575'; c.stroke();
    circle(c,0,0,23); c.lineWidth=1; c.strokeStyle='#bc8be4'; c.stroke();
    c.restore();
}

// Sample by travelled distance, not just curve parameter. This keeps the
// chain links interlocked even when the two units are vertically aligned.
export function planEdict(source,target) {
    const start = {x:source.x,y:source.y-1.6*H};
    const end = {x:target.x,y:target.y-2.75*H};
    const span = Math.abs(start.x-end.x);
    const bend = {x:(start.x+end.x)/2+Math.max(0,120-span),
        y:Math.min(start.y,end.y)-Math.min(190,72+span*.19)};
    const point = t => ({
        x:start.x*(1-t)**2+2*bend.x*t*(1-t)+end.x*t*t,
        y:start.y*(1-t)**2+2*bend.y*t*(1-t)+end.y*t*t
    });
    let last = start, length = 0, next = 0;
    const links = [];
    for (let n=1;n<=64;n++) {
        const pt=point(n/64), dx=pt.x-last.x, dy=pt.y-last.y, dist=Math.hypot(dx,dy);
        while (dist>0 && next<=length+dist) {
            const f=(next-length)/dist;
            links.push({x:last.x+dx*f,y:last.y+dy*f,angle:Math.atan2(dy,dx),at:(n-1+f)/64});
            next+=10;
        }
        length+=dist;
        last=pt;
    }
    return {source,target,start,end,bend,links,point};
}

// When manual zoom hides either actor, reveal the pair temporarily. Never
// change the player's framing if the whole action is already in view.
export function edictFrame(cast,view) {
    const {source,target,links}=cast;
    const {logicalWidth:w,logicalHeight:h}=BOARD_RULES;
    const xs=[source.x,target.x,...links.map(p=>p.x)];
    const ys=[source.y,target.y,...links.map(p=>p.y)];
    const left=Math.min(...xs)-68, right=Math.max(...xs)+68;
    const top=Math.min(...ys)-54, bottom=Math.max(...ys)+65;
    const halfW=w/2/view.zoom, halfH=h/2/view.zoom;
    if (left>=view.x-halfW && right<=view.x+halfW && top>=view.y-halfH && bottom<=view.y+halfH) return null;
    return {x:(left+right)/2,y:(top+bottom)/2,zoom:Math.min(view.zoom,w/(right-left),h/(bottom-top))};
}

function launch(c,cast,t) {
    const {source,start,bend,links,point}=cast;
    const charge=step(t,0,travelStart), flight=step(t,travelStart,split-travelStart);
    const fade=1-step(t,split,235);
    if (!fade) return;
    c.save();
    c.globalAlpha *= fade*step(t,0,100);
    c.shadowColor='#cb77ff'; c.shadowBlur=14;
    circle(c,source.x,source.y,28+10*charge);
    c.strokeStyle='#d5a5ff'; c.lineWidth=2.9; c.stroke();
    c.beginPath(); c.moveTo(source.x,source.y-24); c.lineTo(start.x,start.y);
    c.strokeStyle='#ffc770'; c.lineWidth=3; c.stroke();
    circle(c,start.x,start.y,19*charge); c.fillStyle='#351344'; c.fill();
    c.strokeStyle='#dcc098'; c.lineWidth=1.8; c.stroke();
    c.shadowBlur=0;
    drawAureliaEmblem(c,start.x,start.y,31*charge);
    if (flight>0) {
        const head=point(flight);
        c.beginPath(); c.moveTo(start.x,start.y);
        c.quadraticCurveTo(start.x+(bend.x-start.x)*flight,start.y+(bend.y-start.y)*flight,head.x,head.y);
        c.shadowColor='#bd50ff'; c.shadowBlur=11;
        c.strokeStyle='#4b1667b3'; c.lineWidth=10; c.stroke();
        c.shadowBlur=0;
        for (let i=0; i<links.length && links[i].at<=flight; i++) {
            const p=links[i];
            link(c,p.x,p.y,p.angle,i,1.22);
        }
        flare(c,head.x,head.y,32);
        circle(c,head.x,head.y,5); c.fillStyle='#fff5de'; c.fill();
    }
    if (cast.label) {
        // Keep the caster's identity legible at the full-palace zoom.
        c.font='bold 15px "Noto Serif SC","Microsoft YaHei",serif';
        c.lineJoin='round'; c.lineWidth=4; c.strokeStyle='#2d113c';
        c.fillStyle='#ffe4af';
        c.strokeText(cast.label,source.x,source.y+51);
        c.fillText(cast.label,source.x,source.y+51);
    }
    c.restore();
}

function impact(c,x,y,p) {
    if (p>=1) return;
    c.save();
    c.globalAlpha *= 1-p;
    flare(c,x,y,21*(1-p)+6);
    c.lineWidth=1.8;
    for (let k=0;k<7;k++) {
        const a=k*TAU/7, d=(1-(1-p)**3)*(14+9*(k%3));
        c.strokeStyle=k%2?'#ffde84':'#e0c3fc';
        c.beginPath();
        c.moveTo(x+d*Math.cos(a),y+d*Math.sin(a));
        c.lineTo(x+d*.64*Math.cos(a),y+d*.64*Math.sin(a));
        c.stroke();
    }
    c.restore();
}

// A brief closing shackle, not a permanent replacement for the general's
// badge. The normal status-icon queue takes over the countdown.
function latch(c,x,y,t) {
    const snap=step(t,0,120), release=step(t,225,230);
    c.save();
    c.globalAlpha*=1-release;
    c.translate(x,y-38*release);
    c.scale(1.16-.7*release,1.16-.7*release);
    c.translate(0,-7*(1-snap));
    c.beginPath(); c.moveTo(-7,1); c.lineTo(-7,-8);
    c.arc(0,-8,7,Math.PI,TAU); c.lineTo(7,1);
    c.strokeStyle='#321042'; c.lineWidth=6.5; c.stroke();
    c.strokeStyle='#f0d093'; c.lineWidth=3.5; c.stroke();
    c.translate(0,7*(1-snap));
    c.shadowColor='#db94ff'; c.shadowBlur=10;
    c.fillStyle='#371442'; c.fillRect(-12,-4,24,17);
    c.shadowBlur=0; c.strokeStyle='#ffda91'; c.lineWidth=2;
    c.strokeRect(-12,-4,24,17);
    c.fillStyle='#ffde9e'; circle(c,0,2.5,2.7); c.fill();
    c.fillRect(-1.5,3,3,6);
    c.restore();
}

export function drawEdict(c,cast,t) {
    const {target,end}=cast;
    launch(c,cast,t);
    if (t<split) return;
    const fall=step(t,split,EDICT_IMPACT-split);
    if (fall<.7) {
        c.save(); c.globalAlpha*=1-fall/.7;
        flare(c,end.x,end.y,34);
        c.restore();
    }
    crossedChains(c,target,fall);
    for (const dir of [-1,1]) {
        const contact=dir<0 ? EDICT_IMPACT-.15*(EDICT_IMPACT-split) : EDICT_IMPACT;
        if (t<contact) continue;
        const p=step(t,contact,310);
        impact(c,target.x+dir*corner,target.y-H/2,p);
        impact(c,target.x-dir*corner,target.y+H/2,p);
    }
    if (t>=EDICT_IMPACT) latch(c,target.x,target.y,t-EDICT_IMPACT);
}
