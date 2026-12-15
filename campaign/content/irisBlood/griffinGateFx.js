// Stage 14's normal world-space board keeps input, previews, rules and
// camera ownership. Presentation only reacts to the source-of-truth snapshot.
import { registerFxLayer } from '../../../js/fxRegistry.js';
import { settings } from '../../../js/settingsRuntime.js';
import { getUnitVisualPos } from '../../../js/unitRenderer.js';
import { isFriendly } from '../../../rules/diplomacy.js';
import { hexDistance } from '../../../rules/hex.js';
import { playSound } from '../../../js/audio.js';
import { animate, delay } from './sequence.js';
import { getBoardCamera } from '../../../js/boardCamera.js';
import { drawVaroRecall, drawVaroRecharge, drawVaroIntake } from './griffinVaroArt.js';
import {
    buildGateEnvelope, nearestWardEdge, drawGriffinEnergy, drawShieldFootprint,
    drawTowerFoundation, drawGateTower, frac, ease
} from './griffinGateArt.js';
import { mountGriffinGateHud } from './griffinGateHud.js';
import { GRIFFIN_WALLS } from './griffinGateMap.js';
import { GRIFFIN_PERSONAL_SHIELD } from './griffinGateRules.js';

const motion=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
const still=()=>!!(settings.reducedMotion || motion?.matches || settings.performanceProfile==='low');
const clock=()=>performance.now();
const raiseMs=925;
const rebuildMs=560;
const vanishMs=285;
const recallMs=810, transferAt=415, unveilAt=698;
const TAU=Math.PI*2;
const tileKey=(q,r)=>q+','+r;

function compileWalls(tileMap) {
    return (GRIFFIN_WALLS||[]).map(([start,end])=>[tileMap.get(start.join(',')),tileMap.get(end.join(','))])
        .filter(([a,b])=>a&&b)
        .map(([a,b])=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2,angle:Math.atan2(b.y-a.y,b.x-a.x)+Math.PI/2}));
}

function drawWalls(c,walls) {
    c.save();c.lineJoin='round';c.lineCap='round';
    for (const {x,y,angle} of walls) {
        c.save();c.translate(x,y);c.rotate(angle);
        c.beginPath();c.moveTo(-15,3);c.lineTo(15,3);
        c.strokeStyle='#33283a9e';c.lineWidth=10;c.stroke();
        c.beginPath();c.moveTo(-15,0);c.lineTo(15,0);
        c.strokeStyle='#342924';c.lineWidth=8.6;c.stroke();
        c.strokeStyle='#9a7b5d';c.lineWidth=5.5;c.stroke();
        c.beginPath();c.moveTo(-15,-2.5);c.lineTo(15,-2.5);
        c.strokeStyle='#dac2a0c9';c.lineWidth=1.2;c.stroke();
        for (const x of [-10,-3,4,11]) {
            c.beginPath();c.moveTo(x,-2.4);c.lineTo(x,2.4);
            c.strokeStyle='#443426c7';c.lineWidth=.8;c.stroke();
        }
        for (const end of [-16,16]) {
            c.fillStyle='#b59a76';c.fillRect(end-2,-3.5,4,7);
            c.strokeStyle='#3a2b27';c.lineWidth=1;c.strokeRect(end-2,-3.5,4,7);
        }
        c.restore();
    }
    c.restore();
}

function personalShield(c,state,boss,now,quiet) {
    if (!boss?.tile || boss.hp<=0 || !(boss._shield>0)) return;
    const from=getUnitVisualPos(boss);
    const fraction=Math.min(1,boss._shield/Math.max(1,boss._shieldMax||GRIFFIN_PERSONAL_SHIELD));
    c.save();c.lineCap='round';
    for (const t of state.tiles) {
        const guard=t.unit;
        if (!guard || guard===boss || guard.hp<=0 || guard._campaignHidden
            || !isFriendly(state,boss.camp,guard.camp) || hexDistance(boss.tile,t)!==1) continue;
        const to=getUnitVisualPos(guard);
        const mx=(from.x+to.x)/2, my=(from.y+to.y)/2+10;
        c.beginPath();c.moveTo(from.x,from.y+6);
        c.quadraticCurveTo(mx,my,to.x,to.y+6);
        c.strokeStyle='#2b2220dc';c.lineWidth=5;c.stroke();
        c.strokeStyle='#d9b57bdf';c.lineWidth=2.2;c.stroke();
        c.setLineDash([1.5,4.1]);c.lineDashOffset=quiet?0:-now/190;
        c.strokeStyle='#fff1d1';c.lineWidth=1.1;c.stroke();
        c.setLineDash([]);
        c.beginPath();c.arc(to.x,to.y+1,18,.18,1.22);
        c.strokeStyle='#e8be75a3';c.lineWidth=2;c.stroke();
    }
    c.beginPath();c.arc(from.x,from.y+1,23,-Math.PI/2,-Math.PI/2+TAU*fraction);
    c.strokeStyle='#4b3224d4';c.lineWidth=3.6;c.stroke();
    c.strokeStyle='#ead095';c.lineWidth=1.7;c.stroke();
    c.restore();
}

export function createGriffinGateFx(state,{towers,boss,signal}) {
    const hud=mountGriffinGateHud(state,towers,boss);
    const walls=compileWalls(state.tileMap);
    const foundations=state.tiles.filter(t=>t._campaignReservedForTower);
    const track=towers.map(t=>({tower:t,hp:t.hp,tile:t.tile,spawnAt:-Infinity,
        hitAt:-Infinity,repairAt:-Infinity}));
    let scene=null,feedKey='',feeds=[],sourceWard=null,chargeAt=0,recall=null;
    let disposed=false;
    const createZone=()=>({key:'',shape:[],active:false,riseAt:-Infinity,fallAt:-Infinity,riseMs:raiseMs});
    const outer=createZone(), barracks=createZone(), zones=[outer,barracks];
    const asTile=tile=>tile?.x!=null?tile:tile?.q!=null?state.tileMap.get(tileKey(tile.q,tile.r))
        :state.tileMap.get(Array.isArray(tile)?tile.join(','):tile);
    const realTiles=items=>(items||[]).map(asTile).filter(t=>t&&t.renderOnly!==true&&t.playable!==false);
    const keyOf=tiles=>tiles.map(t=>tileKey(t.q,t.r)).sort().join('|');

    function setZone(zone,tiles,now,first) {
        const key=keyOf(tiles);
        if (key) {
            if (key!==zone.key) zone.shape=buildGateEnvelope(tiles);
            if (!zone.active || key!==zone.key) {
                zone.riseAt=now;
                zone.riseMs=first?raiseMs:rebuildMs;
            }
            zone.key=key;
        } else if (zone.active) {
            // Keep only this ward's retiring geometry. Nothing in this
            // branch restarts the barracks scan when the outer collapses.
            zone.fallAt=now;
        }
        zone.active=!!key;
    }

    const charging=()=>scene?.recharge&&!recall&&boss?.hp>0&&boss.tile&&!boss._campaignHidden;
    const layers=[
        registerFxLayer('ground',(c,now)=>{
            if(disposed) return;
            drawWalls(c,walls);
            if(!scene) return;
            const quiet=still();
            if(hud) {
                hud.sync(scene);
                if(hud.root.dataset.still!==String(quiet))hud.root.dataset.still=String(quiet);
            }
            const growth=zone=>quiet?1:ease(frac(now,zone.riseAt,zone.riseMs));
            const ripples=sourceWard?.active&&scene.closed
                ?drawGriffinEnergy(c,feeds,{quiet,now,start:sourceWard.riseAt+sourceWard.riseMs*.56,gain:growth(sourceWard)})
                :[];
            for (const zone of zones) {
                const spread=zone.active?growth(zone):1;
                const alpha=zone.active ? .21+.79*spread : quiet ? 0 : (1-ease(frac(now,zone.fallAt,vanishMs)))*.82;
                if (alpha<=0||!zone.shape.length) continue;
                drawShieldFootprint(c,zone.shape,alpha,spread,{quiet,now,start:zone.riseAt+zone.riseMs,
                    closed:zone.active,ripples:zone===sourceWard?ripples:[]});
            }
            for(const pad of foundations) {
                if(!scene.closed||!track.some(({tower})=>tower.hp>0&&tower.tile===pad))drawTowerFoundation(c,pad);
            }
            if (charging())drawVaroIntake(c,getUnitVisualPos(boss),now-chargeAt,quiet,getBoardCamera(state));
        },181),
        registerFxLayer('underUnits',(c,now)=>{
            if(!scene || disposed)return;
            const quiet=still();
            if (scene.phase>=2&&!scene.closed&&!boss?._campaignHidden)personalShield(c,state,boss,now,quiet);
            if (charging())
                drawVaroRecharge(c,getUnitVisualPos(boss),now-chargeAt,quiet);
            if (recall) drawVaroRecall(c,recall,recall.t);
            track.forEach((marker,i)=>{
                const {tower}=marker;
                if(tower.tile!==marker.tile) {
                    marker.tile=tower.tile;marker.spawnAt=now;marker.hitAt=-Infinity;
                }
                if (tower.hp!==marker.hp) {
                    if (tower.hp<marker.hp)marker.hitAt=now;
                    else if(tower.hp>0)marker.repairAt=now;
                    marker.hp=tower.hp;
                }
                const hit=quiet?0:1-frac(now,marker.hitAt,265);
                const repair=quiet?0:1-frac(now,marker.repairAt,450);
                const spawn=quiet?0:1-frac(now,marker.spawnAt,485);
                if((scene.closed&&tower.hp>0)||hit>0)drawGateTower(c,tower,i,{closed:scene.closed,now,quiet,hit,repair,spawn});
            });
        },183)
    ];

    function dispose() {
        if(disposed)return;
        disposed=true;
        signal?.removeEventListener('abort',dispose);
        for(const off of layers)off();
        hud?.dispose();
    }

    signal?.addEventListener('abort',dispose,{once:true});
    if (signal?.aborted) dispose();
    return {
        update(next) {
            if (disposed) return;
            const now=clock(),previous=scene;
            setZone(outer,realTiles(next.coverOuter??(next.closed?next.coveredTiles:[])),now,!previous);
            setZone(barracks,realTiles(next.coverBarracks),now,!previous);
            const feedKeyNow=keyOf(realTiles(next.feedTiles));
            const ward=feedKeyNow
                ? zones.find(zone=>zone.active&&zone.key===feedKeyNow)
                : next.feedTiles==null&&outer.active?outer:null;
            const positions=(ward?.key||'')+'#'+towers.map(t=>t.tile?tileKey(t.tile.q,t.tile.r):'-').join('|');
            if (ward!==sourceWard||positions!==feedKey) {
                sourceWard=ward;
                feedKey=positions;
                feeds=ward?towers.map((tower,index)=>({tower,index,contact:nearestWardEdge(tower.tile,ward.shape)})):[];
            }
            if (next.closed&&!previous?.closed) {
                for (const marker of track) {
                    marker.tile=marker.tower.tile;marker.spawnAt=now;marker.hitAt=-Infinity;
                }
                playSound('shield');
            }
            if (next.recharge&&!previous?.recharge) chargeAt=now;
            scene={...next};
            hud?.sync(scene);
        },
        towerHit(tower) {
            const item=track.find(value=>value.tower===tower || value.tower.id===tower?.id || value.tower.id===tower);
            if(item)item.hitAt=clock();
        },
        async recallVaro(fromTile,toTile,commit,actionSignal=signal) {
            if (disposed || actionSignal?.aborted || !boss || boss.hp<=0) return;
            if (!fromTile || !toTile || fromTile===toTile || still()) {
                commit();
                return;
            }
            const shot=recall={from:fromTile,to:toTile,t:0};
            const wasHidden=boss._campaignHidden;
            let landed=false;
            try {
                await animate(recallMs,t=>{
                    shot.t=t;
                    if (t>=155 && t<unveilAt) boss._campaignHidden=true;
                    if (t>=transferAt && !landed) {
                        landed=true;
                        commit();
                    }
                    if (t>=unveilAt&&!wasHidden) delete boss._campaignHidden;
                },actionSignal);
            } finally {
                if (!wasHidden) delete boss._campaignHidden;
                if (recall===shot) {
                    recall=null;
                    if (scene?.recharge) chargeAt=clock();
                }
            }
        },
        ready() {
            const ends=zones.filter(zone=>zone.active).map(zone=>zone.riseAt+zone.riseMs);
            return delay(still()?0:Math.max(0,Math.max(...ends)-clock()),signal);
        },
        dispose
    };
}
