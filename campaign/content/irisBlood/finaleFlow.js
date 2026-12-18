import { Unit } from '../../../js/Unit.js';
import { computeCampBorders } from '../../../js/HexTile.js';
import { AI_ACTION_DELAY_MS } from '../../../ai/presentationTiming.js';
import { waitForFactionSynergyPresentations } from '../../../js/factionSynergyPresentation.js';
import { emit } from '../../../js/eventBus.js';
import { updateUI, clearselection, logMessage, notify } from '../../../js/state.js';
import { getMovableTiles, getAttackableTiles, moveUnit, attackUnit, attackCityTile,
    recalcAllFlankingMorale, updateDistrictColor } from '../../../js/gameLogic.js';
import { hexDistance, invalidateBoard } from '../../../js/config.js';
import { enqueueFloatText, enqueueResultFloatText } from '../../../js/floatTexts.js';
import { COMMANDER_WINDUP_MS, presentCommanderWindup } from '../../../js/commanderImpactFx.js';
import { spawnRecruitEffect } from '../../../js/effects.js';
import { playSound, stopBattleBGM } from '../../../js/audio.js';
import { getRound } from '../../../rules/turns.js';
import { scenes, palaceSurrender, battleLines, afterCatoFalls } from './finaleScript.js';
import { IRIS_FINALE_REQUIRED_LEADERS, CATO_FALLEN, CHAPEL_LOST, FINISHED_IN_TIME } from './finaleConditions.js';
import { createTheatreCurtain, playTheatre } from './theatre.js';
import { playEndingTitles } from './endingTitles.js';
import { animate, createSequence, delay } from './sequence.js';
import { refillCampaignBoss } from './bossRefill.js';
import { CAMPAIGN_RESULT_BOARD_HOLD_MS } from '../../runtime/resultTiming.js';
import { settings } from '../../../js/settingsRuntime.js';
import { enableRoyal, bindGeneral, clearPalaceLock, tickPalaceLocks, refreshRoyalAura } from './royal.js';
import { createFinaleFx } from './finaleFx.js';
import { quietSky } from './skyFlight.js';
import { palaceWalkDistances, palaceWallsInArea, breakPalaceWalls } from './palaceWalls.js';
import { nextRegentThreshold, pickRegentRaidSite, regentRuptureTiles, regentRupturePower, regentPillarBurstTiles,
    REGENT_PILLAR_BURST_POWER, resolveRegentBurstDamage } from './regencyPhaseThree.js';
import { planRegentRupture } from './regentRuptureFx.js';
import { at, alive, PHASES, TREASURY_REWARD, REGENT_WHISPER_DAMAGE_RATIO, selectTargets, applyWhisperHits, edictSplashTiles, resetPalaceMorale, planBodyguard,
    markRegentPressure, turnToRegent, clearRegentPressure,
    relocate, setPhase, takeTreasury, reinforceWings, springPalaceAmbushes, absorbPetraAfterCato } from './palaceRules.js';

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

// Progress follows the current beat, never the wall clock of a paused reader.
// Retarget from the current painted color, cancelling a partially played ramp.
function stageDawn(camera,reduced,signal) {
    let transition;
    signal.addEventListener('abort',()=>transition?.abort(),{once:true});
    return (to,duration) => {
        if (signal.aborted) return Promise.resolve();
        transition?.abort();
        const change = t=>camera.setDawn(t);
        if (reduced) {change(to);return Promise.resolve();}
        const from=camera.dawn;
        transition=new AbortController();
        return animate(duration,elapsed=>{
            const p=elapsed/duration;
            change(from+(to-from)*(p*p*(3-2*p)));
        },transition.signal);
    };
}

export function createFinaleFlow(state,api) {
    // The controller constructs a flow before it builds the board. Resolve
    // references only at onLevelStarted, never against the previous match.
    const sequence=createSequence(state),signal=sequence.signal;
    const epilogue=createSequence(state);
    let boss,chapel,throne,fx,disposeRoyal;
    let active=false,transitioning=false,defeated=false,failed=false;
    let whispered=false,raided=false,frontier=-Infinity;
    let catoReactionPending=false, usedBattleSkip=false;
    const resistedBetrayal=new Set(), spentThresholds=new Set();
    let skippingBattle=false;
    const routes=new Map();
    const walkingTo=goal=>{
        if(!routes.has(goal))routes.set(goal,palaceWalkDistances(state.tileMap,state._campaignBlockedEdges,goal));
        const distance=routes.get(goal);
        return tile=>distance.get(tile) ?? Infinity;
    };
    const valid=()=>active && !failed && !signal.aborted && !state.gameOver;
    const crown=()=>state.factions.crown,petra=()=>state.factions.petra,guard=()=>state.factions.guard;
    const theatre=(spec,sceneSignal=signal)=>{
        const scene=state._campaignFlags.has(CATO_FALLEN) && spec.beats ? afterCatoFalls(spec) : spec;
        if(scene.beats?.length===0)return;
        return playTheatre({...scene,signal:sceneSignal});
    };
    const talk=beats=>sequence.cinematic(()=>theatre({scene:'battle',beats}));
    const spawn=(spec,tile,id)=>deploy(state,spec,tile,id);
    const status=(id,value)=>{
        if (state.objectiveStates[id]!==value) api.setObjectiveStatus(id,value);
    };

    function refreshPhaseBoard() {
        // Reapply live flanking and aura rules without handing back actions
        // spent or skipped earlier in this turn.
        const unavailable=alive(state).filter(unit=>!unit.canAct);
        recalcAllFlankingMorale();
        refreshRoyalAura(state);
        for (const unit of unavailable) unit.canAct=false;
    }

    function clearPhaseControls() {
        delete boss._irisPreviousLock;
        for (const unit of alive(state)) {
            clearPalaceLock(unit);
            if (unit._irisRegencyCamp) unit.canAct=false;
            clearRegentPressure(unit);
            resetPalaceMorale(unit);
        }
        refreshPhaseBoard();
    }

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

    function dealRegentSpellDamage(unit, fraction, effect, source='effect') {
        if (!valid() || defeated || !unit || unit.hp<=0 || unit.tile?.unit!==unit
            || (unit.camp!==crown() && unit.camp!==petra())) return;
        const {x,y,q,r}=unit.tile, damageResult={};
        unit.applyDamage(Math.max(1,Math.round(unit.maxHp*fraction)),{
            source,attacker:boss,sourceCampKey:guard().id,effect,damageResult
        });
        if(damageResult.amount>0) {
            enqueueResultFloatText({x,y,amount:damageResult.amount,result:'damage',timeLeft:900,
                ...(source==='true' && {q,r,damageType:damageResult.damageType})},{gs:state});
            invalidateBoard();
        }
    }

    function applyRegentBurst(tiles, attackPower, effect, touched=new Set()) {
        if(!valid() || defeated)return;
        // Union by unit, not the number of neighbouring pillars or exposed wall edges.
        for(const tile of tiles) {
            const unit=tile.unit;
            if(!unit || unit===boss || unit.hp<=0 || touched.has(unit)
                || unit._constructionScaffold || unit._engineerScaffold)continue;
            touched.add(unit);
            const damageResult={}, opposing=unit.camp!==guard();
            unit.applyDamage(resolveRegentBurstDamage(boss,unit,attackPower),{
                source:'ranged',attacker:opposing?boss:null,sourceCampKey:opposing?guard().id:null,effect,damageResult
            });
            if(damageResult.amount>0) {
                const {x,y,q,r}=tile;
                enqueueResultFloatText({x,y,q,r,amount:damageResult.amount,result:'damage',timeLeft:900},{gs:state});
            }
        }
    }

    function startRegentRupture(site) {
        const area=regentRuptureTiles(state,site);
        const partitions=state._palacePartitions;
        const walls=palaceWallsInArea(partitions,area);
        const rupture=planRegentRupture(site,area,walls,true);
        const touched=new Set();
        return fx.rupture(rupture,({tiles,edges},distance)=>{
            if(!valid() || defeated)return;
            breakPalaceWalls(partitions,edges);
            if(edges.length)routes.clear();
            applyRegentBurst(tiles,regentRupturePower(distance),'regentRupture',touched);
            refreshPhaseBoard();
            invalidateBoard();updateUI();
        });
    }

    async function chargeRegent(target=boss.tile, abilityName='') {
        if(!valid() || defeated || !boss.tile || boss._campaignHidden)return false;
        const source=boss.tile;
        presentCommanderWindup('regent',{sourceUnit:boss,sourceId:boss.id,abilityName,
            fromX:source.x,fromY:source.y,x:target.x,y:target.y,q:target.q,r:target.r,still:quietSky()});
        await delay(COMMANDER_WINDUP_MS,signal);
        return valid() && !defeated && boss.tile===source && !boss._campaignHidden;
    }

    async function passive({announceBetrayal=false,raid=false,charged=false}={}) {
        if (!valid()) return;
        const phase=boss._regentPhase;
        const targets=selectTargets(state,boss);
        if (!targets.length) {
            if (announceBetrayal) await talk(battleLines.betrayal);
            return;
        }
        if(!charged && !await chargeRegent(targets[0].tile,PHASES[phase].ability))return;
        logMessage('塞维鲁【'+PHASES[phase].ability+'】 · '+targets.map(u=>u.commanderName||u.config.name).join('、'));
        if (phase===1) {
            await fx.whisper(targets,()=>{
                if (!valid() || defeated) return;
                // Read only campaign defense: ordinary morale already has
                // its own cue and must not count as an extra stat penalty.
                const priorDefense=new Map(targets.map(unit=>[unit,unit.getCampaignDefenseBonus()]));
                const affected=applyWhisperHits(state,targets);
                recalcAllFlankingMorale();
                if (affected.length) playSound('lightning',{requireReady:true});
                for (const unit of affected) {
                    emit('fx:morale',{unit});
                    dealRegentSpellDamage(unit,REGENT_WHISPER_DAMAGE_RATIO,'regentWhisper','true');
                    if (unit.hp>0 && unit.tile?.unit===unit) {
                        const {x,y,q,r}=unit.tile;
                        enqueueResultFloatText({result:'statReduced',stat:'defense',x,y,q,r,
                            before:priorDefense.get(unit),after:unit.getCampaignDefenseBonus()},{gs:state});
                    }
                }
            });
            if (valid() && !whispered) {
                whispered=true;
                await talk(battleLines.whisper);
            }
        } else if (phase===2) {
            const target=targets[0];
            const adjacent=edictSplashTiles(state,target.tile);
            await sequence.cinematic(()=>fx.chain(target,()=>{
                if(!valid() || defeated) return;
                const before=target._irisLock || 0;
                bindGeneral(target,3);
                boss._irisPreviousLock=target.id;
                dealRegentSpellDamage(target,.20,'regentEdict');
                if (target.hp>0 && target.tile?.unit===target) {
                    const {x,y,q,r}=target.tile;
                    enqueueResultFloatText({result:'statusApplied',status:'imprison',before,
                        after:target._irisLock,x,y,q,r},{gs:state});
                }
                for(const tile of adjacent) dealRegentSpellDamage(tile.unit,.10,'regentEdictSplash');
            },adjacent));
        } else {
            const flipped=new Set();
            const splash=raid || announceBetrayal ? [] : regentPillarBurstTiles(state,targets);
            const area=splash.length ? planRegentRupture(boss.tile,splash,[],false) : null;
            await sequence.cinematic(()=>fx.defect(targets,()=>{
                if (!valid() || defeated) return;
                for (const unit of targets) {
                    markRegentPressure(state,unit);
                    turnToRegent(state,unit);
                    if (unit._irisRegencyCamp) flipped.add(unit.id);
                }
                if(splash.length)applyRegentBurst(splash,REGENT_PILLAR_BURST_POWER,'regentPillarBurst');
                refreshRoyalAura(state);
                recalcAllFlankingMorale();
                invalidateBoard();
                updateUI();
            },area));
            if (valid() && !defeated) {
                // Read real conversions, not previews/marks. Combine simultaneous
                // hero reactions and the first P3 explanation in one local strip.
                const reactions=battleLines.coerced.filter(({unitId})=>flipped.has(unitId) && !resistedBetrayal.has(unitId)
                    && api.findUnit(unitId)?.hp>0);
                for (const {unitId} of reactions) resistedBetrayal.add(unitId);
                const beats=announceBetrayal ? [...reactions,...battleLines.betrayal] : reactions;
                if (beats.length) await talk(beats);
            }
        }
        if (valid()) updateUI();
        return targets[0];
    }

    async function catoReaction() {
        if(!catoReactionPending || !valid() || defeated)return;
        catoReactionPending=false;
        // A coerced Marcus cannot answer on behalf of the Crown.
        const lines=api.findUnit('marcus')?._irisRegencyCamp
            ? battleLines.catoFall.filter(beat=>beat.name!=='马库斯') : battleLines.catoFall;
        await talk(lines);
    }

    function surrenderPalace() {
        const neutral=state.factions.neutral;
        let surrendering=0;
        for (const tile of state.tiles) {
            const unit=tile.unit;
            if (unit?.camp===guard() && unit.hp>0) {
                // Change the actual unit faction without transferring its city
                // to neutral as the ordinary changeUnitCamp path would.
                surrendering++;
                unit.camp=neutral;
                unit.canAct=false;
                unit.remainingMP=unit.displaySpeed=0;
                unit.movePath=null;
                unit._campaignTargetable=false;
                unit._campaignCanMove=unit._campaignCanAttack=false;
                unit._campaignNoCounter=true;
            }
            tile.setCampWithFade(crown());
            if (tile.installation) tile.installation.campKey=crown().id;
            if (tile.fieldFortification) tile.fieldFortification.campKey=crown().id;
        }
        state.campBorderEdges=computeCampBorders(state.tiles,state.tileMap);
        refreshPhaseBoard();
        invalidateBoard();
        updateUI();
        return surrendering;
    }

    function finishRegent(hitPosition) {
        defeated=true;
        const inTime=getRound(state)<=18;
        // The death event is authoritative. Finish this hit's synchronous
        // bookkeeping before saving: a required leader's death takes precedence;
        // a simultaneous Cato loss only affects stars, never the closing scene.
        queueMicrotask(() => {
            if(!active || failed || state.gameOver) return;
            sequence.cancel();
            state.aiActing=false;
            clearselection();
            fx.reset({keepView:true});
            clearPhaseControls();
            status('throne','completed');
            if(inTime)state._campaignFlags.add(FINISHED_IN_TIME);
            if(state.objectiveStates.treasury==='active')status('treasury','failed');
            if(state.objectiveStates.petra==='active')status('petra','completed');
            epilogue.run(async closingSignal => {
                const camera=state._campaignCamera, from={...camera.view};
                const reduced=settings.reducedMotion || globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
                const closing=()=>active && !failed && !closingSignal.aborted && !state.gameOver;
                const dawn=stageDawn(camera,reduced,closingSignal);
                // The combat death is authoritative even though its epilogue
                // keeps a presentation-only emblem on the defeated tile.
                api.showFinalObjectiveCompletion?.();
                const boardBegan=performance.now();
                const surrendering=surrenderPalace();
                stopBattleBGM();
                const breaking=fx.shatter(hitPosition,closingSignal);
                void dawn(.18,2400);
                if (!reduced) await animate(550,t=>camera.pan(from,camera.home,t/550),closingSignal);
                if (!closing()) return;
                await delay(Math.max(0,CAMPAIGN_RESULT_BOARD_HOLD_MS-(performance.now()-boardBegan)),closingSignal);
                if (!closing()) return;
                api.hideFinalObjectiveCompletion?.();
                camera.reset();
                const beats=palaceSurrender.beats.map(beat => beat.cut==='palace-surrender' && !surrendering
                    ? {...beat,text:'王室各处哨岗都已放下武器，向阿德里安投降。'} : beat);
                await theatre({...palaceSurrender,beats,onBeat(beat) {
                    if (beat.cut==='regent-mercy') void dawn(.46,2650);
                    if (beat.cut==='regent-defeat') void dawn(.76,2700);
                    if (beat.cut==='regent-death') {
                        // Do not let a fast reader cut straight to a lit room.
                        // The final soft light and the last purple emblem fade
                        // together while the camera holds on the same place.
                        const duration=920+Math.round(1450*(1-camera.dawn));
                        const home=camera.home;
                        const windowOnThrone={
                            x:home.x+(hitPosition.x-home.x)*.32,
                            y:home.y+(hitPosition.y-home.y)*.28,
                            zoom:home.zoom*1.24
                        };
                        const shot=reduced ? delay(900,closingSignal) :
                            animate(duration*.9,t=>camera.pan(home,windowOnThrone,t/(duration*.9)),closingSignal);
                        return Promise.all([breaking, dawn(1,duration),shot,
                            fx.extinguish(closingSignal,reduced,duration)]);
                    }
                    if (beat.cut===271 && !reduced) {
                        const near={...camera.view};
                        return animate(740,t=>camera.pan(near,camera.home,t/740),closingSignal);
                    }
                }},closingSignal);
                if (!closing()) return;
                // Let the last line land over the full board before fading out.
                await delay(950,closingSignal);
                if (!closing()) return;
                const sharedCurtain = createTheatreCurtain(closingSignal);
                try {
                    for (const scene of [scenes.empty,scenes.print,scenes.tomb]) {
                        if (!active || closingSignal.aborted) return;
                        await theatre({...scene,sharedCurtain},closingSignal);
                    }
                    if (!active || failed || closingSignal.aborted || state.gameOver) return;
                    // The title sequence has already mounted its own solid-black frame.
                    const titles = playEndingTitles({signal:closingSignal,reduced});
                    sharedCurtain.uncover();
                    await titles;
                } finally {
                    sharedCurtain.uncover();
                }
                if (active && !failed && !closingSignal.aborted && !state.gameOver)
                    api.win('',{saveProgress:!usedBattleSkip,returnToLobby:true,reducedMotion:reduced,boardHeld:true});
            });
        });
    }

    async function shiftPhase() {
        const phase=boss._regentPhase+1;
        const camera=state._campaignCamera, originalView=phase===3 ? {...camera.view} : null;
        clearPhaseControls();
        const restoreView=await fx.transfer(throne,()=>{
            relocate(state,boss,throne);
            setPhase(boss,phase,{refill:false});
            refreshPhaseBoard();
            invalidateBoard();
        });
        try {
            if(!valid())return;
            await theatre(phase===2?scenes.edict:scenes.letter);
            if (!valid()) return;
            if(phase===3) {
                // Do not ignite the board under the interlude. Keep control
                // locked until the returning camera and actual hits finish.
                if(!await chargeRegent(throne,PHASES[3].ability))return;
                const view={...camera.view};
                const reveal=quietSky() ? delay(880,signal) : animate(880,t=>camera.pan(view,camera.home,t/880),signal);
                await Promise.all([startRegentRupture(throne),reveal]);
                if(!valid())return;
            }
            // Reinforcements are the first board beat after the interlude,
            // not an escort that teleports in with the regent. Place them on
            // the actual free tiles after the scene, then reveal with sparks.
            const escorts=planBodyguard(state,phase);
            for (const [i,{spec,tile}] of escorts.entries()) {
                spawn(spec,tile,'bodyguard-'+phase+'-'+i);
                spawnRecruitEffect(tile.x,tile.y);
            }
            if (escorts.length) {
                playSound('spawn');
                invalidateBoard();
            }
            const reduced=settings.reducedMotion || globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
            await refillCampaignBoss(boss,{signal,reduced,onFrame:invalidateBoard});
        } finally {
            delete boss._campaignRefilling;
            restoreView();
            if(originalView && !signal.aborted)Object.assign(camera.view,originalView);
        }
        if(!valid())return;
        fx.showFocus([]);
        boss.godMode=false; boss._campaignTargetable=true; boss._campaignNoCounter=false;
        refreshPhaseBoard();
        const target=await passive({announceBetrayal:phase===3,charged:phase===3});
        if(!valid())return;
        if (phase===2) {
            const [reaction,reply]=battleLines.chains;
            await talk(target ? [{...reaction,name:IRIS_FINALE_REQUIRED_LEADERS[target.id] || target.commanderName},reply] : [reply]);
        }
        if(valid())updateUI();
    }

    async function raidAtThreshold(part, avoided) {
        if(!valid() || defeated)return;
        const site=pickRegentRaidSite(state,boss,avoided);
        if(!site) {
            // A player who posts generals at all cities cannot be locked or
            // secretly displaced. The regular cast still uses living targets.
            await passive();
            return;
        }
        let landed=false;
        clearselection();
        const restoreView=await fx.transfer(site,()=>{
            if(!valid() || defeated)return;
            const garrison=site.unit;
            if(garrison) {
                garrison._campaignDeathScene=true;
                const oldHp=garrison.hp;
                garrison.destroy(boss,guard().id,{force:true});
                if (oldHp>0) enqueueFloatText({x:site.x,y:site.y,q:site.q,r:site.r,value:oldHp,
                    kind:'damage',timeLeft:900},{gs:state});
            }
            relocate(state,boss,site);
            updateDistrictColor(site,guard(),boss);
            landed=true;
            logMessage('塞维鲁【逆旌夺心之冕】 · 夺走据点，震裂宫墙。');
            emit('match:regentRaid',{part,q:site.q,r:site.r,districtId:site.districtId});
            refreshPhaseBoard();
            invalidateBoard();updateUI();
        });
        try {
            if(landed && await chargeRegent(site,PHASES[3].ability))
                await Promise.all([startRegentRupture(site),passive({raid:true,charged:true})]);
        } finally { restoreView(); }
    }

    function onUnitHpChanged({unit,oldHp,newHp,sourceUnit}) {
        if(!valid() || unit!==boss || transitioning || defeated)return;
        const impactAt=boss._deferImpactFxUntil||0;
        const afterVisibleHit=async action=>{
            const wait=impactAt-performance.now();
            if(wait>0)await delay(wait+24,signal); // let the hit paint before hiding the regent
            if(valid())await action();
        };
        if(boss._regentPhase===3) {
            const part=skippingBattle ? null : nextRegentThreshold(oldHp,newHp,boss.maxHp,spentThresholds);
            if(part) {
                spentThresholds.add(part);
                const avoided=new Set([state.selectedTile,state.selectedUnit?.tile,sourceUnit?.tile,boss.tile]);
                transitioning=true;
                // This must happen inside applyDamage's synchronous notification:
                // a multi-hit/card/true-damage follow-up must not skip the next raid.
                if(boss.hp<=0)boss.hp=Math.max(1,Math.floor(boss.maxHp*part/3));
                const prior={god:boss.godMode,target:boss._campaignTargetable,counter:boss._campaignNoCounter};
                boss.godMode=true;boss._campaignTargetable=false;boss._campaignNoCounter=true;
                // Restore even if the playthrough is cancelled before the
                // queued cinematic can begin.
                void sequence.run(()=>afterVisibleHit(()=>raidAtThreshold(part,avoided))).finally(()=>{
                    boss.godMode=prior.god;
                    boss._campaignTargetable=prior.target;
                    boss._campaignNoCounter=prior.counter;
                    transitioning=false;
                    if(valid())updateUI();
                }).catch(error=>console.error('Regent threshold scene failed:',error));
                return;
            }
            if(newHp<=0)boss._campaignDeathScene=true; // regular kill branch owns victory
            return;
        }
        if(newHp>0)return;
        // Unit.applyDamage emits synchronously before its generic kill branch.
        // Keep this identity alive; otherwise XP, counters and kill triggers
        // would be paid three times or on the wrong side of an intermission.
        transitioning=true;
        boss.hp=1;boss.displayHp=0;boss.godMode=true;
        boss._campaignRefilling=true;
        boss._campaignTargetable=false;boss._campaignNoCounter=true;
        sequence.run(()=>afterVisibleHit(async()=>{
            clearselection();
            await shiftPhase();
            transitioning=false;
        }));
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
        if (!valid() || transitioning || defeated || camp.active===false) return false;
        await waitForFactionSynergyPresentations();
        return valid() && !transitioning && !defeated && camp.active!==false && state.currentCamp===camp;
    }

    async function waitForGuardMovement(unit) {
        if (unit?.movePath && unit.movePathDuration) {
            const now=performance.now();
            const endsAt=(unit.movePathStart || now)+unit.movePathDuration;
            await delay(Math.max(16,Math.ceil(endsAt-now)+32),signal);
        }
        // Pause inside the active scripted turn, before the next order. The
        // talk() lock is local; awaiting the sequence tail here would deadlock.
        if(catoReactionPending)await catoReaction();
    }

    async function petraTurn() {
        routes.clear();
        const chapelDistance=walkingTo(chapel);
        let earliest=performance.now()+AI_ACTION_DELAY_MS;
        let issued=false;
        const preferences=(unit,hold)=>getAttackableTiles(unit,{forAiAction:true})
            .filter(tile=>tile.unit?.camp===guard() && (!hold || chapelDistance(tile)<=3))
            .sort((a,b)=>(hold ? chapelDistance(a)-chapelDistance(b) : b.q-a.q)||a.unit.hp-b.unit.hp);
        for(const unit of alive(state,petra())) {
            if(!valid() || transitioning || defeated || !petra().active)break;
            if(!unit.canAct)continue;
            const cato=unit.id==='cato';
            const hold=cato || raided;
            const choose=()=>preferences(unit,hold)[0]?.unit;
            const outside=raided && chapelDistance(unit.tile)>2;
            if(!cato && (outside || (!raided && !choose()))) {
                const east=at(state,4,2);
                const fromHere=walkingTo(unit.tile);
                const threatened=raided ? null : alive(state,guard())
                    .filter(u=>u.tile.q>=unit.tile.q-1 && u.tile.r>=0 && fromHere(u.tile)<=6)
                    .sort((a,b)=>fromHere(a.tile)-fromHere(b.tile))[0]?.tile;
                const goal=raided?chapel:threatened||east;
                const distance=walkingTo(goal);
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
            if(!petra().active)break;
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
        if(issued && valid() && !transitioning && !defeated && petra().active)await scriptedActionReady(earliest,petra());
    }

    async function guardTurn() {
        if(!valid() || defeated || transitioning)return;
        await passive();
        if(!valid() || defeated || transitioning)return;
        const ambushes=springPalaceAmbushes(state,state._campaignFlags,spawn,boss._regentPhase,frontier);
        // Do not stack a paid barracks muster on top of a scripted arrival.
        const sent=ambushes.length ? [] : reinforceWings(state,spawn);
        if (state.objectiveStates.petra==='hidden' && (ambushes.some(wave=>wave.key==='chapel') || sent.some(u=>u._chapelRaid))) {
            const canProtect=api.findUnit('cato')?.hp>0 && (chapel.camp===petra() || chapel.camp===crown());
            status('petra',canProtect?'active':'failed');
        }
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
        routes.clear();
        const chapelDistance=walkingTo(chapel);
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
                const fromHere=walkingTo(unit.tile);
                const enemies=[...alive(state,crown()),...alive(state,petra())]
                    .sort((a,b)=>fromHere(a.tile)-fromHere(b.tile));
                const raid=unit._chapelRaid && chapel.camp!==guard();
                const goal=raid?chapel:enemies[0]?.tile;
                if(!goal)continue;
                const distance=walkingTo(goal);
                const target=()=>getAttackableTiles(unit,{forAiAction:true}).sort((a,b)=>
                    distance(a)-distance(b)||Number(!a.unit)-Number(!b.unit))[0];
                const hold=unit===boss && boss._regentPhase===1 || unit.id==='outer-watch' || unit.id==='treasury-watch'
                    || String(unit.id).startsWith('reserve-line-') || unit.id==='north-gun' || unit.id==='south-gun' || unit.config.building;
                if(!hold && (raid || !target())) {
                    const destination=getMovableTiles(unit)
                        .filter(tile=>unit!==boss || hexDistance(tile,throne)<=2)
                        .sort((a,b)=>distance(a)-distance(b)
                        ||Math.abs(a.r-goal.r)-Math.abs(b.r-goal.r))[0];
                    if(destination && distance(destination)<distance(unit.tile)) {
                        if (!(await scriptedActionReady(nextOrderAt,guard()))) break;
                        if (!unit.canAct || unit.hp<=0 || !getMovableTiles(unit).includes(destination)) continue;
                        issuedOrder=true; moveUnit(unit,destination);
                        await waitForGuardMovement(unit);
                        nextOrderAt=performance.now()+AI_ACTION_DELAY_MS;
                    }
                }
                if(raid && !raided && chapelDistance(unit.tile)<=3)await flank();
                if(!valid() || transitioning || !unit.canAct || unit.hp<=0)continue;
                if(!target())continue;
                if (!(await scriptedActionReady(nextOrderAt,guard()))) break;
                if(!unit.canAct || unit.hp<=0)continue;
                const tile=target();
                if(!tile)continue;
                if(unit===boss && (!await chargeRegent(tile) || !unit.canAct || !getAttackableTiles(unit,{forAiAction:true}).includes(tile)))continue;
                const opts={forAiAction:true,holdPosition:hold || unit===boss};
                issuedOrder=true; if(tile.unit)attackUnit(unit,tile.unit,opts);else attackCityTile(unit,tile,opts);
                await waitForGuardMovement(unit);
                nextOrderAt=performance.now()+AI_ACTION_DELAY_MS;
            }
            // No double pauses between attacks; only hold the remaining interval.
            if(issuedOrder && valid() && !transitioning && !defeated) await scriptedActionReady(nextOrderAt,guard());
        } finally {
            if(!signal.aborted) {
                state.aiActing=false;
                clearselection({preserveInspection:true});updateUI();
            }
        }
    }

    return {
        onLevelStarted() {
            active=true;
            boss=api.findUnit('severus');chapel=at(state,-5,4);throne=at(state,6,0);
            fx=createFinaleFx(state,boss,signal);
            disposeRoyal=enableRoyal(state,sequence,{watcherWhile:()=>valid() && !defeated});
            sequence.run(opening);
        },
        onTurnStarted({campKey}) {
            if(!valid())return;
            if(campKey==='petra' && !defeated && petra().active)sequence.run(petraTurn,{allowInspection:true});
            if(campKey==='guard' && !defeated)sequence.run(guardTurn,{allowInspection:true});
        },
        onTurnEnded({camp}) {
            if(valid() && (camp===crown() || camp===petra()))tickPalaceLocks(state,camp);
        },
        onUnitMoved({unit}) {
            if(valid() && unit?.camp===crown())frontier=Math.max(frontier,unit.tile.q);
        },
        onUnitHpChanged,
        onSkipBattle() {
            if (!valid() || !boss || transitioning || defeated || state._campaignSequence || state._campaignInputLock || state.currentCamp!==crown())return 'blocked';
            usedBattleSkip=true;
            const cap=boss._campaignHpLossCapRatio;
            skippingBattle=true;
            try {
                delete boss._campaignHpLossCapRatio;
                boss.applyDamage(boss.hp+boss.maxHp,{source:'true'});
            } finally {
                if(cap)boss._campaignHpLossCapRatio=cap;
                skippingBattle=false;
            }
            return 'advanced';
        },
        onUnitKilled({unitId}) {
            if(!valid())return;
            if(unitId===boss.id && boss._regentPhase===3 && !defeated) {
                finishRegent({x:boss.tile.x,y:boss.tile.y});
                return;
            }
            if(unitId==='cato') {
                // A rescue never emits unitKilled. Record a true casualty now,
                // even if the same attack has already killed the phase-3 boss.
                if(state._campaignFlags.has(CATO_FALLEN))return;
                state._campaignFlags.add(CATO_FALLEN);
                if(absorbPetraAfterCato(state)) {
                    state.campBorderEdges=computeCampBorders(state.tiles,state.tileMap);
                    refreshPhaseBoard();
                    invalidateBoard();
                    updateUI();
                }
                if(state.objectiveStates.petra==='active')status('petra','failed');
                logMessage('卡托阵亡 · 胜利时扣一星，最低一星。');
                if(!defeated) {
                    catoReactionPending=true;
                    // Covers deaths outside a Guard/Petra order. When that order
                    // already consumed the line this queued fallback does nothing.
                    sequence.run(catoReaction,{allowInspection:true});
                }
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
                if (active && !state.gameOver) api.fail((unitId==='adrian' ? '阿德里安' : IRIS_FINALE_REQUIRED_LEADERS[unitId])+'阵亡。');
            });
        },
        onCityCaptured({cityTile,camp}) {
            if(!valid())return;
            if(cityTile===chapel && camp!==petra() && camp!==crown()) {
                state._campaignFlags.add(CHAPEL_LOST);
                if(state.objectiveStates.petra==='active')status('petra','failed');
            }
            if(cityTile===at(state,-1,-4) && takeTreasury(state,state._campaignFlags)) {
                status('treasury','completed');
                const text='王室御库 · 缴获战时军费 +$'+TREASURY_REWARD;
                notify(text,'info');logMessage(text);playSound('goldEarn');updateUI();
            }
        },
        dispose() {
            active=false;sequence.cancel();epilogue.cancel();disposeRoyal?.();fx?.dispose();
            delete state._campaignCamera;
            delete state._campaignBlockedEdges;
            delete state._palacePartitions;
            delete state.airForce;
        }
    };
}
