import assert from 'node:assert/strict';
import test from 'node:test';
import { createRoyalWatcherRules } from '../campaign/content/irisBlood/royalWatcherRules.js';
import { applyWatcherDefense, hasWatcherMark, setWatcherMovement, WATCHER_MOVEMENT_REDUCTION } from '../rules/campaignCombat.js';

function exercise() {
    const crown={id:'crown'}, guard={id:'guard'}, petra={id:'petra'};
    const state={ currentCamp:crown, turnCounter:5, gameOver:false, tileMap:new Map(),
        factions:{crown,guard,petra}, diplomacy:{crown:{guard:'enemy',petra:'ally'},guard:{crown:'enemy'}} };
    function relocate(unit,q,r=0) {
        if(unit.tile) unit.tile.unit=null;
        unit.tile={q,r,s:-q-r,unit};
        state.tileMap.set(q+','+r,unit.tile);
        return unit;
    }
    const adrian=relocate({camp:crown, hp:100, morale:2, canAct:true, remainingMP:8},0);
    const defender=relocate({camp:guard, hp:100},3);
    const other=relocate({camp:guard,hp:100},1,1);
    const ally=relocate({camp:petra,hp:100},1,-1);
    const watcher=state._royalWatcher=createRoyalWatcherRules(state,adrian);
    function begin(camp=crown) {
        state.currentCamp=camp;
        state.turnCounter++;
        adrian.canAct=camp===crown;
    }
    return {state,watcher,adrian,defender,other,ally,crown,guard,petra,begin,relocate};
}

test('Titus watches up to three hexes without changing his ordinary weapon range',()=>{
    const {state,adrian,defender,other,relocate,begin}=exercise();
    adrian.getEffectiveRange=()=>1;
    const watcher=state._royalWatcher=createRoyalWatcherRules(state,adrian,()=>true,{stance:true});
    relocate(other,4);
    assert.equal(watcher.canMark(defender),false);
    assert.equal(watcher.toggle(),true);
    assert.equal(watcher.range,3);
    assert.equal(watcher.canMark(other),false);
    assert.equal(watcher.mark(defender),true);
    assert.equal(adrian.getEffectiveRange(),1);
    assert.equal(watcher.currentTarget(),defender);
    relocate(defender,5);
    assert.equal(watcher.currentTarget(),null);
    begin();
    assert.equal(watcher.toggle(),true);
    assert.equal(watcher.canMark(other),false);
    assert.equal(adrian.getEffectiveRange(),1);
});

test('one independent mark per Crown turn, with no action or movement cost and flat defense',()=>{
    const {state,watcher,adrian,defender,other,ally,guard,petra,begin}=exercise();
    assert.equal(watcher.mark(ally),false);
    // Use the source's ordinary action first (as with an Edict).
    adrian.canAct=false;
    adrian.remainingMP=0;
    assert.equal(watcher.mark(defender),true);
    assert.equal(adrian.canAct,false);
    assert.equal(adrian.remainingMP,0);
    assert.equal(watcher.mark(other),false);
    assert.equal(hasWatcherMark(state,defender),true);
    assert.equal(hasWatcherMark(state,other),false);
    assert.ok(Math.abs(applyWatcherDefense(state,defender,.4)-.10)<1e-9);
    assert.ok(Math.abs(applyWatcherDefense(state,defender,.16)-(-.14))<1e-9);
    assert.equal(applyWatcherDefense(state,defender,0),-.30);
    assert.equal(applyWatcherDefense(state,defender,-.2),-.50);
    assert.equal(applyWatcherDefense(state,other,.4),.4);
    for(const camp of [petra,guard]){
        begin(camp);
        assert.equal(watcher.mark(other),false);
        assert.equal(watcher.currentTarget(),defender);
    }
    begin();
    adrian.remainingMP=5;
    assert.equal(watcher.mark(other),true);
    assert.equal(adrian.canAct,true);
    assert.equal(adrian.remainingMP,5);
    assert.equal(watcher.currentTarget(),other);
    assert.equal(applyWatcherDefense(state,defender,.4),.4);
});

test('a controlled ally is an Edict recall target, not a hostile mark',()=>{
    const {watcher,defender,guard,petra}=exercise();
    defender._irisRegencyCamp=petra;
    assert.equal(watcher.mark(defender),false);
    delete defender._irisRegencyCamp;
    assert.equal(defender.camp,guard);
    assert.equal(watcher.mark(defender),true);
});

test('replacement and live range, control, visibility, allegiance, and battle-end cut a mark without restoration',()=>{
    const {state,watcher,adrian,defender,other,petra,begin,relocate}=exercise();
    relocate(defender,4);
    assert.equal(watcher.mark(defender),false);
    relocate(defender,3);
    assert.equal(watcher.mark(defender),true);
    begin();
    assert.equal(watcher.mark(other),true);
    assert.equal(hasWatcherMark(state,defender),false);
    relocate(other,5,1);
    assert.equal(watcher.currentTarget(),null);
    relocate(other,1,1);
    assert.equal(watcher.currentTarget(),null);
    const breaks=[
        ()=>{adrian._imprisoned=true;},
        ()=>{adrian._irisLock=1;},
        ()=>{adrian.morale=0;},
        ()=>{adrian.hp=0;},
        ()=>{defender.hp=0;},
        ()=>{defender.camp=petra;},
        ()=>{defender._campaignTargetable=false;},
        ()=>{defender._campaignHidden=true;},
        ()=>{state.skirmishFog=true;},
        ()=>{state.gameOver=true;}
    ];
    for(let i=0;i<breaks.length;i++){
        begin();
        assert.equal(watcher.mark(defender),true);
        breaks[i]();
        assert.equal(watcher.currentTarget(),null);
        Object.assign(adrian,{_imprisoned:false,_irisLock:0,morale:2,hp:100});
        Object.assign(defender,{hp:100,camp:state.factions.guard,_campaignTargetable:true,_campaignHidden:false});
        Object.assign(state,{gameOver:false,skirmishFog:false});
        assert.equal(watcher.currentTarget(),null);
    }
});

test('movement curse preserves expenditure even if the remaining allowance hit zero',()=>{
    const unit={remainingMP:2,canAct:true,morale:2,base:8,getEffectiveSpeed(){
        return Math.max(0,this.base-(this._irisWatcherMove?WATCHER_MOVEMENT_REDUCTION:0));
    }};
    const stats=()=>[unit.getEffectiveSpeed(),unit.remainingMP];
    setWatcherMovement(unit,true);assert.deepEqual(stats(),[5,0]);
    setWatcherMovement(unit,false);assert.deepEqual(stats(),[8,2]);
    setWatcherMovement(unit,true);setWatcherMovement(unit,false);assert.deepEqual(stats(),[8,2]);
    unit.remainingMP=8;
    setWatcherMovement(unit,true);assert.deepEqual(stats(),[5,5]);
    unit.remainingMP=1; // Spent four under the curse, not all eight.
    setWatcherMovement(unit,false);assert.deepEqual(stats(),[8,4]);
    setWatcherMovement(unit,true);
    unit._irisWatcherMove.halted=true;
    unit.remainingMP=0;
    setWatcherMovement(unit,false);assert.deepEqual(stats(),[8,0]);
    unit.base=2;
    unit.remainingMP=2;
    setWatcherMovement(unit,true);assert.deepEqual(stats(),[0,0]);
    unit._imprisoned=true;
    setWatcherMovement(unit,false);assert.deepEqual(stats(),[2,0]);
});
