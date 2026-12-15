import { HEX_SIZE as H } from '../../../js/config.js';
import { particles, VisualParticle } from '../../../js/effects.js';
import { registerFxLayer } from '../../../js/fxRegistry.js';
import { playSound } from '../../../js/audio.js';
import { drawUnitBadge, UNIT_BADGE_CENTER_Y, UNIT_BADGE_RADIUS } from '../../../js/unitBadgeRenderer.js';
import { settings } from '../../../js/settingsRuntime.js';
import { getUnitVisualPos } from '../../../js/unitRenderer.js';
import { animate } from './sequence.js';
import { TAU, clamp, gold, purple, polygon, flower, ring } from './royalFx.js';
import { quietSky, skyFrame, skyPass, drawSkyRay } from './skyFlight.js';
import { planEdict, edictFrame, drawEdict, EDICT_IMPACT, EDICT_DURATION } from './edictFx.js';
import { PHASES } from './palaceRules.js';
import { mountRegentHud } from './regentHud.js';

const prog=(ms,from,length)=>clamp((ms-from)/length);

function drawRegentBacklight(c,boss,now) {
    const {x,y}=getUnitVisualPos(boss);
    const phase=boss._regentPhase;
    const reduceMotion=settings.reducedMotion;
    const pulse=reduceMotion ? .5 : .5+.5*Math.sin(now/510);
    const r=UNIT_BADGE_RADIUS;
    const cy=UNIT_BADGE_CENTER_Y;
    c.save();
    c.translate(x,y);
    // The lens and HP ring sit in front of this light; nothing is stroked on
    // top of the piece. An off-centre violet core bleeds into a dark falloff.
    const bloom=c.createRadialGradient(-r*.34,cy+r*.22,r*.47,0,cy,r*(2.15+.09*pulse));
    bloom.addColorStop(0,'rgba(215,164,255,.92)');
    bloom.addColorStop(.35,'rgba(167,82,241,.78)');
    bloom.addColorStop(.63,'rgba(101,38,172,.52)');
    bloom.addColorStop(.87,'rgba(62,23,107,.20)');
    bloom.addColorStop(1,'rgba(45,12,83,0)');
    c.globalAlpha*=.69+.17*pulse+(phase-1)*.07;
    c.fillStyle=bloom;c.fillRect(-r*2.35,cy-r*2.35,r*4.7,r*4.7);

    if (phase===2) {
        // Phase-two locks remain recognizable in the same back plane, like
        // small gold-and-violet links silhouetted in the halo, not a HUD dial.
        c.translate(0,cy);c.rotate(reduceMotion?0:now/2400);
        c.globalAlpha*=.65;
        for (let i=0;i<12;i++) {
            c.rotate(TAU/12);c.beginPath();c.ellipse(0,25,4.4,2.1,0,0,TAU);
            c.strokeStyle=i%3?'#ac72d6':'#dbb476';c.lineWidth=1.1;c.stroke();
        }
    }
    c.restore();

    if (phase===3 && !reduceMotion && settings.particleDensity>0) {
        const dx=Math.sin(now*.276)*18;
        particles.push(new VisualParticle(x+dx,y+15,Math.cos(now*.26)*19,-44-pulse*29,
            now%30<15?'#1a062b':'#9d4edd',2.4,.48,-29));
    }
}

// The last visual beat belongs to the board. Give the game loop a full
// submitted frame with the real, unhidden regent before mounting the novel.
function boardPainted(signal) {
    if (signal.aborted || typeof requestAnimationFrame==='undefined') return Promise.resolve();
    return new Promise(resolve=>{
        let id=requestAnimationFrame(()=>{id=requestAnimationFrame(finish);});
        function finish() {
            cancelAnimationFrame(id);
            signal.removeEventListener('abort',finish);
            resolve();
        }
        signal.addEventListener('abort',finish,{once:true});
    });
}

function returningRegent(c,f) {
    const {from,to,quiet,landAt,revealAt,elapsed:t}=f;
    if (t>=revealAt) return;
    const arrived=t>=landAt,fill=prog(t,landAt,revealAt-landAt);
    const rising=t<460;
    if (!quiet && !rising) {
        // The glint marks the throne even on the second return, when the
        // origin and destination can be exactly the same board coordinate.
        const p=prog(t,460,200);
        c.save(); c.globalAlpha*=p*(1-fill);
        ring(c,to.x,to.y,H*(1.55-.55*p),'#d09aff',2.2);
        ring(c,to.x,to.y,H*(1.29-.55*p),'#f7d392',1.25);
        c.restore();
        if (t<660) return;
    }
    let at;
    if (quiet) {
        at=arrived?to:from;
        c.globalAlpha*=arrived?fill:1-t/landAt;
    } else {
        const p=rising?prog(t,0,460):prog(t,660,landAt-660);
        at=skyPass(c,rising?from:to,p,rising);
        if (!arrived) drawSkyRay(c,at,false,23);
    }
    c.translate(at.x,at.y);
    drawUnitBadge(c,{royalBadge:'regent',hpRatio:0,relationColor:'#ee606c'});
    if (arrived && !quiet) {
        ring(c,0,1,20,'#f1cb73',2.3,fill);
        ring(c,0,1,22.4,'#bc82f4',1.4,fill);
    }
}

function whispers(c,f) {
    const {source,targets,elapsed:t,quiet}=f;
    c.globalAlpha=1-clamp((t-350)/450);
    if (quiet) {
        ring(c,source.x,source.y,H,'#c38efc',2);
        for (const {tile} of targets) ring(c,tile.x,tile.y,H*.83,'#d7adff',2.5);
        return;
    }
    if (t<160) drawSkyRay(c,skyPass(c,source,prog(t,0,160),true));
    for (let i=0;i<3;i++) {
        const n=prog(t,i*72,550);
        if(n)ring(c,source.x,source.y,H*(.5+n*2.7),'#571780',4*(1-n)+.8);
    }
    for (const target of targets) {
        const {x,y}=target.tile;
        if (t>=160 && t<350) drawSkyRay(c,skyPass(c,target.tile,prog(t,160,190),false));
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

const STRIKES=[200,760,1380], DEFECTION_DURATION=2380;
const recentStrike=t=>STRIKES.findLast(start=>start<=t);

function lightning(c,f) {
    const {source,target,elapsed:t,quiet}=f,{x,y}=target.tile;
    const strike=recentStrike(t), local=t-(strike??t);
    if (quiet) {
        c.globalAlpha*=1-prog(t,2070,310);
        ring(c,source.x,source.y,H,'#c38efc',2);
        if (strike!==undefined) ring(c,x,y,H*.84,local<200?'#c38efc':'#f8d7ff',2+1.3*(1-prog(local,200,260)));
        return;
    }
    if (t<200) drawSkyRay(c,skyPass(c,source,prog(t,0,200),true));
    if (t<600) {
        c.save();c.globalAlpha=.68*Math.sin(Math.PI*t/600);
        c.shadowColor=purple;c.shadowBlur=24;flower(c,source.x,source.y-61,115,'#b673fa');c.restore();
    }
    if(strike!==undefined && local<410) {
        const ray=skyPass(c,target.tile,prog(local,0,200),false);
        if (local<200) drawSkyRay(c,ray);
        const top=skyPass(c,target.tile,0,false).y;
        c.beginPath();c.moveTo(x,top);
        for (let i=1;top+i*26<ray.y;i++) c.lineTo(x+Math.sin(i*51+Math.floor(t/48))*19,top+i*26);
        c.lineTo(x,ray.y);c.shadowColor='#6c1fb2';c.shadowBlur=19;c.strokeStyle='#270432';c.lineWidth=12;c.stroke();
        c.strokeStyle='#ab63f1';c.lineWidth=4;c.stroke();
        c.strokeStyle='#eee0ff';c.lineWidth=1.3;c.stroke();
    }
    if (t>=400) {
        const p=prog(t,900,DEFECTION_DURATION-900);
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

export function createFinaleFx(state,boss,signal) {
    const camera=state._campaignCamera;
    const hud=mountRegentHud(state,boss);
    let active=null,focus=[],shards=null;
    const layers=[
        registerFxLayer('ground',(c,now)=>{
            hud?.sync();
            if(boss.hp>0 && !boss._campaignHidden) drawRegentBacklight(c,boss,now);
            c.save();
            for (const tile of focus) {
                polygon(c,tile.x,tile.y,H+2);c.strokeStyle=gold;c.lineWidth=3;c.stroke();
            }
            c.restore();
        },189),
        registerFxLayer('aboveUnits',c=>{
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
            if(active.kind==='defect' && !active.quiet) {
                const strike=recentStrike(active.elapsed);
                const since=active.elapsed-(strike??active.elapsed)-200;
                if(since>=0&&since<400){const p=since/400,{x,y}=active.target.tile;
                    c.globalAlpha=1-p;ring(c,x,y,18+p*48,purple,3);}
            }
            c.restore();
        },192),
        registerFxLayer('top',c=>{
            if (shards) {
                const {x,y,t,quiet}=shards, p=prog(t,180,740);
                c.save();c.translate(x,y+UNIT_BADGE_CENTER_Y);
                c.globalAlpha=1-prog(t,620,460);
                if(t<180) drawUnitBadge(c,{royalBadge:'regent',hpRatio:0,relationColor:'#ee606c'});
                else if(!quiet) {
                    ring(c,0,0,17+42*p,'#b780e9',2.2*(1-p));
                    for(let i=0;i<12;i++){
                        const a=i*TAU/12,r=8+p*(26+i%3*9);
                        c.save();c.translate(Math.cos(a)*r,Math.sin(a)*r+12*p*p);
                        c.rotate(a+p*2);c.beginPath();c.moveTo(-4,0);c.lineTo(4,-2);c.lineTo(2,4);c.closePath();
                        c.fillStyle=i%3?'#aa73de':'#efc76d';c.fill();c.restore();
                    }
                } else ring(c,0,0,21,'#aa73de',2);
                c.restore();
            }
            if(active?.kind!=='transfer') return;
            c.save();
            returningRegent(c,active);
            c.restore();
        },999)
    ];
    async function perform(kind,ms,fields,step) {
        const effect = active = {kind,elapsed:0,...fields};
        try {
            await animate(ms,t=>{effect.elapsed=t;step?.(t,effect);},signal);
        } finally {
            if(active===effect)active=null;
        }
    }
    return {
        showFocus(tiles) {focus=tiles;},
        async transfer(to,land) {
            const from=getUnitVisualPos(boss), prior={...camera.view};
            const quiet=quietSky();
            const frame=quiet ? null : skyFrame(from,to,prior,88);
            const landAt=quiet?155:980, revealAt=quiet?290:1180;
            let landed=false;
            const restore=()=>{ if (frame && !signal.aborted) Object.assign(camera.view,prior); };
            boss._campaignHidden=true;
            try {
                await perform('transfer',quiet?360:1250,{from,to,quiet,landAt,revealAt},t=>{
                    if (frame) camera.pan(prior,frame,prog(t,0,240));
                    if (!landed && t>=landAt) {
                        landed=true;
                        land();
                    }
                    if (t>=revealAt) delete boss._campaignHidden;
                });
                await boardPainted(signal);
            } finally {
                delete boss._campaignHidden;
            }
            return restore;
        },
        async whisper(targets,effect) {
            let applied=false;
            await perform('whisper',800,{source:boss.tile,targets,quiet:quietSky()},t=>{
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
                        playSound('explosion');
                    }
                });
            } finally {
                delete target._chainFalling;
                if (frame && !signal.aborted) Object.assign(camera.view,prior);
            }
        },
        async defect(target,effect) {
            let strikes=0,impactPlayed=false;
            await perform('defect',DEFECTION_DURATION,{source:boss.tile,target,quiet:quietSky()},t=>{
                const n=STRIKES.filter(start=>start<=t).length;
                if(n>strikes){strikes=n;playSound('lightning');}
                if(!impactPlayed&&t>=STRIKES.at(-1)+200){impactPlayed=true;playSound('explosion');}
                if(t===DEFECTION_DURATION)effect();
            });
        },
        async shatter(position,closingSignal) {
            const cue=shards={...position,t:0,quiet:quietSky()};
            try { await animate(1080,t=>{cue.t=t;},closingSignal); }
            finally { if(shards===cue)shards=null; }
        },
        reset({keepView=false}={}){focus=[];if(!keepView)camera.reset();},
        dispose(){hud?.dispose();layers.forEach(fn=>fn());camera.reset();}
    };
}
