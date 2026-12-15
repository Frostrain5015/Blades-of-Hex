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

const locations = [
    [-8,0,'青铜正门破口'],[-5,4,'王室圣堂'],[-1,-4,'王室御库'],[-2,0,'外廷正殿'],
    [8,-3,'北内廷卫营'],[8,3,'南内廷卫营'],[6,0,'王座厅'],
    [3,-2,'北翼拱门堡'],[3,2,'南翼拱门堡'],[2,0,'御道长阶']
];
const unit = (id,type,camp,q,r,rank,specializationKey,storyCommander) =>
    ({id,type,camp,q,r,rank,specializationKey,storyCommander});
const watch = (id,q,r) => unit(id,'infantry','guard',q,r,2,'garrisonInfantry');
const regular = (id,type,q,r,specializationKey) => unit(id,type,'crown',q,r,2,specializationKey);
const objectives = {
    throne:{title:'击败塞维鲁',detail:'塞维鲁仍然在负隅顽抗，率领王国军彻底击败他。',main:true,active:true},
    treasury:{title:'攻占王室御库',detail:'夺回被塞维鲁窃取的王室国库以获取额外战斗资金。',main:false,active:true},
    petra:{title:'保护佩特拉盟军',detail:'卡托正在努力防守王室圣堂，记得对盟友伸出援手。',main:false,active:false}
};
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
        {id:'guard',name:'摄政府',color:'purple',controller:'scripted',flagUrl:'img/flags/aurelia-regency.svg',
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
    board:{
        layout:'hex',axialBounds:{q:9,r:6},
        cities:locations.slice(0,7).map(([q,r],i)=>({q,r,districtId:i+1,camp:i===0?'crown':i===1?'petra':'guard',
            radius:i===3?1:0,...(i===3?{hp:260}:{})})),
        placeNames:locations.map(([q,r,text])=>({q,r,text})),
        fortifications:[-1,0,1].map(r=>({q:2,r,type:'trench'}))
    },
    units:[
        unit('adrian','infantry','crown',-8,0,0,null,'adrian'),
        unit('marcus','cavalry','crown',-7,0,4,'heavyCavalry','marcus'),
        unit('agrius','infantry','crown',-7,-1,4,'assaultInfantry','agrius'),
        unit('cato','archer','petra',-5,4,3,'fieldGun','cato'),
        // North column: infantry screen, artillery and cavalry towards the treasury.
        regular('crown-north-assault','infantry',-7,-3,'assaultInfantry'),
        regular('crown-north-screen','infantry',-8,-2,'garrisonInfantry'),
        regular('crown-north-gun','archer',-8,-4,'fieldGun'),
        regular('crown-north-horse','cavalry',-7,-5,'lightCavalry'),
        // Central artillery and a southern rider are under player control, not Petra's.
        regular('crown-main-assault','infantry',-6,0,'assaultInfantry'),
        regular('crown-main-screen','infantry',-6,1,'garrisonInfantry'),
        regular('crown-main-gun','archer',-8,1,'fieldGun'),
        regular('crown-south-horse','cavalry',-7,3,'lightCavalry'),
        // Petra's yellow-banner garrison holds its positions around the chapel.
        unit('petra-chapel-screen','infantry','petra',-6,4,2,'garrisonInfantry'),
        unit('petra-chapel-gun','archer','petra',-6,5,2,'fieldGun'),
        unit('petra-chapel-horse','cavalry','petra',-7,5,2,'heavyCavalry'),
        unit('severus','infantry','guard',0,0,4,'garrisonInfantry','severus'),
        watch('outer-watch',-2,0), watch('treasury-watch',-1,-4),
        // The treasury watch is the only opening mobile-body blocker along the northern gallery.
        watch('reserve-line-south',0,2),
        unit('reserve-south-horse','cavalry','guard',5,2,2,'lightCavalry'),
        unit('reserve-south-assault','infantry','guard',4,3,2,'assaultInfantry'),
        unit('north-arch','mgNest','guard',3,-2,0),
        unit('south-arch','mgNest','guard',3,2,0),
        unit('north-gun','archer','guard',4,-2,2,'fieldGun'),
        unit('south-gun','archer','guard',4,2,2,'fieldGun')
    ],
    objectives,
    optionalObjectives:optionals,
    result:{eliminateEnemy:false,winText:'塞维鲁在第三阶段阵亡，王军获胜。',loseText:'王军未能击败塞维鲁。'}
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
                unit._regentBaseHp = unit.maxHp;
                setPhase(unit,1);
            }
        }
        return built;
    },
    createFlow: api => createFinaleFlow(gameState,api)
};
