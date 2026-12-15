// 奥雷利亚规则事件到通用阵营协同 Hero 的轻量适配层。
import { AURELIA_FACTION_SYNERGY } from '../rules/factionSynergies.js';
import {
    playFactionSynergyPresentation,
    registerFactionSynergyFollowup
} from './factionSynergyPresentation.js';
import { createRescueLinkFollowup } from './factionSynergyFollowups/rescueLink.js';
import { holdAureliaOathHealth } from './aureliaOathHealth.js';
import { gameState } from './state.js';

registerFactionSynergyFollowup('rescue-link', createRescueLinkFollowup);

export function playAureliaOathPresentation(event) {
    const accepted=playFactionSynergyPresentation(event, AURELIA_FACTION_SYNERGY.hero);
    if (accepted && ['rescuerX','rescuerY','rescuedX','rescuedY'].every(key=>Number.isFinite(event?.[key]))) {
        holdAureliaOathHealth(gameState,event);
    }
}

