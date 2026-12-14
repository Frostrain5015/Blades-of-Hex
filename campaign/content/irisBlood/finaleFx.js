import { HEX_SIZE as H, LOGICAL_H } from '../../../js/config.js';
import { particles, VisualParticle } from '../../../js/effects.js';
import { registerFxLayer } from '../../../js/fxRegistry.js';
import { playSound } from '../../../js/audio.js';
import { drawUnitBadge, resolveUnitBadgeGlyph } from '../../../js/unitBadgeRenderer.js';
import { getUnitVisualPos } from '../../../js/unitRenderer.js';
import { animate } from './sequence.js';
import { TAU, clamp, gold, purple, polygon, flower, ring, arcTrail } from './royalFx.js';
import { planEdict, edictFrame, drawEdict, EDICT_IMPACT, EDICT_DURATION } from './edictFx.js';
import { theatreCue } from './theatre.js';
import { at, PHASES } from './palaceRules.js';

const fogColors=['#241033','#5a2a82','#b589d6'];
const quart=t=>1-(1-t)**4;
const prog=(ms,from,length)=>clamp((ms-from)/length);
const travel=(center,x,y)=>Math.hypot(center.x-x,center.y-y);
function seal(c,x,y,r,half=false) {
    c.save();c.translate(x,y);
    c.strokeStyle=purple;c.shadowColor=purple;c.shadowBlur=10;c.lineWidth=2.5;
    if (half) {c.beginPath();c.rect(-r,-r,r*1.1,r*2);c.clip();}
    polygon(c,0,0,r);c.fillStyle='#271134ab';c.fill();c.stroke();
    polygon(c,0,0,r,3);c.stroke();polygon(c,0,0,r,3,Math.PI/2);c.stroke();
    flower(c,0,0,r*.98,'#cb95ff');c.restore();
}
function badge(c,x,y,ratio) {
    c.save();c.translate(x,y);
    drawUnitBadge(c,{royalBadge:'regent',hpRatio:ratio,relationColor:'#ad59eb'});
    c.restore();
}
function burst(c,x,y,p,count,radius,petals=false) {
    c.save();c.globalAlpha*=1-p;
    for (let i=0;i<count;i++) {
        const a=i*TAU/count+(i%5)*.021, r=radius*(1-(1-p)**2)*(.72+(.27*Math.sin(i*12.23)));
        c.save();c.translate(x+r*Math.cos(a),y+r*Math.sin(a)-(petals?p*62:0));
        c.rotate(a+p*4);c.fillStyle=fogColors[i%3];c.beginPath();
        if (petals) c.ellipse(0,0,2.4,6,0,0,TAU);
        else c.arc(0,0,6+16*p,0,TAU);
        c.fill(); c.restore();
    }
    c.restore();
}

function phaseRing(c,boss,now) {
    const {x,y}=getUnitVisualPos(boss);
    const pulse=.5+.5*Math.sin(now/360);
    c.save();
    if (boss._regentPhase===1) {
        c.globalAlpha=.52+.36*pulse;
        c.shadowBlur=12;c.shadowColor=purple;ring(c,x,y,24+pulse*1.8,'#5c1f8c',3);
    } else if (boss._regentPhase===2) {
        c.translate(x,y);c.rotate(now/1800);
        ring(c,0,0,26,'#451562',2.2);
        for (let i=0;i<12;i++) {
            c.rotate(TAU/12);c.beginPath();c.ellipse(0,26,6.2,3.8,0,0,TAU);
            c.strokeStyle=i%2?'#daa863':'#d9b3ff';c.lineWidth=1.5;c.stroke();
            if (!(i%3)) flower(c,0,26,11,'#edd0ff');
        }
    } else {
        const dx = Math.sin(now*.276)*18;
        particles.push(new VisualParticle(x+dx,y+15,Math.cos(now*.26)*19,-44-pulse*29,
            now%30<15?'#1a062b':'#9d4edd',2.4,.48,-29));
        ring(c,x,y,24,'#1a062b',3);
        ring(c,x,y,25,purple,1);
    }
    c.restore();
}

function drawTransfer(c,f) {
    const {from,to,phase,elapsed:t,plan}=f;
    if (t<650) {
        const p=t/650;
        seal(c,from.x,from.y,1.15*H);
        for (let i=3;i>=0;i--) {
            const y=from.y-(LOGICAL_H+100)*clamp(p-i*.055)**3;
            c.save(); c.globalAlpha=i===0?1:.5-i*.1;
            c.shadowColor=purple;c.shadowBlur=15;badge(c,from.x,y,0);c.restore();
        }
    } else if (t<1250) {
        const p=(t-650)/600;
        c.globalAlpha=.88-p*.35;
        const radius=H*(4.4-3.85*p**2);
        seal(c,to.x,to.y,radius);
        flower(c,to.x,to.y,radius*1.36,'#340b51');
    } else if (t<1750) {
        const p=prog(t,1250,320), charge=prog(t,1570,180);
        const y=to.y-(LOGICAL_H+100)*(1-quart(p));
        c.shadowColor=purple; c.shadowBlur=24;
        const shaft=c.createLinearGradient(to.x-H*.4,0,to.x+H*.4,0);
        shaft.addColorStop(0,'#a24ce2');shaft.addColorStop(.5,'#1a062b');shaft.addColorStop(1,'#a24ce2');
        c.fillStyle=shaft;c.fillRect(to.x-H*.4,to.y-LOGICAL_H,H*.8,LOGICAL_H);
        badge(c,to.x,y,charge);
        ring(c,to.x,y,22,'#ecc267',3.3,charge);
        ring(c,to.x,y,24,'#be6cfc',2.1,charge);
    } else {
        const p=prog(t,1750,450);
        const radius=3*H*Math.sqrt(3);
        burst(c,to.x,to.y,p,phase===3?80:40,radius);
        c.globalAlpha=1-p;
        ring(c,to.x,to.y,radius*(1-(1-p)**2),'#d0a6e9',3.4);
        for (const point of plan) {
            if (point.shownAt == null) continue;
            const elapsed=t-point.shownAt;
            if (elapsed<240) {
                ring(c,point.tile.x,point.tile.y,elapsed/240*H,'#aa7ac7',2);
                burst(c,point.tile.x,point.tile.y,elapsed/240,6,21);
            }
        }
    }
}

function whispers(c,f) {
    const {source,targets,elapsed:t}=f,p=clamp(t/350);
    c.globalAlpha=1-clamp((t-350)/450);
    for (let i=0;i<3;i++) {
        const n=prog(t,i*72,550);
        if(n)ring(c,source.x,source.y,H*(.5+n*2.7),'#571780',4*(1-n)+.8);
    }
    for (const target of targets) {
        const {x,y}=target.tile;
        arcTrail(c,source,target.tile,p,'#591284',-64);
        if (t>350) {
            const a=prog(t,350,450);
            for (let i=0;i<18;i++) {
                const r=(9+24*Math.sin(a*Math.PI))*(1-a),theta=i*TAU/18;
                c.fillStyle=i%3?'#8f7a9c':'#452060'; c.beginPath();
                c.arc(x+r*Math.cos(theta)+18*a,y+r*Math.sin(theta)-18*a,2.8-1.6*a,0,TAU);c.fill();
            }
        }
    }
}

function lightning(c,f) {
    const {source,target,elapsed:t}=f,{x,y}=target.tile;
    if (t<600) {
        c.save();c.globalAlpha=.68*Math.sin(Math.PI*t/600);
        c.shadowColor=purple;c.shadowBlur=24;flower(c,source.x,source.y-61,115,'#b673fa');c.restore();
    }
    if(t>=200 && t<610) {
        c.beginPath();c.moveTo(x,y-470);
        for(let i=15;i>0;i--) c.lineTo(x+Math.sin(i*51+Math.floor(t/48))*19,y-i*26);
        c.lineTo(x,y);c.shadowColor='#6c1fb2';c.shadowBlur=19;c.strokeStyle='#270432';c.lineWidth=12;c.stroke();
        c.strokeStyle='#ab63f1';c.lineWidth=4;c.stroke();
        c.strokeStyle='#eee0ff';c.lineWidth=1.3;c.stroke();
    }
    if (t>=400) {
        const p=prog(t,400,400);
        for(let i=0;i<13;i++) {
            const dx=Math.cos(i*13)*24;
            c.beginPath();c.moveTo(x+dx-9,y+13);
            c.quadraticCurveTo(x+dx,y-34,x+dx*1.6,y-72-21*Math.sin(i+t/60));
            c.quadraticCurveTo(x+dx+9,y-25,x+dx+8,y+13);
            c.fillStyle=i%2?'#431068aa':'#130225a8';c.fill();
        }
        if(!target.isCommanderUnit) {
            // Clip the replacement ring and cloth against the SAME advancing
            // ink edge. The logical allegiance flips only at the final frame.
            c.beginPath();c.rect(x-44,y+27-86*p,94,86*p);c.clip();
            ring(c,x,y,21,'#982eca',5);ring(c,x,y,23,'#d3a6ff',1.25);
            c.translate(x+13,y-36);
            c.scale(Math.cos(Math.PI*p)*.42+.72,1);
            c.fillStyle='#452167';c.fillRect(0,-14,31,20);
            c.strokeStyle='#cfa6d9';c.strokeRect(0,-14,31,20);
            flower(c,15,-4,18,'#dbaaff');
        }
    }
}

function drawFall(c,f) {
    const {x,y}=f.source,t=f.elapsed;
    if(t<270) seal(c,x,y,1.15*H,true);
    if(t>=270 && t<1280) burst(c,x,y,prog(t,270,1010),38,119,true);
    const p=prog(t,270,610);
    c.save();c.translate(x+14+p*22,y+12*p);
    c.rotate(p*1.48);c.strokeStyle='#be9963';c.lineWidth=3.1;c.beginPath();c.moveTo(0,-23);c.lineTo(0,25);c.stroke();
    flower(c,0,-24,14,'#daa681');c.restore();
    // The broken seal leaves a kneeling silhouette and the fallen sceptre.
    c.translate(x,y+12*p);c.rotate(-.16-p*.26);c.globalAlpha=p*(1-prog(t,1610,430));
    c.fillStyle='#221328';c.beginPath();c.arc(0,-16,8,0,TAU);c.fill();
    c.beginPath();c.moveTo(-8,-9);c.lineTo(-23,17);c.lineTo(16,18);c.lineTo(5,-9);c.fill();
    if (t>1280) {
        const a=prog(t,1280,330);
        c.strokeStyle='#d5cccb';c.lineWidth=2.8;c.beginPath();c.moveTo(17,-4-10*a);c.lineTo(-11,-17+9*a);c.stroke();
    }
}

export function createFinaleFx(state,boss,signal) {
    const camera=state._campaignCamera,throne=at(state,6,0);
    let active=null,focus=[],surrendered=[];
    const layers=[
        registerFxLayer('ground',(c,now)=>{
            c.save();
            for (const tile of focus) {
                polygon(c,tile.x,tile.y,H+3+Math.sin(now/210)*2);c.strokeStyle=gold;c.lineWidth=4;c.shadowColor=gold;c.shadowBlur=18;c.stroke();
            }
            c.restore();
            for (const prop of surrendered) {
                if(prop.tile.unit)continue;
                c.save();c.translate(prop.tile.x,prop.tile.y);c.globalAlpha=.63;
                drawUnitBadge(c,{glyph:resolveUnitBadgeGlyph(prop.type),flagColors:{primary:'#858585',secondary:'#575757'},hpRatio:0,relationColor:'#777'});
                c.restore();
            }
        },189),
        registerFxLayer('aboveUnits',(c,now)=>{
            if(boss.hp>0 && !boss._campaignHidden) phaseRing(c,boss,now);
            if(!active)return;
            c.save();
            if(active.kind==='chain') drawEdict(c,active.cast,active.elapsed);
            if(active.kind==='defect') lightning(c,active);
            c.restore();
        },191),
        registerFxLayer('preFog',(c)=>{
            if (!active)return;
            c.save();
            if(active.kind==='whisper')whispers(c,active);
            if(active.kind==='defect' && active.elapsed>400) {
                const p=prog(active.elapsed,400,400),{x,y}=active.target.tile;
                c.globalAlpha=1-p;ring(c,x,y,18+p*48,purple,3);
            }
            c.restore();
        },192),
        registerFxLayer('top',c=>{
            if(!active)return;
            c.save();
            if(active.kind==='transfer')drawTransfer(c,active);
            if(active.kind==='fall')drawFall(c,active);
            c.restore();
        },999)
    ];
    async function perform(kind,ms,fields,step) {
        const effect = active = {kind,elapsed:0,...fields};
        await animate(ms,t=>{effect.elapsed=t;step?.(t,effect);},signal);
        if(active===effect)active=null;
    }
    return {
        showFocus(tiles) {focus=tiles;},
        async lookAt(tiles) {
            focus=tiles;
            const start={...camera.view};
            const end=tiles.length?{x:tiles[0].x,y:tiles[0].y+65,zoom:1.13}:camera.home;
            await animate(390,t=>camera.pan(start,end,t/390),signal);
        },
        async transfer(phase,land) {
            const from=boss.tile,to=throne,start={...camera.view},end={x:to.x,y:to.y,zoom:1.24};
            let landed=false;
            boss._campaignHidden=true;
            await perform('transfer',2200,{from,to,phase,plan:[]},(t,f)=>{
                if(t>=650)camera.pan(start,end,prog(t,650,600));
                if(t>=1570 && !landed) {
                    landed=true; f.plan=land();playSound('explosion');
                    if(phase===3)theatreCue('horn');
                }
                const shake=t<1570?0:1-prog(t,1570,180);
                camera.view.dx=Math.sin(t*.21)*6*shake;
                camera.view.dy=Math.cos(t*.21)*6*shake;
                if(t>=1750) {
                    boss._campaignHidden=false;
                    const p=prog(t,1750,450),radius=3*H*Math.sqrt(3)*(1-(1-p)**2);
                    for (const point of f.plan) {
                        if (point.shownAt==null && (radius>=travel(to,point.tile.x,point.tile.y) || p===1)) {
                            point.unit._campaignHidden=false;point.shownAt=t;
                        }
                    }
                }
            });
        },
        async whisper(targets,effect) {
            let applied=false;
            await perform('whisper',800,{source:boss.tile,targets},t=>{
                if(t>=350&&!applied){applied=true;effect();}
            });
        },
        async chain(target,effect) {
            let bound=false;
            const cast=planEdict(getUnitVisualPos(boss),getUnitVisualPos(target));
            cast.label=boss.commanderName+' · '+PHASES[2].ability;
            const prior={...camera.view}, frame=edictFrame(cast,prior);
            target._chainFalling=true;
            playSound('imprison');
            try {
                await perform('chain',EDICT_DURATION,{cast},t=>{
                    if (frame) {
                        if (t<EDICT_IMPACT) camera.pan(prior,frame,prog(t,0,260));
                        else camera.pan(frame,prior,prog(t,EDICT_DURATION-270,270));
                    }
                    if (!bound && t>=EDICT_IMPACT) {
                        bound=true;
                        effect();
                        theatreCue('medals');
                    }
                });
            } finally {
                delete target._chainFalling;
                if (frame && !signal.aborted) Object.assign(camera.view,prior);
            }
        },
        async defect(target,effect) {
            let hit=false;
            await perform('defect',800,{source:boss.tile,target},t=>{
                if(!hit&&t>=200){playSound('lightning');hit=true;}
                if(t===800)effect();
            });
        },
        async fall(lastWords) {
            const f=active={kind:'fall',source:boss.tile,elapsed:0};
            await animate(1280,t=>{f.elapsed=t;if(t>=270)boss._campaignHidden=true;},signal);
            await lastWords();
            theatreCue('sword');
            await animate(760,t=>{f.elapsed=1280+t;},signal);
            active=null;
        },
        surrender(guards){surrendered=guards.map(u=>({type:u.type,tile:u.tile}));},
        reset(){focus=[]; camera.reset();},
        dispose(){layers.forEach(fn=>fn());camera.reset();}
    };
}
