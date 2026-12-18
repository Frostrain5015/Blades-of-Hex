import { isHostile } from './diplomacy.js';

export const IRIS_BLOODLINE_EFFECT = Object.freeze({
    id:'iris-bloodline', name:'鸢尾血脉', emoji:'👑',
    desc:'行动力上限+2且受到敌人攻击时有16%概率闪避全部伤害',
    statMods:Object.freeze({spdFlat:2})
});
export const IRIS_BLOODLINE_CHANCE = .16;

export function hasIrisBloodline(unit) {
    return unit?._campaignEffects?.some(effect=>effect.id===IRIS_BLOODLINE_EFFECT.id) === true;
}

export function rollIrisBloodlineDodge(state,target,{source,attacker,sourceCampKey}={}) {
    // Only landed hostile attacks, including counters, splash and aircraft.
    // True damage, periodic hazards, friendly/self damage and unknown sources
    // keep their existing semantics and must not advance the combat RNG.
    if ((source!=='melee' && source!=='ranged' && source!=='air')
        || !hasIrisBloodline(target) || attacker===target
        || !isHostile(state,sourceCampKey ?? attacker?.camp,target.camp)) return false;
    return state?.rng?.next() < IRIS_BLOODLINE_CHANCE;
}
