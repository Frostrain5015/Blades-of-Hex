import { HEX_SIZE } from '../../../js/config.js';
import { registerFxLayer } from '../../../js/fxRegistry.js';
import { animate, delay } from './sequence.js';
import { playTheatre } from './theatre.js';
import { fordQuayFarewell } from './fordScript.js';

const ease=t=>t*t*(3-2*t);
const clamp=t=>Math.max(0,Math.min(1,t));
const lerp=(a,b,t)=>a+(b-a)*t;

function stroke(c,color,width,points) {
    c.strokeStyle=color;
    c.lineWidth=width;
    c.beginPath();
    points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));
    c.stroke();
}

function drawCutter(c,{x,y,travel}) {
    c.save();
    c.translate(x,y);
    c.rotate(-.17);
    if(travel>0) {
        c.globalAlpha*=Math.min(1,.22+travel);
        c.lineCap='round';
        // Two thin wakes fall off behind the stern, below all badges.
        for(let i=0;i<3;i++) {
            const reach=16+39*travel-i*5;
            const offset=i*2;
            stroke(c,'#b8dfdc99',1.35,[[4,1+offset],[18,5+offset],[reach,8+offset]]);
            stroke(c,'#76adab88',1.1,[[4,-3-offset],[18,-6-offset],[reach,-9-offset]]);
        }
    }
    c.fillStyle='#16333bcc';
    c.beginPath();c.ellipse(0,4,23,9,0,0,Math.PI*2);c.fill();
    const hull=c.createLinearGradient(0,-6,0,9);
    hull.addColorStop(0,'#c4a275');hull.addColorStop(.52,'#79543d');hull.addColorStop(1,'#292323');
    c.fillStyle=hull;
    c.beginPath();c.moveTo(-21,0);c.quadraticCurveTo(-13,-9,12,-6);c.lineTo(19,-4);
    c.quadraticCurveTo(19,6,14,8);c.quadraticCurveTo(-9,8,-21,0);c.fill();
    stroke(c,'#dfb985',1.1,[[-17,-.3],[-10,-4],[12,-4],[17,-2]]);
    c.fillStyle='#402c29';c.fillRect(-10,-2,20,6);
    c.fillStyle='#e3b074';c.fillRect(-14,-1,4,3);c.fillRect(11,-1,4,3);
    stroke(c,'#d7a8a1',1.15,[[9,2],[9,-11]]);
    c.fillStyle='#8c202d';
    c.beginPath();c.moveTo(9,-11);c.lineTo(19,-9);c.lineTo(10,-5);c.fill();
    c.restore();
}

function drawQuay(c,dock,harbor,age,pressure,reduced) {
    const tile=HEX_SIZE;
    const pier={x:dock.x+tile*.31,y:dock.y+tile*.64};
    const launch={x:harbor.x+tile*.32,y:harbor.y+tile*.58};
    const snap=age>=0;
    const recoil=snap?clamp(age/220):0;
    const travel=snap?ease(clamp((age-105)/1030)):0;
    const boat={x:launch.x-tile*3.23*travel,y:launch.y+tile*1.2*travel,travel};
    c.save();
    c.lineCap='round';
    // The rope reads as one taut line, then two visibly separate ends.
    const strands=snap
        ? [[[pier.x,pier.y],[pier.x-6-6*recoil,pier.y+10+4*recoil]],
            [[boat.x+10,boat.y-5],[boat.x+8+10*recoil,boat.y-14+7*recoil]]]
        : [[[pier.x,pier.y],[lerp(pier.x,launch.x+9,.48),lerp(pier.y,launch.y-5,.48)+3],[launch.x+9,launch.y-5]]];
    for(const strand of strands) {
        stroke(c,'#302824',4.3,strand);
        stroke(c,'#d4b482',2.1,strand);
    }
    c.fillStyle='#765641';c.fillRect(pier.x-2.2,pier.y-4,4.4,6);
    c.fillStyle='#ead3a5';c.fillRect(pier.x-2.2,pier.y-4,4.4,1.4);
    drawCutter(c,boat);
    if(snap&&age<300) {
        const f=clamp(age/300),x=lerp(pier.x,launch.x+9,.49),y=lerp(pier.y,launch.y-5,.49);
        c.save();
        c.globalAlpha*=.84*(1-f);
        // The break is readable at a glance even when the next line is tapped quickly.
        stroke(c,'#f7dfb0',2.05,[[x-10-5*f,y+7],[x+11+6*f,y-8]]);
        if(!reduced)for(let i=0;i<6;i++) {
            const a=i*1.07+.24,reach=4+f*(14+i%3*4);
            c.fillStyle=i%2?'#f9dc95':'#e69a51';
            c.fillRect(x+Math.cos(a)*reach,y+Math.sin(a)*reach,1.6,1.6);
        }
        c.restore();
    }
    if(pressure>=0) {
        // Distant lights suggest the pursuit without adding units, markers,
        // or game actions to the already-settled board.
        const surge=ease(clamp(pressure/1300));
        for(const [dx,dy,alpha] of [[-3.45,-.66,.8],[-2.73,-1.49,.73],[-2.55,-.25,.68]]) {
            const x=dock.x+tile*(dx+.52*surge),y=dock.y+tile*dy;
            const glow=c.createRadialGradient(x,y,0,x,y,11);
            glow.addColorStop(0,'#e1a9a472');glow.addColorStop(.28,'#925fa466');glow.addColorStop(1,'#64416c00');
            c.globalAlpha*=alpha*Math.min(1,.28+surge);
            c.fillStyle=glow;c.fillRect(x-11,y-11,22,22);
            c.globalAlpha=1;
        }
    }
    c.restore();
}

export async function playFordQuayFarewell({camera,signal,reduced,cutoff,dock,harbor,titus,marcus,curtain}) {
    if(signal.aborted||!dock||!harbor)return;
    let ropeAt,pressureAt,medalAt;
    const ground=registerFxLayer('ground',(c,now)=>drawQuay(c,dock,harbor,
        ropeAt==null?-1:reduced?Math.max(0,now-ropeAt)*2.45:Math.max(0,now-ropeAt),
        pressureAt==null?-1:Math.max(0,now-pressureAt),reduced),194);
    const glint=registerFxLayer('aboveUnits',(c,now)=>{
        if(medalAt==null||!titus||!marcus)return;
        const t=(now-medalAt)/430;
        if(t<0||t>1)return;
        const p=ease(t),x=lerp(titus.x,marcus.x,p),y=lerp(titus.y,marcus.y,p)-20-18*Math.sin(Math.PI*p);
        c.save();c.globalAlpha*=Math.sin(Math.PI*t);c.fillStyle='#f3cc87';c.strokeStyle='#6e4536';c.lineWidth=1.2;
        c.translate(x,y);if(!reduced)c.rotate(t*2.1);
        c.beginPath();c.ellipse(0,0,4.1,5.5,0,0,Math.PI*2);c.fill();c.stroke();
        stroke(c,'#fff0cc',1.1,[[0,-2],[0,2],[-1.7,0],[1.5,0]]);
        c.restore();
    },193);
    try {
        await playTheatre({...fordQuayFarewell({cutoff}),signal,onBeat(beat) {
            if(beat.cut==='ford-quay-arrival'&&camera) {
                const from={...camera.view},to={x:dock.x-HEX_SIZE*1.7,y:harbor.y-HEX_SIZE*.7,
                    zoom:Math.max(camera.home.zoom*1.3,1.53),dx:0,dy:0};
                if(reduced) { camera.pan(from,to,1); return; }
                return animate(610,t=>camera.pan(from,to,t/610),signal);
            }
            if(beat.cut==='ford-quay-pressure')pressureAt=performance.now();
            if(beat.cut==='ford-quay-oath-medal') {
                medalAt=performance.now();
                return delay(reduced?280:430,signal);
            }
            if(beat.cut==='ford-quay-cut-rope') {
                ropeAt=performance.now();
                return delay(reduced?570:1330,signal);
            }
        }});
        // Keep the animated tableau underneath the shared curtain until it
        // is fully opaque. The illustrated scene then opens without a board flash.
        if(!signal.aborted) { curtain.cover(); await curtain.fade(1); }
    } finally { ground();glint(); }
}
