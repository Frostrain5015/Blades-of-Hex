const STRAFE_STEP_PERCENT = 5;
const STRAFE_ATTACK_CAP = 15;

export const STRAFE_MISSING_HP_TEXT = `目标生命值每损失${STRAFE_STEP_PERCENT}%，攻击力+1（最多+${STRAFE_ATTACK_CAP}）`;

export function getStrafeMissingHpAttack(target) {
    const maxHp = target?.maxHp;
    const hp = target?.hp;
    if (!Number.isFinite(maxHp) || maxHp <= 0 || !Number.isFinite(hp)) return 0;
    const missing = Math.max(0, maxHp - hp);
    return Math.min(STRAFE_ATTACK_CAP, Math.floor(missing * (100 / STRAFE_STEP_PERCENT) / maxHp));
}
