import {TAU,W,mask,poly,wash,mark,slope,area,paper,hash,random} from './ink.js';
import {line,box,local,oval,path} from './brush.js';
import {groundTerritory} from './territory.js';
import {iris,high,edge,gilt,jewel,trim,mosaic,star,fireCup} from './gold.js';
import {arcade,skyline} from './arcade.js';
import {cx,cy,height,width} from './model.js';
const warm='#ffdea7';

// A repeating field of obliquely cut marble veins, underneath the inlays.
// Edges of the noise lattice wrap exactly, even at the largest camera zoom.
function marble(c) {
    const s=document.createElement('canvas');
    const w=s.width=768,h=s.height=768,ctx=s.getContext('2d'),im=ctx.createImageData(w,h);
    function noise(x,y,n) {
        const u=x*n,v=y*n,i=Math.floor(u),j=Math.floor(v),k=n-1;
        const a=(u-i)**2*(3-2*(u-i)),b=(v-j)**2*(3-2*(v-j));
        const f=(p,q)=>hash(p&k,q&k,180+n)-.5;
        return (f(i,j)*(1-a)+f(i+1,j)*a)*(1-b)+(f(i,j+1)*(1-a)+f(i+1,j+1)*a)*b;
    }
    for(let j=0,i=0;j<h;j++)for(let k=0;k<w;k++,i+=4){
        const x=k/w,y=j/h,v=x+y;
        const detail=noise(x,y,64)*.07+noise(x,y,128)*.04;
        const wisp=noise(v,y,8)+noise(v,y,32)*.22+detail;
        const t=noise(v+wisp*.052,y+.032*wisp,4)+wisp*.35;
        const vein=1/(1+Math.pow(73*(t+.18),2));
        const shade=t*59+vein*39+detail*85;
        im.data[i]=shade<0?36:255;im.data[i+1]=shade<0?19:219;
        im.data[i+2]=shade<0?50:187;im.data[i+3]=Math.abs(shade);
    }
    ctx.putImageData(im,0,0);
    c.fillStyle=c.createPattern(s,'repeat');c.fillRect(0,0,width,height);
}
function tiles(c,b,dawn) {
    const fill=dawn?['#936e5e','#c3a184','#a98271','#7a6067']:['#5d636f','#9c8e85','#93878a','#59546c'];
    box(c,0,0,width,height,slope(c,0,220,0,height-300,...fill));
    const rng=random({q:-3,r:3},42);
    for(let j=-10;j<=10;j++)for(let k=-13;k<=13;k++){
        const x=cx+(k+(j%2)*.5)*W,y=cy+j*108;
        const a=W/2-1;
        const tone=rng()<.5?'#ffebc2':'#32213e';
        const tile=[x-a,y,x,y-53,x+a,y,x,y+53];
        c.globalAlpha=rng(.025,.105);
        poly(c,tile,tone);
        c.globalAlpha=1;
        line(c,[x-a,y,x,y-54,x+a,y],'#39294031',2.9);
        line(c,[x-a,y+2,x,y-52,x+a,y+2],'#fce5bf3a',1.6);
        if((j+2*k)%4===0)poly(c,[x-9,y-54,x,y-60,x+9,y-54,x,y-48],'#35243b74','#ffdfa06c',1.2);
    }
    for(const t of b.tiles){
        const r=random(t,78);
        wash(c,t.x+r(-36,36),t.y,175,104,t.q>4?'#575a8e68':t.r<=-3?'#4a6e8a54':'#f5d49a41',-.28);
        for(let i=0;i<13;i++)mark(c,t.x+r(-76,76),t.y+r(-75,75),r(.8,8),r(.3,1.6),i%2?'#fff0d038':'#4228423b',-.42);
    }
    marble(c);
    // Pools of late firelight. Keep broad quiet stretches between rooms.
    for(const q of [-8,-4,0,4,8]) {
        wash(c,cx+q*W-96,cy-141,437,213,'#ffd58b31',-.42);
        wash(c,cx+q*W+125,cy+115,337,155,'#ab61462c',-.17);
    }
    // The blue-black perimeter tesserae stop exactly at the playable footprint.
    for(const [w,col] of [[63,'#211d30ac'],[56,'#a08a68'],[51,'#343249'],[35,'#4d4351'],[19,'#d5aa76'],[15,'#302941']])
        area(c,b.footprint,null,col,w);
    for(const t of b.tiles)if(Math.abs(t.r)===6&&t.q%4===0){
        c.save();c.globalAlpha=.38;local(c,t.x,t.y,1,()=>{c.scale(1,.7);mosaic(c,0,0,55,8);});c.restore();
    }
}
function carpet(c) {
    const first=cx-8*W,len=14*W;
    local(c,first,cy,1,()=>{
        box(c,0,-51,len,110,'#2c1428a6');
        box(c,0,-49,len,98,slope(c,0,-49,0,98,'#481a33','#993449','#ad3743','#822238','#4a162b'),edge,3);
        for(const d of [-1,1]){
            for(const [a,w,col] of [[47,2.5,'#f7c17c'],[39,9,'#501730'],[32,2,'#edb664'],[29,.95,'#e1995c']])
                line(c,[0,d*a,len,d*a],col,w);
            for(let i=0;i<84;i++){
                const x=W*(i+.5)/6,y=d*39;
                poly(c,[x-10,y,x,y-4,x+10,y,x,y+4],i%2?'#dea35e':'#b26548');
                mark(c,x+14,y,2,2,gilt);
            }
        }
        for(let i=0;i<28;i++){
            const x=i*W/2;
            poly(c,[x-41,0,x,-25,x+41,0,x,25],i%2?'#681b3135':'#57173860','#edb2686e',1.8);
            local(c,x,0,1,()=>{if(i%2)star(c,0,0,8,12,.47,'#df915aa0');else iris(c,0,2,.8,'#c88959','#68203b');});
        }
        for(let i=0;i<800;i++){
            const x=hash(i,9)*len;
            line(c,[x,-46,x+1,46],i%2?'#ffbd9613':'#33051d1c',1.6);
        }
    });
}
function reflections(c,dawn) {
    for(let i=-4;i<=4;i++) {
        const x=cx+(2*i-3)*W,y=cy-975;
        const dx=dawn?-310:-155,h=dawn?910:560;
        const color=dawn?'#ffe699':'#9bdfff';
        wash(c,x,y+2,280,300,color+'57');
        wash(c,x+6*W,cy+900,181,222,'#7389df48');
        if(i%3!==0)continue;
        const rng=random({q:i,r:8},511);
        for(let j=0;j<13;j++){
            const w=rng(4,31),x0=x+rng(-112,93),x1=x0+dx;
            poly(c,[x0,y,x0+w,y,x1+w*2.2,y+h,x1-w*.2,y+h],slope(c,x0,y,0,h,
                color+(dawn?'3b':'24'),color+'18',color+'00'));
        }
        local(c,x+dx*.48,y+h*.48,1,()=>{
            c.globalAlpha=dawn ? .175 : .068;c.transform(1,0,dx/h,1.48,0,0);
            const a=dawn?['#ff995e','#ffe796']:['#74cdff','#ea8bdb'];
            for(let j=0;j<10;j++){
                c.rotate(TAU/10);
                mark(c,0,51,14,39,a[j%2]);
                mark(c,0,51,6,27,'#fffdd5');
            }
            oval(c,0,0,23,23,'#ffe99a');
        });
    }
}
function stairs(c) {
    local(c,cx+2*W,cy,1,()=>{
        const y=-W*1.5,len=W*3;
        box(c,-57,y+6,123,len+6,'#30223789');
        box(c,-56,y,112,len,'#4b3640',edge,3);
        for(let j=0;j<7;j++){
            const x=-53+j*15;
            box(c,x,y,15,len,slope(c,x,0,15,0,'#fce7c1','#c7ae9b','#b4927b','#705766'),edge,1.4);
            line(c,[x+1,y,x+1,y+len],high,2);
            for(let k=0;k<6;k++){
                const v=y+(k+.3+(j%2)*.5)*W*.5;
                line(c,[x,v,x+14,v],'#56445a7d',1.7);
            }
        }
        for(let i=0;i<=3;i++){
            const u=y+i*W;
            trim(c,-58,u-4,115,8);
            for(const x of [-50,50])jewel(c,x,u,7,high);
        }
        // No tall rail across the central approach.
        for(const d of [-1,1])for(const j of [-1,1]) {
            const x=d*53,y=j*W*1.5;
            box(c,x-11,y-11,22,22,'#71564c',edge,3);jewel(c,x,y,7,gilt);
        }
    },-Math.PI/6);
}
export function drawFloor(c,b,sun,control) {
    skyline(c,sun);
    c.save();c.translate(17,51);
    area(c,b.footprint,'#100f21','#0b102169',105);
    c.restore();
    arcade(c,sun);
    box(c,0,0,width,height,slope(c,0,0,0,height,...(sun?
        ['#1410258c','#15102743','#17122a56','#100d22a3']:['#12112b91','#1111275a','#1a132757','#0a0d1e93'])));
    c.lineJoin='round';
    for(const [w,col] of [[74,'#211c32'],[65,'#604955'],[52,'#927353'],[48,'#524253'],[29,'#282333'],[24,'#b38b61']])
        area(c,b.footprint,null,col,w);
    c.save();c.clip(b.footprint);
    tiles(c,b,sun);
    if(control==='wash')for(const [camp,tone] of [['guard','#762e9c4b'],['crown','#b627264e'],['petra','#edb3185a']])
        area(c,mask(b.tiles.filter(t=>t.owner===camp)),tone);
    for(const [q,r,sz] of [[-2,0,203],[6,0,266],[-1,-4,131],[-5,4,139]]) {
        const t=b.byKey.get(q+','+r);
        wash(c,t.x,t.y,sz*1.52,sz*1.28,'#392a4d90');
        local(c,t.x,t.y,1,()=>{
            c.scale(1,.80);
            c.globalAlpha=q===6 ? .64 : .31;
            mosaic(c,0,0,sz,q===6?16:12,q===6);
        });
    }
    carpet(c);
    reflections(c,sun);
    box(c,0,0,width,height,slope(c,0,cy-1005,0,2010,'#0f152ca8','#201b3430','#2b10210b','#1b122938','#0b1024b9'));
    if(control!=='none') {
        c.save();c.globalAlpha=control==='wash' ? .48 : .66;
        groundTerritory(c,b);c.restore();
    }
    c.save();
    c.clip(mask(b.tiles.filter(t=>t.fortification==='trench')));
    stairs(c);
    c.restore();
    c.restore();
    area(c,b.footprint,null,'#c3a477',2.1);
    paper(c,fullFrame(),.105);
}
function fullFrame(){const p=new Path2D();p.rect(0,0,width,height);return p;}
