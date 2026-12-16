import { isHostile } from './diplomacy.js';

export const IRIS_BLOODLINE_EFFECT = Object.freeze({
    id:'iris-bloodline', name:'鸢尾血脉', emoji:'👑',
    desc:'行动力上限+2且受到敌人攻击时有33%概率闪避50%的伤害',
    statMods:Object.freeze({spdFlat:2})
});
export const IRIS_BLOODLINE_CHANCE = .33;
export const IRIS_BLOODLINE_REDUCTION = .50;

export function hasIrisBloodline(unit) {
    return unit?._campaignEffects?.some(effect=>effect.id===IRIS_BLOODLINE_EFFECT.id) === true;
}

export function rollIrisBloodlineDamage(state,target,damage,{source,attacker,sourceCampKey}={}) {
    // Only landed hostile attacks, including counters, splash and aircraft.
    // True damage, periodic hazards, friendly/self damage and unknown sources
    // keep their existing semantics and must not advance the combat RNG.
    if (!(damage>0) || (source!=='melee' && source!=='ranged' && source!=='air')
        || !hasIrisBloodline(target) || attacker===target
        || !isHostile(state,sourceCampKey ?? attacker?.camp,target.camp)) return damage;
    return state?.rng?.next() < IRIS_BLOODLINE_CHANCE ? damage*(1-IRIS_BLOODLINE_REDUCTION) : damage;
}
