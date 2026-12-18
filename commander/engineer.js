import { campToKey } from '../rules/camps.js';
import { COMMANDER_CONFIG } from '../rules/commanders.js';
import { areCommanderMechanicsSuppressed, isLandDeploymentTile } from '../rules/movement.js';
import { hasSameTypeBuildingWithin } from '../rules/construction.js';
import { installFieldFortification, setDefenseBuildingBuilt } from '../rules/fortificationReadiness.js';

const { definition: DEFINITION, balance: BALANCE } = COMMANDER_CONFIG.engineer;

export const ENGINEER_TRENCH_GOLD_COST = BALANCE.trenchGoldCost;
export const ENGINEER_FLAK_GOLD_COST = BALANCE.flakGoldCost;
export const ENGINEER_BUNKER_GOLD_COST = BALANCE.bunkerGoldCost;
// 工事当场建成，下个己方回合启用；建造冷却与启用彼此独立。
export const ENGINEER_BUNKER_CD_TURNS = BALANCE.bunkerCooldownRounds;

// 六角距离（仅依赖 q/r，避免依赖 tile.s，测试用桩对象也可复用）。
function hexDistanceQR(a, b) {
    const dq = a.q - b.q;
    const dr = a.r - b.r;
    return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
}

// 目标是否位于工程师身旁 1 格。
export function isEngineerBunkerAdjacent(engineerUnit, tile) {
    return !!engineerUnit && !!engineerUnit.tile && !!tile
        && hexDistanceQR(engineerUnit.tile, tile) === BALANCE.bunkerRange;
}

function consumeEngineerAction(unit) {
    unit.remainingMP = 0;
    unit.canAct = false;
}

function fail(message) {
    return { ok: false, message };
}

function canActAsEngineer(unit, gameState) {
    return !!unit
        && unit.commander === 'engineer'
        && !areCommanderMechanicsSuppressed(unit)
        && unit.hp > 0
        && unit.tile
        && unit.camp === gameState.currentCamp
        && unit.canAct
        && !unit.isNewRecruit
        && !unit._engineerConstruction;
}

export function canBuildEngineerBunkerAt(tile, gameState = null) {
    return isLandDeploymentTile(tile) && !tile.unit && !tile.isCity && !tile.isVillage
        && !(gameState && hasSameTypeBuildingWithin(gameState, tile, 'mgNest'));
}

// 目标格综合门禁：原有门禁（空地、非城市、非村庄）+ 身旁 1 格 + 同类防御建筑间距。
export function isEngineerBunkerTargetTile(tile, engineerUnit, gameState = null) {
    return canBuildEngineerBunkerAt(tile, gameState) && isEngineerBunkerAdjacent(engineerUnit, tile);
}

export function digEngineerTrench(unit, helpers) {
    const gameState = helpers.gameState;
    if (!canActAsEngineer(unit, gameState)) return fail('工程师当前无法挖掘战壕');

    const tile = unit.tile;
    if (tile.fortification) return fail('该地块已有工事');

    const campKey = campToKey(unit.camp);
    if ((gameState.playerGold[campKey] || 0) < ENGINEER_TRENCH_GOLD_COST) {
        return fail(`金币不足`);
    }

    gameState.playerGold[campKey] -= ENGINEER_TRENCH_GOLD_COST;
    installFieldFortification(tile,'trench',unit.camp,gameState);
    consumeEngineerAction(unit);
    return { ok: true, tile };
}

export function digEngineerFlak(unit, helpers) {
    const gameState = helpers.gameState;
    if (!canActAsEngineer(unit, gameState)) return fail('工程师当前无法架设高射机枪');

    const tile = unit.tile;
    // 与战壕互斥：一格只能存在一种工事
    if (tile.fortification) return fail('该地块已有工事');

    const campKey = campToKey(unit.camp);
    if ((gameState.playerGold[campKey] || 0) < ENGINEER_FLAK_GOLD_COST) {
        return fail(`金币不足`);
    }

    gameState.playerGold[campKey] -= ENGINEER_FLAK_GOLD_COST;
    installFieldFortification(tile,'flak',unit.camp,gameState);
    consumeEngineerAction(unit);
    return { ok: true, tile };
}

export const ENGINEER_BUNKER_HP = BALANCE.bunkerHp;

function findUnitById(gameState, id) {
    if (id == null) return null;
    for (const tile of gameState.tiles) {
        if (tile.unit && tile.unit.id === id) return tile.unit;
    }
    return null;
}

export function beginEngineerBunkerConstruction(unit, targetTile, helpers) {
    const gameState = helpers.gameState;
    if (!canActAsEngineer(unit, gameState)) return fail('工程师当前无法建造碉堡');
    if ((unit._engineerBunkerCD || 0) > 0) return fail(`建造碉堡冷却中 还需${unit._engineerBunkerCD}回合`);
    if (!canBuildEngineerBunkerAt(targetTile, gameState)) return fail('无法建造在该位置');
    if (!isEngineerBunkerAdjacent(unit, targetTile)) return fail('无法建造在该位置');
    if (typeof helpers.Unit !== 'function') return fail('无法创建碉堡');

    const campKey = campToKey(unit.camp);
    if ((gameState.playerGold[campKey] || 0) < ENGINEER_BUNKER_GOLD_COST) {
        return fail(`金币不足`);
    }

    gameState.playerGold[campKey] -= ENGINEER_BUNKER_GOLD_COST;

    const bunker = setDefenseBuildingBuilt(new helpers.Unit('mgNest', unit.camp, targetTile, false),gameState);
    bunker.hp = bunker.maxHp = bunker.displayHp = ENGINEER_BUNKER_HP;
    if (ENGINEER_BUNKER_CD_TURNS > 0) unit._engineerBunkerCD = ENGINEER_BUNKER_CD_TURNS + 1;
    consumeEngineerAction(unit);
    helpers.logMessage(`${unit.camp.name}工程师建成【碉堡】`);
    return { ok: true, targetTile, bunker };
}

export function tickEngineerBunkerCooldowns(gameState, camp) {
    for (const tile of gameState.tiles) {
        const engineer = tile.unit;
        if (engineer && engineer.commander === 'engineer' && engineer.camp === camp && (engineer._engineerBunkerCD || 0) > 0) {
            engineer._engineerBunkerCD -= 1;
        }
    }

}

// 脚手架被摧毁时调用（Unit.destroy）：立即解除对应工程师的施工锁定，不返还金币。
export function releaseEngineerOnScaffoldLost(scaffold, gameState) {
    if (!scaffold || !scaffold._engineerScaffold || !gameState) return null;
    const builder = findUnitById(gameState, scaffold._engineerScaffold.builderId);
    if (builder && builder._engineerConstruction && builder._engineerConstruction.scaffoldId === scaffold.id) {
        builder._engineerConstruction = null;
    }
    return builder;
}

export default {
    ...DEFINITION
};
