import {HEX_NEIGHBORS} from '../../rules/hex.js';
import {canonicalRiverSegmentKey} from '../../rules/hydrography.js';
import {W,hash,mix,random,mark,wash,stone,poly} from './ink.js';
import {tuft} from './meadow.js';

// One continuous field per material. A neighbourhood can include three terrain
// types at a corner. Normalising their contributions keeps the result independent
// of paint order, and a patch of like tiles has no internal seams.
const step=2, radius=146/step;
function noise(x,y,seed) {
    const i=Math.floor(x),j=Math.floor(y);
    const a=x-i,b=y-j,u=a*a*(3-2*a),v=b*b*(3-2*b);
    return mix(mix(hash(i,j,seed),hash(i+1,j,seed),u),
        mix(hash(i,j+1,seed),hash(i+1,j+1,seed),u),v)-.5;
}
function bend(x,y,seed) {
    return noise(x/33,y/29,seed)*20 + noise(x/11,y/13,seed+1)*10
        + noise(x/4,y/4,seed+2)*5 + (hash(x,y,seed+3)-.5)*2;
}
export function ground(c,b) {
    const w=Math.ceil(b.width/step),h=Math.ceil(b.height/step);
    const total=new Float32Array(w*h),woods=new Float32Array(w*h),stone=new Float32Array(w*h);
    for(const t of b.tiles) {
        if(t.surface!=='land')continue;
        const layer=t.terrain==='forest'?woods:t.terrain==='mountain'?stone:null;
        const cx=t.x/step-.5,cy=t.y/step-.5;
        const right=Math.min(w,cx+radius),bottom=Math.min(h,cy+radius);
        for(let y=Math.max(0,Math.ceil(cy-radius));y<bottom;y++) {
            const dy=(y-cy)/radius;
            for(let x=Math.max(0,Math.ceil(cx-radius));x<right;x++) {
                const dx=(x-cx)/radius,d=1-dx*dx-dy*dy;
                if(d<=0)continue;
                const weight=d*d*d, i=y*w+x;
                total[i]+=weight;
                if(layer)layer[i]+=weight;
            }
        }
    }
    const film=document.createElement('canvas');
    film.width=w;film.height=h;
    const ctx=film.getContext('2d'), pixels=ctx.createImageData(w,h),p=pixels.data;
    // Displace the pigments together, never the silhouette, grid or coast.
    for(let y=0;y<h;y++)for(let x=0;x<w;x++) {
        const i=y*w+x;
        if(!woods[i]&&!stone[i])continue;
        let j=i;
        if(woods[i]!==total[i]&&stone[i]!==total[i]) {
            const u=Math.round(x+bend(x,y,42)),v=Math.round(y+bend(x,y,84));
            if(u>=0&&u<w&&v>=0&&v<h&&total[v*w+u]>.0001)j=v*w+u;
        }
        const green=woods[j]/total[j],rock=stone[j]/total[j];
        const rim=4*(green*(1-green)+rock*(1-green-rock));
        const f=green*.62,m=rock*.80,edge=rim*.14;
        const a=f+m+edge;
        if(!a)continue;
        // Mossy yellow reflected light at the woodline. Bare ochre below scree.
        p[i*4]=(91*f+185*m+(226-56*Math.min(1,green*4))*edge)/a;
        p[i*4+1]=(114*f+153*m+171*edge)/a;
        p[i*4+2]=(53*f+120*m+75*edge)/a;
        p[i*4+3]=255*a;
    }
    ctx.putImageData(pixels,0,0);
    c.drawImage(film,0,0,w*step,h*step);
}

// A loose shelf of broken slabs, with warm light from the same direction as the peaks.
function shale(c,x,y,s,rng) {
    c.save();c.translate(x,y);c.scale(s,s*rng(.68,1.18));
    mark(c,3,2,17,4,'#503b2c65');
    poly(c,[-16,1,-8,-6,-6,-10,3,-12,9,-7,13,0,6,4,-7,3],'#84735b','#53473b',1.25);
    poly(c,[-15,1,-8,-6,-6,-10,3,-12,-1,-7,-3,-2,-7,1],'#f2d39d');
    poly(c,[-3,-2,3,-12,6,-5,2,1,-5,3],'#b59a73');
    poly(c,[6,-5,9,-7,13,0,7,2,1,3],'#665745');
    c.restore();
}

export function fringes(c,b) {
    const saplings=[];
    for(const t of b.tiles) {
        if(t.surface!=='land')continue;
        // Three directions visit each shared edge once.
        for(let i=0;i<3;i++) {
            const [q,r]=HEX_NEIGHBORS[i],n=b.byKey.get((t.q+q)+','+(t.r+r));
            if(n?.surface!=='land'||n.terrain===t.terrain||t.isUrban||n.isUrban)continue;
            const ref=vertex=>({q:t.q,r:t.r,vertex});
            if(b.riverTopology.segmentsByKey.has(canonicalRiverSegmentKey(ref(5-i),ref((6-i)%6))))continue;
            if(b.roads.some(route=>route.some((a,j)=>a===t&&(route[j+1]===n||route[j-1]===n))))continue;
            const rocky=t.terrain==='mountain'||n.terrain==='mountain';
            const wood=t.terrain==='forest'||n.terrain==='forest';
            const [a,d]=t.terrain===(rocky?'mountain':'forest')?[t,n]:[n,t];
            const nx=(d.x-a.x)/W,ny=(d.y-a.y)/W;
            const rng=random(t,11700+i*300),busy=a.built||d.built||a.span||d.span;
            const along=rng(-30,30),out=rng(-11,10);
            const x=(a.x+d.x)/2+out*nx-along*ny,y=(a.y+d.y)/2+out*ny+along*nx;
            wash(c,x,y,46,24,wood?'#51663389':'#b78554a0',Math.atan2(nx,-ny));
            // Ragged, short strokes catch the light between grass, stones and leaf litter.
            for(let k=0;k<19;k++) {
                const v=rng(-31,31),u=rng(-12,14);
                const px=x+nx*u-ny*v,py=y+ny*u+nx*v;
                mark(c,px,py,rng(1.2,9),rng(.6,2.5),k%3?'#ffe7a44c':wood?'#42522752':'#72533359',rng(-.46,.27));
            }
            if(rng()<(busy ? .55 : .16))continue;
            if(rocky) {
                if(rng()<.69)shale(c,x,y,rng(.53,1.18),rng);
                for(let j=0;j<7;j++) {
                    const u=rng(-9,21),v=rng(-22,22);
                    stone(c,x+nx*u-ny*v,y+ny*u+nx*v,rng(2,7.7)*(1-u*.019));
                }
            }
            if(wood&&!busy) {
                const count=rng()<(rocky ? .38 : .28)?2:1;
                for(let j=0;j<count;j++) {
                    const h=rng(23,46)*(j ? .69 : 1);
                    saplings.push({x:x+j*rng(11,21)-nx*5,y:y+j*rng(0,12)+h*.34-ny*5,h,
                        pine:rocky||rng()<.44,t,seed:16910+50*i+10*j});
                }
            }
            for(let k=0;k<4;k++)tuft(c,x+rng(-20,21),y+rng(1,13),rng(.28,.66),rng);
        }
    }
    return saplings;
}
