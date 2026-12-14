// A stage owns exactly one cancellable timeline. The turn loop awaits its
// live tail, including nested beats triggered by combat on the scripted turn.
export function createSequence(state) {
    const controller = new AbortController();
    const { signal } = controller;
    let cover, tail, hardLocks = 0;
    function keys(event) {
        if (!document.querySelector('.iris-theatre')) {
            event.stopImmediatePropagation();
            event.preventDefault();
        }
    }
    function lock() {
        hardLocks++;
        if (hardLocks > 1) return;
        state._campaignInputLock = true;
        if (typeof document === 'undefined' || cover) return;
        cover = document.createElement('div');
        cover.className = 'iris-sequence-lock';
        cover.style.cssText = 'position:fixed;inset:0;z-index:2147483644;cursor:wait;touch-action:none';
        document.body.append(cover);
        window.addEventListener('keydown',keys,true);
    }
    function unlock(all = false) {
        if (!hardLocks) return;
        hardLocks = all ? 0 : hardLocks - 1;
        if (hardLocks) return;
        if (cover) { cover.remove(); cover = null; window.removeEventListener('keydown',keys,true); }
        delete state._campaignInputLock;
    }
    // A dialogue or directed camera shot *inside* a scripted turn needs its
    // own hard lock. Do not enqueue it behind the turn that is awaiting it.
    async function cinematic(action) {
        if (signal.aborted) return;
        lock();
        try { return await action(signal); }
        finally { unlock(); }
    }
    function run(action, { allowInspection = false } = {}) {
        if (signal.aborted) return Promise.resolve();
        // Both kinds keep the sequence tail: ending a turn / issuing orders
        // is not the same permission as looking around the board.
        if (!allowInspection) lock();
        const job = (tail || Promise.resolve()).then(() => !signal.aborted && action(signal))
            .finally(() => {
                if (!allowInspection) unlock();
                if (state._campaignSequence === job) delete state._campaignSequence;
                if (tail === job) tail = null;
            });
        state._campaignSequence = tail = job;
        return job;
    }
    function cancel() {
        controller.abort();
        unlock(true);
        if (state._campaignSequence === tail) delete state._campaignSequence;
    }
    return { signal, run, cinematic, cancel };
}

// Drive cutoffs from elapsed wall time, not an assumed refresh rate. Missing
// the last frame on a slow client must not skip the gameplay side effects.
export function animate(duration, update, signal) {
    if (signal?.aborted) return Promise.resolve();
    if (typeof requestAnimationFrame === 'undefined') { update(duration); return Promise.resolve(); }
    return new Promise(resolve => {
        const start = performance.now();
        let id;
        function stop() {
            cancelAnimationFrame(id); signal?.removeEventListener('abort',stop); resolve();
        }
        function frame(time) {
            if (signal?.aborted) return stop();
            const elapsed = Math.min(duration, Math.max(0,time-start));
            update(elapsed);
            if (elapsed < duration) id = requestAnimationFrame(frame);
            else stop();
        }
        signal?.addEventListener('abort',stop,{once:true});
        frame(start);
    });
}

export function delay(ms, signal) {
    if (signal?.aborted || typeof window === 'undefined') return Promise.resolve();
    return new Promise(resolve => {
        const timer = setTimeout(finish,ms);
        function finish() { clearTimeout(timer); signal?.removeEventListener('abort',finish); resolve(); }
        signal?.addEventListener('abort',finish,{once:true});
    });
}
