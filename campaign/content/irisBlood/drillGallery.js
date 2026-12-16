import { axialToBoardPixel } from '../../../rules/boardLayout.js';
import { HEX_NEIGHBORS } from '../../../rules/hex.js';
import { canonicalHexEdgeKey } from '../../../rules/surfaces.js';
import { registerFxLayer } from '../../../js/fxRegistry.js';
import { createPalaceWallArt } from './palaceWallsArt.js';
import { DRILL_GALLERY_EDGE as EDGE } from './drillMap.js';

export const drillCourt = axialToBoardPixel(2,-EDGE);

// The same edge set both blocks movement/melee and supplies the stock
// walls pass. Only the outer side returns extend into render-only filler.
function buildRails(state) {
    const walls=[], blocked=new Set();
    for (const a of state.tiles) {
        if (Math.abs(a.r)>=EDGE) continue;
        const gate = a.x < drillCourt.x ? a.r===-3 || a.r===-2 : a.r===1;
        for (const [dq,dr] of HEX_NEIGHBORS) {
            const q=a.q+dq, r=a.r+dr, b=state.tileMap.get(q+','+r);
            if (b && Math.abs(r)===EDGE) {
                walls.push({a,b});
                blocked.add(canonicalHexEdgeKey(a,b));
            } else if (!b && !gate && Math.abs(r)<=EDGE) {
                walls.push({a,b:axialToBoardPixel(q,r)});
            }
        }
    }
    return {walls,doors:[],blocked};
}

function slab(c, points, color) {
    c.beginPath();
    for (const [i,[x,y]] of points.entries()) i ? c.lineTo(x,y) : c.moveTo(x,y);
    c.closePath();
    c.fillStyle=color;
    c.fill();
    c.strokeStyle='#76624c';
    c.lineWidth=1;
    c.stroke();
}

function bench(c, q, r, width) {
    const {x,y}=axialToBoardPixel(q,r), half=width/2;
    c.save();c.translate(x,y);
    for(const [i,dy] of [-16,-5,6].entries()) {
        slab(c,[[-half-i*2,dy],[half+i*2,dy],[half+i*2+2,dy+10],[-half-i*2-2,dy+10]],['#ad9b80','#caba9b','#b6a687'][i]);
    }
    c.restore();
}

function courtAwning(c) {
    c.save();c.translate(drillCourt.x,drillCourt.y);
    c.fillStyle='#6f5942';
    c.fillRect(-85,-42,3,54);
    c.fillRect(82,-42,3,54);
    slab(c,[[-86,-68],[85,-68],[96,-44],[-96,-44]],'#8a3433');
    slab(c,[[-96,-44],[96,-44],[96,-39],[-96,-39]],'#652926');
    c.strokeStyle='#ae885a';
    c.beginPath();c.moveTo(-96,-39);c.lineTo(96,-39);c.stroke();
    c.restore();
}

export function showDrillGallery(state, camera) {
    const partitions=buildRails(state);
    state._campaignBlockedEdges=partitions.blocked;
    const walls=createPalaceWallArt(partitions);
    if (camera) camera.walls=walls;
    // Only the scenery is painted here. Occupants, HP and flags go
    // through the ordinary engine renderer and can be inspected normally.
    const unbind=registerFxLayer('ground',c=>{
        bench(c,2,-EDGE,188);
        courtAwning(c);
        bench(c,-2,-EDGE,138);
        bench(c,6,-EDGE,138);
        bench(c,-6,EDGE,138);
        bench(c,2,EDGE,138);
    });
    return ()=>{
        unbind();
        if (camera?.walls===walls) delete camera.walls;
        if (state._campaignBlockedEdges===partitions.blocked) delete state._campaignBlockedEdges;
    };
}
