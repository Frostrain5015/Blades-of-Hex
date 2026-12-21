// All illustration coordinates are relative to a hex with circumradius 100.
export const R = 100, W = R * Math.sqrt(3), TAU = 2*Math.PI;
export const corners = [[W/2,50],[0,100],[-W/2,50],[-W/2,-50],[0,-100],[W/2,-50]];
export const key = ({q,r}) => q+','+r;
export const mix = (a,b,t) => a + (b-a)*t;
export const clamp = v => Math.max(0, Math.min(1, v));

export function hash(x,y,s=0) {
    let n = Math.imul(x,0x1f123bb5) ^ Math.imul(y,0x5f356495) ^ Math.imul(s+1,0x9e3779b9);
    n = Math.imul(n ^ n>>>16,0x7feb352d);
    n = Math.imul(n ^ n>>>15,0x846ca68b);
    return ((n ^ n>>>16)>>>0)/4294967296;
}
export function random({q,r},seed=0) {
    return (a=0,b=1) => mix(a,b,hash(q,r,++seed));
}

export function mask(tiles,size=1) {
    const p=new Path2D();
    for(const {x,y} of tiles) {
        for(let i=0;i<6;i++) {
            const [dx,dy]=corners[i];
            if(!i) p.moveTo(x+dx*size,y+dy*size);
            else p.lineTo(x+dx*size,y+dy*size);
        }
        p.closePath();
    }
    return p;
}
export function area(c,p,color,stroke,width) {
    if (color) { c.fillStyle=color; c.fill(p); }
    if (stroke) { c.strokeStyle=stroke; c.lineWidth=width; c.stroke(p); }
}
export function poly(c,points,color,stroke,width=1) {
    const p=new Path2D();
    for (let i=0;i<points.length;i+=2) p.lineTo(points[i],points[i+1]);
    if (color) p.closePath();
    area(c,p,color,stroke,width);
    return p;
}
export function mark(c,x,y,rx,ry,color,angle=0) {
    c.beginPath();
    c.ellipse(x,y,rx,ry,angle,0,TAU);
    c.fillStyle=color;
    c.fill();
}
export function wash(c,x,y,rx,ry,color,angle=0) {
    c.save();
    c.translate(x,y);
    c.rotate(angle);
    c.scale(rx,ry);
    const g=c.createRadialGradient(0,0,.1,0,0,1);
    g.addColorStop(0,color);
    g.addColorStop(1,color.slice(0,7)+'00');
    c.fillStyle=g;
    c.fillRect(-1,-1,2,2);
    c.restore();
}
export function slope(c,x,y,dx,dy,...colors) {
    const g=c.createLinearGradient(x,y,x+dx,y+dy);
    colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));
    return g;
}
export function stone(c,x,y,r,underwater=false) {
    c.save();
    c.translate(x,y);
    c.scale(r,r);
    mark(c,.32,.22,1.19,.47,underwater?'#1248596b':'#3d352b67');
    poly(c,[-1,.12,-.73,-.52,-.21,-.81,.52,-.66,.93,-.1,.78,.25,.02,.46,-.8,.36],
        underwater?'#326767':'#706859',underwater?'#275a5c':'#4c4336',.11);
    poly(c,[-.99,.09,-.72,-.52,-.21,-.8,.51,-.67,.04,-.16,-.74,.18],
        underwater?'#93b4a0':'#ddc899');
    poly(c,[.5,-.65,.91,-.1,.76,.23,-.02,.43,.06,-.14],underwater?'#407a77':'#938573');
    c.restore();
}

// Stationary pigment and tooth, generated once. Local texture reads in world space.
export function paper(c,clip,opacity) {
    const sheet=document.createElement('canvas');
    sheet.width=sheet.height=256;
    const brush=sheet.getContext('2d');
    const pixels=brush.createImageData(256,256);
    for(let i=0;i<65536;i++) {
        const l=hash(i,7)*255;
        pixels.data.set([l,l,l,255],4*i);
    }
    brush.putImageData(pixels,0,0);
    c.save();
    c.clip(clip);
    c.globalCompositeOperation='overlay';
    c.globalAlpha=opacity;
    c.fillStyle=c.createPattern(sheet,'repeat');
    c.fillRect(0,0,c.canvas.width,c.canvas.height);
    c.restore();
}
