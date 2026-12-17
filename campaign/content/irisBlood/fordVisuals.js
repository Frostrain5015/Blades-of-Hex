import { HEX_SIZE } from '../../../js/config.js';
import { registerFxLayer } from '../../../js/fxRegistry.js';
import { settings } from '../../../js/settingsRuntime.js';
import { drawFireSeaTile } from '../../../js/fireSeaPresentation.js';
import { spawnProjectile, triggerRecoil } from '../../../js/effects.js';

const RUNE_BURST_MS=365;
const QUIET_RUNE_BURST_MS=190;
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

// A brief, local flame tells the player where the hidden trap just broke.
function drawSnareFlame(c,tile,age,quiet) {
    const duration=quiet?QUIET_RUNE_BURST_MS:RUNE_BURST_MS;
    if(age<0||age>=duration)return;
    const t=age/duration,opacity=(1-t)**1.48,base=HEX_SIZE;
    const rise=quiet ? .56 : Math.min(1,.42+1.42*t);
    c.save();
    c.translate(tile.x,tile.y+5);
    c.globalAlpha*=opacity;
    const glow=c.createRadialGradient(0,-5,0,0,-5,base*.56);
    glow.addColorStop(0,'#efd6ff9e');
    glow.addColorStop(.29,'#aa53fc88');
    glow.addColorStop(1,'#6136a800');
    c.fillStyle=glow;
    c.fillRect(-base*.6,-base*.74,base*1.2,base*1.2);
    for(const [side,hue,height] of [[-.19,'#853beb',.69],[.20,'#ad5dff',.88],[.01,'#d68cff',1.09]]) {
        const x=side*base,heightPx=height*base*rise,w=base*(.14+height*.054);
        const flick=quiet?0:Math.sin(t*7+side*8)*w*.45;
        const flame=c.createLinearGradient(x,0,x,-heightPx);
        flame.addColorStop(0,'#e8bcff');
        flame.addColorStop(.33,hue);
        flame.addColorStop(1,'#7932c000');
        c.fillStyle=flame;
        c.beginPath();c.moveTo(x-w,1);
        c.bezierCurveTo(x-1.4*w,-heightPx*.31,x+w+flick,-heightPx*.56,x+flick,-heightPx);
        c.bezierCurveTo(x+w*.96,-heightPx*.58,x+w*.95,-heightPx*.24,x+w*.63,2);
        c.closePath();c.fill();
    }
    if(!quiet) {
        c.fillStyle='#f3caff';
        for(let i=0;i<8;i++) {
            const drift=(i%2?1:-1)*(.16+i*.048)*base*(.26+t*.8);
            const height=base*(.27+i*.083)*(.11+t*.88);
            c.beginPath();c.arc(drift,-height,.64+(i%3)*.23,0,Math.PI*2);c.fill();
        }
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
        const quiet=reduced();
        if(field.runeFlashes.length) {
            const duration=quiet?QUIET_RUNE_BURST_MS:RUNE_BURST_MS;
            field.runeFlashes=field.runeFlashes.filter(({at})=>now<at+duration);
        }
        for(const {tile,at} of field.runeFlashes) {
            if(!quiet)drawGroundSnare(ctx,tile,now-at);
            drawSnareFlame(ctx,tile,now-at,quiet);
        }
    },191);
    return dropGround;
}
