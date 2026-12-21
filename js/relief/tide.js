import {W,TAU,hash,random,key,corners,mask,poly,area,mark,wash,stone} from './ink.js';
import {HEX_NEIGHBORS} from '../../rules/hex.js';
import {waterDepthMask} from './waterDepth.js';

// Periodic fields in board coordinates. Compression along Y suggests reflection.
// Both water types sample the same flow, with light focusing on the shallow bed.
const sheets=new Map();
function surface(deep) {
    if(sheets.has(deep))return sheets.get(deep);
    const sheet=document.createElement('canvas');
    sheet.width=1024; sheet.height=768;
    const c=sheet.getContext('2d');
    const pixels=c.createImageData(sheet.width,sheet.height);
    const {sin,cos,abs,max}=Math;
    for(let i=0;i<sheet.height;i++) {
        const y=TAU*i/sheet.height;
        for(let j=0;j<sheet.width;j++) {
            const x=TAU*j/sheet.width;
            const u=x+.079*sin(3*x+3*y)+.045*cos(5*y-x);
            const v=y+.033*cos(6*x-4*y)+.019*sin(9*x+5*y);
            const current=sin(3*u+5*v)+.6*cos(2*u-11*v)+.3*sin(17*v+11*u);
            const reflection=sin(39*v+5*u+1.4*sin(11*u+28*v))+.56*cos(54*v-10*u+current)+.36*sin(79*y+13*u);
            let light=4.8*current+reflection*2.9+max(0,reflection-.77)*10+hash(j,i)*5;
            if(!deep) {
                const a=25*u+1.9*sin(y*20+x*3)+.45*cos(37*x+y*7);
                const b=31*v+1.7*sin(x*13-y*9)+.35*sin(29*y+x*10);
                const focus=abs(sin(a)+cos(b)+.57*sin(a-b+current)+.38*cos(a+b));
                light+=max(0,1-focus*4.6)**2*21+max(0,1-focus*1.7)*6;
            }
            const k=(i*sheet.width+j)*4;
            pixels.data[k]=(deep?24:54)+light;
            pixels.data[k+1]=(deep?78:148)+light*1.3;
            pixels.data[k+2]=(deep?106:147)+light*1.15;
            pixels.data[k+3]=255;
        }
    }
    c.putImageData(pixels,0,0);
    sheets.set(deep,sheet);
    return sheet;
}

function edge(t,i) {
    const point=j=>({x:t.x+corners[j][0],y:t.y+corners[j][1]});
    return [point(i),point((i+1)%6)];
}

// Trace shared half-edges once, including islands and open board-edge chains.
// Hex centres are never moved. Only the internal bands of the water are rounded.
function contours(edges,amplitude=1) {
    const id=p=>Math.round(p.x)+','+Math.round(p.y);
    const starts=new Map(edges.map(e=>[id(e[0]),e]));
    const ends=new Set(edges.map(e=>id(e[1])));
    const open=edges.filter(e=>!ends.has(id(e[0])));
    const paths=[];
    while(starts.size) {
        const first=open.pop() || starts.values().next().value;
        const points=[first[0]];
        let e=first;
        while(e) {
            starts.delete(id(e[0]));
            points.push(e[1]);
            e=starts.get(id(e[1]));
        }
        const loop=id(points[0])===id(points.at(-1));
        if(loop)points.pop();
        const at=i=>points[(i+points.length)%points.length];
        const path=new Path2D();
        const n=loop?points.length:points.length-1;
        for(let i=0;i<n;i++) {
            const a=at(i),b=at(i+1);
            for(let j=0;j<18;j++) {
                const f=j/18, x=a.x+(b.x-a.x)*f, y=a.y+(b.y-a.y)*f;
                const px=hash(Math.round(x),Math.round(y),81)-.5;
                const w=amplitude*(3.7*Math.sin(x*.041+y*.039)+2.15*Math.cos(y*.121-x*.1)+px*5.4);
                // Small inlet at the corner, then short broken sand bars.
                const end=f<.5?a:b, other=f<.5?at(i-1):at(i+2);
                const allow=loop || (f<.5?i>0:i<n-1);
                const t=allow ? .062*Math.max(0,1-Math.min(f,1-f)*3.5)**2:0;
                path.lineTo(x+w*(b.y-a.y)/100+(other.x-end.x)*t,
                    y-w*(b.x-a.x)/100+(other.y-end.y)*t);
            }
        }
        if(loop)path.closePath(); else path.lineTo(points.at(-1).x,points.at(-1).y);
        paths.push(path);
    }
    return paths;
}
function band(c,paths,color,width,dash=[]) {
    c.setLineDash(dash);
    for(const p of paths)area(c,p,null,color,width);
    c.setLineDash([]);
}
function bank(c,paths) {
    // Transparent aquamarine shelf, reflected foam, wet sand, dark cut bank.
    for(let i=8;i>0;i--)band(c,paths,'#b7f3c02a',i*12+15);
    band(c,paths,'#ceffea99',57,[1,16,28,19,3,7,13,39,11,7]);
    band(c,paths,'#55b7ad',54);
    band(c,paths,'#96e2ca',48,[79,4,65,7,7,2]);
    band(c,paths,'#e6fff0',40,[57,4,69,13,22,2,17,6]);
    band(c,paths,'#b6e4cb',36);
    band(c,paths,'#fff5ce',31,[91,2,57,6]);
    band(c,paths,'#a18b5f',26);
    band(c,paths,'#dec38a',23);
    band(c,paths,'#f8e2a7',19,[26,5,41,13,3,8]);
    band(c,paths,'#554c3a',10);
    band(c,paths,'#9c8359',8,[7,3,13,2,8,5]);
}
function skerry(c,x,y,r,submerged) {
    if(!submerged) {
        mark(c,x,y+r*.25,r*1.56,r*.57,'#ebffea');
        mark(c,x+r*.5,y+r*.26,r*1.5,r*.42,'#30847c');
    }
    stone(c,x,y,r,submerged);
    if(submerged)mark(c,x,y,r*1.25,r*.91,'#76c5b570');
}
function shoal(c,t) {
    const rng=random(t,723);
    const x=t.x+rng(-42,42),y=t.y+rng(-38,38);
    if(rng()<.57) {
        wash(c,x,y,54,22,'#d4d58288',-.3);
        for(let i=0;i<rng(4,11);i++) {
            const d=rng(-35,35);
            skerry(c,x+d,y+d*-.31+rng(-7,9),rng(2,10),true);
        }
    }
    for(let j=0;j<4;j++) {
        const x=t.x+rng(-73,73),y=t.y+rng(-57,57);
        for(let i=0;i<6;i++) mark(c,x+rng(-23,23),y+rng(-7,7),rng(.7,2.65),rng(.55,1.68),'#f9ffdb65');
    }
}
function rocks(c,coasts,byKey) {
    for(const coast of coasts) {
        const t=byKey.get(key(coast.land)), water=byKey.get(key(coast.water));
        if(water.isPort)continue;
        const rng=random(t,coast.landEdge*55+733);
        const [a,b]=edge(t,coast.landEdge);
        const nx=(water.x-t.x)/W,ny=(water.y-t.y)/W;
        const place=rng(.18,.82);
        if(rng()>.4) {
            const dx=a.x+(b.x-a.x)*place+nx*17,dy=a.y+(b.y-a.y)*place+ny*17;
            const r=rng(5,12);
            skerry(c,dx-r,dy-3,r*.75,false);
            skerry(c,dx,dy,r,false);
            skerry(c,dx+r*1.42,dy+2,r*.43,false);
            skerry(c,dx+nx*12+r,dy+ny*10,r*.31,false);
        }
        for(let i=0;i<23;i++) {
            const u=rng(),d=rng(18,36);
            mark(c,a.x+(b.x-a.x)*u+nx*d,a.y+(b.y-a.y)*u+ny*d,rng(.6,2.3),rng(.6,1.6),'#f5ffe5d9');
        }
    }
}

// Open water has long, wind-sheared curls. A few ivory tips carry the light.
const swell=new Path2D('M-41 4 Q-27 4 -19 -2 Q-6 -13 5 -10 Q14 -8 14 -4 Q9 -7 7 -4 C6 1 20 5 39 3 Q20 9 5 4 Q-5 1 -19 5 Q-30 8 -41 4');
const crest=new Path2D('M-35 3 Q-23 1 -16 -5 Q-5 -15 6 -12 Q17 -9 13 -3 Q9 -7 7 -4 Q6 -2 10 0 Q-2 -2 -1 -6 Q-9 -5 -14 -2 Q-23 4 -35 3');
const cap=new Path2D('M-13 -7 Q-5 -15 6 -12 Q17 -9 13 -3 Q11 -10 6 -7 Q2 -9 -1 -6 Q-2 -9 -13 -7');
const ripple=new Path2D('M-23 2 C-6 2 -7 -7 6 -3 Q15 0 25 -1 Q18 2 6 -1 C-4 -4 -12 5 -23 2');
function waves(c,t,deep) {
    const rng=random(t,610);
    for(let j=0;j<12;j++) {
        const x=t.x+rng(-80,80), y=t.y+rng(-74,74), len=rng(6,34);
        mark(c,x,y,len,1.1,deep?'#062f4269':'#0e6d735c',-.035);
        mark(c,x-5,y-1.7,len*.64,.93,deep?'#86c8cc63':'#d1fff294',-.035);
    }
    if(!deep)return;
    const main=Math.floor(rng(0,3));
    for(let j=0;j<3;j++) {
        c.save();
        c.translate(t.x+rng(-49,49),t.y+(j-1)*44+rng(-14,14));
        const z=rng(.64,1.16);
        c.scale(z,z*rng(.74,1.18));
        if(j===main && rng()>.16) {
            area(c,swell,'#103d58');
            area(c,crest,'#4d9cab');
            area(c,cap,'#bde7dc');
            if(rng()<.34) {
                c.save();c.translate(-31,11);c.scale(.56,.6);
                area(c,swell,'#17435e');area(c,crest,'#589caa');area(c,cap,'#aed1ce');
                c.restore();
            }
            poly(c,[-26,6,-14,2,-7,1,-17,5],'#68a7ac');
            poly(c,[8,1,18,2,30,3,17,4],'#8ac5bf');
            for(let k=0;k<5;k++)mark(c,rng(7,22),rng(-14,-6),rng(.6,1.9),.94,'#b7e8df');
            c.translate(rng(-22,28),10);
        }
        area(c,ripple,'#7bb8bca6');
        c.translate(rng(-15,14),5);
        c.scale(.54,.81);
        area(c,ripple,'#5699ada8');
        c.restore();
    }
}

export function drawWater(c,b) {
    const {tiles,byKey,coasts}=b;
    const deep=tiles.filter(t=>t.surface==='deepWater');
    const shallow=tiles.filter(t=>t.surface==='shallowWater');
    const all=mask([...shallow,...deep]), shelf=[];
    for(const t of deep)HEX_NEIGHBORS.forEach(([q,r],i)=>{
        if(byKey.get((t.q+q)+','+(t.r+r))?.surface==='shallowWater')shelf.push(edge(t,5-i));
    });
    const banks=contours(coasts.map(e=>edge(byKey.get(key(e.land)),e.landEdge)));
    c.save();
    c.clip(all);
    area(c,all,c.createPattern(surface(!shallow.length),'repeat'));
    for(const t of shallow) {
        shoal(c,t);
        waves(c,t,false);
    }
    if(deep.length&&shallow.length) {
        const film=document.createElement('canvas');
        film.width=b.width;film.height=b.height;
        const brush=film.getContext('2d');
        area(brush,all,brush.createPattern(surface(true),'repeat'));
        for(const t of deep)waves(brush,t,true);
        const {mask,width,height}=waterDepthMask(b);
        brush.globalCompositeOperation='destination-in';
        brush.drawImage(mask,0,0,width,height);
        c.drawImage(film,0,0);
        film.width=film.height=1;
        // A low-contrast, broken indication of the old shelf. The colour
        // transition itself is continuous; no hard cutoff at the trace.
        const drop=contours(shelf,1.85);
        band(c,drop,'#23667b20',12);
        band(c,drop,'#a2eed126',2.6,[17,19,33,20,5,28,44,28]);
    }else if(deep.length) {
        for(const t of deep)waves(c,t,true);
    }
    bank(c,banks);
    rocks(c,coasts,byKey);
    c.restore();
    return all;
}
