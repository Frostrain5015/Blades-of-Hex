import { on } from '../../../js/eventBus.js';
import { registerFxLayer } from '../../../js/fxRegistry.js';
import { settings } from '../../../js/settingsRuntime.js';
import { drawUnitTargetPreview } from '../../../js/targetingPreviewRenderer.js';
import { getUnitVisualPos, UNIT_HUD_OUTER_RADIUS } from '../../../js/unitRenderer.js';
import { createRoyalWatcherRules } from './royalWatcherRules.js';
import { createWatcherLight } from './royalWatcherFx.js';

const watchColor='#f89775';

export function enableRoyalWatcher(state,adrian,enabled,options) {
    const watcher=createRoyalWatcherRules(state,adrian,enabled,options);
    state._royalWatcher=watcher;
    const releases=['match:unitMoved','match:unitHpChanged','match:unitKilled','match:diplomacyChanged',
        'match:combatResolved','turn:started','turn:ended'].map(event=>on(event,watcher.currentTarget));
    if(watcher.stance) releases.push(on('match:combatStarted',({attackerId,attacker})=>{
        if(attacker===adrian || attackerId===adrian.id)watcher.noteAttack();
    }));
    // Stance changes Titus's action rules, not whether his live mark projects light.
    const light=createWatcherLight();
    releases.push(registerFxLayer('badgeLight',(c,now)=>{
        light.drawPath(c,now,adrian,watcher.currentTarget(),settings.reducedMotion);
        light.drawContacts(c,now);
    },182));
    releases.push(registerFxLayer('aboveUnits',(c,now)=>{
        if(state.selectedUnit!==adrian || !watcher.canAim()) return;
        const time=settings.reducedMotion ? 0 : now/1000;
        for(const tile of state.tiles) {
            if(!watcher.canMark(tile.unit)) continue;
            drawUnitTargetPreview(c,{
                center:getUnitVisualPos(tile.unit), size:UNIT_HUD_OUTER_RADIUS*1.72,
                kind:'attack', active:tile===state.hoveredTile, color:watcher.stance?'#d2ad76':watchColor,
                time, phase:tile.q*.43+tile.r*.29
            });
        }
    },182));
    return {
        watcher,
        dispose() {
            watcher.dispose();
            releases.forEach(fn=>fn());
            if(state._royalWatcher===watcher) delete state._royalWatcher;
        }
    };
}
