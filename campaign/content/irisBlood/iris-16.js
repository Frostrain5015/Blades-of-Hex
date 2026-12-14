// 《染血的鸢尾花》终章 · 以战棋权谋修订版详稿为准，不使用旧版第 15 关地图。
import { scenarioFromConfig } from '../../runtime/scenarioFromConfig.js';
import { gameState } from '../../../js/state.js';
import { DECK_COMPOSITION } from '../../../rules/constants.js';
import { syncCityHpMirrors } from '../../../rules/citySiege.js';
import { IRIS_BLOOD_ID, IRIS_BLOOD_STORAGE_KEY } from './chronicle.js';
import { IRIS_FINALE_REQUIRED_LEADERS, IRIS_FINALE_DEFEAT_CONDITION } from './finaleConditions.js';
import { createFinaleFlow } from './finaleFlow.js';
import { prepareKing } from './royal.js';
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
const conditions = [
    {id:'chapel',text:'【王室圣堂】立足点全程未失守'},
    {id:'time',text:'18 回合内结束战斗'}
].map(o => ({...o,when:[{kind:'objectiveStatusIs',objective:o.id,status:'completed'}]}));

const scenario = scenarioFromConfig({
    id:'iris-16', displayId:'16', title:'王冠之重', chronicleId:IRIS_BLOOD_ID, seed:0x1616,
    intro:{campaignTitle:'染血的鸢尾花',chapterTitle:'第五幕 · 鸢尾落处'},
    airForce:false, factionRuleMode:'synergy', weather:'clear', turnLimit:0,
    mechanics:{airCommands:false,fogOfWar:false,weatherEffects:false},
    localPlayerCamp:'crown', turnOrder:['crown','guard'],
    factions:[
        {id:'crown',name:'奥雷利亚王国',color:'red',controller:'human',flagUrl:'img/flags/aurelia-kingdom.svg',
            active:true,participatesInTurns:true,canRecruit:true,airfieldCap:0},
        {id:'guard',name:'摄政府',color:'purple',controller:'scripted',flagUrl:'img/flags/aurelia-regency.svg',
            active:true,participatesInTurns:true,canRecruit:false,airfieldCap:0}
    ],
    diplomacy:{crown:{guard:'enemy'},guard:{crown:'enemy'}},
    gold:{crown:24,guard:24}, hands:{crown:[],guard:[]},
    storyCommanders:[
        {id:'adrian',name:IRIS_FINALE_REQUIRED_LEADERS.adrian,portrait:'adrian'},
        {id:'marcus',name:IRIS_FINALE_REQUIRED_LEADERS.marcus,archetype:'centurion'},
        {id:'agrius',name:IRIS_FINALE_REQUIRED_LEADERS.agrius,archetype:'berserker'},
        {id:'cato',name:IRIS_FINALE_REQUIRED_LEADERS.cato,archetype:'minister'},
        {id:'severus',name:'塞维鲁',archetype:'advisor'}
    ],
    board:{
        layout:'hex',axialBounds:{q:9,r:6},
        cities:locations.slice(0,7).map(([q,r],i)=>({q,r,districtId:i+1,camp:i<2?'crown':'guard',
            radius:i===3?1:0,...(i===3?{hp:260}:{})})),
        placeNames:locations.map(([q,r,text])=>({q,r,text})),
        fortifications:[-1,0,1].map(r=>({q:2,r,type:'trench'}))
    },
    units:[
        unit('adrian','infantry','crown',-8,0,0,null,'adrian'),
        unit('marcus','infantry','crown',-7,0,3,'assaultInfantry','marcus'),
        unit('agrius','infantry','crown',-7,-1,3,'assaultInfantry','agrius'),
        unit('cato','infantry','crown',-5,4,3,'garrisonInfantry','cato'),
        // North column: infantry screen, artillery and cavalry towards the treasury.
        regular('crown-north-assault','infantry',-7,-3,'assaultInfantry'),
        regular('crown-north-screen','infantry',-8,-3,'garrisonInfantry'),
        regular('crown-north-gun','archer',-8,-4,'fieldGun'),
        regular('crown-north-horse','cavalry',-7,-5,'lightCavalry'),
        // Central column: support the named commanders without filling the gate.
        regular('crown-main-assault','infantry',-6,0,'assaultInfantry'),
        regular('crown-main-screen','infantry',-6,1,'garrisonInfantry'),
        regular('crown-main-gun','archer',-8,-1,'fieldGun'),
        regular('crown-main-horse','cavalry',-9,1,'heavyCavalry'),
        // Southern column: the chapel has its own screen and mobile reserve.
        regular('crown-chapel-screen','infantry',-6,4,'garrisonInfantry'),
        regular('crown-chapel-assault','infantry',-5,5,'assaultInfantry'),
        regular('crown-chapel-gun','archer',-6,5,'fieldGun'),
        regular('crown-chapel-horse','cavalry',-7,5,'heavyCavalry'),
        unit('severus','infantry','guard',0,0,4,'garrisonInfantry','severus'),
        watch('outer-watch',-2,0), watch('treasury-watch',-1,-4),
        unit('north-arch','mgNest','guard',3,-2,0),
        unit('south-arch','mgNest','guard',3,2,0),
        unit('north-gun','archer','guard',4,-2,2,'fieldGun'),
        unit('south-gun','archer','guard',4,2,2,'fieldGun')
    ],
    objectives:{
        throne:{title:'击败塞维鲁',detail:'夺取王室御库可削弱增援。阿德里安可以治疗并解除友军控制。'+IRIS_FINALE_DEFEAT_CONDITION,main:true,active:true},
        chapel:{title:conditions[0].text,detail:'由佩特拉盟军卡托驻守，防止敌骑切断南翼。',active:true,main:false},
        time:{title:conditions[1].text,detail:'超过 18 回合仍可完成任务。',active:true,main:false}
    },
    optionalObjectives:conditions,
    result:{eliminateEnemy:false,winText:'击败三阶段塞维鲁并占领王座厅。',
        loseText:'王军已无力夺回王座厅。',starRules:conditions.map(o=>({when:o.when,label:o.text}))}
},{storageKey:IRIS_BLOOD_STORAGE_KEY});

export default {
    ...scenario,
    battleBgm: 'iris_finale_bgm',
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
            if (unit.id === 'adrian') prepareKing(unit);
            if (unit.id === 'cato') unit._campaignEffects.push({id:'petra',name:'佩特拉盟军',
                emoji:'⚜️',desc:'与王军共同行动，驻守王室圣堂时发动屯田。'});
            if (unit.id === 'severus') {
                unit._royalBadge = 'regent';
                unit._regentBaseHp = unit.maxHp;
                setPhase(unit,1);
            }
        }
        return built;
    },
    createFlow: api => createFinaleFlow(gameState,api)
};
