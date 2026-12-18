// Only an illustrated, opaque scene with no live staging can own a cover.
// Battle strips and partial/fading curtains never register as opaque.
const paintedCovers = new Set();

export function registerOpaqueTheatre(host) {
    paintedCovers.add(host);
    return () => paintedCovers.delete(host);
}

export function isBattlefieldCovered() {
    for (const host of paintedCovers) if (host.isConnected) return true;
    return false;
}
