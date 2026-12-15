// Palette and political edges are presentation only. Capture and surrender
// already update ownership and start HexTile's terrain fade synchronously.
import { HEX_SIZE, hexEdge } from '../../../js/canvasRuntime.js';
import { HEX_NEIGHBORS } from '../../../rules/hex.js';
import { drawCampBorders, drawDistrictBorders } from '../../../js/HexTile.js';
import { settings } from '../../../js/settingsRuntime.js';

const motion=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
const rgb=value=>[value>>16,(value>>8)&255,value&255];
const finish=(stone,runner)=>[...rgb(stone),...rgb(runner)];
const palettes={
    regent:finish(0x50455f,0x50204a),
    crown:finish(0x87474d,0x7b2433),
    petra:finish(0xa88648,0x876023)
};
const noBorder=[0,0], campBorder=[1,0], districtBorder=[0,1];
const shade=values=>`rgb(${values.map(Math.round).join(' ')})`;
const borderKind=(a,b)=>a.camp!==b.camp?campBorder:a.districtId!==b.districtId?districtBorder:noBorder;
const clamp=x=>Math.max(0,Math.min(1,x));
const done=(tween,now)=>now>=tween.start+tween.duration;
function sample(tween,now) {
    const p=clamp((now-tween.start)/tween.duration);
    const ease=p*p*(3-2*p);
    return tween.from.map((v,i)=>v+(tween.to[i]-v)*ease);
}
function tweenFor(batch,from,to,start,duration) {
    // A district capture updates all its cells in the same JS stack; join
    // their geometry into a single continuous region even if clocks differ
    // by a fraction of a millisecond.
    const signature=from.join(',')+'>'+to.join(',')+'/'+duration;
    let tween=batch.get(signature);
    if (!tween || Math.abs(tween.start-start)>4) {
        tween={from,to,start,duration};
        batch.set(signature,tween);
    }
    return tween;
}

export function createPalaceTerritory(state,region) {
    const style=camp=>camp===state.factions.crown?palettes.crown:camp===state.factions.petra?palettes.petra:palettes.regent;
    const tiles=new Map(state.tiles.map(tile=>[tile,{tile,owner:tile.camp,palette:style(tile.camp),tween:null}]));
    const edges=[];
    for(const tile of state.tiles) {
        for(let side=0;side<6;side++) {
            const [dq,dr]=HEX_NEIGHBORS[5-side];
            const neighbor=state.tileMap.get((tile.q+dq)+','+(tile.r+dr));
            if(!neighbor || tile.id>neighbor.id) continue;
            edges.push({a:tiles.get(tile),b:tiles.get(neighbor),kind:borderKind(tile,neighbor),tween:null,
                segment:hexEdge(tile.x,tile.y,HEX_SIZE,side)});
        }
    }
    let groups=null, borders=null, moving=[];
    let clock=0;
    function refresh(now) {
        clock=now;
        const calm=settings.reducedMotion || motion?.matches;
        const batch=new Map(), changed=new Set();
        let colorDirty=!groups, borderDirty=!borders;
        for(const entry of tiles.values()) {
            const {tile}=entry;
            if(entry.owner!==tile.camp) {
                const to=style(tile.camp);
                const start=tile.fadeStartTime, duration=tile.fadeDuration;
                const timed=!calm && Number.isFinite(start) && duration>0 && now<start+duration;
                const from=entry.tween?sample(entry.tween,start??now):entry.palette;
                entry.tween=timed && from!==to?tweenFor(batch,from,to,start,duration):null;
                entry.change=timed?{start,duration}:null;
                entry.owner=tile.camp; entry.palette=to;
                changed.add(entry); colorDirty=true;
            } else if(entry.tween && (calm || done(entry.tween,now))) {
                entry.tween=null; colorDirty=true;
            }
        }
        if(colorDirty) {
            const cells=new Map();
            for (const entry of tiles.values()) {
                const key=entry.tween || entry.palette;
                if (!cells.has(key)) cells.set(key,[]);
                cells.get(key).push(entry.tile);
            }
            groups=[...cells].map(([style,cells])=>({style,path:region(cells)}));
        }
        if(changed.size || moving.length) {
            for (const edge of edges) {
                const {a,b}=edge;
                if (changed.has(a) || changed.has(b)) {
                    const kind=borderKind(a.tile,b.tile);
                    if(kind!==edge.kind) {
                        const ca=changed.has(a)?a.change:null, cb=changed.has(b)?b.change:null;
                        const timing=ca && cb?(ca.start>cb.start?ca:cb):ca || cb;
                        const from=edge.tween?sample(edge.tween,timing?.start??now):edge.kind;
                        edge.tween=timing?tweenFor(batch,from,kind,timing.start,timing.duration):null;
                        edge.kind=kind; borderDirty=true;
                    }
                }
                if(edge.tween && (calm || done(edge.tween,now))) {
                    edge.tween=null; borderDirty=true;
                }
            }
        }
        if(borderDirty) {
            const camps=[],districts=[];
            moving=[];
            for(const {segment,kind,tween} of edges) {
                if (tween) moving.push({segment,tween});
                else if(kind===campBorder) camps.push(segment);
                else if(kind===districtBorder) districts.push(segment);
            }
            borders={camps,districts};
        }
    }
    function draw(c,material) {
        const offset=material==='runner'?3:0;
        for(const {style,path} of groups) {
            const color=Array.isArray(style)?style:sample(style,clock);
            c.fillStyle=shade(color.slice(offset,offset+3));
            c.fill(path,'evenodd');
        }
    }
    function drawMovingBorders(c) {
        if (!moving.length) return;
        const layers=[new Map(),new Map()];
        for (const {tween,segment} of moving) {
            sample(tween,clock).forEach((weight,i)=>{
                const bucket=Math.round(weight*32);
                if(!bucket)return;
                if(!layers[i].has(bucket))layers[i].set(bucket,[]);
                layers[i].get(bucket).push(segment);
            });
        }
        c.save();
        const alpha=c.globalAlpha;
        for (const [i,paint] of [drawCampBorders,drawDistrictBorders].entries()) {
            for(const [bucket,segments] of layers[i]) {
                c.globalAlpha=alpha*bucket/32;
                paint(c,segments);
            }
        }
        c.restore();
    }
    return {refresh,draw,borders:()=>borders,drawMovingBorders};
}
