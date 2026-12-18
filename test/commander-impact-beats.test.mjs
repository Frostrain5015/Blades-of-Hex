import assert from 'node:assert/strict';
import { test } from 'node:test';
import { COMMANDER_GATHER_MS, COMMANDER_PURSUIT_GATHER_MS, COMMANDER_READY_HOLD_MS,
    clearCommanderImpact, drawCommanderImpacts, getCommanderBadgeScale, presentCommanderContact,
    presentCommanderWindup } from '../js/commanderImpactFx.js';

const spec={at:100,fromX:0,fromY:0,x:60,y:0,sourceId:'attacker',targetId:'defender'};

test('skills gather without deforming the piece, hold, then release',()=>{
    for(const kind of ['smite','qixue','pursuit','regent','decree']){
        clearCommanderImpact();
        const mark=presentCommanderWindup(kind,spec);
        assert.equal(mark.gatherMs,kind==='pursuit'?COMMANDER_PURSUIT_GATHER_MS:COMMANDER_GATHER_MS);
        assert.equal(mark.windupMs-mark.gatherMs,COMMANDER_READY_HOLD_MS);
        const ready=mark.at+mark.gatherMs;
        for (const frame of [mark.at, mark.at+80, ready, ready+90]) {
            assert.equal(getCommanderBadgeScale('attacker',frame,false),null);
        }
        if(kind==='regent'||kind==='decree')continue; // scripted casts have native impact feedback
        const contact=presentCommanderContact(kind,{...spec,at:ready+130,pursuitReleaseMs:0});
        assert.ok(getCommanderBadgeScale('defender',contact.at,false)?.y < 1, 'contact feedback stays');
        assert.equal(getCommanderBadgeScale('attacker',ready+90,true),null);
        assert.equal(getCommanderBadgeScale('attacker',mark.at+mark.windupMs,false),null);
    }
});

test('legacy timing does not gain an artificial pause in replays',()=>{
    clearCommanderImpact();
    for(const windupMs of [244,432]){
        const mark=presentCommanderWindup('smite',{...spec,windupMs});
        assert.equal(mark.gatherMs,windupMs);
        assert.equal(mark.holdMs,0);
    }
    const newContact=presentCommanderContact('pursuit',{...spec,pursuitReleaseMs:0});
    assert.equal(newContact.holdMs,0,'no second gather after the strike');
    const pursuit=presentCommanderContact('pursuit',{...spec,pursuitReleaseMs:355});
    assert.equal(pursuit.windupMs,355);
    assert.equal(pursuit.holdMs,0);
});

test('all four charges draw circular arcs and unflattened particle paths',()=>{
    const noOp=()=>{};
    const gradient=()=>({addColorStop:noOp});
    const mask={getContext:()=>({setTransform:noOp,clearRect:noOp,fillRect:noOp,
        createRadialGradient:gradient,beginPath:noOp,arc:noOp,fill:noOp})};
    const arcs=[],points=[];
    const ctx={canvas:{width:800,height:600,ownerDocument:{createElement:()=>mask}},
        getTransform:()=>({a:1,b:0,c:0,d:1,e:0,f:0}),setTransform:noOp,drawImage:noOp,
        save:noOp,restore:noOp,createRadialGradient:gradient,
        fillText:noOp,measureText:s=>({width:s.length*20}),
        beginPath:noOp,stroke:noOp,fill:noOp,
        arc:(x,y,r,from,to)=>arcs.push({x,y,r,from,to}),
        ellipse:()=>assert.fail('charge must not use a ground-plane ellipse'),
        lineTo:noOp,closePath:noOp,moveTo:(x,y)=>{if(ctx.globalCompositeOperation==='screen')points.push([x,y]);},
        quadraticCurveTo:noOp};
    for(const kind of ['smite','pursuit','qixue','regent','decree']){
        clearCommanderImpact();
        arcs.length=points.length=0;
        const mark=presentCommanderWindup(kind,spec);
        for(const p of [.24,.42,.60,.78,1])drawCommanderImpacts(ctx,mark.at+p*mark.gatherMs);
        assert.ok(arcs.some(a=>a.to-a.from<2 && a.r>=21),'partial charge rings are drawn');
        assert.ok(points.length>=20,'gather includes visible particle trails');
        const centered=(axis,center)=>Math.max(...points.map(p=>Math.abs(p[axis]-center)));
        const aspect=centered(1,-5)/centered(0,0);
        assert.ok(aspect>.85 && aspect<1.18,kind+' particle spread ratio '+aspect);
    }
    clearCommanderImpact();
});

test('only text travels horizontally and holds over the real portrait, including near an edge and at 2x pixel density',()=>{
    const noOp=()=>{},wall={fromX:735,fromY:584,x:675,y:490,at:0};
    const g=()=>({addColorStop:noOp});
    const layer={setTransform:noOp,clearRect:noOp,fillRect:noOp,createRadialGradient:g,
        beginPath:noOp,arc:noOp,fill:noOp};
    const drawn=[];
    const ctx={canvas:{width:1600,height:1200,clientWidth:800,ownerDocument:{createElement:()=>({getContext:()=>layer})}},
        getTransform:()=>({a:2,b:0,c:0,d:2,e:0,f:0}),setTransform:noOp,drawImage:noOp,save:noOp,restore:noOp,
        createRadialGradient:g,beginPath:noOp,stroke:noOp,fill:noOp,
        arc:noOp,moveTo:noOp,quadraticCurveTo:noOp,measureText:s=>({width:s.length*22}),
        fillText:(s,x,y)=>drawn.push({s,x,y})};
    const casts=[['pursuit',{},'乘胜'],['qixue',{},'泣血'],['smite',{},'至圣斩'],['smite',{charged:true},'至圣斩·誓约'],
        ['regent',{abilityName:'紫电镇殿之律'},'紫电镇殿之律'],['regent',{},''],['decree',{},'真王敕令']];
    const portrait=()=>({x:wall.fromX,y:wall.fromY,pennantTop:502});
    for(const still of [true,false])for(const [kind,extra,name] of casts){
        clearCommanderImpact();drawn.length=0;
        const cast=presentCommanderWindup(kind,{...wall,...extra});
        drawCommanderImpacts(ctx,0,still,portrait);assert.deepEqual(drawn,[]);
        for(const p of [.065,.40,.66,.97])drawCommanderImpacts(ctx,cast.windupMs*p,still,portrait);
        assert.deepEqual(drawn.map(it=>it.s),name?Array(4).fill(name):[]);
        if(name) {
            assert.ok(drawn.every(it=>it.y===495),'no vertical drift or overlap with portrait');
            assert.equal(drawn[1].x,wall.fromX);
            assert.equal(drawn[2].x,wall.fromX);
            if(still)assert.ok(drawn.every(it=>it.x===wall.fromX),'reduced motion stays steady');
            else {
                assert.ok(drawn[0].x<150,'enters from beyond left edge');
                assert.ok(drawn[3].x>790,'leaves through right edge');
            }
        }
        drawn.length=0;drawCommanderImpacts(ctx,cast.windupMs,still);assert.deepEqual(drawn,[]);
        for(const ability of ['smite','pursuit','qixue'])
            assert.equal(presentCommanderContact(ability,{...wall,...extra}).title,'','never echo at impact');
    }
    clearCommanderImpact();
    const hidden=presentCommanderWindup('decree',wall);
    drawCommanderImpacts(ctx,hidden.windupMs*.5,false,()=>({...portrait(),titleVisible:false}));
    assert.deepEqual(drawn,[],'a hidden portrait cannot leak a moving skill title into visible tiles');
    clearCommanderImpact();
});
