export const GRIFFIN_ROUTE_VARIABLE = 'iris14Route';
export const GRIFFIN_VARO_HP = 520;
export const GRIFFIN_PERSONAL_SHIELD = 240;
export const GRIFFIN_RECOVERY = 45;
export const GRIFFIN_SPEED_ROUND = 15;
export const GRIFFIN_REQUIRED = Object.freeze({adrian:'阿德里安',marcus:'马库斯'});

function axialDistance(a,b) {
    const q=a.q-b.q,r=a.r-b.r;
    return Math.max(Math.abs(q),Math.abs(r),Math.abs(q+r));
}

/** One river foundation plus two distinct, separated land sectors. */
export function chooseGriffinTowerSites(sites,crownPositions,rng,previous=[]) {
    const available=sites.filter(site=>site?.id && Number.isFinite(site.q) && Number.isFinite(site.r));
    const land=available.filter(site=>site.sector!=='river'), river=available.filter(site=>site.sector==='river');
    const candidates=[];
    const previousKey=[...previous].sort().join('|');
    const pressure=new Map(available.map(site=>[site,crownPositions.reduce((sum,unit)=>{
        const distance=axialDistance(site,unit);
        return sum+(distance<=2?1:distance===3?.45:0);
    },0)]));
    for(let l=0;l<land.length;l++) for(let r=l+1;r<land.length;r++) {
        const a=land[l],b=land[r];
        if(a.sector===b.sector || axialDistance(a,b)<3)continue;
        for(const c of river) {
            if(axialDistance(a,c)<3 || axialDistance(b,c)<3)continue;
            const set=[a,b,c],key=set.map(site=>site.id).sort().join('|');
            const weight=1/(1+.8*set.reduce((total,site)=>total+pressure.get(site),0));
            candidates.push({set,key,weight});
        }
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

/** Only real Crown turn boundaries advance the tower clock. */
export function createGriffinClock(towers) {
    const view = { phase:1, closed:true, round:1, reopenRound:null, lastEnded:0 };
    function reset(tower) { tower.hp = tower.maxHp; }
    for (const tower of towers) reset(tower);
    function reclosureDue(reprisal=false) {
        return !view.closed && (reprisal || (view.reopenRound!==null && view.lastEnded+1>=view.reopenRound));
    }
    function beginRound({canReclose=true,reprisal=false}={}) {
        view.round = view.lastEnded + 1;
        if (reclosureDue(reprisal)) {
            view.closed = canReclose;
            view.reopenRound = null;
        }
        if (view.closed) for (const tower of towers) reset(tower);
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
        view.reopenRound = view.round + 3;
        return { first, round:view.round, reopenRound:view.reopenRound };
    }
    function leaveUnpowered() {
        view.phase=2;
        view.closed=false;
        view.reopenRound=null;
    }
    return { view, reclosureDue, beginRound, endRound, damage, finishAction, leaveUnpowered };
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

export function canAdvanceGriffin({bossDefeated,outwork,barracks,crown}) {
    return !!(bossDefeated && crown && outwork?.camp===crown && barracks?.camp===crown);
}
