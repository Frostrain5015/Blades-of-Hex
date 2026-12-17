import { emit } from './eventBus.js';

/** View-only combat beats. Never advance or stall rules, AI, or the board clock here. */
export const COMMANDER_WINDUP_MS = 244;
export const COMMANDER_CONTACT_HOLD_MS = 53;
const marks = [];
const palettes = {
    smite: { gold: '255,197,62', core: '255,248,198', edge: '255,146,36' },
    pursuit: { gold: '255,171,81', core: '255,237,190', edge: '255,112,58' },
    qixue: { gold: '223,49,75', core: '255,170,154', edge: '198,31,66' }
};
const cap = x => Math.max(0, Math.min(1, x));
const slow = x => 1 - (1 - cap(x)) ** 3;
const fade = (a, b, v) => 1 - cap((v - a) / (b - a));
const hash = n => { const v = Math.sin(n * 25.13 + 41.7) * 54974.157; return v - Math.floor(v); };
const col = (v, a) => 'rgba(' + v + ',' + cap(a) + ')';
const yBase = -2;
const MAX_BEATS = 12;
let mask;

function add(kind, phase, spec) {
    const at = Number.isFinite(spec.at) ? spec.at : performance.now();
    if (!palettes[kind] || !Number.isFinite(spec.fromX + spec.fromY + spec.x + spec.y)) return;
    const duration = phase === 'windup' ? COMMANDER_WINDUP_MS + 32
        : kind === 'smite' ? 355 : kind === 'pursuit' ? 330 : COMMANDER_CONTACT_HOLD_MS;
    const mark = { ...spec, kind, phase, at, duration, impactAt: phase === 'contact' ? at : at + COMMANDER_WINDUP_MS };
    marks.push(mark);
    if (marks.length > MAX_BEATS) marks.shift();
    emit('fx:commanderImpact', { kind, phase, at, impactAt: mark.impactAt,
        sourceId: mark.sourceId, targetId: mark.targetId, q: mark.q, r: mark.r });
    return mark;
}

export const presentCommanderWindup = (kind, spec) => add(kind,'windup',spec);
export const presentCommanderContact = (kind, spec) => add(kind,'contact',spec);
export function clearCommanderImpact() { marks.length = 0; }

function posePower(t) {
    if (t <= 0 || t >= COMMANDER_WINDUP_MS) return 0;
    return slow(t / 62) * fade(167, COMMANDER_WINDUP_MS, t);
}

export function getCommanderBadgeScale(unitId, now, still) {
    if (still || unitId == null) return null;
    for (let i = marks.length - 1; i >= 0; i--) {
        const m = marks[i], elapsed = now - m.at;
        if (elapsed < 0 || elapsed > m.duration) continue;
        if (m.phase === 'windup' && m.sourceId === unitId) {
            const p = posePower(elapsed);
            const recoil = Math.sin((elapsed / COMMANDER_WINDUP_MS) * Math.PI);
            return { x: 1 + .085 * p, y: 1 - .105 * p, rise: -.7 * recoil };
        }
        if (m.phase === 'contact' && m.targetId === unitId && elapsed <= COMMANDER_CONTACT_HOLD_MS) {
            const p = fade(25, COMMANDER_CONTACT_HOLD_MS, elapsed);
            return { x: 1.055 + (1 - p) * -.055, y: 1 - .076 * p, rise: 0 };
        }
    }
    return null;
}

function disk(ctx, x, y, r) { ctx.beginPath(); ctx.arc(x,y,r,0,Math.PI*2); ctx.fill(); }
function halo(ctx,x,y,r,color,alpha) {
    const grad=ctx.createRadialGradient(x,y,0,x,y,r);
    grad.addColorStop(0,col(color,alpha)); grad.addColorStop(.24,col(color,alpha*.53));
    grad.addColorStop(.63,col(color,alpha*.11)); grad.addColorStop(1,col(color,0));
    ctx.fillStyle=grad; disk(ctx,x,y,r);
}
function arc(ctx,x,y,r,angle,width,color,squash=.60,length=1.62) {
    ctx.beginPath(); ctx.ellipse(x,y,r,r*squash,0,angle,angle+length);
    ctx.strokeStyle=color; ctx.lineWidth=width; ctx.stroke();
}
function pointPath(ctx, pts, end=pts.length-1, tail=0) {
    const [x,y]=pts[tail]; ctx.beginPath();ctx.moveTo(x,y);
    for(let j=tail+1;j<=end;j++) ctx.lineTo(pts[j][0],pts[j][1]);
}
function focus(ctx, marks, now, still) {
    if (!marks.length) return;
    const canvas = ctx.canvas, mat = ctx.getTransform();
    const w = Math.ceil(canvas.width * .42), h = Math.ceil(canvas.height * .42);
    if (!mask) mask = canvas.ownerDocument?.createElement('canvas') || new OffscreenCanvas(w,h);
    if (mask.width !== w || mask.height !== h) { mask.width=w; mask.height=h; }
    const layer = mask.getContext('2d');
    layer.setTransform(1,0,0,1,0,0);layer.clearRect(0,0,w,h);
    const greatest = Math.max(...marks.map(m => {
        const t = now-m.at;
        return cap(t/42)*fade(166,m.duration,t);
    }));
    layer.fillStyle='rgba(13,8,20,'+(still?.19:.38)*greatest+')';
    layer.fillRect(0,0,w,h); layer.globalCompositeOperation='destination-out';
    layer.setTransform(mat.a*.42,mat.b*.42,mat.c*.42,mat.d*.42,mat.e*.42,mat.f*.42);
    for(const m of marks) for(const [x,y,r] of [[m.fromX,m.fromY,63],[m.x,m.y,52]]) {
        const grad=layer.createRadialGradient(x,y-7,r*.37,x,y-7,r);
        grad.addColorStop(0,'#fff');grad.addColorStop(.23,'#fff');grad.addColorStop(1,'#ffffff00');
        layer.fillStyle=grad;disk(layer,x,y-7,r);
    }
    layer.globalCompositeOperation='source-over';
    ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.drawImage(mask,0,0,canvas.width,canvas.height);ctx.restore();
}
function drawWindup(ctx,m,t,still) {
    const rgb=palettes[m.kind], p = cap(t/COMMANDER_WINDUP_MS);
    const power = cap(t/43)*fade(177,m.duration,t), x=m.fromX, y=m.fromY+3;
    if(power<=0)return;
    const angle=Math.atan2(m.y-m.fromY,m.x-m.fromX);
    ctx.globalCompositeOperation='screen';ctx.lineCap='round';
    halo(ctx,x,y-8,45+14*slow(p),rgb.gold,power*.45);
    let turn = (still?0:p*5.9)+angle;
    for(let i=0;i<3;i++){
        const r=24+(1-p)*(i*7+5), offset=turn+i*2.09;
        arc(ctx,x,y,r,offset,.8+i*.4,col(rgb.gold,power*.58));
        arc(ctx,x,y,r,offset+.48,1.5,col(rgb.core,power*.65),.60,.35);
    }
    if(!still) for(let i=0;i<20;i++){
        const w=hash(i+4), a=hash(i+17)*6.283+turn*.3, r=(48+w*26)*(1-slow(p)*.77);
        const vx=Math.cos(a),vy=Math.sin(a),dy=vy*r*.63;
        ctx.beginPath();ctx.moveTo(x+vx*r,y+dy);
        ctx.lineTo(x+vx*(r+9+w*6), y+dy+vy*7);
        ctx.lineWidth=.7+w*.9;ctx.strokeStyle=col(rgb.gold,power*(.21+w*.68));ctx.stroke();
    }
    const q=cap((t-108)/78)*fade(173,m.duration,t);
    if(q>0){
        const k=15+slow(q)*17, sx=x+Math.cos(angle)*k,sy=y+Math.sin(angle)*k;
        halo(ctx,sx,sy,17,rgb.core,q*.30);
        arc(ctx,x,y,31,angle-1.05,2.7,col(rgb.core,q*.86),.66,.71);
    }
}
function blast(ctx,m,t,rgb,still) {
    const x=m.x,y=m.y+yBase,p=cap(t/270), a=fade(22,270,t);
    if(a<=0) return;
    halo(ctx,x,y,62,rgb.gold,a*(1-p)*.62);
    arc(ctx,x,y,13+42*slow(p),0,3*fade(20,200,t)+.7,col(rgb.gold,a*.63),.57,Math.PI*2);
    if(still)return;
    for(let i=0;i<24;i++){
        const angle=hash(i+73)*Math.PI*2, r=8+hash(i+3)*65*slow(p);
        const dx=Math.cos(angle),dy=Math.sin(angle)*.57;
        const len=(5+hash(i+45)*10)*a;
        ctx.beginPath();ctx.moveTo(x+dx*r,y+dy*r);ctx.lineTo(x+dx*(r+len),y+dy*(r+len));
        ctx.strokeStyle=col(i%4===0?rgb.core:rgb.gold,a*(.44+.47*hash(i+6)));
        ctx.lineWidth=.55+hash(i+16)*1.8;ctx.stroke();
    }
}
function drawSmite(ctx,m,t,still) {
    const rgb=palettes.smite, y=m.y + yBase, x=m.x, k=m.charged ? 1.32 : 1;
    const shape=[[-37,-360],[-15,-291],[-29,-248],[0,-217],[-10,-182],[21,-124],[10,-93],[27,-59],[10,-32],[0,0]];
    const pts=shape.map(([dx,dy])=>[x+dx*k,y+dy*k]);
    const main=still?fade(55,179,t):fade(26,193,t);
    ctx.globalCompositeOperation='screen';ctx.lineJoin='miter';ctx.lineCap='butt';
    if(main>0){
        pointPath(ctx,pts);
        ctx.strokeStyle=col(rgb.edge,.29*main);ctx.lineWidth=27*k;ctx.stroke();
        ctx.strokeStyle=col(rgb.gold,.83*main);ctx.lineWidth=9.8*k;ctx.stroke();
        ctx.strokeStyle=col(rgb.core,main);ctx.lineWidth=4.3*k;ctx.stroke();
        if(!still)for(const [ix,sign] of [[3,-1],[5,1],[7,-1]]){
            const [xx,yy]=pts[ix],p=fade(27,117,t);
            const branch=[[xx,yy],[xx+29*sign,yy+29],[xx+20*sign,yy+56],[xx+51*sign,yy+76]];
            pointPath(ctx,branch);
            ctx.strokeStyle=col(rgb.gold,p*.73);ctx.lineWidth=2.2*k;ctx.stroke();
            ctx.strokeStyle=col(rgb.core,p*.56);ctx.lineWidth=.8*k;ctx.stroke();
        }
    }
    halo(ctx,x,y,68*k,rgb.core,.96*fade(8,104,t));
    blast(ctx,m,t,rgb,still);
}
function drawPursuit(ctx,m,t,still) {
    const rgb=palettes.pursuit, angle=Math.atan2(m.y-m.fromY,m.x-m.fromX);
    const p=cap(t/20), a=fade(COMMANDER_CONTACT_HOLD_MS,183,t);
    ctx.globalCompositeOperation='screen';ctx.save();ctx.translate(m.x,m.y+yBase);ctx.rotate(angle-.92);ctx.lineCap='round';
    if(a>0){
        ctx.beginPath();ctx.moveTo(-33,11);ctx.quadraticCurveTo(0,-4,36*p-1,-12*p);
        ctx.strokeStyle=col(rgb.edge,a*.37);ctx.lineWidth=11;ctx.stroke();
        ctx.strokeStyle=col(rgb.gold,a*.87);ctx.lineWidth=4.4;ctx.stroke();
        ctx.strokeStyle=col(rgb.core,a);ctx.lineWidth=1.65;ctx.stroke();
        ctx.beginPath();ctx.moveTo(-23,19);ctx.quadraticCurveTo(10,5,25*p,0);
        ctx.strokeStyle=col(rgb.gold,a*.56);ctx.lineWidth=1.3;ctx.stroke();
    }
    ctx.restore();
    if(t>=COMMANDER_CONTACT_HOLD_MS)blast(ctx,m,t-COMMANDER_CONTACT_HOLD_MS,rgb,still);
}

export function drawCommanderImpacts(ctx,now,still=false) {
    if(!marks.length)return;
    for(let i=marks.length-1;i>=0;i--)if(now>marks[i].at+marks[i].duration)marks.splice(i,1);
    const active=marks.filter(m=>now>=m.at);
    focus(ctx,active.filter(m=>m.phase==='windup'),now,still);
    for(const m of active) {
        const t=now-m.at;ctx.save();
        if(m.phase==='windup')drawWindup(ctx,m,t,still);
        else if(m.kind==='smite')drawSmite(ctx,m,t,still);
        else if(m.kind==='pursuit')drawPursuit(ctx,m,t,still);
        ctx.restore();
    }
}
