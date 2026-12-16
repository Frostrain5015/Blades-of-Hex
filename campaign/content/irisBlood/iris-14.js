import { scenarioFromConfig } from '../../runtime/scenarioFromConfig.js';
import { gameState } from '../../../js/state.js';
import { DECK_COMPOSITION } from '../../../rules/constants.js';
import { syncCityHpMirrors } from '../../../rules/citySiege.js';
import { isWaterTile, tileCoordinateKey } from '../../../rules/surfaces.js';
import { createRng } from '../../../core/rng.js';
import { IRIS_BLOOD_ID, IRIS_BLOOD_STORAGE_KEY } from './chronicle.js';
import {
    griffinBoard,griffinUnits,griffinFleetGroups,griffinFactions,griffinStoryCommanders,griffinObjectives,
    GRIFFIN_BRIDGE_CELLS,GRIFFIN_CITY_HP,GRIFFIN_MINES,GRIFFIN_SALVO_BATTERIES,GRIFFIN_SALVO_BATTERY_HP,
    GRIFFIN_SITES,GRIFFIN_TOWER_SITES
} from './griffinGateMap.js';
import { GRIFFIN_PERSONAL_SHIELD, GRIFFIN_SPEED_ROUND, GRIFFIN_TOWER_COUNT, griffinStars } from './griffinGateRules.js';
import { createGriffinGateFlow } from './griffinGateFlow.js';
import { prepareKing } from './royal.js';

const config = scenarioFromConfig({
    id:'iris-14',displayId:'14',title:'铁花不开',chronicleId:IRIS_BLOOD_ID,seed:0x1414,
    intro:{campaignTitle:'染血的鸢尾花',chapterTitle:'第五幕 · 鸢尾落处'},
    factionRuleMode:'synergy',weather:'clear',turnLimit:0,
    mechanics:{airCommands:true,fogOfWar:false,weatherEffects:false},
    localPlayerCamp:'crown',turnOrder:['crown','petra','guard'],
    factions:griffinFactions,
    diplomacy:{crown:{petra:'ally',guard:'enemy'},petra:{crown:'ally',guard:'enemy'},guard:{crown:'enemy',petra:'enemy'}},
    gold:{crown:28,petra:0,guard:22},hands:{crown:[],petra:[],guard:[]},
    storyCommanders:griffinStoryCommanders,board:griffinBoard,units:griffinUnits,unitGroups:griffinFleetGroups,objectives:griffinObjectives,
    result:{eliminateEnemy:false,winText:'瓦罗已倒下，狮鹫门已由王国军接管。',loseText:'王国军未能接管狮鹫门。'}
}, {storageKey:IRIS_BLOOD_STORAGE_KEY});

export default {
    ...config,
    portraits:['adrian','centurion','berserker','minister','ironGuard'],
    calculateResult(victory,api) {
        const result=config.calculateResult(victory,api), battle=gameState._griffinGate;
        const facts=battle?.result||{round:battle?.round,lastEnded:battle?.lastEnded,supplyLost:!!battle?.supplyLost};
        const optionals=victory?[
            {id:'speed',text:'第 15 个王国军回合结束前获胜',
                done:facts.round<=GRIFFIN_SPEED_ROUND && facts.lastEnded<GRIFFIN_SPEED_ROUND},
            {id:'supply',text:'西营与粮食市场从未失守',done:!facts.supplyLost}
        ]:[];
        return {...result,stars:griffinStars(victory,facts),optionals,
            completedOptionalObjectives:optionals.filter(item=>item.done).map(item=>item.id)};
    },
    buildBattlefield() {
        const built=config.buildBattlefield();
        const state=gameState,find=({q,r})=>state.tileMap.get(q+','+r);
        state.factionRuleMode='synergy';
        state.airForce=true;
        state.cardDrawPile=[...DECK_COMPOSITION];
        for (let i=state.cardDrawPile.length-1;i>0;i--) {
            const j=state.rng.int(i+1);
            [state.cardDrawPile[i],state.cardDrawPile[j]]=[state.cardDrawPile[j],state.cardDrawPile[i]];
        }
        const bridge=GRIFFIN_BRIDGE_CELLS.map(find);
        bridge.forEach((tile,i)=>{
            if(isWaterTile(tile))tile._campaignBridgeLinks=new Set(
                [bridge[i-1],bridge[i+1]].filter(Boolean).map(tileCoordinateKey));
        });
        for(const point of GRIFFIN_MINES) {
            const tile=find(point);
            if(!isWaterTile(tile)||tile.unit||tile.isPort)continue;
            tile._minePlanted=true;
            tile._mineCampKey=state.factions.guard.id;
            tile._mineType='water';
        }
        // Tower draws vary across retries, without shifting the deck,
        // ordinary combat, or any other scenario's deterministic RNG.
        const source=globalThis.crypto;
        const towerSeed=source?.getRandomValues?source.getRandomValues(new Uint32Array(1))[0]
            : Math.floor(Math.random()*0x100000000);
        const towerRng=createRng(towerSeed);
        const towerSites=GRIFFIN_TOWER_SITES.flatMap(site=>{
            const tile=find(site);
            if(!tile || tile.renderOnly===true || tile.playable===false || tile.unit || tile.isCity || tile.isUrban || tile.installation
                || tile.fieldFortification || tile._minePlanted || isWaterTile(tile)!==(site.surface==='water'))return [];
            if(site.phase!=='inner')tile._campaignReservedForTower=true;
            return [{...site,tile}];
        });
        const towers=Array.from({length:GRIFFIN_TOWER_COUNT},(_,i)=>({
            id:'griffin-tower-'+(i+1),siteId:null,name:'供能塔',tile:null,hp:0,maxHp:0,camp:state.factions.guard,
            fieldFortification:{type:'flak',campKey:state.factions.guard.id,ownerKnown:true}
        }));
        const sites=Object.fromEntries(Object.entries(GRIFFIN_SITES).map(([key,at])=>[key,find(at)]));
        for (const tile of [sites.outwork,sites.barracks]) {
            tile._campaignMaxHp=tile.maxHp=tile.hp=GRIFFIN_CITY_HP;
            tile._campaignNoAutoRegen=true;
            syncCityHpMirrors(tile,state.tileMap);
        }
        let boss=null;
        for (const {unit} of state.tiles) {
            if (!unit) continue;
            unit.hp=unit.displayHp=unit.maxHp;
            unit.remainingMP=unit.displaySpeed=unit.getEffectiveSpeed();
            if (GRIFFIN_SALVO_BATTERIES.some(site=>site.id===unit.id)) {
                unit.hp=unit.displayHp=unit.maxHp=GRIFFIN_SALVO_BATTERY_HP;
                unit._campaignCanMove=false;
                unit._rankLocked=true;
            } else if (unit.id==='adrian') {
                prepareKing(unit);
                unit._campaignNameplate='阿德里安';
                unit._campaignUnitPassive.desc='为 3 格内一支友军恢复 33% 最大生命及全部行动力并解除普通禁锢。阿德里安不能普攻。';
            } else if (unit.id==='varo') {
                boss=unit;
                unit._campaignBossPassives=[];
                unit._campaignCanMove=false;
                // Keep losses between windows: the authored 45-point shield
                // recharge is the only automatic recovery, not rank or city HP.
                unit._campaignNoPassiveRegen=true;
                unit._campaignManualShieldRecharge=true;
                unit._shield=unit._displayShield=unit._shieldTurns=0;
                unit._shieldMax=GRIFFIN_PERSONAL_SHIELD;
            }
        }
        state._griffinGate={towers,towerSites,towerRng,towerSeed,sites,boss,bridge,route:null,supplyLost:false,result:null,cheated:false};
        return built;
    },
    createFlow: api => createGriffinGateFlow(gameState,api)
};
