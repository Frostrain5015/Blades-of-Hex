import { COMMANDER_CONFIG } from '../rules/commanders.js';
import { getAttackReadyEffects, isSmiteArmed } from '../rules/attackReadyEffects.js';
import { presentUnitStatChange } from '../js/critRateFeedback.js';
import { presentNewAttackReadyEffects } from '../js/attackReadyFeedback.js';
import { enqueueResultFloatText } from '../js/floatTexts.js';

const { definition: DEFINITION, balance: BALANCE } = COMMANDER_CONFIG.paladin;

const _syncOrbitBeams = (unit, helpers) => {
    if (!unit.tile || !helpers.spawnOrbitBeams) return;
    let count = unit._faith;
    if (unit._smiteReady) count += unit._smiteCharged ? BALANCE.maxSmiteCharges : BALANCE.faithCostPerCharge;
    helpers.spawnOrbitBeams(unit.id, unit.tile.x, unit.tile.y, count);
};

function _showGainedOathDefense(unit, helpers, before, after) {
    if (!unit.tile) return;
    const {x,y,q,r}=unit.tile;
    enqueueResultFloatText({result:'statIncreased',stat:'defense',before,after,x,y,q,r},
        {gs:helpers.gameState});
}

export function consumePreparedSmite(unit, helpers) {
    if (!isSmiteArmed(unit)) return false;
    unit._smiteReady=false;
    unit._smiteCharged=false;
    unit.activeSkillCD=Math.max(unit.activeSkillCD || 0,BALANCE.smiteCooldown);
    const state=helpers.gameState;
    const board=state?.tiles;
    setTimeout(()=>{
        if (board && (state.tiles!==board || unit.tile?.unit!==unit || unit.hp<=0)) return;
        _syncOrbitBeams(unit,helpers);
    },135);
    return true;
}

export default {
    ...DEFINITION,
    FAITH_MAX: BALANCE.faithMax,

    onDeploy(unit, gameState, helpers) {
        unit._faith = BALANCE.faithOnDeploy;
        _syncOrbitBeams(unit, helpers);
    },

    getDefenseBonus(unit) {
        return (unit._faith || 0) * BALANCE.defensePerFaith;
    },

    // 誓言获取每回合限1层（受击/击杀共享额度），_oathGainTurn 随状态序列化同步
    // 以回合数(0-indexed)记录，同一回合内不重复获取
    _canGainOath(unit, helpers) {
        const gs = helpers.gameState;
        const fc = gs ? (gs.isThreePlayer ? 4 : 3) : 3;
        const round = gs ? Math.floor((gs.turnCounter || 0) / fc) : 0;
        if (unit._oathGainTurn === round) return false;
        unit._oathGainTurn = round;
        return true;
    },

    onKill(killer, victim, helpers) {
        if (killer._faith < BALANCE.faithMax && this._canGainOath(killer, helpers)) {
            const before=this.getDefenseBonus(killer);
            killer._faith++;
            _syncOrbitBeams(killer, helpers);
            _showGainedOathDefense(killer,helpers,before,this.getDefenseBonus(killer));
        }
        return null;
    },

    onAllyDamage(victim, damage, paladinUnit, helpers) {
        if (paladinUnit._faith >= BALANCE.faithMax) return;
        if (!this._canGainOath(paladinUnit, helpers)) return;
        const before=this.getDefenseBonus(paladinUnit);
        paladinUnit._faith++;
        _syncOrbitBeams(paladinUnit, helpers);
        _showGainedOathDefense(paladinUnit,helpers,before,this.getDefenseBonus(paladinUnit));
        helpers.logMessage('圣骑士【誓言】：目睹战友受创，防御提高');
    },

    onAttack(attacker, target, dmg, helpers) {
        if (dmg <= 0) return null;
        const charged=attacker._smiteCharged;
        if (!consumePreparedSmite(attacker,helpers)) return null;
        const smiteDmg = charged
            ? helpers.rng.between(BALANCE.chargedSmiteMin, BALANCE.chargedSmiteMax)
            : helpers.rng.between(BALANCE.normalSmiteMin, BALANCE.normalSmiteMax);
        helpers.logMessage(
            `圣骑士【至圣斩】：附加${smiteDmg}魔法伤害` +
            `${charged ? '（蓄力翻倍）' : ''}`
        );
        return { smiteDmg };
    },

    activeSkill: {
        ...DEFINITION.activeSkill,
        // 冷却在实际发动攻击后施加（此处保持0，避免两段蓄力点击被自身冷却卡住）
        cooldown: 0,

        onActivate(unit, helpers) {
            // 远端同步已带来备招状态与对应浮字。
            if (helpers.isReplay || unit._smiteCharged) return true;
            if (unit._faith < BALANCE.faithCostPerCharge) {
                helpers.logMessage('誓言不足，无法蓄力至圣斩');
                return false;
            }
            const previous=getAttackReadyEffects(unit);
            const defenseBefore=(unit._faith || 0)*BALANCE.defensePerFaith;
            // 每次点击消耗1层誓言（环绕剑数量暂时锁定，不在此同步）
            unit._faith -= BALANCE.faithCostPerCharge;
            if (unit._smiteReady && !unit._smiteCharged) {
                // 已有1层，升级为至圣斩·誓约
                unit._smiteCharged = true;
                helpers.logMessage(`圣骑士【至圣斩·誓约】：再消耗1誓言，下次攻击附加${BALANCE.chargedSmiteMin}~${BALANCE.chargedSmiteMax}魔法伤害（${unit._faith}/${BALANCE.faithMax}）`);
            } else {
                // 首次蓄力：至圣斩
                unit._smiteReady = true;
                unit._smiteCharged = false;
                helpers.logMessage(`圣骑士【至圣斩】：消耗1誓言，下次攻击附加${BALANCE.normalSmiteMin}~${BALANCE.normalSmiteMax}魔法伤害（${unit._faith}/${BALANCE.faithMax}）`);
            }
            presentNewAttackReadyEffects(helpers.gameState,unit,previous);
            presentUnitStatChange(helpers.gameState,unit,'defense',defenseBefore,unit._faith*BALANCE.defensePerFaith);
            return true;
        },

        onExpire(unit, helpers) {}
    }
};
