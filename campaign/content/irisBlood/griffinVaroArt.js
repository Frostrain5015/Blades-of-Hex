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
export const CAST_MS=1440, TOWER_DESCENT_MS=215, TOWER_BUILD_MS=310, WARD_FEED_MS=225;
export const towerIgnition=index=>300+75*index;
export const towerCrystalReady=index=>towerIgnition(index)+TOWER_BUILD_MS;
export const towerPowerArrives=index=>towerCrystalReady(index)+WARD_FEED_MS;
export const WARD_SCAN_START=towerPowerArrives(1);
export const WARD_SCAN_MS=CAST_MS-WARD_SCAN_START;
export const TOWER_COLLAPSE_MS=465, WARD_FALTER_MS=510;
export const QUIET_TOWER_MS=110, QUIET_WARD_MS=140;

// Three uneven dips read as a failing circuit, not a screen strobe.
// Low-motion mode uses one short monotone fade with no flicker or particles.
export function wardFalter(elapsed,quiet) {
    if(quiet)return 1-ease(frac(elapsed,0,QUIET_WARD_MS));
    const fade=1-ease(frac(elapsed,173,WARD_FALTER_MS-173));
    const dip=(at,span)=>Math.max(0,1-Math.abs(elapsed-at)/span);
    return fade*(1-.59*dip(120,59)-.48*dip(237,46)-.39*dip(334,41));
}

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

const braidViolet=[[0,'#efe5fff5'],[.21,'#ba8affcb'],[.61,'#713afa7f'],[1,'#4c1fc500']];

// Each pad receives the same two-strand spell. Stagger their landings so
// players see two distinct sites, not two unrelated projectiles from Varo.
export function drawTowerRebuildBeam(c,tile,index,elapsed) {
    const drop=frac(elapsed,-TOWER_DESCENT_MS,TOWER_DESCENT_MS);
    const assembly=frac(elapsed,0,TOWER_BUILD_MS);
    const tailFade=1-ease(frac(elapsed,85,230));
    if(drop<=0||tailFade<=0)return;
    const {x,y}=tile, length=332, top=y-length;
    const head=drop===1?1:drop**1.48;
    c.save();c.translate(x,top);c.lineCap='round';c.lineJoin='round';
    // The white-hot head moves down. Purple and blue bear equal visual
    // weight, spiralling around the same chimney of light in antiphase.
    const fade=Math.min(1,drop*3.5)*tailFade;
    const neck=Math.max(0,head-.82), headY=length*head;
    c.globalAlpha*=fade;
    const wash=c.createLinearGradient(0,neck*length,0,headY);
    wash.addColorStop(0,'#4275ff00');wash.addColorStop(.43,'#6e4aff83');
    wash.addColorStop(.85,'#623cf2ae');wash.addColorStop(1,'#9dc5ff');
    c.beginPath();c.moveTo(0,neck*length);c.lineTo(0,headY);
    c.strokeStyle=wash;c.lineWidth=27;c.stroke();
    for(let strand=0;strand<2;strand++) {
        const blue=strand===0, curl=index?-.009:.009;
        const gradient=c.createLinearGradient(0,neck*length,0,headY);
        gradient.addColorStop(0,blue?'#4998ff00':'#7638ed00');
        gradient.addColorStop(.36,blue?'#389fffb0':'#a45bffbb');
        gradient.addColorStop(.74,blue?'#67dfff':'#d88fff');
        gradient.addColorStop(1,blue?'#d7fbff':'#f3ccff');
        c.strokeStyle=gradient;
        c.beginPath();
        for(let k=0;k<=28;k++) {
            const at=neck+(head-neck)*k/28;
            const twist=at*TAU*2.95+elapsed*curl+strand*Math.PI;
            const width=(12+8*at)*(1-.73*frac(at,head-.095,.095));
            const bx=Math.sin(twist)*width;
            if(k)c.lineTo(bx,at*length);else c.moveTo(bx,at*length);
        }
        c.save();c.globalAlpha*=.47;c.lineWidth=27;c.stroke();c.restore();
        c.lineWidth=11;c.stroke();
        c.save();c.globalAlpha*=.9;c.lineWidth=2.5;c.strokeStyle=blue?'#e4ffff':'#fff0ff';c.stroke();c.restore();
    }
    glow(c,0,headY,35,44,braidViolet,.9);
    glow(c,0,headY,22,24,comet,1);
    if(elapsed>=0) {
        const landing=1-ease(frac(elapsed,25,190)), travel=ease(assembly);
        c.lineCap='round';
        // A wide charged ground contact, followed by the narrower, rising
        // condensation on the actual tower's bottom-to-top assembly line.
        glow(c,0,length,121,73,charge,landing*.92);
        glow(c,0,length,86,29,braidViolet,landing);
        glow(c,0,length-61*travel,45,19,comet,.91*Math.sin(Math.PI*assembly));
        const radius=15+42*frac(elapsed,0,235);
        c.save();c.translate(0,length+5);c.scale(1,.36);
        ring(c,0,0,radius,.82*landing,true);
        ring(c,0,0,radius*.68,.78*landing,true);
        c.restore();
        for(let j=0;j<13;j++) {
            const p=frac(elapsed,j*6,231), a=j*2.399963+index;
            if(p<=0||p>=1)continue;
            const d=8+p*(29+j%4*12), x=Math.cos(a)*d;
            const y=length+Math.sin(a)*d*.35-43*p*(1-p);
            const life=(1-p)**1.35;
            c.save();c.globalAlpha*=life;
            spark(c,x,y,10,8);c.fillStyle=j%2?'#f5c7ff':'#e2faff';
            c.fillRect(x-1,y-1,j%3===0?3.5:2,2);c.restore();
        }
    }
    c.restore();
}

// Collapse the residual board-wide intake into Varo's casting focus; the
// two shafts then descend on their own pads before any energy reaches a ward.
export function drawVaroRecast(c,origin,routes,elapsed,ripples) {
    const source={x:origin.x,y:origin.y-10};
    const focus=1-ease(frac(elapsed,155,350)), p=frac(elapsed,95,735);
    c.save();c.lineCap='round';
    if(focus>0) {
        c.save();c.translate(source.x,source.y);
        const pinch=ease(frac(elapsed,0,165));
        if(pinch<1) {
            c.scale(1-.64*pinch,1-.64*pinch);
            drawCorona(c,{x:0,y:9},elapsed*3);
        }
        glow(c,0,0,150,131,charge,focus);
        glow(c,0,0,42+237*pinch,6+10*pinch,comet,focus);
        glow(c,0,0,17,148,indigo,focus*pinch);
        c.restore();
    }
    if(p>0&&p<1) {
        ring(c,source.x,source.y,30+970*(1-(1-p)**1.5),.74*(1-p));
        ring(c,source.x,source.y,20+840*(1-(1-p)**1.5),.61*(1-p),true);
    }
    for(const {tower,index,contact} of routes) {
        if(!contact||!tower.tile||tower.hp<=0)continue;
        const ready=towerCrystalReady(index), land=towerPowerArrives(index);
        const tip={x:tower.tile.x,y:tower.tile.y-35};
        // current() reaches its contact at 80% of its own travel clock.
        // Align first contact exactly to land/scan start, not its fade-out.
        current(c,tip,contact,frac(elapsed,ready,WARD_FEED_MS*1.25),index?14:-14);
        const impact=frac(elapsed,land,CAST_MS-land);
        if(impact>0&&impact<1) {
            glow(c,contact.x,contact.y,71,52,comet,(1-impact)**2*.82);
            if(elapsed>=WARD_SCAN_START)ripples.push({at:contact,progress:impact});
        }
    }
    c.restore();
}
