import { enqueueResultFloatText } from '../../../js/floatTexts.js';
import { wardScanCoordinate } from './griffinGateArt.js';
import { QUIET_WARD_MS, WARD_SCAN_START, WARD_SCAN_MS, WARD_FALTER_MS } from './griffinVaroArt.js';

// Compare the actual geometric footprint, not the tower count. In phase one,
// the barracks can remain protected while the outwork goes dark.
export function presentGriffinWardChanges(state,before,after,{quiet=false,recast=false,opening=false}={}) {
    if ((!before&&!opening) || state._replayMode) return;
    before ||= new Set();
    const lost=[],gained=[];
    for (const tile of before) if (!after.has(tile) && tile.unit?.hp>0) lost.push(tile);
    for (const tile of after) if (!before.has(tile) && tile.unit?.hp>0) gained.push(tile);
    function queue(tiles,active) {
        tiles.sort((a,b)=>wardScanCoordinate(a)-wardScanCoordinate(b) || a.q-b.q || a.r-b.r);
        const start=active?(opening?(quiet?40:300):quiet?QUIET_WARD_MS:recast?WARD_SCAN_START:180)
            :quiet?QUIET_WARD_MS:WARD_FALTER_MS;
        const window=active&&!quiet&&recast?WARD_SCAN_MS:Math.min(640, 55*Math.max(tiles.length-1,0));
        tiles.forEach(({x,y,q,r},index)=>{
            const delayMs=Math.round(start+index*window/Math.max(tiles.length-1,1));
            enqueueResultFloatText({result:'wardCoverage',before:!active,after:active,
                x,y,q,r,delayMs,afterImpactMs:delayMs},{gs:state});
        });
    }
    queue(lost,false);
    queue(gained,true);
}
