import { scenarioFromConfig } from '../../runtime/scenarioFromConfig.js';
import { gameState } from '../../../js/state.js';
import { computeCampBorders } from '../../../js/HexTile.js';
import { isLandTile } from '../../../rules/surfaces.js';
import { IRIS_BLOOD_ID, IRIS_BLOOD_STORAGE_KEY } from './chronicle.js';
import { prepareKing } from './royal.js';
import { createFordFlow } from './fordFlow.js';
import { installFordVisuals } from './fordVisuals.js';
import { FORD_HEALTH_STAR_TEXT, fordStars } from './fordRules.js';
import { fordBoard, fordUnits, fordFactions, fordStoryCommanders, fordObjectives,
    FORD_DOCK, FORD_MORTARS, FORD_RUNES, FORD_SITES, FORD_OCCUPIED_NORTH, FORD_OCCUPIED_DISTRICT } from './fordMap.js';

const configs = scenarioFromConfig({
    id:'iris-10',displayId:'10',title:'伊瑟无渡',chronicleId:IRIS_BLOOD_ID,seed:0x10e5,
    intro:{campaignTitle:'染血的鸢尾花',chapterTitle:'第三幕 · 我心如火'},
    factionRuleMode:'synergy',weather:'clear',turnLimit:0,
    mechanics:{recruitment:false,reinforcement:false,airCommands:false,weatherEffects:false,
        fogOfWar:false},
    localPlayerCamp:'crown',turnOrder:['crown','guard'],factions:fordFactions,
    diplomacy:{crown:{guard:'enemy',fleet:'ally'},fleet:{guard:'enemy'}},
    gold:{crown:0,guard:0,fleet:0},
    hands:{crown:['forceMarch','shield','forceMarch'],guard:[],fleet:[]},
    storyCommanders:fordStoryCommanders,board:fordBoard,units:fordUnits,objectives:structuredClone(fordObjectives),
    result:{eliminateEnemy:false,winText:'船已离岸。三位将领抵达货运码头。',loseText:'未能撤离伊瑟渡。'}
}, { storageKey:IRIS_BLOOD_STORAGE_KEY });

export default {
    ...configs,
    portraits:['adrian','centurion','titus','staller','nia'],
    buildBattlefield() {
        Object.assign(configs.objectives.escort,fordObjectives.escort);
        Object.assign(configs.objectives.hospital,fordObjectives.hospital);
        const result=configs.buildBattlefield();
        const state=gameState;
        state.factionRuleMode='synergy';
        const at=({q,r})=>state.tileMap.get(q+','+r);
        at(FORD_SITES.hospital)._campaignFreeReinforcementCamp='crown';
        for(const p of FORD_OCCUPIED_NORTH) {
            const tile=at(p);
            tile.camp=state.factions.guard;
            tile.districtId=FORD_OCCUPIED_DISTRICT;
            tile.startColor=tile.targetColor=tile.currentColor=tile.camp.color;
        }
        const land=state.tiles.filter(isLandTile);
        state.campBorderEdges=computeCampBorders(land,new Map(land.map(t=>[t.q+','+t.r,t])));
        const field=state._ford={
            round:1,crownCounter:state.turnCounter,frontier:-Infinity,intercepted:false,
            dead:new Set(),previousHits:new Set(),plan:[],lastBarrageRound:0,
            dock:new Set(FORD_DOCK.map(at)),
            runes:new Map(FORD_RUNES.map(p=>[p.q+','+p.r,at(p)])),runeFlashes:[],result:null
        };
        for(const {unit:u} of state.tiles) {
            if(!u)continue;
            if(u.id==='adrian') {
                prepareKing(u);
                u._campaignNameplate='阿德里安';
                u._campaignUnitPassive.desc='恢复 3 格内友军 33% 最大生命与全部行动力，并解除禁锢。';
            }
            if(u.camp===state.factions.fleet) {
                u._campaignCanAct=u._campaignCanMove=u._campaignCanAttack=false;
                u._campaignNoCounter=true;
                u.canAct=false;u.remainingMP=0;
            }
            if(u.tile.r>=4 && u.camp===state.factions.guard) {
                u._campaignCanMove=false;
                if(u.id==='rufus') {
                    u._campaignCanAttack=false;
                    u._campaignNameplate='鲁弗斯';
                }
            }
            if(FORD_MORTARS.some(p=>p.id===u.id)) {
                u._rankLocked=true;
                u._campaignCanAct=u._campaignCanAttack=false;
                u._campaignNoCounter=true;
                u.maxHp=u.hp=u.displayHp=280;
            }
        }
        field.installVisuals=()=>installFordVisuals(state,field);
        return result;
    },
    createFlow: api => createFordFlow(gameState,api,configs.objectives),
    calculateResult(victory,api) {
        const standard=configs.calculateResult(victory,api),result=gameState._ford?.result||{};
        const optionals=victory?[
            {id:'healthyLeaders',text:FORD_HEALTH_STAR_TEXT,done:!!result.healthyLeaders},
            {id:'cutoff',text:'撤离前击退鲁弗斯的前锋',done:!!result.cutoff}
        ]:[];
        return {...standard,stars:fordStars(victory,result),optionals,
            completedOptionalObjectives:optionals.filter(x=>x.done).map(x=>x.id)};
    }
};
