import assert from 'node:assert/strict';
import test from 'node:test';
import { engine } from '../core/headless.js';
import { createMatchState,restoreMatchState,serializeMatchState } from '../engine/matchState.js';
import { isCampaignBridgeDeckTile } from '../rules/surfaces.js';
import { canUnitAssaultOccupiedTile,resolveMovementStep } from '../rules/movement.js';

test('land entry onto a bridge is dry from the linked shore or from open water, but ships stay naval',()=>{
    const [bank,deck,river]=[{q:0,r:0,surface:'land'},
        {q:1,r:0,surface:'shallowWater',_campaignBridgeLinks:new Set(['0,0'])},
        {q:1,r:1,surface:'shallowWater'}];
    assert.deepEqual([resolveMovementStep('infantry',bank,deck).allowed,
        resolveMovementStep('infantry',bank,deck).embarking,
        resolveMovementStep('infantry',river,deck).disembarking,
        resolveMovementStep('infantry',river,deck).drainRemaining], [true,false,true,false]);
    assert.ok(canUnitAssaultOccupiedTile({type:'infantry',tile:river},deck));
    const ship=resolveMovementStep('warship',river,deck);
    assert.deepEqual([ship.allowed,ship.embarking,ship.disembarking],[true,false,false]);
    assert.equal(resolveMovementStep('infantry',deck,river).allowed,false,'unlinked side is not an embark route');
});

test('save and restore preserve the bridge overlay and discard stale transport state on the deck',()=>{
    engine.resetGameState();
    engine.configureSkirmishState({playerCount:2});
    const s=engine.gameState;
    const camp=s.factions.player1;
    const make=(q,r,surface)=>Object.assign(new engine.HexTile(q,r),{surface,camp,terrain:'plains'});
    const [bank,deck,river]=[make(0,0,'land'),make(1,0,'shallowWater'),make(1,1,'shallowWater')];
    deck._campaignBridgeLinks=new Set(['0,0']);
    s.tiles=[bank,deck,river];
    s.tileMap=new Map(s.tiles.map(t=>[t.q+','+t.r,t]));
    const raised=new engine.Unit('infantry',camp,deck,false,'deck-infantry',null,{isEmbarked:true});
    assert.equal(raised.isEmbarked,false);
    const wet=new engine.Unit('infantry',camp,river,false,'river-infantry',null,{isEmbarked:true});
    assert.equal(wet.isEmbarked,true);
    const snapshot=JSON.parse(JSON.stringify(serializeMatchState(s)));
    snapshot.tiles[1].unit.isEmbarked=true;
    const restored=createMatchState();
    restoreMatchState(restored,snapshot,{HexTileClass:engine.HexTile,UnitClass:engine.Unit,
        computeCampBorders:()=>[],computeDistrictBorders:()=>[]});
    assert.ok(isCampaignBridgeDeckTile(restored.tileMap.get('1,0')));
    assert.equal(restored.tileMap.get('1,0').unit.isEmbarked,false);
    assert.equal(restored.tileMap.get('1,1').unit.isEmbarked,true);
});