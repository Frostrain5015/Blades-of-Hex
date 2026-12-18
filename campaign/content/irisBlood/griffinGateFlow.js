import { raiseBaseMorale } from '../../../rules/morale.js';
import { getRoundIndex } from '../../../rules/turns.js';
import { COMMANDER_CONFIG } from '../../../rules/commanders.js';
import { getBoardCamera } from '../../../js/boardCamera.js';
import { invalidateBoard } from '../../../js/config.js';
import { spawnRecruitEffect } from '../../../js/effects.js';
import { emit } from '../../../js/eventBus.js';
import { enqueueResultFloatText } from '../../../js/floatTexts.js';
import { playSound, stopBattleBGM } from '../../../js/audio.js';
import { settings } from '../../../js/settingsRuntime.js';
import { clearselection, logMessage, updateUI } from '../../../js/state.js';
import { attackCityTile, attackUnit, getAttackableTiles, getMovableTiles, moveUnit, presentCampaignAirdrops, updateDistrictColor } from '../../../js/gameLogic.js';
import { AI_ACTION_DELAY_MS } from '../../../ai/presentationTiming.js';
import { waitForFactionSynergyPresentations } from '../../../js/factionSynergyPresentation.js';
import { installCampaignCombat } from '../../../rules/campaignCombat.js';
import { getCityPoolTile, isCitySiegeBlocked } from '../../../rules/citySiege.js';
import { HEX_NEIGHBORS, hexDistance } from '../../../rules/hex.js';
import { isFriendly } from '../../../rules/diplomacy.js';
import { canUnitOccupyTile, resolveMovementStep } from '../../../rules/movement.js';
import { isLandTile } from '../../../rules/surfaces.js';
import { readProgress } from '../../progress.js';
import { IRIS_BLOOD_STORAGE_KEY } from './chronicle.js';
import { enableRoyal } from './royal.js';
import { animate, createSequence, delay } from './sequence.js';
import { refillCampaignBoss } from './bossRefill.js';
import { CAMPAIGN_RESULT_BOARD_HOLD_MS } from '../../runtime/resultTiming.js';
import { createGriffinGarrison, createNorthRaidTactics, nextGuardStep, nextPetraStep, nextTowerEscortStep } from './griffinGarrison.js';
import { executeGriffinGuardAir, launchGriffinReprisal, planGriffinGuardAir } from './griffinAir.js';
import {
    GRIFFIN_VARO_PHASE_HP, GRIFFIN_REQUIRED, GRIFFIN_ROUTE_VARIABLE, createGriffinVaroWard,
    createGriffinClock, chooseGriffinTowerSites, griffinTowerMatchesPhase, canAdvanceGriffin, isGriffinRoute, persistedGriffinRoute
} from './griffinGateRules.js';
import { createGriffinGateFx } from './griffinGateFx.js';
import { presentGriffinWardChanges } from './griffinWardFeedback.js';
import { createPetraSalvo } from './griffinPetraSalvo.js';
import {
    playGriffinOpening, playGriffinBreach, playGriffinOuterTaken, playGriffinBattleLine, playGriffinEnding
} from './griffinTheatre.js';

const HOLD=new Set(['guard-gate-screen','guard-gate-gun','guard-gate-south',
    'guard-north-wall','guard-barracks-screen','guard-barracks-gun']);
// Cover the pass, crossings and high bank. Don't march every sentry away
// from its own control site and into the allied spawn on the opening turn.
const SENTRIES=new Set(['guard-pass-rider','guard-bridge-screen','guard-east-screen',
    'guard-mill-screen','guard-bank-rider','guard-east-rider']);
const now=()=>performance.now();
const quiet=()=>settings.reducedMotion || globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;

// A scripted recall is a relocation, not a free move, attack, or capture.
// If the landing hex is full, first give its occupant an adjacent legal
// square. In a packed courtyard the now-vacant departure hex is the fallback.
function recallVaro(state,boss,destination) {
    const origin=boss.tile;
    if(!origin || origin.unit!==boss || boss.hp<=0 || !canUnitOccupyTile(boss,destination,state)) return false;
    if(origin===destination)return true;
    const occupant=destination.unit;
    if(occupant) {
        const exit=HEX_NEIGHBORS.map(([dq,dr])=>state.tileMap.get((destination.q+dq)+','+(destination.r+dr)))
            .find(tile=>tile && !tile.unit && isLandTile(tile)
                && resolveMovementStep(occupant,destination,tile,state).allowed
                && !isCitySiegeBlocked(tile,occupant.camp,state))
            || (isLandTile(origin)&&canUnitOccupyTile(occupant,origin,state)?origin:null);
        if(!exit)return false;
        occupant.tile=exit; occupant.movePath=null; exit.unit=occupant;
    }
    if(origin.unit===boss)origin.unit=null;
    boss.tile=destination;boss.movePath=null;destination.unit=boss;
    return true;
}

export function createGriffinGateFlow(state,api) {
    const sequence=createSequence(state), {signal}=sequence;
    let stage,clock,ward,camera,fx,stopRoyal,unbind,active=false,failed=false,closing=false,visible=false;
    let pendingWardFadeAt=-Infinity, personalLife=0;
    let bossDefeated=false,varoHeard=false,queuedCheck=false,reprisalRound=null,defeatScene;
    const fallenLeaders=new Map();
    const anchors=new Map();
    const wardCaptives=new Set();
    const spoken=new Set();
    let garrison,salvo;
    let outerTiles=[],barracksTiles=[],outerSet,barracksSet,previousWardTiles=null;
    const crown=()=>state.factions.crown, guard=()=>state.factions.guard, petra=()=>state.factions.petra;
    const live=()=>active && !failed && !signal.aborted && !state.gameOver;
    const fighting=()=>live() && !closing;
    const troops=camp=>state.tiles.flatMap(({unit})=>unit?.hp>0 && (!camp||unit.camp===camp) ? [unit] : []);
    const guardsIn=centre=>state.tiles.filter(tile=>getCityPoolTile(tile,state.tileMap)===centre);
    const bossAlive=()=>!bossDefeated && stage.boss?.hp>0 && stage.boss.tile?.unit===stage.boss;
    const unitAlive=id=>state.tiles.some(({unit})=>unit?.id===id && unit.hp>0);
    const speakBattle=(key,s,options={})=>playGriffinBattleLine(key,s,{agriusAlive:unitAlive('agrius'),...options});
    const sayOnce=(key,lineKey=key)=>{
        if(spoken.has(key) || !fighting())return null;
        spoken.add(key);
        return s=>fighting()?speakBattle(lineKey,s):undefined;
    };
    // Repeated battle mechanics still need their lead cue. The follow-up
    // teaches the response only once per scenario/variant.
    const coached=new Set();
    async function sayRecurring(key,s,{leadOnly=false}={}) {
        if(s.aborted || !fighting())return;
        await speakBattle(key,s,{leadOnly:leadOnly||coached.has(key)});
        if(!s.aborted && !leadOnly)coached.add(key);
    }
    const lastOpenRound=()=>!clock.view.closed && clock.view.reopenRound===clock.view.round;
    const varoMayRoam=()=>stage.outerBroken && !reprisalRound && !clock.view.closed && !stage.recharge && !lastOpenRound();
    const canRetaliate=()=>fighting() && bossAlive() && stage.sites.barracks.camp===guard();
    const outerWard=()=>(!stage.outerBroken || stage.outerRejoined) && clock.view.closed && stage.sites.outwork.camp===guard();
    const barracksWard=()=>stage.sites.barracks.camp===guard()
        && (stage.outerBroken?clock.view.closed:bossAlive());
    const status=(id,value)=>{if(state.objectiveStates[id]!==value)api.setObjectiveStatus(id,value);};

    function availableTowerSite(site) {
        const {tile}=site;
        return griffinTowerMatchesPhase(site,stage.outerBroken,guard())
            && !tile.unit && !tile.installation && !tile.fieldFortification && !tile._minePlanted
            && !outerSet.has(tile) && !barracksSet.has(tile);
    }
    function reconcileTowerReservations() {
        // These are real, impassable structures, not invisible blockers on
        // future roads. Never close a dormant pad underneath an occupant.
        for(const site of stage.towerSites) {
            if(!bossDefeated&&availableTowerSite(site))site.tile._campaignReservedForTower=true;
            else delete site.tile._campaignReservedForTower;
        }
    }
    function innerLayoutDisplaced() {
        return stage.outerBroken&&stage.towers.some(tower=>{
            const site=stage.towerSites.find(({id})=>id===tower.siteId);
            return !site||!availableTowerSite(site);
        });
    }
    function drawTowerLayout() {
        reconcileTowerReservations();
        return chooseGriffinTowerSites(stage.towerSites.filter(availableTowerSite),troops(crown()).map(unit=>unit.tile),
            stage.towerRng,stage.towers.map(tower=>tower.siteId));
    }
    function forgetTower(tower) {
        if(tower.tile?._campaignStructure===tower)delete tower.tile._campaignStructure;
    }
    function showGuardReinforcements(tiles) {
        if(!tiles.length)return Promise.resolve();
        const ground=tiles.filter(tile=>tile.unit?.camp===guard()&&tile.unit.movementDomain!=='naval');
        const ships=tiles.filter(tile=>tile.unit?.camp===guard()&&tile.unit.movementDomain==='naval');
        for(const tile of ships)spawnRecruitEffect(tile.x,tile.y);
        if(ships.length&&!ground.length)playSound('spawn');
        const span=presentCampaignAirdrops(ground,guard(),{signal});
        invalidateBoard();
        return span?delay(Math.ceil(span),signal):Promise.resolve();
    }
    function useTowerLayout(layout,{initial=false}={}) {
        const changed=[], arrivals=[];
        stage.towers.forEach((tower,index)=>{
            forgetTower(tower);
            const {id:siteId,sector,name,tile,q,r,maxHp}=layout[index];
            if(tower.siteId!==siteId)changed.push(tower);
            Object.assign(tower,{siteId,sector,name,tile,q,r,maxHp,hp:maxHp});
        });
        stage.towerLayoutVersion=(stage.towerLayoutVersion||0)+1;
        garrison.reinforceFreshSites(changed,{present:false,maxArrivals:initial?Infinity:1,
            onArrival:visible?tile=>arrivals.push(tile):undefined});
        return arrivals;
    }
    function sync(reveal) {
        reconcileTowerReservations();
        Object.assign(stage,clock.view);
        const coverOuter=outerWard()?outerTiles:[];
        const coverBarracks=barracksWard()?barracksTiles:[];
        syncPersonalWard();
        const personalVisible=ward.view.active&&(ward.view.hp>0||now()<pendingWardFadeAt);
        const varoWardTiles=personalVisible?[stage.boss.tile]:[];
        const targetCity=stage.outerBroken?stage.sites.barracks:stage.sites.outwork;
        const feedTiles=targetCity.camp===guard()?(stage.outerBroken?barracksTiles:outerTiles):[];
        if(bossAlive())stage.boss._campaignCanMove=varoMayRoam();
        for(const tower of stage.towers) {
            if(clock.view.closed && tower.hp>0 && tower.tile) {
                tower.tile._campaignStructure=tower;
            } else forgetTower(tower);
        }
        if (fx && visible) {
            const coveredTiles=[...new Set([...coverOuter,...coverBarracks])];
            fx.update({...clock.view,coverOuter,coverBarracks,feedTiles,coveredTiles,varoWardTiles,
                outerBroken:stage.outerBroken,recharge:stage.recharge&&bossAlive(),
                towerLayoutVersion:stage.towerLayoutVersion,reveal});
            const next=new Set(coveredTiles);
            presentGriffinWardChanges(state,previousWardTiles,next,{
                quiet:quiet()||settings.performanceProfile==='low',recast:reveal==='recast',
                opening:reveal==='stagger'||reveal==='instant'
            });
            previousWardTiles=next;
        }
        invalidateBoard();
    }
    function airWardAt(tile) {
        if (!active) return null;
        if (outerSet.has(tile) && outerWard()) return stage.sites.outwork;
        if (barracksSet.has(tile) && barracksWard()) return stage.sites.barracks;
        return null;
    }
    function protects(tile,unit=null) {
        if (!airWardAt(tile)) return false;
        return unit ? unit.camp===guard() : tile.camp===guard()
            || tile.installation?.campKey===guard().id || tile.fieldFortification?.campKey===guard().id;
    }
    function syncPersonalWard() {
        const boss=stage.boss;
        const open=bossAlive()&&!stage.varoRetreating&&!clock.view.closed&&!airWardAt(boss.tile);
        const life=stage.varoRetreated?2:1;
        if(open && (!ward.view.active || life!==personalLife)) {
            personalLife=life;
            ward.open(life);
            pendingWardFadeAt=-Infinity;
            if(visible) {
                const {x,y,q,r}=boss.tile;
                enqueueResultFloatText({result:'shield',before:0,after:ward.view.hp,x,y,q,r},{gs:state});
            }
        } else if(!open&&ward.view.active) {
            if(visible&&bossAlive()&&ward.view.hp>0&&!stage.varoRetreating) {
                const {x,y,q,r}=boss.tile;
                enqueueResultFloatText({result:'shield',before:ward.view.hp,after:0,expired:true,x,y,q,r},{gs:state});
            }
            ward.close();
            pendingWardFadeAt=-Infinity;
        }
        const skills=COMMANDER_CONFIG.ironGuard.definition.skills;
        const base=skills.find(skill=>skill.name==='守护');
        if(ward.view.active&&ward.view.hp>0&&base) {
            if(boss._campaignWardAura!==ward.view) {
                boss._campaignWardAura=ward.view;
                boss._campaignBossPassives=[{...base,shieldMax:ward.view.maxHp,
                    desc:'能量塔护盾失效后，瓦罗建立 '+ward.view.maxHp+' 点个人护盾，为自身及周边一格友军吸收伤害。'}];
            }
        } else if(boss._campaignWardAura) {
            delete boss._campaignWardAura;
            boss._campaignBossPassives=[];
        }
    }
    const personalCovers=(tile,unit)=>ward.view.active&&ward.view.hp>0&&bossAlive()&&!stage.varoRetreating&&unit?.camp===guard()
        && unit.tile===tile&&hexDistance(tile,stage.boss.tile)<=1;
    const wardZone=(tile,unit)=>protects(tile,unit)
        ?(airWardAt(tile)===stage.sites.outwork?'outer':'barracks')
        :personalCovers(tile,unit)?'varo':null;
    function presentWardBlock(tile,{air=false,delayMs=0}={}) {
        const city=airWardAt(tile);
        if(!city||!visible)return;
        fx?.shieldImpact?.({source:city,target:tile,zone:city===stage.sites.outwork?'outer':'barracks',air,at:now()+delayMs});
    }
    function absorbWard(tile,unit,damage,{attacker,sourceCampKey,air=false,delayMs=0}={}) {
        const sourceCamp=sourceCampKey || attacker?.camp?.id;
        // Only units in the one-hex personal aura can spend Varo’s pool. Cities never do.
        if(!personalCovers(tile,unit) || protects(tile,unit)
            || !fighting() || !sourceCamp || isFriendly(state,sourceCamp,guard()))return 0;
        const {before,after,absorbed}=ward.absorb(damage);
        if(!absorbed)return 0;
        const {x,y,q,r}=tile,at=now()+delayMs;
        fx?.shieldImpact?.({source:stage.boss.tile,target:tile,zone:'varo',air,at});
        enqueueResultFloatText({result:'shield',before,after,x,y,q,r,
            delayMs,shieldImpact:true,timeLeft:1000},{gs:state});
        if(after===0) {
            pendingWardFadeAt=at;
            if(delayMs>0)void delay(delayMs,signal).then(()=>{
                if(!fighting() || pendingWardFadeAt!==at)return;
                pendingWardFadeAt=-Infinity;
                sync();
            });
            else sync();
        }
        return absorbed;
    }
    function canDamage(tower,source) {
        return fighting() && clock.view.closed && tower.hp>0 && stage.towers.includes(tower)
            && state.currentCamp===crown() && source?.sourceCampKey===crown().id
            && ['attack','area','air','card'].includes(source.kind)
            && (!source.attacker || source.attacker.hp>0 && source.attacker.camp===crown());
    }
    function damageTower(tower,damage,source) {
        if (!source?.action || !canDamage(tower,source)) return;
        if (!clock.damage(tower,damage)) return;
        fx?.towerHit?.(tower);
        if (!tower.hp) logMessage(tower.name+'已摧毁。');
        sync();
    }
    function confineCrown(tiles,placeName) {
        const before=wardCaptives.size;
        for(const tile of tiles) {
            const unit=tile.unit;
            if(unit?.camp!==crown() || unit.hp<=0) continue;
            wardCaptives.add(unit);
            unit._campaignImprisoned=true;
            unit.canAct=false;
            unit.remainingMP=unit.displaySpeed=0;
        }
        if(wardCaptives.size>before) logMessage('护盾禁锢了复盾时仍在'+placeName+'内的王国军部队。');
    }
    function releaseWardCaptives(restoreActions=true) {
        for(const unit of wardCaptives) {
            delete unit._campaignImprisoned;
            if(!restoreActions || unit.hp<=0 || unit.tile?.unit!==unit || unit.camp!==crown()
                || unit._imprisoned || unit._campaignCanAct===false || unit.morale<=0 || unit.isNewRecruit
                || unit._constructionScaffold || unit._engineerScaffold || unit._martyrPrimed) continue;
            // This turn's normal movement was held at zero by the lock. Give
            // it back only to those still eligible, with no attack surcharge.
            unit.remainingMP=unit.displaySpeed=unit.getEffectiveSpeed();
            unit.canAct=!(unit._isImmobile && !getAttackableTiles(unit).length);
        }
        wardCaptives.clear();
    }
    function finishAction() {
        const breach=clock.finishAction();
        if (!breach || !fighting()) return false;
        if(wardCaptives.size) {
            releaseWardCaptives();
            logMessage('护盾破裂，王国军所受的护盾禁锢已解除。');
            updateUI();
        }
        sync();
        logMessage(stage.outerBroken
            ?'双塔同轮摧毁，'+(stage.outerRejoined?'外郭与兵营':'兵营')+'护盾解除。第 '+breach.reopenRound+' 轮近卫军行动前将在新位置重建。'
            :'双塔同轮摧毁，外郭护盾解除，瓦罗仍在维持兵营护盾。');
        if (breach.first) {
            // Block new commands while the short scene runs, not selection
            // or the remainder of the attack that triggered it.
            sequence.run(async()=>{
                if(!quiet())await delay(550,signal);
                if(fighting())await playGriffinBreach(signal);
            });
        }
        api.refreshObjectives?.();
        return true;
    }

    function beginVaroWithdrawal() {
        if(!fighting() || stage.varoRetreated || stage.varoRetreating)return;
        const boss=stage.boss, destination=stage.sites.barracks;
        // The native HP event is synchronous, before combat records a
        // death. Keep the same pawn alive while displaying the spent bar.
        const carryingCharge=stage.recharge;
        stage.varoRetreating=true;
        boss.hp=1;boss.displayHp=0;boss.godMode=true;
        boss._campaignRefilling=true;boss._campaignTargetable=false;boss._campaignNoCounter=true;
        boss.canAct=false;boss.remainingMP=boss.displaySpeed=0;
        sequence.run(async s=>{
            if(!quiet())await delay(200,s);
            if(!fighting())return;
            let arrived=false;
            const land=()=>{
                if(arrived||!fighting())return;
                if(!recallVaro(state,boss,destination))return;
                arrived=true;
                stage.varoRetreated=true;
                sync();
            };
            await fx.recallVaro(boss.tile,destination,land,s,{carryCharge:carryingCharge});
            land();
            if(!fighting())return;
            if(arrived) {
                boss.maxHp=GRIFFIN_VARO_PHASE_HP[1];
                await refillCampaignBoss(boss,{signal:s,reduced:quiet(),onFrame:invalidateBoard});
                if(!fighting())return;
                logMessage(carryingCharge?'瓦罗退回近卫兵营，继续为护盾蓄力。':'瓦罗退回近卫兵营。');
            }
            delete boss._campaignRefilling;
            stage.varoRetreating=false;
            boss.godMode=false;boss._campaignTargetable=true;boss._campaignNoCounter=false;
            sync();updateUI();
        });
    }
    function warnAboutReclosure() {
        const placeName=stage.outerBroken
            ?(stage.outerRaidRecaptured?'近卫兵营与狮鹫门外郭':'近卫兵营'):'狮鹫门外郭';
        api.showHint?.('本轮近卫军行动前撤离'+placeName+'，复盾时仍在其中的王国军将被禁锢。');
    }
    function refreshGuardTowers({reprisal=false}={}) {
        const wasClosed=clock.view.closed;
        const wasOuter=outerWard(), wasBarracks=barracksWard();
        const partial=wasClosed && stage.towers.some(t=>t.hp<t.maxHp);
        const oneTowerDown=wasClosed && stage.towers.some(t=>t.hp===0);
        // In the inner phase a foundation that changed owners cannot be
        // repaired on Guard entry, even if its twin was not broken.
        const displaced=wasClosed&&innerLayoutDisplaced();
        const redraw=clock.reclosureDue()||reprisal||displaced;
        const layout=redraw&&canRetaliate()?drawTowerLayout():null;
        const movedTowers=layout?.some(({id})=>!stage.towers.some(tower=>tower.siteId===id));
        if(redraw)stage.recharge=false;
        clock.beginGuard({canReclose:!redraw||!!layout,reprisal,displaced});
        let freshlyReclosed=false;
        const arriving=layout&&clock.view.closed?useTowerLayout(layout):[];
        const arrival=showGuardReinforcements(arriving);
        // A cavalry recapture does not project an instant shield. Both
        // defensive zones reconnect only when the towers actually rebuild.
        if(layout&&clock.view.closed&&stage.outerRaidRecaptured&&stage.sites.outwork.camp===guard())
            stage.outerRejoined=true;
        const outerRestored=!wasOuter&&outerWard(), barracksRestored=!wasBarracks&&barracksWard();
        if(outerRestored||barracksRestored) {
            logMessage(outerRestored&&barracksRestored?'双塔在新址重建，护盾同时覆盖外郭与兵营。'
                :outerRestored?'双塔在新址重建，外郭护盾恢复。':'双塔在新址重建，兵营护盾恢复。');
            if(outerRestored)confineCrown(outerTiles,'外郭');
            if(barracksRestored)confineCrown(barracksTiles,'兵营');
            freshlyReclosed=true;
            updateUI();
        }
        else if(redraw && !layout) {
            releaseWardCaptives();
            logMessage(stage.outerBroken?'近卫控制区内已无可用的双塔组合，兵营护盾未能重建。'
                :'缺少可用的供能塔址，城防护盾未能重建。');
            updateUI();
        }
        else if(displaced) {
            logMessage('原塔址失守，瓦罗在近卫仍控制的地段重建双塔。');
            updateUI();
        }
        else if(partial)logMessage('双塔未在同一回合摧毁，已在原址恢复。');
        sync(freshlyReclosed?'recast':undefined);
        const line=freshlyReclosed?(wardCaptives.size?'reclosedTrapped':'reclosed')
            :oneTowerDown&&!redraw&&bossAlive()?'towerRestore':null;
        return {arrival,line,leadOnly:line==='reclosed'&&!movedTowers,waitFx:partial||redraw||freshlyReclosed,
            work:partial||redraw||arriving.length>0};
    }

    async function finishGuardTowers(towers,s,{announce=true}={}) {
        await Promise.all([towers.arrival,towers.waitFx?fx.ready({includeTowerRepairs:true}):undefined]);
        if(announce&&towers.line)
            await sayRecurring(towers.line,s,{leadOnly:towers.leadOnly});
    }

    function enterGuardTurn() {
        const round=clock.view.round;
        const reprisal=reprisalRound!==null&&round>=reprisalRound;
        const scheduledRebuild=clock.reclosureDue();
        if(reprisal)reprisalRound=null;
        if(reprisal&&canRetaliate()) {
            sequence.run(async s=>{
                // No prior warning is invented for an early first capture.
                // This same Guard turn begins and completes the unique response.
                if(!stage.recharge) {
                    stage.recharge=true;
                    sync();
                }
                await playGriffinBattleLine('reprisal',s);
                if(!canRetaliate() || state.currentCamp!==guard())return;
                const towers=refreshGuardTowers({reprisal:true});
                await Promise.all([finishGuardTowers(towers,s,{announce:scheduledRebuild}),
                    launchGriffinReprisal(state,stage,s)]);
            });
            return;
        }
        if (clock.view.closed&&innerLayoutDisplaced()&&canRetaliate()) {
            sequence.run(async s=>{
                stage.recharge=true;
                sync();
                await sayRecurring('towerRelocate',s);
                if(!fighting() || state.currentCamp!==guard())return;
                await finishGuardTowers(refreshGuardTowers(),s);
            });
            return;
        }
        const towers=refreshGuardTowers();
        if(towers.work)sequence.run(s=>finishGuardTowers(towers,s),{allowInspection:!towers.line});
        if(clock.view.phase===2&&!clock.view.closed) {
            const preparing=clock.view.reopenRound===round+1;
            updateUI();
            if(preparing&&canRetaliate())startShieldCharge({line:'recallCharge'});
        }
    }
    function startShieldCharge({line}) {
        if(stage.recharge || !bossAlive())return;
        stage.recharge=true;
        sync();
        // Before losing his first life Varo charges from the gate itself.
        // The same warning works whether or not there is a recall animation.
        if(!stage.varoRetreated) {
            if(line)sequence.run(s=>sayRecurring(line,s,{leadOnly:true}));
            return;
        }
        sequence.run(async s=>{
            const boss=stage.boss, destination=stage.sites.barracks;
            if(!fighting() || !bossAlive() || !stage.recharge)return;
            let landed=false;
            const land=()=>{
                if(landed || !fighting() || !bossAlive() || !stage.recharge)return;
                landed=recallVaro(state,boss,destination);
                if(landed){sync();updateUI();}
            };
            const moved=boss.tile!==destination;
            if(moved && fx.recallVaro)await fx.recallVaro(boss.tile,destination,land,s);
            land();
            if(line) {
                if(!quiet())await delay(320,s);
                await sayRecurring(line,s);
            }
        });
    }

    function enterCrownTurn() {
        clock.beginRound();
        sync();
        if(lastOpenRound())warnAboutReclosure();
        salvo.onCrownTurn();
    }

    async function opening() {
        // The skip button belongs to the illustrated prologue, not the
        // battlefield reveal that teaches the shield and Petra support.
        await playGriffinOpening(signal);
        if (!fighting()) return;
        const home={...camera.home}, at=stage.boss?.tile;
        const travel=at && !quiet();
        try {
            if (travel) {
                const from={...camera.view}, focus={x:at.x,y:at.y-14,zoom:1.95};
                await animate(540,t=>camera.pan(from,focus,t/540),signal);
            }
            if (!fighting()) return;
            const order=sayOnce('shieldUp');
            if (order) await order(signal);
            if (!fighting()) return;
            visible=true;
            sync(travel?'stagger':'instant');
            if (travel) {
                const from={...camera.view};
                // The first blue contours and both towers emerge during
                // this same pullback, not in a second round of close-ups.
                await Promise.all([
                    animate(1050,t=>camera.pan(from,home,t/1050),signal), fx.ready()
                ]);
            }
        } finally {
            if (!signal.aborted) camera.pan(home,home,1);
        }
        if (!fighting()) return;
        const request=sayOnce('reliefRequest');
        if (request) await request(signal);
    }

    async function pauseForOrder(camp,earliest) {
        await delay(Math.max(0,Math.ceil(earliest-now())),signal);
        if (!fighting() || state.currentCamp!==camp || camp.participatesInTurns===false) return false;
        await waitForFactionSynergyPresentations();
        return fighting() && state.currentCamp===camp && camp.participatesInTurns!==false;
    }
    async function waitMovement(unit) {
        if (unit.movePath) await delay(Math.max(16,(unit.movePathStart||now())+(unit.movePathDuration||0)+24-now()),signal);
    }
    function petraTarget(tile) {
        // Petra's column can still advance; leave the battery pinning its
        // reserves to the Crown instead of solving the side quest by AI.
        return !salvo.isSuppressor(tile.unit) && !tile._campaignStructure && !protects(tile,tile.unit)
            && (tile.unit?tile.unit.camp===guard():tile.isUrban && !tile.isCity && tile.camp===guard());
    }
    function chooseAttack(unit,goal=null,escort=null) {
        if(unit.camp===petra()) {
            return getAttackableTiles(unit,{forAiAction:true}).filter(petraTarget)
                .sort((a,b)=>Number(!!b.unit)-Number(!!a.unit)
                    || Number(isLandTile(b))-Number(isLandTile(a))
                    || (a.unit?.hp||0)-(b.unit?.hp||0))[0];
        }
        const list=getAttackableTiles(unit,{forAiAction:true}).filter(tile=>!tile._campaignStructure
            && !protects(tile,tile.unit));
        const coastal=unit.movementDomain==='naval' || unit.type==='shoreBattery';
        const score=tile=>(goal && getCityPoolTile(tile,state.tileMap)===goal?-40:0)+(tile.unit?0:20)
            +(coastal && tile.unit?.movementDomain==='naval'?-10:0)
            +(goal?hexDistance(tile,goal)*3:escort?hexDistance(tile,escort.tile)*3:0)+(tile.unit?.hp||0)*.01;
        return list.sort((a,b)=>score(a)-score(b))[0];
    }
    async function scriptedTurn(camp) {
        if (!fighting() || state.currentCamp!==camp || camp.participatesInTurns===false) return;
        const arrivals=[];
        let northRaid=false, southRaid=false;
        if(camp===guard())garrison.deploy(clock.view.round,{onArrival:(tile,unit,wave)=>{
            arrivals.push(tile);
            northRaid ||= garrison.isNorthRaider(unit);
            southRaid ||= wave.id==='griffin-south-raid';
        }});
        await showGuardReinforcements(arrivals);
        if(!fighting() || state.currentCamp!==camp)return;
        const {raidGoals}=garrison;
        if (northRaid) {
            const speak=sayOnce('northRaid',bossAlive()?'northRaid':'northRaidFallback');
            if (speak) await sequence.cinematic(async s=>{
                if(!quiet())await delay(280,s);
                await speak(s);
            });
        }
        if (southRaid) {
            const speak=sayOnce('southRaid',unitAlive('cato')?'southRaid':'southRaidFallback');
            if (speak) await sequence.cinematic(async s=>{
                if(!quiet())await delay(280,s);
                await speak(s);
            });
        }
        if (!fighting() || state.currentCamp!==camp) return;
        let earliest=now()+AI_ACTION_DELAY_MS, issued=false;
        state.aiActing=true;
        try {
            const units=troops(camp).sort((a,b)=>Number(raidGoals.has(b.id))-Number(raidGoals.has(a.id)));
            const escorts=camp===guard()?garrison.planTowerGuard(HOLD):new Map();
            const northern=camp===guard()?createNorthRaidTactics(state,stage.sites.outwork):null;
            for(const unit of units) {
                if(!fighting() || camp.participatesInTurns===false) break;
                if(!unit.canAct || unit.hp<=0 || unit.isNewRecruit) continue;
                const raid=raidGoals.get(unit.id);
                const goal=raid && raid.camp!==guard()?raid:null;
                const isVaro=unit===stage.boss;
                const ally=camp===petra();
                const homeGuard=ally && unit.id==='cato';
                const hold=HOLD.has(unit.id) || !unit.config.speed
                    || (isVaro&&!varoMayRoam());
                const escort=escorts.get(unit);
                const northRaider=northern&&garrison.isNorthRaider(unit);
                const pick=()=>northRaider?northern.attack(unit):chooseAttack(unit,goal,escort);
                let target=pick();
                if (!hold && (northRaider || escort || (ally&&!homeGuard) || !target || goal && getCityPoolTile(target,state.tileMap)!==goal)) {
                    const anchor=anchors.get(unit.id);
                    if(!escort && SENTRIES.has(unit.id) && anchor && !troops(crown()).some(u=>
                        u.movementDomain!=='naval' && hexDistance(u.tile,anchor)<=2)) continue;
                    // Varo only advances one hex at a time in his courtyard;
                    // he must already be able to face a nearby Crown unit.
                    const destination=northRaider?northern.advance(unit,target)
                        :escort?nextTowerEscortStep(state,unit,escort):ally?nextPetraStep(state,unit,stage,petraTarget)
                        :isVaro?getMovableTiles(unit).find(tile=>
                        hexDistance(unit.tile,tile)===1 && barracksSet.has(tile)
                        && troops(crown()).some(enemy=>hexDistance(tile,enemy.tile)===1)):nextGuardStep(state,unit,goal,anchor,
                        {crossSouth:goal===stage.sites.market});
                    if(destination) {
                        if(!(await pauseForOrder(camp,earliest))) break;
                        if(getMovableTiles(unit).includes(destination)) {
                            moveUnit(unit,destination);
                            issued=true;await waitMovement(unit);earliest=now()+AI_ACTION_DELAY_MS;
                        }
                    }
                    target=pick();
                }
                if (!unit.canAct || !target) continue;
                if(!(await pauseForOrder(camp,earliest))) break;
                const legal=pick();
                if (!unit.canAct || !legal) continue;
                const holdPosition=hold||isVaro||!!escort||homeGuard;
                if (legal.unit)attackUnit(unit,legal.unit,{forAiAction:true,holdPosition:holdPosition||(ally&&legal.isCity)});
                else attackCityTile(unit,legal,{forAiAction:true,holdPosition});
                issued=true;await waitMovement(unit);earliest=now()+AI_ACTION_DELAY_MS;
            }
            if(camp===guard() && fighting() && garrison.reserveType() && await pauseForOrder(camp,earliest)) {
                if(garrison.muster()) {issued=true;earliest=now()+AI_ACTION_DELAY_MS;}
            }
            if(camp===guard() && fighting()) {
                const air=planGriffinGuardAir(state,stage);
                if(air && await pauseForOrder(camp,earliest) && executeGriffinGuardAir(air)) {
                    issued=true;earliest=now()+AI_ACTION_DELAY_MS;
                }
            }
            if(issued && fighting())await pauseForOrder(camp,earliest);
        } finally {
            if (!signal.aborted) {
                state.aiActing=false;
                clearselection({preserveInspection:true});updateUI();
            }
        }
    }

    function fail(reason,death=null) {
        if(!live())return;
        failed=true;
        sequence.cancel();
        state.aiActing=false;
        if(!death) {
            queueMicrotask(()=>{if(active&&!state.gameOver)api.fail(reason);});
            return;
        }
        defeatScene=createSequence(state);
        defeatScene.run(async s=>{
            const waitForHit=Math.max(0,(death.impactAt||0)-now());
            const focus=death.tile && camera && !quiet();
            const from=focus?{...camera.view}:null;
            const approach=focus?animate(520,t=>camera.pan(from,{
                x:death.tile.x,y:death.tile.y-12,zoom:Math.max(from.zoom,1.65)
            },t/520),s):Promise.resolve();
            await Promise.all([approach,delay(waitForHit+CAMPAIGN_RESULT_BOARD_HOLD_MS,s)]);
            if(active&&!s.aborted&&!state.gameOver)api.fail(reason,{boardHeld:true});
        });
    }
    function boostGateMorale() {
        const until=getRoundIndex(state)+COMMANDER_CONFIG.martyr.balance.moraleBoostRounds;
        state.factionMoraleBoost ||= {};
        for(const camp of [crown(),petra()]) {
            state.factionMoraleBoost[camp.id]=until;
            for(const unit of troops(camp))
                if(raiseBaseMorale(unit,until))emit('fx:morale',{unit});
        }
        emit('fx:factionMorale',{color:'#ffd700'});
    }
    function winCheck() {
        if(queuedCheck)return;
        queuedCheck=true;
        queueMicrotask(()=>{
            queuedCheck=false;
            if(!fighting()) return;
            if(!troops(crown()).some(u=>!u._constructionScaffold&&!u._engineerScaffold)) {
                fail('王国军已无可作战的部队。');return;
            }
            if(!canAdvanceGriffin({bossDefeated,outwork:stage.sites.outwork,crown:crown()})) {
                if(bossDefeated && !stage.cheated) {
                    const speak=sayOnce('varoFallen');
                    if(speak)sequence.run(async s=>{
                        if(!quiet())await delay(240,s);
                        if(!fighting())return;
                        await speak(s);
                        varoHeard=true;
                    });
                }
                return;
            }
            closing=true;
            stage.result={...clock.view,supplyLost:stage.supplyLost};
            status('gateway','completed');
            status('vanguard','completed');
            if(state.objectiveStates.relief==='active')status('relief','failed');
            sequence.run(async()=>{
                stopBattleBGM();
                api.showFinalObjectiveCompletion?.();
                await delay(CAMPAIGN_RESULT_BOARD_HOLD_MS,signal);
                if(signal.aborted)return;
                api.hideFinalObjectiveCompletion?.();
                clearselection();
                await playGriffinEnding(signal, route=>{
                    if(!live() || !isGriffinRoute(route))return;
                    stage.route=route;
                    const saveProgress=!stage.cheated&&!state._irisTrial;
                    if(saveProgress) {
                        const previous=readProgress(IRIS_BLOOD_STORAGE_KEY).variables[GRIFFIN_ROUTE_VARIABLE];
                        state.campaignVariables[GRIFFIN_ROUTE_VARIABLE]=persistedGriffinRoute(
                            previous||state.campaignVariables[GRIFFIN_ROUTE_VARIABLE],route);
                    }
                    api.win(route==='north'?'狮鹫门已接管。下关从内城岗哨入城。':'狮鹫门已接管。下关从海关码头的破口入城。',{saveProgress,boardHeld:true});
                },{camera,sites:stage.sites,bridge:stage.bridge,fallen:stage.boss.tile,
                    marcus:troops(crown()).find(u=>u.id==='marcus')?.tile,varoHeard,reduced:quiet()});
            });
        });
    }

    return {
        onLevelStarted() {
            stage=state._griffinGate;camera=getBoardCamera(state);previousWardTiles=null;
            stage.outerBroken=false;stage.outerCapturedRound=Infinity;stage.outerRaidRecaptured=false;stage.outerRejoined=false;stage.recharge=false;
            stage.varoRetreated=false;stage.varoRetreating=false;
            outerTiles=guardsIn(stage.sites.outwork);outerSet=new Set(outerTiles);
            barracksTiles=guardsIn(stage.sites.barracks);barracksSet=new Set(barracksTiles);
            garrison=createGriffinGarrison(state,stage);
            const initialLayout=drawTowerLayout();
            if(initialLayout)useTowerLayout(initialLayout,{initial:true});
            clock=createGriffinClock(stage.towers);
            ward=createGriffinVaroWard();
            stage.personalWard=ward.view;
            if(!initialLayout) {
                clock.leaveUnpowered();
                logMessage('缺少可用的供能塔址，城防护盾无法建立。');
            }
            for(const unit of troops(guard())) if(unit.movementDomain!=='naval') anchors.set(unit.id,unit.tile);
            active=true;
            salvo=createPetraSalvo(state,{api,sequence,fighting,finishAction,round:()=>clock.view.round});
            unbind=installCampaignCombat(state,{protects,showProtectedAttackBlock:true,presentWardBlock,airWardAt,
                airWardSignature:()=>Number(outerWard())+2*Number(barracksWard()),absorbWard,wardZone,canDamageStructure:canDamage,damageStructure:damageTower,
                skill:salvo,
                queueStructureImpacts:steps=>sequence.run(async s=>{
                    const began=now();
                    for(const {at,run} of steps) {
                        await delay(Math.max(0,at-(now()-began)),s);
                        if(!fighting()||s.aborted)return;
                        run();
                    }
                },{allowInspection:true}),
                authorizeBombardment:tile=>fighting()&&tile===stage.sites.barracks&&tile.camp===guard()
                    && stage.outerBroken&&state.currentCamp===guard(),
                endAction:action=>{if(action?.kind!=='petraSalvo')finishAction();}});
            stopRoyal=enableRoyal(state,sequence,{watcherWhile:fighting});
            fx=createGriffinGateFx(state,{outwork:stage.sites.outwork,barracks:stage.sites.barracks,
                towers:initialLayout?stage.towers:[],boss:stage.boss,signal});
            sync();
            sequence.run(opening);
        },
        onTurnStarted({camp}) {
            if(!fighting())return;
            if(camp===crown())enterCrownTurn();
            else if(camp===guard()||camp===petra()) {
                if(camp===guard())enterGuardTurn();
                sequence.run(()=>scriptedTurn(camp),{allowInspection:true});
            }
        },
        onTurnEnded({camp}) {
            if(!fighting() || camp!==crown()) return;
            clock.endRound();
            if(clock.view.closed && innerLayoutDisplaced()) {
                api.showHint?.('失守的塔址不会复原。瓦罗只能在近卫仍控制的地块重建。');
            } else if(clock.view.closed && stage.towers.some(t=>t.hp<t.maxHp)) {
                api.showHint?.('双塔未在同回合被摧毁，本轮近卫军回合将在原址复原。');
            }
            sync();
        },
        onUnitHpChanged({unit,newHp}) {
            if(newHp>0)return;
            if(unit===stage?.boss && !stage.varoRetreated)beginVaroWithdrawal();
            if(Object.hasOwn(GRIFFIN_REQUIRED,unit?.id))
                fallenLeaders.set(unit.id,{tile:unit.tile,impactAt:unit._deferImpactFxUntil});
        },
        onUnitKilled({unitId}) {
            if(!live())return;
            if(Object.hasOwn(GRIFFIN_REQUIRED,unitId)) {fail(GRIFFIN_REQUIRED[unitId]+'阵亡。',fallenLeaders.get(unitId)||{});return;}
            salvo?.onUnitKilled?.(unitId);
            if(unitId==='varo') {
                bossDefeated=stage.varoRetreated;
                if(bossDefeated) {
                    pendingWardFadeAt=-Infinity;
                    ward.close();
                    clock.leaveUnpowered();
                    for(const tower of stage.towers)tower.hp=0;
                    releaseWardCaptives();
                }
                stage.recharge=false;sync();
            }
            winCheck();
        },
        onUnitMoved({unit}={}) {
            if(!fighting())return;
            if(unit===stage.boss)sync();
            winCheck();
        },
        onCityCaptured({cityTile,camp,attackerUnit}) {
            if(!fighting())return;
            // A captured outwork uses normal quiet-round repairs. Varro's
            // original fortifications must not heal during assault windows.
            if(cityTile===stage.sites.outwork) {
                cityTile._campaignNoAutoRegen=camp!==crown();
                if(camp===crown())boostGateMorale();
            }
            if((cityTile===stage.sites.camp||cityTile===stage.sites.market) && camp===guard() && !stage.supplyLost) {
                stage.supplyLost=true;
            }
            winCheck();
            if(cityTile===stage.sites.outwork&&stage.outerBroken) {
                if(camp!==crown())status('gateway','active');
                if(camp===guard()&&garrison.isNorthRaider(attackerUnit)&&bossAlive()) {
                    stage.outerRaidRecaptured=true;
                    logMessage('摄政府骑兵已夺回狮鹫门。瓦罗下次复盾可将外郭重新纳入护盾。');
                } else if(camp===crown()) {
                    stage.outerRaidRecaptured=false;
                    stage.outerRejoined=false;
                    status('gateway','completed');
                }
            }
            if(cityTile===stage.sites.outwork && camp===crown() && !stage.outerBroken) {
                // Native play cannot enter the occupied keep before Varo
                // falls back; the debug/native event may bypass that siege.
                if(!stage.varoRetreated && stage.boss.tile===cityTile)beginVaroWithdrawal();
                stage.outerBroken=true;stage.outerCapturedRound=clock.view.round;
                status('gateway','completed');
                status('vanguard','active');
                reprisalRound=bossAlive()?clock.view.round+Number(state.currentCamp===guard()):null;
                sync();
                if(canRetaliate())warnAboutReclosure();
                queueMicrotask(()=>{if(fighting())sequence.run(async()=>{if(fighting())await playGriffinOuterTaken(signal);});});
            } else if(stage.outerBroken)sync();
        },
        onSkipBattle() {
            if(!fighting() || state.currentCamp!==crown() || state._campaignSequence || state._campaignInputLock)return 'blocked';
            stage.cheated=true;
            const advancePhase=clock.view.phase===1;
            if(clock.view.closed) {
                stage.towers.forEach(tower=>clock.damage(tower,tower.hp));
                finishAction();
            }
            if(advancePhase || !stage.varoRetreated) {
                if(!stage.varoRetreated&&bossAlive())stage.boss.applyDamage(stage.boss.hp+1,{source:'true'});
                return 'advanced';
            }
            const {outwork}=stage.sites;
            if(outwork.camp!==crown())updateDistrictColor(outwork,crown());
            if(stage.boss.hp>0)stage.boss.applyDamage(stage.boss.maxHp+stage.boss.activeShield+1,{source:'true'});
            winCheck();
            return 'advanced';
        },
        dispose() {
            active=false;sequence.cancel();defeatScene?.cancel();salvo?.dispose();unbind?.();stopRoyal?.();fx?.dispose?.();
            releaseWardCaptives(false);
            for(const tower of stage?.towers||[])forgetTower(tower);
            for(const {tile} of stage?.towerSites||[])delete tile._campaignReservedForTower;
            delete state._griffinGate;
            for(const tile of stage?.bridge||[])if(tile)delete tile._campaignBridgeLinks;
        }
    };
}
