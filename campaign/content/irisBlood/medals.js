import { readCampaignProfile, writeCampaignProfile } from '../../../js/playerProfile.js';
import { readProgress } from '../../progress.js';
import { IRIS_MEDAL_UNLOCKS, sanitizeIrisMedals } from '../../irisMedalData.js';
import { IRIS_BLOOD_STORAGE_KEY } from './chronicle.js';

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
