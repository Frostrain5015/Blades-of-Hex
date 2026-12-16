import { HEX_SIZE } from '../../../js/config.js';
import { on } from '../../../js/eventBus.js';
import { registerFxLayer } from '../../../js/fxRegistry.js';
import { settings } from '../../../js/settingsRuntime.js';
import { drawUnitTargetPreview } from '../../../js/targetingPreviewRenderer.js';
import { getUnitVisualPos, UNIT_HUD_OUTER_RADIUS } from '../../../js/unitRenderer.js';
import { createRoyalWatcherRules } from './royalWatcherRules.js';

const red='#ff4e58';
const beamAnchor=unit=>{
    const {x,y}=getUnitVisualPos(unit);
    return {x,y:y-HEX_SIZE*.24};
};

export function enableRoyalWatcher(state,adrian,enabled) {
    const watcher=createRoyalWatcherRules(state,adrian,enabled);
    state._royalWatcher=watcher;
    const releases=['match:unitMoved','match:unitHpChanged','match:unitKilled','match:diplomacyChanged',
        'match:combatResolved','turn:started','turn:ended'].map(event=>on(event,watcher.currentTarget));
    releases.push(registerFxLayer('aboveUnits',(c,now)=>{
        const target=watcher.currentTarget();
        if(target) {
            const start=beamAnchor(adrian), end=beamAnchor(target);
            c.save();
            c.lineCap='round';
            c.beginPath();c.moveTo(start.x,start.y);c.lineTo(end.x,end.y);
            c.strokeStyle='#ff3045';c.lineWidth=5;c.globalAlpha=.30;c.stroke();
            c.strokeStyle='#ff8e94';c.lineWidth=1.45;c.globalAlpha=.96;c.stroke();
            c.restore();
        }
        if(state.selectedUnit!==adrian || !watcher.canAim()) return;
        const time=settings.reducedMotion ? 0 : now/1000;
        for(const tile of state.tiles) {
            if(!watcher.canMark(tile.unit)) continue;
            drawUnitTargetPreview(c,{
                center:getUnitVisualPos(tile.unit), size:UNIT_HUD_OUTER_RADIUS*1.72,
                kind:'attack', active:tile===state.hoveredTile, color:red,
                time, phase:tile.q*.43+tile.r*.29
            });
        }
    },182));
    return {
        watcher,
        dispose() {
            watcher.clear();
            releases.forEach(fn=>fn());
            if(state._royalWatcher===watcher) delete state._royalWatcher;
        }
    };
}
