export const GRIFFIN_ROUTE_VARIABLE = 'iris14Route';
export const GRIFFIN_TOWER_COUNT = 2;
export const GRIFFIN_VARO_PHASE_HP = Object.freeze([280, 280]);
export const GRIFFIN_PERSONAL_WARD_HP = Object.freeze([200, 300]);

export function createGriffinVaroWard() {
    const view={active:false,maxHp:0,hp:0};
    return {
        view,
        open(life) {
            view.active=true;
            view.maxHp=GRIFFIN_PERSONAL_WARD_HP[life === 2 ? 1 : 0];
            view.hp=view.maxHp;
        },
        close() { view.hp=0;view.active=false; },
        absorb(damage) {
            const before=view.hp;
            const absorbed=Number.isFinite(damage) ? Math.min(before,Math.max(0,Math.round(damage))) : 0;
            view.hp-=absorbed;
            return {before,after:view.hp,absorbed};
        }
    };
}
export const GRIFFIN_SPEED_ROUND = 15;
export const GRIFFIN_REQUIRED = Object.freeze({adrian:'阿德里安',marcus:'马库斯'});

function axialDistance(a,b) {
    const q=a.q-b.q,r=a.r-b.r;
    return Math.max(Math.abs(q),Math.abs(r),Math.abs(q+r));
}

export function griffinTowerMatchesPhase(site,outerCaptured,guard) {
    return outerCaptured ? site.phase!=='outer' && site.tile?.camp===guard : site.phase!=='inner';
}

/** One approach foundation and one separated frontage foundation. The array stays approach first. */
export function chooseGriffinTowerSites(sites,crownPositions,rng,previous=[]) {
    const available=sites.filter(site=>site?.id && Number.isFinite(site.q) && Number.isFinite(site.r));
    const approach=available.filter(site=>site.sector!=='river'), frontage=available.filter(site=>site.sector==='river');
    const candidates=[];
    const previousKey=[...previous].sort().join('|');
    const pressure=new Map(available.map(site=>[site,crownPositions.reduce((sum,unit)=>{
        const distance=axialDistance(site,unit);
        return sum+(distance<=2?1:distance===3?.45:0);
    },0)]));
    for(const shore of approach) for(const riverbed of frontage) {
        if(axialDistance(shore,riverbed)<3)continue;
        const set=[shore,riverbed],key=set.map(site=>site.id).sort().join('|');
        const weight=1/(1+.8*(pressure.get(shore)+pressure.get(riverbed)));
        candidates.push({set,key,weight});
    }
    if(!candidates.length)return null;
    const different=candidates.filter(candidate=>candidate.key!==previousKey);
    const choices=different.length?different:candidates;
    let ticket=rng.next()*choices.reduce((total,candidate)=>total+candidate.weight,0);
    for(const candidate of choices) {
        ticket-=candidate.weight;
        if(ticket<0)return candidate.set;
    }
    return choices.at(-1).set;
}

/** Crown counts the rounds; only Guard entry can build or repair towers. */
export function createGriffinClock(towers) {
    const view = { phase:1, closed:true, round:1, reopenRound:null, lastEnded:0 };
    let guardRound=0;
    function reset(tower) { tower.hp = tower.maxHp; }
    for (const tower of towers) reset(tower);
    // The second full Crown turn and the following Petra turn are open.
    // Its Guard entry is a separate clock edge, never the next Crown entry.
    function reclosureDue() {
        return !view.closed && view.reopenRound===view.round && view.lastEnded===view.round;
    }
    function rebuild(canReclose) {
        view.closed=canReclose;
        view.reopenRound=null;
        if (view.closed) for (const tower of towers) reset(tower);
    }
    function beginGuard({canReclose=true,reprisal=false,displaced=false}={}) {
        if(view.lastEnded!==view.round || guardRound===view.round)return false;
        guardRound=view.round;
        if(displaced || (!view.closed && (reprisal || reclosureDue()))) {
            rebuild(canReclose);
            return view.closed;
        }
        if(view.closed)for(const tower of towers)reset(tower);
        return false;
    }
    function beginRound() {
        view.round=view.lastEnded+1;
        return view;
    }
    function endRound() { view.lastEnded = Math.max(view.lastEnded, view.round); }
    function damage(tower,amount) {
        if (!view.closed || view.lastEnded>=view.round || !towers.includes(tower)
            || tower.hp<=0 || !Number.isFinite(amount) || amount<=0) return 0;
        const hit = Math.min(tower.hp, Math.max(1, Math.round(amount)));
        tower.hp -= hit;
        return hit;
    }
    // Area attacks keep the current ward throughout the same action.
    function finishAction() {
        if (!view.closed || view.lastEnded>=view.round || !towers.length
            || towers.some(tower=>tower.hp>0)) return null;
        const first = view.phase===1;
        view.phase = 2;
        view.closed = false;
        view.reopenRound = view.round + 2;
        return { first, round:view.round, reopenRound:view.reopenRound };
    }
    function leaveUnpowered() {
        view.phase=2;
        view.closed=false;
        view.reopenRound=null;
    }
    return { view, reclosureDue, beginRound, beginGuard, endRound, damage, finishAction, leaveUnpowered };
}

export function griffinStars(victory,{lastEnded=0,round=1,supplyLost=false}={}) {
    if (!victory) return 0;
    return 1 + Number(round<=GRIFFIN_SPEED_ROUND && lastEnded<GRIFFIN_SPEED_ROUND) + Number(!supplyLost);
}

export function isGriffinRoute(value) {
    return value==='north' || value==='south';
}

/** First completed branch is canon. Replay may show a new choice, not replace it. */
export function persistedGriffinRoute(previous, selected) {
    return isGriffinRoute(previous) ? previous : isGriffinRoute(selected) ? selected : null;
}

export function canAdvanceGriffin({bossDefeated,outwork,crown}) {
    return !!(bossDefeated && crown && outwork?.camp===crown);
}
