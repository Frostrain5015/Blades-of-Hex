// Stage 14's normal world-space board keeps input, previews, rules and
// camera ownership. Presentation only reacts to the source-of-truth snapshot.
import { registerFxLayer } from '../../../js/fxRegistry.js';
import { settings } from '../../../js/settingsRuntime.js';
import { getUnitVisualPos } from '../../../js/unitRenderer.js';
import { getViewingCamp } from '../../../js/state.js';
import { isStealthUnit, isUnitVisibleToCamp } from '../../../rules/visibility.js';
import { getPresentedTileVisibilityState } from '../../../js/fogOfWar.js';
import { playSound } from '../../../js/audio.js';
import { animate, delay } from './sequence.js';
import { getBoardCamera } from '../../../js/boardCamera.js';
import {
    drawVaroRecall, drawVaroRecharge, drawVaroIntake, drawVaroRecast, drawTowerRebuildBeam,
    CAST_MS, TOWER_BUILD_MS, WARD_SCAN_START, WARD_SCAN_MS, TOWER_COLLAPSE_MS,
    QUIET_TOWER_MS, QUIET_WARD_MS, towerIgnition, towerPowerArrives, wardFalter
} from './griffinVaroArt.js';
import {
    buildGateEnvelope, buildVaroWardEnvelope, nearestWardEdge, drawGriffinEnergy, drawShieldFootprint,
    drawTowerFoundation, drawGateTower, drawTowerCollapse, frac, ease, makeGriffinArtwork, paintGriffinArtwork
} from './griffinGateArt.js';
import { mountGriffinGateHud } from './griffinGateHud.js';
import { GRIFFIN_BRIDGE_CELLS, GRIFFIN_ROADS, griffinBoard } from './griffinGateMap.js';
import { makeWardImpact, makeWardImpactQueue } from './griffinWardContact.js';

const motion=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
const still=()=>!!(settings.reducedMotion || motion?.matches || settings.performanceProfile==='low');
const clock=()=>performance.now();
const raiseMs=925;
const openingTowerStagger=175;
const recallMs=810, transferAt=415, unveilAt=698;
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

export function createGriffinGateFx(state,{towers,boss,signal}) {
    const hud=mountGriffinGateHud(state,towers,boss);
    if(hud)hud.root.style.display='none';
    const terrain=compileTerrain(state.tileMap);
    const bridgeArtwork=cacheBridge(terrain.bridge);
    let quietHudRoot=null,lastQuietHud=null;
    const foundations=state._griffinGate?.towerSites?.map(({tile})=>tile) || [];
    const track=towers.map(t=>({tower:t,hp:t.hp,tile:t.tile,spawnAt:-Infinity,
        rebuildAt:-Infinity,collapseAt:-Infinity,hitAt:-Infinity,repairAt:-Infinity}));
    let scene=null,feedKey='',feeds=[],sourceWard=null,chargeAt=0,recall=null,cast=null;
    let disposed=false;
    const createZone=()=>({key:'',shape:[],active:false,riseAt:-Infinity,quietAt:-Infinity,fallAt:-Infinity,riseMs:raiseMs});
    const outer=createZone(), barracks=createZone(), mobile=createZone(), zones=[outer,barracks,mobile];
    const hits=makeWardImpactQueue();
    function canShowTile(tile,now) {
        if (!tile||tile.unit?._campaignHidden)return false;
        if (!state.skirmishFog&&!isStealthUnit(tile.unit))return true;
        const viewer=getViewingCamp();
        return getPresentedTileVisibilityState(tile,viewer,state,now)==='visible'
            &&(!tile.unit||!isStealthUnit(tile.unit)||isUnitVisibleToCamp(tile.unit,viewer,state));
    }
    const mayShowImpact=(v,now)=>canShowTile(v.target,now)&&canShowTile(v.source,now);
    const asTile=tile=>tile?.x!=null?tile:tile?.q!=null?state.tileMap.get(tileKey(tile.q,tile.r))
        :state.tileMap.get(Array.isArray(tile)?tile.join(','):tile);
    const realTiles=items=>(items||[]).map(asTile).filter(t=>t&&t.renderOnly!==true&&t.playable!==false);
    const keyOf=tiles=>tiles.map(t=>tileKey(t.q,t.r)).sort().join('|');

    function setZone(zone,tiles,now,reveal,{preserve=false}={}) {
        const key=keyOf(tiles);
        if (key) {
            if (key!==zone.key) {
                zone.anchor=tiles[0];
                zone.shape=zone===mobile?buildVaroWardEnvelope(tiles[0],state.tileMap):buildGateEnvelope(tiles);
            }
            if (!zone.active || key!==zone.key&&!preserve) {
                zone.riseMs=reveal==='recast'?WARD_SCAN_MS:raiseMs;
                zone.riseAt=reveal==='instant'?now-zone.riseMs
                    :reveal==='stagger'?now+(zone===outer?300:100)
                    :reveal==='recast'?now+WARD_SCAN_START:now;
                zone.quietAt=reveal==='instant'?-Infinity:reveal==='recast'?now+QUIET_TOWER_MS:now;
            }
            zone.key=key;
        } else if (zone.active) {
            // Keep only this ward's retiring geometry. Nothing in this
            // branch restarts the barracks scan when the outer collapses.
            zone.fallAt=now;
        }
        zone.active=!!key;
    }

    // Inherit an active charge through a first-life retreat: keep the
    // glow on visible frames, and use the recall column while the pawn
    // is hidden. A fresh ordinary recall still charges only once landed.
    const charging=()=>scene?.recharge&&(!recall||recall.carryCharge)
        &&boss?.hp>0&&boss.tile&&!boss._campaignHidden;
    const growth=(zone,now,quiet)=>quiet?ease(frac(now,zone.quietAt,QUIET_WARD_MS)):ease(frac(now,zone.riseAt,zone.riseMs));
    let drawnFeedRipples=null,feedFrame=-Infinity;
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
            const casting=cast&&!quiet&&now<cast.start+CAST_MS;
            const elapsed=casting?Math.max(0,now-cast.start):0;
            const ripples=sourceWard?.active&&scene.closed
                ?drawGriffinEnergy(c,feeds,{quiet,now,start:sourceWard.riseAt+sourceWard.riseMs+135,
                    gain:casting?1:growth(sourceWard,now,quiet),routeGain:index=>{
                        if(casting)return ease(frac(elapsed,towerPowerArrives(index),100));
                        const marker=track[index];
                        const connected=quiet?(marker.quietAt??-Infinity)+QUIET_TOWER_MS
                            :Number.isFinite(marker.rebuildAt)?marker.rebuildAt+TOWER_BUILD_MS:marker.spawnAt+260;
                        return ease(frac(now,connected,100));
                    }})
                :[];
            if(casting) {
                // Carry the last inbound streams across the hand-off, then
                // route the two outward pulses into the native ward ripples.
                if(cast.wasCharging&&elapsed<180) {
                    c.save();c.globalAlpha*=1-ease(elapsed/180);
                    drawVaroIntake(c,cast.origin,now-chargeAt,false,getBoardCamera(state));
                    c.restore();
                }
                drawVaroRecast(c,cast.origin,feeds,elapsed,ripples);
            }
            drawnFeedRipples=ripples;feedFrame=now;
            // An empty, destroyed or still-assembling tower never exposes
            // an invisible blocker. Obsolete, now-walkable sites stay bare.
            for(const pad of foundations)
                if(pad._campaignReservedForTower)drawTowerFoundation(c,pad);
            if (charging())drawVaroIntake(c,getUnitVisualPos(boss),now-chargeAt,quiet,getBoardCamera(state));
        },181),
        registerFxLayer('underUnits',(c,now)=>{
            if(!scene || disposed)return;
            const quiet=still();
            if (charging())
                drawVaroRecharge(c,getUnitVisualPos(boss),now-chargeAt,quiet);
            if (recall) drawVaroRecall(c,recall,recall.t);
            track.forEach((marker,i)=>{
                const {tower}=marker;
                if (marker.ruinTile) {
                    const collapse=frac(now,marker.collapseAt,quiet?QUIET_WARD_MS:TOWER_COLLAPSE_MS);
                    if(collapse<1)drawTowerCollapse(c,marker.ruinTile,i,collapse,quiet,marker.ruinBuild);
                }
                if(!scene.closed||tower.hp<=0)return;
                if(Number.isFinite(marker.rebuildAt)) {
                    const timing=now-marker.rebuildAt;
                    if(!quiet)drawTowerRebuildBeam(c,tower.tile,i,timing);
                    const build=quiet?frac(now,marker.quietAt,QUIET_TOWER_MS):frac(timing,0,TOWER_BUILD_MS);
                    drawGateTower(c,tower,i,{closed:true,now,quiet,build,
                        hit:quiet?0:1-frac(now,marker.hitAt,265),repair:quiet?0:1-frac(now,marker.repairAt,450)});
                    return;
                }
                if(!quiet&&now<marker.spawnAt)return;
                const hit=quiet?0:1-frac(now,marker.hitAt,265);
                const repair=quiet?0:1-frac(now,marker.repairAt,450);
                const spawn=quiet?0:1-frac(now,marker.spawnAt,485);
                const build=marker.intro&&!quiet?frac(now,marker.spawnAt,260):1;
                drawGateTower(c,tower,i,{closed:true,now,quiet,hit,repair,spawn,build});
            });
        },183),
        registerFxLayer('wardGlass',(c,now)=>{
            if(!scene||disposed)return;
            const quiet=still();
            for (const zone of zones) {
                const progress=zone.active?growth(zone,now,quiet):1;
                const alpha=zone.active?(quiet?progress:progress>0?1:0):wardFalter(now-zone.fallAt,quiet);
                if (alpha<=0||!zone.shape.length) continue;
                if(zone===mobile) {
                    // Preserve the old Iron Guard’s gentle charge-linked breath
                    // and pawn-following motion, but render it with the soft,
                    // unoutlined glass artwork rather than a stroked line.
                    const ward=state._griffinGate?.personalWard;
                    const ratio=ward?.hp>0?Math.max(.42,ward.hp/ward.maxHp):1;
                    const pulse=quiet?1:.8+.2*Math.sin(now/400);
                    c.save();
                    if(boss?.tile===zone.anchor) {
                        const p=getUnitVisualPos(boss);
                        c.translate(p.x-zone.anchor.x,p.y-zone.anchor.y);
                    }
                    drawShieldFootprint(c,zone.shape,alpha*pulse*ratio,1,{quiet:true,now,closed:zone.active});
                    c.restore();
                } else drawShieldFootprint(c,zone.shape,alpha,quiet?1:progress,{quiet,now,
                    start:zone.riseAt+zone.riseMs+1540,closed:zone.active,ripples:zone===sourceWard&&feedFrame===now?drawnFeedRipples:undefined});
            }
        },181),
        // Surface contact sits over airborne/projectile art and pawns, below
        // result typography/fog. Paused or reordered draws still use board time.
        registerFxLayer('combatFx',(c,now)=>{
            if(scene&&!disposed)hits.draw(c,now,still(),mayShowImpact);
        },183)
    ];

    function dispose() {
        if(disposed)return;
        disposed=true;
        signal?.removeEventListener('abort',dispose);
        for(const off of layers)off();
        hits.clear();hud?.dispose();
    }

    signal?.addEventListener('abort',dispose,{once:true});
    if (signal?.aborted) dispose();
    return {
        update(next) {
            if (disposed) return;
            const now=clock(),previous=scene;
            const recast=previous&&!previous.closed&&next.closed&&boss?.tile;
            const reveal=recast?'recast':!previous?next.reveal:null;
            if(recast)cast={start:now,origin:boss.tile,wasCharging:previous.recharge};
            else if(!next.closed||cast&&now-cast.start>=CAST_MS)cast=null;
            const court=realTiles(next.coverOuter??(next.closed?next.coveredTiles:[]));
            const camp=realTiles(next.coverBarracks);
            const close=realTiles(next.varoWardTiles);
            const courtKey=keyOf(court),campKey=keyOf(camp);
            setZone(outer,court,now,reveal,{preserve:!recast&&courtKey===outer.baseKey});
            setZone(barracks,camp,now,reveal,{preserve:!recast&&campKey===barracks.baseKey});
            outer.baseKey=courtKey;barracks.baseKey=campKey;
            // The personal shield never borrows a district’s irregular contour.
            setZone(mobile,close,now,'instant');
            // Don't draw the retiring personal ring underneath the newly
            // restored tower projection; these are mutually exclusive states.
            if(recast&&!close.length)mobile.fallAt=-Infinity;
            const feedKeyNow=keyOf(realTiles(next.feedTiles));
            const ward=feedKeyNow
                ? (campKey===feedKeyNow&&barracks.active?barracks:courtKey===feedKeyNow&&outer.active?outer:null)
                : next.feedTiles==null&&outer.active?outer:null;
            const positions=(ward?.key||'')+'#'+towers.map(t=>t.tile?tileKey(t.tile.q,t.tile.r):'-').join('|');
            if (ward!==sourceWard||positions!==feedKey) {
                sourceWard=ward;
                feedKey=positions;
                feeds=ward?towers.map((tower,index)=>({tower,index,contact:nearestWardEdge(tower.tile,ward.shape)})):[];
            }
            for (const [index,marker] of track.entries()) {
                const {tower}=marker,moved=marker.tile!==tower.tile;
                const changed=previous&&(moved||marker.hp<=0)&&tower.hp>0;
                if(previous&&marker.hp>0&&tower.hp<=0) {
                    marker.collapseAt=now;
                    marker.ruinBuild=Number.isFinite(marker.rebuildAt)&&!still()?frac(now,marker.rebuildAt,TOWER_BUILD_MS):1;
                    marker.ruinTile=marker.ruinBuild>0?marker.tile:null;
                } else if(tower.hp>0&&tower.hp!==marker.hp&&!changed) {
                    if(tower.hp>marker.hp)marker.repairAt=now;
                    else marker.hitAt=now;
                }
                if(recast||changed) {
                    marker.quietAt=now;
                    marker.rebuildAt=now+(recast?towerIgnition(index):215+index*46);
                    marker.hitAt=marker.repairAt=-Infinity;
                    if(marker.ruinTile===tower.tile)marker.ruinTile=null;
                } else if(!previous) {
                    marker.intro=reveal==='stagger';
                    marker.spawnAt=marker.intro?now+index*openingTowerStagger:-Infinity;
                }
                marker.tile=tower.tile;marker.hp=tower.hp;
            }
            if (next.closed&&!previous?.closed&&reveal!=='instant')playSound('shield');
            if (next.recharge&&!previous?.recharge) chargeAt=now;
            scene={...next};
            if(hud&&!previous)hud.root.style.removeProperty('display');
            hud?.sync(scene);
        },
        shieldImpact({source,target,zone='outer',air=false,at=clock()}={}) {
            if(disposed||!scene)return false;
            const from=asTile(source),to=asTile(target);
            if(!from||!to||!canShowTile(from,at)||!canShowTile(to,at))return false;
            const receiver=zone==='varo'?mobile:zone==='barracks'?barracks:outer;
            // Retiring contours are deliberately retained: a final debit
            // may clear live coverage before its projectile visibly lands.
            const effects=makeWardImpact(from,to,receiver.shape,{air,at});
            if(!effects)return false;
            hits.push(effects);
            return true;
        },
        towerHit(tower) {
            const item=track.find(value=>value.tower===tower || value.tower.id===tower?.id || value.tower.id===tower);
            if(item)item.hitAt=clock();
        },
        async recallVaro(fromTile,toTile,commit,actionSignal=signal,{carryCharge=false}={}) {
            if (disposed || actionSignal?.aborted || !boss || boss.hp<=0) return;
            if (!fromTile || !toTile || fromTile===toTile || still()) {
                commit();
                return;
            }
            const shot=recall={from:fromTile,to:toTile,t:0,carryCharge};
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
                    if (scene?.recharge&&!carryCharge) chargeAt=clock();
                }
            }
        },
        ready({includeTowerRepairs=false}={}) {
            const quiet=still();
            if(quiet&&!includeTowerRepairs)return delay(0,signal);
            const ends=zones.filter(zone=>zone.active)
                .map(zone=>quiet?zone.quietAt+QUIET_WARD_MS:zone.riseAt+zone.riseMs);
            if(cast&&!quiet)ends.push(cast.start+CAST_MS);
            if(includeTowerRepairs)for(const marker of track) {
                if(Number.isFinite(marker.rebuildAt))ends.push(quiet?marker.quietAt+QUIET_TOWER_MS:marker.rebuildAt+TOWER_BUILD_MS);
                if(!quiet&&Number.isFinite(marker.repairAt))ends.push(marker.repairAt+450);
            }
            return delay(Math.max(0,Math.max(...ends)-clock()),signal);
        },
        dispose
    };
}
