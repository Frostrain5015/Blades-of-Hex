// Ultralight atlas/battle contract. Do not import game rules here.
export const IRIS_MEDAL_UNLOCKS = Object.freeze({
    1: 'iris-01', 5: 'iris-05', 10: 'iris-10', 14: 'iris-14',
    17: 'iris-e1', 18: 'iris-e2', 19: 'iris-e3', 20: 'iris-e4'
});

export function sanitizeIrisMedals(ids, unlocked = Object.keys(IRIS_MEDAL_UNLOCKS).map(Number)) {
    if (!Array.isArray(ids)) return [];
    return [...new Set(ids.map(Number))].filter(id => Object.hasOwn(IRIS_MEDAL_UNLOCKS, id) && unlocked.includes(id)).slice(0, 2);
}
