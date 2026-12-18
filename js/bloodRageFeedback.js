import { getBloodRageAttackBonus, getBloodRageDefenseBonus } from '../rules/bloodRage.js';
import { areCommanderMechanicsSuppressed } from '../rules/movement.js';
import { enqueueResultFloatText, FLOAT_TEXT_GAP_MS } from './floatTexts.js';

export function readBloodRageHpChanges(unit,oldHp) {
    if (unit?.commander!=='berserker' || !unit.tile || unit.hp<=0 || oldHp===unit.hp
        || areCommanderMechanicsSuppressed(unit)) return;
    const {x,y,q,r}=unit.tile;
    const changes=[
        ['attack',getBloodRageAttackBonus(unit,oldHp),getBloodRageAttackBonus(unit)],
        ['defense',getBloodRageDefenseBonus(unit,oldHp),getBloodRageDefenseBonus(unit)]
    ].filter(([,before,after])=>before!==after);
    return changes.length ? {x,y,q,r,changes} : null;
}

export function presentBloodRageChanges(state,packet,{delayMs=0,defer,afterHeal=false,broadcast}={}) {
    if (!packet) return;
    const {x,y,q,r,changes}=packet;
    const queuedAt=performance.now();
    const publish=(extraDelay=0)=>{
        for (const [index,[stat,before,after]] of changes.entries()) {
            // Damage producers may enqueue their HP number after applyDamage. Do
            // not reserve the tile's earlier impact slot ahead of that number.
            const lead=FLOAT_TEXT_GAP_MS*(index+1);
            enqueueResultFloatText({result:after>before?'statIncreased':'statReduced',stat,
                x,y,q,r,before,after,afterImpactMs:lead,
                delayMs:Math.max(0,queuedAt+delayMs+extraDelay+lead-performance.now())
            },{gs:state,stagger:afterHeal,broadcast});
        }
    };
    if (defer) defer(publish);
    else publish();
}

export function presentBloodRageHpChange(state,unit,oldHp,options) {
    if (state) presentBloodRageChanges(state,readBloodRageHpChanges(unit,oldHp),options);
}
