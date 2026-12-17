// Interior stone partitions on actual shared hex edges, not painted terrain.
// A doorway is a deliberate break in a partition, never a traversable wall.
import { canonicalHexEdgeKey } from '../../../rules/surfaces.js';
import { HEX_NEIGHBORS } from '../../../rules/hex.js';
import { visitPalaceEdges } from './palacePlan.js';

export function buildPalacePartitions(tileMap) {
    const walls = new Map(), doors = new Map();
    const edge = (q,r,dq,dr,isDoor=false) => {
        const a=tileMap.get(q+','+r), b=tileMap.get((q+dq)+','+(r+dr));
        if(!a || !b)return;
        const key=canonicalHexEdgeKey(a,b);
        (isDoor?doors:walls).set(key,{a,b});
    };
    visitPalaceEdges(edge);
    for (const key of doors.keys()) if (walls.has(key)) doors.delete(key);
    return { walls:[...walls.values()], doors:[...doors.values()], blocked:new Set(walls.keys()), revision:0 };
}

export function palaceWallsInArea(partitions, tiles) {
    if (!partitions) return [];
    const area = new Set(tiles);
    return partitions.walls.filter(edge=>area.has(edge.a) || area.has(edge.b));
}

export function breakPalaceWalls(partitions, edges) {
    if (!partitions || !edges.length) return;
    const removed = new Set(edges);
    partitions.walls = partitions.walls.filter(edge=>!removed.has(edge));
    for(const {a,b} of edges)partitions.blocked.delete(canonicalHexEdgeKey(a,b));
    partitions.revision++;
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
