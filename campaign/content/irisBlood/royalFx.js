import { HEX_SIZE as H } from '../../../js/config.js';
import { registerFxLayer } from '../../../js/fxRegistry.js';
import { getUnitVisualPos } from '../../../js/unitRenderer.js';
import { drawAureliaEmblem } from '../../../js/unitBadgeRenderer.js';
import { buildPlayableHexRange } from '../../../js/rendering/hexRegionContours.js';
import { strokeHexRegionContours } from '../../../js/targetingPreviewRenderer.js';
import { crossedChains, gear } from './edictFx.js';
import { drawOrderGround, drawRoyalOrder, chainJitter } from './royalOrderFx.js';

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

// Trace the union of playable cells once per position. In particular, the
// bronze gate cuts through the western edge of the opening two-hex aura.
function blessingLayer(state,adrian) {
    let origin, board, boundary;
    return (c,now) => {
        if (adrian.hp <= 0) return;
        if (origin !== adrian.tile || board !== state.tiles) {
            origin = adrian.tile;
            board = state.tiles;
            boundary = buildPlayableHexRange(board,origin,2,H).contours;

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
    };
}

export function royalLayers(state,adrian,effect,canGiveOrder) {
    return [
        registerFxLayer('palaceFloor',blessingLayer(state,adrian)),
        registerFxLayer('ground',(c,now) => {
            if (adrian.hp <= 0) return;
            if (effect.order) drawOrderGround(c,effect.order);
            const selected = state.selectedUnit === adrian && !state._campaignInputLock;
            const pulse = .5+.5*Math.sin(now/310);
            c.save();
            for (const tile of state.tiles) {
                const target=tile.unit;
                if (target?._irisLock) gear(c,tile,now);
                if (!selected || !target || !canGiveOrder(state,adrian,target)) continue;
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
                    const jitter = order?.target === target ? chainJitter(order) : 0;
                    crossedChains(c,getUnitVisualPos(target),1,jitter);
                }
            }
            if (order) drawRoyalOrder(c,order);
            c.restore();
        },181)
    ];
}
