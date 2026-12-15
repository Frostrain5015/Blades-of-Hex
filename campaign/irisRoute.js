import { runtimeConfig } from '../js/runtimeConfig.js';

// Both the atlas and a running battle stay at the same public route. Static
// itch builds live under an arbitrary prefix and have no rewrite middleware.
export const irisLobbyUrl = runtimeConfig.isItch ? './iris-blood.html' : '/iris-blood';
export const mainLobbyUrl = runtimeConfig.isItch ? './index.html' : '/';

export function irisBattleUrl(id) {
    const entry = runtimeConfig.isItch ? './index.html' : irisLobbyUrl;
    return entry + '?stage=' + encodeURIComponent(id);
}

export function requestedIrisStage(url) {
    if (!runtimeConfig.isItch && !/^\/(iris-blood|irisblood)\/?$/.test(url.pathname)) return null;
    return url.searchParams.get('stage');
}
