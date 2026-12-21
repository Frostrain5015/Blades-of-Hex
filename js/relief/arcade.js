import {W,TAU,slope,poly,area,wash,mark,random} from './ink.js';
import {box,local,line,oval,path} from './brush.js';
import {edge,bronze,gilt,high,jewel,star,iris,trim,column,slab,fireCup} from './gold.js';
import {cx,cy,width,height} from './model.js';

export function skyline(c,morning) {
    const rng=random({q:4,r:14},778);
    box(c,0,0,width,height,slope(c,0,0,0,height,...(morning?
        ['#453853','#ca805b','#ecb67e','#56445b','#1d2036']:['#171a32','#3e4864','#98606a','#394461','#171a2b'])));
    for(let i=0;i<115;i++)wash(c,rng(0,width),rng(0,height),rng(130,640),rng(16,100),i%2?'#fdb17830':'#10152950',-.17);
    for(let k=0;k<3;k++) {
        const top=524+k*291;
        for(let x=-40;x<width;){
            const w=rng(34,91),y=top+rng(-136,136),h=rng(55,228);
            const color=['#48425b72','#332e47af','#212239fa'][k];
            box(c,x,y,w,height-y,color);
            if(rng()<.47) {
                poly(c,[x-6,y+4,x+w*.51,y-h,x+w+6,y+4],color);
                line(c,[x+w*.50,y-h,x+w*.50,y-h-24],color,2.6);
            }
            for(let i=0;i<7;i++)mark(c,x+rng(4,w-5),y+rng(15,226),rng(1.4,3),rng(3,7),rng()>.8?'#ffd79caf':'#110e2151');
            x+=w*.94;
        }
        wash(c,width-240,1110,1170,760,morning?'#e2936a6e':'#8378995e');
    }
    for(let i=0;i<60;i++)wash(c,rng(0,1400),rng(1100,height),rng(125,650),rng(48,170),i%2?'#f2653020':'#18162968',-.33);
    box(c,0,0,width,height,slope(c,0,0,0,height,'#080d1c64','#16142838','#111526ae','#101423'));
}

// Leadwork is shared between the nine northern bays, the lower ambulatory
// and the little circular window of the chapel.
export function rose(c,x,y,r,morning=false){
    local(c,x,y,r/70,()=>{
        oval(c,0,0,73,73,'#202039',edge,5);
        oval(c,0,0,68,68,morning?'#eb8a5f':'#4f77b5',gilt,3.8);
        const warm=morning?['#fff6aa','#ff8760','#ffcc76','#b45f80']:['#94f3ed','#79aaff','#f8bb71','#b5659a'];
        for(let j=0;j<12;j++) {
            c.rotate(TAU/12);
            path(c,'M0 -64 Q23 -47 0 -12 Q-23 -47 0 -64Z',warm[j%2],edge,3.6);
            path(c,'M0 -55 Q10 -44 0 -28 Q-10 -44 0 -55Z',warm[2+j%2],edge,1.65);
            jewel(c,14,-54,5,warm[2]);
        }
        oval(c,0,0,23,23,'#782f54',edge,3);
        star(c,0,0,8,20,.56,high,bronze,1.2);
        oval(c,0,0,7,7,'#fffed5',edge,1.8);
        wash(c,0,0,95,95,morning?'#ffd46b92':'#8ee9ff65');
    });
}
function lancet(c,i,sun,lower) {
    const arch=new Path2D('M-112 123 V-1 Q-109 -82 0 -144 Q109 -82 112 -1 V123Z');
    for(const [w,col] of [[44,'#241e32'],[36,'#6c5553'],[29,'#bc925d'],[23,'#46363b'],[15,'#181b30']])area(c,arch,null,col,w);
    area(c,arch,slope(c,0,-144,0,261,...(sun?['#d56765','#fff3b4','#ef9259','#783855']:['#3a4994','#85d6e9','#5363b7','#2c355e'])));
    c.save();c.clip(arch);
    for(let j=-4;j<=4;j++){
        const x=j*28;
        for(let k=-4;k<4;k++){
            const y=k*42+(j%2===0?0:21);
            poly(c,[x,y-21,x+14,y,x,y+21,x-14,y],(j+k+i)%3?'#ede4d733':'#a42a646c','#25243fad',1.9);
        }
    }
    for(const side of [-1,1])local(c,side*56,28,1,()=>{
        path(c,'M-46 102 V46 Q-46 6 0 -18 Q46 6 46 46 V102',sun?'#e3826657':'#26237067','#201f37',7);
        path(c,'M-31 100 V48 Q-31 20 0 -4 Q31 20 31 48 V100',null,'#eec079',2.7);
        jewel(c,0,48,20,i%2?'#ebb363':sun?'#fff38d':'#46d1ea');
        line(c,[0,21,0,-12,0,19,0,24],edge,2.7);line(c,[0,75,0,106],edge,4);
    });
    line(c,[-115,103,115,103],'#231e31',6);
    line(c,[0,123,0,-136],'#211c32',6);
    if(i%3===0)rose(c,0,-33,71,sun);
    else {
        path(c,'M-61 7 Q-58 -76 0 -103 Q58 -76 61 7 L0 -10 Z','#22295658',edge,6);
        path(c,'M-39 -2 Q-34 -57 0 -85 Q34 -57 39 -2 L0 -21 Z',sun?'#ffb17d99':'#5e8ab281','#dcb8739b',3);
        jewel(c,0,-49,16,sun?'#ffe392':'#a4d3ed');
    }
    wash(c,0,-31,147,190,sun?'#ffdc6675':'#93d4ff45');
    c.restore();
    for(const side of [-1,1])local(c,0,0,1,()=>{
        c.scale(side,1);
        path(c,'M6 -155 Q121 -87 123 -5 V120',null,'#ffdf987e',3);
        for(let j=0;j<6;j++){
            const t=j/6;
            line(c,[14+106*(2*t-t*t),-155+145*t,19+112*(2*t-t*t),-164+145*t],'#402e3b',2.4);
        }
    });
    jewel(c,0,-151,10,high);
    if(lower)area(c,arch,'#19152c73');
}
function bay(c,i,sun,lower) {
    box(c,-W,-182,2*W+1,332,slope(c,0,-170,0,320,'#1c1f37','#524956','#221d30'));
    for(let j=0;j<10;j++){
        const y=j*31-170;
        for(let x=-W+1;x<W;x+=84){
            const a=x+(j%2?-28:0);
            box(c,a,y,82,29,j%2?'#363242':'#3b3548',edge,1.3);
            line(c,[a+2,y+2,a+80,y+2],'#d5936642',1.6);
        }
    }
    lancet(c,i,sun,lower);
    for(const y of [-185,125,140]) {
        box(c,-W,y,W*2+1,15,'#67504c',edge,2);
        trim(c,-W,y,W*2+1,5);
    }
    if(!lower)for(let k=-6;k<=6;k++) {
        const x=k*25;
        poly(c,[x-9,-185,x,-199,x+9,-185],'#a5784b',edge,2);
    }
}
function pier(c,i,lower) {
    column(c,0,129,52,291);
    for(const d of [-1,1])column(c,d*30,135,17,258);
    slab(c,0,131,87,26,23,'#b19772');
    slab(c,0,-174,97,31,22,'#a98d6c');
    if(!lower) {
        poly(c,[-41,-175,-14,-199,0,-226,14,-199,41,-175,0,-166],
            slope(c,-40,0,75,0,'#287387','#374968','#1c233e'),edge,3);
        line(c,[-41,-175,0,-166,41,-175],gilt,4);
        line(c,[0,-225,0,-169],'#cfb878',2);
        jewel(c,0,-218,7,high);
    }
    // Narrow velvet swags flush against the pilaster are part of the stonework.
    const drape=new Path2D('M-29 -145 H29 L24 -36 L0 -7 L-24 -36Z');
    area(c,drape,slope(c,-24,0,50,0,'#331d40','#873450','#511f48','#992e53','#361831'),edge,3.2);
    line(c,[-22,-143,-19,-39,0,-16,19,-39,22,-143],gilt,3);
    iris(c,0,-77,.78,high);
    trim(c,-36,-149,72,9);
    if(Math.abs(i)%3===0)fireCup(c,0,76,.88);
}
function tower(c,x,y,s) {
    local(c,x,y,s,()=>{
        slab(c,0,28,176,72,28,'#68566a',34);
        const stone=slope(c,-76,0,148,0,'#392e3f','#997960','#554859','#29263b');
        box(c,-73,-106,146,143,stone,edge,4);
        for(let i=-3;i<=3;i++) {
            const x=i*19;
            path(c,'M'+(x-6)+' -14 v-47 q5 -18 12 0 v47Z',i%2?'#ffa948':'#553e55',edge,3);
        }
        for(const y of [-109,0,23])trim(c,-79,y,158,11);
        slab(c,0,-112,178,58,15,'#674556',27);
        poly(c,[-96,-104,-54,-167,-36,-180,-6,-272,0,-319,10,-269,42,-178,57,-164,96,-104,0,-87],
            slope(c,-80,0,175,0,'#1a3244','#397685','#2b3c61','#172039','#131a2e'),edge,4);
        poly(c,[-45,-162,-4,-269,-22,-149,-72,-110],'#78b4b371');
        for(let j=0;j<6;j++){
            const a=92-j*13,b=-103-22*j;
            line(c,[-a,b,0,b+a*.18,a,b],j%3?'#171f3499':gilt,j%3?2:4);
        }
        line(c,[0,-294,0,-87],'#e3bd70',3);
        jewel(c,0,-297,10,high);
        for(const d of [-1,1])column(c,d*65,17,18,116);
        fireCup(c,0,16,1.1);
    });
}
export function arcade(c,sun) {
    const north=cx-3*W,south=cx+3*W;
    for(const lower of [true,false]) {
        const y=lower?cy+1132:cy-1115, x=lower?south:north;
        local(c,x,y,1,()=>{
            if(lower)c.scale(1,.80);
            for(let i=-4;i<=4;i++)local(c,i*W*2,0,1,()=>bay(c,i,sun&&!lower,lower));
            for(let i=-9;i<=9;i+=2)local(c,i*W,0,1,()=>pier(c,i,lower));
            if(lower)box(c,-9.51*W,-172,19.02*W,350,slope(c,0,-178,0,357,'#15132864','#1113275b','#0c0e20ed'));
        });
    }
    for(const side of [-1,1]){
        for(let r=-6;r<=6;r++){
            const x=cx+(9.63*side+r/2)*W,y=cy+150*r;
            local(c,x,y,1,()=>{
                poly(c,[-105,-80,28*side,-118,105,96,-12*side,127], '#332738',edge,4);
                slab(c,0,25,146,116,55,'#625361',39);
                slab(c,-4,4,138,91,18,'#85715e',38);
                if((r+6)%2===1){
                    column(c,side*25,23,47,95);
                    fireCup(c,side*25,-79,1.24);
                }else{
                    slab(c,8*side,-22,93,78,21,'#414760',26);
                    jewel(c,10*side,-27,20,'#998067');
                }
            });
        }
        tower(c,north+side*9.55*W,cy-968,.91);
        tower(c,south+side*9.55*W,cy+1094,1.06);
    }
}
