import { Unit } from '../../../js/Unit.js';
import { AI_ACTION_DELAY_MS } from '../../../ai/presentationTiming.js';
import { waitForFactionSynergyPresentations } from '../../../js/factionSynergyPresentation.js';
import { emit } from '../../../js/eventBus.js';
import { updateUI, clearselection, logMessage, notify } from '../../../js/state.js';
import { changeUnitCamp } from '../../../js/commanderInterface.js';
import { getMovableTiles, getAttackableTiles, moveUnit, attackUnit, attackCityTile,
    recalcAllFlankingMorale } from '../../../js/gameLogic.js';
import { hexDistance, invalidateBoard } from '../../../js/config.js';
import { playSound, stopBattleBGM } from '../../../js/audio.js';
import { getRound } from '../../../rules/turns.js';
import { syncCityHpMirrors } from '../../../rules/citySiege.js';
import { scenes, battleLines } from './finaleScript.js';
import { IRIS_FINALE_REQUIRED_LEADERS } from './finaleConditions.js';
import { playTheatre } from './theatre.js';
import { createSequence, delay } from './sequence.js';
import { enableRoyal, bindGeneral, tickPalaceLocks, refreshRoyalAura } from './royal.js';
import { createFinaleFx } from './finaleFx.js';
import { at, alive, PHASES, TREASURY_REWARD, selectTargets, lowerMorale, planBodyguard,
    relocate, setPhase, takeTreasury, reinforceWings } from './palaceRules.js';

function deploy(state,spec,tile,id) {
    const [type,specializationKey,rank]=spec;
    const unit=new Unit(type,state.factions.guard,tile,false,id);
    unit._rank=rank;
    unit.specializationKey=specializationKey;
    unit._rebuildRankProfile({adjustResources:false});
    unit.hp=unit.displayHp=unit.maxHp;
    unit.remainingMP=unit.displaySpeed=unit.getEffectiveSpeed();
    return unit;
}

export function createFinaleFlow(state,api) {
    // The controller constructs a flow before it builds the board. Resolve
    // references only at onLevelStarted, never against the previous match.
    const sequence=createSequence(state),signal=sequence.signal;
    let boss,chapel,throne,fx,disposeRoyal;
    let active=false,transitioning=false,ending=false,defeated=false,failed=false;
    let previous=null,whispered=false,raided=false;
    const valid=()=>active && !failed && !signal.aborted && !state.gameOver;
    const crown=()=>state.factions.crown,guard=()=>state.factions.guard;
    const theatre=spec=>playTheatre({...spec,signal});
    const talk=(beats,onBeat)=>theatre({scene:'battle',beats,onBeat});
    const spawn=(spec,tile,id)=>deploy(state,spec,tile,id);
    const status=(id,value)=>{
        if (state.objectiveStates[id]!==value) api.setObjectiveStatus(id,value);
    };

    async function opening() {
        await theatre(scenes.opening);
        if (!valid()) return;
        const outer=at(state,-2,0),vault=at(state,-1,-4);
        await fx.lookAt([outer,boss.tile]);
        await talk([{name:'外廷正殿',text:'塞维鲁 · 摄政余威　　外廷正殿（共享城防 260）'}]);
        if (!valid()) return;
        await fx.lookAt([vault]);
        await talk([{name:'王室御库',text:'紫方正从御库源源不断向南北卫营拨款扩军，夺取御库可大幅削弱敌方增援速度'}]);
        if (!valid()) return;
        await fx.lookAt([chapel]);
        await talk([{name:'王室圣堂',text:'圣堂是我军东进的南翼支点与经济枢纽，绝不可被紫方骑兵夺回；宫廷穹顶内部作战，本关全程禁用空军'}]);
        if (!valid()) return;
        await talk(battleLines.tour.slice(0,1));
        await fx.lookAt([at(state,-7,-1)]);
        await talk(battleLines.tour.slice(1,2));
        await fx.lookAt([at(state,-7,0)]);
        await talk(battleLines.tour.slice(2));
        await fx.lookAt([]);
    }

    async function passive(opening=false) {
        const targets=selectTargets(state,boss,{opening,previous});
        if (!targets.length || !valid()) return;
        const phase=boss._regentPhase;
        logMessage('塞维鲁【'+PHASES[phase].ability+'】 · '+targets.map(u=>u.commanderName||u.config.name).join('、'));
        if (phase===1) {
            await fx.whisper(targets,()=>{
                for (const target of targets) {
                    lowerMorale(state,target,1);
                    emit('fx:morale',{unit:target});
                }
            });
            if (!whispered) {
                whispered=true;
                await talk(battleLines.whisper);
            }
        } else {
            const target=targets[0];
            if (phase===2) {
                previous=target.id;
                await fx.chain(target,()=>bindGeneral(target,3));
            } else {
                await fx.defect(target,()=>{
                    if (target.isCommanderUnit) {
                        lowerMorale(state,target,0);
                        bindGeneral(target,2,true);
                        emit('fx:morale',{unit:target});
                    } else {
                        changeUnitCamp(target,guard(),state.tiles);
                        target.morale=2;target.moralePenaltyUntil=target.moraleBoostUntil=0;
                        target.canAct=state.currentCamp===guard();
                        refreshRoyalAura(state);
                    }
                    recalcAllFlankingMorale();
                    invalidateBoard();
                });
            }
        }
        if (valid()) updateUI();
    }

    function checkVictory() {
        if (!valid() || ending || !defeated || throne.camp!==crown()) return;
        ending=true;
        const inTime=getRound(state)<=18;
        sequence.run(async()=>{
            status('throne','completed');
            if(state.objectiveStates.chapel!=='failed')status('chapel','completed');
            status('time',inTime?'completed':'failed');
            stopBattleBGM();
            fx.reset();
            for(const scene of [scenes.empty,scenes.print,scenes.tomb]) {
                if (!valid())return;
                await theatre(scene);
            }
            if (!valid())return;
            await theatre({scene:'credits',title:'终幕职员表',beats:[{text:'—— 全剧终 ——'}]});
            if (valid())api.win();
        });
    }

    async function finishRegent(attacker) {
        await fx.fall(()=>talk(battleLines.fall));
        if(!valid())return;
        defeated=true;
        boss._campaignDeathScene=true;
        boss.destroy(attacker);
        const guards=alive(state,guard());
        fx.surrender(guards);
        // Keep the grey pieces as visual props, not collision/target entries:
        // a capitulated garrison must not make the throne unreachable.
        for (const unit of guards) {
            unit.canAct=false; unit._campaignCanAct=false; unit._campaignTargetable=false;
            unit.tile.unit=null;
        }
        if (throne.camp!==crown()) {
            throne.hp=0;syncCityHpMirrors(throne,state.tileMap);
            fx.showFocus([throne]);
            notify('占领王座厅','info');
        }
        recalcAllFlankingMorale();invalidateBoard();updateUI();
        checkVictory();
    }

    async function shiftPhase() {
        const phase=boss._regentPhase+1;
        await fx.transfer(phase,()=>{
            relocate(state,boss,throne);
            setPhase(boss,phase);
            const plan=planBodyguard(state,phase);
            for (const [i,point] of plan.entries()) {
                point.unit=spawn(point.spec,point.tile,'bodyguard-'+phase+'-'+i);
                point.unit._campaignHidden=true;
            }
            invalidateBoard();
            return plan;
        });
        if(!valid())return;
        await theatre(phase===2?scenes.edict:scenes.letter);
        if(!valid())return;
        fx.reset();
        boss.godMode=false; boss._campaignTargetable=true; boss._campaignNoCounter=false;
        recalcAllFlankingMorale();refreshRoyalAura(state);
        await passive(true);
        if(!valid())return;
        if(phase===2) {
            await talk(battleLines.chains,(_,i)=>{state._royalPreview=i===1;});
            delete state._royalPreview;
        } else await talk(battleLines.betrayal);
        if(valid())updateUI();
    }

    function onUnitHpChanged({unit,newHp,sourceUnit}) {
        if(!valid() || unit!==boss || newHp>0 || transitioning || defeated)return;
        // Unit.applyDamage emits synchronously before its generic kill branch.
        // Keep this identity alive; otherwise XP, counters and kill triggers
        // would be paid three times or on the wrong side of an intermission.
        transitioning=true;
        boss.hp=1;boss.displayHp=0;boss.godMode=true;
        boss._campaignTargetable=false;boss._campaignNoCounter=true;
        sequence.run(async()=>{
            clearselection();
            if(boss._regentPhase===3)await finishRegent(sourceUnit);
            else await shiftPhase();
            transitioning=false;
        });
    }

    async function flank() {
        if (raided || !valid())return;
        raided=true;fx.showFocus([chapel]);
        await talk(battleLines.flank);fx.showFocus([]);
    }

    async function guardActionReady(earliest) {
        // Match the standard AI: pause before every visible order, including a
        // follow-up attack by the same unit, and respect queued hero animations.
        await delay(Math.max(0,Math.ceil(earliest-performance.now())),signal);
        if (!valid() || transitioning || defeated) return false;
        await waitForFactionSynergyPresentations();
        return valid() && !transitioning && !defeated && state.currentCamp===guard();
    }

    async function waitForGuardMovement(unit) {
        if (!unit?.movePath || !unit.movePathDuration) return;
        const now=performance.now();
        const endsAt=(unit.movePathStart || now)+unit.movePathDuration;
        await delay(Math.max(16,Math.ceil(endsAt-now)+32),signal);
    }

    async function guardTurn() {
        if(!valid() || defeated || transitioning)return;
        await passive();
        if(!valid() || transitioning)return;
        const sent=reinforceWings(state,spawn);
        if(sent.length) {
            logMessage('内廷卫营 · '+sent.map(u=>u._chapelRaid?'近卫骑兵':'皇家近卫').join('、'));
            playSound('spawn');invalidateBoard();
        }
        state.aiActing=true;
        let nextOrderAt=performance.now()+AI_ACTION_DELAY_MS;
        let issuedOrder=false;
        try {
            // Fixed guards hold the outer wall, treasury and artillery gates.
            // Mobile reserves press the front. The southern horsemen ignore
            // tempting side targets while the chapel remains out of reach.
            const units=alive(state,guard()).sort((a,b)=>Number(!!b._chapelRaid)-Number(!!a._chapelRaid));
            for(const unit of units) {
                if(!valid() || transitioning || defeated)break;
                if(unit.hp<=0 || !unit.canAct || unit._campaignCanAct===false)continue;
                const enemies=alive(state,crown()).sort((a,b)=>hexDistance(unit.tile,a.tile)-hexDistance(unit.tile,b.tile));
                const raid=unit._chapelRaid && chapel.camp!==guard();
                const goal=raid?chapel:enemies[0]?.tile;
                if(!goal)continue;
                const target=()=>getAttackableTiles(unit,{forAiAction:true}).sort((a,b)=>
                    hexDistance(a,goal)-hexDistance(b,goal)||Number(!a.unit)-Number(!b.unit))[0];
                const hold=unit===boss || unit.id==='outer-watch' || unit.id==='treasury-watch'
                    || unit.id==='north-gun' || unit.id==='south-gun' || unit.config.building;
                if(!hold && (raid || !target())) {
                    const destination=getMovableTiles(unit).sort((a,b)=>hexDistance(a,goal)-hexDistance(b,goal)
                        ||Math.abs(a.r-goal.r)-Math.abs(b.r-goal.r))[0];
                    if(destination && hexDistance(destination,goal)<hexDistance(unit.tile,goal)) {
                        if (!(await guardActionReady(nextOrderAt))) break;
                        if (!unit.canAct || unit.hp<=0 || !getMovableTiles(unit).includes(destination)) continue;
                        issuedOrder=true; moveUnit(unit,destination);
                        await waitForGuardMovement(unit);
                        nextOrderAt=performance.now()+AI_ACTION_DELAY_MS;
                    }
                }
                if(raid && !raided && hexDistance(unit.tile,chapel)<=3)await flank();
                if(!valid() || transitioning || !unit.canAct || unit.hp<=0)continue;
                if(!target())continue;
                if (!(await guardActionReady(nextOrderAt))) break;
                if(!unit.canAct || unit.hp<=0)continue;
                const tile=target();
                if(!tile)continue;
                const opts={forAiAction:true,holdPosition:hold};
                issuedOrder=true; if(tile.unit)attackUnit(unit,tile.unit,opts);else attackCityTile(unit,tile,opts);
                await waitForGuardMovement(unit);
                nextOrderAt=performance.now()+AI_ACTION_DELAY_MS;
            }
            // No double pauses between attacks; only hold the remaining interval.
            if(issuedOrder && valid() && !transitioning && !defeated) await guardActionReady(nextOrderAt);
        } finally {
            if(!signal.aborted) {
                state.aiActing=false;
                clearselection();updateUI();
            }
        }
    }

    return {
        onLevelStarted() {
            active=true;
            boss=api.findUnit('severus');chapel=at(state,-5,4);throne=at(state,6,0);
            fx=createFinaleFx(state,boss,signal);
            disposeRoyal=enableRoyal(state,sequence);
            sequence.run(opening);
        },
        onTurnStarted({campKey}) {
            if(!valid())return;
            if(getRound(state)>18)status('time','failed');
            if(campKey==='guard' && !defeated)sequence.run(guardTurn);
        },
        onTurnEnded({camp}) {
            if(valid() && camp===crown())tickPalaceLocks(state,camp);
        },
        onUnitHpChanged,
        onUnitKilled({unitId}) {
            if(!valid() || !Object.hasOwn(IRIS_FINALE_REQUIRED_LEADERS,unitId))return;
            failed=true;
            // Do not wait behind the remaining enemy orders or a queued film.
            // Let the synchronous lethal action finish recording first.
            sequence.cancel();
            state.aiActing=false;
            fx.reset();
            stopBattleBGM();
            queueMicrotask(() => {
                if (active && !state.gameOver) api.fail(IRIS_FINALE_REQUIRED_LEADERS[unitId]+'阵亡。');
            });
        },
        onCityCaptured({cityTile,camp}) {
            if(!valid())return;
            if(cityTile===chapel && camp!==crown())status('chapel','failed');
            if(cityTile===at(state,-1,-4) && takeTreasury(state,state._campaignFlags)) {
                const text='王室御库 · 缴获战时军费 +$'+TREASURY_REWARD;
                notify(text,'info');logMessage(text);playSound('goldEarn');updateUI();
            }
            if(cityTile===throne)checkVictory();
        },
        onUnitMoved({unit,targetTile}) {
            if (!valid())return;
            if(unit.camp===crown() && targetTile===throne)checkVictory();
        },
        dispose() {
            active=false;sequence.cancel();disposeRoyal?.();fx?.dispose();
            delete state._campaignCamera;delete state._royalPreview;
            delete state.airForce;
        }
    };
}
