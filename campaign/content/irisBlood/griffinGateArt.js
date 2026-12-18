// World-space, tool-neutral artwork for the Griffin Gate. All animation
// clocks are supplied by presentation; never consume the match's RNG.
import { BOARD_RULES } from '../../../rules/constants.js';
import { HEX_NEIGHBORS } from '../../../rules/hex.js';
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
export const wardScanCoordinate=({x,y})=>scanX*x+scanY*y;
const wardGradients=new WeakMap();
const WARD_GLOW_REACH=20,WARD_GLOW_DENSITY=2;
const glowLut=new Uint8Array(257*4);
for(let i=0;i<=256;i++){
    const d=i/256*WARD_GLOW_REACH;
    // A bright blue ridge just INSIDE the tessellated perimeter. Its two
    // soft shoulders, instead of a white core, leave no drawn border.
    const inside=ease(Math.min(1,d/5.3));
    const crest=Math.exp(-((d-4.6)**2)/23);
    const bloom=Math.exp(-((d-7.4)**2)/67)*(1-ease(Math.max(0,(d-13)/7)));
    glowLut.set([Math.round(63+65*crest),Math.round(155+67*crest),255,
        Math.round(226*inside*(.66*crest+.27*bloom))],i*4);
}

export function buildGateEnvelope(tiles) {
    if (!tiles.length) return [];
    const contours=buildHexRegionContours(tiles.map(tile=>({q:tile.q,r:tile.r,center:tile})),H);
    return makeGateEnvelopes(contours);
}

// Varo’s regular footprint is the union of the centre and its six
// neighbours, not a single enlarged hex. Keep every outer corner and
// remove all internal seams using the same path builder as the cities.
export function buildVaroWardEnvelope(tile,tileMap) {
    const ring=HEX_NEIGHBORS.map(([dq,dr])=>{
        const q=tile.q+dq,r=tile.r+dr;
        return tileMap.get(q+','+r)??{
            q,r,x:tile.x+Math.sqrt(3)*H*(dq+dr/2),y:tile.y+1.5*H*dr
        };
    });
    return buildGateEnvelope([tile,...ring]);
}

function makeGateEnvelopes(contours) {
    return contours.filter(loop=>loop.length>2).map(loop=>{
        const xs=loop.map(p=>p.x), ys=loop.map(p=>p.y);
        const left=Math.min(...xs),right=Math.max(...xs), top=Math.min(...ys),bottom=Math.max(...ys);
        const x=(left+right)/2, y=(top+bottom)/2;
        let scanMin=Infinity,scanMax=-Infinity;
        for(const p of loop) {
            const scan=wardScanCoordinate(p);
            scanMin=Math.min(scanMin,scan);scanMax=Math.max(scanMax,scan);
        }
        const path=typeof Path2D==='function'?new Path2D():null;
        if(path)pathFrom(path,loop);
        return {loop,x,y,left,right,top,bottom,scanMin,scanMax,path};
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
export function drawGriffinEnergy(c,routes,{quiet,now,start,gain,routeGain}) {
    const ripples=[];
    if(gain<=0)return ripples;
    for(const {tower,contact,index} of routes) {
        if(tower.hp<=0||!tower.tile||!contact)continue;
        const power=routeGain?.(index)??1;
        if(power<=0)continue;
        const float=quiet?0:Math.sin(now/355+index*.72)*2;
        const from={x:tower.tile.x,y:tower.tile.y-35+float},to=contact;
        const length=Math.hypot(to.x-from.x,to.y-from.y);
        const travel=Math.min(730,Math.max(330,length*1.95));
        const lift=Math.min(26,length*.16);
        const control={x:(from.x+to.x)/2,y:(from.y+to.y)/2-lift};
        c.save();c.globalAlpha*=gain*power*(quiet?.65:1);c.lineCap='round';c.lineJoin='round';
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
        bed.addColorStop(0,'#43a4dc1b');bed.addColorStop(.62,'#92d8fa0c');bed.addColorStop(1,'#4088b91a');
        gradientByContext.set(c,bed);
    }
    c.fillStyle=bed;
    if(region.path)c.fill(region.path);
    else {traceRegion(c,region);c.fill();}
}

function makeWardGlow(region) {
    const {left,right,top,bottom,loop,path}=region;
    const ox=Math.floor(left),oy=Math.floor(top),scale=WARD_GLOW_DENSITY;
    const w=(Math.ceil(right)-ox)*scale,h=(Math.ceil(bottom)-oy)*scale;
    if(!(w>0&&h>0))return null;
    let surface;
    if(typeof OffscreenCanvas==='function')surface=new OffscreenCanvas(w,h);
    else if(typeof document!=='undefined') {
        surface=document.createElement('canvas');surface.width=w;surface.height=h;
    }
    const c=surface?.getContext('2d');
    if(!c)return null;
    // Bake a distance field only in a narrow box around each real hex edge.
    // Nearest-edge falloff means concave corners never stack/double-brighten.
    const radius=WARD_GLOW_REACH*scale,cutoff=radius*radius;
    const distances=new Float32Array(w*h);
    for(let i=0;i<loop.length;i++){
        const a=loop[i],b=loop[(i+1)%loop.length],ax=(a.x-ox)*scale,ay=(a.y-oy)*scale;
        const bx=(b.x-ox)*scale,by=(b.y-oy)*scale,dx=bx-ax,dy=by-ay,denom=dx*dx+dy*dy;
        const x0=Math.max(0,Math.floor(Math.min(ax,bx)-radius)),x1=Math.min(w,Math.ceil(Math.max(ax,bx)+radius));
        const y0=Math.max(0,Math.floor(Math.min(ay,by)-radius)),y1=Math.min(h,Math.ceil(Math.max(ay,by)+radius));
        for(let y=y0;y<y1;y++){
            const py=y+.5-ay,row=y*w;
            for(let x=x0;x<x1;x++){
                const px=x+.5-ax,t=Math.min(1,Math.max(0,(px*dx+py*dy)/denom));
                const rx=px-t*dx,ry=py-t*dy,d2=rx*rx+ry*ry;
                if(d2>=cutoff)continue;
                const at=row+x,weight=cutoff-d2;
                if(weight>distances[at])distances[at]=weight;
            }
        }
    }
    const image=c.createImageData(w,h),rgba=image.data;
    for(let i=0;i<distances.length;i++){
        if(!distances[i])continue;
        const index=4*Math.round(256*Math.sqrt(cutoff-distances[i])/radius),pixel=i*4;
        rgba[pixel]=glowLut[index];rgba[pixel+1]=glowLut[index+1];rgba[pixel+2]=glowLut[index+2];rgba[pixel+3]=glowLut[index+3];
    }
    c.putImageData(image,0,0);
    // Keep refraction on the shielded side. No outline or glow bleeding onto
    // the neighbours; the body glass remains its own much lighter layer.
    c.setTransform(scale,0,0,scale,-ox*scale,-oy*scale);
    c.globalCompositeOperation='destination-in';c.fillStyle='#fff';
    if(path)c.fill(path);else {traceRegion(c,region);c.fill();}
    return {bitmap:surface.transferToImageBitmap?.()??surface,x:ox,y:oy,width:w/scale,height:h/scale};
}

// Clip only the tiny padded bounds of the current ward, rather than asking
// Skia to rasterize a diagonal region many times the size of the board.
function clipWardFront(c,{left,right,top,bottom},front) {
    const pad=5;
    const corners=[[left-pad,top-pad],[right+pad,top-pad],[right+pad,bottom+pad],[left-pad,bottom+pad]];
    let [ax,ay]=corners[3],ad=scanX*ax+scanY*ay-front;
    c.beginPath();
    let started=false;
    const point=(x,y)=>{if(started)c.lineTo(x,y);else{c.moveTo(x,y);started=true;}};
    for(const [bx,by] of corners){
        const bd=scanX*bx+scanY*by-front;
        if((ad<=0)!==(bd<=0)){
            const t=ad/(ad-bd);
            point(ax+(bx-ax)*t,ay+(by-ay)*t);
        }
        if(bd<=0)point(bx,by);
        ax=bx;ay=by;ad=bd;
    }
    c.closePath();c.clip();
}
const stillWardArt=new WeakMap();
function getWardLayers(region) {
    if(stillWardArt.has(region))return stillWardArt.get(region);
    const {left,right,top,bottom}=region;
    // Both surfaces are compact immutable bitmaps, shared across frames and zoom.
    const raster=paint=>makeGriffinArtwork(left-4,top-4,right+4,bottom+4,c=>{
        c.lineJoin='round';paint(c,region);
    });
    const layers={bed:raster(wardBed),glow:makeWardGlow(region)};
    stillWardArt.set(region,layers);
    return layers;
}

export function paintWardGlow(c,region) {
    return paintGriffinArtwork(c,getWardLayers(region).glow);
}

// During the first scan, varying clipped paths can force a full-viewport
// GPU raster flush for each new shape. Raster the changing region locally;
// the board then receives a single, stable-size image at its ordinary layer.
const formingWardBuffers=new WeakMap();
function paintFormingWard(c,regions,strength,formation,presentation) {
    if (typeof OffscreenCanvas!=='function')return false;
    let tile=formingWardBuffers.get(regions);
    if(!tile){
        const x=Math.floor(Math.min(...regions.map(r=>r.left))-5), y=Math.floor(Math.min(...regions.map(r=>r.top))-5);
        const w=Math.ceil(Math.max(...regions.map(r=>r.right))+5)-x, h=Math.ceil(Math.max(...regions.map(r=>r.bottom))+5)-y;
        if(!(w>0&&h>0&&w*h<420000))return false;
        const density=2;
        const surface=new OffscreenCanvas(w*density,h*density), brush=surface.getContext('2d',{willReadFrequently:true});
        if(!brush)return false;
        tile={x,y,w,h,surface,brush,density};formingWardBuffers.set(regions,tile);
    }
    const {x,y,w,h,surface,brush,density}=tile;
    brush.resetTransform();brush.clearRect(0,0,surface.width,surface.height);
    brush.setTransform(density,0,0,density,-x*density,-y*density);
    drawShieldFootprintDirect(brush,regions,strength,formation,presentation);
    c.drawImage(surface,x,y,w,h);
    return true;
}
export function drawShieldFootprint(c,envelopes,strength,formation,presentation) {
    if(!strength||!envelopes.length)return;
    if(formation>=.08&&formation<1&&!presentation.quiet && paintFormingWard(c,envelopes,strength,formation,presentation))return;
    drawShieldFootprintDirect(c,envelopes,strength,formation,presentation);
}
// A translucent shared ward surface above pawns, below flags and typography.
// One broad low-level scan is synchronized across the exact protected areas.
function drawShieldFootprintDirect(c,envelopes,strength,formation,{quiet,now,start,closed,ripples=[]}) {
    if (!strength||!envelopes.length) return;
    const nx=scanX,ny=scanY,soft=65;
    const elapsed=Math.max(0,now-start);
    const time=elapsed%3600;
    let band=null, front=null, bandAlpha=1;
    if(closed&&!quiet&&(formation<1||now>=start&&time<1640)) {
        let lower=Infinity,upper=-Infinity;
        for(const {scanMin,scanMax} of envelopes) {
            lower=Math.min(lower,scanMin);upper=Math.max(upper,scanMax);
        }
        // The reveal mask and the luminous first scan use the SAME moving
        // plane. Only the section already swept can acquire its ward edge.
        if(formation<1) {
            front=lower+(upper-lower+6)*formation;
            bandAlpha=1-ease(frac(formation,.84,.16));
        }
        const center=front===null?lower-soft+(upper-lower+2*soft)*ease(time/1640):front-soft*.36;
        band=c.createLinearGradient(nx*(center-soft),ny*(center-soft),nx*(center+soft),ny*(center+soft));
        band.addColorStop(0,'#6eafff00');band.addColorStop(.32,'#75b8ff11');
        band.addColorStop(.57,'#86d8ff31');band.addColorStop(.69,'#b1e8ff4c');
        band.addColorStop(.8,'#75b8ff24');band.addColorStop(1,'#6eafff00');
    }
    c.save();
    c.lineJoin='round';
    for(const region of envelopes) {
        const {path,left,right,top,bottom,scanMin,scanMax}=region;
        if(front!==null&&front<=scanMin)continue;
        c.save();
        if(front!==null&&front<scanMax+4) {
            // Clip all paint in scan space; stroke the true outline, not the
            // clipped polygon (otherwise the scan would acquire a fake wall).
            if(formation<.08) {
                // The first few pixels have a visibly sharp native edge;
                // preserve its original antialiasing before the wide sweep.
                const reach=Math.max(Math.abs(left),Math.abs(right),Math.abs(top),Math.abs(bottom))*2+16;
                const point=(p,t)=>[nx*p-ny*t,ny*p+nx*t];
                polygon(c,[point(front,-reach),point(front,reach),point(front-reach*2,reach),point(front-reach*2,-reach)]);
                c.clip();
            } else clipWardFront(c,region,front);
        }
        c.globalAlpha*=strength;
        const art=getWardLayers(region);
        if(!paintGriffinArtwork(c,art?.bed))wardBed(c,region);
        if(band&&bandAlpha>0) {
            c.save();c.globalAlpha*=bandAlpha;c.fillStyle=band;
            if(path)c.fill(path);
            else {traceRegion(c,region);c.fill();}
            c.restore();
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
                stroke(c,'#4599ee4a',7);stroke(c,'#90defd83',2.6);stroke(c,'#c5f2ff8f',.85);
                c.restore();
            }
            c.restore();
        }
        paintGriffinArtwork(c,art.glow);
        c.restore();
    }
    c.restore();
}

function placeFoundation(c,water) {
    c.lineJoin='round';
    ellipse(c,0,8,18,5);paint(c,'#10192769');
    polygon(c,[[-17,0],[-11,-7],[11,-7],[17,0],[12,9],[-12,9]]);
    paint(c,water?'#263d56':'#444555');stroke(c,water?'#7b9fb2':'#949097',1.35);
    polygon(c,[[-11,0],[-7,-4],[7,-4],[11,0],[7,4],[-7,4]]);
    paint(c,'#222d43');stroke(c,water?'#527e9a':'#6d6e82',.9);
    for(const x of [-12,12]) {
        c.fillStyle=water?'#94b8c8':'#a5a2ae';c.fillRect(x-1,.2,2.3,1.5);
    }
}

const foundationArt=new Map();
const towerArt=new Map();
let towerGlow,towerBracket,towerCrystal;

// Vacant foundations are plain ground, not a second target or a hint text.
export function drawTowerFoundation(c,tile) {
    const water=isWaterTile(tile);
    if(!foundationArt.has(water))
        foundationArt.set(water,makeGriffinArtwork(-20,-10,20,14,c=>placeFoundation(c,water)));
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

export function drawTowerCollapse(c,tile,index,progress,quiet,built=1) {
    if(progress>=1)return;
    const drop=ease(progress), left=1-drop;
    c.save();c.translate(tile.x,tile.y);c.lineJoin='round';c.lineCap='round';
    // Keep the footer on the hex. The masking line shears through the
    // crystal first, then the bracket and housing; they never sink as one.
    const cut=Math.max(quiet?-47:-47+56*drop,13-75*ease(built));
    c.save();c.beginPath();c.rect(-34,cut,68,17-cut);c.clip();
    c.globalAlpha*=quiet?left:Math.min(1,3*left);
    paintTowerCore(c);paintTowerBracket(c);
    if(quiet||progress<.27) {
        const dim=quiet?1:1-ease(progress/.27);
        c.save();c.globalAlpha*=dim;
        paintTowerGlow(c,0,0,0);paintTowerCrystal(c,0);c.restore();
    }
    c.restore();
    if(!quiet&&built>.35) {
        // Structural plates and luminous splinters fall lower than their
        // respective fracture points, limited to the pad and its shoulder.
        for(let k=0;k<13;k++) {
            const p=(progress-k*.025)/(1-k*.025);
            if(p<=0||p>=1)continue;
            const sign=(k+index)%2?1:-1, crystal=k<4;
            const x=sign*((k%4)*2.7+p*(10+k%5*3.4));
            const y=-36+3*k-13*p+44*p*p;
            const size=crystal?3.2:2.3+k%4*.63;
            c.save();c.translate(x,y);c.rotate(sign*(.85+3.2*p));
            c.globalAlpha*=(1-ease(p))*(crystal?1:.84);
            polygon(c,[[-size,-1],[0,-size],[size,1],[0,size*.78]]);
            paint(c,crystal?'#92adff':'#656983');
            stroke(c,crystal?'#ebf8ff':'#aca9b7',.85);
            c.restore();
        }
        const dust=frac(progress,.25,.75), radius=7+dust*24;
        if(dust>0&&dust<1) {
            c.save();c.globalAlpha*=.47*Math.sin(Math.PI*dust);
            ellipse(c,0,7,radius,radius*.29);stroke(c,'#9294a5aa',1.8);
            ellipse(c,0,11,radius*.76,radius*.2);stroke(c,'#b5b7c091',1);
            c.restore();
        }
    }
    c.restore();
}

// The native installation sprite is clipped from its base upward when cast.
// A fixed footing beneath it makes it obvious that no movement hex opens.
export function drawGateTower(c,tower,index,{closed,now,quiet,hit=0,repair=0,spawn=0,build=1}) {
    const tile=tower.tile;
    if (!tile) return;
    const water=isWaterTile(tile);
    const active=closed&&tower.hp>0;
    if(!active) {drawTowerFoundation(c,tile);return;}
    if(build<=0)return;
    const z=quiet||build<1?0:Math.sin(now/355+index*.72)*2;
    if(build>=1&&!spawn&&!hit&&!repair&&c.globalAlpha===1&&paintSteadyTower(c,tile,water,z))return;
    c.save();c.translate(tile.x,tile.y);
    c.lineJoin='round';c.lineCap='round';
    if(active&&spawn>0) {
        const progress=1-spawn,r=10+19*ease(progress);
        c.save();c.globalAlpha*=Math.min(1,1.45*spawn)*ease(Math.min(1,progress*5));
        ellipse(c,0,10,r,r*.37);paint(c,'#325b9a47');stroke(c,'#8bdcfea9',1.1+2*spawn);
        ellipse(c,0,10,r*.73,r*.30);stroke(c,'#d3f8ffa5',.9);
        c.restore();
    }
    const rising=build<1, edge=13-75*ease(build);
    if(rising) {
        c.save();
        if(quiet)c.globalAlpha*=build;
        else {c.beginPath();c.rect(-38,edge,76,32-edge);c.clip();}
    }
    // Clip the original cached layers as a single tower during the reveal.
    // Hits and repairs vary the glow radius and still use the live vector art.
    if(hit>0 || repair>0 || !paintSteadyTower(c,{x:0,y:0},water,z)) {
        paintTowerBase(c,water,active);
        paintTowerCore(c);
        paintTowerGlow(c,z,repair,hit);
        paintTowerBracket(c);
        paintTowerCrystal(c,z);
    }
    if (hit>0) {
        c.save();c.globalAlpha*=hit*.78;
        for(let i=0;i<6;i++) {
            const a=(i+.33)*TAU/6, r=14+(1-hit)*17;
            c.beginPath();c.moveTo(Math.cos(a)*r,-14+Math.sin(a)*r);
            c.lineTo(Math.cos(a)*(r+6),-14+Math.sin(a)*r);
            stroke(c,'#d6f5ff',1.65);
        }
        c.restore();
    }
    if(rising) {
        c.restore();
        if(!quiet&&edge>-48) {
            c.globalAlpha*=Math.sin(Math.PI*build)**.6;
            const w=9+9*(1-build);
            c.beginPath();c.moveTo(-w,edge);c.lineTo(w,edge);
            stroke(c,'#6678fd5e',8);stroke(c,'#b4b8ff',3.4);stroke(c,'#f1f9ff',1.05);
        }
    }
    c.restore();
}
