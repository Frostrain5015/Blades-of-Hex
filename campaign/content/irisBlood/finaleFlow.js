import { Unit } from '../../../js/Unit.js';
import { AI_ACTION_DELAY_MS } from '../../../ai/presentationTiming.js';
import { waitForFactionSynergyPresentations } from '../../../js/factionSynergyPresentation.js';
import { emit } from '../../../js/eventBus.js';
import { updateUI, clearselection, logMessage, notify } from '../../../js/state.js';
import { changeUnitCamp } from '../../../js/commanderInterface.js';
import { getMovableTiles, getAttackableTiles, moveUnit, attackUnit, attackCityTile,
    recalcAllFlankingMorale } from '../../../js/gameLogic.js';
import { hexDistance, invalidateBoard } from '../../../js/config.js';
import { spawnRecruitEffect } from '../../../js/effects.js';
import { playSound, stopBattleBGM } from '../../../js/audio.js';
import { getRound } from '../../../rules/turns.js';
import { scenes, battleLines } from './finaleScript.js';
import { IRIS_FINALE_REQUIRED_LEADERS } from './finaleConditions.js';
import { playTheatre } from './theatre.js';
import { animate, createSequence, delay } from './sequence.js';
import { settings } from '../../../js/settingsRuntime.js';
import { enableRoyal, bindGeneral, tickPalaceLocks, refreshRoyalAura } from './royal.js';
import { createFinaleFx } from './finaleFx.js';
import { at, alive, PHASES, TREASURY_REWARD, selectTargets, lowerMorale, planBodyguard,
    relocate, setPhase, takeTreasury, reinforceWings, springPalaceAmbushes } from './palaceRules.js';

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
    const epilogue=createSequence(state);
    let boss,chapel,throne,fx,disposeRoyal;
    let active=false,transitioning=false,defeated=false,failed=false;
    let previous=null,whispered=false,raided=false,frontier=-Infinity;
    const valid=()=>active && !failed && !signal.aborted && !state.gameOver;
    const crown=()=>state.factions.crown,petra=()=>state.factions.petra,guard=()=>state.factions.guard;
    const theatre=(spec,sceneSignal=signal)=>playTheatre({...spec,signal:sceneSignal});
    const talk=beats=>theatre({scene:'battle',beats});
    const spawn=(spec,tile,id)=>deploy(state,spec,tile,id);
    const status=(id,value)=>{
        if (state.objectiveStates[id]!==value) api.setObjectiveStatus(id,value);
    };

    async function opening() {
        await theatre(scenes.opening);
        if (!valid()) return;
        const camera=state._campaignCamera, origin={...camera.view};
        const reduced=settings.reducedMotion || globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        const lookAt=async tiles=>{
            fx.showFocus(tiles);
            if (reduced) return;
            const from={...camera.view};
            // Leave room beneath each speaker for the dialogue strip.
            const to=tiles.length ? {x:tiles[0].x,y:tiles[0].y+65,zoom:1.13} : origin;
            await animate(390,t=>camera.pan(from,to,t/390),signal);
        };
        try {
            // The first two views advance automatically, without explanatory cards.
            for (const tiles of [[at(state,-2,0),boss.tile],[at(state,-1,-4)]]) {
                await lookAt(tiles);
                await delay(800,signal);
                if (!valid()) return;
            }
            const speakers=[chapel,at(state,-7,-1),at(state,-7,0)];
            for (const [i,beat] of battleLines.tour.entries()) {
                await lookAt([speakers[i]]);
                if (!valid()) return;
                await talk([beat]);
                if (!valid()) return;
            }
            await lookAt([]);
        } finally {
            fx.showFocus([]);
            if (!signal.aborted) Object.assign(camera.view,origin);
        }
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

    function finishRegent() {
        defeated=true;
        const inTime=getRound(state)<=18;
        // The death event is authoritative. Finish this hit's synchronous
        // bookkeeping before saving, and let a same-hit allied casualty win
        // precedence over victory. No more turns, capture, or death scene.
        queueMicrotask(() => {
            if(!active || failed || state.gameOver) return;
            sequence.cancel();
            state.aiActing=false;
            clearselection();
            fx.reset();
            status('throne','completed');
            if(state.objectiveStates.chapel!=='failed')status('chapel','completed');
            status('time',inTime?'completed':'failed');
            stopBattleBGM();
            api.win();
            epilogue.run(async closingSignal => {
                for (const scene of [scenes.empty,scenes.print,scenes.tomb]) {
                    if (!active || closingSignal.aborted) return;
                    await theatre(scene,closingSignal);
                }
            });
        });
    }

    async function shiftPhase() {
        const phase=boss._regentPhase+1;
        const restoreView=await fx.transfer(throne,()=>{
            relocate(state,boss,throne);
            setPhase(boss,phase);
            for (const [i,point] of planBodyguard(state,phase).entries()) {
                spawn(point.spec,point.tile,'bodyguard-'+phase+'-'+i);
            }
            invalidateBoard();
        });
        if(!valid())return;
        try {
            await theatre(phase===2?scenes.edict:scenes.letter);
        } finally { restoreView(); }
        if(!valid())return;
        fx.showFocus([]);
        boss.godMode=false; boss._campaignTargetable=true; boss._campaignNoCounter=false;
        recalcAllFlankingMorale();refreshRoyalAura(state);
        await passive(true);
        if(!valid())return;
        await talk(phase===2 ? battleLines.chains : battleLines.betrayal);
        if(valid())updateUI();
    }

    function onUnitHpChanged({unit,newHp}) {
        if(!valid() || unit!==boss || newHp>0 || transitioning || defeated)return;
        if(boss._regentPhase===3) {
            boss._campaignDeathScene=true; // suppress the generic death fireworks
            return; // the regular kill branch can now remove and record him
        }
        // Unit.applyDamage emits synchronously before its generic kill branch.
        // Keep this identity alive; otherwise XP, counters and kill triggers
        // would be paid three times or on the wrong side of an intermission.
        transitioning=true;
        boss.hp=1;boss.displayHp=0;boss.godMode=true;
        boss._campaignTargetable=false;boss._campaignNoCounter=true;
        sequence.run(async()=>{
            clearselection();
            await shiftPhase();
            transitioning=false;
        });
    }

    async function flank() {
        if (raided || !valid())return;
        raided=true;
        state._campaignFlags.add('petra:withdrawn');
        logMessage('佩特拉盟军 · 停止东进，回援王室圣堂');
        fx.showFocus([chapel]);
        await talk(battleLines.flank);fx.showFocus([]);
    }

    async function scriptedActionReady(earliest,camp) {
        // Match the standard AI: pause before every visible order, including a
        // follow-up attack by the same unit, and respect queued hero animations.
        await delay(Math.max(0,Math.ceil(earliest-performance.now())),signal);
        if (!valid() || transitioning || defeated) return false;
        await waitForFactionSynergyPresentations();
        return valid() && !transitioning && !defeated && state.currentCamp===camp;
    }

    async function waitForGuardMovement(unit) {
        if (!unit?.movePath || !unit.movePathDuration) return;
        const now=performance.now();
        const endsAt=(unit.movePathStart || now)+unit.movePathDuration;
        await delay(Math.max(16,Math.ceil(endsAt-now)+32),signal);
    }

    async function petraTurn() {
        let earliest=performance.now()+AI_ACTION_DELAY_MS;
        let issued=false;
        const preferences=(unit,hold)=>getAttackableTiles(unit,{forAiAction:true})
            .filter(tile=>tile.unit?.camp===guard() && (!hold || hexDistance(tile,chapel)<=3))
            .sort((a,b)=>(hold ? hexDistance(a,chapel)-hexDistance(b,chapel) : b.q-a.q)||a.unit.hp-b.unit.hp);
        for(const unit of alive(state,petra())) {
            if(!valid() || transitioning || defeated)break;
            if(!unit.canAct)continue;
            const cato=unit.id==='cato';
            const hold=cato || raided;
            const choose=()=>preferences(unit,hold)[0]?.unit;
            const outside=raided && hexDistance(unit.tile,chapel)>2;
            if(!cato && (outside || (!raided && !choose()))) {
                const east=at(state,4,2);
                const threatened=raided ? null : alive(state,guard())
                    .filter(u=>u.tile.q>=unit.tile.q-1 && u.tile.r>=0 && hexDistance(u.tile,unit.tile)<=5)
                    .sort((a,b)=>hexDistance(unit.tile,a.tile)-hexDistance(unit.tile,b.tile))[0]?.tile;
                const goal=raided?chapel:threatened||east;
                const distance=tile=>hexDistance(tile,goal);
                const desired=threatened && unit.type==='archer'?2:threatened?1:0;
                const score=tile=>Math.abs(distance(tile)-desired);
                const destination=getMovableTiles(unit)
                    .sort((a,b)=>score(a)-score(b)||Math.abs(a.r-goal.r)-Math.abs(b.r-goal.r))[0];
                if(destination && score(destination)<score(unit.tile)) {
                    if(!(await scriptedActionReady(earliest,petra())))break;
                    if(!unit.canAct || !getMovableTiles(unit).includes(destination))continue;
                    issued=true;state.aiActing=true;
                    try {
                        moveUnit(unit,destination);
                        await waitForGuardMovement(unit);
                    } finally {
                        if(!signal.aborted)state.aiActing=false;
                    }
                    earliest=performance.now()+AI_ACTION_DELAY_MS;
                }
            }
            if(!valid() || !unit.canAct || !choose())continue;
            if(!(await scriptedActionReady(earliest,petra())))break;
            const target=choose();
            if(!unit.canAct || !target)continue;
            state.aiActing=true;
            issued=true;
            try {
                attackUnit(unit,target,{forAiAction:true,holdPosition:true});
                await waitForGuardMovement(unit);
            } finally {
                if(!signal.aborted)state.aiActing=false;
            }
            earliest=performance.now()+AI_ACTION_DELAY_MS;
        }
        if(issued && valid() && !transitioning && !defeated)await scriptedActionReady(earliest,petra());
    }

    async function guardTurn() {
        if(!valid() || defeated || transitioning)return;
        await passive();
        if(!valid() || transitioning)return;
        const ambushes=springPalaceAmbushes(state,state._campaignFlags,spawn,boss._regentPhase,frontier);
        const sent=reinforceWings(state,spawn);
        for (const {key,units} of ambushes) {
            for(const {tile} of units)spawnRecruitEffect(tile.x,tile.y);
            logMessage(key==='chapel'?'近卫骑兵从南翼杀出，直扑王室圣堂。':'皇家近卫 · 潜伏部队突然现身');
        }
        if(ambushes.length) {
            playSound('spawn');invalidateBoard();
            await delay(700,signal);
            if(!valid() || transitioning)return;
        }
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
                const enemies=[...alive(state,crown()),...alive(state,petra())]
                    .sort((a,b)=>hexDistance(unit.tile,a.tile)-hexDistance(unit.tile,b.tile));
                const raid=unit._chapelRaid && chapel.camp!==guard();
                const goal=raid?chapel:enemies[0]?.tile;
                if(!goal)continue;
                const target=()=>getAttackableTiles(unit,{forAiAction:true}).sort((a,b)=>
                    hexDistance(a,goal)-hexDistance(b,goal)||Number(!a.unit)-Number(!b.unit))[0];
                const hold=unit===boss || unit.id==='outer-watch' || unit.id==='treasury-watch'
                    || String(unit.id).startsWith('reserve-line-') || unit.id==='north-gun' || unit.id==='south-gun' || unit.config.building;
                if(!hold && (raid || !target())) {
                    const destination=getMovableTiles(unit).sort((a,b)=>hexDistance(a,goal)-hexDistance(b,goal)
                        ||Math.abs(a.r-goal.r)-Math.abs(b.r-goal.r))[0];
                    if(destination && hexDistance(destination,goal)<hexDistance(unit.tile,goal)) {
                        if (!(await scriptedActionReady(nextOrderAt,guard()))) break;
                        if (!unit.canAct || unit.hp<=0 || !getMovableTiles(unit).includes(destination)) continue;
                        issuedOrder=true; moveUnit(unit,destination);
                        await waitForGuardMovement(unit);
                        nextOrderAt=performance.now()+AI_ACTION_DELAY_MS;
                    }
                }
                if(raid && !raided && hexDistance(unit.tile,chapel)<=3)await flank();
                if(!valid() || transitioning || !unit.canAct || unit.hp<=0)continue;
                if(!target())continue;
                if (!(await scriptedActionReady(nextOrderAt,guard()))) break;
                if(!unit.canAct || unit.hp<=0)continue;
                const tile=target();
                if(!tile)continue;
                const opts={forAiAction:true,holdPosition:hold};
                issuedOrder=true; if(tile.unit)attackUnit(unit,tile.unit,opts);else attackCityTile(unit,tile,opts);
                await waitForGuardMovement(unit);
                nextOrderAt=performance.now()+AI_ACTION_DELAY_MS;
            }
            // No double pauses between attacks; only hold the remaining interval.
            if(issuedOrder && valid() && !transitioning && !defeated) await scriptedActionReady(nextOrderAt,guard());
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
            if(campKey==='petra' && !defeated)sequence.run(petraTurn);
            if(campKey==='guard' && !defeated)sequence.run(guardTurn);
        },
        onTurnEnded({camp}) {
            if(valid() && (camp===crown() || camp===petra()))tickPalaceLocks(state,camp);
        },
        onUnitMoved({unit}) {
            if(valid() && unit?.camp===crown())frontier=Math.max(frontier,unit.tile.q);
        },
        onUnitHpChanged,
        onUnitKilled({unitId}) {
            if(!valid())return;
            if(unitId===boss.id && boss._regentPhase===3 && !defeated) {
                finishRegent();
                return;
            }
            if(!Object.hasOwn(IRIS_FINALE_REQUIRED_LEADERS,unitId))return;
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
            if(cityTile===chapel && camp!==petra() && camp!==crown())status('chapel','failed');
            if(cityTile===at(state,-1,-4) && takeTreasury(state,state._campaignFlags)) {
                const text='王室御库 · 缴获战时军费 +$'+TREASURY_REWARD;
                notify(text,'info');logMessage(text);playSound('goldEarn');updateUI();
            }
        },
        dispose() {
            active=false;sequence.cancel();epilogue.cancel();disposeRoyal?.();fx?.dispose();
            delete state._campaignCamera;
            delete state.airForce;
        }
    };
}
