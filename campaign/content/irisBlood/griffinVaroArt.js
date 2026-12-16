// 阶段 14：回到兵营的紫蓝闪回与持续聚能。两者都在单位图层下。
import { BOARD_RULES } from '../../../rules/constants.js';
import { ease, frac, makeGriffinArtwork } from './griffinGateArt.js';
const TAU=Math.PI*2;

function glow(c,x,y,rx,ry,stops,alpha=1) {
    if (alpha<=0 || rx<=0 || ry<=0) return;
    c.save();c.translate(x,y);c.scale(rx,ry);
    c.globalAlpha*=alpha;
    const light=c.createRadialGradient(0,0,0,0,0,1);
    for (const [at,color] of stops) light.addColorStop(at,color);
    c.fillStyle=light;c.fillRect(-1,-1,2,2);c.restore();
}

const indigo=[[0,'#9aa6ffb8'],[.33,'#8c86f682'],[.69,'#4b65ec38'],[1,'#34367500']];
const comet=[[0,'#bfecfcda'],[.19,'#87d4ffd4'],[.58,'#4599ed65'],[1,'#2657a900']];
const charge=[[0,'#3ee5ff'],[.24,'#0075f9ed'],[.53,'#1854cfaa'],[.8,'#10279544'],[1,'#101b7200']];

function recallColumn(c,site,amount,ascending) {
    if (amount<=0 || amount>=1) return;
    const p=ease(amount);
    const envelope=Math.sin(Math.PI*amount)**.72;
    const {x,y}=site;
    const at=ascending? y-171*p : y-177*(1-p);
    const floor=ascending?1-p:p;
    const hollow=ascending?indigo:comet;
    c.save();
    c.globalAlpha*=envelope;
    glow(c,x,at,15,33,hollow,.73);
    const tail=at+(ascending?75:-91);
    const sleeve=c.createLinearGradient(x,at,x,tail);
    sleeve.addColorStop(0,ascending?'#baaffee0':'#c2edfff5');
    sleeve.addColorStop(.32,ascending?'#9563e7af':'#53aaffad');
    sleeve.addColorStop(1,'#4f51db00');
    c.fillStyle=sleeve;
    c.beginPath();
    c.moveTo(x-3,at);c.quadraticCurveTo(x-5,(tail+at)/2,x-7,tail);
    c.lineTo(x+7,tail);c.quadraticCurveTo(x+5,(tail+at)/2,x+2,at);
    c.closePath();c.fill();
    c.beginPath();c.ellipse(x,y,19+5*floor,8+floor*3,0,0,TAU);
    c.strokeStyle=ascending?'#b79af4ba':'#87c8ffd0';
    c.lineWidth=1.4;c.stroke();
    for(let i=0;i<6;i++) {
        const bend=(i+.5)*TAU/6+p*1.75;
        const radius=8+(i%3)*3.5;
        const px=x+Math.cos(bend)*radius,py=at+Math.sin(bend)*radius*.52+(i%2?5:-5);
        glow(c,px,py,3.8,8,hollow,.46);
    }
    c.restore();
}

export function drawVaroRecall(c,{from,to},elapsed) {
    const leaving=frac(elapsed,0,320), arriving=frac(elapsed,365,409);
    recallColumn(c,from,leaving,true);
    recallColumn(c,to,arriving,false);
    const touchdown=frac(elapsed,616,194);
    if (touchdown>0&&touchdown<1)
        glow(c,to.x,to.y,29+touchdown*10,15+touchdown*6,comet,(1-touchdown)*.61);
}

// Reuse the same soft point for all the motes in a long playable turn.
let mote;
function spark(c,x,y,rx,ry) {
    if(mote===undefined)mote=makeGriffinArtwork(-12,-12,12,12,ctx=>glow(ctx,0,0,12,12,comet));
    if(!mote)return glow(c,x,y,rx,ry,comet);
    c.drawImage(mote.bitmap,x-rx,y-ry,rx*2,ry*2);
}

// The last open turn starts with a single, board-wide intake. The field
// belongs below portraits: even if the player is zoomed into the far shore,
// the currents point back toward the real, possibly off-screen, commander.
export function drawVaroIntake(c,position,elapsed,quiet,camera) {
    const {logicalWidth:w,logicalHeight:h}=BOARD_RULES;
    const {x,y}=camera.project(position.x,position.y-12);
    const origin=camera.unproject(0,0),zoom=camera.view.zoom;
    const t=Math.max(0,elapsed);
    const surge=quiet?0:1-ease(frac(t,1450,1950));
    const enter=quiet?1:ease(frac(t,0,420));
    c.save();
    c.translate(origin.x,origin.y);
    c.scale(1/zoom,1/zoom);
    c.globalAlpha*=enter;
    // Fade just the opening vignette. After that, no full-screen paint or
    // repeating screen pulses while players inspect the board or Petra acts.
    if(surge>0) {
        const shade=c.createRadialGradient(x,y,0,x,y,Math.max(w,h)*.74);
        shade.addColorStop(0,'#1344b4');
        shade.addColorStop(.28,'#081c55');
        shade.addColorStop(1,'#020c2d');
        c.save();
        c.globalAlpha*=.53*surge;
        c.fillStyle=shade;
        c.fillRect(-8,-8,w+16,h+16);
        c.restore();
    }
    c.translate(x,y);
    c.lineCap='round';

    // Short, curved comet tails rather than straight tower supply lines.
    // Keep active currents on every flank until the Guard actually casts.
    const sustained=quiet?8:15,count=surge>0?26:sustained;
    for(let i=0;i<count;i++) {
        const a=i*2.399963;
        const dx=w*(.5+.7*Math.cos(a))-x,dy=h*(.5+.7*Math.sin(a))-y;
        const distance=Math.hypot(dx,dy);
        if(distance<64)continue;
        const phase=quiet?.46+(i%3)*.12:((i*.2841+t/(2150+109*(i%7)))%1);
        const u=1-phase**1.32;
        const end=Math.min(1,u+.36);
        const bend=Math.min(distance*.74,380);
        const offset=p=>bend*p*(1-p);
        const px=distance*u,py=offset(u);
        const ex=distance*end,ey=offset(end);
        c.save();c.rotate(Math.atan2(dy,dx));
        c.globalAlpha*=Math.sin(phase*Math.PI)**.5*(i<sustained?.82+.18*surge:surge);
        const tail=c.createLinearGradient(px,py,ex,ey);
        tail.addColorStop(0,'#f0ffff');
        tail.addColorStop(.23,'#78e5ff');
        tail.addColorStop(.66,'#3497ff9f');
        tail.addColorStop(1,'#1356dc00');
        c.beginPath();c.moveTo(px,py);
        c.quadraticCurveTo((px+ex)/2,py+(end-u)*bend*(.5-u),ex,ey);
        c.strokeStyle=tail;
        c.save();
        c.globalAlpha*=.22;c.lineWidth=10;c.stroke();
        c.restore();
        c.lineWidth=i%3?1.35:2.4;c.stroke();
        spark(c,px,py,13,11);
        c.fillStyle='#f4ffff';
        c.beginPath();c.arc(px,py,i%3?2:3,0,TAU);c.fill();
        c.restore();
    }
    c.restore();
    // Keep the saturated colour and the spiral behind his portrait.
    drawCorona(c,position,quiet?0:t);
}

// The actual focus stays in world space. The cold-blue corona hugs the
// back of the pawn without resembling the hexagonal invulnerability border.
function drawCorona(c,{x,y},t) {
    const pulse=Math.sin(t/380);
    c.save();c.translate(x,y-9);
    glow(c,0,0,138,108,charge,.88+.09*pulse);
    glow(c,0,0,64,53,comet,.89+.09*pulse);
    c.lineCap='round';
    for(let i=0;i<5;i++){
        c.save();
        c.rotate(i*TAU/5-t/1200);
        const radius=34+3*pulse;
        const light=c.createLinearGradient(radius,-88,radius,0);
        light.addColorStop(0,'#3286fc00');
        light.addColorStop(.58,'#42caffba');
        light.addColorStop(1,'#e5ffff');
        c.beginPath();c.moveTo(-37,-88);
        c.bezierCurveTo(26,-63,radius+18,-20,radius,0);
        c.quadraticCurveTo(radius-8,13,16,13);
        c.strokeStyle=light;
        c.save();c.globalAlpha*=.26;c.lineWidth=7;c.stroke();c.restore();
        c.lineWidth=2.1;c.stroke();
        spark(c,radius,0,10,10);
        c.restore();
    }
    c.restore();
}

// A thin veil of sparks in front of the portrait and behind the badge.
export function drawVaroRecharge(c,{x,y},elapsed,quiet) {
    const t=quiet?0:Math.max(0,elapsed);
    c.save();c.translate(x,y-9);
    glow(c,0,0,46,30,charge,.36);
    for(let i=0;i<30;i++) {
        const phase=(i*.2638+t/(1560+99*(i%5)))%1;
        const angle=i*2.399963+phase*1.84;
        const reach=22+132*(1-phase**1.5);
        const px=Math.cos(angle)*reach,py=Math.sin(angle)*reach*.8;
        const size=i%3?1.6:2.6;
        c.save();c.translate(px,py);c.rotate(angle-.7);
        c.globalAlpha*=Math.sin(Math.PI*phase)**.56;
        spark(c,0,0,size*5,size*3);
        c.beginPath();c.moveTo(-size*2,0);c.lineTo(0,size);c.lineTo(size*3,0);c.lineTo(0,-size);c.closePath();
        c.fillStyle='#d7ffff';c.fill();c.restore();
    }
    c.restore();
}

// A single clock drives the cast, both crystal landings and the exact
// receiving outline. No camera or timer owns a second gameplay transition.
export const CAST_MS=1440, WARD_RISE_MS=560;
export const towerIgnition=index=>405+85*index;

function ring(c,x,y,r,alpha,thin=false) {
    if(alpha<=0)return;
    c.save();c.globalAlpha*=alpha;
    c.beginPath();c.arc(x,y,r,0,TAU);
    c.lineWidth=thin?5:17;c.strokeStyle='#2565ff60';c.stroke();
    c.lineWidth=thin?1.6:5;c.strokeStyle='#63d9ffac';c.stroke();
    c.lineWidth=thin?.75:1.8;c.strokeStyle='#f1ffff';c.stroke();
    c.restore();
}

// In local coordinates the luminous head and the clipped quadratic tail
// share a tangent, so even a nearby pad gets a continuous, directed current.
function current(c,from,to,progress,bend) {
    if(progress<=0||progress>=1)return;
    const dx=to.x-from.x,dy=to.y-from.y,length=Math.hypot(dx,dy);
    if(length<1)return;
    c.save();c.translate(from.x,from.y);c.rotate(Math.atan2(dy,dx));
    c.globalAlpha*=Math.min(1,progress*7,(1-progress)*6);
    const head=Math.min(1,progress*1.25),tail=Math.max(0,head-.56);
    const arc=p=>bend*p*(1-p),x=head*length,y=arc(head);
    const gradient=c.createLinearGradient(tail*length,0,x,0);
    gradient.addColorStop(0,'#5229e600');gradient.addColorStop(.45,'#4357ffad');
    gradient.addColorStop(.8,'#5ce0ff');gradient.addColorStop(1,'#f8ffff');
    c.beginPath();c.moveTo(tail*length,arc(tail));
    c.quadraticCurveTo((head+tail)*length/2,arc(tail)+bend*(head-tail)*(.5-tail),x,y);
    c.strokeStyle=gradient;
    c.save();c.globalAlpha*=.28;c.lineWidth=21;c.stroke();c.restore();
    c.lineWidth=6;c.stroke();
    spark(c,x,y,31,21);spark(c,x,y,20,10);
    c.beginPath();c.arc(x,y,4,0,TAU);c.fillStyle='#fff';c.fill();
    c.restore();
}

// Collapse the intake into a bright point, then reverse its motion. This
// pulse follows the map even if Varo is outside the current viewport.
export function drawVaroRecast(c,origin,routes,elapsed,ripples) {
    const source={x:origin.x,y:origin.y-10};
    const p=frac(elapsed,100,830),flare=1-ease(frac(elapsed,160,430));
    c.save();c.lineCap='round';
    if(flare>0) {
        c.save();c.translate(source.x,source.y);
        const pinch=ease(frac(elapsed,0,155));
        if(pinch<1) {
            c.scale(1-.68*pinch,1-.68*pinch);
            drawCorona(c,{x:0,y:9},elapsed*3);
        }
        glow(c,0,0,153,133,charge,flare);
        glow(c,0,0,42+267*pinch,6+11*pinch,comet,flare);
        glow(c,0,0,15,168,indigo,flare*pinch);
        c.restore();
    }
    if(p>0&&p<1) {
        ring(c,source.x,source.y,30+970*(1-(1-p)**1.5),.85*(1-p));
        ring(c,source.x,source.y,20+840*(1-(1-p)**1.5),.68*(1-p),true);
    }
    for(const {tower,index,contact} of routes) {
        if(!contact||!tower.tile)continue;
        const fire=towerIgnition(index),land=fire+315;
        const tip={x:tower.tile.x,y:tower.tile.y-35};
        current(c,source,tip,frac(elapsed,fire-280,350),index?152:-152);
        const age=frac(elapsed,fire-48,470);
        if(age>0&&age<1) {
            const light=Math.min(age*6,1)*(1-age);
            glow(c,tip.x,tip.y,96,93,charge,light);
            glow(c,tip.x,tip.y,13,192,comet,light);
            glow(c,tip.x,tip.y,98,9,comet,light);
            ring(c,tip.x,tip.y,13+81*age,light);
        }
        current(c,tip,contact,frac(elapsed,fire,394),0);
        const impact=frac(elapsed,land,CAST_MS-land);
        if(impact>0&&impact<1) {
            glow(c,contact.x,contact.y,86,83,comet,(1-impact)**2);
            ripples.push({at:contact,progress:impact});
        }
    }
    c.restore();
}

// Trace only the real protected perimeter; no dome or rectangular overlay.
export function drawVaroSeal(c,shape,elapsed) {
    const light=Math.sin(Math.PI*frac(elapsed,940,CAST_MS-940))**2;
    if(light<=.001)return;
    c.save();c.lineJoin='round';c.globalAlpha*=light;
    for(const {path} of shape) {
        if(!path)continue;
        c.fillStyle='#73d6ff54';c.fill(path);
        c.lineWidth=21;c.strokeStyle='#3e7ff84f';c.stroke(path);
        c.lineWidth=9;c.strokeStyle='#66e6ff9a';c.stroke(path);
        c.lineWidth=2.7;c.strokeStyle='#f2ffff';c.stroke(path);
    }
    c.restore();
}
