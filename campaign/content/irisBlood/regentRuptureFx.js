import { BOARD_RULES } from '../../../rules/constants.js';
import { hexDistance } from '../../../rules/hex.js';
import { palaceRegion } from './palaceFloor.js';
import { polygon, clamp } from './royalFx.js';

export const REGENT_RING_MS=500;
const H=BOARD_RULES.hexSize;
const tau=Math.PI*2;
const hash=i=>{const r=Math.sin(i*84.31+19.83)*41526.73;return r-Math.floor(r);};
const fade=(t,a,b)=>1-clamp((t-a)/(b-a));
const colors={
    ink:'#2d2036', mica:'#a18eab', marble:'#a895a0',
    ash:'#625775', sheen:'#c093e7', dust:'#a88cb5'
};

function wallFlakes(walls) {
    return walls.flatMap(({a,b},j)=>{
        const x=(a.x+b.x)/2,y=(a.y+b.y)/2, len=Math.hypot(a.x-b.x,a.y-b.y)||1;
        const dx=(a.x-b.x)/len,dy=(a.y-b.y)/len;
        return Array.from({length:4},(_,i)=>{
            const k=j*4+i, sign=i%2?1:-1, along=(hash(k+6)-.5)*H*.78;
            return {x:x+along*dy,y:y-along*dx,dx:dx*sign*(22+53*hash(k+16)),
                dy:dy*sign*(18+40*hash(k+77)),height:12+24*hash(k+111),turn:(hash(k+133)-.5)*8,
                size:2.5+hash(k+25)*4.2,color:[colors.marble,colors.ash,colors.mica,colors.ink][i]};
        });
    });
}

// 8 × 4, lossless transparent atlas baked by tools/renderRegentFlames.mjs.
let flames;
export function preloadRegentFlames() {
    if(flames || typeof Image==='undefined')return;
    flames=new Image();
    flames.src='./img/campaign/iris-blood/regent-flames.webp';
    flames.decode().catch(()=>{}); // The pressure flash still works if art is unavailable.
}

export function planRegentRupture(source,area,walls,major) {
    const affected=new Set(area);
    const rings=[];
    const slot=i=>rings[i] ||= {marks:[],tiles:[],edges:[],flakes:[]};
    for(const tile of area) {
        const ring=slot(major?hexDistance(source,tile):0);
        ring.tiles.push(tile);
        ring.marks.push({tile,seed:tile.q*31+tile.r*97});
    }
    for(const wall of walls) {
        const index=Math.min(
            affected.has(wall.a) ? hexDistance(source,wall.a) : Infinity,
            affected.has(wall.b) ? hexDistance(source,wall.b) : Infinity);
        if(Number.isFinite(index))slot(index).edges.push(wall);
    }
    if(major) {
        // The light travels along the hex edges just *before* the hit. The
        // blast, destroyed walls and HP update all keep the same ring clock.
        const keys=new Set(area.map(t=>t.q+','+t.r));
        for(const ring of rings)if(ring) {
            ring.flakes=wallFlakes(ring.edges);
            for(const m of ring.marks) {
                const {x,y,q,r}=m.tile;
                const arc=(Math.atan2(y-source.y,x-source.x)+Math.PI)/tau;
                m.lead=188-arc*117;
                m.wind=(x-source.x)/(Math.hypot(x-source.x,y-source.y)||1);
                // Near the north edge, compress the plume rather than cutting
                // its entire crown off against the neighbouring district.
                const room=keys.has(q+','+(r-1)) && keys.has((q+1)+','+(r-1));
                m.height=H*(room ? (m.tile===source?3.6:2.14+.85*hash(m.seed)) : 1.18);
            }
        }
    }
    return {source,rings,major,mask:major?palaceRegion(area):null,lastMechanical:rings.length-1};
}

function drawFaults(c,walls,t,quiet) {
    if(!walls.length || t<-125 || t>125) return;
    const a=t<0 ? clamp((t+125)/95)*.76 : fade(t,0,125);
    c.save();c.globalAlpha*=a*(quiet?.48:1);c.lineCap='round';
    for(let n=0;n<walls.length;n++){
        const {a,b}=walls[n],x=(a.x+b.x)/2,y=(a.y+b.y)/2,
            vx=(b.y-a.y)/Math.sqrt(3),vy=(a.x-b.x)/Math.sqrt(3);
        c.beginPath();c.moveTo(x-vx*.46,y-vy*.46);
        for(let j=1;j<=5;j++) {
            const p=j/5-.5, k=(j===5?0:Math.sin(j*2.77+n)*4.8)/H;
            c.lineTo(x+p*vx+k*vy,y+p*vy-k*vx);
        }
        c.strokeStyle=colors.ink;c.lineWidth=4;c.stroke();
        c.strokeStyle=colors.sheen;c.lineWidth=1.2;c.stroke();
    }
    c.restore();
}

function drawDebris(c,marks,t,quiet) {
    if(t<0 || t>480) return;
    const p=clamp(t/470), a=fade(t,90,470);
    c.save();
    for(let i=0;i<marks.length;i++){
        if(quiet && i%4!==0)continue;
        const m=marks[i], d=1-(1-p)**2;
        const x=m.x+(quiet?0:m.dx*d),y=m.y+(quiet?0:m.dy*d-Math.sin(Math.PI*p)*m.height);
        if(!quiet && i%4===0){
            c.save();c.globalAlpha*=a*.25;c.fillStyle=colors.dust;
            c.beginPath();c.ellipse(x+8*Math.sin(i),y+4,6+18*p,3+8*p,0,0,tau);c.fill();c.restore();
        }
        c.save();c.globalAlpha*=a;c.translate(x,y);
        if(!quiet)c.rotate(m.turn*p+i);
        const w=m.size*(1-.48*p);
        c.beginPath();c.moveTo(-w,-w*.27);c.lineTo(-w*.15,-w*.82);
        c.lineTo(w,-w*.28);c.lineTo(w*.66,w*.7);c.lineTo(-w*.53,w*.55);c.closePath();
        c.fillStyle=m.color;c.fill();c.restore();
    }
    c.restore();
}

function drawSpire(c,x,y,h,w,lean,quiet) {
    const tip=x+lean;
    c.beginPath();c.moveTo(x-w,y+4);c.lineTo(x-w*.40,y-h*.53);
    c.lineTo(tip,y-h);c.lineTo(x+w*.50,y-h*.40);c.lineTo(x+w,y+3);c.closePath();
    c.fillStyle='#2b103f';c.fill();
    c.beginPath();c.moveTo(tip,y-h);c.lineTo(x+w*.50,y-h*.40);
    c.lineTo(x+w,y+3);c.lineTo(x+w*.10,y-3);c.closePath();
    c.fillStyle='#7b399d';c.fill();
    c.beginPath();c.moveTo(tip,y-h);c.lineTo(x+w*.13,y-h*.31);c.lineTo(x+w*.10,y-3);
    c.lineWidth=quiet?1:1.6;c.strokeStyle='#d9a7ff';c.stroke();
}

// Ordinary turns keep their original restrained, simultaneous pillar splash.
function drawPillarSplash(c,ring,t,quiet) {
    if(!ring || t<-146 || t>410)return;
    const rise=quiet?.53:clamp((t+22)/76)*fade(t,140,380);
    c.save();
    c.globalAlpha*=t<0?clamp((t+146)/146)*.26:fade(t,quiet?145:92,quiet?380:410);
    for(const {tile:{x,y},seed} of ring.marks) {
        polygon(c,x,y,H*.93);
        c.fillStyle='#7e3caa63';c.fill();
        c.strokeStyle='#b081cd92';c.lineWidth=1.2;c.stroke();
        if(t<0)continue;
        const r=hash(seed+17),main=(29+r*22)*rise,w=9+r*4;
        drawSpire(c,x,y+3,main,w,(r-.5)*9,quiet);
        if(!quiet){
            drawSpire(c,x-14,y+6,main*.56,w*.65,-5,false);
            drawSpire(c,x+13,y+9,main*.67,w*.68,3,false);
        }
    }
    c.restore();
}

function igniteFloor(c,mark,t,quiet) {
    const {tile:{x,y},lead}=mark;
    const start=quiet?130:lead;
    if(t < -start || t>610)return;
    const glow=clamp((t+start)/65)*fade(t,124,565);
    c.save();
    c.globalAlpha*=glow*(quiet?.67:1);
    polygon(c,x,y,H*.965);
    const iris=c.createRadialGradient(x,y,0,x,y,H);
    iris.addColorStop(0,t<0?'#310c50ac':'#c96eff');
    iris.addColorStop(.58,'#3a015ef5');
    iris.addColorStop(.89,'#9323eb');
    iris.addColorStop(1,'#eed0ff');
    c.fillStyle=iris;c.fill();
    c.lineJoin='round';c.strokeStyle='#b55aff85';c.lineWidth=5;c.stroke();
    c.strokeStyle='#f6d6ff';c.lineWidth=1.6;c.stroke();
    if(!quiet && t<0){
        // A pool of pressure pulls in from the rim, then opens on contact.
        const p=clamp((t+start)/start);
        polygon(c,x,y,H*(.95-.45*p));
        c.globalAlpha*=p;c.fillStyle='#8221df80';c.fill();
        c.lineWidth=1;c.stroke();
    }
    c.restore();
}

function erupt(c,mark,t,quiet) {
    if(t<0 || t>650)return;
    const {tile:{x,y},height,wind,seed}=mark;
    const flash=quiet?0:fade(t,18,142);
    const ember=fade(t,183,610);
    const a=hash(seed+74);
    const h=quiet?H*.96:height*(.23+.77*(1-(1-clamp(t/(86+32*a)))**3))*fade(t,193,680);
    c.save();
    c.translate(x,y+H*.42);
    c.globalAlpha*=ember*(quiet?.65:1);
    const bloom=c.createRadialGradient(0,-h*.31,0,0,-h*.31,H*1.5);
    bloom.addColorStop(0,'#ebc3ff');bloom.addColorStop(.47,'#931dffc0');bloom.addColorStop(1,'#7406ed00');
    c.fillStyle=bloom;c.fillRect(-H*1.5,-h*.31-H*1.5,H*3,H*3);
    c.save();
    const frame=quiet?4:(Math.floor(t/25)+Math.floor(a*32))%32;
    const width=H*(1.66+.36*hash(seed+115)+.35*flash);
    const mirror=hash(seed+55)>.5?1:-1;
    c.transform(mirror,0,quiet?0:-wind*.12,1,0,0);
    if(flames?.naturalWidth)c.drawImage(flames,(frame%8)*76,Math.floor(frame/8)*112,76,112,-width*.5,-h*.94,width,h);
    c.restore();
    if(!quiet && flash>0){
        c.save();
        c.globalAlpha*=flash;
        c.scale(1,.33);
        const foot=c.createRadialGradient(0,0,0,0,0,34);
        foot.addColorStop(0,'#fff8ff');foot.addColorStop(.36,'#e098ff');foot.addColorStop(1,'#b800ff00');
        c.fillStyle=foot;c.fillRect(-34,-34,68,68);
        c.restore();
    }
    if(!quiet){
        // Flecks rise through the flame front, outlive the black core, and
        // fall away. They stay in this clipped pass, not the global emitter.
        for(let n=0;n<7;n++){
            const id=seed+n*7;
            const p=clamp((t-hash(id+10)*126)/(266+hash(id+3)*260));
            if(p<=0 || p>=1)continue;
            const dx=(hash(id+2)-.5)*H, drift=dx*.92+wind*12;
            const dy=height*(.48+hash(id+1)*.66);
            const sx=dx+drift*p,sy=-dy*(1-(1-p)**2)+p*p*14;
            const r=.78+hash(id+5)*1.12;
            c.fillStyle=n%3?'#f2d0ff':'#b768ff';
            c.beginPath();c.moveTo(sx,sy-r);
            c.lineTo(sx+r,sy);c.lineTo(sx-drift*.09,sy+r*(1+5*(1-p)));
            c.lineTo(sx-r,sy);c.fill();
        }
    }
    c.restore();
}

export function drawRegentRupture(c,cast,t,quiet) {
    if(!cast)return;
    if(!cast.major) {drawPillarSplash(c,cast.rings[0],t,quiet);return;}
    const current=Math.floor(t/REGENT_RING_MS);
    c.save();
    // Clip the *whole* burst, including the upward plumes and wall rubble,
    // to the same district that takes damage. No echo on uninvolved tiles.
    c.clip(cast.mask,'evenodd');
    const first=Math.max(0,current-1),last=Math.min(cast.lastMechanical,current+1);
    for(let i=first;i<=last;i++) {
        const ring=cast.rings[i],age=t-i*REGENT_RING_MS;
        if(!ring)continue;
        for(const mark of ring.marks)igniteFloor(c,mark,age,quiet);
        drawFaults(c,ring.edges,age,quiet);
    }
    for(let i=first;i<=last;i++) {
        const ring=cast.rings[i],age=t-i*REGENT_RING_MS;
        if(!ring || age<0)continue;
        for(const mark of ring.marks)erupt(c,mark,age,quiet);
        drawDebris(c,ring.flakes,age,quiet);
    }
    c.restore();
}
