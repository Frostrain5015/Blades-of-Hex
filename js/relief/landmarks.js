import {W,poly,wash,slope,mark,stone,random,TAU,key} from './ink.js';
import {line,local,box,shadow,path,oval} from './brush.js';
import {iris,edge,high,gilt,bronze,jewel,trim,slab,column,mosaic,star,fireCup} from './gold.js';
import {rose} from './arcade.js';

function platform(c,w,h,n=3) {
    wash(c,w*.13,h*.15,w*.81,h*.85,'#2116269c',.22);
    shadow(c,0,15,w*.52,h*.48);
    for(let i=0;i<n;i++)slab(c,0,5-i*8,w-i*12,h-i*4,9,
        slope(c,-w/2,0,w,0,'#ffe0a2','#d9c4ad','#8a7b89'),w*.12);
}
function flameStand(c,x,y,s=1) {
    local(c,x,y,s,()=>{
        slab(c,0,0,30,13,6,'#b49870',5);
        column(c,0,-4,16,26);
        fireCup(c,0,-32);
    });
}
function canopy(c,x,y,s,copper=false) {
    local(c,x,y,s,()=>{
        poly(c,[-27,4,-18,-14,-12,-19,0,-65,12,-19,18,-14,27,4,1,10],
            slope(c,-25,0,53,0,...(copper?['#9d6142','#ffd47a','#965532','#4e3133']:['#244556','#62b7b1','#316e82','#19314d'])),edge,2.5);
        for(let i=0;i<3;i++) {
            const w=22-5*i,y=-i*13;
            line(c,[-w,y,0,y+5,w,y],i?'#28304f9a':gilt,1.9);
        }
        line(c,[0,3,0,-70],gilt,2);
        jewel(c,0,-64,4,high);
    });
}
function arch(c,x,y,s,lit=true) {
    local(c,x,y,s,()=>{
        const d='M-16 0 V-19 Q-17 -38 0 -48 Q17 -38 16 -19 V0Z';
        path(c,d,'#211c30',edge,8);
        path(c,d,lit?slope(c,0,-48,0,48,'#b75342','#ffe988','#dd7636'):'#2e2337',gilt,3.7);
        line(c,[0,-45,0,0],edge,3);line(c,[-15,-22,15,-22],edge,2.6);
        if(lit)wash(c,0,-22,39,40,'#ffad3d46');
    });
}

function throne(c) {
    // The coronation chair is deliberately empty. Its gilded sun and velvet
    // back remain visible behind the later, occupied throne spawn.
    wash(c,8,-23,238,221,'#ffad455e');
    platform(c,255,119,5);
    slab(c,0,-24,186,76,11,'#763052');
    local(c,0,-25,1,()=>{
        c.scale(1,.51);mosaic(c,0,0,70,12,true);
    });
    for(const d of [-1,1]) {
        flameStand(c,d*83,10,1.05);
        column(c,d*73,-35,23,90);
        canopy(c,d*73,-127,.53,true);
    }
    local(c,0,-88,1,()=>{
        for(let i=0;i<26;i++){
            const a=i*TAU/26;
            local(c,0,0,1,()=>{
                poly(c,[-6,-44,0,i%2?-80:-93,6,-44],i%2?'#f5b959':'#ffdf82','#542b32',2);
                line(c,[0,-51,0,-76],high,1.4);
            },a);
        }
        oval(c,0,0,62,62,'#5b2e50',gilt,8);
        oval(c,0,0,55,55,null,high,2);
        for(let j=0;j<18;j++)local(c,0,0,1,()=>jewel(c,0,-58,3.9,'#c43c53'),j*TAU/18);
    });
    const seat='M-36 -11 L-43 -100 L-27 -122 L0 -142 L27 -122 L43 -100 L36 -11 Z';
    path(c,seat,'#63234a',edge,13);
    path(c,seat,slope(c,-36,-89,76,0,'#42213e','#893f71','#612055','#301230'),gilt,8);
    path(c,'M-32 -10 L-37 -99 L0 -134 L37 -99 L32 -10',null,high,2);
    for(let j=0;j<4;j++)for(let i=-1;i<=1;i++){
        const x=i*18+(j%2?5:-4),y=-95+j*17;
        line(c,[x-8,y+8,x,y,x+8,y+8],'#4911368c',2.3);
        mark(c,x,y,1.8,2.2,'#f4c288');
    }
    iris(c,0,-89,1.32,high,'#783828');
    poly(c,[-20,-133,-28,-154,-11,-146,0,-167,11,-146,28,-154,20,-133],gilt,edge,3);
    trim(c,-21,-137,42,7);
    jewel(c,0,-150,7,'#d83243');
    slab(c,0,-30,94,32,14,'#ad4982',9);
    line(c,[-26,-24,-14,-21,21,-21,37,-23],'#eca899',1.7);
    trim(c,-45,-11,90,9);
    for(let i=-3;i<=3;i++)mark(c,i*11,-7,2.3,2.1,'#683b3c');
    for(const d of [-1,1]){
        column(c,42*d,-1,14,38,true);
        slab(c,41*d,-42,19,35,10,'#e9bd66',4);
        oval(c,41*d,-47,10,9,gilt,edge,2.4);jewel(c,41*d,-48,5,high);
    }
    for(let j=0;j<4;j++) {
        box(c,-30,13+j*10,60,10,j%2?'#79254d':'#a33754',edge,1.3);
        for(const x of [-27,26])box(c,x,13+j*10,2,10,high);
    }
}
function chapel(c) {
    platform(c,167,84);
    wash(c,5,-31,169,156,'#55dbc45e');
    for(const d of [-1,1]) {
        const x=d*54;
        box(c,x-17,-73,34,87,slope(c,x-17,0,34,0,'#c69062','#f6dfae','#8d6a60'),edge,2.6);
        arch(c,x,-16,.56);
        trim(c,x-20,-74,40,7);
        canopy(c,x,-78,.91);
    }
    path(c,'M-39 18 V-67 L0 -117 L39 -67 V18Z',slope(c,-36,0,72,0,'#ac8067','#fff0bf','#dfa879'),edge,3);
    for(const d of [-1,1]) {
        column(c,36*d,15,14,79,true);
        line(c,[49*d,-62,0,-125],edge,13);
        line(c,[49*d,-62,0,-125],'#387786',8);
        line(c,[48*d,-65,0,-126],'#b9fde4',2.1);
        fireCup(c,53*d,18,.52);
    }
    rose(c,0,-65,26,true);
    arch(c,0,13,.93,false);
    jewel(c,0,-6,6.3,gilt);
    trim(c,-40,14,80,6);
    line(c,[0,-122,0,-151],edge,6);line(c,[0,-122,0,-151],gilt,3);
    line(c,[-9,-140,9,-140],edge,6);line(c,[-9,-140,9,-140],high,3);
}
function chest(c,x,y,s) {
    local(c,x,y,s,()=>{
        box(c,-18,-19,36,19,'#965131',edge,2.5);
        path(c,'M-19 -18 Q-22 -36 -11 -36 H10 Q18 -33 18 -18Z','#6e3429',edge,2.5);
        for(const x of [-14,8])box(c,x,-35,6,34,gilt,edge,1.3);
        trim(c,-19,-22,38,5);jewel(c,0,-14,4,high);
    });
}
function treasury(c,t) {
    platform(c,177,89);
    wash(c,0,-16,175,126,'#ffab2f81');
    slab(c,0,-54,141,46,59,'#907552');
    for(const d of [-1,1]){
        column(c,d*55,3,26,82,true);
        canopy(c,d*55,-80,.52,true);
    }
    oval(c,0,-43,51,51,'#462e3a',edge,5);
    oval(c,0,-43,47,47,slope(c,-30,-88,73,80,'#ffdc79','#ac6b3c','#593944'),gilt,3);
    oval(c,0,-43,39,39,'#443742',edge,3);
    local(c,0,-43,1,()=>{
        for(let j=0;j<12;j++){
            c.rotate(TAU/12);line(c,[0,-10,0,-34],gilt,4);
            mark(c,0,-44,2.6,2.6,high);
        }
        oval(c,0,0,18,18,gilt,bronze,3);
        path(c,'M-6 10 L-3 0 A7 7 0 1 1 3 0 L6 10Z',edge);
    });
    chest(c,48,26,1.2);chest(c,-46,14,.83);
    const rng=random(t,419);
    for(let j=0;j<32;j++){
        const x=rng(-62,49),y=rng(9,47);
        oval(c,x,y,5.3,2.6,'#edaa29','#653520',1.4);
        line(c,[x-3,y-1,x+2,y-1],high,1.3);
    }
    for(const x of [-26,4])for(let j=0;j<3;j++)
        slab(c,x+(j%2?5:0),24-7*j,26,9,5,'#ffdf58',3);
}
function court(c) {
    platform(c,232,109,4);
    for(const d of [-1,1]){
        const x=82*d;
        box(c,x-23,-67,46,64,'#bda181',edge,3);
        canopy(c,x,-69,1.02);
        arch(c,x,-12,.71);
        flameStand(c,x-d*6,22,.87);
    }
    box(c,-60,-74,120,80,slope(c,-60,0,122,0,'#665065','#392a40','#835656'),edge,3);
    for(const i of [-1,0,1])arch(c,34*i,-2,.79);
    for(const x of [-56,-23,23,56])column(c,x,10,23,72,true);
    path(c,'M-59 -85 Q-55 -143 0 -149 Q55 -143 59 -85Z',slope(c,-56,0,112,0,'#21344c','#79c5bb','#3d848c','#29526f','#1e2a49'),edge,3);
    for(const d of [-1,1])path(c,'M0 -149 Q'+(44*d)+' -121 '+(33*d)+' -84',null,gilt,3.3);
    canopy(c,0,-144,.41,true);
    trim(c,-66,-88,132,12);
    poly(c,[-75,-70,0,-112,75,-70],'#efce94',edge,3);
    poly(c,[-56,-74,0,-103,56,-74],'#733751',bronze,2);
    iris(c,0,-85,.44,high);
    trim(c,-74,-73,148,12);
    for(let i=0;i<3;i++)trim(c,-47-i*5,11+i*8,94+i*10,7);
}
function breach(c,t) {
    const rng=random(t,824);
    wash(c,-5,5,220,146,'#241320ee');
    for(let i=0;i<59;i++) {
        const x=rng(-91,72),y=rng(-56,76);
        if(Math.abs(y)<20&&i%3)continue;
        stone(c,x,y,rng(3,12));
        if(i%4===0)mark(c,x+6,y-1,3.4,1.5,'#ffb347');
    }
    for(const d of [-1,1]){
        local(c,d*57,4,1,()=>{
            slab(c,0,0,55,34,8,'#775656');
            column(c,0,-3,38,d===1?102:64);
            if(d>0)canopy(c,0,-111,.94,true);
            else fireCup(c,0,-72,.85);
        });
    }
    local(c,-9,25,1,()=>{
        box(c,-43,-24,86,47,'#6c4535',edge,4);
        for(let j=-3;j<=3;j++)box(c,j*11-5,-22,10,43,'#966139',edge,1.4);
        for(const y of [-18,9])trim(c,-45,y,90,7);
        iris(c,0,-1,.72);
        line(c,[-39,3,-18,-3,-12,5,0,-18,17,-21],edge,3);
    },.43);
}
function barracks(c) {
    platform(c,157,74,2);
    box(c,-61,-51,122,58,'#b69a83',edge,3);
    for(let i=-2;i<=2;i++)arch(c,i*23,-10,.51);
    poly(c,[-70,-48,-43,-85,42,-85,70,-48],slope(c,0,-88,0,43,'#544158','#313758','#695276'),edge,3);
    for(let j=0;j<4;j++)line(c,[-46-j*6,-80+j*9,46+j*6,-80+j*9],'#b9937a9c',1.8);
    trim(c,-68,-52,136,7);
    for(const x of [-49,49]){
        column(c,x,14,26,60,true);canopy(c,x,-51,.65,true);
    }
    for(const d of [-1,1])local(c,0,-5,1,()=>{
        box(c,-2,-67,4,90,'#ffc781',edge,2);poly(c,[0,-84,-6,-61,0,-65,6,-61],'#dfedff',edge,2);
    },d*.54);
    path(c,'M-23 -32 L0 -40 L23 -32 L19 2 Q14 17 0 23 Q-14 17 -19 2Z','#5d3568',edge,7);
    path(c,'M-23 -32 L0 -40 L23 -32 L19 2 Q14 17 0 23 Q-14 17 -19 2Z',null,gilt,3.7);
    iris(c,0,-5,.78,high);
}
const paint={'-8,0':breach,'-2,0':court,'-1,-4':treasury,'-5,4':chapel,
    '6,0':throne,'8,-3':barracks,'8,3':barracks};
export function landmarks(c,b,units,animation) {
    for(const t of b.tiles) {
        const f=paint[key(t)];
        if(!f)continue;
        const busy=t.unit&&!t.building&&units;
        local(c,t.x,t.y+(busy?-21:8),busy ? .86 : 1,()=>f(c,t,animation?.t===t?animation.pose:undefined));
    }
}
