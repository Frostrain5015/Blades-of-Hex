import test from 'node:test';
import assert from 'node:assert/strict';
import {
    BOARD_LAYOUT, axialToBoardPixel, getDefaultBoardPaintBounds, getBorderlessPaintBounds, getPlayableBoardCoordinates,
    getViewportHexCoordinates, isBoardCoordinatePlayable, isPointInBoardHex, isValidBoardDimensions
} from '../rules/boardLayout.js';
import { BOARD_RULES } from '../rules/constants.js';
import { createDefaultLevel, normalizeLevel, validateLevel } from '../campaign/runtime/schema.js';
import { drawMapPlaceNames } from '../campaign/runtime/mapPlaceNames.js';
import { pruneLevelToBoard } from '../campaign/editor/boardModel.js';
import { getBoardCamera } from '../js/boardCamera.js';

const {logicalWidth:W,logicalHeight:H}=BOARD_RULES;
const dimensionBoard=(columns,rows)=>({layout:BOARD_LAYOUT.BORDERLESS, dimensions:{columns,rows}});
const mapKey=({q,r})=>q+','+r;
const pixel=({q,r})=>({q,r,...axialToBoardPixel(q,r)});

test('custom borderless boards have exact staggered dimensions and Stage 14 locations',()=>{
    for(const [columns,rows] of [[19,13],[21,15],[20,14],[5,5],[31,31]]) {
        const board=dimensionBoard(columns,rows);
        const coords=getPlayableBoardCoordinates(board);
        assert.equal(coords.length,columns*rows);
        const keys=new Set(coords.map(mapKey));
        assert.equal(keys.size,columns*rows);
        for(let r=-18;r<=18;r++)for(let q=-30;q<=30;q++)
            assert.equal(isBoardCoordinatePlayable(board,q,r),keys.has(q+','+r),q+','+r);
    }
    const stage=dimensionBoard(19,13);
    for(const [q,r] of [[-7,0],[-7,3],[1,-4],[-1,0],[-2,4],[4,0],[8,-1],[9,-1],[12,-6],[-12,6]])
        assert.ok(isBoardCoordinatePlayable(stage,q,r),q+','+r);
    assert.equal(isBoardCoordinatePlayable(stage,10,-1),true);
    assert.equal(isBoardCoordinatePlayable(stage,11,-1),false);
    assert.equal(isBoardCoordinatePlayable(stage,0,7),false);
    assert.equal(isBoardCoordinatePlayable(stage,1.5,0),false);
    assert.equal(isBoardCoordinatePlayable(dimensionBoard(21,15),14,-7),true);
    assert.equal(isBoardCoordinatePlayable(dimensionBoard(21,15),15,-7),false);
});

test('place names on an extended borderless map anchor to their real outer hexes',()=>{
    const board=dimensionBoard(21,15);
    board.placeNames=[{q:14,r:-7,text:'东哨'},{q:-10,r:0,text:'西哨'}];
    const tileMap=new Map(getPlayableBoardCoordinates(board).map(pixel).map(tile=>[mapKey(tile),tile]));
    const draws=[];
    drawMapPlaceNames({
        save(){}, restore(){}, measureText(){return {width:30};},
        fillText(label,x,y){draws.push([label,x,y]);}
    },board,tileMap);
    assert.deepEqual(draws.map(([label,x])=>[label,x]),[
        ['东哨',tileMap.get('14,-7').x],['西哨',tileMap.get('-10,0').x]
    ]);
    assert.ok(draws[0][1]>W && draws[1][1]<0);
});

test('config import, authoring validation and board resize agree on custom bounds',()=>{
    const raw=createDefaultLevel();
    Object.assign(raw.board,dimensionBoard(19,13));
    raw.board.cities.push({q:4,r:0,radius:2,districtId:6,camp:'player1'},{q:8,r:-1,radius:1,districtId:7,camp:'player1'});
    raw.board.terrain.push({q:9,r:-1,type:'forest'},{q:12,r:-6,type:'mountain'});
    const level=normalizeLevel(JSON.parse(JSON.stringify(raw)));
    assert.deepEqual(level.board.dimensions,{columns:19,rows:13});
    assert.equal(validateLevel(level).errors.length,0);
    level.board.terrain.push({q:11,r:-1,type:'forest'});
    level.board.placeNames.push({q:11,r:-1,text:'越界地名'});
    assert.match(validateLevel(level).errors.join(' '),/超出棋盘|越界/);
    pruneLevelToBoard(level);
    assert.deepEqual(level.board.terrain,raw.board.terrain);
    assert.deepEqual(level.board.placeNames,[]);
    for(const dimensions of [{columns:32,rows:13},{columns:19,rows:4},{columns:19.5,rows:13},{columns:'19',rows:13}]) {
        assert.equal(isValidBoardDimensions(dimensions),false);
        assert.match(validateLevel({...level,board:{...level.board,dimensions}}).errors.join(' '),/dimensions/);
    }
    assert.match(validateLevel({...level,board:{...level.board,layout:'hex'}}).errors.join(' '),/仅适用于无边框/);
    assert.match(validateLevel({...level,board:{...level.board,axialBounds:{q:9,r:6}}}).errors.join(' '),/不能同时/);
});

test('full fitted world and constrained pan stay painted; old borderless layout remains identical',()=>{
    const legacy={layout:'borderless'};
    const legacyTiles=getPlayableBoardCoordinates(legacy).map(pixel);
    assert.deepEqual(getBorderlessPaintBounds(legacyTiles),getDefaultBoardPaintBounds());
    assert.equal(getBoardCamera({boardLayout:'borderless',tiles:legacyTiles}).home.zoom,1);
    for (const [columns,rows] of [[19,13],[21,15],[31,31],[5,31]]) {
        const tiles=getPlayableBoardCoordinates(dimensionBoard(columns,rows)).map(pixel);
        const bounds=getBorderlessPaintBounds(tiles);
        const visual=getViewportHexCoordinates({includePartial:true,bounds}).map(pixel);
        const cam=getBoardCamera({boardLayout:'borderless',tiles});
        assert.deepEqual(cam.bounds,bounds);
        assert.ok(cam.view.zoom<1);
        const epsilon=1e-6;
        for(const tile of tiles) {
            const p=cam.project(tile.x,tile.y);
            const halfW=Math.sqrt(3)*BOARD_RULES.hexSize/2*cam.home.zoom;
            const halfH=BOARD_RULES.hexSize*cam.home.zoom;
            assert.ok(p.x-halfW>=-epsilon && p.x+halfW<=W+epsilon && p.y-halfH>=-epsilon && p.y+halfH<=H+epsilon);
        }
        cam.zoomAt(W/2,H/2,20);
        for (const dx of [-99999,99999]) for (const dy of [-99999,99999]) {
            cam.dragBy(dx,dy);
            for (const x of [0,W]) for(const y of [0,H]) {
                const at=cam.unproject(x,y);
                assert.ok(at.x>=bounds.left-epsilon && at.x<=bounds.right+epsilon);
                assert.ok(at.y>=bounds.top-epsilon && at.y<=bounds.bottom+epsilon);
                assert.ok(visual.some(tile=>isPointInBoardHex(at.x,at.y,tile)),x+','+y);
            }
        }
    }
});
