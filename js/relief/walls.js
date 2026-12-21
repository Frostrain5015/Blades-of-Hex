import {W,poly,area,mark,wash,slope,random,stone} from './ink.js';
import {local,box,line,oval} from './brush.js';
import {gilt,high,edge,trim,jewel,fireCup,slab} from './gold.js';

function segment({a,b}) {
    const x=(a.x+b.x)/2,y=(a.y+b.y)/2;
    let tx=(b.y-a.y)/W,ty=(a.x-b.x)/W;
    if(tx<0||tx===0&&ty<0){tx=-tx;ty=-ty;}
    return {x,y,tx,ty,left:[x-tx*50,y-ty*50],right:[x+tx*50,y+ty*50]};
}
function threshold(c,{x,y,tx,ty}) {
    local(c,x,y,1,()=>{
        for(const d of [-1,1]){
            const u=35*d;
            box(c,u-4,-18,8,36,'#ba8753',edge,1.8);
            line(c,[u-2,-16,u-2,16],high,1.5);
            jewel(c,u,0,6,high);
        }
    },Math.atan2(ty,tx));
}
function block(c,{x,y,tx,ty}) {
    const pts=[x-tx*50,y-ty*50,x+tx*50,y+ty*50];
    local(c,0,0,1,()=>{
        for(const [offset,w,col] of [[7,31,edge],[5,28,'#604c50'],[0,27,'#927164'],[-7,26,'#514154'],
            [-13,27,edge],[-14,23,'#d1ac82'],[-15,18,'#896959'],[-15,13,'#524552'],[-16,3.2,'#d3a058']]){
            line(c,[pts[0],pts[1]+offset,pts[2],pts[3]+offset],col,w);
        }
        for(let k=0;k<5;k++){
            const u=(k-2)*20;
            const a=x+u*tx,z=y-15+u*ty;
            line(c,[a-ty*11,z+tx*11,a+ty*11,z-tx*11],'#3e2936a3',1.9);
            line(c,[a-ty*10+tx*1.5,z+tx*10+ty*1.5,a+ty*10+tx*1.5,z-tx*10+ty*1.5],'#ffedbd94',1.3);
        }
    });
}
function rubble(c,e) {
    const {x,y,tx,ty}=segment(e),rng=random(e.a,139+e.b.r);
    wash(c,x,y,80,45,'#28182d99',Math.atan2(ty,tx));
    for(let i=0;i<19;i++){
        const v=rng(-54,54),u=rng(-33,33);
        const a=x+tx*v-ty*u,z=y+ty*v+tx*u;
        if(i<6)local(c,a,z,rng(.44,1.04),()=>slab(c,0,0,24,11,6,i%2?'#af8458':'#7b696a',3),rng(-2,2));
        else stone(c,a,z,rng(2,8));
    }
}
export function walls(c,b) {
    const posts=new Map(),segments=b.partitions.walls.map(segment);
    if(b.showGates)for(const e of b.partitions.doors)threshold(c,segment(e));
    for(const e of b.broken)rubble(c,e);
    for(const e of segments) {
        for(const [x,y] of [e.left,e.right]){
            const k=Math.round(x)+','+Math.round(y);
            const p=posts.get(k)||{x,y,n:0};
            p.n++;posts.set(k,p);
        }
        wash(c,e.x+18,e.y+22,109,49,'#1712218e',Math.atan2(e.ty,e.tx));
        line(c,[e.left[0]+10,e.left[1]+18,e.right[0]+10,e.right[1]+18],'#21172d63',39);
    }
    c.save();c.lineCap='butt';
    for(const e of segments.sort((a,b)=>a.y-b.y))block(c,e);
    c.restore();
    const lamps=[];
    for(const {x,y,n} of posts.values()) {
        const end=n===1,light=end&&Math.abs(y-1335)<415&&Math.round(y/50)%2===0;
        shadowPillar(c,x,y,end,light);
        if(light)lamps.push([x,y-44]);
    }
    return lamps;
}
function shadowPillar(c,x,y,end,light) {
    const w=end?44:34;
    local(c,x,y,1,()=>{
        mark(c,9,14,w*.68,12,'#1f162973');
        slab(c,0,1,w,22,9,'#b29874',7);
        box(c,-w*.38,-22,w*.76,28,slope(c,-w/2,0,w,0,'#614644','#b99978','#776069','#352b41'),edge,2);
        trim(c,-w*.41,-4,w*.82,4);
        slab(c,0,-21,w,24,7,'#d6b38d',7);
        if(light)fireCup(c,0,-26,.72);
        else oval(c,0,-22,6,4,'#755356','#ffd794',1.5);
    });
}
