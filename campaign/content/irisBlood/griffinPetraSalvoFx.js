import { Unit } from '../../../js/Unit.js';
import { playSound } from '../../../js/audio.js';
import { getBoardCamera } from '../../../js/boardCamera.js';
import { ctx as boardCtx } from '../../../js/canvasRuntime.js';
import {
    heavyCannonShells, HEAVY_CANNON_IMPACT_MS, spawnHeavyCannonShell,
    spawnGoldParticles, spawnRecruitEffect
} from '../../../js/effects.js';
import { drawBattlefieldFlags } from '../../../js/flagRenderer.js';
import { registerFxLayer } from '../../../js/fxRegistry.js';
import { settings } from '../../../js/settingsRuntime.js';
import { drawUnit, drawUnitFlagFinial } from '../../../js/unitRenderer.js';
import { HEX_NEIGHBORS } from '../../../rules/hex.js';
import { canUnitOccupyTile } from '../../../rules/movement.js';
import { GRIFFIN_SALVO_BATTERIES } from './griffinGateMap.js';
import { animate, delay } from './sequence.js';

// Keep all three sites if possible. Two blocked batteries can share a single
// fallback cell, so assigning the first empty neighbour greedily isn't safe.
function batterySites(state) {
    const choices=GRIFFIN_SALVO_BATTERIES.map(({q,r})=>{
        const open=([[0,0],...HEX_NEIGHBORS]).map(([dq,dr])=>state.tileMap.get((q+dq)+','+(r+dr)));
        const available=t=>t && t.r>=5 && t.camp===state.factions.petra && !t.unit && !t.installation
            && !t._minePlanted && canUnitOccupyTile('archer',t,state);
        return available(open[0]) ? [open[0]] : open.slice(1).filter(available);
    });
    const assign=sites=>{
        if(sites.length===choices.length) return sites;
        for(const tile of choices[sites.length]) {
            if(sites.includes(tile)) continue;
            const result=assign([...sites,tile]);
            if(result) return result;
        }
        return null;
    };
    return assign([]);
}

export function canDeployPetraGuns(state) {
    return !!batterySites(state);
}

// Unit writes to tile.unit. Give the native field-gun renderer detached tiles:
// no participant, action, snapshot, casualty or deployment slot is created.
function fieldGun(tile,index) {
    const gun=new Unit('archer',tile.camp,{...tile},false,'petra-salvo-'+index);
    gun._rank=2;
    gun._setRestoredSpecialization('fieldGun');
    gun.hp=gun.displayHp=gun.maxHp;
    return gun;
}

function fire(sources,targets,signal,quiet) {
    // One shared clock lets the historical cannon pipeline mix the four
    // charge / muzzle / impact sounds once, including shells on empty ground.
    const startedAt=performance.now()-(quiet ? 900 : 0);
    return new Promise(resolve=>{
        let pending=sources.length;
        function landed() {
            if(--pending===0) finish();
        }
        function finish() {
            clearTimeout(timer);
            signal?.removeEventListener('abort',finish);
            for(let i=heavyCannonShells.length-1;i>=0;i--) {
                if(heavyCannonShells[i].onImpact===landed) heavyCannonShells.splice(i,1);
            }
            resolve();
        }
        // A suspended render loop must not strand the campaign input lock.
        const timer=setTimeout(finish,startedAt+HEAVY_CANNON_IMPACT_MS-performance.now()+300);
        signal?.addEventListener('abort',finish,{once:true});
        sources.forEach(({x,y},i)=>spawnHeavyCannonShell(x,y,targets[i].x,targets[i].y,
            false,landed,{startedAt,areaImpact:false,still:quiet}));
    });
}

export async function playPetraSalvo({state,cato,signal,pickTargets,impact}) {
    const sites=batterySites(state);
    if(!sites || signal?.aborted) return false;
    const guns=sites.map(fieldGun);
    const sources=[cato.tile,...sites];
    const formation={...state,tiles:guns.map(g=>g.tile)};
    const quiet=settings.reducedMotion || !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    const camera=getBoardCamera(state);
    const origin=camera && camera.view.zoom>camera.home.zoom+0.01 ? {...camera.view} : null;
    const pan=(from,to,ms)=>quiet ? camera.pan(from,to,1) : animate(ms,t=>camera.pan(from,to,t/ms),signal);
    let opacity=0;
    const remove=registerFxLayer('underUnits',(ctx,now)=>{
        if(ctx!==boardCtx || !opacity) return;
        ctx.save();
        ctx.globalAlpha*=opacity;
        for(const gun of guns) drawUnit(gun,state);
        drawBattlefieldFlags(ctx,formation,now);
        for(const gun of guns) drawUnitFlagFinial(gun,state);
        ctx.restore();
    },190);
    function reveal(entering) {
        for(const {x,y} of sites) {
            if(entering) spawnRecruitEffect(x,y);
            else spawnGoldParticles(x,y,'#ffe090');
        }
        const ms=quiet ? 90 : 280;
        return animate(ms,t=>{ opacity=entering ? t/ms : 1-t/ms; },signal);
    }
    try {
        if(origin) await pan(origin,camera.home,330);
        if(signal?.aborted) return false;
        playSound('spawn');
        await reveal(true);
        for(let round=0;round<3;round++) {
            if(signal?.aborted) return false;
            const targets=pickTargets(round);
            await fire(sources,targets,signal,quiet);
            if(signal?.aborted) return false;
            targets.forEach((tile,i)=>impact(tile,round,i));
            await delay(quiet ? 80 : round===2 ? 370 : 145,signal);
        }
        if(signal?.aborted) return false;
        await reveal(false);
        if(origin) await pan(camera.home,origin,295);
        return !signal?.aborted;
    } finally {
        remove();
        if(origin) camera.pan(origin,origin,1);
    }
}
