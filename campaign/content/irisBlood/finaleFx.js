import { HEX_SIZE as H } from '../../../js/config.js';
import { particles, VisualParticle } from '../../../js/effects.js';
import { registerFxLayer } from '../../../js/fxRegistry.js';
import { playSound, preloadSound } from '../../../js/audio.js';
import { drawUnitBadge, UNIT_BADGE_CENTER_Y, UNIT_BADGE_RADIUS } from '../../../js/unitBadgeRenderer.js';
import { settings } from '../../../js/settingsRuntime.js';
import { getUnitVisualPos } from '../../../js/unitRenderer.js';
import { animate } from './sequence.js';
import { TAU, clamp, gold, polygon, ring } from './royalFx.js';
import { quietSky, skyFrame, skyPass, drawSkyRay } from './skyFlight.js';
import { planEdict, drawEdict } from './edictFx.js';
import { planPillars, drawRegencyPillars, PILLAR_RELEASE, PILLAR_IMPACT,
    PILLAR_END, SMOKE_END, PILLAR_DURATION } from './regencyPillarFx.js';
import { mountRegentHud } from './regentHud.js';
import { drawRegentRupture, preloadRegentFlames, REGENT_RING_MS } from './regentRuptureFx.js';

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

export function createFinaleFx(state,boss,signal) {
    const camera=state._campaignCamera;
    const hud=mountRegentHud(state,boss);
    let active=null,focus=[],shards=null,lastStand=null;
    const ruptures=new Set();
    preloadSound('regentImpact');
    preloadSound('lightning');
    preloadRegentFlames();
    function soundOnContact(cue) {
        if (!cue.contactPending || signal.aborted) return;
        cue.contactPending=false;
        playSound('regentImpact',{requireReady:true});
    }
    const layers=[
        registerFxLayer('ground',(c,now)=>{
            hud?.sync();
            if(boss.hp>0 && !boss._campaignHidden) drawRegentBacklight(c,boss,now);
            c.save();
            for (const tile of focus) {
                polygon(c,tile.x,tile.y,H+2);c.strokeStyle=gold;c.lineWidth=3;c.stroke();
            }
            c.restore();
            // Flame fronts, including their highest tongues, pass behind
            // portraits as well as pieces and flags.
            for(const wave of ruptures){
                c.save();drawRegentRupture(c,wave.cast,wave.elapsed,wave.quiet);soundOnContact(wave);c.restore();
            }
        },189),
        registerFxLayer('underUnits',c=>{
            if(active?.kind!=='defect') return;
            // Put the violet contact flash behind the newly purple badges,
            // pole and actual WebGL cloth so the change reads on this frame.
            c.save();
            drawRegentRupture(c,active.area,active.elapsed-(active.areaAt??PILLAR_IMPACT),active.cast.quiet);
            drawRegencyPillars(c,active.cast,active.elapsed);
            soundOnContact(active);
            c.restore();
        },190),
        registerFxLayer('aboveUnits',c=>{
            if(active?.kind!=='chain') return;
            c.save();
            drawEdict(c,active.cast,active.elapsed);
            soundOnContact(active);
            c.restore();
        },191),
        registerFxLayer('preFog',(c)=>{
            if (!active)return;
            c.save();
            if(active.kind==='whisper')whispers(c,active);
            c.restore();
        },192),
        registerFxLayer('top',c=>{
            if (lastStand) {
                // Only an extinguished portrait token, never a live or targetable unit.
                c.save(); c.translate(lastStand.x,lastStand.y);
                c.globalAlpha*=lastStand.opacity;
                drawUnitBadge(c,{royalBadge:'regent',hpRatio:0,relationColor:'#584754',campColor:'#382737'});
                c.restore();
            }
            if (shards) {
                const {x,y,t,quiet}=shards, p=prog(t,180,740);
                c.save();c.translate(x,y+UNIT_BADGE_CENTER_Y);
                c.globalAlpha=1-prog(t,620,460);
                if(t>=180 && !quiet) {
                    ring(c,0,0,17+42*p,'#b780e9',2.2*(1-p));
                    for(let i=0;i<12;i++){
                        const a=i*TAU/12,r=8+p*(26+i%3*9);
                        c.save();c.translate(Math.cos(a)*r,Math.sin(a)*r+12*p*p);
                        c.rotate(a+p*2);c.beginPath();c.moveTo(-4,0);c.lineTo(4,-2);c.lineTo(2,4);c.closePath();
                        c.fillStyle=i%3?'#aa73de':'#efc76d';c.fill();c.restore();
                    }
                } else if(t>=180) ring(c,0,0,21,'#aa73de',2);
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
        async chain(target,effect,splash=[]) {
            if (signal.aborted) return;
            const prior={...camera.view};
            const cast=planEdict(getUnitVisualPos(boss),getUnitVisualPos(target),prior);
            cast.splash=splash;
            const {frame,impact,duration}=cast;
            const restore=()=>Object.assign(camera.view,prior);
            signal.addEventListener('abort',restore,{once:true});
            target._edictCasting=true;
            try {
                await perform('chain',duration,{cast},(t,cue)=>{
                    if (frame) {
                        if (t<impact) camera.pan(prior,frame,prog(t,0,impact));
                        else camera.pan(frame,prior,prog(t,duration-220,220));
                    }
                    if (t<impact) return;
                    if (cast.struckAt==null) {
                        // A slow frame still gets the leading blow at full power.
                        cast.struckAt=t;
                        effect();
                        cue.contactPending=t<duration;
                    }
                    // One short downward impulse in logical pixels. The bolt and
                    // the board travel together; no random follow-up shake.
                    if (!cast.quiet && !signal.aborted) {
                        const p=prog(t,cast.struckAt,110);
                        camera.view.dy=prior.dy+(settings.screenShake ? 3.4*Math.cos(TAU*p)*(1-p)**2 : 0);
                    }
                });
            } finally {
                delete target._edictCasting;
                signal.removeEventListener('abort',restore);
                if (!signal.aborted) restore();
            }
        },
        async defect(targets,onImpact,area=null) {
            if ((!targets.length && !area?.tiles.length) || signal.aborted) return;
            const prior={...camera.view};
            const cast=planPillars(getUnitVisualPos(boss),targets.map(getUnitVisualPos),prior);
            const {frame}=cast;
            const restore=()=>Object.assign(camera.view,prior);
            if (frame) signal.addEventListener('abort',restore,{once:true});
            let struck=false;
            try {
                await perform('defect',PILLAR_DURATION,{cast,area},(t,cue)=>{
                    cue.elapsed=t;
                    // A dropped frame may cross the whole reveal. Keep one
                    // framed paint of the purple units beneath their shafts
                    // whenever the clip has not already passed completely.
                    if (!struck && !cast.quiet && t>=PILLAR_END-82 && t<PILLAR_DURATION) {
                        // The large skip must still get an interpretable frame
                        // with the newly purple flag clear of the shaft.
                        cue.elapsed=PILLAR_IMPACT+175;
                    }
                    if (frame) {
                        if(t<PILLAR_RELEASE) camera.pan(prior,frame,prog(t,0,PILLAR_RELEASE));
                        else camera.pan(frame,prior,prog(cue.elapsed,SMOKE_END,PILLAR_DURATION-SMOKE_END));
                    }
                    if (!struck && t>=PILLAR_IMPACT && !signal.aborted) {
                        struck=true;
                        cue.areaAt=cue.elapsed;
                        // The mark and faction change run in the same stack as
                        // the contact frame, before either the badge or flag paints.
                        onImpact();
                        cue.contactPending=t<PILLAR_DURATION;
                    }
                });
            } finally {
                signal.removeEventListener('abort',restore);
                if (frame && !signal.aborted) restore();
            }
        },
        rupture(cast,onRing) {
            if (signal.aborted || cast.lastMechanical<0) return Promise.resolve();
            const wave={cast,elapsed:0,quiet:quietSky(),contactPending:true};
            const duration=cast.lastMechanical*REGENT_RING_MS+650;
            let last=-1, finish;
            const mechanical=new Promise(resolve=>{finish=resolve;});
            ruptures.add(wave);
            void animate(duration,t=>{
                wave.elapsed=t;
                const index=Math.min(cast.lastMechanical,Math.floor(t/REGENT_RING_MS));
                // If a frame jumps over two boundaries, consume each exactly
                // once, even though the earliest flames may already fade.
                for(;last<index;){
                    const ring=cast.rings[++last];
                    if (ring && (ring.tiles.length || ring.edges.length) && !signal.aborted)onRing(ring,last);
                }
                if(t>=cast.lastMechanical*REGENT_RING_MS+160) finish();
            },signal).finally(()=>{ruptures.delete(wave);finish();});
            return mechanical;
        },
        async shatter(position,closingSignal) {
            lastStand={...position,opacity:.8};
            closingSignal.addEventListener('abort',()=>{lastStand=null;},{once:true});
            const cue=shards={...position,t:0,quiet:quietSky()};
            try { await animate(1080,t=>{cue.t=t;},closingSignal); }
            finally { if(shards===cue)shards=null; }
        },
        async extinguish(closingSignal,reduced,duration) {
            const token=lastStand;
            if (!token) return;
            try {
                if (!reduced) await animate(duration,t=>{token.opacity=.8*(1-prog(t,duration*.4,duration*.6));},closingSignal);
            } finally {
                if (lastStand===token) lastStand=null;
            }
        },
        reset({keepView=false}={}){focus=[];ruptures.clear();if(!keepView)camera.reset();},
        dispose(){hud?.dispose();layers.forEach(fn=>fn());camera.reset();}
    };
}
