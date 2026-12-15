import { invalidateBoard } from '../../../js/config.js';
import { presentCombatDodge } from '../../../js/dodgePresentation.js';
import { on } from '../../../js/eventBus.js';
import { enqueueFloatText } from '../../../js/floatTexts.js';
import { clearselection, hideTargetingBanner, logMessage, showTargetingBanner, updateUI } from '../../../js/state.js';
import { isPlayableBoardTile } from '../../../rules/boardLayout.js';
import { campaignProtected, damageCampaignStructure, withCampaignCombatAction } from '../../../rules/campaignCombat.js';
import { damageCityPool, getCityPoolTile } from '../../../rules/citySiege.js';
import { hexDistance } from '../../../rules/hex.js';
import { isGriffinSalvoCenter } from './griffinGateMap.js';
import { playGriffinBattleLine } from './griffinTheatre.js';
import { canDeployPetraGuns, playPetraSalvo, registerPetraSalvoReady } from './griffinPetraSalvoFx.js';

const THRESHOLD=450, HIT=80;
const alive=u=>u?.hp>0 && u.tile?.unit===u;

// Roll again at the start of each volley, after the previous four impacts.
// Reserve one of the two aimed shots for a live tower when in range.
export function pickPetraTargets(tiles,effective,rng) {
    const draw=pool=>pool.splice(rng.int(pool.length),1)[0];
    const targets=tiles.filter(effective), result=[];
    if(targets.length) {
        const towers=targets.filter(tile=>tile._campaignStructure?.hp>0);
        let first;
        if(towers.length) {
            first=draw(towers);
            targets.splice(targets.indexOf(first),1);
        } else first=draw(targets);
        result.push(first,targets.length?draw(targets):first);
    }
    const rest=tiles.filter(tile=>!result.includes(tile));
    while(result.length<4)result.push(draw(rest.length?rest:tiles.slice()));
    const ordered=[];
    while(result.length)ordered.push(draw(result));
    return ordered;
}

export function createPetraSalvo(state,{api,sequence,fighting,finishAction}) {
    const {crown,guard,petra}=state.factions;
    const find=id=>state.tiles.find(t=>t.unit?.id===id)?.unit;
    const adrian=find('adrian'),cato=find('cato');
    let charge=0,announced=false,introduced=false,firing=false;
    const available=()=>fighting() && alive(adrian) && adrian.camp===crown && alive(cato) && cato.camp===petra;
    const ready=()=>available() && charge===THRESHOLD;
    const canCommand=()=>!adrian._imprisoned && adrian.morale>0;
    const removeReadySeal=registerPetraSalvoReady({adrian,cato,
        visible:()=>ready() && !firing && canCommand() && canDeployPetraGuns(state)
    });
    function announce() {
        if(announced || state.currentCamp!==crown || !ready())return;
        announced=true;
        if(introduced) {
            api.showHint?.('佩特拉炮援已就绪。');
            return;
        }
        introduced=true;
        sequence.run(signal=>ready()?playGriffinBattleLine('petraSalvo',signal):undefined);
    }
    const off=on('match:unitHpChanged',({unit,oldHp,newHp,sourceUnit,sourceCampKey})=>{
        if(unit?.camp!==crown || !(oldHp>newHp) || charge===THRESHOLD || !available())return;
        if(sourceUnit ? sourceUnit.camp!==guard : sourceCampKey!==guard.id)return;
        charge=Math.min(THRESHOLD,charge+oldHp-Math.max(0,newHp));
        // Finish resolving a counterattack first. During an AI turn, wait
        // for the next Crown turn so the player can act on the tutorial.
        if(charge===THRESHOLD)queueMicrotask(announce);
    });

    function reason() {
        if(!available())return '无法呼叫炮援';
        if(state.currentCamp!==crown)return '非己方回合';
        if(firing || state._campaignInputLock || state._campaignSequence)return '行动中';
        if(charge<THRESHOLD)return '王军战损 '+charge+'/'+THRESHOLD;
        if(!canCommand())return '阿德里安无法指挥';
        if(!canDeployPetraGuns(state))return '南岸炮位被占';
        return '';
    }
    function action(unit) {
        if(unit!==adrian || !available())return null;
        const blocked=reason();
        return {kind:'campaignSkill',key:'campaign:petra',buttonId:'boardPetraSalvo',unitId:adrian.id,
            icon:'📯',label:'呼叫炮援',kicker:'佩特拉齐射',theme:'specialization',
            desc:'王军每损失 450 点生命，可请卡托向指定区域齐射三轮。每轮四发，每发对落点造成 80 点伤害。可摧毁能量塔，不消耗阿德里安的行动。',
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
        return isGriffinSalvoCenter(tile) && state.tileMap.get(tile.q+','+tile.r)===tile;
    }
    const area=center=>state.tiles.filter(t=>isPlayableBoardTile(t) && isGriffinSalvoCenter(t) && hexDistance(t,center)<=2);

    function target(tile) {
        if(tile._campaignStructure?.hp>0)return 'tower';
        if(tile.unit)return tile.unit.camp===guard && tile.unit.hp>0?'unit':null;
        const city=getCityPoolTile(tile,state.tileMap);
        return city?.camp===guard && city.hp>0?'city':null;
    }
    const protectedAt=tile=>campaignProtected(state,tile,tile.unit);
    function impact(tile) {
        const kind=target(tile);
        if(!kind || !fighting())return;
        if(protectedAt(tile)) {
            presentCombatDodge(state,tile,0,tile.unit?.id,true);
            return;
        }
        let loss;
        if(kind==='tower') {
            // This is a Crown command. The south-bank props never receive
            // attack authority. The ward closes out only after all 12 shots.
            loss=withCampaignCombatAction(state,{kind:'petraSalvo'},()=>
                damageCampaignStructure(state,tile,HIT,{kind:'area',attacker:adrian,sourceCampKey:crown.id}));
        } else if(kind==='unit') {
            const {unit}=tile, before=unit.hp;
            unit.applyDamage(HIT,{source:'ranged',attacker:cato,sourceCampKey:petra.id,effect:'petraSalvo'});
            loss=before-unit.hp;
        } else {
            const city=getCityPoolTile(tile,state.tileMap);
            loss=city.hp-damageCityPool(tile,HIT,state.tileMap);
        }
        if(loss>0)enqueueFloatText({x:tile.x,y:tile.y,value:loss,timeLeft:850},{gs:state});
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
                const completed=await playPetraSalvo({state,cato,signal,
                    pickTargets:()=>pickPetraTargets(zone,t=>target(t)&&!protectedAt(t),state.rng),
                    impact:t=>{landed=true;impact(t);}
                });
                if(!completed && !signal.aborted && !landed)api.showHint?.('南岸炮位被占，已保留炮援。');
            } finally {
                firing=false;
                if(!signal.aborted) {
                    if(landed) {
                        charge=0;
                        announced=false;
                        logMessage('佩特拉炮兵完成三轮齐射。');
                        finishAction();
                    }
                    updateUI();
                }
            }
        });
    }

    function dispose() { off(); removeReadySeal(); }
    return {action,begin,cast,canTarget,area,announce,get charge(){return charge;},dispose};
}
