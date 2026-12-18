import { campToKey } from './camps.js';
import { getRoundIndex } from './turns.js';

const roundOf = state => state ? (getRoundIndex(state) || 0) : 0;
export const nextFortificationRound = state => roundOf(state) + 1;
export const isFieldFortificationOperational = fortification => !Number.isFinite(fortification?.operationalFromRound);
export const isDefenseBuildingOperational = unit => !Number.isFinite(unit?._fortificationReadyRound)
    && !unit?._engineerScaffold && !unit?._constructionScaffold;
export const isAirfieldOperational = installation => installation?.type === 'airfield'
    && installation.status === 'ready' && !Number.isFinite(installation.operationalFromRound);

export function installFieldFortification(tile, type, camp, state) {
    tile.fortification = type;
    tile.fieldFortification = { type, campKey: campToKey(camp), ownerKnown: true,
        operationalFromRound: nextFortificationRound(state) };
    return tile.fieldFortification;
}

export function setDefenseBuildingBuilt(unit, state) {
    unit._isImmobile = true;
    unit.remainingMP = unit.displaySpeed = 0;
    unit.canAct = false;
    unit._fortificationReadyRound = nextFortificationRound(state);
    return unit;
}

function legacyReadyRound(state, camp, explicitRound, remainingTurns) {
    if (Number.isFinite(explicitRound)) return explicitRound;
    const order = state.turnOrder || [];
    const ownerIndex = order.indexOf(campToKey(camp)), currentIndex = order.indexOf(campToKey(state.currentCamp));
    const ownerStillAhead = ownerIndex >= 0 && currentIndex >= 0 && ownerIndex > currentIndex;
    return roundOf(state) + Math.max(0,(Number(remainingTurns)||1) - 1) + (ownerStillAhead ? 0 : 1);
}

// Normalize older snapshots in place: retain actual HP and any absolute
// deadline, show the full building, and don't strand a builder in a legacy lock.
export function normalizeLegacyFortifications(state) {
    for (const tile of state.tiles || []) {
        const unit = tile.unit;
        const legacy = unit?._engineerScaffold || unit?._constructionScaffold;
        if (legacy) {
            const readyRound = legacyReadyRound(state,unit.camp,legacy.readyRound,legacy.turnsRemaining);
            setDefenseBuildingBuilt(unit,state);
            unit._fortificationReadyRound = readyRound;
            unit._engineerScaffold = unit._constructionScaffold = null;
        }
        if (unit?._engineerConstruction) unit._engineerConstruction = null;
        const airfield = tile.installation;
        if (airfield?.type === 'airfield' && ['constructing','building'].includes(airfield.status)) {
            airfield.operationalFromRound = legacyReadyRound(state,tile.camp,airfield.constructionReadyRound,airfield.turnsRemaining);
            airfield.status = 'ready';
            delete airfield.constructionReadyRound;
            delete airfield.turnsRemaining;
        }
    }
}

// Do not make pending assets active merely because the global round increments:
// only this owner's natural turn-start path clears the operational gate.
export function activateFortificationsFor(state, camp) {
    const round = roundOf(state), key = campToKey(camp);
    const activatedUnits = [];
    for (const tile of state.tiles || []) {
        const field = tile.fieldFortification, airfield = tile.installation, unit = tile.unit;
        if (field?.campKey === key && Number.isFinite(field.operationalFromRound) && field.operationalFromRound <= round) {
            delete field.operationalFromRound;
        }
        if (tile.camp === camp && airfield?.type === 'airfield' && Number.isFinite(airfield.operationalFromRound)
            && airfield.operationalFromRound <= round) {
            delete airfield.operationalFromRound;
        }
        if (unit?.camp === camp && Number.isFinite(unit._fortificationReadyRound) && unit._fortificationReadyRound <= round) {
            unit._fortificationReadyRound = null;
            activatedUnits.push(unit);
        }
    }
    return activatedUnits;
}
