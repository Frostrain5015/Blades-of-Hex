import {poly,mark,slope,wash,area,random,key,TAU} from './ink.js';
import {box,oval,local,line,path,ink,night,sun,shadow,strut,stones,timber} from './brush.js';
import {HEX_NEIGHBORS} from '../../rules/hex.js';

function bag(c,x,y,r=0,z=1) {
    local(c,x,y,z,()=>{
        path(c,'M-9 3 Q-12 -4 -6 -6 L6 -6 Q12 -4 9 4 Q4 8 -8 5Z','#aa8151','#462e21',1.55);
        oval(c,0,-2,8,3.9,'#dec18a');
        line(c,[-6,-4,4,-4],'#fff0b4',1.35);
        line(c,[6,-3,5,1],'#805938',.9);
    },r);
}
function breastwork(c,r,y,half,z=1) {
    for(let i=0;i<=10;i++){
        const a=Math.PI*(i/10+(half?0:1));
        bag(c,r*Math.cos(a),y+r*.45*Math.sin(a),Math.cos(a)*.54,z);
    }
}
function stack(c) {
    // Stakes and striped trestle mark a pending site.
    local(c,0,0,1,()=>{
        for(const x of [-26,26])strut(c,[x-5,12],[x+3,-20]);
        timber(c,-36,-20,72,13);
        for(let i=-32;i<31;i+=16)poly(c,[i,-19,i+8,-19,i+3,-8,i-5,-8],night);
        box(c,-36,-20,72,13,null,ink,1.6);
        for(let i=0;i<3;i++)bag(c,i*14-23,12+i%2*5,0,.85);
    });
}
const trenchSoil={
    plains:['#bba078','#9b805f','#675543','#8e7759','#cfb891'],
    forest:['#aaa078','#887a58','#5d5441','#786b52','#bcb087'],
    mountain:['#b5a087','#8f7b64','#5c5145','#82715c','#beae93'],
};
function trenchBag(c,x,y,r,z,color,fold) {
    local(c,x,y,z,()=>{
        path(c,'M-10 3 Q-12 -1 -8 -4 Q-4 -6 6 -5 Q11 -5 10 3 Q7 6 -7 5Z',color);
        path(c,'M-9 2 Q-1 3 9 1 Q8 6 -6 5Z',fold);
        line(c,[-6,-3,1,-3,5,-2],'#f2dab079',1.1);
        line(c,[6,-3,6,2],'#68564476',.9);
    },r);
}
function earthwork(c,t) {
    const tight=t.isUrban||t.isVillage||t.installation;
    const [sand,shoulder,cut,bed,linen]=trenchSoil[t.terrain]||trenchSoil.plains;
    const y=t.installation?54:tight?51:t.terrain==='mountain'?49:46;
    const rng=random(t,931);
    local(c,t.x,t.y+y,tight?.85:1,()=>{
        // An inset earth cut and short forward berm, intentionally not a ring.
        // It reads as cover beneath the pawn while leaving the glyph unobstructed.
        if(t.pending) {local(c,0,-5,.63,stack);return;}
        wash(c,0,1,66,29,'#5d4b3e67',-.057);
        path(c,'M-57 2 Q-51 -13 -32 -18 L24 -19 Q49 -17 59 -3 L47 12 Q6 21 -38 15Z',sand);
        path(c,'M-52 2 Q-37 -12 -23 -12 L33 -12 Q47 -10 53 -2 L42 13 Q4 20 -35 13Z',shoulder);
        path(c,'M-41 0 Q-27 -11 -17 -10 L22 -10 Q37 -8 44 -1 L36 7 Q0 14 -34 9Z',cut);
        path(c,'M-32 3 Q-12 -4 19 -4 L36 1 L31 8 Q1 14 -30 8Z',bed);
        for(const x of [-29,-13,9,26]) {
            line(c,[x,-5,x-2,5], '#bea17d90',2.4);
            line(c,[x-2,5,x+1,7], '#66544391',1.4);
        }
        // The low woven lip sits visually in front of the pawn, but never
        // overdraws its icon, selection rim, flag, or city gauge.
        path(c,'M-57 3 Q-42 13 -23 15 Q10 20 42 10 L57 -1 L53 8 Q38 21 9 23 Q-32 24 -53 13Z',shoulder);
        for(let i=0;i<6;i++) {
            const x=17*i-42.5,v=i/5;
            const y=6+Math.sin(v*Math.PI)*8-2*v;
            trenchBag(c,x,y,rng(-.15,.13)+.13*(.5-v),rng(.81,.98),linen,bed);
        }
        for(let i=0;i<9;i++){
            const x=rng(-52,51),y=rng(15,23);
            mark(c,x,y,rng(.9,2),rng(.55,1),i%2?'#e3ceaa8e':'#78614c8d');
        }
    });
}
export function trenches(c,b) {
    for(const t of b.tiles) {
        if(t.surface!=='land'||t.fortification!=='trench')continue;
        c.save();
        c.clip(t.path);
        earthwork(c,t);
        c.restore();
    }
}
function tube(c,x,y,length,width,angle) {
    local(c,x,y,1,()=>{
        box(c,0,-width/2,length,width,slope(c,0,-width/2,0,width,'#c4c6ab','#66706b','#272a29'),night,2.4);
        for(const [u,w] of [[4,9],[length-11,10]]) {
            box(c,u,-width*.69,w,width*1.38,slope(c,0,-width/2,0,width,'#919f94','#3f4945','#202223'),night,1.8);
        }
        line(c,[1,-width*.34,length-2,-width*.34],'#dbe3ce',1.25);
        oval(c,length,0,width*.2,width*.64,night,'#747570',1.4);
    },angle);
}
function flak(c,t){
    const flip=t.isUrban||t.isVillage;
    shadow(c,0,8,54,24);
    oval(c,0,5,47,20,'#58432d',ink,2.5);
    oval(c,0,0,44,18,'#877c53',ink,2);
    breastwork(c,47,1,false,.8);
    box(c,-9,-24,18,30,'#424e48',night,2);
    oval(c,0,3,18,8,'#4e5447',night,2);
    line(c,[-20,4,16,4],'#988e6a',2.4);
    for(const [x,y] of [[-9,-17],[8,-15]])tube(c,x,y,63,7,flip?-.98:-1.09);
    poly(c,[-24,-24,-12,-31,17,-29,25,-18,19,-4,-19,-5],'#647354',night,2.6);
    poly(c,[-22,-23,-10,-29,14,-28,1,-17,-18,-17],'#98a47a');
    oval(c,-16,-3,9,10,'#383f3a',night,2);oval(c,-16,-4,4,4,'#b6ad81',ink,1.5);
    for(let i=0;i<4;i++)oval(c,-12+i*7,-10,1.6,1.6,sun,ink,.8);
    line(c,[19,-16,25,-20,29,-13,27,-9],'#272d25',3.2);
    breastwork(c,47,5,true,.84);
}
export function installation(c,t,b){
    local(c,t.x,t.y,1,()=>{
        if(t.fortification==='flak'){
            const flank=t.isUrban||t.isVillage;
            local(c,flank?40:0,flank?23:26,flank ? .67 : 1,()=>{if(t.pending){c.save();c.globalAlpha=.53;flak(c,t);c.restore();stack(c);}else flak(c,t);});
        }

    });
}
export function airstrip(c,t,front=false) {
    const busy=!!t.fortification||front;
    local(c,t.x+(front?-61:busy?-51:2),t.y+(busy?-2:33),front ? .72 : busy ? .84 : .98,()=>{
        const ready=t.installation.status!=='constructing';
        box(c,-59,-15,118,31,'#a88a61',ink,2.2);
        box(c,-56,-12,112,25,ready?'#515b60':'#89785e','#f6d697',1.9);
        for(let i=-36;i<=36;i+=13)box(c,i,-1,8,2,'#fff6d5');
        for(const x of [-52,45])for(let y=-9;y<11;y+=4)box(c,x,y,7,2,sun);
        if(!ready){stack(c);return;}
        line(c,[37,-11,44,-34],ink,3);
        poly(c,[43,-35,62,-34,62,-30,41,-27],'#da4c2d',ink,1.5);
        line(c,[50,-34,49,-29],'#fff5dc',3);
        local(c,-4,-2,1.12,()=>{
            shadow(c,1,6,24,6);
            path(c,'M-23 -2 L-26 -10 L-21 -10 L-15 -4 L0 -5 L-5 -25 L3 -24 L12 -5 Q25 -5 24 0 Q23 5 12 5 L3 24 L-5 25 L0 5 L-15 4 L-21 10 L-26 10 L-23 2Z',
                '#e7ecde',night,2);
            line(c,[24,-8,24,9],night,2);
            oval(c,8,0,7,3,'#38536a',night,1.4);
            box(c,-4,-21,8,4,'#c9472e');box(c,-4,17,8,4,'#c9472e');
            line(c,[-21,1,-8,1],'#657a7b',2);
        });
    },front?-1.48:busy?-1.32:-.23);
}
