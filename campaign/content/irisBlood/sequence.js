// A stage owns exactly one cancellable timeline. The turn loop awaits its
// live tail, including nested beats triggered by combat on the scripted turn.
export function createSequence(state) {
    const controller = new AbortController();
    const { signal } = controller;
    let cover, tail;
    function keys(event) {
        if (!document.querySelector('.iris-theatre')) {
            event.stopImmediatePropagation();
            event.preventDefault();
        }
    }
    function lock() {
        state._campaignInputLock = true;
        if (typeof document === 'undefined' || cover) return;
        cover = document.createElement('div');
        cover.className = 'iris-sequence-lock';
        cover.style.cssText = 'position:fixed;inset:0;z-index:2147483644;cursor:wait;touch-action:none';
        document.body.append(cover);
        window.addEventListener('keydown',keys,true);
    }
    function release() {
        if (cover) { cover.remove(); cover = null; window.removeEventListener('keydown',keys,true); }
        if (state._campaignSequence === tail) {
            delete state._campaignSequence;
            delete state._campaignInputLock;
        }
    }
    function run(action) {
        if (signal.aborted) return Promise.resolve();
        lock();
        const job = (tail || Promise.resolve()).then(() => !signal.aborted && action(signal))
            .finally(() => { if (tail === job) release(); });
        state._campaignSequence = tail = job;
        return job;
    }
    function cancel() { controller.abort(); release(); }
    return { signal, run, cancel };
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
