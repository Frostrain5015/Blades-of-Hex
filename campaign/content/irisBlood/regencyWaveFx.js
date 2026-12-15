// 摄政威压 · a single field spreading from the regent, then the same smoke
// interval for every affected unit. Allegiance is switched by the flow only
// after the smoke has dissipated; no fake badges or flags are painted here.
import { BOARD_RULES } from '../../../rules/constants.js';
import { UNIT_BADGE_CENTER_Y } from '../../../js/unitBadgeRenderer.js';
import { quietSky } from './skyFlight.js';

const H=BOARD_RULES.hexSize, TAU=Math.PI*2;
const step=(t,start,ms)=>Math.max(0,Math.min(1,(t-start)/ms));
export const WAVE_RELEASE=270;
export const SMOKE_START=1010;
export const SMOKE_CLEAR=1630;
export const WAVE_DURATION=1940;

export function planWave(source,targets,tiles) {
    // Project once into board space. Hex centres alone would leave a sliver
    // of the last tile uncovered when Severus casts from the throne.
    const origin={x:source.x,y:source.y+UNIT_BADGE_CENTER_Y};
    const distance=at=>Math.hypot(at.x-origin.x,at.y-origin.y);
    let radius=H;
    for (const tile of tiles) radius=Math.max(radius,distance(tile)+H);
    return {origin,radius,quiet:quietSky(),marks:targets.map(({x,y},i)=>({
        x,y:y+UNIT_BADGE_CENTER_Y,seed:i*7+x*.013+y*.031,
        arrival:WAVE_RELEASE+Math.hypot(x-source.x,y-source.y)/radius*(SMOKE_START-WAVE_RELEASE)
    }))};
}

function circle(c,r,color,width) {
    c.beginPath();c.arc(0,0,r,0,TAU);
    c.strokeStyle=color; c.lineWidth=width; c.stroke();
}

// Only the outer band has a wash. The moving ridge, its thin inner chord
// and a rotating sequence of engraved diamonds remain a single wavefront.
function wavefront(c,r,p) {
    const outer=r+15, band=Math.min(r*.68,52);
    const wash=c.createRadialGradient(0,0,r-band,0,0,outer);
    const rim=band/(outer-r+band);
    wash.addColorStop(0,'#45088a00');
    wash.addColorStop(rim*.68,'#7d15d38a');
    wash.addColorStop(rim,'#cb78ffcc');
    wash.addColorStop(1,'#7c1ed000');
    c.beginPath(); c.arc(0,0,outer,0,TAU);
    c.arc(0,0,r-band,0,TAU,true);
    c.fillStyle=wash; c.fill('evenodd');
    circle(c,r,'#8f31edcc',7);
    circle(c,r,'#f5d9ff',2.6);
    circle(c,r-band*.48,'#ca93ffc9',1.7);
    if(r<48) return;
    const count=48, span=TAU/count;
    c.globalAlpha*=step(r,48,70);
    c.rotate(p*.27);
    c.beginPath();
    for(let i=0;i<count;i++) {
        c.rotate(span);
        const point=(i%3?5:10)*Math.min(1,r/144);
        c.moveTo(r+point,0); c.lineTo(r,-4); c.lineTo(r-2*point,0);
        c.lineTo(r,4); c.closePath();
        c.moveTo((r-band*.24)*Math.cos(.19*span),(r-band*.24)*Math.sin(.19*span));
        c.arc(0,0,r-band*.24,.19*span,.81*span);
    }
    c.lineWidth=1.45; c.strokeStyle='#f4cdff'; c.stroke();
}

// Interleave a dark trailing plume and a narrow, illuminated curl. Their
// edges part over the badge as they rise and thin out, never a solid mask.
function smoke(c,seed,p,quiet) {
    c.save();
    c.globalAlpha*=step(p,0,.17)*(1-step(p,.5,.5));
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

export function drawRegencyWave(c,cast,t) {
    const {origin,radius,quiet,marks}=cast;
    const p=step(t,WAVE_RELEASE,SMOKE_START-WAVE_RELEASE);
    c.save();
    c.translate(origin.x,origin.y);
    c.globalAlpha*=step(t,0,135)*(1-step(t,SMOKE_START,125));
    const charge=quiet?1:step(t,0,WAVE_RELEASE);
    const r=quiet ? 31 : 52-27*charge+7*p;
    circle(c,r,'#9824e478',9);
    circle(c,r,'#eed6ff',2);
    circle(c,r+7,'#c777ffbc',1.4);
    if(!quiet && t>=WAVE_RELEASE && t<SMOKE_START+125) {
        wavefront(c,Math.max(r,radius*p),p);
    }
    c.restore();
    for(const mark of marks) {
        const begin=quiet?WAVE_RELEASE:mark.arrival;
        if(t<begin || t>=WAVE_DURATION) continue;
        c.save();
        c.translate(mark.x,mark.y);
        const fade=step(t,SMOKE_CLEAR,WAVE_DURATION-SMOKE_CLEAR);
        c.globalAlpha*=step(t,begin,70)*(1-fade);
        const markRadius=quiet?24:24+15*(1-step(t,begin,155))+fade*12;
        circle(c,markRadius,'#650baf9e',7);
        circle(c,markRadius,'#d393ff',2);
        if(t>=SMOKE_START && t<SMOKE_CLEAR) {
            smoke(c,mark.seed,step(t,SMOKE_START,SMOKE_CLEAR-SMOKE_START),quiet);
        }
        c.restore();
    }
}
