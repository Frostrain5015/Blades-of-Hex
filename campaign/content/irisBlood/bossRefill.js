import { animate } from './sequence.js';

export const BOSS_REFILL_MS = 1350;
export const BOSS_REFILL_REDUCED_MS = 550;

export function bossRefillProgress(t) {
    const p=Math.max(0,Math.min(1,t));
    return p*p*(3-2*p);
}

// Stage transitions restore combat HP silently, while both gauges follow
// the same presentation value. The caller keeps combat locked until done.
export async function refillCampaignBoss(boss,{signal,reduced=false,onFrame}={}) {
    if(signal?.aborted)return;
    const from=Math.max(0,Math.min(boss.displayHp,boss.maxHp));
    const to=boss.maxHp;
    const duration=reduced?BOSS_REFILL_REDUCED_MS:BOSS_REFILL_MS;
    boss._campaignRefilling=true;
    boss.hp=to;
    try {
        await animate(duration,elapsed=>{
            boss.displayHp=from+(to-from)*bossRefillProgress(elapsed/duration);
            onFrame();
        },signal);
    } finally {
        delete boss._campaignRefilling;
    }
}
