// Layers are painted once, with a common optical origin at the centre of the
// seal. The finale samples these same paintings to shed red, gold and steel.
import { drawAureliaEmblem } from '../../../js/unitBadgeRenderer.js';

export const SIZE = 620;
const GOLD = ['#74401d','#de9842','#fff1ac','#e9aa4c','#98501a','#f9ce71','#91511c'];
const EDGE = ['#fff7c9','#db9a45','#793817','#f4c776','#a25b24'];
const INK = '#2a1310';

function ramp(gradient, colors) {
    colors.forEach((color,i)=>gradient.addColorStop(i/(colors.length-1),color));
    return gradient;
}
function metal(c,x1,y1,x2,y2,palette=GOLD) {
    return ramp(c.createLinearGradient(x1,y1,x2,y2),palette);
}
function light(c,x,y,r,colors) {
    return ramp(c.createRadialGradient(x,y,0,x,y,r),colors);
}
function draw(c,d,fill,stroke,width=1) {
    const path = typeof d==='string' ? new Path2D(d) : d;
    if (fill) { c.fillStyle=fill; c.fill(path); }
    if (stroke) { c.strokeStyle=stroke; c.lineWidth=width; c.stroke(path); }
}
function dot(c,x,y,r,fill,stroke,width=1) {
    const path=new Path2D();
    path.arc(x,y,r,0,Math.PI*2);
    draw(c,path,fill,stroke,width);
}
function pearl(c,x,y,r) {
    dot(c,x,y,r,light(c,x-r*.4,y-r*.45,1.5*r,['#fffde1','#f1c36c','#8b4419','#442116']),INK,.7);
}
function twins(c,paint) {
    c.save();
    paint();
    c.scale(-1,1);
    paint();
    c.restore();
}

// Cut stones have a deep garnet core, a lower reflection and a bright bevel.
function garnet(c,x,y,w,h) {
    c.save();
    c.translate(x,y);
    c.scale(w/10,h/14);
    const cut='M0 -14L10 -4L8 6L0 14L-8 6L-10 -4Z';
    draw(c,cut,'#43111d','#4e2111',6);
    draw(c,cut,metal(c,0,-14,0,14,['#ff7780','#ad132d','#5a0d28','#e33030']),metal(c,-9,-12,10,9,EDGE),3.6);
    draw(c,'M0 -12L-9 -4L-3 1L3 -6Z','#ff9383');
    draw(c,'M3 -6L9 -4L7 5L-1 10Z','#87051d');
    draw(c,'M-7 6L0 12L4 4Z','#ff5444');
    draw(c,'M-3 -7L0 -10L-1 -6L-6 -4Z','#fffbd8');
    c.restore();
}

function enamel(c) {
    // High shoulders and a tapered base; the thin dark channels separate the
    // polished rolled edge from the stamped inner frame.
    const profile = new Path2D('M0 -139C50 -117 115 -114 174 -113L165 38C157 130 96 200 0 247C-96 200 -157 130 -165 38L-174 -113C-115 -114 -50 -117 0 -139Z');
    const gilt=metal(c,-168,-83,169,92);
    draw(c,profile,'#3f1d17','#210e0a',8);
    draw(c,profile,gilt,metal(c,-44,-120,81,232,EDGE),3);
    for (const [k,col,border] of [
        [.976,metal(c,-126,105,148,-53,EDGE),'#fff2aa'],
        [.949,'#3e1e17','#502213'],
        [.923,metal(c,-165,-102,116,154),'#f5c06b'],
        [.887,'#4f1416','#552016'],
        [.865,metal(c,-150,-85,125,150,['#751027','#cb1733','#b60826','#760620','#4c061b']),'#ffcf72']
    ]) {
        c.save();
        c.translate(0,35*(1-k)); c.scale(k,k);
        draw(c,profile,col,border,1.7);
        c.restore();
    }
    c.save();
    c.translate(0,5);c.scale(.85,.85);c.clip(profile);
    c.fillStyle=light(c,-39,-48,260,['#fb313540','#c8102e40','#4b000073']);
    c.fillRect(-180,-150,360,410);
    // A discreet stamped lozenge weave, never laid over the iris itself.
    c.globalAlpha=.15;
    for (let y=-145;y<255;y+=27) for(let x=-174;x<=174;x+=36) {
        const a=x+((y+145)%54?18:0);
        draw(c,'M'+a+' '+y+'l18 27 -18 27 -18 -27Z',null,'#ff8a75',.75);
        draw(c,'M'+a+' '+(y+17)+'l2 5 4 3 -4 2 -2 5 -2 -5 -4 -2 4 -3Z','#ff9778');
    }
    c.globalAlpha=1;
    draw(c,'M-190 -122H191L-186 142Z',metal(c,-60,-120,11,40,['#ff9d7624','#ffb99206']));
    draw(c,'M0 -139V245H-180V-140Z','#ff8d6a10');
    c.restore();
    c.save();
    c.translate(0,6.4);c.scale(.81,.81);
    draw(c,profile,null,'#f9bf699e',1.35);
    c.restore();
    twins(c,()=>{
        // The engraved sprays follow the curve of the lower lip.
        const sprig=metal(c,29,169,128,73,['#ffd77d','#bf6426','#ffdc8d']);
        draw(c,'M16 179Q98 129 117 68 Q109 122 16 179Z',sprig);
        for (let i=0;i<6;i++) {
            const t=.12+i*.129;
            const x=16+2*82*t-63*t*t, y=179-100*t-11*t*t;
            c.save();c.translate(x,y);
            c.rotate(Math.atan2(-100-22*t,164-126*t));
            c.scale(1-.045*i,1-.04*i);
            draw(c,'M0 0Q3 -10 22 -10Q16 -2 0 0Z',sprig);
            draw(c,'M3 2Q15 2 22 9Q9 10 3 2Z',sprig);
            c.restore();
        }
        for (const [x,y] of [[162,-102],[156,8],[133,98],[85,165],[28,218]]) pearl(c,x,y,3.1);
        draw(c,'M72 -78L120 -78L117 -39L112 -70L86 -71Z',gilt);
        draw(c,'M117 -68L106 -60L109 -54Z',gilt);
    });
    garnet(c,0,180,7.3,11);
    const logo=makeCanvas(420);
    const g=logo.getContext('2d',{willReadFrequently:true});
    g.fillStyle='#ffc848';
    drawAureliaEmblem(g,210,210,344);
    // Font metrics differ between Segoe, Noto and Apple Color Emoji. Centre
    // the actual painted silhouette, not the text's em box.
    const data=g.getImageData(0,0,420,420).data;
    let x0=420,y0=420,x1=0,y1=0;
    for(let y=0;y<420;y++) for(let x=0;x<420;x++) if (data[4*(420*y+x)+3]>20) {
        x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);
    }
    if (x1<=x0 || y1<=y0) return;
    const k=202/Math.max(x1-x0,y1-y0);
    const w=k*(x1-x0),h=k*(y1-y0);
    c.save();
    c.shadowColor='#440009de';c.shadowBlur=10;c.shadowOffsetY=5;
    c.drawImage(logo,x0,y0,x1-x0+1,y1-y0+1,-w/2,22-h/2,w,h);
    c.restore();
}

function circlet(c) {
    const gold=metal(c,-117,-193,119,-138);
    const edge=metal(c,-8,-237,11,-117,EDGE);
    // Velvet beneath a pierced, five-pointed gold crown.
    draw(c,'M-96 -155Q-109 -203 -70 -218Q0 -250 70 -218Q109 -203 96 -155L88 -118Q0 -101 -88 -118Z',
        light(c,-34,-207,143,['#eb3c38','#b6062c','#640625','#400a23']),INK,4);
    twins(c,()=>{
        draw(c,'M5 -229Q46 -222 41 -167L62 -161Q67 -209 31 -226Z','#480c25b3');
        draw(c,'M-2 -231Q82 -236 97 -192L90 -173Q70 -215 -2 -218Z',gold,INK,2);
        for (let i=1;i<=8;i++) {
            const t=i/9;
            pearl(c,90*t,-226+34*t*t,3.2);
        }
        draw(c,'M49 -156Q48 -189 69 -229L88 -193L83 -155Z',gold,INK,2);
        draw(c,'M69 -221L62 -178L78 -196Z','#ffea9e');
        pearl(c,69,-230,6);
        draw(c,'M4 -235Q54 -215 51 -160H39Q37 -210 0 -223Z',edge,INK,1.5);
        for(let i=1;i<6;i++) pearl(c,12+10*i-1.06*i*i,-225+9*i+1.04*i*i,2.45);
    });
    draw(c,'M-97 -124L-126 -207Q-52 -124 0 -240Q52 -124 126 -207L97 -124Q0 -109 -97 -124Z',gold,INK,3);
    draw(c,'M-115 -191Q-45 -128 0 -221Q45 -128 115 -191L102 -145Q0 -129 -102 -145Z',
        metal(c,-107,-198,103,-134,['#9c5423','#efb854','#fff3ad','#be7428','#6c3718']),'#7b421b',1.25);
    twins(c,()=>{
        pearl(c,126,-207,8);
        draw(c,'M103 -155Q79 -167 94 -174Q99 -173 103 -166L107 -180L111 -166Z','#512115');
        draw(c,'M28 -165Q13 -190 35 -215L44 -180Q42 -162 28 -165Z',edge,INK,1.6);
        pearl(c,35,-214,5.5);
        draw(c,'M-4 -149Q40 -165 60 -197Q76 -175 60 -148Q32 -144 -4 -149Z',gold,INK,2.1);
        garnet(c,56,-163,6,10);
        draw(c,'M68 -144L78 -170L87 -152Z',edge,'#703b19',1.6);
    });
    draw(c,'M0 -258L21 -213L0 -172L-21 -213Z',gold,INK,3);
    draw(c,'M0 -249V-187L-14 -213Z','#fff09d');
    draw(c,'M0 -245L13 -214L0 -187Z','#b5702d');
    pearl(c,0,-259,8.5);
    garnet(c,0,-215,7,13);
    draw(c,'M-102 -151Q0 -167 102 -151L95 -115Q0 -126 -95 -115Z',gold,INK,3);
    draw(c,'M-98 -145Q0 -160 98 -145L95 -126Q0 -139 -95 -126Z',
        metal(c,-98,-139,95,-139,['#462316','#a65920','#5a2a16','#b97436','#462316']),'#fbd78f',1.5);
    twins(c,()=>{
        for (let i=1;i<=6;i++) {
            const x=13*i+11;
            if(i===4) garnet(c,x,-139,6.8,8.1);
            else pearl(c,x,-144+x*x*.001,3.8);
        }
    });
    draw(c,'M-98 -124Q0 -136 98 -124L96 -115Q0 -127 -96 -115Z',edge,'#582916',1.5);
    draw(c,'M-22 -162L0 -184L22 -162L18 -136L0 -115L-18 -136Z',gold,INK,2.5);
    garnet(c,0,-149,13,20);
}

// Both blades share the same angle. One grip has a cool, measured straight
// quillon; the other is wider, inlaid with garnet, its shoulders swept back.
function sword(c,side) {
    const bold=side>0;
    c.save();
    c.translate(side*188,-124);
    c.rotate(side*Math.PI/4);
    c.scale(bold ? 1.14 : 1,1.055);
    const bronze=metal(c,-66,-24,57,11);
    const bright=metal(c,-19,62,17,437,['#fffdf2','#a5afc0','#fffce9','#9297a1','#faf1df']);
    const steel=metal(c,-12,0,8,480,['#323847','#798798','#2f384c','#8692a7','#3b4a67']);
    draw(c,'M-17 -12H17L13 433L0 510L-13 433Z',bright,'#0d1017',4);
    draw(c,'M-15 2H15L11 432L0 498L-11 432Z',steel,'#cfd9e4',1.1);
    draw(c,'M-12 4H0V493L-9 428Z',bright);
    draw(c,'M-4 -1H4L1 431L0 465L-1 431Z','#45465a');
    draw(c,'M-2 0H1L0 447Z','#cfad72');
    draw(c,'M0 393L4 413L0 435L-4 413Z',bronze,INK,.6);
    draw(c,'M-8 14H8L13 31L0 53L-13 31Z',bronze,INK,2);
    draw(c,'M0 41L-5 27L0 19L5 27Z','#29191b');
    draw(c,'M-13 -2L-9 -96H9L13 -2Z',metal(c,-10,-14,13,-14,
        bold ? ['#2c1213','#b1292a','#631320','#290f16'] : ['#131522','#376077','#223441','#11141b']),INK,2.4);
    for (let i=0;i<8;i++) {
        const y=-88+9*i;
        draw(c,'M-10 '+y+'l20 6v3l-20 -6Z',i%3===1?bronze:'#d2b68d93',INK,.6);
    }
    for (const y of [-98,-24,-15]) draw(c,'M-14 '+y+'h28v7h-28Z',bronze,INK,1.7);
    if (bold) {
        draw(c,'M-8 -94L-19 -110L0 -132L19 -110L8 -94Z',bronze,INK,3);
        garnet(c,0,-110,8,12);
    } else {
        dot(c,0,-108,18,bronze,INK,2);
        dot(c,0,-108,12,steel,'#fff6af',1.6);
        draw(c,'M0 -121L4 -112L11 -108L4 -104L0 -95L-4 -104L-11 -108L-4 -112Z',bronze);
    }
    twins(c,()=>{
        const wing=bold ? 'M0 -12Q41 -20 62 -37L69 -17L55 -6L16 8L0 8Z' :
            'M0 -12L48 -8L60 -15L70 -9L67 8L52 5L18 9L0 12Z';
        draw(c,wing,bronze,INK,2.5);
        draw(c,bold?'M12 -6L61 -26L50 -11L22 0Z':'M11 -6L55 -2L50 1L16 4Z','#64391b');
        pearl(c,bold?60:61,bold?-16:-3,3.8);
    });
    draw(c,'M0 -27L24 -7L0 27L-24 -7Z',bronze,INK,2.2);
    if (bold) garnet(c,0,-4,10,15);
    else {
        dot(c,0,-4,14,light(c,-3,-11,21,['#d3f4ff','#6094a3','#133346','#0a1625']),'#feecac',1.8);
        dot(c,-4,-9,3,'#fffada');
    }
    c.restore();
}

export function makeCanvas(w,h=w) {
    const canvas=document.createElement('canvas');
    canvas.width=w;canvas.height=h;
    return canvas;
}

export function paintArms(pixels) {
    const paint=drawLayer=>{
        const canvas=makeCanvas(pixels);
        const c=canvas.getContext('2d');
        c.scale(pixels/SIZE,pixels/SIZE);
        c.translate(SIZE/2,SIZE/2);
        c.lineJoin='round';
        drawLayer(c);
        return canvas;
    };
    const left=paint(c=>sword(c,-1)), right=paint(c=>sword(c,1));
    const shield=paint(enamel), crown=paint(circlet);
    const full=makeCanvas(pixels);
    const context=full.getContext('2d');
    for(const plate of [left,right,shield,crown]) context.drawImage(plate,0,0);
    return {shield,left,right,crown,full};
}
