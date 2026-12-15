// 王庭禁令 · one descending leader, three return strokes and a low, sustained
// current. Geometry lives in board coordinates; no gameplay RNG or timers.
import { BOARD_RULES } from '../../../rules/constants.js';
import { drawAureliaEmblem, UNIT_BADGE_CENTER_Y } from '../../../js/unitBadgeRenderer.js';
import { quietSky, skyFrame, skyPass } from './skyFlight.js';

const H=BOARD_RULES.hexSize, TAU=2*Math.PI;
const step=(t,start,ms)=>Math.min(1,Math.max(0,(t-start)/ms));
const noisy=(k,seed)=>Math.sin(k*24.321+seed*17.61)*Math.cos(k*7.03+seed*4.317);
const interval=345, descent=122;
export const EDICT_IMPACT=470;
export const EDICT_DURATION=1660;

export function planEdict(source,target) {
    return {source,target,quiet:quietSky()};
}

export function edictFrame(cast,view) {
    return cast.quiet ? null : skyFrame(cast.source,cast.target,view);
}

function glow(c,x,y,r) {
    const g=c.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,'#fcf4ff'); g.addColorStop(.15,'#e5baffdb');
    g.addColorStop(.42,'#a83df797'); g.addColorStop(1,'#690fff00');
    c.fillStyle=g; c.fillRect(x-r,y-r,r*2,r*2);
}

function plasma(c,width) {
    c.lineJoin='round'; c.lineCap='round';
    c.strokeStyle='#6413df4d'; c.lineWidth=width*6; c.stroke();
    c.strokeStyle='#9d37ffc4'; c.lineWidth=width*3; c.stroke();
    c.strokeStyle='#d5a1ff'; c.lineWidth=width*1.7; c.stroke();
    c.strokeStyle='#fff5ff'; c.lineWidth=width*.65; c.stroke();
}

// Progressively reveal one path instead of stretching a pre-drawn bolt.
// Anchor each branch on an actual joint and taper the drift at the badge.
function bolt(c,x,top,y,progress,seed,small=false) {
    const length=y-top, steps=small?8:Math.max(9,Math.ceil(length/14));
    const spread=small?7:Math.min(30,length*.12);
    const dx=i=>spread*((1-i/steps)*Math.sin(seed*.87+i*.57)+noisy(i,seed)*.68)
        *Math.min(1,(steps-i)/2);
    c.save();
    c.beginPath(); c.rect(x-95,top-1,190,length*progress+2); c.clip();
    c.beginPath(); c.moveTo(x+dx(0),top);
    for(let i=1;i<=steps;i++) c.lineTo(x+dx(i),top+length*i/steps);
    plasma(c,small?1.4:3.2);
    if(!small) {
        c.beginPath();
        for(let i=3;i<steps-2;i+=5) {
            const bx=x+dx(i), by=top+length*i/steps;
            const dir=(i%2 ? 1:-1)*(26+noisy(i,seed)*13);
            c.moveTo(bx,by);
            for(let j=1;j<=5;j++) c.lineTo(bx+j*dir/5+6*noisy(j+i,seed),by+j*6.5+3*noisy(i,j));
        }
        plasma(c,1.05);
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
        if(p<.68) bolt(c,side*20,-60,-2,step(p,0,.18),seed,true);
    }
    c.restore();
}

function charge(c,{source:{x,y},label,quiet},t) {
    const p=quiet?1:step(t,0,315);
    c.save(); c.globalAlpha*=step(t,0,100)*(1-step(t,EDICT_IMPACT,280));
    // A single line fits between the throne portrait and the north barracks.
    // Keep the lightning itself exclusive to the general receiving the order.
    const cy=y-2.86*H;
    if(label) {
        c.font='bold 15px "Noto Serif SC","Microsoft YaHei",serif';
        c.textAlign='center'; c.textBaseline='middle'; c.lineJoin='round';
        const w=c.measureText(label).width/2;
        const strip=c.createLinearGradient(x-w-38,cy,x+w+20,cy);
        strip.addColorStop(0,'#24073200'); strip.addColorStop(.14,'#250a3aeb');
        strip.addColorStop(.86,'#250a3aeb'); strip.addColorStop(1,'#24073200');
        c.fillStyle=strip; c.fillRect(x-w-38,cy-12,2*w+58,24);
        c.lineWidth=2.8; c.strokeStyle='#2d113c'; c.fillStyle='#ffe4af';
        c.strokeText(label,x,cy); c.fillText(label,x,cy);
        drawAureliaEmblem(c,x-w-14,cy,18);
    }
    c.beginPath(); c.arc(x,y+UNIT_BADGE_CENTER_Y,34-11*p,0,TAU);
    c.strokeStyle='#8f2ae6ab'; c.lineWidth=6; c.stroke();
    c.strokeStyle='#f3caff'; c.lineWidth=1.7; c.stroke();
    c.restore();
}

export function drawEdict(c,cast,t) {
    const {target,quiet}=cast, {x,y}=target;
    if(t<EDICT_IMPACT+280) charge(c,cast,t);
    if(t<EDICT_IMPACT-descent) return;
    if(quiet) {
        drawParalysis(c,target,0,true);
        return;
    }
    const elapsed=t-EDICT_IMPACT;
    if(elapsed>=0) drawParalysis(c,target,t,false);
    const stroke=Math.min(2,Math.floor((elapsed+descent)/interval));
    const local=elapsed-stroke*interval;
    if(local>=interval-descent) return;
    const fall=step(local,-descent,descent);
    const top=skyPass(c,target,0,false).y;
    const end=y+UNIT_BADGE_CENTER_Y;
    const seed=stroke*27+Math.floor(Math.max(0,local)/64);
    c.save();
    c.globalAlpha*=1-step(local,34,interval-descent-34);
    bolt(c,x,top,end,fall,seed);
    glow(c,x,top+(end-top)*fall,local<0?18:42);
    if(local>=0) {
        c.translate(x,end); c.scale(1,.52);
        const radius=12+42*(1-(1-step(local,0,220))**3);
        c.beginPath(); c.arc(0,0,radius,0,TAU);
        c.strokeStyle='#e3b0ff'; c.lineWidth=3; c.stroke();
    }
    c.restore();
}
