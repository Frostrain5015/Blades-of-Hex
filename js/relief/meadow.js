import {mark,mask,area,slope,wash,poly,random,stone} from './ink.js';
import {line,local} from './brush.js';

// Fields and grass lie under the tactical overlays. Small motifs are spaced in
// world coordinates so the grain is continuous across the edges of open land.
export function tuft(c,x,y,z,rng) {
    const high=rng()<.4?'#e0ce6e':'#dfdc91';
    local(c,x,y,z,()=>{
        mark(c,1,2,9,2,'#51462949');
        poly(c,[-8,1,-14,-6,-6,-3,-7,-10,-2,-2,1,-16,3,-3,10,-10,7,-2,13,-4,6,1],'#656e36');
        poly(c,[-9,-1,-16,-7,-5,-4,-7,-12,-2,-5,1,-16,1,-6,-1,-1],high);
    });
}
function flowers(c,x,y,rng){
    for(let i=0;i<6;i++) {
        const a=x+rng(-19,19),b=y+rng(-7,7);
        line(c,[a,b,a+1,b-4],'#686733',1.3);
        mark(c,a,b-5,rng(1.25,2.4),1.6,i%3?'#fff3b0':'#f2b742');
    }
}
function plot(c,x,y,rng) {
    local(c,x,y,1,()=>{
        const p=poly(c,[-36,-14,25,-19,37,12,-24,18],rng()>.45?'#d79e49':'#c1b556','#948840',1.6);
        c.clip(p);
        for(let i=-41;i<45;i+=5.6) {
            line(c,[i,-21,i+14,15],'#75582b8a',2.8);
            line(c,[i+2,-21,i+16,15],'#ffe692c4',1.8);
        }
    },rng(-.43,.43));
}
export function drawPrairie(c,board) {
    const {tiles,width,height}=board;
    const land=tiles.filter(t=>t.surface==='land');
    const p=mask(land);
    area(c,p,slope(c,0,0,width,height,'#a6ab65','#cbc171','#a3a95e'));
    for(const t of land){
        const rng=random(t,790);
        const wet=t.terrain==='forest',rock=t.terrain==='mountain';
        const accent=wet?'#58743cb0':rock?'#b99d71e0':rng()<.53?'#f7d588a3':'#93ae5799';
        wash(c,t.x,t.y,176,132,accent,.33);
        wash(c,t.x+rng(-55,55),t.y+rng(-64,60),117,58,wet?'#425e37a1':'#717e3985',rng(-.55,.4));
        for(let i=0;i<8;i++){
            const x=t.x+rng(-90,90), y=t.y+rng(-80,80);
            wash(c,x,y,rng(21,83),rng(6,35),i%2?'#fff1ad60':'#72642c36',rng(-.42,.32));
        }
    }
    for(const t of land){
        const rng=random(t,509);
        for(let i=0;i<38;i++) {
            const x=t.x+rng(-93,93),y=t.y+rng(-86,86);
            const pale=i%2;
            mark(c,x,y,rng(2,14),rng(.5,2.7),pale?'#fff0a23e':'#524e242a',rng(-.57,.3));
        }
        if(t.terrain!=='plains')continue;
        for(let j=0;j<5;j++) {
            const x=t.x+rng(-69,69),y=t.y+rng(-64,64);
            if(t.built&&Math.abs(x)<46)continue;
            if(!j&&rng()<.38){
                stone(c,x,y,5.3);stone(c,x-6,y+3,3);stone(c,x+6,y+6,2.1);
            }
            tuft(c,x,y,rng(.45,.85),rng);
            if(rng()<.32)tuft(c,x+9,y+4,rng(.36,.59),rng);
            if(rng()<.17)flowers(c,x,y,rng);
        }
        if(t.isVillage) {
            plot(c,t.x-46,t.y+25,rng);
            plot(c,t.x+31,t.y-41,rng);
        }else if(board.name==='coast'&&!t.built&&land.some(n=>n.isVillage&&Math.hypot(n.x-t.x,n.y-t.y)<175)&&rng()>.33){
            const ax=t.x+rng(-34,29),ay=t.y+rng(-21,20);
            plot(c,ax,ay,rng);plot(c,ax-16,ay+35,rng);
        }
    }
}
// Roads only follow supplied route cells. The same brush makes shorter streets
// between adjacent blocks within a single urban footprint.
export function roads(c,b) {
    const main=new Path2D(), streets=new Path2D();
    for(const route of b.roads) {
        if(!route.length)continue;
        main.moveTo(route[0].x,route[0].y);
        for(let i=1;i<route.length-1;i++){
            const a=route[i],d=route[i+1],rng=random(a,561);
            main.quadraticCurveTo(a.x,a.y,(a.x+d.x)/2+rng(-9,9),(a.y+d.y)/2+rng(-9,9));
        }
        main.lineTo(route.at(-1).x,route.at(-1).y);
    }
    for(const port of b.ports) {
        const a=b.byKey.get(port.landQ+','+port.landR),d=b.byKey.get(port.q+','+port.r);
        if(!b.roads.some(r=>r.includes(a)))continue;
        main.moveTo(a.x,a.y);main.lineTo(a.x+(d.x-a.x)*.41,a.y+(d.y-a.y)*.41);
    }
    for(const block of b.terrainTopology.urbanFootprints) {
        for(const {from,to} of block.links) {
            const a=b.byKey.get(from.key),d=b.byKey.get(to.key);
            streets.moveTo(a.x,a.y);streets.lineTo(d.x,d.y);
        }
    }
    area(c,streets,null,'#8260425e',17);
    area(c,streets,null,'#e8ce949e',13);
    for(let w=38;w>16;w-=4)area(c,main,null,'#9e784932',w);
    area(c,main,null,'#d7b776',20);
    area(c,main,null,'#b28556',15);
    area(c,main,null,'#e3c389',10);
    c.setLineDash([3,19,16,27,32,8,52,31,5,21]);
    area(c,main,null,'#f6d8896b',21);
    c.setLineDash([1,31,4,34,12,116]);
    area(c,main,null,'#83603e3e',26);
    c.setLineDash([]);
}
export function apron(c,t) {
    const urban=t.isUrban, warm=t.isVillage||urban;
    const rng=random(t,860);
    const y=t.y+(t.terrain==='plains'?0:t.isVillage?8:23);
    if(urban)area(c,t.path,t.terrain==='plains'?'#b39873ad':'#b398732b');
    wash(c,t.x,y,102,76,warm?'#ecc788e6':'#836244b5');
    mark(c,t.x,y+9,warm?61:51,warm?34:30,warm?'#c2a571ba':'#93734ba1');
    if(urban)for(let i=0;i<44;i++) {
        const x=t.x+rng(-69,69),v=t.y+rng(-59,59);
        mark(c,x,v,rng(2,6),rng(1,3),i%2?'#fbe1af99':'#62432d5e');
    }
}
