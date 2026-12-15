import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { launchBrowser } from './lib/helpers.mjs';

const vite=await createServer({server:{host:'127.0.0.1',port:0,hmr:false},logLevel:'error'});
await vite.listen();
let browser;
try {
    browser=await launchBrowser();
    const page=await browser.newPage();
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(vite.resolvedUrls.local[0],{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>document.querySelector('#canvasStage')?.dataset.renderBackend);
    const proof=await page.evaluate(async()=>{
        const {gameState:s,resetGameState,configureSkirmishState}=await import('/js/state.js');
        const {initMap,getAttackableTiles,getMovableTiles,attackCityTile,updateDistrictColor,executeAirCommand}=await import('/js/gameLogic.js');
        const {Unit}=await import('/js/Unit.js');
        const {installCampaignCombat}=await import('/rules/campaignCombat.js');
        resetGameState();
        configureSkirmishState({playerCount:2});
        s.commanderPhase='done';
        initMap();
        const crown=s.factions.player1,guard=s.factions.player2;
        s.currentCamp=crown;
        const tile=(q,r)=>s.tileMap.get(q+','+r);
        for(const [q,r] of [[0,0],[1,0],[2,0],[0,1],[0,2],[-1,0]]) {
            const at=tile(q,r);at.unit=null;at.surface='land';at.isPort=false;at.isCity=false;at.isUrban=false;
        }
        const sea=tile(0,0),dock=tile(1,0),cruise=tile(2,0),city=tile(-1,0),land=tile(0,1);
        for(const at of [sea,dock,cruise])at.surface='deepWater';
        city.isCity=true;city.camp=guard;city.hp=0;city.maxHp=250;
        const destroyer=new Unit('destroyer',crown,dock,false,'destroyer-probe');
        const cruiser=new Unit('warship',crown,cruise,false,'cruiser-probe');
        const gun=new Unit('archer',crown,land,false,'coastal-gun-probe');
        const defender=new Unit('infantry',guard,city,false,'shielded-unit-probe');
        const tower=sea._campaignStructure={tile:sea,hp:85,maxHp:85};
        let closed=true;
        const stop=installCampaignCombat(s,{
            protects:(at,u)=>closed && at===city && (!u || u.camp===guard),
            canDamageStructure:(tower,source)=>source.sourceCampKey==='player1',
            damageStructure:(tower,dmg)=>{tower.hp=Math.max(0,tower.hp-dmg);if(!tower.hp)closed=false;}
        });
        const previews=[destroyer,cruiser,gun].map(unit=>getAttackableTiles(unit).includes(sea));
        const blocked=[destroyer,cruiser].map(unit=>getMovableTiles(unit).includes(sea));
        const initial=defender.hp;
        defender.applyDamage(9000,{source:'true',attacker:gun});
        updateDistrictColor(city,crown,gun);
        const protection=[defender.hp===initial,city.camp===guard];
        const a=attackCityTile(destroyer,sea);
        const remaining=tower.hp;
        const b=attackCityTile(cruiser,sea);
        const outcome=[a,b,remaining,tower.hp,closed,destroyer.tile===dock,cruiser.tile===cruise,
            !destroyer.canAct && !cruiser.canAct,!getAttackableTiles(gun).includes(sea)];
        tower.hp=1;
        closed=true;
        land.isCity=true;land.camp=crown;land.hp=250;land.maxHp=250;
        land.installation={type:'airfield',status:'ready',airCommandReadyRound:{}};
        s.mechanics.airCommands=true;s.playerGold.player1=100;
        const bomb=executeAirCommand('bombing',land,sea);
        const air=[bomb,tower.hp,closed,defender.hp===initial,city.camp===guard];
        stop();
        return {previews,blocked,protection,outcome,air};
    });
    assert.deepEqual(proof.previews,[true,true,true]);
    assert.deepEqual(proof.blocked,[false,false]);
    assert.deepEqual(proof.protection,[true,true]);
    assert.deepEqual(proof.outcome,[true,true,40,0,false,true,true,true,true]);
    assert.deepEqual(proof.air,[true,0,false,true,true]);
    assert.deepEqual(errors,[]);
    console.log('✓ actual shore and sea targeting, two ordinary naval hits, and no shield piercing by true damage, capture or final tower AoE');
} finally {
    await browser?.close();
    await vite.close();
}
