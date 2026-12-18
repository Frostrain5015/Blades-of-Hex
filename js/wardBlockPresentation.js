import { enqueueFloatText } from './floatTexts.js';

// Infinite group wards don't have a consumable shield balance. Report an
// explicit block, never a numeric shield delta or a positional dodge.
export function presentCampaignWardBlock(state, tile, delayMs = 0, {air=false}={}) {
    if (tile && state) {
        state._campaignCombat?.presentWardBlock?.(tile,{air,delayMs});
        const { q, r, x, y } = tile;
        enqueueFloatText({ kind: 'shield', q, r, x, y, value: 0, text: '格挡',
            timeLeft: 950, delayMs, wardBlock: true, shieldImpact: true }, { gs: state, stagger: false });
    }
    return { dmg: 0, isCrit: false, floatMult: 1, wardBlocked: true };
}
