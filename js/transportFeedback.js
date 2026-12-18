import { getTransportBaseDefense, isEmbarkableLandUnit } from '../rules/movement.js';
import { isLandTravelTile } from '../rules/surfaces.js';
import { getCommanderAuraDefenseBonus, getCommanderDefenseBonus } from './commanderInterface.js';
import { enqueueResultFloatText } from './floatTexts.js';

// Compare the transport-sensitive defense contribution at the same hex.
// Terrain, nearby enemies and weather aren't transport results.
function transportSensitiveDefense(unit,state) {
    const base=getTransportBaseDefense(unit,state)
        ?? ((unit.config.defense || 0)+(unit._rankPanelDefenseBonus || 0));
    return base+getCommanderDefenseBonus(unit)+getCommanderAuraDefenseBonus(unit);
}

// Runtime movement only. A preset or loaded transport has no new result.
export function applyMovedTransportState(unit,state,delayMs=0,departureTile=unit?.tile) {
    if (!unit?.tile || !isEmbarkableLandUnit(unit)) return false;
    const next=!isLandTravelTile(unit.tile);
    const entered=next && !unit.isEmbarked;
    if(!entered) {
        unit.isEmbarked=next;
        return false;
    }
    const attackBefore=unit.getEffectiveAttack(), defenseBefore=transportSensitiveDefense(unit,state);
    const rangeBefore=unit.getEffectiveRange({state,tile:departureTile});
    unit.isEmbarked=true;
    const {x,y,q,r}=unit.tile;
    const entry={ result:'statReduced',x,y,q,r,delayMs };
    enqueueResultFloatText({...entry,stat:'attack',before:attackBefore,after:unit.getEffectiveAttack()},{gs:state});
    enqueueResultFloatText({...entry,stat:'defense',before:defenseBefore,after:transportSensitiveDefense(unit,state)},{gs:state});
    enqueueResultFloatText({...entry,stat:'range',before:rangeBefore,after:unit.getEffectiveRange({state}),
        subjectUnitId:unit.id},{gs:state});
    return true;
}
