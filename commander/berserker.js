// 狂战士 —— 血怒（被动）
// 实时根据已损生命值计算加成：每损失2%生命 → +1%攻击力、+1%防御力，上限各40%
import { COMMANDER_CONFIG } from '../rules/commanders.js';
import { getBloodRageStacks, getBloodRageAttackBonus, getBloodRageDefenseBonus } from '../rules/bloodRage.js';
import { getAttackReadyEffects } from '../rules/attackReadyEffects.js';
import { presentNewAttackReadyEffects } from '../js/attackReadyFeedback.js';

const { definition: DEFINITION, balance: BALANCE } = COMMANDER_CONFIG.berserker;

export default {
  ...DEFINITION,

  activeSkill: {
    ...DEFINITION.activeSkill,

    onActivate(unit, helpers) {
      if (!unit || !unit.tile) return false;
      if (helpers.isReplay) return true; // State and result text were received together.
      const previous=getAttackReadyEffects(unit);
      const hpCost = Math.max(1, Math.round(unit.hp * BALANCE.qixueHpCostPct));
      const hpBefore = unit.hp;
      unit.applyDamage(hpCost, { source: 'true', skipAura: true, minHp: 1 });
      const actualCost = hpBefore - unit.hp;
      unit.displayHp = unit.hp;
      unit._berserkerQixue = true;
      presentNewAttackReadyEffects(helpers.gameState,unit,previous);
      helpers.logMessage(`狂战士【泣血】：消耗${actualCost}生命，下次攻击伤害+${Math.round(BALANCE.qixueDamageBonus * 100)}%、暴击率+${Math.round(BALANCE.qixueCritBonus * 100)}%并触发溅射`);
      return true;
    }
  },

  _getStacks(unit) {
    return getBloodRageStacks(unit);
  },

  getAttackBonus(unit) {
    return getBloodRageAttackBonus(unit);
  },

  getDefenseBonus(unit) {
    return getBloodRageDefenseBonus(unit);
  }
};
