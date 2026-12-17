// 王庭禁令 · one instantaneous main discharge, two weaker return strokes,
// then only the unit-local current. No gameplay RNG, screen flash or timers.
import { UNIT_BADGE_CENTER_Y } from '../../../js/unitBadgeRenderer.js';
import { quietSky, skyFrame, skyPass } from './skyFlight.js';

const TAU=2*Math.PI;
const step=(t,start,ms)=>Math.min(1,Math.max(0,(t-start)/ms));
const noisy=(k,seed)=>Math.sin(k*24.321+seed*17.61)*Math.cos(k*7.03+seed*4.317);
// Don't make a visible target wait for an off-screen camera move.
export function planEdict(source,target,view) {
    const quiet=quietSky();
    const frame=!quiet && view ? skyFrame(source,target,view) : null;
    const impact=frame?180:70;
    return {source,target,quiet,frame,impact,duration:impact+710};
}

function glow(c,x,y,r) {
    const g=c.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,'#fcf4ff'); g.addColorStop(.15,'#e5baffdb');
    g.addColorStop(.42,'#a83df797'); g.addColorStop(1,'#690fff00');
    c.fillStyle=g; c.fillRect(x-r,y-r,r*2,r*2);
}

function plasma(c,width) {
    const main=width>2;
    c.lineJoin=main?'bevel':'round'; c.lineCap=main?'butt':'round';
    c.strokeStyle='#6413df4d'; c.lineWidth=width*(main?4.7:6); c.stroke();
    c.strokeStyle='#9d37ffc4'; c.lineWidth=width*3; c.stroke();
    if(main) { c.lineJoin='miter'; c.miterLimit=2.4; }
    c.strokeStyle='#d5a1ff'; c.lineWidth=width*1.7; c.stroke();
    c.strokeStyle='#fff5ff'; c.lineWidth=width*.65; c.stroke();
}

// Short currents on the immobilised unit retain their gradual descent.
function localArc(c,x,progress,seed) {
    c.save();
    c.beginPath(); c.rect(x-16,-61,32,58*progress+2); c.clip();
    c.beginPath();
    for(let i=0;i<=8;i++) {
        const dx=7*((1-i/8)*Math.sin(seed*.87+i*.57)+noisy(i,seed)*.68)*Math.min(1,(8-i)/2);
        if(i)c.lineTo(x+dx,-60+i*7.25); else c.moveTo(x+dx,-60);
    }
    plasma(c,1.4);
    c.restore();
}

// Draw the entire connected channel on the same frame as the lock. Long,
// nearly vertical cuts alternate with short back-steps. Forks share their
// parent's joints, so the arc reads as one blow rather than a moving ray.
function strike(c,x,top,y,seed,width) {
    const length=y-top, steps=Math.max(5,Math.ceil(length/38));
    const spread=Math.min(29,length*.105);
    const jointY=i=>top+length*(i+(i===steps?0:.36*noisy(i,seed+5)))/steps;
    const joint=i=>x+spread*(.66*noisy(i,seed)+.61*Math.sin(i*1.66+seed))
        *Math.min(1,(steps-i)/2);
    c.beginPath();
    for(let i=1;i<steps;i+=2) {
        const bx=joint(i), by=jointY(i);
        const side=i%4===1 ? -1:1;
        const w=side*(31+noisy(i,seed)*17), h=Math.min(y-by,55+noisy(i+4,seed)*22);
        c.moveTo(bx,by); c.lineTo(bx+w*.63,by+h*.31);
        c.lineTo(bx+w*.47,by+h*.34); c.lineTo(bx+w,by+h*.64);
        c.lineTo(bx+w*1.15,by+h);
        c.moveTo(bx+w*.63,by+h*.31); c.lineTo(bx+w*1.22,by+h*.37);
    }
    plasma(c,width*.25);
    c.beginPath(); c.moveTo(joint(0),top);
    for(let i=1;i<=steps;i++) {
        const bx=joint(i), by=jointY(i);
        if(i<steps) c.lineTo(bx+Math.sign(bx-joint(i-1))*(8+4*noisy(i,seed+12)),by-2);
        c.lineTo(bx,by);
    }
    plasma(c,width);
}

// A single, bounded blue-white contact flash. The pressure fan kicks out
// sideways and fades into violet before the dim return strokes arrive.
function contact(c,x,y,elapsed) {
    if(elapsed>=210) return;
    const p=step(elapsed,0,210), spread=1-(1-p)**4;
    c.save(); c.translate(x,y);
    c.globalAlpha*=1-p;
    const shade=c.createRadialGradient(0,0,9,0,0,83);
    shade.addColorStop(0,'#5b0c9bdd'); shade.addColorStop(.4,'#39115ec1'); shade.addColorStop(1,'#16042a00');
    c.fillStyle=shade; c.fillRect(-83,-83,166,166);
    c.save(); c.scale(1,.41);
    const r=21+48*spread;
    c.beginPath(); c.arc(0,0,r,0,TAU);
    c.strokeStyle='#b243ffb3'; c.lineWidth=9*(1-p)+1; c.stroke();
    c.strokeStyle='#efd5ff'; c.lineWidth=2.9*(1-p)+.5; c.stroke();
    c.restore();
    for(let i=0;i<12;i++) {
        const angle=TAU*i/12+.2*noisy(i,7);
        const dx=Math.cos(angle),dy=Math.sin(angle)*.67;
        const outer=(i%3 ? 32:53)+24*spread+noisy(i,4)*14;
        const inner=6+spread*22;
        c.beginPath(); c.moveTo(inner*dx,inner*dy);
        c.lineTo(outer*dx,outer*dy);
        c.lineTo((inner+7)*dx-dy*6,(inner+7)*dy+dx*4);
        c.closePath();
        c.fillStyle=i%3?'#c97aff':'#eefaff'; c.fill();
    }
    c.globalAlpha*=1-step(elapsed,28,76);
    glow(c,0,0,57);
    // Crisp edge at the foot of the channel, not a full-screen exposure.
    c.beginPath(); c.moveTo(-47,0); c.lineTo(-6,-4); c.lineTo(0,-28);
    c.lineTo(6,-3); c.lineTo(47,0); c.lineTo(4,4); c.lineTo(0,17);
    c.lineTo(-4,4); c.closePath(); c.fillStyle='#f2fbff'; c.fill();
    c.restore();
}

// The main bolt stays vertical. A shorter, thinner discharge runs along
// the floor into precisely the adjacent tiles that take splash damage.
function groundDischarge(c,cast,t) {
    const tiles=cast.splash;
    if(!tiles?.length || t>=265) return;
    const {x,y}=cast.target, startY=y+UNIT_BADGE_CENTER_Y;
    const travel=cast.quiet ? 1 : 1-(1-step(t,0,115))**3;
    const alpha=1-step(t,62,200);
    c.save();
    c.globalAlpha*=alpha*(cast.quiet ? .37 : .66);
    for(const [i,tile] of tiles.entries()) {
        const dx=tile.x-x, dy=tile.y+UNIT_BADGE_CENTER_Y-startY;
        const ex=x+dx*travel, ey=startY+dy*travel;
        if(!cast.quiet) {
            c.beginPath(); c.moveTo(x+dx*travel*.21,startY+dy*travel*.21);
            const bend=(i%2 ? 1:-1)*.11*travel;
            c.lineTo(x+dx*travel*.54-dy*bend,startY+dy*travel*.54+dx*bend);
            c.lineTo(ex,ey);
            plasma(c,1.45);
        }
        c.save();
        c.globalAlpha*=cast.quiet ? .72 : .62;
        glow(c,ex,ey,cast.quiet?18:15+travel*11);
        c.restore();
    }
    c.restore();
}

// Leave the badge glyph, portrait and status counter readable between bursts.
// This residual current is drawn only as long as the actual lock exists.
export function drawParalysis(c,{x,y},now,quiet=quietSky()) {
    const t=quiet?0:now, seed=Math.floor(t/86);
    c.save(); c.translate(x,y+UNIT_BADGE_CENTER_Y);
    c.globalAlpha*=quiet ? .72 : .83+.13*Math.sin(t/155);
    c.beginPath();
    for (const side of [-1,1]) {
        for (let i=0;i<=11;i++) {
            const a=-1.28+i*.236, r=22+noisy(i+side,seed)*4;
            const px=side*Math.cos(a)*r,py=Math.sin(a)*r;
            if(!i)c.moveTo(px,py); else c.lineTo(px,py);
        }
    }
    plasma(c,1.38);
    if(!quiet) {
        // Short peripheral arcs keep falling, but never put a sky beam
        // through the rest of the board during somebody else's turn.
        const tick=Math.floor(t/660), p=(t%660)/660, side=tick%2?1:-1;
        c.globalAlpha*=1-step(p,.24,.44);
        if(p<.68) localArc(c,side*20,step(p,0,.18),seed);
    }
    c.restore();
}

function charge(c,{source:{x,y},quiet,impact},t) {
    const p=quiet?1:step(t,0,impact);
    c.save(); c.globalAlpha*=step(t,0,42)*(1-step(t,impact+260,190));
    c.beginPath(); c.arc(x,y+UNIT_BADGE_CENTER_Y,34-11*p,0,TAU);
    c.strokeStyle='#8f2ae6ab'; c.lineWidth=6; c.stroke();
    c.strokeStyle='#f3caff'; c.lineWidth=1.7; c.stroke();
    c.restore();
}

export function drawEdict(c,cast,t) {
    const {target,quiet,impact}=cast, {x,y}=target;
    if(t<impact+450) charge(c,cast,t);
    if(t<impact) return;
    drawParalysis(c,target,t,quiet);
    const elapsed=t-(cast.struckAt ?? impact);
    groundDischarge(c,cast,elapsed);
    if(quiet) return;
    if(elapsed>=490) return;
    const top=skyPass(c,target,0,false).y, end=y+UNIT_BADGE_CENTER_Y;
    const first=elapsed<120, second=elapsed<285;
    const width=first?7.6:second?3.9:2.15;
    const strength=first ? 1-.72*step(elapsed,44,76)
        : second ? .70-.52*step(elapsed,142,143) : .48*(1-step(elapsed,307,183));
    c.save();
    c.globalAlpha*=strength;
    strike(c,x,top,end,first?7:second?29:43,width);
    c.restore();
    contact(c,x,end,elapsed);
}
