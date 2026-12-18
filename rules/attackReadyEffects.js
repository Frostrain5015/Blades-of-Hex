import { COMMANDER_CONFIG } from './commanders.js';
import { percent } from './format.js';
import { areCommanderMechanicsSuppressed } from './movement.js';
import { isQixueArmed } from './qixue.js';

import { ATTACK_READY_RESULTS } from './attackReadyLabels.js';

const NO_READY_EFFECTS=Object.freeze([]);
const effect=(statusId,desc)=>({
    statusId,...ATTACK_READY_RESULTS[statusId],desc,status:'下次攻击生效'
});

export function isSmiteArmed(unit) {
    return unit?.hp>0 && unit.commander==='paladin' && unit.type!=='carrier'
        && unit._smiteReady===true && !areCommanderMechanicsSuppressed(unit);
}

export function getAttackReadyEffects(unit) {
    if (!(unit?.hp>0)) return NO_READY_EFFECTS;
    if (isQixueArmed(unit)) {
        const {qixueDamageBonus,qixueCritBonus}=COMMANDER_CONFIG.berserker.balance;
        return [
            effect('damageBoost',`下次攻击的伤害提高${percent(qixueDamageBonus)}，暴击率提高${percent(qixueCritBonus)}。`),
            effect('attackAreaExpanded','下次攻击沿攻击方向溅射目标后方与两侧的敌军，不增加主目标的瞄准距离。')
        ];
    }
    if (isSmiteArmed(unit)) {
        const b=COMMANDER_CONFIG.paladin.balance;
        const [min,max]=unit._smiteCharged
            ? [b.chargedSmiteMin,b.chargedSmiteMax] : [b.normalSmiteMin,b.normalSmiteMax];
        return [effect('addedMagicDamage',`下次攻击敌方单位时附带${min}～${max}点魔法伤害。`)];
    }
    return NO_READY_EFFECTS;
}
