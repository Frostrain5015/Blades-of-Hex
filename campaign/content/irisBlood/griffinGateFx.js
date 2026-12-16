// Stage 14's normal world-space board keeps input, previews, rules and
// camera ownership. Presentation only reacts to the source-of-truth snapshot.
import { registerFxLayer } from '../../../js/fxRegistry.js';
import { settings } from '../../../js/settingsRuntime.js';
import { getUnitVisualPos } from '../../../js/unitRenderer.js';
import { isFriendly } from '../../../rules/diplomacy.js';
import { HEX_NEIGHBORS } from '../../../rules/hex.js';
import { playSound } from '../../../js/audio.js';
import { animate, delay } from './sequence.js';
import { getBoardCamera } from '../../../js/boardCamera.js';
import {
    drawVaroRecall, drawVaroRecharge, drawVaroIntake, drawVaroRecast, drawVaroSeal,
    CAST_MS, WARD_RISE_MS, towerIgnition
} from './griffinVaroArt.js';
import {
    buildGateEnvelope, nearestWardEdge, drawGriffinEnergy, drawShieldFootprint,
    drawTowerFoundation, drawGateTower, frac, ease, makeGriffinArtwork, paintGriffinArtwork
} from './griffinGateArt.js';
import { mountGriffinGateHud } from './griffinGateHud.js';
import { GRIFFIN_BRIDGE_CELLS, GRIFFIN_ROADS, griffinBoard } from './griffinGateMap.js';
import { GRIFFIN_PERSONAL_SHIELD } from './griffinGateRules.js';

const motion=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
const still=()=>!!(settings.reducedMotion || motion?.matches || settings.performanceProfile==='low');
const clock=()=>performance.now();
const raiseMs=925;
const openingTowerStagger=175;
const rebuildMs=560;
const vanishMs=285;
const recallMs=810, transferAt=415, unveilAt=698;
const TAU=Math.PI*2;
const tileKey=(q,r)=>q+','+r;

function compileTerrain(tileMap) {
    const locate=coords=>tileMap.get(coords.join(','));
    return {
        bridge:GRIFFIN_BRIDGE_CELLS.map(({q,r})=>locate([q,r])).filter(Boolean),
        roads:GRIFFIN_ROADS.map(({kind,cells})=>{
            const tiles=cells.map(locate).filter(Boolean);
            const path=tiles.length>1&&typeof Path2D==='function'?new Path2D():null;
            if(path) {
                path.moveTo(tiles[0].x,tiles[0].y);
                for(let i=1;i<tiles.length;i++)path.lineTo(tiles[i].x,tiles[i].y);
            }
            return {kind,tiles,path};
        }),
        riverLabels:griffinBoard.riverLabels.map(({name,cells})=>({
            name,pose:riverLabelPose(cells.map(locate).filter(Boolean))
        }))
    };
}

function drawRoads(c,roads) {
    c.save();c.lineJoin='round';c.lineCap='round';
    for (const {kind,tiles,path} of roads) {
        if(tiles.length<2)continue;
        if(!path) {
            c.beginPath();c.moveTo(tiles[0].x,tiles[0].y);
            for(let i=1;i<tiles.length;i++)c.lineTo(tiles[i].x,tiles[i].y);
        }
        c.strokeStyle='#40312791';c.lineWidth=kind==='avenue'?9:6;
        if(path)c.stroke(path);else c.stroke();
        c.strokeStyle='#c6a383a8';c.lineWidth=kind==='avenue'?5:3;
        if(path)c.stroke(path);else c.stroke();
    }
    c.restore();
}

// Follow the river's local direction instead of imposing a horizontal label.
function riverLabelPose(points) {
    if(points.length<2)return null;
    const lengths=points.slice(1).map((p,i)=>Math.hypot(p.x-points[i].x,p.y-points[i].y));
    const half=lengths.reduce((sum,length)=>sum+length,0)/2;
    const position=distance=>{
        for(let i=0;i<lengths.length;i++){
            if(distance<=lengths[i]){
                const a=points[i], b=points[i+1], f=distance/lengths[i];
                return {x:a.x+(b.x-a.x)*f,y:a.y+(b.y-a.y)*f};
            }
            distance-=lengths[i];
        }
        return points.at(-1);
    };
    const width=Math.min(32,half), a=position(half-width),b=position(half+width);
    const angle=Math.atan2(b.y-a.y,b.x-a.x);
    return {...position(half),angle:Math.abs(angle)>Math.PI/2?angle-Math.sign(angle)*Math.PI:angle};
}
function drawRiverLabels(c,labels) {
    c.save();
    c.font='600 17px "Noto Serif SC", "Songti SC", SimSun, serif';
    c.textAlign='center';c.textBaseline='middle';
    c.fillStyle='#aec9d9';
    c.shadowColor='#162532';c.shadowBlur=2.5;
    for(const {name,pose} of labels) {
        if(!pose)continue;
        c.save();
        c.translate(pose.x,pose.y);c.rotate(pose.angle);
        c.fillText(name,0,0);
        c.restore();
    }
    c.restore();
}

function drawTramBridge(c,bridge) {
    if(bridge.length<4)return;
    const a=bridge[0], b=bridge.at(-1), length=Math.hypot(b.x-a.x,b.y-a.y);
    const deck=length*0.88;
    c.save();c.translate(a.x,a.y);c.rotate(Math.atan2(b.y-a.y,b.x-a.x));c.translate((length-deck)/2,0);
    // Timber sleepers and stone parapets, with real navigable water below.
    c.fillStyle='#1e282cc0';c.fillRect(-3,-7,deck+6,22);
    c.fillStyle='#956b47';c.fillRect(0,-10,deck,20);
    c.fillStyle='#c19f6e';c.fillRect(0,-7,deck,14);
    for(let x=4;x<deck-3;x+=6) {
        c.fillStyle='#6e5038';c.fillRect(x,-6.5,1.65,13);
    }
    for(const y of [-2.8,2.8]) {
        c.fillStyle='#544f4d';c.fillRect(0,y-.8,deck,1.6);
        c.fillStyle='#ded7c3';c.fillRect(0,y-.75,deck,.45);
    }
    for(const y of [-10,8]) {
        c.fillStyle='#dfc19a';c.fillRect(0,y,deck,2);
        c.fillStyle='#5f4a3b';
        for(let x=5;x<deck-5;x+=13)c.fillRect(x,y,1.5,2);
    }
    for(const x of [0,deck*.5,deck]) {
        c.fillStyle='#b59165';
        c.fillRect(x-2.7,-12,5.4,4.5);c.fillRect(x-2.7,8,5.4,4.5);
    }
    c.restore();
}

function paintTerrain(c,{roads,bridge,riverLabels},bridgeArtwork) {
    drawRoads(c,roads);
    if(!paintGriffinArtwork(c,bridgeArtwork))drawTramBridge(c,bridge);
    // Keep these two short labels in the native font at any camera zoom.
    drawRiverLabels(c,riverLabels);
}

function cacheBridge(bridge) {
    if(bridge.length<4)return null;
    const x=bridge.map(p=>p.x),y=bridge.map(p=>p.y),pad=15;
    return makeGriffinArtwork(Math.min(...x)-pad,Math.min(...y)-pad,Math.max(...x)+pad,Math.max(...y)+pad,
        c=>drawTramBridge(c,bridge));
}

function personalShield(c,state,boss,now,quiet) {
    if (!boss?.tile || boss.hp<=0 || !(boss._shield>0)) return;
    const from=getUnitVisualPos(boss);
    const fraction=Math.min(1,boss._shield/Math.max(1,boss._shieldMax||GRIFFIN_PERSONAL_SHIELD));
    c.save();c.lineCap='round';
    for (const [dq,dr] of HEX_NEIGHBORS) {
        const guard=state.tileMap.get(tileKey(boss.tile.q+dq,boss.tile.r+dr))?.unit;
        if (!guard || guard.hp<=0 || guard._campaignHidden || !isFriendly(state,boss.camp,guard.camp)) continue;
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
    if(hud)hud.root.style.display='none';
    const terrain=compileTerrain(state.tileMap);
    const bridgeArtwork=cacheBridge(terrain.bridge);
    let quietHudRoot=null,lastQuietHud=null;
    const foundations=state._griffinGate?.towerSites?.map(({tile})=>tile) || [];
    const track=towers.map(t=>({tower:t,hp:t.hp,tile:t.tile,spawnAt:-Infinity,
        hitAt:-Infinity,repairAt:-Infinity}));
    let scene=null,feedKey='',feeds=[],sourceWard=null,chargeAt=0,recall=null,cast=null;
    let disposed=false;
    const createZone=()=>({key:'',shape:[],active:false,riseAt:-Infinity,fallAt:-Infinity,riseMs:raiseMs});
    const outer=createZone(), barracks=createZone(), zones=[outer,barracks];
    const asTile=tile=>tile?.x!=null?tile:tile?.q!=null?state.tileMap.get(tileKey(tile.q,tile.r))
        :state.tileMap.get(Array.isArray(tile)?tile.join(','):tile);
    const realTiles=items=>(items||[]).map(asTile).filter(t=>t&&t.renderOnly!==true&&t.playable!==false);
    const keyOf=tiles=>tiles.map(t=>tileKey(t.q,t.r)).sort().join('|');

    function setZone(zone,tiles,now,first,reveal) {
        const key=keyOf(tiles);
        if (key) {
            if (key!==zone.key) zone.shape=buildGateEnvelope(tiles);
            if (!zone.active || key!==zone.key) {
                zone.riseMs=first?raiseMs:rebuildMs;
                zone.riseAt=reveal==='instant'?now-zone.riseMs
                    :reveal==='stagger'?now+(zone===outer?300:100)
                    :reveal==='recast'?now+WARD_RISE_MS:now;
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
            paintTerrain(c,terrain,bridgeArtwork);
            if(!scene)return;
            const quiet=still();
            if(hud) {
                hud.tick(now);
                if(quietHudRoot!==hud.root||lastQuietHud!==quiet) {
                    quietHudRoot=hud.root;lastQuietHud=quiet;
                    quietHudRoot.dataset.still=String(quiet);
                }
            }
            if(cast && (quiet||now-cast.start>=CAST_MS))cast=null;
            const elapsed=cast?Math.max(0,now-cast.start):0;
            const growth=zone=>quiet?1:ease(frac(now,zone.riseAt,zone.riseMs));
            const ripples=sourceWard?.active&&scene.closed
                ?drawGriffinEnergy(c,feeds,{quiet,now,start:sourceWard.riseAt+sourceWard.riseMs*.56,gain:growth(sourceWard)})
                :[];
            if(cast) {
                // Carry the last inbound streams across the hand-off, then
                // route the two outward pulses into the native ward ripples.
                if(elapsed<180) {
                    c.save();c.globalAlpha*=1-ease(elapsed/180);
                    drawVaroIntake(c,cast.origin,now-chargeAt,false,getBoardCamera(state));
                    c.restore();
                }
                drawVaroRecast(c,cast.origin,feeds,elapsed,ripples);
            }
            for (const zone of zones) {
                if(zone.active && !quiet && now<zone.riseAt)continue;
                const spread=zone.active?growth(zone):1;
                const alpha=zone.active ? .21+.79*spread : quiet ? 0 : (1-ease(frac(now,zone.fallAt,vanishMs)))*.82;
                if (alpha<=0||!zone.shape.length) continue;
                drawShieldFootprint(c,zone.shape,alpha,spread,{quiet,now,start:zone.riseAt+zone.riseMs,
                    closed:zone.active,ripples:zone===sourceWard?ripples:[]});
                if(cast&&zone===sourceWard)drawVaroSeal(c,zone.shape,elapsed);
            }
            for(const pad of foundations) {
                if(!pad._campaignReservedForTower)continue;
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
                if(!quiet && now<marker.spawnAt)return;
                if((scene.closed&&tower.hp>0)||hit>0){
                    const lift=marker.intro && !quiet?ease(frac(now,marker.spawnAt,260)):1;
                    c.save();
                    if(lift<1){c.globalAlpha*=.14+.86*lift;c.translate(0,10*(1-lift));}
                    drawGateTower(c,tower,i,{closed:scene.closed,now,quiet,hit,repair,spawn});
                    c.restore();
                }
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
            const recast=next.reveal==='recast' && previous?.recharge && !previous.closed
                && next.closed && boss?.tile && !still();
            const reveal=!previous||recast?next.reveal:null;
            if(recast)cast={start:now,origin:boss.tile};
            else if(!next.closed)cast=null;
            setZone(outer,realTiles(next.coverOuter??(next.closed?next.coveredTiles:[])),now,!previous,reveal);
            setZone(barracks,realTiles(next.coverBarracks),now,!previous,reveal);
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
                for (const [index,marker] of track.entries()) {
                    marker.tile=marker.tower.tile;marker.hitAt=-Infinity;
                    marker.intro=recast||reveal==='stagger';
                    marker.spawnAt=recast?now+towerIgnition(index)
                        :marker.intro?now+index*openingTowerStagger:reveal==='instant'?-Infinity:now;
                }
                if(reveal!=='instant')playSound('shield');
            }
            if (next.recharge&&!previous?.recharge) chargeAt=now;
            scene={...next};
            if(hud&&!previous)hud.root.style.removeProperty('display');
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
            if(cast)ends.push(cast.start+CAST_MS);
            return delay(still()?0:Math.max(0,Math.max(...ends)-clock()),signal);
        },
        dispose
    };
}
