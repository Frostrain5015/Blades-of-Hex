import test from 'node:test';
import assert from 'node:assert/strict';
import { HEX_NEIGHBORS } from '../rules/hex.js';
import { getPlayableBoardCoordinates } from '../rules/boardLayout.js';
import { getStandardMap } from '../rules/standardMaps.js';
import { UNIT_CONFIG } from '../rules/units.js';
import { createDefaultFactions } from '../rules/diplomacy.js';
import { buildRiverTopology } from '../rules/hydrography.js';
import { chooseRiverGateLane } from '../rules/riverGate.js';
import { buildWorld } from '../ai/core/perceive.js';
import { TIER_CAPABILITIES } from '../ai/core/weights.js';

const distance = (a, b) => Math.max(
    Math.abs(a.q - b.q),
    Math.abs(a.r - b.r),
    Math.abs((-a.q - a.r) - (-b.q - b.r))
);

test('river-valley AI chooses river gate lane tactically and navigates around flooded banks', () => {
    const factions = createDefaultFactions();
    const { player1, player2, neutral } = factions;
    const state = {
        standardMapId: 'river-valley',
        isThreePlayer: false,
        turnCounter: 3,
        turnOrder: ['player1', 'player2', 'neutral'],
        currentCamp: player2,
        factions,
        tiles: [],
        tileMap: new Map(),
        playerGold: { player1: 20, player2: 20, neutral: 10 },
        playerHands: { player1: [], player2: [], neutral: [] },
        playerDrawsThisTurn: { player1: 0, player2: 0, neutral: 0 },
        playerUsesThisTurn: { player1: 0, player2: 0, neutral: 0 },
        riverGate: { openLane: 'south', changedRound: -1 }
    };
    const map = getStandardMap(2, 'river-valley');
    state.rivers = map.board.rivers;
    state.riverCrossings = map.board.crossings;
    state.riverTopology = buildRiverTopology(map.board.rivers, map.board.crossings);
    for (const coord of getPlayableBoardCoordinates({ radius: map.board.radius, layout: map.board.layout })) {
        const tile = {
            q: coord.q,
            r: coord.r,
            s: -coord.q - coord.r,
            surface: 'land',
            terrain: 'plains',
            camp: neutral,
            isCity: false,
            hp: 0,
            maxHp: 0,
            districtId: null,
            unit: null
        };
        state.tiles.push(tile);
        state.tileMap.set(`${tile.q},${tile.r}`, tile);
    }
    for (const city of map.board.cities) {
        const tile = state.tileMap.get(`${city.q},${city.r}`);
        tile.isCity = true;
        tile.districtId = city.districtId;
        tile.hp = city.hpPct ? Math.round(100 * city.hpPct / 100) : 100;
        tile.maxHp = 100;
        tile.camp = city.camp === 'player1' ? player1 : city.camp === 'player2' ? player2 : neutral;
    }

    // 2) Pathing around flooded north river segment: east bank (2,-3) -> west bank (0,-3) detours via open crossings.
    const world = buildWorld(state, {
        HEX_NEIGHBORS,
        hexDistance: distance,
        isHostileFaction: (a, b) => a !== b,
        isTileVisible: () => true
    }, player2, TIER_CAPABILITIES.hard);
    assert.equal(world.hasRivers, true);
    const eastBankNorth = state.tileMap.get('2,-3');
    const westNorthCity = state.tileMap.get('0,-3');
    assert.equal(distance(eastBankNorth, westNorthCity), 2);
    assert.ok(world.navDistance(eastBankNorth, westNorthCity) > 2, 'navDistance routes around flooded north bank');

    // 3) Gate decision: no units at flanks -> keep current lane ('south').
    assert.equal(chooseRiverGateLane(state, player2), 'south');

    // East-bank friendly unit poised near north bridge facing west-bank target -> open north bridge.
    state.tileMap.get('3,-5').unit = { camp: player2, hp: 100, config: UNIT_CONFIG.infantry };
    assert.equal(chooseRiverGateLane(state, player2), 'north');

    // Defensive flip: enemy threatening open south ford against our east-bank south city -> flood south by switching to 'north'.
    state.tileMap.get('3,-5').unit = null;
    state.tileMap.get('1,3').camp = player2;
    state.tileMap.get('-3,5').unit = { camp: player1, hp: 100, config: UNIT_CONFIG.infantry };
    assert.equal(chooseRiverGateLane(state, player2), 'north');
});
