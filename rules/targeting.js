import { campaignBlocksAttack, campaignProtected, canTargetCampaignStructure } from './campaignCombat.js';
// rules/targeting.js — 对策卡与主动技能选点的唯一纯规则入口。
//
// 该模块只派生本地预览 DTO，不修改对局状态、不访问 DOM，也不发送协议动作。
// 渲染、指针命中和执行层终检应消费同一个 candidateTileKeys 结果。

import { campToKey } from './camps.js';
import { isPlayableBoardTile } from './boardLayout.js';
import { COLONEL_CARD_DATA } from './cards.js';
import { hexDistance, HEX_NEIGHBORS } from './hex.js';
import { isMechanicEnabled } from './mechanics.js';
import { resolveAntiAirCoverage } from './antiAir.js';
import { isSubmarineTargetableBy } from './naval.js';
import { isTileVisible as canSeeTile, isUnitVisibleToCamp } from './visibility.js';
import { BANZAI_CHARGE_CONFIG, hasNegativeWeatherImmunity } from './cultures.js';
import { COMMANDER_CONFIG } from './commanders.js';
import { areCommanderMechanicsSuppressed, canUnitOccupyTile, getUnitMovementDomain, isLandDeploymentTile, MOVEMENT_DOMAIN, resolveMovementStep, resolveRiverMovement } from './movement.js';
import { isLandTile } from './surfaces.js';
import { isBuildingUnit } from './units.js';
import {
    canBuildBunkerAt,
    canBuildFieldFortificationAt,
    canBuildShoreBatteryAt,
    hasSameTypeBuildingWithin
} from './construction.js';
import { canAttack } from './diplomacy.js';
import { canAirCommandAirdropAt, canTargetWithSingleAirCommand, getAirCommandRange, isAirfieldGrounded } from './airCommands.js';
import { isCitySiegeBlocked } from './citySiege.js';
import { isHealingBlocked } from './healing.js';
import { canNeutralAttackTile } from './neutralDefense.js';
import { isQixueArmed, qixueFanTiles } from './qixue.js';
import { planCultureStrike } from './cultureStrike.js';

export const TARGET_INTENTS = Object.freeze({
    HOSTILE: 'hostile',
    HEAL: 'heal',
    MOBILITY: 'mobility',
    ATTACH: 'attach',
    SHIELD: 'shield',
    DEPLOY: 'deploy',
    TRANSPORT: 'transport',
    AREA: 'area'
});

export const TARGET_SHAPES = Object.freeze({
    UNIT: 'unit',
    TILE: 'tile',
    AREA_CENTER: 'areaCenter'
});

export const AIR_TARGETING_CARD_IDS = Object.freeze(new Set([
    'airdrop', 'diveStrafe', 'carpetBomb', 'airlift', 'airlift_dest',
    'air_command_strafe', 'air_command_bombing', 'air_command_airdrop', 'air_command_recon', 'air_command_stukaDiveBomb'
]));

export const COLONEL_TARGETING_CARD_IDS = Object.freeze(new Set([
    'diveStrafe', 'carpetBomb', 'airlift', 'airlift_dest'
]));

const BLAST_CARD_IDS = new Set(['orbitalStrike', 'carpetBomb', 'air_command_bombing']);
const DRONE_DEPLOY_RANGE = COMMANDER_CONFIG.tianyan.balance.deployRange;
const DRONE_SUICIDE_RANGE = COMMANDER_CONFIG.tianyan.balance.suicideRange;

export function targetingTileKey(tile) {
    return tile && Number.isFinite(tile.q) && Number.isFinite(tile.r)
        ? `${tile.q},${tile.r}`
        : null;
}

function sameCamp(left, right) {
    return campToKey(left) === campToKey(right);
}

function findUnit(gameState, predicate) {
    for (const tile of gameState?.tiles || []) {
        if (tile.unit && predicate(tile.unit, tile)) return tile.unit;
    }
    return null;
}

function findUnitById(gameState, id) {
    if (id == null) return null;
    return findUnit(gameState, unit => unit.id === id);
}

export function findLivingColonel(gameState, camp) {
    return findUnit(gameState, unit => unit.commander === 'colonel'
        && sameCamp(unit.camp, camp)
        && unit.hp > 0
        && unit.tile);
}

function resolveIntent(cardTargeting) {
    const cardId = cardTargeting?.cardId;
    if (cardId === 'air_command_bombing' || cardId === 'air_command_recon') {
        return { intent: TARGET_INTENTS.AREA, shape: TARGET_SHAPES.AREA_CENTER };
    }
    if (cardId === 'air_command_airdrop') return { intent: TARGET_INTENTS.TRANSPORT, shape: TARGET_SHAPES.TILE };
    if (cardId === 'carpetBomb' || cardId === 'scout' || cardId === 'campaign_skill') {
        return { intent: TARGET_INTENTS.AREA, shape: TARGET_SHAPES.AREA_CENTER };
    }
    if (cardId === 'heal') return { intent: TARGET_INTENTS.HEAL, shape: TARGET_SHAPES.UNIT };
    if (cardId === 'forceMarch') return { intent: TARGET_INTENTS.MOBILITY, shape: TARGET_SHAPES.UNIT };
    if (cardId === 'commanderDeploy') return { intent: TARGET_INTENTS.ATTACH, shape: TARGET_SHAPES.UNIT };
    if (cardId === 'shield') return { intent: TARGET_INTENTS.SHIELD, shape: TARGET_SHAPES.UNIT };
    if (cardId === 'airlift') return { intent: TARGET_INTENTS.TRANSPORT, shape: TARGET_SHAPES.UNIT };
    if (cardId === 'airlift_dest' || cardId === 'airdrop') {
        return { intent: TARGET_INTENTS.TRANSPORT, shape: TARGET_SHAPES.TILE };
    }
    if (cardId === 'drone_deploy' || cardId === 'engineer_bunker' || cardId === 'build_bunker') {
        return { intent: TARGET_INTENTS.DEPLOY, shape: TARGET_SHAPES.TILE };
    }
    if (cardTargeting?.targeting?.startsWith('empty')) {
        return { intent: TARGET_INTENTS.DEPLOY, shape: TARGET_SHAPES.TILE };
    }
    return { intent: TARGET_INTENTS.HOSTILE, shape: TARGET_SHAPES.UNIT };
}

function isVisibleCandidate(gameState, cardTargeting, tile, myCamp, isTileVisible) {
    if (!gameState.skirmishFog) return true;
    if ((cardTargeting.cardId === 'scout' || cardTargeting.cardId === 'air_command_recon') && cardTargeting.targeting === 'anyTileGlobal') return true;
    return isTileVisible(tile, myCamp, gameState);
}

export function getBanzaiChargePath(unit, targetTile, state) {
    const from = unit?.tile;
    const target = targetTile?.unit;
    if (!from || unit.type !== 'jp_samurai' || unit.isEmbarked || !target
        || target._campaignTargetable === false || !canAttack(state, unit.camp, target.camp)
        || !canNeutralAttackTile(state, unit, targetTile)
        || !isUnitVisibleToCamp(target, unit.camp, state) || !isLandTile(targetTile)
        || state?.tileMap?.get(targetingTileKey(targetTile)) !== targetTile) return null;

    const distance = hexDistance(from, targetTile);
    if (distance < 1 || distance > BANZAI_CHARGE_CONFIG.range) return null;
    if (distance === 1) return resolveRiverMovement(from, targetTile, state).blocked ? null : [from, targetTile];

    for (const [dq, dr] of HEX_NEIGHBORS) {
        const step = state.tileMap.get(`${from.q + dq},${from.r + dr}`);
        if (step && hexDistance(step, targetTile) === 1 && !step.unit && isLandTile(step)
            && !isCitySiegeBlocked(step, unit.camp, state)
            && resolveMovementStep(unit, from, step, state).allowed
            && !resolveRiverMovement(step, targetTile, state).blocked) return [from, step, targetTile];
    }
    return null;
}

function isBaseTargetingCandidate(gameState, cardTargeting, tile, myCamp, sources) {
    const { cardId, targeting } = cardTargeting;
    const unit = tile.unit;
    if (campaignProtected(gameState,tile,unit) && (cardId === 'imprison'
        || (['lightning','poison','diveStrafe'].includes(cardId) && !campaignBlocksAttack(gameState,tile,unit)))) return false;
    if (cardId === 'heal' && unit && !unit._poison && isHealingBlocked(unit, gameState)) return false;

    if (cardId?.startsWith('air_command_')) {
        const launcher = sources.launcherTile;
        if (!launcher || hexDistance(launcher, tile) > getAirCommandRange(launcher)) return false;
        if (cardId === 'air_command_strafe' || cardId === 'air_command_stukaDiveBomb') {
            return canTargetWithSingleAirCommand(tile, myCamp, gameState);
        }
        if (cardId === 'air_command_airdrop') {
            return canAirCommandAirdropAt(tile);
        }
        return true;
    }

    if (cardId === 'banzai_charge') {
        const source = sources.sourceUnit;
        return sameCamp(source?.camp, myCamp) && !!getBanzaiChargePath(source, tile, gameState);
    }
    if (cardId === 'culture_strike') {
        const source = sources.sourceUnit;
        return sameCamp(source?.camp, myCamp) && Boolean(planCultureStrike(source, tile, gameState));
    }

    if (cardId === 'drone_deploy') {
        const source = sources.sourceUnit;
        return !!source?.tile
            && canUnitOccupyTile('drone',tile,gameState)
            && !unit
            && !tile.isCity
            && tile.terrain !== 'mountain'
            && hexDistance(source.tile, tile) <= DRONE_DEPLOY_RANGE;
    }
    if (cardId === 'drone_suicide') {
        const source = sources.sourceUnit;
        if (!source?.tile || !source._isDrone || !sameCamp(source.camp, myCamp)) return false;
        if (hexDistance(source.tile, tile) > DRONE_SUICIDE_RANGE) return false;
        // 无驻军但HP>0的敌方/中立城市同样是合法目标：自爆冲击削减城市结构HP
        // （与空军指令扫射的空城分支同一判定）。
        if (!unit) {
            return (tile.isCity || tile.isUrban) && (Number(tile.hp) || 0) > 0
                && canAttack(gameState, myCamp, tile.camp);
        }
        return !sameCamp(unit.camp, myCamp);
    }
    if (cardId === 'engineer_bunker') {
        const source = sources.sourceUnit;
        return !!source?.tile
            && source.commander === 'engineer'
            && !areCommanderMechanicsSuppressed(source)
            && sameCamp(source.camp, myCamp)
            && !unit
            && isLandDeploymentTile(tile)
            && !tile.isCity
            && !tile.isVillage
            && hexDistance(source.tile, tile) === 1
            && !hasSameTypeBuildingWithin(gameState, tile, 'mgNest', myCamp);
    }
    if (cardId === 'build_bunker') {
        return canBuildBunkerAt(myCamp, tile, gameState);
    }
    if (cardId === 'build_shore_battery') {
        return canBuildShoreBatteryAt(tile, myCamp, gameState);
    }
    if (cardId === 'build_trench' || cardId === 'build_flak') {
        return canBuildFieldFortificationAt(
            tile,
            cardId === 'build_trench' ? 'trench' : 'flak',
            myCamp,
            gameState
        );
    }
    if (cardId?.startsWith('build_')) return false;
    if (cardId === 'field_repair') {
        const source = sources.sourceUnit;
        return !!source?.tile && source.commander === 'engineer' && !!unit
            && sameCamp(unit.camp, myCamp) && unit.hp < unit.maxHp
            && (isBuildingUnit(unit) || unit._constructionScaffold)
            && hexDistance(source.tile, tile) <= 1;
    }
    if (cardId === 'airlift_dest') {
        return !!sources.transportUnit?.tile
            && sources.transportUnit.hp > 0
            && sameCamp(sources.transportUnit.camp, myCamp)
            && sources.transportUnit.commander !== 'colonel'
            && !sources.transportUnit._imprisoned
            && !unit
            && isLandDeploymentTile(tile)
            && !isCitySiegeBlocked(tile, myCamp, gameState)
            && canUnitOccupyTileForTransport(sources.transportUnit, tile, gameState)
            && !!sources.colonel?.tile
            && hexDistance(sources.colonel.tile, tile) <= COLONEL_CARD_DATA.range;
    }

    if (targeting === 'enemyGlobal') return (!!unit && !sameCamp(unit.camp, myCamp))
        || (cardId==='lightning' && canTargetCampaignStructure(gameState,tile,null,'card',campToKey(myCamp)));
    if (targeting === 'friendlyAlive') return !!unit && sameCamp(unit.camp, myCamp) && unit.canAct;
    if (targeting === 'friendlyAny') {
        if (!unit || !sameCamp(unit.camp, myCamp)) return false;
        if (cardId === 'commanderDeploy' && (unit.isCommanderUnit ?? Boolean(unit.commander))) return false;
        if (cardId === 'airlift' && (unit.commander === 'colonel'
            || unit._imprisoned
            || getUnitMovementDomain(unit) !== MOVEMENT_DOMAIN.LAND)) return false;
        return true;
    }
    if (targeting === 'emptyTile') {
        if (unit || !isLandDeploymentTile(tile)) return false;
        // 空降按所选城市地块自身 HP 判断：HP=0 的破城格明确开放，不再被城市共享血池误拦截。
        if (cardId === 'airdrop' && (tile.isCity || tile.isUrban)
            && (Number(tile.hp) || 0) > 0 && canAttack(gameState, myCamp, tile.camp)) return false;
        // 战术卡部署碉堡同样受同类防御建筑间距约束
        if (cardId === 'mgNest' && hasSameTypeBuildingWithin(gameState, tile, 'mgNest', myCamp)) return false;
        return true;
    }
    if (targeting === 'emptyFriendlyNonCityNonMountain') {
        return !unit && isLandDeploymentTile(tile) && !tile.isCity && tile.terrain !== 'mountain' && sameCamp(tile.camp, myCamp);
    }
    if (targeting === 'emptyFriendlyLandmine') {
        if (unit || tile._minePlanted || tile.isCity || tile._campaignStructure || tile._campaignReservedForTower) return false;
        if (isLandDeploymentTile(tile)) return sameCamp(tile.camp, myCamp);
        const adjacentFriendlyShip = HEX_NEIGHBORS.some(([dq, dr]) => {
            const support = gameState.tileMap?.get(`${tile.q + dq},${tile.r + dr}`)?.unit;
            return support && sameCamp(support.camp, myCamp)
                && ['destroyer', 'warship', 'submarine', 'carrier'].includes(support.type)
                && support.isEmbarked !== true;
        });
        return adjacentFriendlyShip;
    }
    if (targeting === 'emptyFriendlyNonCity') {
        return !unit && isLandDeploymentTile(tile) && !tile.isCity && sameCamp(tile.camp, myCamp);
    }
    if (targeting === 'enemyCity') return tile.isCity && !sameCamp(tile.camp, myCamp);
    if (targeting === 'anyUnit') {
        if (cardId === 'poison') return !!unit && !unit._poison;
        return !!unit;
    }
    if (targeting === 'shieldTarget') return !!unit;
    if (cardId === 'campaign_skill') return !!gameState._campaignCombat?.skill?.canTarget(tile);
    if (targeting === 'anyTileGlobal') return true;
    return false;
}

function canUnitOccupyTileForTransport(unit, tile, gameState) {
    // Airlift is a land deployment action. Keeping this helper local avoids
    // making non-deployment targeting branches depend on surface rules.
    return getUnitMovementDomain(unit) === MOVEMENT_DOMAIN.LAND
        && isLandDeploymentTile(tile)
        && gameState?.tileMap?.get?.(targetingTileKey(tile)) === tile;
}

function resolveSources(gameState, cardTargeting, myCamp) {
    const cardId = cardTargeting.cardId;
    let sourceUnit = null;
    const launcher = cardId.startsWith('air_command_')
        ? gameState?.tileMap?.get?.(`${cardTargeting.launcherQ},${cardTargeting.launcherR}`) || null
        : null;
    const launcherTile = isPlayableBoardTile(launcher) ? launcher : null;
    if (cardId === 'drone_deploy') {
        sourceUnit = findUnit(gameState, unit => unit.commander === 'tianyan'
            && !areCommanderMechanicsSuppressed(unit)
            && sameCamp(unit.camp, myCamp)
            && unit.hp > 0);
    } else if (cardId === 'drone_suicide') {
        sourceUnit = findUnitById(gameState, cardTargeting.droneId);
    } else if (cardId === 'engineer_bunker' || cardId === 'field_repair') {
        sourceUnit = findUnitById(gameState, cardTargeting.engineerUnitId);
    } else if (cardId === 'build_bunker') {
        sourceUnit = findUnitById(gameState, cardTargeting.builderUnitId);
    } else if (cardId === 'banzai_charge' || cardId === 'culture_strike') {
        sourceUnit = findUnitById(gameState, cardTargeting.unitId);
    }

    const colonel = COLONEL_TARGETING_CARD_IDS.has(cardId) ? findLivingColonel(gameState, myCamp) : null;
    const transportUnit = cardId === 'airlift_dest'
        ? findUnitById(gameState, gameState._airliftTarget?.unitId)
        : null;
    return { sourceUnit, colonel, transportUnit, launcherTile };
}

function colonelTargetingAvailable(gameState, cardId, myCamp, colonel) {
    if (!COLONEL_TARGETING_CARD_IDS.has(cardId)) return true;
    if (!colonel?.tile) return false;
    const deployed = gameState._colonelDeployed;
    return !deployed || deployed[campToKey(myCamp)] !== false;
}

export function getTargetingAreaTiles(gameState, center) {
    const centerKey = targetingTileKey(center);
    if (!centerKey || gameState.tileMap?.get(centerKey) !== center || !isPlayableBoardTile(center)) return [];
    const tiles = [center];
    for (const [dq, dr] of HEX_NEIGHBORS) {
        const tile = gameState.tileMap.get(`${center.q + dq},${center.r + dr}`);
        if (isPlayableBoardTile(tile)) tiles.push(tile);
    }
    return tiles;
}

// 计算无人机自爆的三角穿刺区：主目标身后1格的左右2个目标
export function getSuicidePiercingTiles(gameState, fromTile, targetTile) {
    const tiles = [];
    // 找到从 targetTile 指向 fromTile 的六边形方向
    let bestDir = 0, bestDist = Infinity;
    for (let i = 0; i < 6; i++) {
        const [dq, dr] = HEX_NEIGHBORS[i];
        const neighbor = { q: targetTile.q + dq, r: targetTile.r + dr };
        const d = hexDistance(neighbor, fromTile);
        if (d < bestDist) { bestDist = d; bestDir = i; }
    }
    // 穿刺方向 = 远离攻击者的左右两个方向
    const awayDir = (bestDir + 3) % 6;
    const sideDirs = [(awayDir + 1) % 6, (awayDir + 5) % 6];
    for (const dir of sideDirs) {
        const [dq, dr] = HEX_NEIGHBORS[dir];
        const t = gameState.tileMap.get(`${targetTile.q + dq},${targetTile.r + dr}`);
        if (t) tiles.push(t);
    }
    return tiles;
}

// Call only for a legal aim. Display the footprint, never a forecast of RNG,
// occupied tiles or damage. The campaign provides the *designation* area:
// random Petra impacts are intentionally not chosen at hover time.
export function getCardAttackAreaTiles(state, targeting, aim, source = null) {
    if (!isPlayableBoardTile(aim) || state.tileMap?.get(targetingTileKey(aim)) !== aim) return [];
    const id = targeting.cardId;
    if (BLAST_CARD_IDS.has(id)) return getTargetingAreaTiles(state, aim);
    if (id === 'campaign_skill') return state._campaignCombat?.skill?.area(aim) || [];
    if (id === 'drone_suicide') {
        const origin = (source || findUnitById(state, targeting.droneId))?.tile;
        return origin ? [aim, ...getSuicidePiercingTiles(state, origin, aim).filter(isPlayableBoardTile)] : [];
    }
    if (id === 'culture_strike') {
        const caster = source || findUnitById(state, targeting.unitId);
        const plan = caster && planCultureStrike(caster, aim, state);
        return plan?.hits.length > 1 ? plan.hits.map(hit => hit.tile) : [];
    }
    return [];
}

// Human attack hooks also run for chained movement. Use the future attack
// origin, never the moving sprite or the pre-move facing. No roll for procs.
export function getUnitAttackAreaTiles(state, unit, origin, aim) {
    if (!origin || !isPlayableBoardTile(aim) || state.tileMap?.get(targetingTileKey(aim)) !== aim
        || campaignProtected(state, aim, aim.unit)) return [];
    // Empty-city sieges only have native splash for Katyusha, not the French cannon.
    if (unit.config?.splashPct > 0 && (aim.unit || unit.type === 'ru_katyusha')) {
        return getTargetingAreaTiles(state, aim);
    }
    if (!isQixueArmed(unit)) return [];
    const area = [aim];
    for (const { tile } of qixueFanTiles(state, unit, origin, aim)) {
        if (!isPlayableBoardTile(tile)) continue;
        if (canSeeTile(tile, unit.camp, state)) {
            const visible = isUnitVisibleToCamp(tile.unit, unit.camp, state) ? tile.unit : null;
            if (campaignProtected(state, tile, visible)
                || (visible && !canAttack(state, unit.camp, visible.camp))) continue;
        }
        area.push(tile);
    }
    return area;
}

function resolveAirOverlay(gameState, cardId, myCamp, sources, isTileVisible, playableTiles) {
    if (!AIR_TARGETING_CARD_IDS.has(cardId)) return undefined;
    const aaLayersByTileKey = new Map();
    const aaSourcesByTileKey = new Map();
    for (const tile of playableTiles) {
        if (gameState.skirmishFog && !isTileVisible(tile, myCamp, gameState)) continue;
        const key = targetingTileKey(tile);
        const coverage = resolveAntiAirCoverage(tile, myCamp, gameState.tileMap, {
            state: gameState,
            includeSources: true
        });
        if (coverage.reduction > 0) {
            // 覆盖底色分为两档。来源仍保留各自的实际减伤比例。
            aaLayersByTileKey.set(key, coverage.reduction >= 0.50 ? 2 : 1);
            aaSourcesByTileKey.set(key, coverage.sources);
        }
    }

    const origin = sources.colonel?.tile || sources.launcherTile;
    const range = sources.launcherTile ? getAirCommandRange(sources.launcherTile) : COLONEL_CARD_DATA.range;
    const rangeTileKeys = new Set(origin
        ? playableTiles.filter(tile => hexDistance(origin, tile) <= range).map(targetingTileKey)
        : []);
    return {
        grounded: cardId.startsWith('air_command_') && sources.launcherTile
            ? isAirfieldGrounded(sources.launcherTile, gameState)
            : isMechanicEnabled(gameState, 'weatherEffects') && gameState.weather === 'fog'
                && !hasNegativeWeatherImmunity(gameState, myCamp),
        colonelOriginUnitId: sources.colonel?.id,
        transportSourceUnitId: sources.transportUnit?.id,
        rangeTileKeys,
        aaLayersByTileKey,
        aaSourcesByTileKey
    };
}

/**
 * 派生一次完整选点预览。候选和区域集合只包含 gameState.tiles 的真实可玩格。
 */
export function resolveTargetingPreview(gameState, cardTargeting, options = {}) {
    const myCamp = options.myCamp ?? gameState?.currentCamp;
    const isTileVisible = typeof options.isTileVisible === 'function' ? options.isTileVisible : () => true;
    const hoveredTile = options.hoveredTile ?? gameState?.hoveredTile ?? null;
    const candidateTileKeys = new Set();
    const candidateTiles = [];
    const affectedTileKeys = new Set();
    const { intent, shape } = resolveIntent(cardTargeting);

    if (!gameState || !cardTargeting || !myCamp) {
        return { intent, shape, candidateTileKeys, candidateTiles, affectedTileKeys, air: undefined };
    }

    const sources = resolveSources(gameState, cardTargeting, myCamp);
    const playableTiles = (gameState.tiles || []).filter(tile => {
        const key = targetingTileKey(tile);
        return key && isPlayableBoardTile(tile) && gameState.tileMap?.get(key) === tile;
    });
    const air = resolveAirOverlay(gameState, cardTargeting.cardId, myCamp, sources, isTileVisible, playableTiles);
    const airGrounded = air?.grounded === true;
    const colonelAvailable = colonelTargetingAvailable(
        gameState,
        cardTargeting.cardId,
        myCamp,
        sources.colonel
    );

    if (!airGrounded && colonelAvailable) {
        for (const tile of playableTiles) {
            const key = targetingTileKey(tile);
            if (!isVisibleCandidate(gameState, cardTargeting, tile, myCamp, isTileVisible)) continue;
            if (!isBaseTargetingCandidate(gameState, cardTargeting, tile, myCamp, sources)) continue;
            if (intent === TARGET_INTENTS.HOSTILE
                && tile.unit
                && !isUnitVisibleToCamp(tile.unit, myCamp, gameState)) continue;
            if (intent === TARGET_INTENTS.HOSTILE
                && tile.unit?.type === 'submarine'
                && !isSubmarineTargetableBy(tile.unit, myCamp, gameState)) continue;
            if (COLONEL_TARGETING_CARD_IDS.has(cardTargeting.cardId)
                && hexDistance(sources.colonel.tile, tile) > COLONEL_CARD_DATA.range) continue;
            candidateTileKeys.add(key);
            candidateTiles.push(tile);
        }
    }

    const hoveredKey = targetingTileKey(hoveredTile);
    if (hoveredKey && candidateTileKeys.has(hoveredKey)) {
        const area = cardTargeting.cardId === 'scout' || cardTargeting.cardId === 'air_command_recon'
            ? getTargetingAreaTiles(gameState, hoveredTile)
            : getCardAttackAreaTiles(gameState, cardTargeting, hoveredTile, sources.sourceUnit);
        for (const tile of area) affectedTileKeys.add(targetingTileKey(tile));
    }

    return {
        cardId: cardTargeting.cardId,
        targeting: cardTargeting.targeting,
        intent,
        shape,
        candidateTileKeys,
        candidateTiles,
        affectedTileKeys,
        hoveredTileKey: hoveredKey && candidateTileKeys.has(hoveredKey) ? hoveredKey : null,
        sourceUnitId: sources.sourceUnit?.id,
        air
    };
}

export function isResolvedTargetingCandidate(preview, tile) {
    const key = targetingTileKey(tile);
    return !!key && isPlayableBoardTile(tile) && preview?.candidateTileKeys?.has(key) === true;
}
