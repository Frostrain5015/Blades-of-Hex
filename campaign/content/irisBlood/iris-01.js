import { scenarioFromConfig } from '../../runtime/scenarioFromConfig.js';
import { gameState } from '../../../js/state.js';
import { IRIS_BLOOD_ID, IRIS_BLOOD_STORAGE_KEY } from './chronicle.js';
import { drillBoard, drillFactions, drillFlags, drillObjectives, drillUnits, drillSpectators } from './drillMap.js';
import { readProgress } from '../../progress.js';
import { beginExercise, drillRating } from './drillRules.js';
import { createDrillFlow } from './drillFlow.js';

const config = scenarioFromConfig({
    id:'iris-01', displayId:'01', title:'花与剑', chronicleId:IRIS_BLOOD_ID, seed:0x0101,
    intro:{ campaignTitle:'染血的鸢尾花', chapterTitle:'第一幕 · 花旗向东' },
    weather:'clear', turnLimit:0,
    mechanics:{ recruitment:false, reinforcement:false, tacticalCards:false, airCommands:false,
        commanderSkills:false, factionSynergy:false, fortifications:false, weatherEffects:false, morale:false, fogOfWar:false },
    localPlayerCamp:'crown', turnOrder:['crown','guard'],
    // Peace with both drill sides: neutral units must not project command
    // ZoC or flanking pressure from behind the walls.
    factions:drillFactions, diplomacy:{ crown:{guard:'enemy',neutral:'ally'}, guard:{neutral:'ally'} },
    gold:{crown:0,guard:0,neutral:0}, hands:{crown:[],guard:[]},
    storyCommanders:[
        { id:'marcus', name:'马库斯', archetype:'centurion' },
        { id:'titus', name:'提图斯', portrait:'titus' },
        { id:'varro', name:'瓦罗', portrait:'ironGuard' },
        { id:'severus', name:'塞维鲁', portrait:'advisor' }
    ],
    board:drillBoard, units:[...drillUnits,...drillSpectators], objectives:structuredClone(drillObjectives),
    result:{ eliminateEnemy:false, winText:'中旗已守住。东征先锋旗归马库斯。', loseText:'先锋旗归近卫第三纵队。' }
}, { storageKey:IRIS_BLOOD_STORAGE_KEY });

export default {
    ...config,
    portraits:['centurion','titus','ironGuard','advisor'],
    buildBattlefield() {
        // The catalogue and prebattle panel retain the immutable first task.
        Object.assign(config.objectives.center, drillObjectives.center);
        const built = config.buildBattlefield();
        const flags = Object.fromEntries(Object.entries(drillFlags).map(([name, site]) =>
            [name, gameState.tileMap.get(site.q + ',' + site.r)]));
        gameState._drill = { ...beginExercise(), flags,
            firstMedal:!gameState._irisTrial && !readProgress(IRIS_BLOOD_STORAGE_KEY).scenarioStars['iris-01'] };
        // Keep the engine's district colors and capture fade. The stands
        // sit outside every district and keep their grass verge.
        for (const tile of gameState.tiles) {
            if (tile.districtId == null) tile.startColor = tile.currentColor = tile.targetColor = '#afaf7c';
            const {unit} = tile;
            if (!unit) continue;
            unit._rankLocked = true;
            unit.hp = unit.displayHp = unit.maxHp;
            unit.remainingMP = unit.displaySpeed = unit.getEffectiveSpeed();
            if (unit.camp === gameState.factions.neutral) {
                // Reuse the campaign's existing idle/protection switches.
                // The neutral seat never becomes the current camp.
                unit._campaignCanAct = unit._campaignCanMove = unit._campaignCanAttack = false;
                unit._campaignTargetable = false;
                unit._campaignNoCounter = true;
                unit.godMode = true;
            }
        }
        return built;
    },
    resultText(victory, result, reason) {
        const msg = config.resultText(victory, result, reason);
        const drill = gameState._drill;
        return victory && drill.firstMedal && !drill.cheated ? msg + '　获授【鸢尾花誓章】。' : msg;
    },
    calculateResult(victory, api) {
        return { ...config.calculateResult(victory, api), ...drillRating(gameState._drill, victory) };
    },
    createFlow: api => createDrillFlow(gameState, api, config.objectives)
};
