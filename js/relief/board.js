import {buildCoastTopology} from '../../rules/surfaces.js';
import {buildTerrainTopology} from '../../rules/terrainTopology.js';
import {buildRiverTopology} from '../../rules/hydrography.js';
import {buildHexRegionContours} from '../rendering/hexRegionContours.js';
import {HEX_SIZE} from '../canvasRuntime.js';
import {key,mask,R} from './ink.js';
import {snapshot} from './materials.js';
import {cx,cy,width,height} from './model.js';
import {drawFloor} from './floor.js';
import {landmarks} from './landmarks.js';
import {walls} from './walls.js';

const scale=HEX_SIZE/R;
let cache, failed;
function project(state,palace,source) {
    const center=state.tileMap.get('0,0');
    const left=palace?center.x-cx*scale:Math.min(...source.map(t=>t.x))-HEX_SIZE;
    const top=palace?center.y-cy*scale:Math.min(...source.map(t=>t.y))-HEX_SIZE;
    const tiles=source.map(t=>{
        const tile={q:t.q,r:t.r,x:(t.x-left)/scale,y:(t.y-top)/scale,
            terrain:t.terrain||t.sourceTile?.terrain||'plains',surface:t.surface||'land',
            owner:t.camp?.id,camp:t.camp?.colorId||'gray',districtId:t.districtId,
            isUrban:t.isUrban,isCity:t.isCity,isVillage:t.isVillage,isPort:t.isPort,
            urbanCenterKey:t.urbanCenterKey,cityRadius:t.cityRadius,hp:t.hp,maxHp:t.maxHp,
            fortification:t.fortification,installation:t.installation,
            built:!!(t.isUrban||t.isVillage||t.fortification||t.installation)};
        tile.path=mask([tile]);
        return tile;
    }).sort((a,b)=>a.y-b.y||a.x-b.x);
    const byKey=new Map(tiles.map(t=>[key(t),t]));
    const b={tiles,byKey,left,top,tileMap:byKey,hexSize:R,
        width:palace?width:Math.ceil(Math.max(...tiles.map(t=>t.x))+R),
        height:palace?height:Math.ceil(Math.max(...tiles.map(t=>t.y))+R),
        riverTopology:state.riverTopology||buildRiverTopology([],[]),
        ports:state.ports||[],roads:[],bridge:[],broken:[]};
    if(b.width*b.height>22000000||Math.max(b.width,b.height)>8192)throw Error('Board exceeds relief canvas budget');
    if(palace){
        b.footprint=new Path2D();
        for(const loop of buildHexRegionContours(tiles.map(t=>({q:t.q,r:t.r,center:t})),R)){
            for(const p of loop)b.footprint.lineTo(p.x,p.y);
            b.footprint.closePath();
        }
    }else{
        b.terrainTopology=buildTerrainTopology(tiles,byKey);
        b.coasts=buildCoastTopology(tiles,byKey);
    }
    return b;
}
function palaceImage(b,sun) {
    const canvas=document.createElement('canvas');
    canvas.width=width;canvas.height=height;
    const c=canvas.getContext('2d');
    c.lineJoin=c.lineCap='round';
    drawFloor(c,b,sun,'ground');
    landmarks(c,b,false);
    return canvas;
}

// Only material changes invalidate the illustration. Units and fog stay live.
function damage(t){return !t.maxHp?0:t.hp===0?1:t.hp/t.maxHp<.45?2:3;}
function unchanged(p,t){
    return p.tile===t && p.camp===t.camp && p.damage===damage(t)
        && p.fort===t.fortification && p.installation===t.installation?.status
        && p.terrain===t.terrain && p.surface===t.surface;
}
// The painter stays stable across frames so Pixi can reuse its terrain texture.
export function prepareBoard(state,camera,visualGrid){
    if(!state.tiles.length||failed===state.tiles)return null;
    const partitions=state._palacePartitions;
    // Edge cells extend the painted coastline, never the playable map.
    const source=partitions?state.tiles:(visualGrid?.tiles||state.tiles);
    const sun=camera?.dawn>=.5;
    try{
        if(!cache||cache.sun!==sun||cache.partitions!==partitions||cache.rivers!==state.riverTopology
            ||cache.inputs.length!==source.length||!source.every((t,i)=>unchanged(cache.inputs[i],t))){
            cache=null;
            const b=project(state,partitions,source);
            const image=partitions?palaceImage(b,sun):snapshot(b);
            const inputs=source.map(t=>({tile:t,camp:t.camp,damage:damage(t),fort:t.fortification,
                installation:t.installation?.status,terrain:t.terrain,surface:t.surface}));
            const paint=ctx=>ctx.drawImage(image,b.left,b.top,b.width*scale,b.height*scale);
            cache={b,paint,inputs,sun,partitions,rivers:state.riverTopology};
        }
        const {b}=cache;
        if(partitions && cache.revision!==partitions.revision){
            const edge=({a,b:z})=>({a:b.byKey.get(key(a)),b:b.byKey.get(key(z))});
            b.partitions={walls:partitions.walls.map(edge),doors:partitions.doors.map(edge)};
            const layer=document.createElement('canvas');
            layer.width=width;layer.height=height;
            walls(layer.getContext('2d'),b);
            cache.wallLayer=layer;
            cache.revision=partitions.revision;
        }
        return cache.paint;
    }catch(error){
        failed=state.tiles;cache=null;
        console.warn('[board-beta] Falling back to classic board',error);
        return null;
    }
}
export function drawWalls(ctx){
    if(!cache?.wallLayer)return;
    const {b,wallLayer}=cache;
    ctx.drawImage(wallLayer,b.left,b.top,width*scale,height*scale);
}
