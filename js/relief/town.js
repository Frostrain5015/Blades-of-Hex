import {tree} from './grove.js';
import {poly,mark,slope,random,stone,corners} from './ink.js';
import {box,oval,local,line,path,ink,sun,shadow,strut,stones} from './brush.js';

const roof=[
    ['#f19658','#b34429','#652620'],['#f4c778','#bc7335','#6a4025'],
    ['#9cb6b6','#50697b','#273747'],['#a3ba9a','#517469','#314443']
];
export function cottage(c,x,y,z,style=0,mirror=false) {
    local(c,x,y,z,()=>{
        if(mirror)c.scale(-1,1);
        const [light,mid,dark]=roof[style];
        shadow(c,2,2,27,9);
        poly(c,[-23,-23,-9,-38,5,-23,5,2,-23,-1],'#f7dca1',ink,2);
        poly(c,[5,-23,25,-27,25,-4,5,2],'#af8054',ink,2);
        for(const u of [10,18])box(c,u,-17,4,7,'#493726','#e9b578');
        box(c,-16,-13,8,13,'#68402a',ink,1.7);
        box(c,-5,-15,5,7,'#392f2a',ink,1.5);
        line(c,[-22,-20,-22,-3,4,1,4,-21,-21,-23],'#6a3a22',2.4);
        line(c,[-10,-35,-10,-22,-18,-30],'#804828',2.4);
        poly(c,[-9,-39,13,-44,29,-26,4,-20],slope(c,0,-40,3,22,light,mid,dark),ink,2.3);
        for(let i=0;i<3;i++)line(c,[-4+i*3,-34+i*4,15+i*4,-38+i*4],'#ffcf817d',1.3);
        line(c,[-27,-21,-10,-40,5,-20],dark,5.6);
        line(c,[-27,-23,-10,-41,13,-45],light,2.1);
        if(style!==1) {
            box(c,10,-49,5,11,'#d4b088',ink,1.6);
            box(c,8,-51,9,4,'#ab6138',ink,1.3);
        }
    });
}

function spire(c,x,y,s,style=2) {
    local(c,x,y,s,()=>{
        const [light,mid,dark]=roof[style];
        box(c,-11,-31,22,33,slope(c,-11,0,22,0,'#f6da9d','#ddbb88','#78604b'),ink,2.2);
        box(c,-14,-31,28,6,'#b99a78',ink,2);
        poly(c,[-17,-31,0,-64,17,-31,0,-27],mid,ink,2.3);
        poly(c,[0,-63,4,-29,16,-31],dark);
        poly(c,[0,-62,-14,-31,-6,-30],light);
        line(c,[0,-61,0,-69],ink,1.9);
        oval(c,0,-69,2,2,sun,ink,1.2);
        for(let i=0;i<3;i++)line(c,[-11+i*2,-33-i*4,-4,-32-i*4],light,1.1);
        line(c,[-7,-30,-1,-59],light,1.7);
        box(c,-4,-20,4,8,'#493a2c');
        box(c,5,-20,2,7,'#604634');box(c,6,-11,4,2,'#96734e');
        line(c,[-11,-5,11,-5],'#8a7054',2);
    });
}
function gate(c,x,y,s) {
    local(c,x,y,s,()=>{
        stones(c,-19,-25,38,27,4);
        path(c,'M-10 2 V-9 Q-9 -21 0 -21 Q9 -21 10 -9 V2Z','#2f2522','#f5d290',2.9);
        for(let i=-6;i<=6;i+=4)line(c,[i,-15,i,-3],'#895738',1.8);
        box(c,-20,-29,40,6,'#e9c690',ink,1.5);
        for(let i=-19;i<19;i+=10)box(c,i,-34,6,6,'#f9dfae',ink,1.3);
    });
}
function keepLayout(t) {
    const large=t.cityRadius>0;
    const top=t.installation||t.fortification;
    const hills=t.terrain!=='plains';
    const scale=(top ? (large ? .86 : .73) : large ? 1.16 : .88)*(hills ? .88 : 1);
    return {x:top?-12:0,y:(top?3:24)+(hills?11:0),scale};
}
function keep(c,t) {
    const {x,y,scale}=keepLayout(t);
    const style=t.camp==='purple'?0:2;
    local(c,x,y,scale,()=>{
        shadow(c,0,4,65,17);
        spire(c,-29,-25,.85,style);spire(c,34,-22,.75,style);
        box(c,-25,-65,50,56,slope(c,-25,0,50,0,'#f1d099','#f9db97','#b09167'),ink,2.9);
        poly(c,[8,-63,26,-65,26,-10,8,-10],'#967854');
        for(let i=0;i<3;i++) {
            const x=-19+i*11;
            box(c,x,-54,5,12,'#47392e','#f2d2a2',1.6);
            box(c,x,-53,2,8,'#d49441');
        }
        box(c,-28,-68,56,8,'#edc992',ink,2.1);
        for(let i=-27;i<26;i+=11)box(c,i,-74,6.5,7,'#ffe4b0',ink,1.6);
        for(const [x,y] of [[-20,-35],[-6,-42],[6,-36],[12,-50],[-14,-58],[-22,-45]]) {
            box(c,x,y,6,2,'#8a664b76');line(c,[x,y+2,x+5,y+2],'#fff0ae',.8);
        }
        spire(c,14,-60,.6,style);
        stones(c,-39,-31,78,32,5);
        gate(c,-2,7,1.1);
        spire(c,-38,-1,.96,style);spire(c,38,0,.96,style);
        for(const x of [-30,25]) {
            box(c,x,-20,8,14,t.camp==='purple'?'#784379':'#b33425',ink,1.5);
            box(c,x+1,-20,6,2,'#e8c870');
        }
        line(c,[-12,9,9,9],'#c0a179',3);line(c,[-14,12,11,12],'#f9dba0',3);
    });
}
export function windmill(c) {
    shadow(c,1,0,19,6);
    poly(c,[-17,0,-10,-40,10,-40,18,0,0,4],slope(c,-16,0,32,0,'#ffefbd','#e2bc83','#82593d'),ink,2);
    poly(c,[-14,-39,0,-56,14,-39,0,-36],'#ad4e2e',ink,2.5);
    box(c,-8,-12,7,14,'#5a3a2b');
    local(c,-2,-35,1,()=>{
        for(let i=0;i<4;i++){
            c.rotate(Math.PI*.5);
            poly(c,[0,-9,9,-11,10,-34,0,-34],'#fff2c5',ink,1.8);
            for(let j=13;j<34;j+=6)line(c,[0,-j,9,-j],'#b79163',1);
            line(c,[0,0,0,-37],'#694630',2.7);
        }
        oval(c,0,0,4.4,4.4,'#c3914d',ink,2);
    },-.59);
}
function fence(c,a,b) {
    for(let i=0;i<2;i++)strut(c,[a[0],a[1]-i*5],[b[0],b[1]-i*5],2.2);
    for(let f=0;f<=1;f+=.25) {
        const x=a[0]+(b[0]-a[0])*f,y=a[1]+(b[1]-a[1])*f;
        line(c,[x,y+3,x,y-9],'#593e23',3);
        line(c,[x-1,y,x-1,y-9],'#dfb270',1);
    }
}
function garden(c,x,y,s) {
    local(c,x,y,s,()=>{
        shadow(c,3,1,21,7);
        c.drawImage(tree(false,1,2),-32,-58,64,64);
        c.drawImage(tree(false,0,0),9,-28,35,35);
    });
}
function market(c,x,y,s,red) {
    local(c,x,y,s,()=>{
        shadow(c,0,0,19,6);
        for(const i of [-15,15])strut(c,[i,1],[i,-24],2.6);
        box(c,-17,-7,34,7,'#8b5436',ink);
        for(let i=0;i<6;i++)mark(c,-13+i*5,-8,2.4,2.3,i%2?sun:'#aa3925');
        poly(c,[-16,-25,16,-25,21,-11,-21,-11],'#fff0b9',ink,2);
        for(let i=0;i<5;i++){
            const color=i%2?'#fff0b9':red?'#ba5030':'#548184';
            poly(c,[-16+i*6.4,-24,-9.6+i*6.4,-24,-12.6+i*8.4,-11,-21+i*8.4,-11],color);
            oval(c,-17+i*8.5,-11,4.2,3.1,color,'#534033',.75);
        }
    });
}
function blocks(c,t,rng){
    const version=((t.q*2+t.r*3+Math.floor(rng(0,2)))%5+5)%5;
    const shift=rng(-6,5);
    if(t.fortification){
        cottage(c,-33,-11,.94,0);cottage(c,26,-6,.82,2,true);return;
    }
    if(version===0) {
        garden(c,32,4,.94);cottage(c,-31,-5,.96,0);
        cottage(c,-15,31,.8,2,true);
        oval(c,30,30,21,12,'#ead19f',ink,2);
        oval(c,30,28,17,8,'#5393a3',ink,1.3);
        strut(c,[30,27],[30,14],4);
        oval(c,30,14,9,4,'#f1d29e',ink,1.4);
    }else if(version===1) {
        cottage(c,18,-8,.92,2,true);garden(c,-36,-4,.84);
        cottage(c,2,32,1.13,0);spire(c,-21,31,.97,2);
        garden(c,43,28,.51);
    }else if(version===2) {
        cottage(c,-26,-7,1.17,0);
        cottage(c,24,shift,.78,1,true);
        market(c,-40,29,.87,false);market(c,4,31,.93,true);
        garden(c,39,36,.58);
    }else {
        if(version===3)garden(c,0,-27,.82);
        cottage(c,-32,shift,rng(.72,1.04),version===4?2:0);
        cottage(c,26,-8,rng(.67,.92),0,true);
        cottage(c,26,35,rng(.67,1),version===4?0:2);
        if(version===3)market(c,-25,30,.85,true);
        else cottage(c,-28,33,.94,0,true);
    }
}
export function villageMill(c,t){
    const small=t.fortification||t.terrain!=='plains';
    const mirror=random(t,80)()>.48?1:-1;
    const s=small ? .82 : 1;
    local(c,t.x-2+23*mirror*s,t.y+(t.fortification?-10:small?23:6)+s,.89*s,windmill);
}
export function settlement(c,t) {
    const rng=random(t,80), lifted=t.fortification||t.terrain!=='plains';
    local(c,t.x,t.y,1,()=>{
        if(t.isVillage) {
            local(c,-2,t.fortification?-10:lifted?23:6,lifted ? .82 : 1,()=>{
                shadow(c,2,15,59,20);
                fence(c,[-65,16],[-50,33]);fence(c,[-50,33],[-11,46]);fence(c,[14,43],[57,28]);
                const mirror=rng()>.48?1:-1;
                cottage(c,-24*mirror,-7,.88,1);
                if(!t.unit)local(c,23*mirror,1,.89,windmill,rng(-.08,.18));
                cottage(c,-39*mirror,25,.72,0,true);
                cottage(c,1,30,.86,rng()>.49?1:0);
                garden(c,43*mirror,29,.54);
            });
        }else if(t.isCity) {
            if(t.maxHp===0) {
                cottage(c,-23,15,.93,0);cottage(c,22,27,.85,2,true);
                spire(c,11,-5,.84);
            }else if(t.hp===0) {
                shadow(c,0,18,58,32);
                stones(c,-37,-11,76,29,4);
                spire(c,-31,10,.78,2);
                poly(c,[0,-11,12,-41,21,-30,27,-32,35,-6,36,14,4,15],'#756459',ink,2);
                line(c,[15,-36,13,-20,23,-8,17,7],ink,2);
                for(let j=0;j<24;j++)stone(c,rng(-51,52),rng(11,38),rng(3,10));
            }else {
                keep(c,t);
                if(t.hp/t.maxHp<.45){
                    for(let i=0;i<11;i++)stone(c,rng(18,56),rng(12,33),rng(2.5,8));
                    line(c,[14,-29,10,-24,17,-17,13,-11,24,1],ink,2);
                }
            }
        }else if(t.isUrban) {
            blocks(c,t,rng);
        }
    });
}

export function wall(c,b,front) {
    // Edge endpoints are shared by all members of the district, so angled
    // wall sections meet exactly, even on irregular authored footprints.
    for(const town of b.terrainTopology.urbanFootprints) {
        const city=b.byKey.get(town.id);
        if(!city?.maxHp)continue;
        const cornersSeen=new Map();
        for (const e of town.boundaryEdges) {
            const t=b.byKey.get(e.tile.key),i=e.edgeIndex;
            if((i<2)!==front)continue;
            const point=j=>[t.x+corners[j%6][0],t.y+corners[j%6][1]];
            const a=point(i),d=point(i+1);
            const ang=Math.atan2(d[1]-a[1],d[0]-a[0]);
            for(const v of [a,d])cornersSeen.set(v.map(Math.round).join(),v);
            const intact=city.hp/city.maxHp;
            const rng=random(t,90+i*500);
            const breach=intact<1&&rng()>intact;
            const base=[a[0],a[1]+5,d[0],d[1]+5],top=[a[0],a[1]-5,d[0],d[1]-5];
            line(c,base,'#3d2e2699',18);line(c,base,'#493832',12);
            line(c,[a[0],a[1],d[0],d[1]],'#93785b',12);
            line(c,top,'#41352d',11);line(c,top,'#eed5a4',7);
            line(c,top,'#b1916b',3);
            for(let j=1;j<10;j++){
                const x=a[0]+(d[0]-a[0])*j/10,y=a[1]+(d[1]-a[1])*j/10;
                if(breach&&j>2&&j<8) {
                    mark(c,x+rng(-4,4),y+rng(-3,5),7,5,'#5b4b40');
                    mark(c,x,y-3,4,2.5,'#b29672');
                }else local(c,x,y-8,1,()=>box(c,-3.2,-2,6.4,5,'#ffe0a2','#674c38',1.3),ang);
            }
            if(front&&i===1&&!breach&&(!city.cityRadius||t.r===city.r+city.cityRadius&&t.q===city.q)){
                gate(c,(a[0]+d[0])/2,(a[1]+d[1])/2+5,.67);
            }
        }
        for(const [x,y] of cornersSeen.values()) {
            local(c,x,y,1,()=>{
                stones(c,-9,-15,18,21,3);
                box(c,-11,-17,22,8,'#e1c08f',ink,2);
                box(c,-3,-8,4,7,'#413531');
                for(const u of [-10,-2,6])box(c,u,-20,4,5,'#fbe1ab',ink,1);
            });
        }
    }
}
