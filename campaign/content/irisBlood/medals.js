import { readCampaignProfile, writeCampaignProfile } from '../../../js/playerProfile.js';
import { readProgress } from '../../progress.js';
import { IRIS_MEDAL_UNLOCKS, sanitizeIrisMedals } from '../../irisMedalData.js';
import { IRIS_BLOOD_STORAGE_KEY, IRIS_BLOOD_SCENARIOS } from './chronicle.js';
import { runtimeConfig } from '../../../js/runtimeConfig.js';

const VARIABLE = 'equippedRoyalMedals';

export function getUnlockedIrisMedals(progress = readProgress(IRIS_BLOOD_STORAGE_KEY)) {
    return Object.entries(IRIS_MEDAL_UNLOCKS)
        .filter(([, id]) => progress?.scenarioStars?.[id] >= 1)
        .map(([medal]) => Number(medal));
}

export function readEquippedIrisMedals() {
    const progress = readProgress(IRIS_BLOOD_STORAGE_KEY);
    return sanitizeIrisMedals(progress.variables[VARIABLE], getUnlockedIrisMedals(progress));
}

export function setEquippedIrisMedals(ids) {
    const progress = readProgress(IRIS_BLOOD_STORAGE_KEY);
    const equipped = sanitizeIrisMedals(ids, getUnlockedIrisMedals(progress));
    const previous = readCampaignProfile(IRIS_BLOOD_STORAGE_KEY);
    writeCampaignProfile(IRIS_BLOOD_STORAGE_KEY, { ...previous, variables: { ...progress.variables, [VARIABLE]: equipped } });
    return equipped;
}

// Only the online finale preview loans medals. Neither the cabinet nor an
// exported game should treat a loan as an award or a completed prerequisite.
export function canTrialMedals(stageId) {
    return !runtimeConfig.isItch && IRIS_BLOOD_SCENARIOS.some(stage =>
        stage.id === stageId && stage.available && stage.previewUnlocked && stage.trialMedals);
}

const trialKey = stageId => IRIS_BLOOD_STORAGE_KEY + '.trial.' + stageId;

export function readIrisSortie(stageId) {
    const earned = getUnlockedIrisMedals();
    let ids = readEquippedIrisMedals();
    if (canTrialMedals(stageId)) {
        try {
            const saved = JSON.parse(sessionStorage.getItem(trialKey(stageId)));
            // An explicitly empty trial is different from no prior selection.
            if (Array.isArray(saved)) ids = sanitizeIrisMedals(saved);
        } catch { /* A blocked or malformed session falls back to actual awards. */ }
    }
    return { ids, borrowed: ids.some(id => !earned.includes(id)) };
}

export function setIrisSortie(stageId, ids) {
    if (!canTrialMedals(stageId)) return setEquippedIrisMedals(ids);
    const equipped = sanitizeIrisMedals(ids);
    try {
        sessionStorage.setItem(trialKey(stageId), JSON.stringify(equipped));
        return equipped;
    } catch {
        // Never fall back to a permanent write or claim an unsaved loadout.
        return null;
    }
}
