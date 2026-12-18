import { invalidateBoard } from '../../../js/config.js';
import { presentCampaignWardBlock } from '../../../js/wardBlockPresentation.js';
import { enqueueResultFloatText } from '../../../js/floatTexts.js';
import { recalcAllFlankingMorale } from '../../../js/gameLogic.js';
import { computeCampBorders, computeDistrictBorders } from '../../../js/HexTile.js';
import { clearselection, hideTargetingBanner, logMessage, showTargetingBanner, updateUI } from '../../../js/state.js';
import { isPlayableBoardTile } from '../../../rules/boardLayout.js';
import { campaignProtected, damageCampaignStructure, withCampaignCombatAction } from '../../../rules/campaignCombat.js';
import { getCityPoolTile } from '../../../rules/citySiege.js';
import { damageCityWithFeedback } from '../../../js/cityDamageFeedback.js';
import { HEX_NEIGHBORS, hexDistance } from '../../../rules/hex.js';
import { resolveUnitRankProfile } from '../../../rules/units.js';
import { GRIFFIN_SALVO_BATTERIES, GRIFFIN_SALVO_SHOTS, isGriffinSalvoCenter } from './griffinGateMap.js';
import { playGriffinBattleLine } from './griffinTheatre.js';
import { delay } from './sequence.js';
import { playPetraSalvo, registerPetraSalvoReady } from './griffinPetraSalvoFx.js';
import { retirePetraToCrown } from './petraSuccession.js';

export const PETRA_DIRECT_DAMAGE=88, PETRA_SPLASH_DAMAGE=9;
const SUPPORT_INTERVAL=3;
const alive=u=>u?.hp>0 && u.tile?.unit===u;

// Reserve three effective hits per volley when the live targets can absorb
// them. Prefer distinct targets, but count a shared city pool only once.
export function pickPetraTargets(tiles,effective,rng,damagePool=null,shotCount=GRIFFIN_SALVO_SHOTS) {
    const draw=pool=>pool.splice(rng.int(pool.length),1)[0];
    const candidates=tiles.filter(effective).map(tile=>({tile, pool:damagePool?.(tile)??tile}));
    const shotsByPool=new Map(),result=[];
    const reserve=({tile,pool})=>{
        shotsByPool.set(pool,(shotsByPool.get(pool)||0)+1);
        result.push(tile);
    };
    const towers=candidates.filter(({tile})=>tile._campaignStructure?.hp>0);
    if(towers.length)reserve(draw(towers));
    while(result.length<shotCount) {
        const viable=candidates.filter(({pool})=>{
            const hp=damagePool?pool?.hp:Infinity;
            return (shotsByPool.get(pool)||0)<Math.ceil(hp/PETRA_DIRECT_DAMAGE);
        });
        if(!viable.length)break;
        const untouched=viable.filter(({pool})=>!shotsByPool.has(pool));
        reserve(draw(untouched.length?untouched:viable));
    }
    const rest=tiles.filter(tile=>!result.includes(tile));
    while(result.length<shotCount)result.push(draw(rest.length?rest:tiles.slice()));
    return result;
}

// Centre first: a city spanning several cells takes at most one hit per
// shell, and receives the centre damage if the shell lands directly on it.
export function petraBlastHits(center,splash,poolAt) {
    const hits=[],seen=new Set();
    for(const tile of [center,...splash]) {
        const pool=poolAt(tile);
        if(!pool || seen.has(pool))continue;
        seen.add(pool);
        hits.push({tile,damage:tile===center?PETRA_DIRECT_DAMAGE:PETRA_SPLASH_DAMAGE});
    }
    return hits;
}

// The order still has to target the north bank or river. Once a shell
// lands there, its reach is geometric, including across the waterline.
export function petraSplashTiles(center,tileMap) {
    return HEX_NEIGHBORS.map(([q,r])=>tileMap.get((center.q+q)+','+(center.r+r)))
        .filter(t=>t && isPlayableBoardTile(t));
}

export function createPetraSalvo(state,{api,sequence,fighting,finishAction,round}) {
    const {crown,guard,petra}=state.factions;
    const find=id=>state.tiles.find(t=>t.unit?.id===id)?.unit;
    const adrian=find('adrian'),cato=find('cato'),battery=find('guard-bridge-battery');
    const fieldGuns=GRIFFIN_SALVO_BATTERIES.map(({id})=>find(id));
    let stocked=false,nextSupplyRound=null,announced=false,firing=false,retired=false;
    const available=()=>!retired && fighting() && alive(adrian) && adrian.camp===crown && alive(cato) && cato.camp===petra;
    const firingGuns=()=>available()?[cato,...fieldGuns.filter(gun=>alive(gun)&&gun.camp===petra)]:[];
    const pending=()=>state.objectiveStates.relief==='active';
    const ready=()=>available() && stocked;
    const isSuppressor=unit=>unit===battery && pending() && available();
    const canCommand=()=>!adrian._imprisoned && adrian.morale>0;
    const removeReadySeal=registerPetraSalvoReady({adrian,cato,battery,
        underFire:()=>isSuppressor(battery) && alive(battery),
        visible:()=>ready() && !firing && canCommand()
    });
    function announce() {
        if(announced || state.currentCamp!==crown || !ready())return;
        announced=true;
        sequence.run(async signal=>{
            // Delayed attacks can remove the piece before the impact is drawn.
            const until=(battery._deferImpactFxUntil||0)-performance.now();
            await delay(Math.max(0,until)+250,signal);
            if(ready())await playGriffinBattleLine('petraSalvo',signal);
        });
    }
    function onUnitKilled(unitId) {
        if(!fighting())return;
        if(unitId===cato.id) {
            if(retired)return;
            retired=true;
            stocked=false;nextSupplyRound=null;
            if(pending())api.setObjectiveStatus('relief','failed');
            if(state.cardTargeting?.cardId==='campaign_skill' && state.cardTargeting.unitId===adrian.id) {
                state.cardTargeting=null;
                hideTargetingBanner();
            }
            if(retirePetraToCrown(state)) {
                for(const gun of fieldGuns)if(alive(gun)) {
                    // Preserve the damage already sustained. A half-health
                    // emplaced gun becomes a half-health mobile gun.
                    const fraction=Math.min(1,gun.hp/gun.maxHp);
                    gun.maxHp=resolveUnitRankProfile(gun.type,gun._rank,gun.specializationKey).hp;
                    gun.hp=gun.displayHp=Math.max(1,Math.round(gun.maxHp*fraction));
                    delete gun._campaignCanMove;
                    gun._rankLocked=false;
                }
                state.campBorderEdges=computeCampBorders(state.tiles,state.tileMap);
                state.districtBorderEdges=computeDistrictBorders(state.tiles,state.tileMap);
                recalcAllFlankingMorale();
                logMessage('卡托阵亡。佩特拉余部编入王国军，炮援停止。');
                invalidateBoard();
                updateUI();
            }
            return;
        }
        if(!pending())return;
        // Inspect the actual emplacement, not the last hit or its source:
        // a counterattack, ally or card can finish the same objective.
        if(unitId!==battery.id || alive(battery) || !available())return;
        stocked=true;
        nextSupplyRound=round()+SUPPORT_INTERVAL;
        api.setObjectiveStatus('relief','completed');
        logMessage('东岸炮台已毁。佩特拉炮援已就绪；下一次补给为第 '+nextSupplyRound+' 个王国军回合。');
        // Resolve the rest of the attack first. During a scripted turn the
        // tutorial waits for the player's next turn.
        queueMicrotask(announce);
    }
    function onCrownTurn() {
        if(nextSupplyRound!==null && round()>=nextSupplyRound) {
            // A full reserve still advances the delivery schedule. Spending
            // the round after a delivery never resets the three-round clock.
            nextSupplyRound+=SUPPORT_INTERVAL*(1+Math.floor((round()-nextSupplyRound)/SUPPORT_INTERVAL));
            if(!stocked && available()) {
                stocked=true;
                logMessage('佩特拉炮援已就绪。');
                updateUI();
            }
        }
        announce();
    }

    function reason() {
        if(!available())return '无法呼叫炮援';
        if(state.currentCamp!==crown)return '非己方回合';
        if(firing || state._campaignInputLock || state._campaignSequence)return '行动中';
        if(pending())return '先摧毁东岸炮台';
        if(!ready())return nextSupplyRound===null?'无法呼叫炮援':'第 '+nextSupplyRound+' 个王国军回合补给';
        if(!canCommand())return '阿德里安无法指挥';
        return '';
    }
    function action(unit) {
        if(unit!==adrian || !available())return null;
        const blocked=reason();
        return {kind:'campaignSkill',key:'campaign:petra',buttonId:'boardPetraSalvo',unitId:adrian.id,
            icon:'📯',label:'呼叫炮援',kicker:'佩特拉齐射',theme:'specialization',
            desc:`摧毁东岸炮台后获得炮援，此后每 3 个王国军回合补给一次，最多保留 1 次。向指定区域齐射三轮，每门存活的炮每轮发射一次。落点 ${PETRA_DIRECT_DAMAGE} 点，相邻格 ${PETRA_SPLASH_DAMAGE} 点。可摧毁能量塔，不消耗阿德里安的行动。`,
            canUse:!blocked,reason:blocked,active:!blocked};
    }
    function begin(unitId) {
        if(unitId!==adrian?.id || reason() || state.cardTargeting)return;
        clearselection();
        state.airViewActive=false;
        state.cardTargeting={cardId:'campaign_skill',unitId,handIndex:-1,targeting:'anyTileGlobal',startedAt:performance.now()};
        showTargetingBanner('呼叫炮援 · 选择北岸或河面的轰击中心');
        updateUI();
    }
    function canTarget(tile) {
        return tile!==cato.tile && isGriffinSalvoCenter(tile) && state.tileMap.get(tile.q+','+tile.r)===tile;
    }
    const area=center=>state.tiles.filter(t=>isPlayableBoardTile(t) && canTarget(t) && hexDistance(t,center)<=2);

    function target(tile) {
        if(tile===cato.tile)return null;
        if(tile._campaignStructure?.hp>0)return 'tower';
        if(tile.unit)return tile.unit.camp===guard && tile.unit.hp>0?'unit':null;
        const city=getCityPoolTile(tile,state.tileMap);
        return city?.camp===guard && city.hp>0?'city':null;
    }
    const protectedAt=tile=>campaignProtected(state,tile,tile.unit);
    const poolAt=tile=>{
        const kind=target(tile);
        return kind==='tower'?tile._campaignStructure : kind==='unit'?tile.unit
            : kind==='city'?getCityPoolTile(tile,state.tileMap) : null;
    };
    const splashAt=tile=>petraSplashTiles(tile,state.tileMap);
    function impact(tile,damage) {
        const kind=target(tile);
        if(!kind || !fighting())return;
        if(protectedAt(tile)) {
            presentCampaignWardBlock(state,tile);
            return;
        }
        let resolvedDamage=0;
        if(kind==='tower') {
            // Give siege credit to the Crown commander who directed the shot.
            // The ward closes out only after the entire salvo.
            const loss=withCampaignCombatAction(state,{kind:'petraSalvo'},()=>
                damageCampaignStructure(state,tile,damage,{kind:'area',attacker:adrian,sourceCampKey:crown.id}));
            if(loss>0)resolvedDamage=Math.max(1,Math.round(damage));
        } else if(kind==='unit') {
            const {unit}=tile, damageResult={};
            unit.applyDamage(damage,{source:'ranged',attacker:cato,sourceCampKey:petra.id,effect:'petraSalvo',damageResult});
            resolvedDamage=damageResult.amount;
        } else {
            const city=getCityPoolTile(tile,state.tileMap);
            if(city.hp-damageCityWithFeedback(tile,damage,state)>0)resolvedDamage=Math.max(0,Math.round(damage));
        }
        if(resolvedDamage>0)enqueueResultFloatText({x:tile.x,y:tile.y,amount:resolvedDamage,result:'damage',isCrit:true,timeLeft:850},{gs:state});
        invalidateBoard();
    }
    function cast(tile) {
        if(state.cardTargeting?.cardId!=='campaign_skill' || !canTarget(tile))return;
        const blocked=reason();
        state.cardTargeting=null;
        hideTargetingBanner();
        if(blocked){api.showHint?.(blocked);return;}
        const zone=area(tile);
        firing=true;
        sequence.run(async signal=>{
            let landed=false;
            try {
                await playPetraSalvo({state,firingGuns,signal,
                    pickTargets:(round,shots)=>pickPetraTargets(zone,t=>target(t)&&!protectedAt(t),state.rng,poolAt,shots),
                    splashAt,
                    impact:t=>{
                        landed=true;
                        for(const hit of petraBlastHits(t,splashAt(t),tile=>!protectedAt(tile)&&poolAt(tile)))
                            impact(hit.tile,hit.damage);
                        if(target(t) && protectedAt(t))presentCampaignWardBlock(state,t);
                    }
                });
            } finally {
                firing=false;
                if(!signal.aborted) {
                    if(landed) {
                        stocked=false;
                        logMessage('佩特拉炮兵完成三轮齐射。');
                        finishAction();
                    }
                    updateUI();
                }
            }
        });
    }

    return {action,begin,cast,canTarget,area,onCrownTurn,isSuppressor,onUnitKilled,dispose:removeReadySeal};
}
