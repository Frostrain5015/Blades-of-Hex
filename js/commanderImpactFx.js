import { emit } from './eventBus.js';

/** View-only combat beats. Never advance or stall rules, AI, or the board clock here. */
export const COMMANDER_GATHER_MS = 432;
export const COMMANDER_READY_HOLD_MS = 130;
export const COMMANDER_WINDUP_MS = COMMANDER_GATHER_MS + COMMANDER_READY_HOLD_MS;
export const COMMANDER_PURSUIT_GATHER_MS = 355;
export const COMMANDER_PURSUIT_RELEASE_MS = COMMANDER_PURSUIT_GATHER_MS + COMMANDER_READY_HOLD_MS;
export const COMMANDER_CONTACT_HOLD_MS = 53;
const marks = [];
const palettes = {
    smite: { gold: '255,197,62', core: '255,248,198', edge: '255,146,36' },
    pursuit: { gold: '255,171,81', core: '255,237,190', edge: '255,112,58' },
    qixue: { gold: '223,49,75', core: '255,170,154', edge: '198,31,66' },
    decree: { gold: '255,217,102', core: '255,246,205', edge: '224,160,46' },
    orbitalAuthorization: { gold:'98,210,251', core:'223,252,255', edge:'45,119,240' },
    regent: { gold: '195,94,255', core: '243,206,255', edge: '144,37,255' }
};
const cap = x => Math.max(0, Math.min(1, x));
const slow = x => 1 - (1 - cap(x)) ** 3;
const fade = (a, b, v) => 1 - cap((v - a) / (b - a));
const hash = n => { const v = Math.sin(n * 25.13 + 41.7) * 54974.157; return v - Math.floor(v); };
const col = (v, a) => 'rgba(' + v + ',' + cap(a) + ')';
// Intakes stay near the badge, unlike the arena-wide Varo charge.
const intake = {
    smite: { reach: 87, curve: .82, wave: .39, ring: .6 },
    pursuit: { reach: 75, curve: -.62, wave: .32, ring: .52 },
    qixue: { reach: 81, curve: 1.19, wave: .43, ring: .50 },
    decree: { reach: 81, curve: .77, wave: .41, ring: .61 },
    orbitalAuthorization: { reach:86, curve:.72, wave:.43, ring:.60 },
    regent: { reach: 94, curve: 1.11, wave: .40, ring: .63 }
};
const tau = Math.PI * 2;
const motes = Array.from({length: 27}, (_, i) => ({
    angle: (i * 2.39996 + hash(i + 66) * .27) % tau,
    weight: hash(i + 4), jitter: hash(i + 12), start: hash(i + 38)
}));
const yBase = -2;
const MAX_BEATS = 12;
let mask;

function add(kind, phase, spec) {
    const at = Number.isFinite(spec.at) ? spec.at : performance.now();
    if (!palettes[kind] || !Number.isFinite(spec.fromX + spec.fromY + spec.x + spec.y)) return;
    const windupMs = phase === 'windup' ? (spec.windupMs ?? (kind==='pursuit' ? COMMANDER_PURSUIT_RELEASE_MS : COMMANDER_WINDUP_MS))
        : kind === 'pursuit' ? (spec.pursuitReleaseMs ?? COMMANDER_PURSUIT_RELEASE_MS) : 0;
    const holdMs = windupMs === COMMANDER_WINDUP_MS || windupMs === COMMANDER_PURSUIT_RELEASE_MS
        ? COMMANDER_READY_HOLD_MS : 0;
    const gatherMs = windupMs - holdMs;
    const duration = phase === 'windup' ? windupMs + 30
        : kind === 'smite' ? 355 : kind === 'pursuit' ? windupMs + 276 : COMMANDER_CONTACT_HOLD_MS;
    const title = { pursuit: '乘胜', qixue: '泣血', smite: spec.charged ? '至圣斩·誓约' : '至圣斩',
        decree: '真王敕令', orbitalAuthorization:'天基打击', regent: spec.abilityName || '' }[kind];
    const mark = { ...spec, kind, phase, at, duration, windupMs, gatherMs, holdMs,
        title: phase === 'windup' ? title : '',
        impactAt: phase === 'contact' ? at : at + windupMs };
    marks.push(mark);
    if (marks.length > MAX_BEATS) marks.shift();
    emit('fx:commanderImpact', { kind, phase, at, impactAt: mark.impactAt,
        sourceId: mark.sourceId, targetId: mark.targetId, q: mark.q, r: mark.r,
        ...(holdMs ? { readyAt: at + gatherMs } : {}),
        ...(holdMs || kind === 'pursuit' ? { releaseAt: at + windupMs } : {}) });
    return mark;
}

export const presentCommanderWindup = (kind, spec) => add(kind,'windup',spec);
export const presentCommanderContact = (kind, spec) => add(kind,'contact',spec);
export function clearCommanderImpact() { marks.length = 0; }

export function getCommanderWindupEnd(now = performance.now()) {
    let end = now;
    for (const mark of marks) {
        if (mark.phase === 'windup' && !mark.signal?.aborted && mark.at <= now && mark.impactAt > end)
            end = mark.impactAt;
    }
    return end;
}

export function getCommanderBadgeScale(unitId, now, still) {
    if (still || unitId == null) return null;
    for (let i = marks.length - 1; i >= 0; i--) {
        const m = marks[i], elapsed = now - m.at;
        if (elapsed < 0 || elapsed > m.duration) continue;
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
function chargeArc(ctx,x,y,r,angle,width,color,length) {
    ctx.beginPath(); ctx.arc(x,y,r,angle,angle+length);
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
        const intensity = m.title ? .47 : m.kind==='pursuit' ? .26 : .38;
        return cap(t/70)*fade(m.windupMs-(m.holdMs ? 0 : 108),m.windupMs+30,t)*intensity;
    }));
    layer.fillStyle='rgba(13,8,20,'+(still?.5:1)*greatest+')';
    layer.fillRect(0,0,w,h); layer.globalCompositeOperation='destination-out';
    layer.setTransform(mat.a*.42,mat.b*.42,mat.c*.42,mat.d*.42,mat.e*.42,mat.f*.42);
    const uncover=(x,y,r,alpha=1)=>{
        layer.globalAlpha=alpha;
        const grad=layer.createRadialGradient(x,y,r*.37,x,y,r);
        grad.addColorStop(0,'#fff');grad.addColorStop(.23,'#fff');grad.addColorStop(1,'#ffffff00');
        layer.fillStyle=grad;disk(layer,x,y,r);
    };
    for(const m of marks) {
        uncover(m.sourceX,m.sourceY-7,intake[m.kind].reach+9);
        if(m.title)uncover(m.sourceX,m.pennantTop+21,46);
        // Hold attention on the portrait as the lettering settles. Lift the
        // target gradually as it leaves (healing / impact becomes the focus).
        const reveal=m.title ? .08+.92*slow((now-m.at-m.windupMs*.56)/(m.windupMs*.44)) : 1;
        uncover(m.x,m.y-7,53,reveal);
    }
    layer.globalAlpha=1;layer.globalCompositeOperation='source-over';
    ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.drawImage(mask,0,0,canvas.width,canvas.height);ctx.restore();
}
// A local inscription, never a new HUD element. Project the caster onto the board
// surface first: zooming out should shrink the army, not make its cast unreadable.
function drawCastTitle(ctx,m,t,still) {
    const p=t/m.windupMs;
    if (p<=.045 || p>=1) return;
    const mat=ctx.getTransform(), c=ctx.canvas, px=c.clientWidth ? c.width/c.clientWidth : 1;
    const w=c.width/px,h=c.height/px,zoom=Math.hypot(mat.a,mat.b)/px;
    const project=(x,y)=>[(mat.a*x+mat.c*y+mat.e)/px,(mat.b*x+mat.d*y+mat.f)/px];
    const [cx,top]=project(m.sourceX,m.pennantTop);
    const [,cy]=project(m.sourceX,m.sourceY);
    if(cx<0 || cx>w || cy<0 || top>h || w<120 || h<90)return;
    const enter=slow((p-.045)/.255), exit=cap((p-.753)/.247)**2.3;
    const alpha=cap((p-.045)/.10)*fade(.91,1,p);
    const size=Math.min(34,Math.max(24,26*zoom)), rgb=palettes[m.kind];
    ctx.save();ctx.setTransform(px,0,0,px,0,0);ctx.globalCompositeOperation='source-over';
    const face='"Noto Serif SC","Noto Serif CJK SC","Source Han Serif SC","Songti SC",SimSun,serif';
    ctx.font='800 '+size+'px '+face;
    ctx.letterSpacing=Math.round(size*.12)+'px';
    ctx.textAlign='center';ctx.textBaseline='bottom';
    const width=ctx.measureText(m.title).width;
    const fit=2*(Math.min(cx,w-cx)-5)/width, fontSize=Math.max(19,size*Math.min(1,fit));
    if(fontSize!==size){ ctx.font='800 '+fontSize+'px '+face;ctx.letterSpacing=Math.round(fontSize*.12)+'px'; }
    // Pure typography. Travel is horizontal, with a completely still beat
    // over the portrait; only vertical viewport clipping may lift the line.
    const edge=width/2+16;
    const x=still ? cx : cx*enter-edge*(1-enter)+exit*(w+edge-cx);
    const y=Math.max(fontSize+3,top-7);
    ctx.globalAlpha=alpha;
    ctx.shadowColor='rgba(12,6,16,.98)';ctx.shadowOffsetY=1.5*px;ctx.shadowBlur=4*px;
    ctx.fillStyle=col(rgb.core,1);ctx.fillText(m.title,x,y);
    ctx.restore();
}
function drawIntake(ctx,m,t,still) {
    const style=intake[m.kind], rgb=palettes[m.kind], p=cap(t/m.gatherMs);
    const power=slow(t/76)*fade(m.windupMs-(m.holdMs ? 0 : 55),m.windupMs+24,t);
    if(power<=0)return;
    const x=m.sourceX,y=m.sourceY-5, aim=Math.atan2(m.y-m.fromY,m.x-m.fromX);
    const direction=Math.sign(style.curve), turn=still?0:p*2.84*direction;
    ctx.globalCompositeOperation='screen';ctx.lineCap='round';
    // Keep the brightest center behind the body of the near-field curves. A
    // quiet option preserves the color/extent without chasing tails or flicker.
    halo(ctx,x,y,style.reach*.84,rgb.gold,power*(still?.23:.32));
    halo(ctx,x,y-3,25+9*slow(p),rgb.core,power*(still?.21:.31));
    for(let i=0;i<3;i++){
        const r=25+(1-p)*(10+i*5)+i*3, a=aim+turn+i*tau/3;
        chargeArc(ctx,x,y,r,a,2.3,col(rgb.gold,power*style.ring),1.58);
        chargeArc(ctx,x,y,r,a+.34,1.5,col(rgb.core,power*.82),.61);
    }
    if (m.holdMs && p>=.8) {
        // A small steady core is left when the strands have all arrived.
        // No extra pulse or expanding ring: the stillness is the cue.
        const seal=slow((p-.8)/.2)*power;
        halo(ctx,x,y-5,25,rgb.core,.64*seal);
        chargeArc(ctx,x,y,21,aim-.71,2.25,col(rgb.core,seal*.86),1.37);
    }
    if(still || p>=1)return;
    for(let i=0;i<motes.length;i++){
        const mote=motes[i], batch=i<16 ? 0 : style.wave;
        const start=.025+.19*mote.start+batch;
        const end=Math.min(1,.64+.21*mote.jitter+batch*.49);
        if(p<=start||p>=end)continue;
        const progress=cap((p-start)/(end-start)), flow=progress**1.47;
        const base=style.reach*(.71+.28*mote.weight), final=10+8*mote.jitter;
        const a=mote.angle+aim*.27+style.curve*flow;
        const mid=mote.angle+aim*.27+style.curve*cap(flow-.10);
        const tail=base-(base-final)*cap(flow-.23);
        const r=base-(base-final)*flow;
        const px=x+Math.cos(a)*r,py=y+Math.sin(a)*r;
        const tt=mote.angle+aim*.27+style.curve*cap(flow-.23);
        const opacity=power*slow(progress/.16)*fade(.78,1,progress);
        const wide=1.45+mote.weight*.8;
        ctx.beginPath();ctx.moveTo(x+Math.cos(tt)*tail,y+Math.sin(tt)*tail);
        ctx.quadraticCurveTo(x+Math.cos(mid)*(r+tail)*.5,y+Math.sin(mid)*(r+tail)*.5,px,py);
        ctx.strokeStyle=col(rgb.edge,opacity*.45);ctx.lineWidth=wide+3.1;ctx.stroke();
        ctx.strokeStyle=col(rgb.gold,opacity*.86);ctx.lineWidth=wide;ctx.stroke();
        ctx.fillStyle=col(rgb.core,opacity*.91);disk(ctx,px,py,wide*.73);
    }
    const closing=slow((p-.68)/.26)*power;
    if(closing>0){
        halo(ctx,x,y-4,26,rgb.core,closing*.42);
        chargeArc(ctx,x,y,27-5*closing,aim-.87,2.2,col(rgb.core,closing*.78),1.29);
    }
}
function blast(ctx,m,t,rgb,still) {
    const x=m.x,y=m.y+yBase,p=cap(t/270), a=fade(22,270,t);
    if(a<=0) return;
    halo(ctx,x,y,62,rgb.gold,a*(1-p)*.62);
    // The impact burst sits on the ground; only the badge-level charge is round.
    const radius=13+42*slow(p);
    ctx.beginPath();ctx.ellipse(x,y,radius,radius*.57,0,0,tau);
    ctx.strokeStyle=col(rgb.gold,a*.63);ctx.lineWidth=3*fade(20,200,t)+.7;ctx.stroke();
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
    const release=m.windupMs || COMMANDER_CONTACT_HOLD_MS, p=cap(t/20);
    const ember=.35+.26*cap((Math.min(t,m.gatherMs)-m.gatherMs+108)/108);
    const a=t<release ? Math.max(ember,fade(COMMANDER_CONTACT_HOLD_MS,173,t)) : fade(release,release+90,t);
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
    if(t>=release)blast(ctx,m,t-release,rgb,still);
}

export function drawCommanderImpacts(ctx,now,still=false,sourcePosition) {
    if(!marks.length)return;
    for(let i=marks.length-1;i>=0;i--)if(marks[i].signal?.aborted || now>marks[i].at+marks[i].duration)marks.splice(i,1);
    const active=marks.filter(m=>now>=m.at);
    const drawingIntake=active.filter(m=>m.windupMs && now-m.at<m.windupMs+24);
    for (const m of drawingIntake) {
        const live=sourcePosition?.(m.sourceUnit);
        m.sourceX=live?.x ?? m.fromX;
        m.sourceY=live?.y ?? m.fromY;
        m.pennantTop=live?.pennantTop ?? m.sourceY-69;
        m.titleVisible=live?.titleVisible !== false;
    }
    focus(ctx,drawingIntake,now,still || drawingIntake.every(m=>m.still));
    for(const m of active) {
        const t=now-m.at;ctx.save();
        if(m.windupMs && t<m.windupMs+24)drawIntake(ctx,m,t,still || m.still);
        if(m.phase==='contact' && m.kind==='smite')drawSmite(ctx,m,t,still);
        else if(m.phase==='contact' && m.kind==='pursuit')drawPursuit(ctx,m,t,still);
        ctx.restore();
    }
    const lead=drawingIntake.findLast(m=>m.title && m.titleVisible);
    if(lead)drawCastTitle(ctx,lead,now-lead.at,still || lead.still);
}
