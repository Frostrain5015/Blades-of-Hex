import {area,poly,mark,wash,stone,slope,random} from './ink.js';

// Independent profiles for the sunward slope, broken spine, lee slope,
// snowline and erosion cuts. The same relief is used for foothills at low altitude.
const profiles=[
  {
    west:[0,0,-9,10,-13,11,-24,35,-31,38,-39,56,-46,60,-54,81,-73,101,-78,110],
    east:[0,0,9,9,16,28,22,31,31,49,36,51,41,69,54,80,62,96,77,108],
    spine:[0,0,2,16,-1,24,5,38,3,46,11,65,8,72,16,88,14,101,25,117],
    cuts:[
      [-13,12,-24,36,-36,56,-28,49,-25,52,-18,35],
      [-31,38,-39,56,-46,60,-53,79,-41,68,-44,78,-29,58,-35,60],
      [1,12,-8,31,-8,37,-20,58,-14,54,-29,83,-24,81,-39,106,-18,87,-14,75,-4,60,-10,63,2,36],
      [4,43,0,57,-9,77,-11,91,-23,113,-6,100,-4,91,4,83,7,64,2,66],
      [-54,82,-70,99,-73,106,-54,98,-38,83,-46,86,-35,70]
    ],
    planes:[
      [9,10,16,28,22,31,31,49,35,51,48,78,36,66,30,65,26,48,22,47],
      [3,29,13,45,16,60,27,75,30,91,44,111,29,100,17,79,20,80,12,65],
      [34,65,45,81,54,86,64,101,64,106,51,94,48,95]
    ],
    snow:[-31,38,-24,35,-13,11,-9,10,0,0,9,9,16,28,22,31,28,43,16,34,11,35,10,29,4,24,5,38,-1,31,-5,35,-9,27,-18,44,-17,36,-27,46,-24,38,-35,49],
    frost:[0,0,9,9,16,28,22,31,28,43,16,34,11,35,10,29,4,24,5,38,0,26,2,16]
  },
  {
    west:[0,0,-11,4,-20,13,-24,27,-38,48,-44,49,-48,64,-57,70,-62,87,-78,106],
    east:[0,0,7,19,15,26,19,40,23,42,32,35,38,40,40,55,49,67,54,83,61,85,74,108],
    spine:[0,0,-6,17,-4,27,-8,39,-2,58,-5,65,2,74,1,90,13,103,14,116],
    cuts:[
      [-10,6,-14,24,-28,51,-21,46,-37,73,-26,65,-21,57,-19,57,-11,40,-14,42,-7,18],
      [-33,41,-42,51,-47,66,-57,71,-61,84,-74,103,-54,88,-48,78,-47,83,-31,61,-43,67],
      [-7,38,-15,54,-13,61,-28,81,-24,78,-40,103,-24,94,-15,81,-12,82,-6,65,-3,57],
      [0,78,-11,96,-14,108,2,97],
      [32,36,29,48,19,60,17,73,9,86,22,79,26,62,34,55]
    ],
    planes:[
      [3,10,7,19,14,26,19,41,22,43,16,54,13,39,9,36],
      [-4,28,3,41,8,59,6,66,3,57],
      [32,36,37,41,40,55,49,68,57,92,43,75,42,82,36,61,33,61],
      [27,62,36,84,41,89,44,104,31,91,30,84,25,81,19,69]
    ],
    snow:[-35,43,-24,27,-20,13,-11,4,0,0,7,19,15,26,17,36,6,26,5,35,0,30,-2,39,-5,33,-9,49,-11,39,-15,46,-15,27,-21,32,-20,22],
    frost:[0,0,7,19,15,26,17,36,6,26,5,35,0,30,-2,39,-5,33,-6,17]
  },
  {
    west:[0,0,-9,9,-14,23,-22,26,-29,44,-40,36,-47,44,-49,56,-60,65,-63,79,-77,104],
    east:[0,0,15,7,22,22,30,28,39,51,51,60,55,73,64,82,65,91,78,106],
    spine:[0,0,5,19,12,28,13,46,7,57,11,70,4,81,7,89,0,103,-2,117],
    cuts:[
      [-4,6,-12,28,-17,32,-22,55,-16,48,-16,59,-9,39,-5,35,3,16],
      [7,21,5,42,-2,50,-6,65,-16,75,-23,95,-9,83,0,68,0,72,9,55,8,47,12,38],
      [-41,37,-39,59,-27,79,-26,99,-18,86,-17,68,-23,55,-28,45],
      [-47,46,-49,58,-59,66,-62,81,-70,96,-49,78,-54,79,-44,65],
      [5,80,-8,101,-18,109,-1,106,6,92]
    ],
    planes:[
      [14,8,22,23,30,29,39,51,48,58,54,76,41,69,37,58,33,57,23,33,20,31],
      [12,34,18,46,32,55,37,70,44,83,36,79,24,58,15,53],
      [9,55,17,66,19,78,30,90,29,99,17,89,11,76,13,71],
      [34,83,48,90,51,99,61,105,50,103]
    ],
    snow:[-28,41,-22,26,-14,23,-9,9,0,0,15,7,22,22,30,28,35,43,23,33,23,41,13,31,11,46,7,36,1,41,2,26,-5,31,-6,24,-13,38,-16,32],
    frost:[0,0,15,7,22,22,30,28,35,43,23,33,23,41,13,31,11,46,12,29,5,19]
  }
];
const sets=[
    ['#ebd6a9','#b8a784','#827d6b','#818884','#454e50','#343f43','#39413e'],
    ['#e5d5b2','#b8a687','#92836e','#7c8491','#505969','#373f4d','#383c40'],
    ['#f1d4a3','#cba578','#8e735d','#8a8179','#57545a','#423e43','#423c38']
];
function peak(c,rng,x,base,width,height,type,colors,snow) {
    const m=profiles[type], [lit,mid,earth,blue,grey,deep,outline]=colors;
    c.save();
    c.translate(x,base-height);
    c.transform(width/148,0,rng(-.16,.16)*height/112,height/112,0,0);
    const foot=[-63,108,-55,113,-38,112,-27,116,-8,115,0,119,17,116,33,116,46,111,60,112];
    const edge=new Path2D();
    for (const a of [m.west,foot]) for(let j=0;j<a.length;j+=2) edge.lineTo(a[j],a[j+1]);
    for(let j=m.east.length-2;j>=0;j-=2) edge.lineTo(m.east[j],m.east[j+1]);
    edge.closePath();
    area(c,edge,slope(c,6,10,-29,104,blue,grey,deep),outline,3.5);
    c.clip(edge);
    const light=poly(c,[...m.spine,21,128,-92,128,-92,-1],slope(c,-20,20,17,94,lit,mid,earth));
    for(const p of m.planes) poly(c,p,blue);
    for(const p of m.cuts) poly(c,p,'#51433869');
    // Distinct broken planes on the crest. Lower rock has exposed strata.
    for(const p of m.cuts) {
        const i=4;
        poly(c,[p[i-2],p[i-1],p[i],p[i+1],p[i+2],p[i+3],p[i]-2.5,p[i+1]-1],'#fff0bd9c');
    }
    for(let j=0;j<36;j++){
        const a=rng(-64,54), b=rng(31,112), s=a<0?-1:1;
        const d=rng(3,15), l=d*s*rng(.24,.77);
        poly(c,[a,b,a+l,b+d,a+l*.44-s*rng(.2,2.5),b+d*.67],rng()<.65?'#2e2c276e':'#f9e3ad8a');
    }
    c.save();
    c.clip(light);
    for(let i=0;i<4;i++) {
        const x=rng(-57,-4),y=rng(48,101);
        for(let j=0;j<rng(3,7);j++) {
            const u=x+j*2.8, v=y-j*.61, len=rng(6,15);
            poly(c,[u,v,u-len*.66,v+len],null,'#483a2f82',.88);
        }
    }
    c.restore();
    if(snow) {
        poly(c,m.snow,'#fff9df');
        poly(c,m.frost,'#afcbd1');
        poly(c,[-2,1,1,0,8,8,3,7,2,11,-1,6,-5,8],'#fffef3');
        poly(c,[-9,12,-11,22,-19,31,-16,24,-17,25],'#bfd6d6');
        poly(c,[14,38,17,44,26,51,21,49,22,53,16,48],'#aec4ca');
        poly(c,[-26,48,-23,42,-24,49,-34,58],'#f9eccf');
    }
    // Rim lighting, fine rock seams and a warm reflected light at the foot.
    poly(c,m.west,null,'#fff6c9b0',2.5);
    poly(c,m.spine,null,'#fff8d673',1.1);
    poly(c,m.east,null,'#2f35374a',1.7);
    c.fillStyle=slope(c,0,89,0,28,'#d5b18100','#d5b18148');
    c.fillRect(-90,88,180,38);
    area(c,edge,null,outline,1.35);
    c.restore();
}

export function drawRange(c,tiles,links,byKey) {
    // A saddle belongs to one undirected link. The grid stays above these low passes.
    for(const {from,to} of links) {
        const a=byKey.get(from.key), b=byKey.get(to.key);
        if(a.camp!==b.camp||a.built||b.built)continue;
        const x=(a.x+b.x)/2, y=(a.y+b.y)/2, rng=random(a,800+from.r-to.r);
        wash(c,x,y,117,41,'#65574576',Math.atan2(a.y-b.y,a.x-b.x));
        if(a.y===b.y) {
            peak(c,rng,x,y+27,rng(85,111),rng(39,64),Math.floor(rng(0,3)),sets[1],false);
        } else {
            // Slanting scree, with open patches between the two main summits.
            for(let j=0;j<14;j++) {
                const f=rng(.22,.8);
                const px=a.x+(b.x-a.x)*f+rng(-15,15);
                const py=a.y+(b.y-a.y)*f+rng(-7,7);
                stone(c,px,py,rng(1.3,6.1));
            }
        }
    }
    for (const t of tiles) {
        const rng=random(t,64);
        const side=rng()<.5?-1:1;
        const solitary=random(t,290)() < .30;
        const snow=rng()>.18;
        const h=snow?rng(95,126):rng(84,108);
        const palette=sets[Math.floor(rng(0,3))];
        const dx=solitary?rng(-6,6):-side*rng(8,21), y=rng(39,50);
        const main=Math.floor(rng(0,3));
        c.save();
        c.translate(t.x,t.y);
        if(t.built){c.translate(-13,-34);c.scale(.78,.61);}
        else if(t.span)c.scale(.73,.8);
        wash(c,13,28,97,54,'#463521ae',.11);
        mark(c,12,y-5,68,15,'#382c2963');
        if(!solitary)peak(c,rng,side*38,28,rng(68,93),rng(62,96),(main+1)%3,palette,rng()<.35);
        peak(c,rng,dx,y,solitary?149:rng(111,139),h,main,palette,snow);
        if(rng()<.82) peak(c,rng,side*33,y+6,rng(62,92),rng(35,69),(main+2)%3,palette,false);
        for(let j=0;j<11;j++) {
            const x=rng(-66,65), r=rng(1.3,7);
            stone(c,x,rng(52,70)-Math.abs(x)*.28,r*.84);
        }
        c.restore();
    }
}
