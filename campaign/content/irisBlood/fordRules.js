
import { hexDistance } from '../../../rules/hex.js';
import { FORD_WIN_ROUND, FORD_MORTARS } from './fordMap.js';

export const FORD_SHELL_POWER=28;
export const FORD_SPLASH_POWER=14;
export const FORD_BARRAGE_GAP_MS=660;
export const FORD_BARREL_GAP_MS=95;
export const fordBarrageDelay=(batch,barrel=0)=>batch*FORD_BARRAGE_GAP_MS+barrel*FORD_BARREL_GAP_MS;
const barrelOrder=new Map(FORD_MORTARS.map(({id},i)=>[id,i]));
const QUAY_GUN=FORD_MORTARS.at(-1).id;
const ROUNDS=3;
export const FORD_HP_FRACTION=.30;
export const fordTimeLeft=round=>Math.max(1,FORD_WIN_ROUND-round+1);
export const fordExpired=round=>round>=FORD_WIN_ROUND;
export const FORD_HEALTH_STAR_TEXT='将领生命值均未低于50%';
export const fordLeaderAboveHalf=unit=>!!unit&&unit.maxHp>0&&unit.hp*2>=unit.maxHp;
export const fordStars=(victory,{healthyLeaders=false,cutoff=false}={})=>victory?1+Number(healthyLeaders)+Number(cutoff):0;
// The battery can catch a unit in multiple blasts without allowing one
// enemy opening to erase a healthy unit.
export function fordCappedDamage(maxHp,damage,charged=0) {
    const remaining=Math.max(0,Math.round(maxHp*FORD_HP_FRACTION)-charged);
    return damage>0 ? Math.min(remaining,Math.max(1,Math.round(damage))) : 0;
}

const west=(a,b)=>a.x-b.x || a.q+a.r/2-b.q-b.r/2 || a.r-b.r;
const minDistance=(tile,list)=>list.length?Math.min(...list.map(t=>hexDistance(tile,t))):Infinity;
const emptyUnique=tiles=>[...new Set(tiles.filter(t=>t&&!t.unit))];

function sceneHits(scatter,count,picked,rng,avoid=[]) {
    const pool=[...scatter],used=picked.map(shot=>shot.tile),noise=new Map(pool.map(tile=>[tile,rng?.int(15)??0]));
    const result=[],clear=new Set(pool.filter(t=>minDistance(t,avoid)>1));
    while(pool.length&&result.length<count) {
        // Keep the misses close to action across the front, and avoid
        // landing every shell on the same nearest bit of ground.
        const score=tile=>9*Math.min(4,minDistance(tile,used))+(noise.get(tile)||0);
        pool.sort((a,b)=>Number(clear.has(b))-Number(clear.has(a))||score(b)-score(a)||west(a,b));
        const tile=pool.shift();
        used.push(tile);
        result.push({tile,unit:null});
    }
    if(result.length)for(let i=0,n=result.length;result.length<count;i++)result.push(result[i%n]);
    return result;
}

// Three guns follow the active Crown force, not the unoccupied north map.
// The easternmost gun exclusively serves the quay and sends one live shell
// among its three when a ship can take the hit. Every barrel fires per beat.
export function planFordSalvo(guns,eligible,scenery,previous=new Set(),rng,{northFocus=[],harborScenery=[],fleetTarget=null}={}) {
    const line=guns.filter(gun=>gun.id!==QUAY_GUN).sort((a,b)=>west(a.tile,b.tile));
    const quay=guns.find(gun=>gun.id===QUAY_GUN);
    const candidates=[...new Set(eligible)].filter(u=>u?.hp>0&&u.tile);
    const around=candidates.length?candidates.map(u=>u.tile):northFocus;
    const left=Math.min(...around.map(t=>t.x)),right=Math.max(...around.map(t=>t.x));
    const count=line.length*ROUNDS,liveLimit=Math.ceil(count*5/9);
    const picked=[],variation=new Map(candidates.map(u=>[u,rng?.int(12)??0]));
    for(let i=0;i<liveLimit&&candidates.length;i++) {
        const anchor=left+(right-left)*(i+.5)/liveLimit;
        const score=u=>24*Number(!previous.has(u.id))+6*Math.min(3,minDistance(u.tile,picked.map(s=>s.tile)))
            -27*Math.abs(u.tile.x-anchor)/Math.max(1,right-left)+(variation.get(u)||0);
        candidates.sort((a,b)=>score(b)-score(a)||west(a.tile,b.tile));
        const unit=candidates.shift();
        picked.push({tile:unit.tile,unit});
    }
    const empty=emptyUnique(scenery);
    const local=empty.filter(tile=>minDistance(tile,around)<=2);
    // An empty centre still deals splash. Prefer a genuinely harmless
    // nearby miss for the scene shells when there's enough room.
    picked.push(...sceneHits(local.length?local:empty.filter(tile=>minDistance(tile,around)<=3),count-picked.length,picked,rng,around));
    picked.sort((a,b)=>west(a.tile,b.tile));
    const port=fleetTarget?.hp>0&&fleetTarget.tile?[{tile:fleetTarget.tile,unit:fleetTarget}]:[];
    if(quay)port.push(...sceneHits(emptyUnique(harborScenery),ROUNDS-port.length,port,rng));
    // Use the east impact with the first, middle, or final shell without
    // changing where any gun is physically placed or drawing the match RNG.
    if(port.length===ROUNDS)port.push(...port.splice(0,rng?.int(ROUNDS)??1));

    return Array.from({length:ROUNDS},(_,batch)=>[
        ...line.flatMap((gun,i)=>{
            const shot=picked[i*ROUNDS+batch];
            return shot?[{...shot,gun,batch,barrel:barrelOrder.get(gun.id)??i,sector:'north'}]:[];
        }),
        ...(quay&&port[batch]?[{...port[batch],gun:quay,batch,barrel:barrelOrder.get(QUAY_GUN),sector:'quay'}]:[])
    ]).flat();
}
