import { HEX_SIZE as H, hexDistance } from '../../../js/config.js';
import { registerFxLayer } from '../../../js/fxRegistry.js';
import { getUnitVisualPos } from '../../../js/unitRenderer.js';
import { drawAureliaEmblem } from '../../../js/unitBadgeRenderer.js';
import { buildPlayableHexRange } from '../../../js/rendering/hexRegionContours.js';
import { strokeHexRegionContours } from '../../../js/targetingPreviewRenderer.js';
import { crossedChains, gear } from './edictFx.js';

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
    c.fillStyle=color;
    drawAureliaEmblem(c,x,y,size);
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

// Trace the union of playable cells once per position. In particular, the
// bronze gate cuts through the western edge of the opening two-hex aura.
function blessingLayer(state,adrian) {
    let origin, board, boundary, preview;
    return (c,now) => {
        if (adrian.hp <= 0) return;
        if (origin !== adrian.tile || board !== state.tiles) {
            origin = adrian.tile;
            board = state.tiles;
            boundary = buildPlayableHexRange(board,origin,2,H).contours;
            preview = null;
        }
        const pulse = .5+.5*Math.sin(now/620);
        // The entire emblem, including the bloom, stays under city markers,
        // targeting and units. Do not paint individual tile outlines here.
        c.save();
        c.beginPath();
        for (const loop of boundary) {
            c.moveTo(loop[0].x,loop[0].y);
            for (let i=1;i<loop.length;i++) c.lineTo(loop[i].x,loop[i].y);
            c.closePath();
        }
        c.clip();
        c.globalAlpha *= .23+.075*pulse;
        c.shadowColor = '#ffcb57';
        c.shadowBlur = 17+6*pulse;
        flower(c,origin.x,origin.y,6.85*H,gold);
        c.restore();
        strokeHexRegionContours(c,boundary,{
            stroke:'#f3b84f',lineWidth:2.55,glow:'#ffbf4799',glowBlur:7+3*pulse,
            inner:'#fff0af',innerWidth:.95,alpha:.52+.17*pulse
        });
        // Only the scripted royal-order demonstration previews the three-hex
        // reach. Normal selection marks eligible allies, not a second aura.
        if (state._royalPreview) {
            preview ||= buildPlayableHexRange(board,origin,3,H).contours;
            strokeHexRegionContours(c,preview,{
                stroke:gold,lineWidth:2.5,glow:gold,glowBlur:6,
                inner:'#fff7db',innerWidth:1,dash:[8,5],alpha:.85
            });
        }
    };
}

export function royalLayers(state,adrian,effect,canGiveOrder) {
    return [
        registerFxLayer('palaceFloor',blessingLayer(state,adrian)),
        registerFxLayer('ground',(c,now) => {
            if (adrian.hp <= 0) return;
            const selected = (state.selectedUnit === adrian && !state._campaignInputLock) || state._royalPreview;
            const pulse = .5+.5*Math.sin(now/310);
            c.save();
            for (const tile of state.tiles) {
                const target=tile.unit;
                if (target?._irisLock) gear(c,tile,now);
                if (!selected || !target || (!state._royalPreview && !canGiveOrder(state,adrian,target))) continue;
                if (state._royalPreview && (target===adrian || target.camp!==adrian.camp || hexDistance(tile,adrian.tile)>3)) continue;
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
