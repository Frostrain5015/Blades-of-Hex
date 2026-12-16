import { getUnitBaseType } from './units.js';

export const ATTACK_PRESENTATION = Object.freeze({
    ASSAULT: 'assault',
    FIRE_CANNON: 'fire-cannon',
    FIRE_TRACER: 'fire-tracer',
    FIRE_TORPEDO: 'fire-torpedo',
    FIRE_AIR_STRAFE: 'fire-air-strafe'
});

export const DIVE_STRAFE_FLIGHT = Object.freeze({
    startOffsetX: -380,
    startOffsetY: -300,
    deltaX: 720,
    deltaY: 320,
    firingPathMs: 1350,
    muzzleOffset: 22
});

// 航母扫射的子弹流飞行时长：伤害数字/血条/震屏统一延迟到弹流抵达时刻。
// 本地攻击（gameLogic）与联机重放（main）共用，避免两处各自维护字面量。
export const CARRIER_STRAFE_IMPACT_MS = 780;
export const HEAVY_CANNON_CHARGE_MS = 1100;
export const HEAVY_CANNON_IMPACT_MS = HEAVY_CANNON_CHARGE_MS + 155;

export const STUKA_BOMB_RELEASE_PROGRESS = 0.51;

export const AIRSTRIKE_FLIGHT = Object.freeze({
    startOffsetX: -560,
    endOffsetX: 640,
    durationMs: 2000,
    dropDuration: 0.3
});
export const AIRSTRIKE_TARGET_PROGRESS = -AIRSTRIKE_FLIGHT.startOffsetX
    / (AIRSTRIKE_FLIGHT.endOffsetX - AIRSTRIKE_FLIGHT.startOffsetX);
export const AIRDROP_LANDING_MS = (AIRSTRIKE_TARGET_PROGRESS + AIRSTRIKE_FLIGHT.dropDuration)
    * AIRSTRIKE_FLIGHT.durationMs;
export const AIRSTRIKE_DAMAGED_AA_THRESHOLD = 0.5;
export const AIRSTRIKE_DAMAGED_START_PROGRESS = 0.5;

export function isAirstrikeDamagedByAntiAir(antiAirReduction) {
    const value = Number(antiAirReduction);
    return Number.isFinite(value) && value > AIRSTRIKE_DAMAGED_AA_THRESHOLD + 1e-6;
}

export function shouldRenderAirstrikeEngineFire(fx, progress, resolvedAntiAir = fx?.antiAir) {
    if (!fx || fx.type === 'airdrop') return false;
    const t = Number(progress);
    if (!Number.isFinite(t) || t < AIRSTRIKE_DAMAGED_START_PROGRESS || t >= 1) return false;
    return isAirstrikeDamagedByAntiAir(resolvedAntiAir);
}

export function getAirstrikePassPlanePosition(targetX, targetY, progress) {
    const t = Math.min(1, Math.max(0, Number(progress) || 0));
    const startX = targetX + AIRSTRIKE_FLIGHT.startOffsetX;
    const endX = targetX + AIRSTRIKE_FLIGHT.endOffsetX;
    return {
        x: startX + t * (endX - startX),
        y: targetY - 80,
        angle: 0
    };
}


export function createAirdropPass(tiles) {
    const row = [...tiles].sort((a,b) => a.x-b.x);
    if (!row.length) return null;
    const startX = row[0].x + AIRSTRIKE_FLIGHT.startOffsetX;
    const endX = row.at(-1).x + AIRSTRIKE_FLIGHT.endOffsetX;
    const travelMs = AIRSTRIKE_FLIGHT.durationMs + Math.min(450,row.at(-1).x-row[0].x);
    const dropMs = AIRSTRIKE_FLIGHT.durationMs * AIRSTRIKE_FLIGHT.dropDuration;
    const release = x => (x-startX) / (endX-startX) * travelMs;
    return {
        startX, endX, travelMs, y:row[0].y-80, dropMs,
        duration:Math.max(travelMs,release(row.at(-1).x)+dropMs+80),
        stops:row.map(({q,r,x,y})=>({q,r,x,y,dropAtMs:release(x)}))
    };
}

// Scripted reprise: fixed longitudinal approach with a leader and two
// wingmen. Slot the left/right aircraft by actual impact coordinates.
export function createBombardmentWedge(tiles,bounds,impactMs) {
    if(tiles.length!==3)return null;
    const leftToRight=[...tiles].sort((a,b)=>a.x-b.x||a.y-b.y);
    const centerX=(bounds.left+bounds.right)/2;
    const startY=bounds.top-50,endY=bounds.bottom+150;
    return new Map(leftToRight.map((tile,index)=>[tile,{
        slot:index-1,centerX,startY,endY,releaseMs:Math.max(0,impactMs-365),impactMs,
        duration:AIRSTRIKE_FLIGHT.durationMs
    }]));
}

export function getBombardmentWedgePosition(wing,elapsed) {
    const p=Math.max(0,Math.min(1,elapsed/wing.duration));
    return {
        x:wing.centerX+(p-.5)*64+wing.slot*81,
        y:wing.startY+(wing.endY-wing.startY)*p-(wing.slot?70:0),
        angle:Math.atan2(wing.endY-wing.startY,64)
    };
}

export function getWedgeBombPosition(wing,x,y,elapsed) {
    const p=Math.max(0,Math.min(1,(elapsed-wing.releaseMs)/(wing.impactMs-wing.releaseMs)));
    const from=getBombardmentWedgePosition(wing,wing.releaseMs);
    const glide=p*p*(3-2*p);
    return { x:from.x+(x-from.x)*glide, y:from.y+(y-from.y)*p-62*p*(1-p), p };
}

export function isUnitWaitingForAirdrop(unit, now) {
    return unit._airdropWaiting || unit._airdropLandAt > now;
}

export function getStukaFlightPosition(targetX, targetY, boardWidth, progress) {
    const diveEnd = 0.65;
    const entryX = -48;
    const exitX = boardWidth + 48;
    const lowX = targetX - 18;
    const lowY = targetY - 20;
    const diving = progress <= diveEnd;
    const p = Math.max(0, Math.min(1, diving ? progress / diveEnd : (progress - diveEnd) / (1 - diveEnd)));
    const startX = diving ? entryX : lowX;
    const endX = diving ? lowX : exitX;
    const y = lowY - (lowY + 52) * (diving ? (1 - p) ** 2 : p ** 2);
    const slopeY = 2 * (lowY + 52) * (diving ? 1 - p : -p);
    return { x: startX + (endX - startX) * p, y, angle: Math.atan2(slopeY, endX - startX) };
}

export function getDiveStrafePlanePosition(targetX, targetY, elapsedMs) {
    const flight = DIVE_STRAFE_FLIGHT;
    const progress = Math.min(1, Math.max(0, Number(elapsedMs) / flight.firingPathMs));
    return {
        x: targetX + flight.startOffsetX + flight.deltaX * progress,
        y: targetY + flight.startOffsetY + flight.deltaY * progress,
        angle: Math.atan2(flight.deltaY, flight.deltaX)
    };
}

/** Returns the animated aircraft muzzle position for a dive-strafe tracer. */
export function getDiveStrafeMuzzlePosition(targetX, targetY, elapsedMs) {
    const flight = DIVE_STRAFE_FLIGHT;
    const plane = getDiveStrafePlanePosition(targetX, targetY, elapsedMs);
    return {
        x: plane.x + Math.cos(plane.angle) * flight.muzzleOffset,
        y: plane.y + Math.sin(plane.angle) * flight.muzzleOffset
    };
}

function readAttackSource(source) {
    if (typeof source === 'string') return { type: source, isDrone: source === 'drone' };
    if (!source || typeof source !== 'object') return { type: '', isDrone: false };
    return {
        type: source.attackerType ?? source.type ?? '',
        isDrone: Boolean(source.attackerIsDrone ?? source._isDrone)
    };
}

/**
 * Single presentation classifier shared by local attacks, remote replay and
 * route previews. It describes visuals only and never changes attack rules.
 */
function classifyCombatAttack({ type, isDrone }) {
    const baseType = getUnitBaseType(type) || type;
    if (baseType === 'submarine') return ATTACK_PRESENTATION.FIRE_TORPEDO;
    if (baseType === 'carrier') return ATTACK_PRESENTATION.FIRE_AIR_STRAFE;
    if (isDrone || type === 'cpc_guerrilla' || baseType === 'drone' || baseType === 'mgNest' || baseType === 'destroyer') return ATTACK_PRESENTATION.FIRE_TRACER;
    if (baseType === 'archer' || baseType === 'warship' || baseType === 'shoreBattery') return ATTACK_PRESENTATION.FIRE_CANNON;
    return ATTACK_PRESENTATION.ASSAULT;
}

export function classifyAttackPresentation(source) {
    const attack = readAttackSource(source);
    return attack.type === 'us_marine' ? ATTACK_PRESENTATION.FIRE_TRACER : classifyCombatAttack(attack);
}

export function isRangedCombatAttack(source) {
    return classifyCombatAttack(readAttackSource(source)) !== ATTACK_PRESENTATION.ASSAULT;
}

export function isRangedAttackPresentation(source) {
    return classifyAttackPresentation(source) !== ATTACK_PRESENTATION.ASSAULT;
}

export function operationArrowStyleForAttacker(source) {
    return isRangedAttackPresentation(source) ? 'fire' : 'assault';
}
