import { animate, delay } from './sequence.js';
import { SIZE, makeCanvas, paintArms } from './endingHeraldry.js';

// Milliseconds from the last title's blackout. Leave a beat between impacts;
// the entire four-second hold belongs to the finished insignia.
const LEFT=4050, RIGHT=4640, CROWN=5440, HOLD=6800, SCATTER=10800, END=14650;
const HALF=SIZE/2, TAU=Math.PI*2, {sin,cos}=Math;
const unit=x=>Math.max(0,Math.min(1,x));
const smooth=x=>x*x*(3-2*x);
const ease=x=>smooth(unit(x));

function randomSource() {
    let seed=0x16aace;
    return ()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
}

// Folded satin petals, not dots. Rotation and foreshortening happen in the
// final projection. Paint their lit and shaded faces just once.
function makePetals() {
    return [
        ['#ff8364','#de1e39','#7e0928'], ['#ed3c44','#a3082b','#54091e'],
        ['#ffe8a1','#ed9937','#a35920'], ['#ffffde','#ffe17a','#d6873a'],
        ['#fffef6','#afc5d4','#5d6f91'], ['#ffd3a3','#ff6b5c','#a41538']
    ].map(([tip,mid,shade])=>{
        const petal=makeCanvas(64,42), c=petal.getContext('2d');
        const g=c.createLinearGradient(4,26,58,10);
        g.addColorStop(0,shade);g.addColorStop(.58,mid);g.addColorStop(1,tip);
        c.fillStyle=g;
        c.fill(new Path2D('M2 28Q15 24 24 12Q41 -4 58 6Q66 14 55 29Q42 43 20 35Z'));
        c.fillStyle=shade;c.globalAlpha=.68;
        c.fill(new Path2D('M2 28Q22 33 41 20Q53 12 59 8Q56 35 36 36Q21 37 2 28Z'));
        c.globalAlpha=.84;c.fillStyle=tip;
        c.fill(new Path2D('M20 31Q44 27 59 8Q49 29 20 31Z'));
        return petal;
    });
}

function glowSprite() {
    const glow=makeCanvas(192),c=glow.getContext('2d');
    const gradient=c.createRadialGradient(96,96,0,96,96,96);
    for (const [offset,alpha] of [[0,1],[.16,.55],[.4,.2],[.7,.045],[1,0]])
        gradient.addColorStop(offset,'rgba(255,181,70,'+alpha+')');
    c.fillStyle=gradient;c.fillRect(0,0,192,192);
    return glow;
}

function material(r,g,b,rnd) {
    if (b>g*.96 && r<g*1.13) return 4;
    if (g<r*.34) return rnd()<.1 ? 5 : rnd()<.6 ? 0 : 1;
    return g>164 && rnd()>.25 ? 3 : 2;
}

// Sample the artwork itself. Every emitted petal carries its source material
// and has an exact address on the shield or, later, the crowned arms.
function field(source,entering,random) {
    const sample=makeCanvas(SIZE);
    const c=sample.getContext('2d',{willReadFrequently:true});
    c.drawImage(source,0,0,SIZE,SIZE);
    const data=c.getImageData(0,0,SIZE,SIZE).data;
    const points=[];
    const pitch=8;
    for(let row=0;row<SIZE;row+=pitch) for(let col=0;col<SIZE;col+=pitch) {
        const xx=col+2+4*random(), yy=row+2+4*random();
        const i=4*(Math.floor(yy)*SIZE+Math.floor(xx));
        if(xx>=SIZE||yy>=SIZE||data[i+3]<70) continue;
        const x=xx-HALF,y=yy-HALF;
        const band=points.length%10;
        const phi=random()*TAU;
        const radius=unit(Math.hypot(x,y-20)/235);
        const ripple=.13*sin(x*.038+y*.012)+.078*cos(.053*y-.024*x);
        // The wavefront is curved, interrupted by eddies and ragged at its edge.
        const arrival=entering
            ? 1610+2010*unit(.85*radius+ripple+.28*random())
            : 80+1640*unit(.5-(x*.85-y*.4)/580+ripple*.58+(random()-.5)*.26);
        const lifetime=entering
            ? Math.min(arrival,1520+random()*860)
            : 1500+random()*600;
        const start=entering ? arrival-lifetime : arrival;
        const phase=band*TAU/10+.13*sin(3.5*band)+.06*(random()-.5);
        points.push({
            x,y,phi,phase,band,start,arrival,lifetime,
            bend:(random()-.5)*115, size:6+8*random(), depth:random(), fold:4+random()*10,
            color:material(data[i],data[i+1],data[i+2],random)
        });
    }
    points.sort((a,b)=>a.arrival-b.arrival);
    return points;
}

function petalStamp() {
    const mask=makeCanvas(64), c=mask.getContext('2d');
    c.fillStyle='#fff';
    c.shadowBlur=4;c.shadowColor='#fff';
    c.fill(new Path2D('M2 32Q18 31 26 17Q52 -3 60 22Q68 47 43 52Q19 54 2 32Z'));
    return mask;
}

// Grow / perforate the real plate in the same order as particle arrivals or
// departures. The mask is incremental, so a skipped frame never loses petals.
function weave(source,entering,random) {
    const points=field(source,entering,random);
    const woven=makeCanvas(source.width), c=woven.getContext('2d');
    const k=source.width/SIZE;
    if(!entering) c.drawImage(source,0,0);
    const stamp=petalStamp();
    let cursor=0;
    function at(t) {
        if(cursor===points.length) return entering ? source : null;
        if(points[cursor].arrival>t) return woven;
        c.globalCompositeOperation=entering ? 'source-over' : 'destination-out';
        while (cursor<points.length && points[cursor].arrival<=t) {
            const {x,y,phi}=points[cursor++];
            const a=k*cos(phi),b=k*sin(phi);
            c.setTransform(a,b,-b,a,k*(x+HALF),k*(y+HALF));
            c.drawImage(stamp,-18,-18,36,36);
        }
        c.resetTransform();
        if(entering) {
            c.globalCompositeOperation='source-in';
            c.drawImage(source,0,0);
        }
        return cursor===points.length ? (entering ? source : null) : woven;
    }
    return {points,at};
}

function drawPetals(c,sprites,points,t,entering,w,h) {
    for(const p of points) {
        const u=(t-p.start)/p.lifetime;
        if(u<0||u>=1) continue;
        const theta=p.phi+u*p.fold;
        let x,y,scale,alpha,angle;
        if(entering) {
            // Ten broad silk-like streamlines with a common turn; break the
            // stream into individual fluttering petals on the last approach.
            const a=p.phase+.69*sin(u*Math.PI)+.135*sin(7*u+p.band);
            const sweep=(1-u)*(1-.27*u);
            const bow=sin(Math.PI*u);
            const drift=bow*(p.bend+18*cos(theta));
            const f=u*u*u;
            x=(w*.62+85)*cos(a)*sweep+p.x*f-drift*sin(a);
            y=(h*.62+85)*sin(a)*sweep+p.y*f+drift*cos(a);
            angle=a+theta*.37;
            scale=1+(.19+1.65*p.depth**9)*bow-.25*u;
            alpha=ease(u*7)*(.83+.17*sin(theta));
        } else {
            // A single wind travels to the upper right. Pieces lift straight
            // out of their source before the gust pulls them into long curls.
            const wind=u*(.43+.57*u);
            const eddy=sin(u*Math.PI);
            x=p.x+(w*.53+260)*wind*(.76+.58*p.depth)+eddy*(p.bend*.68+24*sin(theta));
            y=p.y-(h*.18+96)*u+eddy*(p.bend+55*sin(7*u+p.x*.009+p.y*.004));
            angle=theta*.72-.52;
            scale=1.16-.45*u+1.57*p.depth**8*eddy;
            alpha=1-ease((u-.66)/.34);
        }
        const width=p.size*scale, height=width*(.16+.65*Math.abs(cos(theta)));
        c.globalAlpha=alpha;
        const a=cos(angle),b=sin(angle);
        c.transform(a,b,-b,a,x,y);
        c.drawImage(sprites[p.color],-width/2,-height/2,width,height);
        c.transform(a,-b,b,a,-x*a-y*b,x*b-y*a);
    }
    c.globalAlpha=1;
}

function makeFrame(root) {
    const canvas=document.createElement('canvas');
    canvas.className='iris-ending-arms';
    canvas.dataset.endingArms='';
    canvas.setAttribute('role','img');
    canvas.setAttribute('aria-label','奥雷利亚王国国徽');
    canvas.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
    root.append(canvas);
    const c=canvas.getContext('2d');
    if(!c) { canvas.remove();return null; }
    let w,h,scale;
    function resize(){
        const width=Math.max(1,canvas.clientWidth),height=Math.max(1,canvas.clientHeight);
        const dpi=Math.min(devicePixelRatio||1,2,Math.sqrt(3900000/(width*height)));
        canvas.width=Math.round(width*dpi);canvas.height=Math.round(height*dpi);
        scale=Math.min(canvas.width/680,canvas.height/855);
        w=canvas.width/scale;h=canvas.height/scale;
    }
    resize();
    const observer=new ResizeObserver(resize);
    observer.observe(canvas);
    return {
        c,canvas, get width(){return w;},get height(){return h;},
        pixels:Math.max(700,Math.min(1520,Math.round(scale*SIZE*1.24))),
        clear() {
            c.resetTransform();
            c.clearRect(0,0,canvas.width,canvas.height);
            c.setTransform(scale,0,0,scale,canvas.width/2,canvas.height/2);
        },
        dispose() { observer.disconnect();canvas.remove(); }
    };
}

function plate(c,art,x=0,y=0) {
    if(art) c.drawImage(art,x-HALF,y-HALF,SIZE,SIZE);
}
function halo(c,glow,x,y,size,alpha) {
    c.globalAlpha=alpha;
    c.drawImage(glow,x-size,y-size,size*2,size*2);
    c.globalAlpha=1;
}

function glint(c,glow,x,y,t,size) {
    if(t<0||t>720) return;
    const k=Math.sin(Math.PI*t/720)**2;
    c.save();
    c.translate(x,y);c.rotate(.18);
    c.globalCompositeOperation='lighter';
    halo(c,glow,0,0,size*1.7,.5*k);
    c.scale(size*k,size*k);
    drawStar(c,1,.07);
    drawStar(c,.055,.68);
    c.restore();
}
function drawStar(c,rx,ry) {
    c.beginPath();c.moveTo(0,-ry);c.lineTo(rx,0);
    c.lineTo(0,ry);c.lineTo(-rx,0);c.fillStyle='#fffbdc';c.fill();
}
function blade(c,art,side,t,distance) {
    if(t<0) return;
    const approach=unit(t/430);
    const settle=t-430;
    const delta=settle<0 ? distance*(1-approach**1.45) :
        -8*sin(settle*.025)*Math.exp(-settle/92);
    if(approach>.55 && approach<1) {
        c.globalAlpha=.13;plate(c,art,side*(delta+38),-delta-38);
        c.globalAlpha=1;
    }
    plate(c,art,side*delta,-delta);
}

function gilding(c,glow,t) {
    // A tiny travelling catchlight on the facets; never flash the screen.
    glint(c,glow,-163,-102,t-3460,26);
    glint(c,glow,148,212,t-4470,32);
    glint(c,glow,-144,208,t-5060,29);
    glint(c,glow,0,-257,t-6490,41);
    glint(c,glow,69,-230,t-6880,18);
    glint(c,glow,-47,15,t-7840,16);
    glint(c,glow,157,4,t-8640,20);
    glint(c,glow,-2,179,t-9450,22);
}

function createPainter(frame,art) {
    const {c,canvas}=frame;
    const random=randomSource(), petals=makePetals(), glow=glowSprite();
    let gathering=weave(art.shield,true,random), scatter;
    function paint(time) {
        const phase=time<LEFT?'gather':time<CROWN?'swords':time<HOLD?'crown':time<SCATTER?'hold':'scatter';
        if (canvas.dataset.phase!==phase) canvas.dataset.phase=phase;
        if(phase==='swords') {
            const count=time<RIGHT?'1':'2';
            if(canvas.dataset.blades!==count) canvas.dataset.blades=count;
        }
        frame.clear();
        const w=frame.width,h=frame.height;
        // Restrained light behind the seal; the outer edges remain pure black.
        halo(c,glow,0,-20,460,.19*ease((time-660)/2700)*(1-ease((time-SCATTER)/1600)));
        if(time<LEFT) {
            plate(c,gathering.at(time));
            drawPetals(c,petals,gathering.points,time,true,w,h);
        } else if(time<SCATTER) {
            gathering=null;
            if(time<HOLD) {
                const distance=Math.min(w,h)*.5+267;
                blade(c,art.left,-1,time-LEFT,distance);
                blade(c,art.right,1,time-RIGHT,distance);
                plate(c,art.shield);
                if(time>CROWN) {
                    const u=unit((time-CROWN)/1180);
                    const height=-(1-ease(u))*106;
                    c.globalAlpha=ease(u*2.1);
                    plate(c,art.crown,0,height);
                    c.globalAlpha=1;
                }
            } else {
                plate(c,art.full);
                // Prepare the peel while the seal is still, not on a strike.
                scatter ||= weave(art.full,false,random);
            }
        } else {
            scatter ||= weave(art.full,false,random);
            plate(c,scatter.at(time-SCATTER));
            drawPetals(c,petals,scatter.points,time-SCATTER,false,w,h);
        }
        gilding(c,glow,time);
    }
    return paint;
}

/** Run within the existing black shadow frame. Navigation or a new attempt
 * aborts this timeline. No artwork, observers or timers survive its owner. */
export async function playEndingArms({root,signal,reduced=false}) {
    if(signal?.aborted) return;
    const frame=makeFrame(root);
    if(!frame) return;
    try {
        const art=paintArms(frame.pixels);
        if(reduced) {
            frame.canvas.dataset.phase='hold';
            const still=()=>{frame.clear();plate(frame.c,art.full);};
            still();
            const observer=new ResizeObserver(still);
            observer.observe(frame.canvas);
            try { await delay(1500,signal); }
            finally { observer.disconnect(); }
        } else {
            await animate(END,createPainter(frame,art),signal);
        }
    } finally {
        frame.dispose();
    }
}
