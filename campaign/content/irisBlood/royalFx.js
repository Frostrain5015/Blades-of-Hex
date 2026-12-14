import { HEX_SIZE as H, hexDistance } from '../../../js/config.js';
import { registerFxLayer } from '../../../js/fxRegistry.js';
import { getUnitVisualPos } from '../../../js/unitRenderer.js';

export const TAU = Math.PI*2;
export const clamp = x => Math.max(0,Math.min(x,1));
export const gold = '#ffe885';
export const purple = '#9d4edd';

export function polygon(c,x,y,r,n=6,phase=-Math.PI/2) {
    c.beginPath();
    for (let i=0;i<n;i++) {
        const a = i*TAU/n+phase;
        c.lineTo(x+r*Math.cos(a),y+r*Math.sin(a));
    }
    c.closePath();
}
export function ring(c,x,y,r,color,width=2,fraction=1) {
    c.beginPath(); c.arc(x,y,r,-Math.PI/2,TAU*fraction-Math.PI/2);
    c.strokeStyle = color; c.lineWidth = width; c.stroke();
}
export function flower(c,x,y,size,color) {
    c.textAlign='center'; c.textBaseline='middle';
    c.font = 'bold ' + size + 'px "Segoe UI Symbol",serif';
    c.fillStyle=color; c.fillText('⚜︎',x,y);
}

function chain(c,x1,y1,x2,y2,progress=1) {
    const length = Math.hypot(y2-y1,x2-x1);
    c.save(); c.translate(x1,y1); c.rotate(Math.atan2(y2-y1,x2-x1));
    for (let k=0;k*6 < length*progress;k++) {
        c.beginPath(); c.ellipse(k*6,0,4.5,k%2 ? 1.65 : 3.2,0,0,TAU);
        c.strokeStyle='#431c6b'; c.lineWidth=3.5; c.stroke();
        c.strokeStyle=k%2 ? '#f1cc7d' : '#e0c3fc'; c.lineWidth=1.1; c.stroke();
    }
    c.restore();
}
export function crossedChains(c,{x,y},progress=1,jitter=0) {
    const d = H*Math.sqrt(3)/2;
    chain(c,x-d+jitter,y-H/2-(1-progress)*125,x+d,y+H/2,progress);
    chain(c,x+d-jitter,y-H/2-(1-progress)*125,x-d,y+H/2,progress);
}
function gear(c,{x,y},now) {
    c.save(); c.translate(x,y); c.rotate(now/3100);
    ring(c,0,0,26,'#32114d',5); ring(c,0,0,27,'#deb575',1.25);
    for (let i=0; i<12; i++) {
        c.rotate(TAU/12);
        c.fillStyle = '#4f266d'; c.fillRect(-3,-31,6,6);
        c.fillStyle = '#d7bc77'; c.fillRect(-2,-30,4,2);
    }
    c.restore();
}
export function arcTrail(c,from,to,progress,color,bow=-77) {
    const tx=from.x+(to.x-from.x)*progress, ty=from.y+(to.y-from.y)*progress+2*bow*progress*(1-progress);
    c.save(); c.beginPath(); c.moveTo(from.x,from.y);
    c.quadraticCurveTo(from.x+(to.x-from.x)*progress/2,from.y+((to.y-from.y)*.5+bow)*progress,tx,ty);
    c.strokeStyle = color; c.lineWidth=3; c.shadowColor=color; c.shadowBlur=15; c.stroke();
    c.lineWidth=11; c.globalAlpha *= .23; c.stroke();
    c.globalAlpha=1; c.fillStyle='#fff4c4'; c.beginPath(); c.arc(tx,ty,3.8,0,TAU); c.fill(); c.restore();
}
function shine(c,x,y,t,oath) {
    c.save(); c.translate(x,y+15); c.globalAlpha = Math.sin(Math.PI*t)*.81;
    const g = c.createLinearGradient(0,0,0,-108);
    g.addColorStop(0,'#fff6b8');g.addColorStop(.4,'#ffe075bf');g.addColorStop(1,'#ffb63400');
    c.fillStyle=g;
    for (const dir of [-1,0,1]) {
        c.save();c.rotate(dir*.4*t);
        c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(-31,-51*t,0,-136*t);
        c.quadraticCurveTo(32,-51*t,0,0);c.fill(); c.restore();
    }
    if (oath) flower(c,0,-80,45,'#fff6c1');
    c.restore();
}

export function royalLayers(state,adrian,effect,canGiveOrder) {
    return [
        registerFxLayer('ground',(c,now) => {
            if (adrian.hp <= 0) return;
            const selected = (state.selectedUnit === adrian && !state._campaignInputLock) || state._royalPreview;
            const pulse = .5+.5*Math.sin(now/310);
            c.save();
            for (const tile of state.tiles) {
                const d = hexDistance(tile,adrian.tile);
                if (d <= 2 || (state._royalPreview && d===3)) {
                    polygon(c,tile.x,tile.y,H-1);
                    c.lineWidth=1.7; c.strokeStyle='rgba(255,217,96,'+(.28+.38*pulse)+')'; c.stroke();
                }
                const target=tile.unit;
                if (target?._irisLock) gear(c,tile,now);
                if (!selected || !target || (!state._royalPreview && !canGiveOrder(state,adrian,target))) continue;
                if (d>3 || (state._royalPreview && target.camp !== adrian.camp)) continue;
                polygon(c,tile.x,tile.y,H);
                c.strokeStyle=gold;c.lineWidth=3.2;c.shadowBlur=11;c.shadowColor=gold;c.stroke();c.shadowBlur=0;
                if (target._irisLock || target._imprisoned) {
                    polygon(c,tile.x,tile.y-42-pulse*5,9,3,Math.PI/2);c.fillStyle=gold;c.fill();
                }
            }
            c.restore();
        },180),
        registerFxLayer('aboveUnits',(c,now) => {
            const order = effect.order;
            c.save();
            for (const tile of state.tiles) {
                const target = tile.unit;
                if (target?._irisLock && !target._chainFalling) {
                    const jitter = order?.target === target && order.elapsed>=300 ? Math.sin(now*.12)*4 : 0;
                    crossedChains(c,getUnitVisualPos(target),1,jitter);
                }
            }
            if (state._royalPreview) {
                const {x,y}=adrian.tile;
                c.shadowBlur=22;c.shadowColor=gold;flower(c,x,y-50,38+Math.sin(now/180)*5,gold);
            }
            if (order) {
                const {x,y} = order.target.tile,t=order.elapsed;
                if (t <= 460) arcTrail(c,order.unit.tile,order.target.tile,clamp(t/320),gold);
                if (t >= 320) shine(c,x,y,clamp((t-320)/760),order.oath);
                if (order.applied) {
                    const p = clamp((t-550)/530);
                    if (order.locked) {
                        c.globalAlpha=1-p;
                        for (let i=0; i<18; i++) {
                            c.fillStyle=i%2 ? gold : '#fff3ba';c.beginPath();
                            c.arc(x+Math.sin(i*2.7)*(14+28*p),y-(17+(i%7)*10)*p+Math.cos(i*1.6)*11,2.4-p,0,TAU);
                            c.fill();
                        }
                    }
                    c.globalAlpha=1-p;
                    ring(c,x,y,22,gold,3.8,clamp(p*3));
                    c.globalAlpha=Math.max(0,1-p*3)*.92;
                    c.fillStyle='white';c.beginPath();c.arc(x,y,18,0,TAU);c.fill();
                }
            }
            c.restore();
        },181)
    ];
}
