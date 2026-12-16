import { createTheatreCurtain, playTheatre } from './theatre.js';
import { griffinBattleLines, griffinScenes } from './griffinScript.js';
import { delay } from './sequence.js';

export async function playGriffinOpening(signal) {
    let completed = false, skipped = false;
    const lastCut = griffinScenes.opening.beats.at(-1)?.cut;
    await playTheatre({
        ...griffinScenes.opening,
        signal,
        onSkip: () => { skipped = true; },
        onBeat: beat => { if (beat.cut === lastCut) completed = true; }
    });
    return completed && !skipped && !signal?.aborted;
}

export function playGriffinBreach(signal) {
    return playTheatre({ ...griffinScenes.breach, signal });
}

export function playGriffinOuterTaken(signal) {
    return playTheatre({ ...griffinScenes.outerTaken, signal });
}

export function playGriffinBattleLine(key, signal, { agriusAlive = true } = {}) {
    const raw = griffinBattleLines[key];
    if (!raw?.length) return Promise.resolve();
    const beats = agriusAlive ? raw : raw.map(beat => beat.name === '阿格利乌斯'
        ? { ...beat, name: '马库斯', text: beat.text.replace(/^啧，/, '').replace(/马库斯，/, '各队听令，') }
        : beat);
    return playTheatre({ scene: 'battle', title: '狮鹫门', beats, signal });
}

// From the first post-battle fade through the order and the final report,
// there is never an uncovered frame of the underlying battlefield.
export async function playGriffinEnding(signal, onComplete) {
    if (signal?.aborted) return null;
    if (typeof document === 'undefined') {
        await onComplete?.('north');
        return 'north';
    }
    const sharedCurtain = createTheatreCurtain(signal);
    try {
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
        sharedCurtain.uncover();
    }
}
