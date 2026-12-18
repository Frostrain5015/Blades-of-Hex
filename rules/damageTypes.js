export const MAGIC_DAMAGE = 'magic';

// Keep the established source tags: they also govern attribution, evasion,
// shields and aura triggers. Damage category is a separate UI/result contract.
export function resultDamageType(source, effect) {
    return source === 'true' || effect === 'fireSea' ? MAGIC_DAMAGE : 'physical';
}

export function isMagicDamageFloat(entry) {
    // Older match logs and peers predate the canonical damageType field.
    return entry?.damageType === MAGIC_DAMAGE
        || (!entry?.damageType && Boolean(entry?.isTrueDmg || entry?.isPoison));
}
