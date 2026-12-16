import { HEX_SIZE as H } from '../../../js/config.js';
import { registerFxLayer } from '../../../js/fxRegistry.js';
import { settings } from '../../../js/settingsRuntime.js';
import { getUnitVisualPos, UNIT_HUD_OUTER_RADIUS } from '../../../js/unitRenderer.js';
import { drawAureliaEmblem } from '../../../js/unitBadgeRenderer.js';
import { buildPlayableHexRange } from '../../../js/rendering/hexRegionContours.js';
import { drawUnitTargetPreview, strokeHexRegionContours } from '../../../js/targetingPreviewRenderer.js';
import { drawParalysis } from './edictFx.js';
import { drawOrderGround, drawRoyalOrder } from './royalOrderFx.js';

export const TAU = Math.PI*2;
export const clamp = x => Math.max(0,Math.min(x,1));
export const gold = '#ffe885';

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

// Trace the union of playable cells once per position. In particular, the
// bronze gate cuts through the western edge of the opening two-hex aura.
function bloodlineLayer(state,adrian) {
    let origin, board, boundary;
    return (c,now) => {
        if (adrian.hp <= 0) return;
        if (origin !== adrian.tile || board !== state.tiles) {
            origin = adrian.tile;
            board = state.tiles;
            boundary = buildPlayableHexRange(board,origin,2,H).contours;

        }
        const pulse = settings.reducedMotion ? .5 : .5+.5*Math.sin(now/620);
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
        registerFxLayer('palaceFloor',bloodlineLayer(state,adrian)),
        registerFxLayer('ground',c => {
            if (adrian.hp > 0 && effect.order) drawOrderGround(c,effect.order);
        },180),
        registerFxLayer('aboveUnits',(c,now) => {
            const order = effect.order;
            c.save();
            for (const tile of state.tiles) {
                const target = tile.unit;
                if (target?._irisLock && !target._edictCasting && !target._campaignHidden) {
                    drawParalysis(c,getUnitVisualPos(target),now);
                }
            }
            if (order) drawRoyalOrder(c,order);
            c.restore();
        },181),
        registerFxLayer('aboveUnits',(c,now) => {
            if (state.selectedUnit !== adrian || state._campaignInputLock || state.cardTargeting) return;
            const time = settings.reducedMotion ? 0 : now/1000;
            for (const tile of state.tiles) {
                const target = tile.unit;
                if (!target || target._campaignHidden || !canGiveOrder(state,adrian,target)) continue;
                // Keep the existing yellow attack-style cursor until Adrian learns to watch;
                // then use a solid plus for friendly orders and broken crosshairs for enemy marks.
                drawUnitTargetPreview(c,{
                    center:getUnitVisualPos(target), size:UNIT_HUD_OUTER_RADIUS*1.72,
                    kind:state._royalWatcher?.unit===adrian ? 'heal' : 'attack',
                    active:tile===state.hoveredTile, color:'#fbd65e',
                    time, phase:tile.q*.43+tile.r*.29
                });
            }
        },181)
    ];
}
