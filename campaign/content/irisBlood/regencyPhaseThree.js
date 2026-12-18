import { HEX_NEIGHBORS, hexDistance } from '../../../rules/hex.js';

const REGENT_MAJOR_BURST_POWER = 85;
export const REGENT_RUPTURE_RADIUS = 6;
const REGENT_RUPTURE_EDGE_MULTIPLIER = 0.55;
export const REGENT_PILLAR_BURST_POWER = 36;
export const REGENT_PHASE3_HP_CAP = 1 / 3;
export const REGENT_THRESHOLDS = [2, 1];

export function resolveRegentBurstDamage(boss, defender, attackPower) {
    // It is a ground spell, not a field gun's normal shot. Resolve a fixed
    // power using the ordinary defence/morale/terrain stack, with no weapon
    // match-up, attack procs, random critical hits or health-based scaling.
    const spell={type:'regentGroundRupture',camp:boss.camp};
    const result=defender._resolveDamage(spell,defender,1,0,false,false,false,0,0,true,0,0,{
        attackPower,ignoreCounterRelation:true,ignoreCommanderOffense:true,ignoreCrossDomain:true,floatOverride:1
    });
    return Math.max(1,Math.round(result.dmg));
}

export function nextRegentThreshold(oldHp, newHp, maxHp, spent) {
    // Use the first crossed divider; the combat engine locks life as soon
    // as this notification fires, even if the originating action has more hits.
    return REGENT_THRESHOLDS.find(part => {
        const boundary = Math.floor(maxHp * part / 3);
        return !spent.has(part) && oldHp > boundary && newHp <= boundary;
    });
}

const hasLeader = unit => !!(unit && (unit.isCommanderUnit || unit.commander
    || unit.storyCommander || unit.commanderName || unit._campaignNameplate));
const isHomeGuard = (unit,crown) => unit?.camp === crown && unit.hp>0 && !hasLeader(unit)
    && !unit._constructionScaffold && !unit._engineerScaffold;

export function pickRegentRaidSite(state, boss, avoided = new Set()) {
    const crown = state.factions.crown;
    const crownUnits = state.tiles.filter(t=>t.unit?.camp===crown && t.unit.hp>0);
    const options = state.tiles.filter(t=>t.isCity && t.camp===crown && t!==boss.tile && !avoided.has(t)
        && (!t.unit || isHomeGuard(t.unit,crown)));
    if (!options.length) return null;
    // A rear city with few nearby defenders is more likely, but never the
    // only roll. Cities hosting a general or involved in combat are ineligible.
    let total = 0;
    const weight = options.map(tile => {
        const friends = crownUnits.filter(t=>hexDistance(t,tile)<=2).length;
        const west = Math.max(0, 5 - Math.floor((tile.q + 9) / 3));
        const score = Math.max(1, 8-friends*2) + west + (tile.unit ? 0 : 2);
        total += score;
        return total;
    });
    const roll = state.rng.int(total);
    return options[weight.findIndex(end=>roll<end)];
}

export function regentRuptureTiles(state, site) {
    return state.tiles.filter(tile=>hexDistance(site,tile)<=REGENT_RUPTURE_RADIUS);
}

export function regentRupturePower(distance) {
    const progress=Math.min(REGENT_RUPTURE_RADIUS,Math.max(0,distance))/REGENT_RUPTURE_RADIUS;
    return REGENT_MAJOR_BURST_POWER*(1-(1-REGENT_RUPTURE_EDGE_MULTIPLIER)*progress);
}

export function regentPillarBurstTiles(state, targets) {
    const spread = new Set();
    for (const {tile} of targets) {
        if(!tile)continue;
        spread.add(tile);
        for(const [dq,dr] of HEX_NEIGHBORS) {
            const neighbor=state.tileMap.get((tile.q+dq)+','+(tile.r+dr));
            if(neighbor)spread.add(neighbor);
        }
    }
    return [...spread];
}
