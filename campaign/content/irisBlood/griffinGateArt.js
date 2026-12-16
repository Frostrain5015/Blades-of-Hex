// World-space, tool-neutral artwork for the Griffin Gate. All animation
// clocks are supplied by presentation; never consume the match's RNG.
import { BOARD_RULES } from '../../../rules/constants.js';
import { isWaterTile } from '../../../rules/surfaces.js';
import { buildHexRegionContours } from '../../../js/rendering/hexRegionContours.js';

const H=BOARD_RULES.hexSize, TAU=Math.PI*2;
export const ease=p=>p*p*(3-2*p);
export const frac=(now,start,length)=>Math.max(0,Math.min(1,(now-start)/length));
const pathFrom=(c,points)=> {
    c.moveTo(points[0].x,points[0].y);
    for(let i=1;i<points.length;i++)c.lineTo(points[i].x,points[i].y);
    c.closePath();
};
const polygon=(c,points)=>{
    c.beginPath();
    c.moveTo(points[0][0],points[0][1]);
    for(let i=1;i<points.length;i++)c.lineTo(points[i][0],points[i][1]);
    c.closePath();
};
function ellipse(c,x,y,rx,ry) {
    c.beginPath();c.ellipse(x,y,rx,ry,0,0,TAU);
}
function stroke(c,color,width,path) {
    c.strokeStyle=color;c.lineWidth=width;
    if(path)c.stroke(path);else c.stroke();
}
function paint(c,color) {c.fillStyle=color;c.fill();}

// Local world-space art tiles. Never cache a camera transform: the stage
// can still zoom or pan freely while all canvas pixels remain in map space.
export function makeGriffinArtwork(left,top,right,bottom,paintArtwork,scale=2) {
    const x=Math.floor(left),y=Math.floor(top);
    const width=Math.ceil(right)-x,height=Math.ceil(bottom)-y;
    if(!(width>0&&height>0))return null;
    let bitmap;
    if(typeof OffscreenCanvas==='function')bitmap=new OffscreenCanvas(width*scale,height*scale);
    else if(typeof document!=='undefined') {
        bitmap=document.createElement('canvas');bitmap.width=width*scale;bitmap.height=height*scale;
    }
    const c=bitmap?.getContext('2d');
    if(!c)return null;
    c.setTransform(scale,0,0,scale,-x*scale,-y*scale);
    paintArtwork(c);
    // An immutable image avoids re-snapshotting the backing canvas on paint.
    return {bitmap:bitmap.transferToImageBitmap?.()??bitmap,x,y,width,height};
}

export function paintGriffinArtwork(c,art,x=0,y=0) {
    if(!art)return false;
    c.drawImage(art.bitmap,x+art.x,y+art.y,art.width,art.height);
    return true;
}

const scanX=.94,scanY=Math.sqrt(1-scanX*scanX);
const wardGradients=new WeakMap();

export function buildGateEnvelope(tiles) {
    if (!tiles.length) return [];
    const contours=buildHexRegionContours(tiles.map(tile=>({q:tile.q,r:tile.r,center:tile})),H);
    return contours.filter(loop=>loop.length>2).map(loop=>{
        const xs=loop.map(p=>p.x), ys=loop.map(p=>p.y);
        const left=Math.min(...xs),right=Math.max(...xs), top=Math.min(...ys),bottom=Math.max(...ys);
        const x=(left+right)/2, y=(top+bottom)/2;
        let scanMin=Infinity,scanMax=-Infinity;
        for(const p of loop) {
            const scan=scanX*p.x+scanY*p.y;
            scanMin=Math.min(scanMin,scan);scanMax=Math.max(scanMax,scan);
        }
        const path=typeof Path2D==='function'?new Path2D():null;
        if(path)pathFrom(path,loop);
        return {loop,x,y,left,right,top,bottom,scanMin,scanMax,path,
            revealRadius:Math.hypot((right-left)*.5,(bottom-top)*.5)+12};
    });
}

// World-space nearest point on the real outer perimeter. Supply never aims
// at a district centroid or a line extrapolated past the physical hex edge.
export function nearestWardEdge(tile,envelopes) {
    let best=null;
    if(!tile)return null;
    for(const ward of envelopes) {
        const {loop}=ward;
        for(let i=0;i<loop.length;i++) {
            const a=loop[i],b=loop[(i+1)%loop.length],dx=b.x-a.x,dy=b.y-a.y;
            const p=Math.min(1,Math.max(0,((tile.x-a.x)*dx+(tile.y-a.y)*dy)/(dx*dx+dy*dy||1)));
            const x=a.x+dx*p,y=a.y+dy*p,distance=(x-tile.x)**2+(y-tile.y)**2;
            if(!best||distance<best.distance)best={ward,x,y,distance};
        }
    }
    return best;
}

function energyPoint(from,control,to,p) {
    const q=1-p;
    return {x:q*q*from.x+2*q*p*control.x+p*p*to.x,y:q*q*from.y+2*q*p*control.y+p*p*to.y};
}

// A low steady thread makes living sources traceable. A brief spark rides it,
// and only the receiving ward gets the impact pulse after the spark reaches it.
export function drawGriffinEnergy(c,routes,{quiet,now,start,gain}) {
    const ripples=[];
    if(gain<=0)return ripples;
    for(const {tower,contact,index} of routes) {
        if(tower.hp<=0||!tower.tile||!contact)continue;
        const float=quiet?0:Math.sin(now/355+index*.72)*2;
        const from={x:tower.tile.x,y:tower.tile.y-35+float},to=contact;
        const length=Math.hypot(to.x-from.x,to.y-from.y);
        const travel=Math.min(730,Math.max(330,length*1.95));
        const lift=Math.min(26,length*.16);
        const control={x:(from.x+to.x)/2,y:(from.y+to.y)/2-lift};
        c.save();c.globalAlpha*=gain*(quiet?.65:1);c.lineCap='round';c.lineJoin='round';
        c.beginPath();c.moveTo(from.x,from.y);c.quadraticCurveTo(control.x,control.y,to.x,to.y);
        stroke(c,'#263f76a3',3.2);stroke(c,'#5eabf0b3',1.65);stroke(c,'#b5eaff90',.58);
        ellipse(c,to.x,to.y,2.45,2.45);paint(c,'#b5eaffbc');
        const elapsed=now-start-index*360;
        if(!quiet&&elapsed>=0) {
            const phase=elapsed%3350;
            if(phase<travel) {
                const head=phase/travel,tail=Math.max(0,head-.22);
                c.beginPath();
                for(let i=0;i<=8;i++) {
                    const p=energyPoint(from,control,to,tail+(head-tail)*i/8);
                    if(i===0)c.moveTo(p.x,p.y);else c.lineTo(p.x,p.y);
                }
                stroke(c,'#75c2ff9b',4.6);stroke(c,'#c8f5fff1',2.15);
                const p=energyPoint(from,control,to,head);
                ellipse(c,p.x,p.y,2.4,2.4);paint(c,'#e2f9ff');
            } else if(phase<travel+980) {
                ripples.push({at:contact,progress:(phase-travel)/980});
            }
        }
        c.restore();
    }
    return ripples;
}

function traceRegion(c,region) {
    c.beginPath();
    pathFrom(c,region.loop);
}

function wardBed(c,region) {
    let gradientByContext=wardGradients.get(region);
    if(!gradientByContext)wardGradients.set(region,gradientByContext=new WeakMap());
    let bed=gradientByContext.get(c);
    if(!bed) {
        const {x,top,bottom}=region;
        bed=c.createLinearGradient(x,top,x,bottom);
        bed.addColorStop(0,'#1455a635');bed.addColorStop(.68,'#48acff25');bed.addColorStop(1,'#0e418441');
        gradientByContext.set(c,bed);
    }
    c.fillStyle=bed;
    if(region.path)c.fill(region.path);
    else {traceRegion(c,region);c.fill();}
}

function wardEdge(c,region) {
    const {path}=region;
    if(!path)traceRegion(c,region);
    stroke(c,'#0d255ad6',7.7,path);
    stroke(c,'#448de5ec',4.7,path);
    stroke(c,'#89ddfff0',2.5,path);
    stroke(c,'#e2f8fff5',1.05,path);
}

// Keep the actual invulnerable cells apparent without drawing a canopy.
// One broad low-level scan is synchronized across the exact protected areas.
export function drawShieldFootprint(c,envelopes,strength,progress,{quiet,now,start,closed,ripples=[]}) {
    if (!strength||!envelopes.length) return;
    const nx=scanX,ny=scanY,soft=65;
    const elapsed=Math.max(0,now-start);
    const time=elapsed%3600;
    let band=null;
    if(closed&&!quiet&&progress>=1&&time<1640) {
        let lower=Infinity,upper=-Infinity;
        for(const {scanMin,scanMax} of envelopes) {
            lower=Math.min(lower,scanMin);upper=Math.max(upper,scanMax);
        }
        const center=lower-soft+(upper-lower+2*soft)*ease(time/1640);
        band=c.createLinearGradient(nx*(center-soft),ny*(center-soft),nx*(center+soft),ny*(center+soft));
        band.addColorStop(0,'#6eafff00');band.addColorStop(.32,'#75b8ff25');
        band.addColorStop(.57,'#86d8ff73');band.addColorStop(.69,'#b1e8ff95');
        band.addColorStop(.8,'#75b8ff48');band.addColorStop(1,'#6eafff00');
    }
    c.save();
    c.lineJoin='round';
    for(const region of envelopes) {
        const {path,x,y,left,right,top,bottom,revealRadius}=region;
        c.save();
        if(progress<1) {
            c.beginPath();c.arc(x,y,revealRadius*progress,0,TAU);c.clip();
        }
        c.globalAlpha*=strength;
        wardBed(c,region);
        if(band) {
            c.fillStyle=band;
            if(path)c.fill(path);
            else {traceRegion(c,region);c.fill();}
        }
        // Clip the edge contact's spreading wave to its receiving ward only.
        // The separate global scan still reaches both zones once per cycle.
        if(!quiet&&ripples.length) {
            c.save();
            if(path)c.clip(path);
            else {traceRegion(c,region);c.clip();}
            for(const ripple of ripples) {
                const {at,progress:p}=ripple;
                if(at.ward!==region)continue;
                const reach=Math.hypot(Math.max(at.x-left,right-at.x),Math.max(at.y-top,bottom-at.y));
                const radius=2+reach*p;
                c.save();c.globalAlpha*=(1-p)**1.3;
                c.beginPath();c.arc(at.x,at.y,radius,0,TAU);
                stroke(c,'#4599ee88',11);stroke(c,'#90defdd4',4.3);stroke(c,'#c5f2ffc6',1.3);
                c.restore();
            }
            c.restore();
        }
        wardEdge(c,region);
        c.restore();
    }
    c.restore();
}

function placeFoundation(c,water) {
    c.lineJoin='round';
    polygon(c,[[-13,-1],[-8,-7],[8,-7],[13,-1],[8,6],[-8,6]]);
    paint(c,water?'#192d466b':'#665b694c');stroke(c,water?'#7097ac66':'#7a718273',1.4);
    c.beginPath();c.moveTo(-7,0);c.lineTo(7,0);
    stroke(c,water?'#7f9ba864':'#ae9c9859',.75);
}

const foundationArt=new Map();
const towerArt=new Map();
let towerGlow,towerBracket,towerCrystal;

// Vacant foundations are plain ground, not a second target or a hint text.
export function drawTowerFoundation(c,tile) {
    const water=isWaterTile(tile);
    if(!foundationArt.has(water))
        foundationArt.set(water,makeGriffinArtwork(-15,-10,15,8,c=>placeFoundation(c,water)));
    if(paintGriffinArtwork(c,foundationArt.get(water),tile.x,tile.y))return;
    c.save();c.translate(tile.x,tile.y);placeFoundation(c,water);c.restore();
}

function paintTowerBase(c,water,active) {
    ellipse(c,1,14,water?24:23,water?9:7);paint(c,water?'#101c38a8':'#10162965');
    if (water) {
        for (const [r,w] of [[24,2],[28,.85]]) {
            ellipse(c,0,13,r,r*.39);stroke(c,r===24?'#79bcd6af':'#54a9cc85',w);
        }
    }
    polygon(c,[[-21,6],[-15,-4],[14,-4],[21,6],[15,15],[-15,15]]);
    paint(c,'#213046');stroke(c,'#152339',2.2);
    polygon(c,[[-21,4],[-15,-5],[15,-5],[21,4],[13,12],[-13,12]]);
    paint(c,active?'#486487':'#495056');stroke(c,active?'#a5ccda':'#999889',1.2);
}

function paintTowerCore(c) {
    polygon(c,[[-12,1],[-10,-27],[-5,-29],[5,-29],[10,-27],[12,1],[6,8],[-6,8]]);
    const metal=c.createLinearGradient(-12,0,12,0);
    metal.addColorStop(0,'#a5c3d1');metal.addColorStop(.31,'#456384');metal.addColorStop(.54,'#253e62');
    metal.addColorStop(.83,'#477fad');metal.addColorStop(1,'#bedcf2');
    paint(c,metal);stroke(c,'#122542',2);
    polygon(c,[[-7,2],[-6,-16],[0,-20],[6,-16],[7,2],[0,4]]);
    paint(c,'#152b51');stroke(c,'#a8b7bf',.8);
    c.beginPath();c.moveTo(0,-14);c.lineTo(0,2);stroke(c,'#72ceff',1.5);
}

function paintTowerGlow(c,z,repair,hit) {
    const glow=c.createRadialGradient(0,-35+z,0,0,-35+z,23+8*repair+10*hit);
    glow.addColorStop(0,'#defcffde');glow.addColorStop(.33,'#44c6ffc1');glow.addColorStop(1,'#2377ff00');
    c.fillStyle=glow;c.fillRect(-33,-70,66,69);
}

function paintTowerBracket(c) {
    polygon(c,[[-13,-26],[-8,-22],[8,-22],[13,-26],[8,-29],[-8,-29]]);
    paint(c,'#5d84a3');stroke(c,'#c9e1e9',1);
}

function paintTowerCrystal(c,z) {
    polygon(c,[[0,-44+z],[8,-35+z],[0,-26+z],[-8,-35+z]]);
    paint(c,'#279cf0');stroke(c,'#c7fcff',1.35);
    polygon(c,[[0,-43+z],[1,-35+z],[0,-27+z],[-4,-36+z]]);
    paint(c,'#c5faff');
}

function towerArtwork(left,top,right,bottom,paintPart) {
    return makeGriffinArtwork(left,top,right,bottom,c=>{
        c.lineJoin='round';c.lineCap='round';paintPart(c);
    });
}

function paintSteadyTower(c,tile,water,z) {
    if(!towerArt.has(water))towerArt.set(water,towerArtwork(-31,-33,31,26,c=>{
        paintTowerBase(c,water,true);paintTowerCore(c);
    }));
    if(towerGlow===undefined)towerGlow=towerArtwork(-25,-60,25,-10,c=>paintTowerGlow(c,0,0,0));
    if(towerBracket===undefined)towerBracket=towerArtwork(-15,-31,15,-20,paintTowerBracket);
    if(towerCrystal===undefined)towerCrystal=towerArtwork(-10,-46,10,-24,c=>paintTowerCrystal(c,0));
    const body=towerArt.get(water);
    if(!body||!towerGlow||!towerBracket||!towerCrystal)return false;
    paintGriffinArtwork(c,body,tile.x,tile.y);
    paintGriffinArtwork(c,towerGlow,tile.x,tile.y+z);
    paintGriffinArtwork(c,towerBracket,tile.x,tile.y);
    paintGriffinArtwork(c,towerCrystal,tile.x,tile.y+z);
    return true;
}

// The towers are installations, not styled soldier counters. The lower tier
// sits on its tile, including the caisson beneath the fixed water tower.
export function drawGateTower(c,tower,index,{closed,now,quiet,hit,repair,spawn}) {
    const tile=tower.tile;
    if (!tile) return;
    const water=isWaterTile(tile);
    const active=closed&&tower.hp>0;
    const z=quiet?0:Math.sin(now/355+index*.72)*2;
    if(active&&!spawn&&!hit&&!repair&&c.globalAlpha===1&&paintSteadyTower(c,tile,water,z))return;
    c.save();c.translate(tile.x,tile.y);
    c.lineJoin='round';c.lineCap='round';
    if(active&&spawn>0) {
        const progress=1-spawn,r=10+19*ease(progress);
        c.save();c.globalAlpha*=Math.min(1,1.45*spawn)*ease(Math.min(1,progress*5));
        ellipse(c,0,10,r,r*.37);paint(c,'#325b9a47');stroke(c,'#8bdcfea9',1.1+2*spawn);
        ellipse(c,0,10,r*.73,r*.30);stroke(c,'#d3f8ffa5',.9);
        c.restore();
    }
    paintTowerBase(c,water,active);
    if (active) {
        paintTowerCore(c);
        paintTowerGlow(c,z,repair,hit);
        paintTowerBracket(c);
        paintTowerCrystal(c,z);
        if (hit>0) {
            c.save();c.globalAlpha*=hit*.78;
            for(let i=0;i<6;i++) {
                const a=(i+.33)*TAU/6, r=14+(1-hit)*17;
                c.beginPath();c.moveTo(Math.cos(a)*r,-14+Math.sin(a)*r);
                c.lineTo(Math.cos(a)*(r+6),-14+Math.sin(a)*(r+6));
                stroke(c,'#d6f5ff',1.65);
            }
            c.restore();
        }
    } else {
        for (const j of [-1,1]) {
            polygon(c,[[j*5+5,7],[j*5-3,7],[j*5-4,-5],[j*5-1,-12],[j*5+3,-8]]);
            paint(c,'#535765');stroke(c,'#a7a4ac',.85);
        }
        c.beginPath();c.moveTo(-9,1);c.lineTo(-3,-2);c.lineTo(0,1);c.lineTo(8,-3);
        stroke(c,'#243244',2);
        c.beginPath();c.moveTo(-9,-17);c.lineTo(-1,-25);c.moveTo(3,-23);c.lineTo(9,-29);
        stroke(c,'#b8afb9',1.45);
        if(hit>0) {
            const p=1-hit;
            c.save();c.globalAlpha*=hit*.85;
            for(let i=0;i<5;i++) {
                const a=(i+.33)*TAU/5,r=8+13*p;
                const x=Math.cos(a)*r, y=-24+Math.sin(a)*r*.6+12*p;
                c.beginPath();c.moveTo(x,y);c.lineTo(x+Math.cos(a)*4,y-6*hit);
                stroke(c,i%2?'#89b7e8':'#d4f7ff',1.5);
            }
            c.restore();
        }
    }
    c.restore();
}
