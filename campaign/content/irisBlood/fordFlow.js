import { Unit } from '../../../js/Unit.js';
import { hexDistance } from '../../../rules/hex.js';
import { isLandTile } from '../../../rules/surfaces.js';
import { isPlayableBoardTile } from '../../../rules/boardLayout.js';
import { isTileVisible, isUnitVisibleToCamp } from '../../../rules/visibility.js';
import { createRng } from '../../../core/rng.js';
import { AI_ACTION_DELAY_MS } from '../../../ai/presentationTiming.js';
import { getBoardCamera } from '../../../js/boardCamera.js';
import { clearselection, updateUI } from '../../../js/state.js';
import { attackUnit, getAttackableTiles, getMovableTiles, moveUnit, recalcAllFlankingMorale } from '../../../js/gameLogic.js';
import { settings } from '../../../js/settingsRuntime.js';
import { invalidateBoard } from '../../../js/config.js';
import { enqueueResultFloatText } from '../../../js/floatTexts.js';
import { stopBattleBGM } from '../../../js/audio.js';
import { waitForFactionSynergyPresentations } from '../../../js/factionSynergyPresentation.js';
import { CAMPAIGN_RESULT_BOARD_HOLD_MS } from '../../runtime/resultTiming.js';
import { animate, createSequence, delay } from './sequence.js';
import { createTheatreCurtain, playTheatre } from './theatre.js';
import { enableRoyal } from './royal.js';
import { petraSplashTiles } from './griffinPetraSalvo.js';
import { playFordBattery, preloadFordBattery } from './griffinPetraSalvoFx.js';
import { fordDawn, fordDeparture, fordLines } from './fordScript.js';
import { playFordQuayFarewell } from './fordDepartureFx.js';
import { FORD_SITES, FORD_INTERCEPT, FORD_INTERCEPT_RADIUS, FORD_BINDING_HP_FRACTION, FORD_VANGUARD, FORD_REQUIRED, FORD_LEADERS,
    FORD_MORTARS, FORD_WEST_WAVES, FORD_WIN_ROUND } from './fordMap.js';
import { fordCappedDamage, fordExpired, fordTimeLeft, FORD_SHELL_POWER, FORD_SPLASH_POWER, fordLeaderAboveHalf, planFordSalvo } from './fordRules.js';

const quiet=()=>settings.reducedMotion || !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const names={adrian:'阿德里安',marcus:'马库斯',titus:'提图斯'};
const alive=u=>u?.hp>0&&u.tile?.unit===u;

// The south bank fires three compact beats at the start of the Regent turn.
export function createFordFlow(state,api,objectives) {
    const sequence=createSequence(state),{signal}=sequence;
    const guard=()=>state.factions.guard, crown=()=>state.factions.crown, fleet=()=>state.factions.fleet;
    let field,camera,stopRoyal,removeFire,started=false,closing=false;
    const inBattle=()=>started && !closing && !signal.aborted && !state.gameOver;
    const site=({q,r})=>state.tileMap.get(q+','+r);
    const find=id=>state.tiles.find(t=>t.unit?.id===id)?.unit;
    const waveMemo=new Set(),spoken=new Set(),deaths=new Map();
    const troops=camp=>state.tiles.flatMap(t=>alive(t.unit)&&t.unit.camp===camp?[t.unit]:[]);
    const docked=unit=>alive(unit) && field.dock.has(unit.tile);
    const west=u=>u.id.startsWith('ford-west-');
    const staged=u=>u.id==='ford-pass-watch'||u.id==='ford-pass-flank'||u.id.startsWith('ford-pass-reserve');
    const cutoff=u=>FORD_VANGUARD.includes(u.id);
    const currentClock=()=>field.round;

    function status(id,value) {
        if(state.objectiveStates[id]!==value)api.setObjectiveStatus(id,value);
    }
    function sync() {
        if(!field)return;
        objectives.escort.title='在'+fordTimeLeft(field.round)+'回合内抵达货运码头';
        status('hospital',site(FORD_SITES.hospital).camp===crown()?'completed':'active');
        if (FORD_VANGUARD.every(id=>field.dead.has(id))) status('cutoff','completed');
        api.refreshObjectives();
    }

    function say(key) {
        if(!inBattle()||spoken.has(key))return null;
        spoken.add(key);
        return ()=>playTheatre({scene:'battle',title:'伊瑟渡',beats:fordLines[key],signal});
    }
    async function pan(tile,zoom,ms) {
        if(!camera || quiet() || signal.aborted)return;
        const from={...camera.view};
        await animate(ms,t=>camera.pan(from,{x:tile.x,y:tile.y,zoom},t/ms),signal);
    }
    async function opening() {
        await playTheatre({...fordDawn,signal});
        if(!inBattle()) return;
        const intro=say('window');
        await pan(site(FORD_SITES.dock),Math.max(camera?.home.zoom||1,1.57),620);
        await intro?.();
        if(!inBattle()||!camera||quiet())return;
        const from={...camera.view};
        await animate(520,t=>camera.pan(from,camera.home,t/520),signal);
    }

    function recruitWave(all,sector) {
        for(const [id,type,q,r] of all) {
            if(waveMemo.has(id))continue;
            const origin=site({q,r});
            const legal=t=>t&&isLandTile(t)&&!t.unit&&!field.dock.has(t);
            const tile=sector==='pass' ? [origin,...state.tiles.filter(t=>t.r>=-3&&t.r<=0&&t.q>=4&&t.q<=6)
                .sort((a,b)=>hexDistance(a,origin)-hexDistance(b,origin))].find(legal)
                : state.tiles.filter(t=>legal(t)&&t.q+Math.floor(t.r/2)<=-7&&t.r<=0)
                    .sort((a,b)=>hexDistance(a,origin)-hexDistance(b,origin))[0];
            if(!tile)continue;
            waveMemo.add(id);
            const u=new Unit(type,guard(),tile,false,id);
            u._rank=type==='cavalry'?2:1;
            u.specializationKey=type==='cavalry'?'lightCavalry':type==='archer'?'fieldGun':'garrisonInfantry';
            u._rebuildRankProfile({adjustResources:false});
            u.hp=u.displayHp=u.maxHp;
            u.canAct=false;
            u.remainingMP=0;
            if(!quiet()&&sector==='west')u.startMovePath?.([{x:tile.x-135,y:tile.y},{x:tile.x,y:tile.y}]);
            if(!quiet()&&sector==='pass')u.startMovePath?.([{x:tile.x+49,y:tile.y-23},{x:tile.x,y:tile.y}]);
        }
    }

    async function mortars() {
        const guns=FORD_MORTARS.map(({id})=>find(id)).filter(alive);
        if(!guns.length)return;
        // A separate deterministic roll never steals RNG draws from an ordinary
        // attack or a reroll from the deck.
        const rng=createRng(0xf04d57 ^ (currentClock()*7921));
        // The three pursuit guns follow the escaping army even while it is
        // afloat; on land, preserve the original north-bank footprint.
        const regency=guard();
        const exposed=u=>alive(u)&&u.camp===crown()&&!field.dock.has(u.tile)&&isPlayableBoardTile(u.tile)
            &&u._campaignTargetable!==false&&(isLandTile(u.tile)?u.tile.r<=0:u.isEmbarked===true)
            &&isTileVisible(u.tile,regency,state)&&isUnitVisibleToCamp(u,regency,state);
        const eligible=troops(crown()).filter(exposed);
        const afloat=eligible.filter(u=>!isLandTile(u.tile));
        const scenery=state.tiles.filter(t=>!t.unit&&!field.dock.has(t)&&isPlayableBoardTile(t)
            &&(isLandTile(t)?t.r<=0:afloat.some(u=>hexDistance(t,u.tile)<=2)));
        const harborScenery=state.tiles.filter(t=>!t.unit&&hexDistance(t,site(FORD_SITES.harbor))<=2&&!field.dock.has(t));
        const safeFleet=troops(fleet()).filter(u=>u.id!=='ford-harbor-watch'&&u.hp>Math.round(u.maxHp*.4));
        const fleetTarget=safeFleet.length?safeFleet[(currentClock()-1)%safeFleet.length]:null;
        const plan=planFordSalvo(guns,eligible,scenery,field.previousHits,rng,{
            harborScenery,fleetTarget
        });
        field.plan=plan.map(({gun,tile,unit,batch,barrel,sector})=>({
            gun:gun.id,batch,barrel,sector,q:tile.q,r:tile.r,unit:unit?.id||null
        }));
        field.previousHits=new Set();
        field.lastBarrageRound=field.round;
        const chargedByUnit=new Map();
        function blastCrown(gun,tile,power) {
            const unit=tile.unit;
            if(!inBattle()||!exposed(unit))return;
            const charged=chargedByUnit.get(unit.id)||0;
            const natural=gun._resolveDamage(gun,unit,1,0,false,false,false,0,0,true,0,0,{
                attackPower:power,floatOverride:1,ignoreCounterRelation:true,ignoreCommanderOffense:true
            }).dmg;
            const damage=fordCappedDamage(unit.maxHp,natural,charged);
            if(!damage)return;
            field.previousHits.add(unit.id);
            if(unit.rollDodge?.(state)) {unit._triggerDodge?.(state);return;}
            chargedByUnit.set(unit.id,charged+damage);
            const damageResult={};
            unit.applyDamage(damage,{source:'ranged',attacker:gun,sourceCampKey:regency.id,effect:'fordBarrage',damageResult});
            if(damageResult.amount>0)enqueueResultFloatText({x:tile.x,y:tile.y,amount:damageResult.amount,result:'damage',timeLeft:850},{gs:state});
            invalidateBoard();
        }
        await playFordBattery({state,signal,plan,
            splashAt:tile=>petraSplashTiles(tile,state.tileMap),impact:shot=>{
            if(!inBattle())return;
            const {gun,unit,to,splash}=shot;
            // The quay gun is covering the evacuation beat: one chip on a
            // ship, not an extra combat barrage or a loss condition.
            if(gun.id===FORD_MORTARS.at(-1).id) {
                if(!alive(unit)||unit.tile!==to||unit.camp!==fleet())return;
                const amount=Math.min(Math.ceil(unit.maxHp*.029),unit.hp-Math.round(unit.maxHp*.4));
                if(amount>0)unit.applyDamage(amount,{source:'ranged',attacker:gun,sourceCampKey:regency.id,effect:'fordHarborShell'});
                return;
            }
            blastCrown(gun,to,FORD_SHELL_POWER);
            for(const neighbor of splash)blastCrown(gun,neighbor,FORD_SPLASH_POWER);
        }});
        updateUI();
    }

    function closest(from,list) {
        return [...list].sort((a,b)=>hexDistance(from,a.tile)-hexDistance(from,b.tile))[0];
    }
    async function advanceLine() {
        const ship=find('nia'), screen=find('ford-bank-screen');
        // Nia's seat never enters the turn loop. Her flagship only signals
        // local covering fire when someone threatens this harbour.
        if (alive(ship)&&alive(screen)&&hexDistance(ship.tile,screen.tile)<=3) await field.harborExchange?.(ship,screen,signal);

        const pace=quiet()?500:AI_ACTION_DELAY_MS;
        const stillGuard=()=>inBattle()&&state.currentCamp===guard();
        let nextOrderAt=performance.now()+pace, issued=false;
        async function readyForOrder() {
            const wait=nextOrderAt-performance.now();
            if(wait>0)await delay(Math.ceil(wait),signal);
            if(!stillGuard())return false;
            await waitForFactionSynergyPresentations();
            return stillGuard();
        }
        function finishOrder(unit) {
            const now=performance.now();
            const movementEnd=unit.movePath&&unit.movePathDuration
                ? (unit.movePathStart||now)+unit.movePathDuration+32 : now;
            // Start the ordinary AI interval after the native movement,
            // not when its tile changes at the beginning of the animation.
            nextOrderAt=Math.max(now,movementEnd)+pace;
            issued=true;
        }

        const army=troops(guard()).filter(u=>u.canAct&&(west(u)||staged(u)||cutoff(u)));
        for (const unit of army) {
            if(!stillGuard())break;
            if(!alive(unit)||!unit.canAct)continue;
            const enemies=troops(crown()).filter(u=>u.tile.r<=1);
            if(!enemies.length)break;
            const aim=closest(unit.tile,enemies).tile;
            const order=()=>getAttackableTiles(unit,{forAiAction:true}).filter(t=>t.unit?.camp===crown())
                .sort((a,b)=>hexDistance(a,aim)-hexDistance(b,aim)||a.unit.hp-b.unit.hp)[0];
            let hit=order();
            // The bulk of the west column advances together; the north
            // cutoff holds the pass instead of piling into the west front.
            // Either line still attacks a target already in native range.
            if(!hit && !west(unit))continue;
            if(!hit && field.round===1 && (unit.type==='cavalry'||unit.id==='ford-west-gun-a'))continue;
            if(!hit) {
                const edge=Math.min(4,Math.floor(-5+(field.round-1)*1.5));
                const p=getMovableTiles(unit).filter(t=>isLandTile(t)&&t.r<=0&&!field.dock.has(t)
                    &&t.q+Math.floor(t.r/2)<=edge);
                const toward=t=>hexDistance(aim,t);
                const lean=t=>west(unit)?t.q+.5*t.r:0;
                const point=p.sort((a,b)=>toward(a)-toward(b)||lean(b)-lean(a))[0];
                if(point&&toward(point)<toward(unit.tile)) {
                    if(!await readyForOrder())break;
                    if(alive(unit)&&unit.canAct&&getMovableTiles(unit).includes(point)) {
                        const origin=unit.tile;
                        moveUnit(unit,point);
                        if(unit.tile!==origin)finishOrder(unit);
                    }
                }
                hit=alive(unit)&&unit.canAct?order():null;
            }
            if(hit?.unit&&unit.canAct&&stillGuard()) {
                if(!await readyForOrder())break;
                hit=alive(unit)&&unit.canAct?order():null;
                if(!hit?.unit)continue;
                attackUnit(unit,hit.unit,{forAiAction:true,holdPosition:!west(unit)});
                finishOrder(unit);
            }
        }
        // Let the last real action read before passing to the player. An
        // idle unit does not get an artificial beat of its own.
        if(issued&&stillGuard())await readyForOrder();
    }
    async function guardTurn() {
        if(!inBattle())return;
        const first=say('fire');
        if(first) {
            await sequence.cinematic(async()=>{
                await pan(site(FORD_SITES.southernCommand),Math.max(camera?.home.zoom||1,1.45),550);
                await first();
                if(!camera||quiet()||!inBattle())return;
                const from={...camera.view};
                await animate(520,t=>camera.pan(from,camera.home,t/520),signal);
            });
        }
        if(!inBattle())return;
        await mortars();
        await waitForFactionSynergyPresentations();
        if(!inBattle())return;
        for(const wave of FORD_WEST_WAVES)if(wave.at<=currentClock())recruitWave(wave.members,'west');
        if(inBattle())await advanceLine();
        clearselection({preserveInspection:true});
        updateUI();
    }

    function bindFromPath(unit,path) {
        const effects=unit._campaignEffects||=[];
        const bound=effects.find(effect=>effect.id==='ford-binding');
        // The actual native movement route matters, not just its endpoint.
        const i=path.findIndex((p,index)=>index>0&&field.runes.has(p.q+','+p.r));
        if(i<1)return;
        const key=path[i].q+','+path[i].r,rune=field.runes.get(key);
        field.runes.delete(key);
        // A native step eases out as it enters the hex. Start the effect at
        // the entry, rather than after the pawn has nearly left this cell.
        const now=performance.now();
        const travelContact=(unit.movePathStart||now)+(unit.movePathDuration||0)*(i-Math.cbrt(.34))/Math.max(1,path.length-1);
        const at=quiet()?now:Math.max(now,travelContact);
        field.runeFlashes.push({tile:rune,unit,at});
        // Native timed effect, visible only once the snare has sprung. A new
        // site may renew the timer, but the movement penalty never stacks.
        if(bound) {bound.duration=2;bound.turnsLeft=1;}
        else {
            effects.push({id:'ford-binding',name:'缚足',emoji:'🕸️',duration:2,turnsLeft:1,
                desc:'本回合剩余行动力减少 2；下回合行动力上限减少 2。',statMods:{spdFlat:-2}});
            unit.remainingMP=Math.max(0,unit.remainingMP-2);
        }
        unit.displaySpeed=unit.getEffectiveSpeed();
        const damageResult={};
        const impactDelayMs=at-now;
        if(impactDelayMs>0) {
            unit._hpBarDelayUntil=Math.max(at,unit._hpBarDelayUntil||0);
            unit._deferImpactFxUntil=Math.max(at,unit._deferImpactFxUntil||0);
        }
        unit.applyDamage(Math.max(1,Math.round(unit.maxHp*FORD_BINDING_HP_FRACTION)),{
            source:'effect',sourceCampKey:guard().id,effect:'fordBinding',impactDelayMs,damageResult
        });
        if(damageResult.amount>0)enqueueResultFloatText({x:rune.x,y:rune.y,amount:damageResult.amount,result:'damage',timeLeft:850,delayMs:impactDelayMs},{gs:state});
        invalidateBoard();updateUI();
    }

    function onRelocate({unit,path}) {
        if(!inBattle() || !alive(unit) || unit.camp!==crown())return;
        if(path) bindFromPath(unit,path);
        if(!inBattle()||!alive(unit))return;
        let reveal;
        // A scout or a detour near the hospital is not the column. Check the
        // actual path as well as the destination for long orders.
        if(!field.intercepted && FORD_LEADERS.includes(unit.id)
            && [unit.tile,...(path||[])].some(point=>{
                const tile=site(point);
                return tile && tile.r<=0 && isLandTile(tile)
                    && [...field.dock].some(dock=>hexDistance(tile,dock)<=FORD_INTERCEPT_RADIUS);
            })) {
            // Stage the east road immediately, before a second action or a
            // Royal Order can carry the column past on the same Crown turn.
            field.intercepted=true;
            recruitWave(FORD_INTERCEPT,'pass');
            recalcAllFlankingMorale();invalidateBoard();updateUI();
            reveal=say('intercept');
        }
        sync();
        if(FORD_REQUIRED.every(id=>docked(find(id)))) return end(true);
        if(reveal)sequence.run(reveal);
    }

    function end(victory,reason='') {
        if(!inBattle())return;
        closing=true;
        field.result={
            // Snapshot actual HP before any epilogue or state transition.
            // A general who healed back to half health qualifies.
            healthyLeaders:victory&&FORD_LEADERS.every(id=>fordLeaderAboveHalf(find(id))),
            cutoff:victory&&FORD_VANGUARD.every(id=>field.dead.has(id))
        };
        if(victory)status('escort','completed');else status('escort','failed');
        clearselection();
        stopBattleBGM();
        sequence.run(async()=>{
            if(signal.aborted||state.gameOver)return;
            if(!victory){api.fail(reason);return;}
            api.showFinalObjectiveCompletion?.();
            try { await delay(CAMPAIGN_RESULT_BOARD_HOLD_MS,signal); }
            finally { api.hideFinalObjectiveCompletion?.(); }
            if(signal.aborted||state.gameOver)return;
            if(typeof document==='undefined') { api.win('',{boardHeld:true}); return; }
            // The final move can leave a hover inspection open after its
            // onUnitMoved callback. Do not carry it into the quay close-up.
            state.hoveredTile=null;
            clearselection();updateUI();
            const curtain=createTheatreCurtain(signal);
            try {
                await playFordQuayFarewell({camera,signal,reduced:quiet(),cutoff:field.result.cutoff,
                    dock:site(FORD_SITES.dock),harbor:site(FORD_SITES.harbor),
                    titus:find('titus')?.tile,marcus:find('marcus')?.tile,curtain});
                if(signal.aborted||state.gameOver)return;
                await playTheatre({...fordDeparture(),signal,sharedCurtain:curtain});
                if(!signal.aborted) {api.win('',{boardHeld:true}); await curtain.fade(0);}
            } finally {curtain.uncover();}
        });
    }

    return {
        onLevelStarted() {
            field=state._ford;
            camera=getBoardCamera(state);
            started=true;
            field.crownCounter=state.turnCounter;
            preloadFordBattery();
            stopRoyal=enableRoyal(state,sequence,{watcherWhile:inBattle,watcherUnit:find('titus'),watcherOptions:{stance:true}});
            removeFire=field.installVisuals?.();
            sync();
            sequence.run(opening);
        },
        onTurnStarted({camp}) {
            if(!inBattle())return;
            if(camp===crown() && state.turnCounter!==field.crownCounter) {
                field.crownCounter=state.turnCounter;
                field.round++;
                sync();
                if(field.round===FORD_WIN_ROUND-2) {
                    const warning=say('late');if(warning)sequence.run(warning);
                }
            } else if(camp===guard()) sequence.run(guardTurn,{allowInspection:true});
        },
        onTurnEnded({camp}) {
            if(inBattle()&&camp===crown()&&fordExpired(field.round))
                end(false,'妮娅已经撤离。三位将领未能及时抵达货运码头。');
        },
        onCityCaptured({cityTile}) {
            if (inBattle() && cityTile===site(FORD_SITES.hospital)) sync();
        },
        onUnitMoved:onRelocate,
        onCombatResolved({attackerId}) {onRelocate({unit:find(attackerId)});},
        onUnitKilled({unitId}) {
            if(!inBattle())return;
            field.dead.add(unitId);
            if(FORD_LEADERS.includes(unitId))return end(false,names[unitId]+'阵亡，撤离失败。');
            if(FORD_VANGUARD.includes(unitId))sync();
        },
        dispose() {
            started=false;
            sequence.cancel();stopRoyal?.();removeFire?.();
            if(state._ford===field)delete state._ford;
        }
    };
}
