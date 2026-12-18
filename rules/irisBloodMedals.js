// 奖章只作用于新版战役的本地玩家阵营，不影响旧档、多人、AI 或其他战役。
import { sanitizeIrisMedals } from '../campaign/irisMedalData.js';
import { campToKey } from './camps.js';
import { isFriendly, isHostile } from './diplomacy.js';
import { getUnitBaseType, UNIT_CONFIG } from './units.js';
import { getRoundIndex } from './turns.js';
import { presentAureliaBlessingGain } from '../js/aureliaBlessingFeedback.js';

export function hasIrisMedal(state, medalId, camp) {
    return Boolean(state?.campaignMode && state.campaignId === 'iris-blood' && state.localPlayerCampKey
        && camp && campToKey(camp) === state.localPlayerCampKey && state._irisMedals?.includes(medalId));
}

const domain=unit=>unit?.config?.movementDomain ?? UNIT_CONFIG[unit?.type]?.movementDomain;
export function ignoresIrisTransportPenalty(state, unit) {
    return domain(unit)==='land' && !unit?._isDrone && unit?.type!=='drone' && hasIrisMedal(state,17,unit?.camp);
}

export function isIrisNavalMedalTarget(unit) {
    return domain(unit)==='naval' || (domain(unit)==='land' && !!unit?.isEmbarked);
}

export function getIrisNavalMedalDefense(state, unit) {
    return domain(unit)==='naval' && hasIrisMedal(state,17,unit?.camp) ? .20 : 0;
}

export function hasIrisPurpleHeart(state, camp) {
    return hasIrisMedal(state,10,state?.localPlayerCampKey) &&
        isFriendly(state,state.localPlayerCampKey,camp);
}

export function getIrisPurpleHeartDamage(state, attacker, target) {
    if (!(target?.hp>0 && target.maxHp>0) || !hasIrisPurpleHeart(state,attacker?.camp)
        || !isHostile(state,attacker.camp,target.camp)) return 0;
    return Math.max(1,Math.round(target.maxHp*.07));
}

export function getIrisDrawBaseCost(base, state, camp) {
    return hasIrisMedal(state, 18, camp) ? Math.max(1, base - 1) : base;
}

export function getIrisAirfieldBaseCost(base, state, camp) {
    return hasIrisMedal(state, 20, camp) ? Math.max(1, Math.round(base*.5)) : base;
}

export function getIrisAirDamageBonus(state, camp, kind) {
    return ['strafe','bombing','stukaDiveBomb','diveStrafe','carpetBomb','drone'].includes(kind) && hasIrisMedal(state,20,camp) ? .20 : 0;
}

export function isIrisArtilleryMedalTarget(unit) {
    return getUnitBaseType(unit)==='archer';
}

export function getIrisArtilleryDefenseBonus(state,unit) {
    return isIrisArtilleryMedalTarget(unit) && hasIrisMedal(state,19,unit.camp) ? .15 : 0;
}

export function getIrisArtilleryCritBonus(state,unit) {
    return isIrisArtilleryMedalTarget(unit) && hasIrisMedal(state,19,unit.camp) ? .25 : 0;
}

// 只在规则明确授予再次行动时调用，不在自然回合刷新或普通移动时触发。
export function applyIrisSecondAction(state, unit) {
    if (!unit || unit.hp <= 0 || !hasIrisMedal(state, 14, unit.camp)
        || campToKey(state.currentCamp) !== state.localPlayerCampKey) return false;
    const round = getRoundIndex(state);
    if (unit._irisSecondActionRound === round) return false;
    unit._irisSecondActionRound = round;
    const alreadyProtected = (unit._aureliaOathUntilRound || 0)>round;
    unit._aureliaOathUntilRound = Math.max(unit._aureliaOathUntilRound || 0, round + 1);
    if (!alreadyProtected) presentAureliaBlessingGain(unit.tile,{state});
    return true;
}

export function applyIrisOpeningMedals(state, ids) {
    if (!state?.campaignMode || state.campaignId !== 'iris-blood' || !state.localPlayerCampKey) return [];
    if (Array.isArray(state._irisMedals)) return [...state._irisMedals];
    const equipped = sanitizeIrisMedals(ids);
    state._irisMedals = equipped;
    const key = state.localPlayerCampKey;
    if (equipped.includes(1)) {
        for (const { unit } of state.tiles || []) {
            if (!unit || unit.hp <= 0 || !(unit.isCommanderUnit || unit.commander) || !hasIrisMedal(state, 1, unit.camp)) continue;
            const prev = unit.maxHp;
            const hpRatio = unit.hp / prev;
            (unit._campaignEffects ||= []).push({ id: 'iris-medal-oath', irisMedalId: 1, name: '鸢尾花誓章', statMods: { hpPct: 25 } });
            unit.refreshCampaignEffectState?.();
            unit.hp = Math.max(1, Math.min(unit.maxHp, Math.round(unit.maxHp * hpRatio)));
            unit.displayHp = unit.hp;
        }
    }
    if (equipped.includes(5) && state.playerGold) state.playerGold[key] = (state.playerGold[key] || 0) + 10;
    if (equipped.includes(18) && state.playerHands) {
        const hand=state.playerHands[key] || [];
        if(!hand.some(card=>(card?.id || card)==='forceMarch')) {
            // This is an opening grant, not a draw. Never discard an existing card.
            state.playerHands[key]=['forceMarch',...hand];
        }
    }
    return [...equipped];
}
