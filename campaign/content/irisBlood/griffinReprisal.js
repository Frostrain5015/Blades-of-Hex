import { isPlayableBoardTile } from '../../../rules/boardLayout.js';
import { isLandTile } from '../../../rules/surfaces.js';
import { GRIFFIN_ROADS } from './griffinGateMap.js';
import { campaignProtected } from '../../../rules/campaignCombat.js';
import { hexDistance } from '../../../rules/hex.js';
import { getTargetingAreaTiles } from '../../../rules/targeting.js';

const CROWN=1, PETRA=2;
const SEPARATE_BLASTS=3; // Radius-one footprints no longer overlap.
const FACTION_WEIGHT=1000, SORTIE_WEIGHT=250;
const roadTiles=new Set(GRIFFIN_ROADS.flatMap(({cells})=>cells.map(qr=>qr.join(','))));
const targetKey=({q,r})=>q+','+r;

function chooseAimPoints(candidates) {
    const n=candidates.length;
    // Precompute the expensive spatial work. The three-bomber search costs
    // a few scalar comparisons per combination even on a crowded board.
    const pairs=Array.from({length:n},()=>new Float32Array(n));
    for(let a=0;a<n;a++)for(let b=a+1;b<n;b++) {
        const left=candidates[a],right=candidates[b];
        const gap=hexDistance(left.center,right.center);
        pairs[a][b]=gap<SEPARATE_BLASTS?-Infinity:Math.min(gap,6)*2+Math.min(gap,12)*.25;
    }
    let bestScore=0,best=[];
    function consider(picks,bonus=0) {
        const mask=picks.reduce((n,aim)=>n|aim.mask,0);
        const forceCount=Number(!!(mask&CROWN))+Number(!!(mask&PETRA));
        const score=forceCount*FACTION_WEIGHT+picks.length*SORTIE_WEIGHT+bonus+picks.reduce((n,aim)=>n+aim.power,0);
        if(score>bestScore){best=picks;bestScore=score;}
    }
    for(let a=0;a<n;a++) {
        const first=candidates[a];
        consider([first]);
        for(let b=a+1;b<n;b++) {
            const second=candidates[b],ab=pairs[a][b];
            if(ab===-Infinity)continue;
            consider([first,second],ab);
            for(let d=b+1;d<n;d++) {
                const third=candidates[d],ad=pairs[a][d],bd=pairs[b][d];
                if(ad===-Infinity||bd===-Infinity)continue;
                const mask=first.mask|second.mask|third.mask;
                const coverage=(mask===(CROWN|PETRA)?2:1)*FACTION_WEIGHT;
                const score=coverage+3*SORTIE_WEIGHT+ab+ad+bd+first.power+second.power+third.power;
                if(score>bestScore){best=[first,second,third];bestScore=score;}
            }
        }
    }
    return best;
}

// An army packed into a single corner still sees three aircraft. Spare
// bombs hit vacant approaches, not the same formation for a second time.
function fillOutWave(state,aims,viable) {
    if(aims.length===3)return aims;
    const vacant=[];
    for(const tile of state.tiles) {
        if(!isPlayableBoardTile(tile)||tile.isCity||tile._campaignStructure||campaignProtected(state,tile))continue;
        if(getTargetingAreaTiles(state,tile).some(t=>t.unit?.hp>0||t._campaignStructure
            || ((t.isCity||t.isUrban)&&t.hp>0)))continue;
        let nearestEnemy=Infinity;
        for(const target of viable.keys())nearestEnemy=Math.min(nearestEnemy,hexDistance(tile,target));
        const quality=(roadTiles.has(targetKey(tile))?5:0)+(isLandTile(tile)?4:0)
            +(tile.camp===state.factions.crown||tile.camp===state.factions.petra?3:0)
            -nearestEnemy*.65;
        vacant.push({tile,quality});
    }
    while(aims.length<3) {
        let best=null,bestScore=-Infinity;
        for(const {tile,quality} of vacant) {
            const gap=Math.min(...aims.map(other=>hexDistance(tile,other)));
            if(gap<SEPARATE_BLASTS)continue;
            const score=Math.min(10,gap)*1.6+quality;
            if(score>bestScore){best=tile;bestScore=score;}
        }
        if(!best)break;
        aims.push(best);
    }
    return aims;
}

function strongest(candidates,camp,predicate=()=>true) {
    let best=null,most=0;
    for(const aim of candidates) {
        const count=aim.counts[camp];
        if(count>most&&predicate(aim)) {best=aim;most=count;}
    }
    return best;
}

/** All aircraft choose aim points on the same pre-strike board. */
export function planGriffinReprisal(state) {
    const {crown,petra}=state.factions;
    const viable=new Map();
    for(const tile of state.tiles) {
        const u=tile.unit;
        if(!u||u.hp<=0||u._campaignTargetable===false||campaignProtected(state,tile,u))continue;
        if(u.camp===crown)viable.set(tile,CROWN);
        else if(u.camp===petra)viable.set(tile,PETRA);
    }
    if(!viable.size)return [];
    const candidates=[];
    for(const center of state.tiles) {
        const hits=getTargetingAreaTiles(state,center).filter(t=>viable.has(t));
        if(!hits.length)continue;
        const crownHits=hits.filter(t=>viable.get(t)===CROWN).length;
        const counts={[CROWN]:crownHits,[PETRA]:hits.length-crownHits};
        const mask=(counts[CROWN]?CROWN:0)|(counts[PETRA]?PETRA:0);
        candidates.push({center,counts,mask,power:hits.length*4+(viable.has(center)?3:0)});
    }
    const selected=chooseAimPoints(candidates);
    // Keep the traditional Crown and Petra coverage first when there are
    // separate opportunities. If a faction is gone, prioritize the
    // remaining army's formations before falling back to empty terrain.
    const crownFirst=strongest(selected,CROWN,a=>selected.some(b=>b!==a&&(b.mask&PETRA)))
        ?? strongest(selected,CROWN);
    const petraSecond=strongest(selected,PETRA,a=>a!==crownFirst);
    const ordered=[...[crownFirst,petraSecond].filter(Boolean),
        ...selected.filter(a=>a!==crownFirst&&a!==petraSecond)].map(a=>a.center);
    return fillOutWave(state,ordered,viable);
}
