import { drawEdictBrokenRing } from './edictLightningRing.js';
import { UNIT_BADGE_CENTER_Y, UNIT_BADGE_RADIUS } from './unitBadgeRenderer.js';

const pendingByBoard=new WeakMap();
const lifetime=720;
const pulse=(t,start,length)=> t<start || t>=start+length ? 0
    : Math.min(1,(t-start+12)/34)*(1-(t-start)/length)**1.4;

export function purpleHeartGlow(age,quiet=false) {
    return pulse(age,0,230)*(quiet?.38:.65) + (quiet ? 0 : pulse(age,405,235)*.40);
}

export function queuePurpleHeartImpact(state,entry,at) {
    const board=state.tiles, {q,r}=entry;
    if(!Array.isArray(board) || !Number.isFinite(q) || !Number.isFinite(r))return;
    let hits=pendingByBoard.get(board);
    if(!hits)pendingByBoard.set(board,hits=[]);
    if(hits.length>=48)hits.shift();
    hits.push({q,r,at,seed:q*31+r*17});
}

export function drawPurpleHeartImpacts(c,state,now,canSee,reducedMotion=false) {
    const hits=pendingByBoard.get(state.tiles);
    if(!hits?.length)return;
    const quiet=reducedMotion || globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    for(let i=hits.length-1;i>=0;i--) {
        const {q,r,at,seed}=hits[i], age=now-at;
        if(age>=lifetime){hits.splice(i,1);continue;}
        const alpha=purpleHeartGlow(age,quiet);
        if(alpha<=0 || !canSee(q,r))continue;
        const tile=state.tileMap.get(q+','+r);
        if(!tile)continue;
        c.save();
        c.translate(tile.x,tile.y+UNIT_BADGE_CENTER_Y);
        c.rotate(age>=405 ? -.30 : .18);
        c.globalAlpha*=alpha;
        drawEdictBrokenRing(c,seed+(age>=405?11:0),UNIT_BADGE_RADIUS+3,1.05);
        c.restore();
    }
}
