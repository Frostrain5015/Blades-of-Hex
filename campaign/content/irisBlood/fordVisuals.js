import { HEX_SIZE } from '../../../js/config.js';
import { registerFxLayer } from '../../../js/fxRegistry.js';
import { settings } from '../../../js/settingsRuntime.js';
import { drawFireSeaTile } from '../../../js/fireSeaPresentation.js';
import { spawnProjectile, triggerRecoil } from '../../../js/effects.js';
import { getUnitVisualPos, UNIT_BADGE_CENTER_Y, UNIT_HUD_OUTER_RADIUS } from '../../../js/unitRenderer.js';

const CAPTURE_MS=720;
const REDUCED_CAPTURE_MS=310;
const motion=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
const reduced=()=>settings.reducedMotion||Boolean(motion?.matches);

// A handful of fire spots on the burnt camp and hillside using the same
// native visual as Stuka aftermath. No phantom tile debuff or spreading.
export const FORD_FIRE_SPOTS=[
    [-6,-5],[-8,-1],[-7,0],[-6,-1],[-5,-4],[-3,-1],[-1,-2],[2,-5],[4,0],[6,-3]
];
// Each charred abutment ends in its own river cell. The centre remains
// genuine navigable water, with no simulated bridge links or false lane.
function brokenSpan(c,bank,middle,side) {
    const y=Math.sign(middle.y-bank.y)*(Math.abs(middle.y-bank.y)*.39);
    const w=HEX_SIZE*.32;
    c.save();c.translate(bank.x,bank.y);c.scale(1,side);
    const tip=Math.abs(y), start=-HEX_SIZE*.34;
    c.fillStyle='#31241d';c.strokeStyle='#251e1b';c.lineWidth=4;c.beginPath();
    c.moveTo(-w,start);c.lineTo(w,start);c.lineTo(w,tip-5);
    c.lineTo(w*.48,tip+1);c.lineTo(w*.12,tip-6);c.lineTo(-w*.31,tip+3);c.lineTo(-w,tip-3);
    c.closePath();c.stroke();c.fill();
    for(let i=0;i<6;i++) {
        const py=start+3+i*(tip-start-7)/6;
        c.fillStyle=i<3?'#8c7b63':'#62463a';c.fillRect(-w+1,py,2*w-2,2.3);
    }
    c.lineWidth=2;c.strokeStyle='#ad977a';c.beginPath();
    c.moveTo(-w,start);c.lineTo(-w,tip-4);c.moveTo(w,start);c.lineTo(w,tip-8);c.stroke();
    c.fillStyle='#483528';
    for(const [x,y,angle] of [[-w*.82,tip+8,.33],[w*.58,tip+11,-.4],[-w*.23,tip+15,.7]]) {
        c.save();c.translate(x,y);c.rotate(angle);c.fillRect(-2,-1,5,2.3);c.restore();
    }
    c.restore();
}
function drawGroundSnare(c,tile,age) {
    if(age<0||age>=220)return;
    const t=age/220,r=HEX_SIZE*(.19+.43*(1-(1-t)**3));
    c.save();c.translate(tile.x,tile.y+4);c.globalAlpha*=1-t;
    c.fillStyle='#30203f55';c.strokeStyle='#b983ed';c.lineWidth=1.7;
    c.beginPath();c.ellipse(0,0,r,r*.52,0,0,Math.PI*2);c.fill();c.stroke();
    c.strokeStyle='#f1ceff';c.lineWidth=1;
    for(let i=0;i<8;i++) {
        const angle=i*Math.PI/4+.22, rx=r*Math.cos(angle),ry=r*.52*Math.sin(angle);
        c.beginPath();c.moveTo(rx*.76,ry*.76);c.lineTo(rx*1.16,ry*1.16);c.stroke();
    }
    c.restore();
}

// The snare springs up from the trapped hex and travels with the pawn as
// mesh tightens, underneath its HP and flags. No armed tile is ever drawn.
function drawBindingNet(c,unit,age,quiet) {
    const duration=quiet?REDUCED_CAPTURE_MS:CAPTURE_MS;
    if(age<0||age>=duration||unit.hp<=0)return;
    const {x,y}=getUnitVisualPos(unit),r=UNIT_HUD_OUTER_RADIUS+3;
    const rise=quiet?1:1-(1-Math.min(1,age/215))**3;
    const settle=quiet?0:Math.min(1,Math.max(0,(age-185)/250));
    const opacity=Math.min(1,age/55,(duration-age)/(quiet?140:270));
    const point=(u,v)=>{
        const side=2*u-1,wavy=Math.sin(v*Math.PI);
        return [side*r*(.78+.23*wavy+.22*(1-settle)),r*(.87-1.84*v*rise+.20*side*side)];
    };
    c.save();c.translate(x,y+UNIT_BADGE_CENTER_Y);c.globalAlpha*=opacity;
    c.lineJoin='round';c.lineCap='round';
    const path=new Path2D();
    for(let row=0;row<=4;row++) {
        for(let j=0;j<=8;j++)path[j?'lineTo':'moveTo'](...point(j/8,row/4));
    }
    for(let col=0;col<=5;col++) {
        for(let j=0;j<=10;j++)path[j?'lineTo':'moveTo'](...point(col/5,j/10));
    }
    c.lineWidth=3.3;c.strokeStyle='#231332b0';c.stroke(path);
    c.lineWidth=1.3;c.strokeStyle='#c494e9';c.stroke(path);
    c.fillStyle='#f4d8ff';
    for(const [u,v] of [[0,.75],[.2,.5],[.4,1],[.6,.25],[.8,.75],[1,.5]]) {
        const [px,py]=point(u,v);
        c.beginPath();c.arc(px,py,1.65,0,Math.PI*2);c.fill();
    }
    c.restore();
}
export function installFordVisuals(state,field) {
    const fire=FORD_FIRE_SPOTS.map(([q,r])=>state.tileMap.get(q+','+r)).filter(Boolean);
    field.fire=fire;
    const bridge=['-5,0','-6,2','-7,4'].map(k=>state.tileMap.get(k));
    field.brokenBridge=bridge;
    field.harborExchange=(ship,enemy)=>{
        if(field.round%3!==1||settings.reducedMotion || !ship||!enemy)return;
        const a=ship.tile,b=enemy.tile;
        // The two crews trade symbolic shots at the quay mouth. Neither
        // ship takes a route or independently acquires a target.
        triggerRecoil(a.x,a.y,b.x,b.y);
        spawnProjectile(a.x,a.y-5,b.x-10,b.y+8,false);
        spawnProjectile(b.x,b.y-5,a.x+13,a.y-3,false);
    };
    const dropGround=registerFxLayer('ground',(ctx,now)=>{
        if(bridge.every(Boolean)) {brokenSpan(ctx,bridge[0],bridge[1],1);brokenSpan(ctx,bridge[2],bridge[1],-1);}
        for(const tile of fire)drawFireSeaTile(ctx,tile,{alpha:.74,layers:1},HEX_SIZE,now,settings.reducedMotion);
        if(field.runeFlashes.length)field.runeFlashes=field.runeFlashes.filter(({at})=>now<at+CAPTURE_MS);
        if(!reduced())for(const {tile,at} of field.runeFlashes)drawGroundSnare(ctx,tile,now-at);
    },191);
    const dropNet=registerFxLayer('badgeLight',(ctx,now)=>{
        const quiet=reduced();
        for(const {unit,at} of field.runeFlashes)drawBindingNet(ctx,unit,now-at,quiet);
    },191);
    return ()=>{dropGround();dropNet();};
}
