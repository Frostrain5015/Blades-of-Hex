import {poly,area,mark,slope,stone,key,corners,wash} from './ink.js';
import {ink,night,sun,box,line,local,oval,timber,strut,shadow,stones,path} from './brush.js';
import {cottage} from './town.js';

function vertex(b,v) {
    for(const ref of v.refs){
        const t=b.byKey.get(key(ref));
        if(t)return [t.x+corners[ref.vertex][0],t.y+corners[ref.vertex][1]];
    }
}
export function channels(c,b) {
    for(const river of b.riverTopology.rivers.values()){
        const list=river.points.map(v=>vertex(b,v));
        const water=new Path2D();
        const w=river.width==='stream'?13:26;
        water.moveTo(...list[0]);
        for(let i=1;i<list.length-1;i++){
            const [x,y]=list[i],d=list[i+1];
            water.quadraticCurveTo(x,y,(x+d[0])/2,(y+d[1])/2);
        }
        water.lineTo(...list.at(-1));
        for(const [width,color] of [[w+17,'#53422f85'],[w+12,'#766346'],[w+8,'#efcc8f'],
            [w+3,'#9ce2cc'],[w,'#4aada7'],[w*.71,'#398e94'],[w*.38,'#337687']])area(c,water,null,color,width);
        c.setLineDash([18,26,7,16,3,11]);area(c,water,null,'#c2f4d9a3',2.3);c.setLineDash([]);
    }
}
function plank(c,x,y,w,d,seed) {
    box(c,x,y,w,d,seed%3===0?'#ae7442':seed%2?'#cb9457':'#dba562','#533420',1.4);
    line(c,[x+1,y+1,x+1,y+d-2],'#ffe697aa',1.4);
    line(c,[x+w*.51,y+6,x+w*.51,y+d*.72],'#78401f8a',1.1);
    for (const py of [y+3,y+d-4])mark(c,x+w*.5,py,1.2,1.15,ink);
}
function post(c,x,y) {
    box(c,x-3.6,y-6,7.2,15,'#77442a',ink,1.6);
    oval(c,x,y-6,4.8,3.5,'#f6d48a',ink,1.7);
    line(c,[x-3,y,x+3,y],'#dba455',1.7);
}
function deck(c,x,y,len,w,rails=true) {
    box(c,x+5,y+8-w/2,len,w,'#0a283974');
    box(c,x,y-w/2,len,w,'#774528',ink,4);
    const n=Math.round(len/10);
    for(let i=0;i<n;i++)plank(c,x+i*len/n,y-w/2,len/n,w,i);
    if(rails)for(const h of [-1,1])strut(c,[x,y+h*w/2],[x+len,y+h*w/2],4);
    const count=Math.ceil(len/41);
    for(let i=0;i<=count;i++)for(const h of [-1,1])post(c,x+i*len/count,y+h*w/2);
}
export function riverCrossings(c,b) {
    for(const {kind,segment} of b.riverTopology.crossings){
        const [x,y]=vertex(b,segment.from),[u,v]=vertex(b,segment.to);
        local(c,(x+u)/2,(y+v)/2,1,()=>{
            if(kind==='ford'){
                for(let i=-3;i<=3;i++){
                    oval(c,i*9,Math.sin(i*2)*6,9,5,'#e6ffd6');
                    stone(c,i*9,Math.sin(i*2)*6,7.5);
                }
            }else {
                stones(c,-45,-27,15,55,6);stones(c,30,-27,15,55,6);
                deck(c,-44,0,88,43);
            }
        },Math.atan2(v-y,u-x)+Math.PI/2);
    }
}
function viaduct(c,length,rail) {
    const n=Math.max(2,Math.round(length/118)),step=length/n;
    const steel=rail?'#485056':'#ab8b69';
    box(c,7,-15,length,72,'#0c243a6e');
    // Arches sit beneath the deck. Reflected light collects at the piers.
    for(let i=0;i<n;i++){
        local(c,i*step,0,1,()=>{
            const d='M0 11 H'+step+' V62 H'+(step-10)+' C'+(step-14)+' 21 15 21 10 62 H0Z';
            path(c,d,steel,ink,3);
            c.beginPath();c.moveTo(9,61);c.bezierCurveTo(19,14,step-18,14,step-9,61);
            c.strokeStyle=rail?'#95a4a6':'#eac690';c.lineWidth=5;c.stroke();
            for(let j=1;j<10;j++){
                const a=Math.PI*(j/10);
                line(c,[step/2+(step/2-10)*Math.cos(a),60-33*Math.sin(a),step/2+(step/2-4)*Math.cos(a),60-38*Math.sin(a)],ink,1.8);
            }
        });
    }
    for(let i=0;i<=n;i++){
        const x=i*step;
        if(i&&i<n){
            oval(c,x,58,27,10,'#acdfcd');oval(c,x+4,59,26,8,'#387a79');
            line(c,[x-33,66,x-12,68,x+21,67],'#f0fff0',2);
        }
        stones(c,x-10,22,20,39,5);
        stones(c,x-15,54,30,9,1);
    }
    box(c,0,-30,length,59,rail?'#625545':'#c3a481',ink,4);
    for(let i=0;i<length;i+=12){
        if(rail)box(c,i,-20,6,39,'#392e2c',ink);
        else {
            line(c,[i,-28,i,27],'#927048',1.3);
            line(c,[i+1,-24,i+1,24],'#f4d591',1.2);
        }
    }
    for(const s of [-1,1]){
        if(rail) {
            line(c,[0,s*13,length,s*13],night,7);
            line(c,[0,s*13-1,length,s*13-1],'#c1c1b8',3);
        }else line(c,[0,s*11,length,s*11],'#eed9b990',3.4);
        box(c,-3,s*27-6,length+6,12,steel,ink,2.2);
        line(c,[-3,s*27-5,length+2,s*27-5],rail?'#98a4ac':'#ffe4ad',3);
        for(let i=0;i<=n;i++) {
            const x=i*step;
            stones(c,x-9,s*27-13,18,19,2);
            if(rail){
                line(c,[x,s*27-12,x,s*27-38],night,4);
                box(c,x-6,s*27-42,12,9,sun,ink,2.8);
            } else box(c,x-11,s*27-17,22,7,'#fae7b3',ink,2);
        }
    }
    if(rail)for(let i=0;i<n;i++) {
        c.beginPath();c.moveTo(i*step,-66);c.quadraticCurveTo(i*step+step/2,-53,(i+1)*step,-66);
        c.strokeStyle='#27272a';c.lineWidth=1.7;c.stroke();
    }
}
export function spans(c,b) {
    const {bridge,broken}=b;
    if(bridge.length) {
        const a=bridge[0],d=bridge.at(-1);
        const length=Math.hypot(d.x-a.x,d.y-a.y);
        local(c,a.x,a.y,1,()=>{
            local(c,39,0,1,()=>viaduct(c,length-78,b.name==='gate'));
        },Math.atan2(d.y-a.y,d.x-a.x));
    }
    if(broken.length)for(const bank of [broken[0],broken.at(-1)]){
        const middle=broken[1],theta=Math.atan2(middle.y-bank.y,middle.x-bank.x);
        local(c,bank.x,bank.y,1,()=>{
            deck(c,16,0,99,55);
            for(const [i,l] of [20,8,30,13,21].entries()){
                poly(c,[115,-27+i*11,115+l,-25+i*11,111+l,-18+i*11,115,-16+i*11],'#5b3a29',ink,2);
            }
            for(const [x,y,a] of [[170,22,.48],[145,-16,-.55],[159,-4,1.23]]) {
                local(c,x,y,1,()=>timber(c,0,0,19,6),a);
            }
        },theta);
    }
}
export function beacon(c) {
    oval(c,0,3,22,8,'#e7f7cc');
    oval(c,2,1,20,8,'#75563c',ink,2);
    poly(c,[-15,0,-9,-45,9,-45,15,0,1,4],slope(c,-14,0,28,0,'#ffefc9','#f4da9b','#977658'),ink,2.6);
    poly(c,[-12,-29,11,-29,13,-18,-14,-18],'#bb462d',ink,1.2);
    box(c,-15,-49,30,7,'#916149',ink,2.1);
    box(c,-9,-63,18,14,'#ffe48a',ink,2);
    line(c,[0,-63,0,-49],ink,2.4);
    poly(c,[-14,-63,0,-76,14,-63],'#bc4c30',ink,2.4);
    wash(c,0,-55,27,22,'#fff18bbf');
}
function crane(c) {
    box(c,-6,-42,11,45,'#ad7143',ink,3);
    strut(c,[0,-18],[27,-45],5);
    strut(c,[-10,-36],[41,-50],6);
    line(c,[0,-42,0,-55,41,-50,41,-26],ink,2.2);
    path(c,'M41 -26 Q52 -17 40 -16 Q34 -15 34 -22',null,ink,3.5);
    oval(c,0,-43,6,6,'#d69c4b',ink,2);
}
export function harbors(c,b) {
    for(const ref of b.ports){
        const t=b.byKey.get(key(ref)),a=b.byKey.get(ref.landQ+','+ref.landR);
        const angle=Math.atan2(t.y-a.y,t.x-a.x);
        local(c,t.x,t.y,1,()=>{
            oval(c,7,17,80,39,'#0c435a62');
            local(c,0,0,1,()=>deck(c,-115,0,117,34,false),angle);
            deck(c,-60,10,120,43,false);
            const direction=Math.cos(angle)<0?-1:1;
            if(!t.unit)local(c,-42*direction,-2,.87,beacon);
            local(c,19*direction,14,.96,()=>{c.scale(direction,1);crane(c);});
            for(let i=0;i<3;i++){
                const x=i*13-26,y=i%2*7+8;
                timber(c,x,y,13,12);line(c,[x,y,x+13,y+12],ink,1.4);
            }
            for(let i=0;i<5;i++)mark(c,-20+i*12,41+Math.sin(i)*3,10,1.3,'#d8f7e2aa');
        });
        const x=a.x+(t.x-a.x)*.31, y=a.y+(t.y-a.y)*.31;
        if(!a.built)cottage(c,x,y,.64,3);
    }
}
