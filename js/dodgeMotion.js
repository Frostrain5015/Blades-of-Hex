// Per-board, presentation-only. Replacing a board drops all its afterimages;
// snapshots can replace Unit objects without making a different occupant dodge.
const windows = new WeakMap();
export const DODGE_TAIL_MS = 245;
function boardKey(state) { return state?.tiles || state; }
export function queueDodgeMotion(state, id, contactAt, durationMs = DODGE_TAIL_MS) {
    const key = boardKey(state);
    if (!key || id == null || !Number.isFinite(contactAt)) return;
    let map = windows.get(key);
    if (!map) windows.set(key, map = new Map());
    const duration = Number.isFinite(durationMs) ? Math.max(100, Math.min(6000, durationMs)) : DODGE_TAIL_MS;
    const now = performance.now();
    const pending = (map.get(id) || []).filter(w => w.end > now && w.start !== contactAt);
    pending.push({ start: contactAt, end: contactAt + duration });
    map.set(id, pending.slice(-12));
}
function smoothstep(x) { return x*x*(3-2*x); }
export function sampleDodgeMotion(state, id, now, reduced = false) {
    const map = windows.get(boardKey(state));
    const hits = map?.get(id);
    if (!hits) return null;
    let k = 0, alive = false;
    for (const {start, end} of hits) {
        if (end <= now) continue;
        alive = true;
        if (start > now) continue;
        const total = end-start;
        const enter = Math.min(51, total*.25);
        const exit = Math.min(101, total*.38);
        // At contact the silhouette slips immediately; arrival and return use different easing.
        const a = Math.min(1, (now-start)/enter);
        const b = Math.min(1, (end-now)/exit);
        k = Math.max(k, (1 - .80*(1-a)**3)*smoothstep(b));
    }
    if (!alive) map.delete(id);
    return k > 0 ? { dx: (reduced ? 2.1 : 7.1)*k, alpha: 1-.60*k,
        echo: (reduced ? .045 : .14)*k, rim:.27*k } : null;
}
