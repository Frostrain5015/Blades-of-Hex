import { AURELIA_REGENT_NAME } from '../aureliaRegency.js';
// 《染血的鸢尾花》终章 · 以战棋权谋修订版详稿为准，不使用旧版第 15 关地图。
import { scenarioFromConfig } from '../../runtime/scenarioFromConfig.js';
import { gameState } from '../../../js/state.js';
import { DECK_COMPOSITION } from '../../../rules/constants.js';
import { syncCityHpMirrors } from '../../../rules/citySiege.js';
import { IRIS_BLOOD_ID, IRIS_BLOOD_STORAGE_KEY } from './chronicle.js';
import { IRIS_FINALE_LEADERS, applyCatoPenalty, finaleStars } from './finaleConditions.js';
import { createFinaleFlow } from './finaleFlow.js';
import { prepareKing } from './royal.js';
import { buildPalacePartitions } from './palaceWalls.js';
import { createPalaceCamera } from './palace.js';
import { setPhase } from './palaceRules.js';
import { objectives, palaceBoard, palaceUnits } from './palacePlan.js';

const optionals = Object.entries(objectives).filter(([,task])=>!task.main)
    .map(([id,task])=>({id,text:task.title,when:[{kind:'objectiveStatusIs',objective:id,status:'completed'}]}));

const scenario = scenarioFromConfig({
    id:'iris-16', displayId:'16', title:'王冠之重', chronicleId:IRIS_BLOOD_ID, seed:0x1616,
    intro:{campaignTitle:'染血的鸢尾花',chapterTitle:'第五幕 · 鸢尾落处'},
    airForce:false, factionRuleMode:'synergy', weather:'clear', turnLimit:0,
    mechanics:{airCommands:false,fogOfWar:false,weatherEffects:false},
    localPlayerCamp:'crown', turnOrder:['crown','petra','guard'],
    factions:[
        {id:'crown',name:'奥雷利亚王国',color:'red',controller:'human',flagUrl:'img/flags/aurelia-kingdom.svg',
            active:true,participatesInTurns:true,canRecruit:true,airfieldCap:0},
        {id:'petra',name:'佩特拉自治领',color:'yellow',controller:'scripted',flagUrl:'img/flags/petra-autonomy.svg',
            active:true,participatesInTurns:true,canRecruit:false,airfieldCap:0},
        {id:'guard',name:AURELIA_REGENT_NAME,color:'purple',controller:'scripted',flagUrl:'img/flags/aurelia-regency.svg',
            active:true,participatesInTurns:true,canRecruit:false,airfieldCap:0}
    ],
    diplomacy:{crown:{petra:'ally',guard:'enemy'},petra:{crown:'ally',guard:'enemy'},guard:{crown:'enemy',petra:'enemy'}},
    gold:{crown:24,petra:0,guard:24}, hands:{crown:[],petra:[],guard:[]},
    storyCommanders:[
        {id:'adrian',name:IRIS_FINALE_LEADERS.adrian,portrait:'adrian'},
        {id:'marcus',name:IRIS_FINALE_LEADERS.marcus,archetype:'centurion'},
        {id:'agrius',name:IRIS_FINALE_LEADERS.agrius,archetype:'berserker'},
        {id:'cato',name:IRIS_FINALE_LEADERS.cato,archetype:'minister'},
        {id:'severus',name:'塞维鲁',archetype:'advisor'}
    ],
    board:palaceBoard,
    units:palaceUnits,
    objectives,
    optionalObjectives:optionals,
    result:{eliminateEnemy:false,winText:'塞维鲁在第三阶段阵亡，王国军获胜。',loseText:'王国军未能击败塞维鲁。'}
},{storageKey:IRIS_BLOOD_STORAGE_KEY});

export default {
    ...scenario,
    battleBgm: 'iris_finale_bgm',
    calculateResult(victory, api) {
        const result=scenario.calculateResult(victory,api), flags=gameState._campaignFlags;
        const visible=result.optionals.filter(task=>gameState.objectiveStates[task.id]!=='hidden');
        return applyCatoPenalty({...result,optionals:visible,stars:finaleStars(victory,flags)},flags);
    },
    resultText(victory, res, reason) {
        const text = scenario.resultText(victory, res, reason);
        if (!victory || res.catoPenalty == null) return text;
        return text + (res.catoPenalty ? '卡托阵亡，扣除一星。' : '卡托阵亡，保留通关的一星。');
    },
    portraits:['adrian','centurion','berserker','minister','advisor','npcMale'],
    buildBattlefield() {
        const built = scenario.buildBattlefield();
        const state = gameState;
        state.factionRuleMode = 'synergy';
        state.airForce = false;
        // Campaign boards skip the skirmish deck initializer. Reuse its
        // seeded ground deck, with no free hand or airborne deployment.
        state.cardDrawPile = DECK_COMPOSITION.filter(id=>!['airdrop','airlift','carpetBomb','diveStrafe'].includes(id));
        for (let i=state.cardDrawPile.length-1;i>0;i--) {
            const j=state.rng.int(i+1);
            [state.cardDrawPile[i],state.cardDrawPile[j]]=[state.cardDrawPile[j],state.cardDrawPile[i]];
        }
        state._palacePartitions = buildPalacePartitions(state.tileMap);
        state._campaignBlockedEdges = state._palacePartitions.blocked;
        state._campaignCamera = createPalaceCamera(state);
        const outer = state.tileMap.get('-2,0');
        outer._campaignMaxHp = outer.maxHp = outer.hp = 260;
        syncCityHpMirrors(outer,state.tileMap);
        for (const {unit} of state.tiles) {
            if (!unit) continue;
            // Preset rank upgrades change the panel after the constructor;
            // start each party at its ranked health and movement cap.
            unit.hp = unit.displayHp = unit.maxHp;
            unit.remainingMP = unit.displaySpeed = unit.getEffectiveSpeed();
            if (unit.id === 'adrian') {
                prepareKing(unit);
                unit._campaignNameplate = '阿德里安';
            }
            if (unit.id === 'cato') {
                unit._campaignHpLossCapRatio = .25;
                // Damage without an attacker cannot credit the allied player
                // with a commander kill and cancel Cato's native morale loss.
                unit._campaignRequireHostileMoraleCredit = true;
                unit._campaignCanMove = false;
                unit._campaignEffects.push({id:'petra',name:'佩特拉盟军',
                    emoji:'⚜️',desc:'卡托留守王室圣堂，屯田收入归佩特拉。'});
            }
            if (unit.id === 'severus') {
                // A fixed change to the ranked panel feeds both the tooltip and combat.
                // Rebuilding this one unit's stats never adds a status or a passive.
                unit._scenarioBaseDefenseAdd = .25;
                unit._rebuildRankProfile({adjustResources:false});
                unit._royalBadge = 'regent';
                unit._campaignBossPassives = [];
                setPhase(unit,1);
            }
        }
        return built;
    },
    createFlow: api => createFinaleFlow(gameState,api)
};
