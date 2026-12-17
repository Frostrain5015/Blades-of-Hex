import { createTheatreCurtain, playTheatre } from './theatre.js';
import { griffinBattleLines, griffinScenes } from './griffinScript.js';
import { animate, delay } from './sequence.js';
import { registerFxLayer } from '../../../js/fxRegistry.js';
import { BOARD_RULES } from '../../../rules/constants.js';

export function playGriffinOpening(signal) {
    return playTheatre({ ...griffinScenes.opening, signal });
}

export function playGriffinBreach(signal) {
    return playTheatre({ ...griffinScenes.breach, signal });
}

export function playGriffinOuterTaken(signal) {
    return playTheatre({ ...griffinScenes.outerTaken, signal });
}

export function playGriffinBattleLine(key, signal, { agriusAlive = true, leadOnly = false } = {}) {
    const raw = leadOnly ? griffinBattleLines[key]?.slice(0,1) : griffinBattleLines[key];
    if (!raw?.length) return Promise.resolve();
    const beats = agriusAlive ? raw : raw.map(beat => beat.name === '阿格利乌斯'
        ? { ...beat, name: '马库斯', text: beat.text.replace(/^啧，/, '').replace(/马库斯，/, '各队听令，') }
        : beat);
    return playTheatre({ scene: 'battle', title: '狮鹫门', beats, signal });
}

// A tiny unarmed party in the colours of the guard. This is foreground
// artwork only: no unit, new badge, health bar, or change of territory.
function drawLitter(c, {x,y,angle,stride}) {
    c.save();
    c.translate(x,y);
    c.rotate(angle);
    c.lineCap='round';
    const oval = (x,y,w,h,colour) => {
        c.fillStyle=colour;
        c.beginPath(); c.ellipse(x,y,w,h,0,0,2*Math.PI); c.fill();
    };
    oval(0,1,21,12,'#24182455');
    for (const side of [-1,1]) {
        for (const edge of [-1,1]) {
            const u=edge*12, v=side*9;
            const step=side*edge*stride;
            oval(u+step,v,4.4,4.1,'#2c2135');
            oval(u+step-.4,v,3.8,3.5,'#785175');
            oval(u+step+1,v,2.6,2.7,'#49334b');
            oval(u+step+1.6,v-.5,1.9,2,'#dec2a1');
        }
        c.fillStyle='#493027'; c.fillRect(-19,side*5-1.2,38,2.4);
        c.fillStyle='#d6a566'; c.fillRect(-18.5,side*5-.7,37,1);
    }
    c.fillStyle='#dfc8a5'; c.fillRect(-13,-4.6,26,9.2);
    oval(-1,0,10.4,4,'#fff5db');
    oval(8.4,0,3.2,3.3,'#4c3941');
    oval(8.7,.3,2.4,2.3,'#d7b095');
    c.strokeStyle='#bf9771'; c.lineWidth=.85;
    for (const x of [-6,-1,4]) {
        c.beginPath(); c.moveTo(x-1,-4); c.quadraticCurveTo(x+1,-1,x,3.8); c.stroke();
    }
    c.restore();
}

// Stay on the actual board: Varo can fall well away from his barracks and
// Marcus can still be aboard ship. Neither actor is spawned or moved here.
function gateAtDawn({camera, sites, bridge, fallen, marcus, varoHeard, reduced}, signal) {
    const {barracks, outwork} = sites;
    const east = bridge.at(-1);
    const steps = {x:outwork.x+(bridge[0].x-outwork.x)*.36, y:outwork.y};
    const turn = Math.atan2(east.y-barracks.y,east.x-barracks.x);
    const at = fallen || barracks;
    const pose = (tile, zoom) => ({x:tile.x, y:tile.y+48, zoom});
    const shared = marcus ? {
        x:(marcus.x+at.x)/2, y:(marcus.y+at.y)/2+48,
        zoom:Math.min(1.52, 680/Math.max(1,Math.abs(marcus.x-at.x)), 430/Math.max(1,Math.abs(marcus.y-at.y)))
    } : pose(at,1.52);
    const move = (to, duration, light) => {
        const from = {...camera.view};
        return animate(duration, elapsed => {
            camera.pan(from,to,elapsed/duration);
            light?.(elapsed/duration);
        }, signal);
    };
    // Dawn spreads from the east bank while the litter crosses to the gate.
    // This pass is scoped to the shot and stays in place until the cut to art.
    let dawn = 0, litter;
    const dispose = registerFxLayer('top', c => {
        if (!dawn) return;
        const a = camera.unproject(0,0);
        const b = camera.unproject(BOARD_RULES.logicalWidth, BOARD_RULES.logicalHeight);
        const light = c.createLinearGradient(b.x,a.y,a.x,b.y);
        light.addColorStop(0,'#ffe3a6');
        light.addColorStop(.55,'#ffc78170');
        light.addColorStop(1,'#ffc78100');
        c.save();
        c.globalAlpha *= .34*dawn;
        c.fillStyle = light;
        c.fillRect(a.x,a.y,b.x-a.x,b.y-a.y);
        c.restore();
        if (litter) drawLitter(c,litter);
    },200);
    if (reduced) camera.reset();
    return {
        dispose,
        scene: {
            ...griffinScenes.boardClosing, signal,
            beats: [...(varoHeard ? [] : griffinBattleLines.varoFallen), ...griffinScenes.boardClosing.beats],
            async onBeat({cut}) {
                if (reduced) {
                    if (cut==='steps') { dawn=1; litter={...steps,angle:Math.PI,stride:0}; }
                    return;
                }
                if (cut==='varo-fallen-1') return move(pose(at,1.86),650);
                if (cut==='varo-fallen-2') return move(shared,770);
                if (cut==='steps') {
                    await move(pose(barracks,1.61),690,p=>{dawn=.32*p;});
                    if (signal.aborted) return;
                    // Follow the road to the east abutment, then the actual
                    // bridge back to the gate rather than crossing open water.
                    const from={...camera.view}, to=pose(outwork,1.78);
                    await animate(2960,t=>{
                        const p=t/2960;
                        const leg=p<.4 ? barracks : east, end=p<.4 ? east : steps;
                        const f=p<.4 ? p/.4 : (p-.4)/.6;
                        const bend=Math.max(0,Math.min(1,(p-.35)/.1));
                        litter={x:leg.x+(end.x-leg.x)*f, y:leg.y+(end.y-leg.y)*f,
                            angle:turn+(Math.PI-turn)*bend,stride:.65*Math.sin(16*Math.PI*p)};
                        camera.pan(from,to,p);
                        dawn=.32+.68*p;
                    },signal);
                }
            }
        }
    };
}

// From the first post-battle fade through the order and the final report,
// there is never an uncovered frame of the underlying battlefield.
export async function playGriffinEnding(signal, onComplete, board) {
    if (signal?.aborted) return null;
    if (typeof document === 'undefined') {
        await onComplete?.('north');
        return 'north';
    }
    const sharedCurtain = createTheatreCurtain(signal);
    const dawn = board && gateAtDawn(board,signal);
    try {
        if (dawn) await playTheatre(dawn.scene);
        if (signal?.aborted) return null;
        await playTheatre({ ...griffinScenes.closing, signal, sharedCurtain,
            onBeat: beat => beat.cut === 'last' ? delay(850, signal) : undefined
        });
        if (signal?.aborted) return null;
        const route = await playTheatre({ ...griffinScenes.orders, signal, sharedCurtain });
        if (!route || signal?.aborted) return null;
        await onComplete?.(route);
        if (!signal?.aborted) await sharedCurtain.fade(0);
        return route;
    } finally {
        dawn?.dispose();
        sharedCurtain.uncover();
    }
}
