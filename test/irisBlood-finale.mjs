// Run from the checkout with node test/irisBlood-finale.mjs. A temporary
// browser context isolates save data from the actual player's Frost profile.
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { launchBrowser, advanceIrisSurrender } from './lib/helpers.mjs';

const vite=await createServer({cacheDir:'.tmp-iris/vite-finale',server:{port:0,host:'127.0.0.1',hmr:false},logLevel:'error'});
await vite.listen();
let browser;
try {
    browser=await launchBrowser();
    const p=await browser.newPage({viewport:{width:1440,height:900}});
    p.setDefaultTimeout(40000);
    const errors=[];
    p.on('pageerror',e=>{errors.push(e.message);console.error(e.stack);});
    p.on('response',r=>{if(r.status()>=400 && r.url().startsWith(vite.resolvedUrls.local[0]))
        errors.push(r.status()+' '+r.url());});
    const scene=async id=>{await p.waitForSelector('.iris-theatre[data-scene="'+id+'"][data-cut]');await p.waitForFunction(()=>!document.querySelector('.iris-theatre-curtain'));};
    const theatreCount=()=>p.locator('.iris-theatre').count();
    const objective=async(id,title,detail,status='active')=>{
        const row=p.locator('#missionGroups [data-objective="'+id+'"]');
        await row.waitFor();
        assert.equal(await row.locator('h4').innerText(),title);
        assert.equal(await row.locator('p').innerText(),detail);
        assert.equal(await row.getAttribute('data-status'),status);
        assert.equal(await row.locator('.mission-reward').count(),0);
    };
    const openObjectives=()=>p.locator('#campaignObjectiveHud').click();
    const closeObjectives=async()=>{
        await p.locator('#missionClose').click();
        await p.locator('#campaignObjectivePanel').waitFor({state:'hidden'});
    };
    const bossMusicPlaying=()=>p.evaluate(()=>window.Howler?._howls.some(howl=>
        typeof howl._src==='string' && howl._src.endsWith('sounds/iris-finale-bgm.mp3') && howl.playing()) ?? false);
    const skip=()=>p.locator('.iris-theatre .skip').click();
    const noReport=async()=>assert.equal(await p.locator('#campaignResultOverlay.show').count(),0);
    const battleUrl=vite.resolvedUrls.local[0]+'iris-blood?stage=iris-16';
    const watchBlackHandoffs=()=>p.evaluate(()=>{
        window.epilogueFrames={covered:0,exposed:0};
        function sample() {
            const host=document.querySelector('.iris-theatre');
            if (host?.dataset.scene==='ending') return;
            const curtain=document.querySelector('.iris-theatre-curtain');
            if (!host) {
                if (curtain?.style.opacity==='1') epilogueFrames.covered++;
                else epilogueFrames.exposed++;
            }
            requestAnimationFrame(sample);
        }
        requestAnimationFrame(sample);
    });
    const finishEnding=async()=>{
        const ending=p.locator('.iris-theatre[data-scene="ending"]');
        const h1=ending.locator('h1');
        await ending.waitFor();
        const reduced=await p.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches);
        await noReport();
        assert.equal(await p.evaluate(()=>epilogueFrames.exposed),0,'no partially uncovered battlefield frames between acts');
        assert.equal(await ending.locator('button, footer, section').count(),0);
        await p.waitForFunction(()=>{
            const title=document.querySelector('[data-scene="ending"]')?.shadowRoot.querySelector('h1');
            return title?.dataset.card==='title' && Number(title.style.opacity)>0;
        });
        assert.equal(await h1.innerText(),'染血的鸢尾花');
        await p.keyboard.press('Enter');
        await p.waitForFunction(()=>{
            const title=document.querySelector('[data-scene="ending"]')?.shadowRoot.querySelector('h1');
            return title?.dataset.card==='end' && Number(title.style.opacity)>0;
        });
        assert.equal(await h1.innerText(),'全剧终');
        await noReport();
        const art=ending.locator('[data-ending-arms]');
        for (const phase of reduced ? ['hold'] : ['gather','swords','crown','hold','scatter']) {
            await ending.locator('[data-ending-arms][data-phase="'+phase+'"]').waitFor({state:'attached'});
            assert.equal(await h1.count(),0,'the title cards are gone before the coat of arms');
            await noReport();
        }
        await art.waitFor({state:'detached'});
        await p.waitForURL(url=>url.pathname==='/iris-blood' && !url.search,{waitUntil:'domcontentloaded'});
        if (reduced) {
            // The deliberate #epilogue-still path removes its initial mask
            // without ever adding the animated reveal class.
            await p.locator('#enter').waitFor();
            assert.equal(await p.locator('html.iris-reveal').count(),0);
        } else {
            await p.locator('html.iris-return.iris-reveal').waitFor({state:'attached'});
        }
        await p.locator('html.iris-return').waitFor({state:'detached'});
        await p.locator('#enter').waitFor();
        assert.equal(new URL(p.url()).hash,'');
    };
    const next=()=>p.locator('.iris-theatre .next').click();
    const ready=()=>p.waitForFunction(()=>!s._campaignSequence && !s._campaignInputLock);
    const talk=async()=>{await scene('battle');await next();await next();};
    const round=async n=>p.waitForFunction(n=>s.currentCamp===s.factions.crown&&s.turnCounter===s.turnOrder.length*(n-1)&&!s._campaignSequence,n,{timeout:55000});
    const hit=()=>p.evaluate(()=>find('severus').applyDamage(2000,{source:'true',attacker:find('marcus')}));
    const stars=()=>p.evaluate(async()=>{
        const {readProgress}=await import('/campaign/progress.js');
        const {IRIS_BLOOD_STORAGE_KEY}=await import('/campaign/content/irisBlood/chronicle.js');
        return readProgress(IRIS_BLOOD_STORAGE_KEY).scenarioStars['iris-16']||0;
    });
    const clickUnit=async id=>{
        const position=await p.evaluate(id=>{
            const {x,y}=find(id).tile,{zoom,dx,dy,x:cx,y:cy}=s._campaignCamera.view;
            const rect=document.querySelector('#gameCanvas').getBoundingClientRect();
            return [rect.left+(500+(x-cx)*zoom+dx)*rect.width/1000,rect.top+(375+(y-cy)*zoom+dy)*rect.height/750];
        },id);
        await p.mouse.click(...position);
    };
    await p.goto(vite.resolvedUrls.local[0]+'iris-blood?stage=iris-16',{waitUntil:'domcontentloaded'});
    await scene('palace');
    const initial=await p.evaluate(async()=>{
        window.s=(await import('/js/state.js')).gameState;
        window.sc=(await import('/campaign/content/irisBlood/iris-16.js')).default;
        window.logic=await import('/js/gameLogic.js');
        window.panelDefense=u=>Math.round(((u.config.defense||0)+u._rankPanelDefenseBonus)*100);
        window.at=(q,r)=>s.tileMap.get(q+','+r);
        window.find=id=>s.tiles.find(t=>t.unit?.id===id)?.unit;
        window.end=()=>{void logic.endTurn({skipConfirmation:true});};
        window.guardReport=phase=>s.tiles.flatMap(({unit:u,...t})=>String(u?.id).startsWith('bodyguard-'+phase+'-')
            ?[[u.specializationKey,u._rank,Math.max(Math.abs(t.q-6),Math.abs(t.r),Math.abs(t.q+t.r-6))]]:[]);
        window.readProgress=(await import('/campaign/progress.js')).readProgress;
        const {validateLevel}=await import('/campaign/runtime/schema.js');
        const boss=find('severus'), attacker=find('marcus');
        const damage=()=>attacker._resolveDamage(attacker,boss,1,0,false,false,false,0,0,false,0,0,{floatOverride:1}).dmg;
        const withDefense=damage(), bonus=boss._rankPanelDefenseBonus;
        boss._rankPanelDefenseBonus-=.25;
        const withoutDefense=damage();
        boss._rankPanelDefenseBonus=bonus;
        boss._rebuildRankProfile({adjustResources:false});
        const defense=[panelDefense(boss),panelDefense(find('outer-watch')),withDefense<withoutDefense,
            boss._campaignEffects.some(e=>e.statMods || /防御/.test(e.desc))];
        const {canBuildAirfieldAt}=await import('/rules/construction.js');
        end(); // the opening owns input
        return {id:s.campaignId,count:s.tiles.length,hp:boss.hp,maxHp:boss.maxHp,
            turn:s.turnCounter,synergy:s.factionRuleMode,air:s.mechanics.airCommands||canBuildAirfieldAt(at(-8,0),s.factions.crown,s),
            treasury:at(-1,-4).camp.id,guard:at(8,3).isCity,
            outer:s.tiles.filter(t=>t.urbanCenterKey==='-2,0'&&t.maxHp===260&&t.hp===260).length,
            trenches:[-1,0,1].every(r=>at(2,r).fortification==='trench'),
            validation:validateLevel(sc._config),ordinaryAttacks:logic.getAttackableTiles(find('adrian')).length,defense};
    });
    assert.deepEqual(initial,{id:'iris-blood',count:247,hp:400,maxHp:400,
        turn:0,synergy:'synergy',air:false,treasury:'guard',guard:true,outer:7,trenches:true,
        validation:{errors:[],warnings:[]},ordinaryAttacks:0,defense:[25,10,true,false]});
    const roster=await p.evaluate(()=>s.tiles.flatMap(({unit:u})=>u?[[u.id,u.type,u._rank,u._royalBadge||null,u.commanderName,u._campaignEffects.map(e=>e.id)]]:[]));
    assert.deepEqual(roster.filter(row=>row[3]).map(row=>[row[0],row[3]]).sort(),[['adrian','king'],['severus','regent']]);
    assert.deepEqual(roster.find(row=>row[0]==='adrian').slice(4,5),['阿德里安·塞雷利亚']);
    assert.ok(roster.filter(row=>['north-gun','south-gun'].includes(row[0])).every(row=>row[1]==='archer' && row[2]===2 && !row[5].includes('royal-gun')));
    assert.deepEqual(await p.evaluate(()=>{
        const king=find('adrian');
        window.explosions=0;
        const play=Howl.prototype.play;
        Howl.prototype.play=function(...args){
            if([this._src].flat().some(src=>String(src).endsWith('regent-impact.mp3'))) window.explosions++;
            return play.apply(this,args);
        };
        return [king._campaignNameplate,king._campaignUnitPassive.name,king._campaignEffects.some(e=>e.id==='royal-order')];
    }),['阿德里安','真王敕令',false]);
    const regentLight=await p.evaluate(async()=>{
        const {drawFxLayer}=await import('/js/fxRegistry.js');
        const {getUnitVisualPos}=await import('/js/unitRenderer.js');
        const {x,y}=getUnitVisualPos(find('severus'));
        const board=document.createElement('canvas');
        board.width=1200;board.height=850;
        const c=board.getContext('2d');
        const pixel=(dx,dy)=>Array.from(c.getImageData(Math.round(x+dx),Math.round(y+dy),1,1).data);
        drawFxLayer('ground',c,500);
        const glow=pixel(-19,1), fringe=pixel(-29,1);
        c.clearRect(0,0,board.width,board.height);
        drawFxLayer('aboveUnits',c,500);
        return {glow,fringe,above:pixel(-19,1)};
    });
    assert.ok(regentLight.glow[2]>regentLight.glow[0] && regentLight.glow[3]>regentLight.fringe[3],
        'the violet backlight softens outwards rather than adding a ring on the badge');
    assert.equal(regentLight.above[3],0,'no persistent violet glow overlays the portrait or badge');
    const heroRoster=await p.evaluate(()=>['marcus','agrius','cato','severus'].map(id=>{
        const u=find(id);
        return [u.id,u.type,u.specializationKey,u._rank,u.commanderName,u.tile.q,u.tile.r,u.getEffectiveRange()];
    }));
    assert.deepEqual(heroRoster,[
        ['marcus','cavalry','heavyCavalry',4,'马库斯',-7,0,1],
        ['agrius','cavalry','lightCavalry',4,'阿格利乌斯',-7,-1,1],
        ['cato','archer','fieldGun',3,'卡托',-5,4,2],
        ['severus','archer','fieldGun',4,'塞维鲁',0,0,2]
    ]);
    assert.equal(await p.evaluate(()=>s.tiles.filter(t=>t.unit?.camp===s.factions.guard).length),10);
    const companies=roster.filter(row=>/^(crown|petra)-/.test(row[0]));
    assert.equal(companies.length,11);
    assert.deepEqual(await p.evaluate(()=>s.tiles.filter(t=>t.unit?.camp===s.factions.guard && t.r<0).map(t=>t.unit.id).sort()),
        ['north-arch','north-gun','treasury-watch']);
    assert.deepEqual(['north','main','south','chapel'].map(lane=>companies.filter(row=>row[0].startsWith((lane==='chapel'?'petra-':'crown-')+lane+'-')).length),[4,3,1,3]);
    assert.deepEqual(Object.fromEntries(['infantry','cavalry','archer'].map(type=>[type,companies.filter(row=>row[1]===type).length])),
        {infantry:5,cavalry:3,archer:3});
    assert.ok(companies.every(row=>row[2]===2&&!row[3]&&!row[4]));
    await skip();
    for(let i=0;i<3;i++)await next();
    await ready();
    assert.equal(await stars(),0);
    await openObjectives();
    await objective('throne','击败塞维鲁','塞维鲁仍然在负隅顽抗，率领王国军彻底击败他。');
    await objective('treasury','攻占王室御库','夺回被塞维鲁窃取的王室国库以获取额外战斗资金。');
    assert.equal(await p.locator('#missionGroups .mission-entry').count(),2);
    assert.doesNotMatch(await p.locator('#missionGroups').innerText(),/18 回合|保护佩特拉|★/);
    await closeObjectives();
    assert.deepEqual(await p.evaluate(async()=>{
        const {isFriendly}=await import('/rules/diplomacy.js');
        return [s.factions.petra.controller,s.factions.petra.flagUrl,at(-5,4).camp.id,
            isFriendly(s,s.factions.crown,s.factions.petra),s.turnOrder];
    }),['scripted','img/flags/petra-autonomy.svg','petra',true,['crown','petra','guard']]);
    await clickUnit('cato');
    assert.deepEqual(await p.evaluate(()=>[s.selectedUnit?.id,s.movableTiles.length,s.attackableTiles.length]),
        ['cato',0,0],'the player can inspect but not command Cato');
    await p.evaluate(async()=>{
        const {Unit}=await import('/js/Unit.js');
        const {on}=await import('/js/eventBus.js');
        const tile=at(-3,4);
        const threat=new Unit('infantry',s.factions.guard,tile,false,'chapel-threat-test');
        window.petraAttacks=[];
        window.petraMarch=[];
        on('match:unitMoved',({unit})=>{if(unit.camp===s.factions.petra)petraMarch.push([unit.id,unit.tile.q]);});
        on('match:combatResolved',({attackerId,attackerCamp})=>{
            if(attackerCamp===s.factions.petra)petraAttacks.push(attackerId);
        });
        on('turn:ended',({camp})=>{if(camp===s.factions.petra&&tile.unit===threat)tile.unit=null;});
        end();
    });
    await talk();
    await round(2);
    assert.deepEqual(await p.evaluate(()=>[petraAttacks.includes('cato'),find('cato').tile===at(-5,4),s.playerGold.crown>=29,s.playerGold.petra>=6,
        s.tiles.filter(t=>[s.factions.crown,s.factions.petra].includes(t.unit?.camp)&&t.unit._irisWhisperUntil).length]),[true,true,true,true,3]);
    assert.ok(await p.evaluate(()=>petraMarch.some(([id,q])=>id!=='cato'&&q>-6)
        && petraMarch.every(([id])=>id!=='cato')),'Petra supports the advance while Cato stays in place');
    assert.deepEqual(await p.evaluate(()=>{
        const u=s.tiles.find(t=>[s.factions.crown,s.factions.petra].includes(t.unit?.camp)&&t.unit._irisWhisperUntil).unit;
        const normal=u.getEffectiveAttack(),defense=u.getCampaignDefenseBonus();
        u.morale=2;
        return [defense,u.getCampaignDefenseBonus(),normal===Math.round(u.getEffectiveAttack()*.8),
            s.cardDrawPile.length>0,s.cardDrawPile.includes('airdrop')];
    }),[-.2,0,true,true,false]);
    console.log('✓ 247 palace cells, 260 shared wall HP, opening, P1 morale and independent Petra defense');

    await p.evaluate(()=>{
        window.samplePalaceFloor=(q,r)=>{
            const tile=at(q,r), canvas=document.createElement('canvas');
            canvas.width=canvas.height=1;
            const ctx=canvas.getContext('2d');
            ctx.translate(-tile.x,-tile.y);
            s._campaignCamera.floor(ctx);
            return Array.from(ctx.getImageData(0,0,1,1).data).slice(0,3);
        };
    });
    const sampleFloor=(q,r)=>p.evaluate(([q,r])=>samplePalaceFloor(q,r),[q,r]);
    const [goldR,goldG,goldB]=await sampleFloor(-5,4);
    assert.ok(goldR>=goldG && goldG>goldB+20,'Petra floor should be golden');
    const [violetR,,violetB]=await sampleFloor(8,-3);
    assert.ok(violetB>violetR,'Guard floor stays purple');

    const treasury=await p.evaluate(()=>{
        const vault=at(-1,-4),c=s.factions.crown,g=s.factions.guard;
        const prior=s.playerGold.crown;
        logic.updateDistrictColor(vault,c);
        const first=s.playerGold.crown;
        logic.updateDistrictColor(vault,g);
        logic.updateDistrictColor(vault,c);
        return [first-prior,s.playerGold.crown-first];
    });
    assert.deepEqual(treasury,[15,0]);
    assert.deepEqual(await p.evaluate(()=>s.objectiveStates),{throne:'active',treasury:'completed',petra:'hidden'});
    await p.evaluate(()=>{
        const gun=find('crown-north-gun');
        gun.morale=0;gun.moralePenaltyUntil=50;gun.canAct=false;gun.remainingMP=1;
        const adrian=find('adrian');
        adrian.morale=3;adrian.moraleBoostUntil=9;adrian._shield=25;
    });
    assert.equal(await hit(),false);
    await scene('throne');
    const p2=await p.evaluate(()=>[find('severus').hp,find('severus').tile===at(6,0),guardReport(2)]);
    assert.equal(p2[0],1,'the regent stays depleted during the P2 cutscene');assert.equal(p2[1],true);
    assert.equal(await p.evaluate(()=>panelDefense(find('severus'))),25);assert.equal(p2[2].length,0);
    assert.deepEqual(await p.evaluate(async()=>{
        const {getBaseMorale}=await import('/rules/morale.js');
        const gun=find('crown-north-gun'),adrian=find('adrian');
        const cleared=s.tiles.filter(t=>t.unit).every(({unit})=>!unit._irisWhisperUntil && getBaseMorale(unit)>=2);
        const proof=[cleared,gun.morale,gun.moralePenaltyUntil,gun.canAct,gun.remainingMP,
            adrian.morale,adrian.moraleBoostUntil,adrian._shield];
        adrian.morale=2;adrian.moraleBoostUntil=0;adrian._shield=0;
        return proof;
    }),[true,2,0,false,1,3,9,25]);
    await skip();await talk();await ready();
    assert.equal(await p.evaluate(()=>find('severus').hp),500);
    const p2Escorts=await p.evaluate(()=>guardReport(2));
    assert.equal(p2Escorts.length,2);
    assert.ok(p2Escorts.every(([_,rank,d])=>rank===2&&d<=3));
    const locked=await p.evaluate(async()=>{
        const {selectTargets}=await import('/campaign/content/irisBlood/palaceRules.js');
        const boss=find('severus'), u=find(boss._irisPreviousLock), alt=find(u.id==='agrius'?'marcus':'agrius');
        const info=[u.id,u._irisLock,logic.getMovableTiles(u).length,explosions,selectTargets(s,boss)[0]?.id];
        alt._irisLock=3;info.push(selectTargets(s,boss).length);delete alt._irisLock;
        window.lockedHero=u.id;
        return info;
    });
    assert.ok(['agrius','marcus'].includes(locked[0]));
    assert.deepEqual(locked.slice(1),[3,0,1,locked[0]==='agrius'?'marcus':'agrius',0]);
    await p.evaluate(()=>{
        const u=find(lockedHero);u.hp=60;u.canAct=false;u.remainingMP=0;
        s._irisMedals=[14]; // isolate the reward hook; no progression data is edited
    });
    await clickUnit('adrian');
    assert.equal(await p.evaluate(()=>s.selectedUnit?.id),'adrian');
    await p.locator('#canvasPassiveButtons [data-ability-key="campaign-unit:royal-order"]').waitFor();
    assert.equal(await p.locator('#selectionEffectButtons [data-ability-key*="royal-order"]').count(),0);
    await clickUnit(locked[0]);
    await ready();
    assert.deepEqual(await p.evaluate(()=>{
        const u=find(lockedHero);
        return [u.hp-60===Math.round(u.maxHp*.33),u.remainingMP===u.getEffectiveSpeed(),u.canAct,!!u._irisLock,
            logic.getMovableTiles(u).length>0,u._aureliaOathUntilRound,find('adrian').canAct];
    }),[true,true,true,false,true,2,false]);
    console.log('✓ treasury +15 once, P2 transfer, 2 guards, click-to-cast royal order, lock break and medal');

    await p.evaluate(async()=>{
        const {Unit}=await import('/js/Unit.js');
        const {bindGeneral}=await import('/campaign/content/irisBlood/royal.js');
        for(const tile of s.tiles)if([s.factions.crown,s.factions.petra].includes(tile.unit?.camp)&&!tile.unit.isCommanderUnit)tile.unit=null;
        new Unit('infantry',s.factions.petra,at(-6,0),false,'volunteer');
        bindGeneral(find('agrius'),3);
    });
    await hit();await scene('throne');
    const p3=await p.evaluate(()=>[find('severus').hp,guardReport(3)]);
    assert.equal(p3[0],1,'the regent stays depleted during the P3 cutscene');assert.equal(p3[1].length,0);
    assert.equal(await p.evaluate(()=>panelDefense(find('severus'))),25);
    assert.equal(await p.evaluate(()=>s.tiles.every(t=>!t.unit?._irisLock && !t.unit?._campaignEffects?.some(e=>e.id==='palace-edict'))),true);
    // Exercise both a now-unbound commander and a Petra soldier in the same
    // cast. Seed 1 draws the first and third of the three candidates.
    await p.evaluate(()=>s.rng.setState(1));
    await skip();
    const reaction=p.locator('.iris-theatre[data-scene="battle"][data-cut="coerced-agrius"]');
    await reaction.waitFor();
    const p3Escorts=await p.evaluate(()=>guardReport(3));
    assert.equal(p3Escorts.length,2);
    assert.ok(p3Escorts.every(([type,rank,d])=>rank===(type==='fieldGun'?2:3)&&d<=3));
    assert.ok(await p.evaluate(()=>s.tiles.filter(t=>String(t.unit?.id).startsWith('bodyguard-3-')&&t.unit?.specializationKey==='fieldGun')
        .some(t=>t.unit.type==='archer'&&t.unit._rank===2&&!t.unit._campaignEffects.some(e=>e.id==='royal-gun'))));
    assert.equal(await reaction.locator('article b').innerText(),'阿格利乌斯');
    assert.match(await reaction.locator('article p').innerText(),/自己人都退开/);
    assert.deepEqual(await reaction.locator('.people img').evaluateAll(images=>images.map(img=>img.dataset.slot)),
        ['left','inner-left','right']);
    assert.deepEqual(await p.evaluate(()=>[find('agrius').camp.id,find('volunteer').camp.id]),['guard','guard']);
    await next();
    assert.equal(await p.locator('.iris-theatre').getAttribute('data-cut'),'247');
    await next();
    assert.equal(await p.locator('.iris-theatre').getAttribute('data-cut'),'248');
    await next();
    await ready();
    assert.equal(await p.evaluate(()=>find('severus').hp),600);
    assert.deepEqual(await p.evaluate(async()=>{
        const {canGiveOrder}=await import('/campaign/content/irisBlood/royal.js');
        const king=find('adrian'),hero=find('agrius');
        king.canAct=true;
        return [explosions,!!hero._irisLock,find('cato').camp.id,king.camp.id,
            ...[hero,find('volunteer')].map(u=>[u.camp.id,u._irisRegencyCamp?.id,
                u._campaignEffects.filter(e=>e.name==='逆旌夺心之冕').length,canGiveOrder(s,king,u)])];
    }),[2,false,'petra','crown',['guard','crown',1,true],['guard','petra',1,true]]);
    for (const [id,camp] of [['volunteer','petra'],['agrius','crown']]) {
        await p.evaluate(id=>{find('adrian').canAct=true;find(id).hp=60;},id);
        await clickUnit('adrian');await clickUnit(id);await ready();
        assert.deepEqual(await p.evaluate(id=>{
            const u=find(id);
            return [u.camp.id,!!u._irisRegencyCamp,!!u._irisLock,u._campaignEffects.some(e=>e.name==='逆旌夺心之冕'),
                u.hp===Math.min(u.maxHp,60+Math.round(u.maxHp*.33)),u.remainingMP===u.getEffectiveSpeed(),
                find('adrian').canAct];
        },id),[camp,false,false,false,true,true,false]);
    }
    console.log('✓ prior-stage lock clears, then P3 converts a commander and Petra soldier; both battle lines and pointer cleanse still work');
    await p.evaluate(async()=>{
        // With only named troops left, the first mobile general is still
        // a valid Guard recruit. Keep Marcus as an attack target for timing.
        find('volunteer').tile.unit=null;
        const { on }=await import('/js/eventBus.js');
        const { relocate }=await import('/campaign/content/irisBlood/palaceRules.js');
        on('turn:started',({campKey})=>{if(campKey==='guard') s.rng.setState(7);});
        find('agrius').godMode=true;
        const target=find('marcus'); target.godMode=true;
        const near=[at(4,0),at(4,-1),at(3,0)].find(tile=>tile && !tile.unit);
        if(near) relocate(s,target,near);
        window.guardTimestamps=[];
        on('match:unitMoved',({unit})=>{if(unit.camp===s.factions.guard) guardTimestamps.push(['move',unit.id,performance.now()]);});
        on('match:combatResolved',({attackerId,attackerCamp})=>{
            if(attackerCamp===s.factions.guard) guardTimestamps.push(['attack',attackerId,performance.now()]);
        });
        end();
    });
    await round(3);
    const orders=await p.evaluate(()=>guardTimestamps);
    assert.ok(orders.length>=2, 'at least two enemy orders: '+JSON.stringify(orders));
    assert.ok(orders.some(([type])=>type==='move')&&orders.some(([type])=>type==='attack'), JSON.stringify(orders));
    for(let i=1;i<orders.length;i++) assert.ok(orders[i][2]-orders[i-1][2]>=1450, JSON.stringify(orders));
    console.log('✓ guard orders are serialized with at least the standard 1.5 s presentation interval');
    assert.deepEqual(await p.evaluate(()=>[find('agrius').camp.id,!!find('agrius')._irisLock,
        find('agrius')._campaignEffects.some(e=>e.name==='逆旌夺心之冕'),find('marcus').camp.id]),['guard',false,true,'crown']);
    assert.equal(await theatreCount(),0);
    console.log('✓ P3 with only generals left: repeat conversion triggers no second line');
    // Isolate the later ambush: a Crown hero blocks a cavalry spawn tile.
    await p.evaluate(async()=>{
        const {relocate,clearRegentPressure}=await import('/campaign/content/irisBlood/palaceRules.js');
        clearRegentPressure(find('agrius'));
        relocate(s,find('agrius'),at(-7,-1));
        for(const t of s.tiles) {
            if(t.unit?.camp===s.factions.guard && t.unit.id!=='severus')t.unit=null;
            if(t.unit?.isCommanderUnit)t.unit.godMode=true;
        }
        find('severus').godMode=false;
        relocate(s,find('marcus'),at(-3,4));
        s.turnCounter=s.turnOrder.length*3;
        end();
    });
    await talk();
    await round(5);
    await openObjectives();
    await objective('treasury','攻占王室御库','夺回被塞维鲁窃取的王室国库以获取额外战斗资金。','completed');
    await objective('petra','保护佩特拉盟军','卡托正在努力防守王室圣堂，记得对盟友伸出援手。');
    assert.equal(await p.locator('#missionGroups .mission-entry').count(),3);
    assert.doesNotMatch(await p.locator('#missionGroups').innerText(),/18 回合|★/);
    await closeObjectives();
    assert.deepEqual(await p.evaluate(()=>{
        const u=find('ambush-chapel-0');
        return [s._campaignFlags.has('ambush:chapel:0')&&!s._campaignFlags.has('ambush:chapel:1'),find('marcus').tile===at(-3,4),
            u?._chapelRaid,find('cato').tile===at(-5,4)];
    }),[true,true,true,true]);
    const returnDistance=await p.evaluate(async()=>{
        const {Unit}=await import('/js/Unit.js');
        const {hexDistance}=await import('/rules/hex.js');
        const tile=[at(-1,5),at(0,4),at(0,3)].find(t=>!t.unit);
        const reserve=new Unit('cavalry',s.factions.petra,tile,false,'retreat-check');
        reserve.godMode=true;
        const before=hexDistance(reserve.tile,at(-5,4));
        await logic.advanceAutomatedTurn(); // Crown -> Petra; observe retreat before the next Guard turn
        return [before,hexDistance(reserve.tile,at(-5,4)),find('cato').tile===at(-5,4)];
    });
    assert.ok(returnDistance[1]<returnDistance[0]&&returnDistance[2],JSON.stringify(returnDistance));
    console.log('✓ occupied ambush tile stays intact; raid redirects Petra toward the chapel without moving Cato');
    // The enemy still controls the throne; the final hit alone wins.
    await p.evaluate(()=>{
        logic.updateDistrictColor(at(-5,4),s.factions.guard);
        logic.updateDistrictColor(at(-5,4),s.factions.petra);
        s.turnCounter=s.turnOrder.length*18;
        find('severus').hp=200; // isolate the final attack and coda
    });
    assert.equal(await p.evaluate(()=>at(6,0).camp.id),'guard');
    await p.evaluate(async()=>{
        const {Unit}=await import('/js/Unit.js');
        const tile=[at(8,-3),at(8,3),at(8,0)].find(t=>!t.unit);
        new Unit('infantry',s.factions.guard,tile,false,'last-guard');
        s._campaignCamera.zoomAt(500,375,2);
        window.endStarted=performance.now();
    });
    assert.equal(await hit(),true);
    const wallSample=()=>p.evaluate(()=>{
        const camera=s._campaignCamera;
        const surface=document.createElement('canvas');
        surface.width=1000;surface.height=750;
        const ctx=surface.getContext('2d');
        camera.transform(ctx);camera.backdrop(ctx);
        return [...ctx.getImageData(355,155,1,1).data];
    });
    let inShadow;
    await advanceIrisSurrender(p,async(cut,line)=>{
        await noReport();
        assert.equal(await line.getAttribute('data-scene'),'battle');
        assert.equal(await p.locator('.iris-theatre-curtain').count(),0);
        if(cut==='palace-surrender') {
            assert.match(await line.locator('article p').innerText(),/放下武器，向阿德里安投降/);
            await p.waitForFunction(()=>s._campaignCamera.dawn===.18);
            inShadow=await wallSample();
            assert.deepEqual(await p.evaluate(()=>[find('agrius').camp.id,!!find('agrius')._irisRegencyCamp,
                find('agrius')._campaignEffects.some(e=>e.name==='逆旌夺心之冕')]),['crown',false,false]);
            assert.deepEqual(await p.evaluate(()=>[!!find('severus'),s.gameOver,
                s.tiles.every(t=>t.camp===s.factions.crown),s.campBorderEdges.length,
                find('last-guard').canAct,find('last-guard')._campaignTargetable,
                find('last-guard').camp.color===s.factions.neutral.color,s._campaignInputLock]),
                [false,false,true,0,false,false,true,true]);
            await p.waitForFunction(()=>{
                const [r,g,b]=samplePalaceFloor(8,-3);
                return r>g+25 && r>b+20;
            }); // ownership drawing completed without waiting for a new scene
        }
        if(cut==='regent-mercy') assert.equal(await line.locator('article b').innerText(),'马库斯');
        if(cut==='regent-defeat') assert.match(await line.locator('article p').innerText(),/你们无权审判我/);
        if(cut==='regent-death') {
            assert.equal(await line.locator('article p').textContent(),'');
            assert.equal(await line.locator('.dialogue').isVisible(),false,'silent staging does not leave an empty dialogue panel');
            assert.equal(await line.locator('[data-name="塞维鲁"]').getAttribute('aria-hidden'),'true');
            assert.equal(await line.locator('.next').getAttribute('aria-disabled'),'true');
            assert.ok(await p.evaluate(()=>s._campaignCamera.dawn<1));
            await p.evaluate(()=>{
                window.codaApproached=false;
                function sampleApproach() {
                    const scene=document.querySelector('.iris-theatre[data-scene="battle"]');
                    const camera=s._campaignCamera;
                    window.codaApproached ||= camera.view.zoom>camera.home.zoom*1.08;
                    if (scene?.dataset.cut==='regent-death') requestAnimationFrame(sampleApproach);
                }
                sampleApproach();
            });
        }
        // Cut 271 begins the easing back immediately; a loaded browser may
        // observe it after the camera has already reached home.
        if(cut==='271') assert.ok(await p.evaluate(()=>window.codaApproached),
            'camera approached the vacant throne during the silent beat');
        if(cut==='276') {
            assert.equal(await line.locator('article p').innerText(),'……他毕竟是我的叔父。');
            assert.equal(await p.evaluate(()=>s._campaignCamera.dawn),1);
            assert.notDeepEqual(await wallSample(),inShadow,'the gallery is actually repainted');
        }
    });
    await scene('dawn');
    assert.equal(await p.locator('.iris-theatre').getAttribute('data-cut'),'279');
    assert.ok(await p.evaluate(()=>performance.now()-endStarted>=2200
        && s._campaignCamera.view.zoom===s._campaignCamera.home.zoom));
    await watchBlackHandoffs();
    for(const id of ['dawn','investiture','tomb']) {
        await scene(id);
        assert.deepEqual(await p.evaluate(()=>[!!find('severus'),s.gameOver,at(6,0).camp.id]),[false,false,'crown']);
        assert.equal(await stars(),0);
        await noReport();
        assert.equal(await bossMusicPlaying(),false);
        await skip();
    }
    assert.deepEqual(await p.evaluate(()=>s.objectiveStates),{throne:'completed',treasury:'completed',petra:'failed'});
    await finishEnding();
    assert.equal(await theatreCount(),0);
    assert.equal(await stars(),1);
    assert.deepEqual(errors,[]);
    console.log('✓ the last hit neutralizes surviving guards and recolors the full palace before the three epilogues');

    for (const [id,name] of [
        ['adrian','阿德里安'],['marcus','马库斯'],['agrius','阿格利乌斯']
    ]) {
        await p.goto(battleUrl,{waitUntil:'domcontentloaded'});
        try {
            await scene('palace');
        } catch (error) {
            const info=await p.evaluate(()=>({url:location.href,scenes:[...document.querySelectorAll('.iris-theatre')].map(e=>e.dataset.scene),status:document.querySelector('#campaignResultKicker')?.textContent}));
            throw new Error('Failed to reopen the stage for '+id+': '+JSON.stringify({info,errors}),{cause:error});
        }
        const casualty=await p.evaluate(async id=>{
            window.s=(await import('/js/state.js')).gameState;
            const find=id=>s.tiles.find(t=>t.unit?.id===id)?.unit;
            const before=!!s._campaignSequence;
            const hit=()=>find(id).applyDamage(2000,{source:'true',attacker:find('severus')});
            let rescued=null;
            if(id==='marcus') {
                s._aureliaOathUsed={crown:1};
                const firstKilled=hit();
                rescued=[firstKilled,find(id)?.hp>0,s.gameOver,!!s._aureliaOathUsed.crown];
            } else {
                // In these cases isolate the already-spent rescue from lethal damage.
                s._aureliaOathUsed={crown:99};
            }
            if(id==='agrius') {
                const {setPhase,markRegentPressure,turnToRegent}=await import('/campaign/content/irisBlood/palaceRules.js');
                const regent=find('severus');
                setPhase(regent,3);
                regent.hp=200;
                markRegentPressure(s,find(id));turnToRegent(s,find(id));
                regent.applyDamage(2000,{source:'true',attacker:find('marcus')});
            }
            const killed=hit();
            return [before,killed,!!find(id),rescued];
        },id);
        assert.deepEqual(casualty,[true,true,false,id==='marcus'?[false,true,false,true]:null],id);
        await p.locator('#campaignResultOverlay.show').waitFor();
        assert.equal(await p.locator('#campaignResultKicker').innerText(),'任务失败');
        assert.equal(await p.locator('#campaignResultText').innerText(),name+'阵亡。');
        assert.deepEqual(await p.evaluate(()=>[s.gameOver,s.aiActing,!!s._campaignSequence,!!s._campaignInputLock]),[true,false,false,false]);
        assert.equal(await theatreCount(),0);
        assert.equal(await bossMusicPlaying(),false);
    }
    assert.deepEqual(errors,[]);
    console.log('✓ only Adrian, Marcus or Agrius dying ends the mission, even alongside the final hit');

    // Isolate an actual Guard attack. A second mobile guard must wait behind
    // the in-board reaction, then resume after it with no leaked cinematic lock.
    await p.emulateMedia({reducedMotion:'reduce'});
    await p.goto(battleUrl,{waitUntil:'domcontentloaded'});
    await scene('palace');
    await skip();
    for(let i=0;i<3;i++)await next();
    await p.evaluate(async()=>{
        window.s=(await import('/js/state.js')).gameState;
        window.find=id=>s.tiles.find(t=>t.unit?.id===id)?.unit;
        window.logic=await import('/js/gameLogic.js');
        const {on,emit}=await import('/js/eventBus.js');
        const {relocate,setPhase}=await import('/campaign/content/irisBlood/palaceRules.js');
        setPhase(find('severus'),2);
        window.guardOrders=[];
        on('turn:started',({campKey})=>{
            if(campKey!=='guard')return;
            const horse=find('reserve-south-horse');
            for(const {unit:u} of s.tiles)if(u?.camp===s.factions.guard)
                u.canAct=u===horse || u.id==='reserve-south-assault';
            relocate(s,horse,s.tileMap.get('-4,4'));
            horse._chapelRaid=true;
            const cato=find('cato');
            cato.hp=1; cato._shield=0; cato.rollDodge=()=>false;
            s._aureliaOathUsed={crown:99,petra:true};
        });
        on('match:combatResolved',e=>{if(e.attackerCamp===s.factions.guard)guardOrders.push(e.attackerId);});
        on('match:unitMoved',({unit})=>{if(unit.camp===s.factions.guard)guardOrders.push(unit.id);});
        window.repeatCato=()=>emit('match:unitKilled',{unitId:'cato'});
    });
    await ready();
    await p.evaluate(()=>{void logic.endTurn({skipConfirmation:true});});
    await p.waitForSelector('.iris-theatre[data-cut="168"]');
    await talk();
    await p.waitForSelector('.iris-theatre[data-cut="cato-1"]');
    assert.deepEqual(await p.evaluate(()=>[!!find('cato'),s.gameOver,s.currentCamp.id,s._campaignInputLock,
        s._campaignFlags.has('petra:catoFallen')]),[false,false,'guard',true,true]);
    await p.evaluate(()=>repeatCato());
    for(const [name,phrase] of [['塞维鲁','不堪一击'],['马库斯','闭嘴'],['阿德里安','杀上御阶']]) {
        assert.equal(await p.locator('.iris-theatre article b').innerText(),name);
        assert.ok((await p.locator('.iris-theatre article p').innerText()).includes(phrase));
        assert.equal(await p.evaluate(()=>guardOrders.includes('reserve-south-assault')),false);
        await next();
    }
    await round(2);
    assert.deepEqual(await p.evaluate(()=>[s.gameOver,!!s._campaignInputLock,guardOrders.includes('reserve-south-assault')]),
        [false,false,true]);
    assert.equal(await theatreCount(),0);
    console.log('✓ real cavalry kill: one three-line reaction before the next order, then control returns');

    for(const catoFirst of [true,false]) {
        await p.goto(battleUrl,{waitUntil:'domcontentloaded'});
        await scene('palace');
        const killed=await p.evaluate(async catoFirst=>{
            window.s=(await import('/js/state.js')).gameState;
            window.sc=(await import('/campaign/content/irisBlood/iris-16.js')).default;
            window.readProgress=(await import('/campaign/progress.js')).readProgress;
            const {setPhase}=await import('/campaign/content/irisBlood/palaceRules.js');
            const find=id=>s.tiles.find(t=>t.unit?.id===id)?.unit;
            const cato=find('cato'), boss=find('severus'), marcus=find('marcus');
            s._aureliaOathUsed={crown:99,petra:true};
            setPhase(boss,3);
            boss.hp=200;
            cato.hp=Math.floor(cato.maxHp/4);
            const order=catoFirst?[cato,boss]:[boss,cato];
            return order.map(u=>u.applyDamage(2000,{source:'true',attacker:u===boss?marcus:boss}));
        },catoFirst);
        assert.deepEqual(killed,[true,true]);
        await advanceIrisSurrender(p,async(cut,line)=>{
            if(cut==='regent-death') assert.equal(await p.evaluate(()=>s._campaignCamera.dawn),1);
            assert.doesNotMatch(await line.locator('article p').textContent(),/卡托/);
        });
        await scene('dawn');
        assert.equal(await theatreCount(),1);
        assert.ok(!(await p.locator('.iris-theatre article p').innerText()).includes('卡托'));
        assert.equal(await stars(),catoFirst?1:2);
        await noReport();
        assert.deepEqual(await p.evaluate(()=>s.objectiveStates),{throne:'completed',treasury:'failed',petra:'hidden'});
        await watchBlackHandoffs();
        for(const id of ['dawn','investiture','tomb']) {await scene(id);await skip();}
        await finishEnding();
        assert.equal(await stars(),2);
        assert.equal(await theatreCount(),0);
    }
    assert.deepEqual(errors,[]);
    console.log('✓ same-strike regent and Cato deaths in either order: two saved stars, no posthumous dialogue');

    // A fresh attempt can hear both lines again, in one low battle strip.
    // Narrow the actual third-phase selection to the two named candidates.
    await p.goto(battleUrl,{waitUntil:'domcontentloaded'});
    await scene('palace');
    await skip();
    for(let i=0;i<3;i++)await next();
    await p.evaluate(async()=>{
        window.s=(await import('/js/state.js')).gameState;
        window.find=id=>s.tiles.find(t=>t.unit?.id===id)?.unit;
        window.logic=await import('/js/gameLogic.js');
        const {on}=await import('/js/eventBus.js');
        const {setPhase}=await import('/campaign/content/irisBlood/palaceRules.js');
        setPhase(find('severus'),3);
        for (const {unit} of s.tiles) {
            if (!unit) continue;
            if (['adrian','cato','marcus','agrius','severus'].includes(unit.id)) unit._campaignCanAct=false;
            else unit.tile.unit=null;
        }
        on('turn:started',({campKey})=>{if(campKey==='guard')s.rng.setState(1);});
    });
    await ready();
    await p.evaluate(()=>{void logic.endTurn({skipConfirmation:true});});
    const box=p.locator('.iris-theatre[data-scene="battle"]');
    await p.locator('.iris-theatre[data-cut="coerced-marcus"]').waitFor();
    assert.match(await box.locator('article p').innerText(),/夺不了我的军誓/);
    assert.deepEqual(await p.evaluate(()=>['marcus','agrius'].map(id=>find(id).camp.id)),['guard','guard']);
    await box.evaluate(el=>{el.dataset.reactionTest='same';});
    await next();
    assert.equal(await box.getAttribute('data-cut'),'coerced-agrius');
    assert.equal(await box.getAttribute('data-reaction-test'),'same');
    await next();
    await round(2);
    assert.equal(await theatreCount(),0);
    assert.deepEqual(errors,[]);
    console.log('✓ fresh P3 attempt: two genuine conversions, one shared dialogue, then the Guard turn resumes');
} finally {
    await browser?.close();
    await vite.close();
}
