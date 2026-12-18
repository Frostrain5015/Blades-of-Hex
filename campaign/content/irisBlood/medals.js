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

// The online QA build can loan medals in every playable chapter. Neither
// the cabinet nor the export treats a loan as an award or a prerequisite.
export const irisMedalQaEnabled = !runtimeConfig.isItch && import.meta.env?.VITE_IRIS_TRIAL_ALL_MEDALS === '1';
export function canTrialMedals(stageId) {
    return !runtimeConfig.isItch && IRIS_BLOOD_SCENARIOS.some(stage =>
        stage.id === stageId && stage.available && (irisMedalQaEnabled || (stage.previewUnlocked && stage.trialMedals)));
}

const trialKey = stageId => IRIS_BLOOD_STORAGE_KEY + '.trial.' + stageId;
const qaKey = trialKey('qa');

function readTrial(key) {
    try {
        const saved=JSON.parse(sessionStorage.getItem(key));
        return Array.isArray(saved) ? sanitizeIrisMedals(saved) : null;
    } catch { return null; }
}

export function readIrisCabinetMedals(stageId) {
    return (irisMedalQaEnabled ? readTrial(qaKey) ?? readTrial(trialKey(stageId)) : null)
        ?? readEquippedIrisMedals();
}

export function setIrisCabinetMedals(ids) {
    return irisMedalQaEnabled ? writeTrial(qaKey,ids) : setEquippedIrisMedals(ids);
}

export function readIrisSortie(stageId) {
    const earned = getUnlockedIrisMedals();
    const ids=canTrialMedals(stageId)
        ? (irisMedalQaEnabled ? readIrisCabinetMedals(stageId) : readTrial(trialKey(stageId)) ?? readEquippedIrisMedals())
        : readEquippedIrisMedals();
    return { ids, borrowed: ids.some(id => !earned.includes(id)) };
}

export function setIrisSortie(stageId, ids) {
    if (!canTrialMedals(stageId)) return setEquippedIrisMedals(ids);
    return writeTrial(irisMedalQaEnabled ? qaKey : trialKey(stageId),ids);
}

function writeTrial(key,ids) {
    const equipped=sanitizeIrisMedals(ids);
    try {
        sessionStorage.setItem(key, JSON.stringify(equipped));
        return equipped;
    } catch {
        // Never fall back to a permanent write or claim an unsaved loadout.
        return null;
    }
}
