// Interior stone partitions on actual shared hex edges, not painted terrain.
// A doorway is a deliberate break in a partition, never a traversable wall.
import { canonicalHexEdgeKey } from '../../../rules/surfaces.js';
import { HEX_NEIGHBORS } from '../../../rules/hex.js';

export function buildPalacePartitions(tileMap) {
    const walls = new Map(), doors = new Map();
    const edge = (q,r,dq,dr,isDoor=false) => {
        const a=tileMap.get(q+','+r), b=tileMap.get((q+dq)+','+(r+dr));
        if(!a || !b)return;
        const key=canonicalHexEdgeKey(a,b);
        (isDoor?doors:walls).set(key,{a,b});
    };
    const cross = (q,first,last,gates) => {
        for (let r=first;r<=last;r++) {
            edge(q,r,1,0,gates.includes(r));
            edge(q,r,1,-1,gates.includes(r));
        }
    };
    const wing = (r,first,last) => {
        for(let q=first;q<=last;q++) {
            edge(q,r,0,1);
            edge(q,r,-1,1);
        }
    };
    // Three staggered sets of doorways preserve the carpeted axis and split
    // both galleries into rooms; the perimeter stays a longer open route.
    cross(-4,-5,5,[-4,-3,0,4]);
    cross(1,-5,5,[-4,-3,-1,0,1,3]);
    cross(4,-4,4,[-4,-3,0,4]);
    wing(-2,-8,-6); wing(-2,-1,-1); wing(-2,3,4);
    wing(1,-7,-5); wing(1,-1,0); wing(1,3,4);
    for (const key of doors.keys()) if (walls.has(key)) doors.delete(key);
    return { walls:[...walls.values()], doors:[...doors.values()], blocked:new Set(walls.keys()) };
}

// A wall-aware path gradient for scripted troops. Occupancy, MP, fort rules
// and final movement authority still belong to getMovableTiles / moveUnit.
export function palaceWalkDistances(tileMap, blocked, goal) {
    const distance=new Map();
    if (!goal)return distance;
    const queue=[goal];
    distance.set(goal,0);
    for(let i=0;i<queue.length;i++) {
        const a=queue[i], next=distance.get(a)+1;
        for(const [dq,dr] of HEX_NEIGHBORS) {
            const b=tileMap.get((a.q+dq)+','+(a.r+dr));
            if(!b || distance.has(b) || blocked?.has(canonicalHexEdgeKey(a,b)))continue;
            distance.set(b,next);queue.push(b);
        }
    }
    return distance;
}
