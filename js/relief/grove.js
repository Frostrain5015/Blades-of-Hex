import { random, mark, poly, wash, stone, slope, area, TAU } from './ink.js';

// Four inks per species: silhouette, reflected light, leaf, sun edge.
const firs=[
    ['#172f2e','#285045','#4d7857','#a2ae64'],
    ['#183435','#265452','#497d6a','#a2bf85'],
    ['#263a2a','#3a5a36','#789344','#c8c568']
];
const oaks=[
    ['#293f2c','#4a6839','#8ba343','#d1cc68'],
    ['#193d32','#34623d','#679745','#b7c961'],
    ['#3b412a','#756e2e','#bc9c40','#f1d279'],
    ['#244332','#466c46','#699551','#b2bc65']
];

function bole(c) {
    poly(c,[-5,0,-3,-49,3,-47,5,-2,9,1,1,0,-8,2],'#412e22');
    poly(c,[-3,-2,-2,-35,0,-19,0,-5],'#bd8650');
    poly(c,[1,-12,13,-29,11,-24],'#543421');
}
function spruce(c,rng,colors) {
    const [ink,lee,face,rim]=colors;
    c.scale(1.14,1);
    // Each skirt has its own sweep and hanging branch tips.
    for(let i=0;i<4;i++) {
        const r=(29-4.9*i)*rng(.91,1.07);
        const y=-16-i*16;
        const h=i===3?36:40;
        const top=rng(-2,2);
        c.save();
        c.translate(0,y);
        const skirt=[top,-h,-r*.45,-22,-r*.7,-18,-r*.53,-18,
            -r*.82,-9,-r*.67,-10,-r*.87,-4,-r,0,-r*.51,-3,-r*.63,1,-r*.22,-2,0,4,r*.09,0,
            r*.64,3,r*.5,-2,r*.98,0,r*.79,-5,r*.63,-10,r*.8,-8,r*.52,-18,r*.67,-16,r*.38,-24];
        poly(c,skirt,slope(c,-6,-22,9,3,face,lee,ink),ink,1.9);
        poly(c,[top,-h,3,-13,1,-8,9,0,1,-3,0,2,-3,-7,-r*.55,-2,-r*.29,-14,-r*.68,-10,-r*.5,-18],face);
        poly(c,[top,-h,-r*.24,-20,0,-23,-r*.46,-14,-r*.37,-14,-r*.76,-6,
            -r*.52,-14,-r*.69,-12,-r*.42,-20,-r*.55,-18],rim);
        poly(c,[-2,-16,-2,-13,-r*.51,-4,-r*.33,-10],rim);
        poly(c,[3,-20,r*.68,-6,6,-11,r*.67,0,1,-8,5,-7],lee);
        c.restore();
    }
}
function broadleaf(c,rng,colors) {
    const [ink,dark,light,rim]=colors;
    const p=new Path2D(), lobes=[];
    for(let i=0;i<10;i++) {
        const a=TAU*i/10, x=Math.cos(a)*25, y=-55+Math.sin(a)*25;
        const r=rng(12,20);
        p.moveTo(x+r,y);
        p.arc(x,y,r,0,TAU);
        lobes.push([x,y,r]);
    }
    p.moveTo(26,-55);
    p.arc(0,-55,26,0,TAU);
    area(c,p,ink,ink,3);
    c.save();
    c.clip(p);
    // Scalloped half-tones, broken into leaf sprays toward the light.
    for(const [x,y,r] of [...lobes,[0,-56,22]]) {
        mark(c,x-2,y-5,r*.93,r*.95,dark);
        if(y+x*.4>-38) continue;
        for(let j=0;j<7;j++) {
            mark(c,x+rng(-.6,.6)*r-3,y+rng(-.87,.12)*r-2,rng(4,9),rng(4,8),light);
        }
    }
    for(let i=0;i<33;i++) {
        const x=rng(-39,25), y=rng(-96,-41);
        if(y+x*.43>rng(-85,-54))continue;
        const a=rng(-1,.2);
        mark(c,x,y,rng(2.3,5.6),rng(1.4,3.2),rim,a);
        mark(c,x+4,y+4,2.3,1.4,rim,a+.7);
    }
    for(const [x,y,r] of lobes) {
        if(y+x*.44<-69) {
            c.beginPath(); c.arc(x,y,r-.9,3.28,4.99);
            c.strokeStyle=rim; c.lineWidth=2.4; c.stroke();
        } else {
            poly(c,[x-r*.6,y-r*.16,x-r*.41,y+r*.26,x+3,y+r*.48,x-3,y+r*.57,x-r*.64,y+r*.4],ink);
        }
    }
    c.restore();
}
function grass(c,x,y,r) {
    c.save();
    c.translate(x,y); c.scale(r,r);
    poly(c,[-5,0,-12,-7,-4,-3,-8,-13,0,-5,1,-18,4,-4,11,-10,6,-1],'#565329b5');
    poly(c,[-5,-2,-10,-9,-2,-4,-3,-14,2,-5,8,-11,4,-4],'#ebcf74');
    c.restore();
}
// Each cutout is made from the vector brushwork above. Save 21 small variants
// locally so the whole map doesn't need a separate clip for each clump of leaves.
const crowns=new Map();
export function tree(pine,shade,variant) {
    const id=(pine?20:0)+shade*3+variant;
    if(crowns.has(id))return crowns.get(id);
    const sprite=document.createElement('canvas');
    sprite.width=sprite.height=224;
    const c=sprite.getContext('2d');
    const rng=random({q:id,r:shade},100);
    c.translate(112,210); c.scale(2,2);
    c.lineJoin=c.lineCap='round';
    bole(c);
    if(pine)spruce(c,rng,firs[shade]);
    else broadleaf(c,rng,oaks[shade]);
    crowns.set(id,sprite);
    return sprite;
}
export function drawWoods(c,tiles,links,byKey,trees=[]) {
    for (const t of tiles) {
        const rng=random(t,306);
        const pineRatio=rng(.28,.92);
        // Jittered staggered rows keep centres separated even in a lone cell.
        const layout=[[-20,-19,65],[24,-13,64],[-49,12,69],[0,13,92],[51,20,71],
            [-29,40,77],[22,45,74],[rng(-14,13),65,53]];
        for (const [i,[dx,dy,height]] of layout.entries()) {
            if((i===1||i===7||i===4)&&rng()<.27)continue;
            const pine=i===3 || (i!==5 && rng()<pineRatio);
            const scale=t.built ? .82 : 1;
            const x=t.x+(dx+rng(-8,8))*(t.built?1.19:1),y=t.y+(dy+rng(-6,6))*scale-(t.built?13:0);
            trees.push({x,y,h:height*scale*rng(.85,1.18),pine,t,seed:410+i*500});
        }
        wash(c,t.x+5,t.y+4,87,76,'#294631ac');
        for(let j=0;j<19;j++) {
            const dx=rng(-73,73), dy=rng(-1,1)*(86-Math.abs(dx)*.58);
            const x=t.x+dx,y=t.y+dy;
            if (j<5) stone(c,x,y,rng(2,6));
            else grass(c,x,y,rng(.28,.8));
        }
    }
    for (const {from,to,neighborIndex} of links) {
        const a=byKey.get(from.key), b=byKey.get(to.key);
        if(a.camp!==b.camp||a.built||b.built)continue;
        const x=(a.x+b.x)*.5,y=(a.y+b.y)*.5;
        const rng=random(a,120+neighborIndex);
        wash(c,x,y,68,52,'#33553089');
        if(rng()<.92) trees.push({x,y:y+27,h:rng(49,78),pine:rng()>.39,t:a,seed:5000+neighborIndex});
    }
    trees.sort((a,b)=>a.y-b.y);
    for(const {x,y,h} of trees) {
        wash(c,x+h*.21,y+3,h*.68,h*.19,'#302c1f93',.24);
        mark(c,x+h*.1,y,h*.25,h*.068,'#171d1e72');
    }
    for(const {x,y,h,pine,t,seed} of trees) {
        const rng=random(t,seed);
        c.save();
        c.translate(x,y);
        c.scale(h*.01*rng(.85,1.16),h*.01);
        c.rotate(rng(-.095,.095));
        const shade=pine ? Math.floor(rng(0,3)) : rng()<.09?2:rng()<.49?1:rng()<.42?3:0;
        c.drawImage(tree(pine,shade,Math.floor(rng(0,3))),-56,-105,112,112);
        c.restore();
    }
}
