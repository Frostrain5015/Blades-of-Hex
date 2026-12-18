import { medals } from '../campaign/irisMedalData.js';
import { hasIrisMedal, hasIrisPurpleHeart, isIrisNavalMedalTarget, isIrisArtilleryMedalTarget } from '../rules/irisBloodMedals.js';
import { getRoundIndex } from '../rules/turns.js';

const byId = new Map(medals.map(medal => [medal.id, medal]));

// Show the army's loadout in socket order, even on a unit that cannot benefit.
// Only the existing combat rules grant bonuses; reading a passive never does.
export function buildIrisMedalPassives(unit, state) {
    const items = [];
    for (const id of state?._irisMedals || []) {
        const medal = byId.get(id);
        if (!medal || !(id===10 ? hasIrisPurpleHeart(state,unit?.camp) : hasIrisMedal(state,id,unit?.camp))) continue;
        let active = true;
        let status = '已佩戴';
        switch (id) {
            case 1: active = !!unit._campaignEffects?.some(effect => effect.irisMedalId === id); break;
            case 5:
            case 18: status = '开局已生效'; break;
            case 14:
                if (unit._irisSecondActionRound === getRoundIndex(state)) status = '本回合已触发';
                break;
            case 17: active = isIrisNavalMedalTarget(unit); break;
            case 19: active = isIrisArtilleryMedalTarget(unit); break;
        }
        items.push({
            key: 'iris-medal:' + id, medalId: id, label: medal.name, desc: medal.effect,
            kicker: '出战勋章', kind: 'passive', color: '#e7bf69', active,
            status: active ? status : '当前部队不适用'
        });
    }
    return items;
}

export function createIrisMedalIcon(id, className) {
    const ns = 'http://www.w3.org/2000/svg';
    const icon = document.createElementNS(ns, 'svg');
    icon.setAttribute('class', className);
    icon.setAttribute('aria-hidden', 'true');
    icon.setAttribute('viewBox', '0 0 120 138');
    icon.setAttribute('width', '88%');
    icon.setAttribute('height', '88%');
    icon.style.pointerEvents = 'none';
    const use = document.createElementNS(ns, 'use');
    use.setAttribute('href', '#award-' + id);
    icon.appendChild(use);
    return icon;
}
