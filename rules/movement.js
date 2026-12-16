// Pure surface and hydrography movement rules shared by BFS, AI and final
// execution validation. Presentation code must not duplicate these checks.
import { HEX_NEIGHBORS } from './hex.js';
import { canonicalRiverSegmentKey } from './hydrography.js';
import { canonicalHexEdgeKey, getTileSurface, isCampaignBridgeDeckTile, isLandTile, isLandTravelTile, isWaterTile, SURFACE_KIND, tileCoordinateKey } from './surfaces.js';
import { UNIT_CONFIG } from './units.js';
import { isRiverSegmentFlooded } from './riverGate.js';

export const MOVEMENT_DOMAIN = Object.freeze({
    LAND: 'land',
    NAVAL: 'naval',
    AMPHIBIOUS: 'amphibious'
});

export const MOVEMENT_DOMAINS = Object.freeze(Object.values(MOVEMENT_DOMAIN));

export const RIVER_MOVEMENT = Object.freeze({
    STREAM_EXTRA_COST: 1,
    FORD_EXTRA_COST: 2
});

export const TRANSPORT_RULES = Object.freeze({
    speedCap: 4,
    baseAttack: 20,
    baseDefense: -0.25,
    deepWaterBaseDefense: -0.50,
    range: 1,
    effectLabel: '运输状态',
    effectIcon: '⚓',
    effectDescription: '正处于海洋地块，攻击力下降至20，防御力下降至-25%',
    deepWaterEffectDescription: '正处于深水地块，攻击力下降至20，防御力下降至-50%'
});
export const TRANSPORT_SPEED_CAP = TRANSPORT_RULES.speedCap;

function isPlayableTile(tile) {
    return !!tile && tile.renderOnly !== true && tile.playable !== false;
}

export function normalizeMovementDomain(domain) {
    return MOVEMENT_DOMAINS.includes(domain) ? domain : MOVEMENT_DOMAIN.LAND;
}

export function getUnitMovementDomain(unitOrType) {
    if (typeof unitOrType === 'string') {
        return normalizeMovementDomain(UNIT_CONFIG[unitOrType]?.movementDomain);
    }
    const type = unitOrType?.type;
    return normalizeMovementDomain(
        unitOrType?.movementDomain
        ?? unitOrType?.config?.movementDomain
        ?? UNIT_CONFIG[type]?.movementDomain
    );
}

export function isEmbarkableLandUnit(unitOrType) {
    const type = typeof unitOrType === 'string' ? unitOrType : unitOrType?.type;
    const config = typeof unitOrType === 'object' && unitOrType?.config
        ? unitOrType.config
        : UNIT_CONFIG[type];
    return normalizeMovementDomain(config?.movementDomain) === MOVEMENT_DOMAIN.LAND
        && Number(config?.speed) > 0
        && type !== 'drone';
}

export function areCommanderMechanicsSuppressed(unit) {
    return unit?.isEmbarked === true && isEmbarkableLandUnit(unit);
}

/** An explicit second action lets a landed unit attack without bypassing
 * transport restrictions, terrain rules or other control effects. */
export function clearLandingAttackLock(unit) {
    if (!unit?._transportTransitionedThisTurn || unit.isEmbarked || !isEmbarkableLandUnit(unit)
        || !unit.tile || !isLandTravelTile(unit.tile)) return false;
    unit._transportTransitionedThisTurn = false;
    return true;
}

export function getUnitCombatRange(unit) {
    if (unit?.isEmbarked === true && isEmbarkableLandUnit(unit)) return TRANSPORT_RULES.range;
    return Math.max(1, (Number(unit?.config?.range) || 1) + (Number(unit?._rankPanelRangeBonus) || 0));
}

export function getTransportBaseDefense(unit) {
    if (unit?.isEmbarked !== true || !isEmbarkableLandUnit(unit)) return null;
    return getTileSurface(unit.tile) === SURFACE_KIND.DEEP_WATER
        ? TRANSPORT_RULES.deepWaterBaseDefense
        : TRANSPORT_RULES.baseDefense;
}

export function isBoardWallBetween(state, fromTile, toTile) {
    return state?._campaignBlockedEdges?.has(canonicalHexEdgeKey(fromTile,toTile)) === true;
}

function touchesBridgeDeck(fromTile,toTile) {
    return isCampaignBridgeDeckTile(fromTile) || isCampaignBridgeDeckTile(toTile);
}

function isDeckLane(fromTile,toTile) {
    return fromTile?._campaignBridgeLinks?.has(tileCoordinateKey(toTile))===true
        || toTile?._campaignBridgeLinks?.has(tileCoordinateKey(fromTile))===true;
}

function usesDryDeck(unitOrType,fromTile,toTile) {
    if (!touchesBridgeDeck(fromTile,toTile)) return false;
    const type=typeof unitOrType==='string'?unitOrType:unitOrType?.type;
    return type!=='drone' && !unitOrType?._isDrone && getUnitMovementDomain(unitOrType)!==MOVEMENT_DOMAIN.NAVAL;
}

export function canUnitAssaultOccupiedTile(unit, targetTile, state = null) {
    return !!unit && !!targetTile && !isBoardWallBetween(state,unit.tile,targetTile)
        && (!usesDryDeck(unit,unit.tile,targetTile) || isDeckLane(unit.tile,targetTile));
}

export function isPortTile(tile, state = null) {
    if (!isPlayableTile(tile)) return false;
    if (tile.isPort === true) return true;
    return state?.portTiles?.has?.(tileCoordinateKey(tile)) === true;
}

/**
 * Movement-surface check: port tiles count as water so that naval domain
 * never gets a surface bridge to adjacent land tiles.  The tile's visual
 * surface (land with port buildings) is intentionally unchanged.
 */
export function isMovementWaterTile(tile, state = null) {
    return isWaterTile(tile) || isPortTile(tile, state);
}

/** Whether the unit may legally finish an action on this real board tile. */
export function canUnitOccupyTile(unitOrType, tile, state = null) {
    if (!isPlayableTile(tile)) return false;
    if (tile._campaignStructure || tile._campaignReservedForTower) return false;
    // 无人机（天眼哨机）是空军单位，不受陆地/水域限制。
    // 构造期实例上的 _isDrone 尚未赋值，故同时凭单位类型识别，
    // 这样传字符串 'drone' 或裸配置对象（Unit 构造器的占据校验）也能正确放行。
    const occupantType = typeof unitOrType === 'string' ? unitOrType : unitOrType?.type;
    if (unitOrType?._isDrone || occupantType === 'drone') return true;
    const domain = getUnitMovementDomain(unitOrType);
    if (domain === MOVEMENT_DOMAIN.NAVAL) {
        return isMovementWaterTile(tile, state);
    }
    if (domain === MOVEMENT_DOMAIN.AMPHIBIOUS) {
        return isLandTile(tile) || isWaterTile(tile);
    }
    return isLandTravelTile(tile) || (unitOrType?.isEmbarked === true && isWaterTile(tile));
}

/** Deployments, air drops and fortifications are intentionally land-only. */
export function isLandDeploymentTile(tile) {
    return isPlayableTile(tile) && !tile._campaignStructure && !tile._campaignReservedForTower && isLandTile(tile);
}

function neighborIndex(fromTile, toTile) {
    const dq = toTile?.q - fromTile?.q;
    const dr = toTile?.r - fromTile?.r;
    return HEX_NEIGHBORS.findIndex(([nq, nr]) => nq === dq && nr === dr);
}

/** Canonical hydrography segment key for the shared edge of adjacent hexes. */
export function sharedHexEdgeSegmentKey(fromTile, toTile) {
    const index = neighborIndex(fromTile, toTile);
    if (index < 0) return null;
    const firstVertex = (5 - index + 6) % 6;
    const secondVertex = (firstVertex + 1) % 6;
    return canonicalRiverSegmentKey(
        { q: fromTile.q, r: fromTile.r, vertex: firstVertex },
        { q: fromTile.q, r: fromTile.r, vertex: secondVertex }
    );
}

function isCoastalLandTile(tile, state, adjacentWaterTile = null) {
    if (!isLandTile(tile)) return false;
    if (isPortTile(tile, state)) return true;
    if (adjacentWaterTile && neighborIndex(tile, adjacentWaterTile) >= 0 && isWaterTile(adjacentWaterTile)) {
        return true;
    }
    const map = state?.tileMap;
    if (!map?.get) return false;
    return HEX_NEIGHBORS.some(([dq, dr]) => isWaterTile(map.get(`${tile.q + dq},${tile.r + dr}`)));
}

function canTraverseSurfaceBoundary(unitOrType, fromTile, toTile, state) {
    if (isEmbarkableLandUnit(unitOrType)) {
        if (state?._campaignNoLandEmbark === true && isLandTile(fromTile) && isWaterTile(toTile)) return false;
        return (isLandTile(fromTile) || isWaterTile(fromTile))
            && (isLandTile(toTile) || isWaterTile(toTile));
    }
    if (!canUnitOccupyTile(unitOrType, fromTile, state)
        || !canUnitOccupyTile(unitOrType, toTile, state)) return false;

    const domain = getUnitMovementDomain(unitOrType);
    if (domain !== MOVEMENT_DOMAIN.AMPHIBIOUS) return true;
    const changesSurface = isWaterTile(fromTile) !== isWaterTile(toTile);
    if (!changesSurface) return true;
    const landTile = isLandTile(fromTile) ? fromTile : toTile;
    const waterTile = landTile === fromTile ? toTile : fromTile;
    return isCoastalLandTile(landTile, state, waterTile);
}

/** Resolve the river rule on one adjacent movement edge. */
export function resolveRiverMovement(fromTile, toTile, state = null) {
    const segmentKey = sharedHexEdgeSegmentKey(fromTile, toTile);
    const topology = state?.riverTopology;
    const segments = segmentKey ? topology?.segmentsByKey?.get?.(segmentKey) : null;
    if (!segments?.length) {
        return Object.freeze({ segmentKey, kind: null, blocked: false, extraCost: 0 });
    }
    if (segments.some(segment => isRiverSegmentFlooded(state, segment))) {
        return Object.freeze({ segmentKey, kind: 'flooded', blocked: true, extraCost: 0 });
    }

    const crossings = topology?.crossingsBySegment?.get?.(segmentKey) || [];
    if (crossings.some(crossing => crossing?.kind === 'bridge')) {
        return Object.freeze({ segmentKey, kind: 'bridge', blocked: false, extraCost: 0 });
    }
    if (crossings.some(crossing => crossing?.kind === 'ford')) {
        return Object.freeze({
            segmentKey,
            kind: 'ford',
            blocked: false,
            extraCost: RIVER_MOVEMENT.FORD_EXTRA_COST
        });
    }
    // Direct river crossing (no bridge/ford): costs all remaining movement.
    return Object.freeze({ segmentKey, kind: 'river', blocked: false, extraCost: 0, drainRemaining: true });
}

/**
 * Resolve one adjacent step. `baseCost` remains owned by terrain/weather rules;
 * this function adds surface and river constraints without mutating state.
 */
export function resolveMovementStep(unitOrType, fromTile, toTile, state = null, options = {}) {
    if (toTile?._campaignStructure || toTile?._campaignReservedForTower) return Object.freeze({allowed:false,reason:'campaign-structure',cost:Infinity,requiresFullCost:true});
    if (neighborIndex(fromTile, toTile) < 0) {
        return Object.freeze({ allowed: false, reason: 'not-adjacent', cost: Infinity, requiresFullCost: true });
    }
    if (isBoardWallBetween(state,fromTile,toTile)) {
        return Object.freeze({ allowed: false, reason: 'wall', cost: Infinity, requiresFullCost: true });
    }
    const dryDeck=usesDryDeck(unitOrType,fromTile,toTile);
    if (dryDeck ? !isDeckLane(fromTile,toTile) : !canTraverseSurfaceBoundary(unitOrType, fromTile, toTile, state)) {
        return Object.freeze({ allowed: false, reason: 'surface', cost: Infinity, requiresFullCost: true });
    }

    const baseCost = Number.isFinite(options.baseCost) && options.baseCost >= 0
        ? options.baseCost
        : 1;
    const domain = getUnitMovementDomain(unitOrType);
    const embarking = !dryDeck && isEmbarkableLandUnit(unitOrType) && isLandTile(fromTile) && isWaterTile(toTile);
    const disembarking = !dryDeck && isEmbarkableLandUnit(unitOrType) && isWaterTile(fromTile) && isLandTile(toTile);
    if (embarking && unitOrType?.commander === 'martyr' && unitOrType?._martyrPrimed) {
        return Object.freeze({ allowed: false, reason: 'martyr-primed', cost: Infinity, requiresFullCost: true });
    }
    // Rivers are obstacles only when a step crosses an edge between two land
    // cells. A river segment may visually meet a coast, but it must not block
    // a ship docking at a port or an amphibious unit changing surface there.
    const crossesLandRiver = !dryDeck && domain !== MOVEMENT_DOMAIN.NAVAL
        && isLandTile(fromTile)
        && isLandTile(toTile);
    const river = !crossesLandRiver
        ? Object.freeze({ segmentKey: sharedHexEdgeSegmentKey(fromTile, toTile), kind: null, blocked: false, extraCost: 0 })
        : resolveRiverMovement(fromTile, toTile, state);
    if (river.blocked) {
        return Object.freeze({ allowed: false, reason: 'river', cost: Infinity, requiresFullCost: true, river });
    }
    return Object.freeze({
        allowed: true,
        reason: null,
        cost: baseCost + river.extraCost,
        requiresFullCost: river.extraCost > 0,
        drainRemaining: river.drainRemaining === true || (embarking && !isPortTile(toTile, state)),
        transportSpeedCap: embarking ? TRANSPORT_SPEED_CAP : null,
        embarking,
        disembarking,
        river
    });
}
