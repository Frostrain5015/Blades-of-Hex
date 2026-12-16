import assert from 'node:assert/strict';
import test from 'node:test';
import { createRoyalWatcherRules } from '../campaign/content/irisBlood/royalWatcherRules.js';
import { applyWatcherDefense, hasWatcherMark } from '../rules/campaignCombat.js';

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

test('either royal order or one single combat mark uses the turn; switching does not grant an action',()=>{
    const {state,watcher,adrian,defender,other,ally,guard,petra,begin}=exercise();
    assert.equal(watcher.allowsOrder(),true);
    watcher.noteOrder();
    assert.equal(watcher.toggle(),false,'a spent order cannot turn into a mark');
    begin();
    assert.equal(watcher.toggle(),true);
    assert.equal(watcher.allowsOrder(),false);
    assert.equal(watcher.toggle(),false);
    assert.equal(watcher.mark(ally),false);
    assert.equal(watcher.mark(defender),true);
    assert.equal(adrian.canAct,false);
    assert.equal(adrian.remainingMP,0);
    assert.equal(watcher.mark(other),false);
    assert.equal(hasWatcherMark(state,defender),true);
    assert.equal(hasWatcherMark(state,other),false);
    assert.ok(Math.abs(applyWatcherDefense(state,defender,.4)-.28)<1e-9);
    assert.equal(applyWatcherDefense(state,defender,0),0);
    assert.equal(applyWatcherDefense(state,defender,-.2),-.2);
    assert.equal(applyWatcherDefense(state,other,.4),.4);
    for(const camp of [petra,guard]){
        begin(camp);
        assert.equal(watcher.toggle(),false);
        assert.equal(watcher.currentTarget(),defender);
    }
    begin();
    assert.equal(watcher.toggle(),true);
    assert.equal(watcher.allowsOrder(),true);
    assert.equal(watcher.currentTarget(),null);
    assert.equal(applyWatcherDefense(state,defender,.4),.4);
});

test('replacement and live range, control, visibility, allegiance, and battle-end cut a mark without restoration',()=>{
    const {state,watcher,adrian,defender,other,petra,begin,relocate}=exercise();
    watcher.toggle();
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
