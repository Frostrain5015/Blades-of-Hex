// Territory colour belongs to the earth, not to the assembled board image.
import {HEX_NEIGHBORS} from '../../rules/hex.js';
import {canonicalRiverSegmentKey} from '../../rules/hydrography.js';
import {area,corners,hash,mask} from './ink.js';

import {FACTION_PALETTE} from '../../rules/camps.js';
const earth={
    red:[190,60,50,.69,'#d45d4c'], purple:[120,62,153,.67,'#a174bf'],
    yellow:[217,157,38,.69,'#ebb94c'], blue:[43,112,157,.65,'#6098c2'],
    gray:[91,84,66,.40,'#a59983'],
};
for(const {id,flag} of FACTION_PALETTE){
    const rgb=flag.main.slice(1).match(/../g).map(x=>parseInt(x,16));
    if(rgb.length===3)earth[id]??=[...rgb,.68,flag.main];
}
const width=72, inset=13.5;
const cached=new WeakMap();

function inward(edge,t) {
    const nx=t.x-(edge[0]+edge[2])/2,ny=t.y-(edge[1]+edge[3])/2,l=Math.hypot(nx,ny);
    return [nx/l,ny/l];
}
function contour(segments) {
    const endpoints=new Map(),rail=new Path2D();
    const key=(x,y)=>Math.round(x*1e4)+','+Math.round(y*1e4);
    // At a turn, both offset edges use the same miter point; no dots or
    // unpainted gaps appear between the real hex segments.
    for(const [ax,ay,bx,by,nx,ny] of segments) {
        for(const endpoint of [key(ax,ay),key(bx,by)]) {
            if(!endpoints.has(endpoint))endpoints.set(endpoint,[]);
            endpoints.get(endpoint).push([nx,ny]);
        }
    }
    function point(x,y,nx,ny) {
        const links=endpoints.get(key(x,y));
        if(links.length===2) {
            const [u,v]=links.find(([u,v])=>u!==nx||v!==ny)||links[0];
            const m=1+nx*u+ny*v;
            if(m>.48)return [x+(nx+u)*inset/m,y+(ny+v)*inset/m];
        }
        return [x+nx*inset,y+ny*inset];
    }
    for(const [ax,ay,bx,by,nx,ny] of segments) {
        rail.moveTo(...point(ax,ay,nx,ny));
        rail.lineTo(...point(bx,by,nx,ny));
    }
    return rail;
}

function geometry(b) {
    const owners=new Map();
    const entry=t=>{
        if(!owners.has(t.owner))owners.set(t.owner,{camp:t.camp,segments:[],tiles:[]});
        return owners.get(t.owner);
    };
    for(const t of b.tiles) {
        if(t.surface!=='land')continue;
        entry(t).tiles.push(t);
        // Each shared edge is visited once. The two rails hug that edge,
        // with each stroke displaced solely onto its own faction's land.
        for(let i=0;i<3;i++) {
            const [q,r]=HEX_NEIGHBORS[i],n=b.byKey.get((t.q+q)+','+(t.r+r));
            if(n?.surface!=='land'||n.owner===t.owner)continue;
            const a=5-i,z=(6-i)%6;
            const ref=vertex=>({q:t.q,r:t.r,vertex});
            if(b.riverTopology.segmentsByKey.has(canonicalRiverSegmentKey(ref(a),ref(z))))continue;
            const [ax,ay]=corners[a],[zx,zy]=corners[z];
            const edge=[t.x+ax,t.y+ay,t.x+zx,t.y+zy];
            entry(t).segments.push([...edge,...inward(edge,t)]);
            entry(n).segments.push([...edge,...inward(edge,n)]);
        }
    }
    return owners;
}

function nearestDistances(data,w,h,step,segments) {
    data.fill(width*width);
    for(const [ax,ay,bx,by] of segments) {
        const dx=bx-ax,dy=by-ay,r2=dx*dx+dy*dy;
        const minX=Math.max(0,Math.floor((Math.min(ax,bx)-width)/step));
        const maxX=Math.min(w-1,Math.ceil((Math.max(ax,bx)+width)/step));
        const minY=Math.max(0,Math.floor((Math.min(ay,by)-width)/step));
        const maxY=Math.min(h-1,Math.ceil((Math.max(ay,by)+width)/step));
        for(let y=minY;y<=maxY;y++) {
            const v=(y+.5)*step-ay;
            for(let x=minX;x<=maxX;x++) {
                const u=(x+.5)*step-ax,t=Math.min(1,Math.max(0,(u*dx+v*dy)/r2));
                const X=u-t*dx,Y=v-t*dy,d=X*X+Y*Y,k=y*w+x;
                if(d<data[k])data[k]=d;
            }
        }
    }
}

function bake(b) {
    const owners=geometry(b),rails=[];
    const canvas=document.createElement('canvas');
    // Rasterise only the gradient; the ownership clip remains the exact hex path.
    const step=Math.max(2,Math.sqrt(b.width*b.height/2e6));
    const w=canvas.width=Math.ceil(b.width/step),h=canvas.height=Math.ceil(b.height/step);
    const c=canvas.getContext('2d'),grain=c.createImageData(w,h),pixels=grain.data;
    const data=new Float32Array(w*h);
    const result=document.createElement('canvas');
    result.width=w; result.height=h;
    const plate=result.getContext('2d');
    plate.scale(1/step,1/step);
    for(const {camp,tiles,segments} of owners.values()) {
        if(!segments.length)continue;
        const [r,g,b,strength,color]=earth[camp]||earth.gray;
        const clip=mask(tiles);
        rails.push({clip,rail:contour(segments),color});
        nearestDistances(data,w,h,step,segments);
        for(let y=0;y<h;y++)for(let x=0;x<w;x++) {
            const i=y*w+x,k=i*4;
            if(data[i]>=width*width) {pixels[k+3]=0;continue;}
            const d=Math.sqrt(data[i])/width,fade=(1-d)*(1-d)*(1+2*d);
            // Variations stay in map space, and break up the edge like dry pigment.
            const texture=.87+.23*hash(x,y,581);
            pixels[k]=r; pixels[k+1]=g; pixels[k+2]=b;
            pixels[k+3]=Math.round(255*strength*fade*texture);
        }
        c.putImageData(grain,0,0);
        plate.save();
        plate.clip(clip); // identical crop on every zoom
        plate.drawImage(canvas,0,0,w*step,h*step);
        plate.restore();
    }
    canvas.width=canvas.height=1;
    return {result,width:w*step,height:h*step,rails};
}

export function groundTerritory(c,b) {
    if(!cached.has(b))cached.set(b,bake(b));
    const {result,width,height,rails}=cached.get(b);
    c.drawImage(result,0,0,width,height);
    for(const {clip,rail,color} of rails) {
        c.save();
        c.clip(clip);
        c.lineJoin=c.lineCap='round';
        area(c,rail,null,'#392b26ba',10.2);
        area(c,rail,null,color,6.9);
        c.restore();
    }
}
