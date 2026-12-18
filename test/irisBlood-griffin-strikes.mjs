import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { launchBrowser, skipGriffinPrologue } from './lib/helpers.mjs';

const vite=await createServer({mode:'iris14-review',cacheDir:'.tmp-iris/vite-griffin-strikes',
    server:{port:0,host:'127.0.0.1',hmr:false},logLevel:'error'});
await vite.listen();
let browser;
try {
    browser=await launchBrowser();
    const page=await browser.newPage({viewport:{width:1440,height:880}});
    page.setDefaultTimeout(90000);
    const errors=[];
    page.on('pageerror',error=>{errors.push(error.message);console.error(error.message);});
    await page.goto(vite.resolvedUrls.local[0]+'iris-blood?stage=iris-14',{waitUntil:'domcontentloaded'});
    await skipGriffinPrologue(page);
    await page.evaluate(async()=>{window.s=(await import('/js/state.js')).gameState;});
    await page.waitForFunction(()=>s._griffinGate?.closed&&!s._campaignSequence&&!s._campaignInputLock);
    const result=await page.evaluate(async()=>{
        const gl=await import('/js/gameLogic.js');
        const fx=await import('/js/effects.js');
        const {on}=await import('/js/eventBus.js');
        const {frameInfo}=await import('/js/config.js');
        const {getUnitVisualPos}=await import('/js/unitRenderer.js');
        const {Unit}=await import('/js/Unit.js');
        const {canUnitOccupyTile}=await import('/rules/movement.js');
        const towers=s._griffinGate.towers;
        const land=towers.find(t=>t.sector!=='river'),frontage=towers.find(t=>t.sector==='river');
        const check=(ok,label)=>{if(!ok)throw Error(label);};
        const find=id=>s.tiles.find(t=>t.unit?.id===id).unit;
        const at=tile=>effect=>effect.x===tile.x&&effect.y===tile.y;
        const fans=[];
        on('fx:qixueSlash',e=>fans.push(e));

        // Use only legal attack hexes for this layout. Isolate each order:
        // reset the fixture's HP, never replace the tower or combat policy.
        function strike(unit,tower,kind,lethal=false) {
            const target=tower.tile, home=unit.tile;
            const from=s.tiles.find(t=>!t.unit&&canUnitOccupyTile(unit,t,s)&&gl.getAttackableTilesFrom(unit,t).includes(target));
            check(from,unit.id+' no firing hex for '+tower.siteId);
            home.unit=null; unit.tile=from; from.unit=unit;
            const roll=unit._calcFloat;
            if(kind==='fan')unit._calcFloat=()=>1;
            const power=Math.round(unit.getEffectiveAttack()*(kind==='fan'?1.35:1));
            const initial=tower.hp=lethal?1:Math.max(tower.maxHp,power+1);
            const oldTime=frameInfo.now;
            const oldFlash=fx.attackFlashes.length, oldSlash=fx.meleeSlashes.length, oldFan=fans.length;
            const oldCharge=fx.charges.length, oldRecoil=fx.recoils.length;
            check(gl.attackCityTile(unit,target),unit.id+' attack rejected');
            unit._calcFloat=roll;
            if(kind==='fan')check(!unit._berserkerQixue,'landing a tower hit consumes 泣血');
            const dx=target.x-from.x,dy=target.y-from.y;
            const along=ms=>{
                frameInfo.now=ms;
                const p=getUnitVisualPos(unit);
                return ((p.x-from.x)*dx+(p.y-from.y)*dy)/(dx*dx+dy*dy);
            };
            if(kind==='melee'||kind==='fan') {
                const c=fx.charges.at(-1);
                check(fx.charges.length===oldCharge+1&&c.unitId===unit.id,'missing charge '+unit.id);
                const approach=along(c.startTime+c.duration*.22), returned=along(c.startTime+c.duration+1);
                check(approach>.5&&Math.abs(returned)<1e-6,'lunge and return '+unit.id+': '+approach+'/'+returned);
                if(kind==='fan')check(fans.length===oldFan+1&&at(target)(fans.at(-1))&&fx.meleeSlashes.length===oldSlash,'single fan');
                else check(fans.length===oldFan&&fx.meleeSlashes.length===oldSlash+1&&at(target)(fx.meleeSlashes.at(-1)),'missing slash');
            } else {
                const [shots,update]=kind==='cannon'?[fx.projectiles,fx.updateProjectiles]:
                    kind==='rockets'?[fx.katyushaRockets,fx.updateKatyushaRockets]:
                    [fx.droneProjectiles,fx.updateDroneProjectiles];
                check(shots.length>0&&fx.charges.length===oldCharge,'wrong firing effect '+unit.id);
                const end=Math.max(...shots.map(p=>p.startTime+p.duration));
                if(kind==='cannon')check(shots.length===1&&shots[0].fromX===from.x&&shots[0].toX===target.x&&shots[0].toY===target.y,'wrong projectile');
                if(kind==='rockets')check(shots.filter(p=>p.muzzle).length===3,'missing barrage');
                if(kind==='tracer')check(shots.length>1,'missing burst');
                update(end-1);
                check(fx.attackFlashes.length===oldFlash,'early hit');
                update(end+1); update(end+2);
                check(!shots.length,'uncleared projectiles');
                if(kind==='cannon'){
                    const recoil=fx.recoils.at(-1);
                    check(fx.recoils.length===oldRecoil+1&&along(recoil.startTime+45)<0,'missing recoil');
                    along(recoil.startTime+recoil.duration+1);
                }
            }
            frameInfo.now=oldTime;
            check(fx.attackFlashes.length===oldFlash+1&&at(target)(fx.attackFlashes.at(-1)),'wrong hit '+unit.id);
            check(tower.hp===Math.max(0,initial-power)&&!unit.canAct,'damage or turn changed');
            check(unit.tile===from&&from.unit===unit&&!target.unit&&!unit.movePath,'unexpected occupation');
            from.unit=null; unit.tile=home; home.unit=unit;
            if(!lethal)tower.hp=tower.maxHp;
            else check(!target._campaignStructure,'tower still targetable');
        }
        strike(find('crown-center-screen'),land,'melee');
        strike(find('crown-center-gun'),land,'cannon');
        strike(find('crown-river-cruiser'),frontage,'cannon');
        strike(find('crown-river-destroyer'),frontage,'tracer');
        const agrius=find('agrius');
        agrius._berserkerQixue=false;
        strike(agrius,land,'melee');
        agrius.canAct=true;
        agrius._berserkerQixue=true;
        strike(agrius,land,'fan');
        // A non-roster culture unit exercises the same shared structure path.
        const vacant=s.tiles.find(t=>!t.unit&&canUnitOccupyTile('ru_katyusha',t,s));
        const rockets=new Unit('ru_katyusha',s.factions.crown,vacant,false,'rocket-probe');
        strike(rockets,land,'rockets');
        strike(find('marcus'),land,'melee',true);
        return [s._griffinGate.closed,towers.filter(t=>t.hp>0).length];
    });
    assert.deepEqual(result,[true,1]);
    assert.deepEqual(errors,[]);
    console.log('✓ tower strikes: live melee lunge/return through destruction, 泣血, cannon/ship recoil, tracer burst and rocket salvo');
} finally {
    await browser?.close();
    await vite.close();
}
