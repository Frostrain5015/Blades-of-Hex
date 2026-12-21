import {clamp,hash,mix} from './ink.js';

const fields=new WeakMap();
const influence=142;
const smooth=t=>t*t*(3-2*t);

function noise(x,y,salt) {
    const i=Math.floor(x),j=Math.floor(y),u=smooth(x-i),v=smooth(y-j);
    return mix(mix(hash(i,j,salt),hash(i+1,j,salt),u),
        mix(hash(i,j+1,salt),hash(i+1,j+1,salt),u),v)-.5;
}

// One continuous material-weight field, like the land margins. The renderer
// clips it to the exact union of water hexes; depth rules never sample this.
export function waterDepthMask(b) {
    if(fields.has(b))return fields.get(b);
    const step=Math.max(3,Math.sqrt(b.width*b.height/1.4e6));
    const w=Math.ceil(b.width/step),h=Math.ceil(b.height/step);
    const shallow=new Float32Array(w*h),deep=new Float32Array(w*h);
    const radius=influence/step;
    for(const t of b.tiles) {
        if(t.surface==='land')continue;
        const values=t.surface==='deepWater'?deep:shallow;
        const cx=t.x/step-.5,cy=t.y/step-.5;
        const right=Math.min(w,cx+radius),bottom=Math.min(h,cy+radius);
        for(let y=Math.max(0,Math.ceil(cy-radius));y<bottom;y++) {
            const dy=(y-cy)/radius;
            for(let x=Math.max(0,Math.ceil(cx-radius));x<right;x++) {
                const dx=(x-cx)/radius,d=1-dx*dx-dy*dy;
                if(d>0)values[y*w+x]+=d*d*d;
            }
        }
    }
    const mask=document.createElement('canvas');
    mask.width=w;mask.height=h;
    const context=mask.getContext('2d'),image=context.createImageData(w,h),p=image.data;
    for(let y=0;y<h;y++)for(let x=0;x<w;x++) {
        const i=y*w+x;
        if(!deep[i])continue;
        if(!shallow[i]){p[i*4+3]=255;continue;}
        const ratio=deep[i]/(deep[i]+shallow[i]),a=(x+.5)*step,v=(y+.5)*step;
        const warp=.22*noise(a/54,v/31,61)+.095*noise(a/19,v/14,73);
        const blend=clamp(ratio+warp*4*ratio*(1-ratio));
        // Let fine shoal features fade into water, not against a hex silhouette.
        p[i*4+3]=Math.round(255*blend);
    }
    context.putImageData(image,0,0);
    const value={mask,width:w*step,height:h*step};
    fields.set(b,value);
    return value;
}
