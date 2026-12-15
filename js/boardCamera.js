import { BOARD_RULES } from '../rules/constants.js';
import { BOARD_LAYOUT, axialToBoardPixel, getAuthoredBoard, getBorderlessPaintBounds, getBorderlessTrimRows, normalizeBoardLayout } from '../rules/boardLayout.js';

const {logicalWidth: W, logicalHeight: H, hexSize: HEX} = BOARD_RULES;
const clamp=(value,low,high)=>Math.max(low,Math.min(high,value));
const finite=(value,fallback)=>Number.isFinite(value) ? value : fallback;
const positive=(value,fallback)=>Number.isFinite(value) && value>0 ? value : fallback;
const lerp=(a,b,p)=>a+(b-a)*p;
const boardCameras=new WeakMap();

function rect(bounds,fallback) {
    const left=finite(bounds?.left,fallback.left),right=finite(bounds?.right,fallback.right);
    const top=finite(bounds?.top,fallback.top),bottom=finite(bounds?.bottom,fallback.bottom);
    return right>left && bottom>top ? {left,top,right,bottom} : {...fallback};
}

/**
 * Pure board-to-logical-viewport camera, also usable by the editor/cinematics.
 * Bounds describe painted world coordinates, not canvas pixels or tile centres.
 * Optional focus bounds keep the centre near a framed map within that paint.
 */
export function createBoardCamera({
    width:rawWidth=W,height:rawHeight=H,bounds,focusBounds,home:initial,
    minZoom:rawMin=1,maxZoom:rawMax=3
}={}) {
    const width=positive(rawWidth,W),height=positive(rawHeight,H);
    const mx=width/2,my=height/2;
    const area=Object.freeze(rect(bounds,{left:0,top:0,right:width,bottom:height}));
    const focus=rect(focusBounds,area);
    // If custom art is smaller than the screen, fit it rather than peeking
    // outside its painted footprint. Ordinary boards start at identity.
    const minZoom=Math.max(positive(rawMin,1),width/(area.right-area.left),height/(area.bottom-area.top));
    const maxZoom=Math.max(minZoom,positive(rawMax,3));
    const view={x:mx,y:my,zoom:1,dx:0,dy:0};

    function centre(value,offset,zoom,half,low,high,preferredLow,preferredHigh) {
        const first=low+half,last=high-half;
        const shift=offset/zoom;
        const start=clamp(preferredLow,first,last),end=clamp(preferredHigh,first,last);
        return clamp(value-shift,start,end)+shift;
    }

    function setPose(x,y,zoom,dx=view.dx,dy=view.dy) {
        const z=clamp(finite(zoom,view.zoom),minZoom,maxZoom);
        const ox=finite(dx,0),oy=finite(dy,0);
        const x1=centre(finite(x,view.x),ox,z,mx/z,area.left,area.right,focus.left,focus.right);
        const y1=centre(finite(y,view.y),oy,z,my/z,area.top,area.bottom,focus.top,focus.bottom);
        if (x1===view.x && y1===view.y && z===view.zoom && ox===view.dx && oy===view.dy) return false;
        Object.assign(view,{x:x1,y:y1,zoom:z,dx:ox,dy:oy});
        return true;
    }

    setPose(initial?.x??mx,initial?.y??my,initial?.zoom??1,initial?.dx??0,initial?.dy??0);
    const home=Object.freeze({...view});
    const unproject=(x,y)=>({
        x:view.x+(x-mx-view.dx)/view.zoom,
        y:view.y+(y-my-view.dy)/view.zoom
    });

    return {
        view,home,bounds:area,unproject,
        project(x,y) {
            return {x:mx+view.dx+(x-view.x)*view.zoom,y:my+view.dy+(y-view.y)*view.zoom};
        },
        transform(context) {
            context.translate(mx+view.dx,my+view.dy);
            context.scale(view.zoom,view.zoom);
            context.translate(-view.x,-view.y);
        },
        zoomAt(x,y,factor) {
            if (!Number.isFinite(x)||!Number.isFinite(y)||!Number.isFinite(factor)||factor<=0) return false;
            const next=clamp(view.zoom*factor,minZoom,maxZoom);
            if (next===view.zoom) return false;
            const anchor=unproject(x,y);
            return setPose(anchor.x-(x-mx-view.dx)/next,anchor.y-(y-my-view.dy)/next,next);
        },
        dragBy(dx,dy) {
            if (!Number.isFinite(dx)||!Number.isFinite(dy)) return false;
            return setPose(view.x-dx/view.zoom,view.y-dy/view.zoom,view.zoom);
        },
        pan(from,to,progress) {
            const p=clamp(finite(progress,0),0,1);
            const t=p*p*(3-2*p);
            const at=key=>{
                const a=finite(from?.[key],view[key]);
                return lerp(a,finite(to?.[key],a),t);
            };
            return setPose(at('x'),at('y'),at('zoom'),at('dx'),at('dy'));
        },
        reset() {
            return setPose(home.x,home.y,home.zoom,home.dx,home.dy);
        }
    };
}

function describeBoard(tiles,layout) {
    let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity,topology=0;
    for (const tile of tiles) {
        // The coordinate fingerprint is independent of serialised Tile
        // identity and order: a multiplayer snapshot may rebuild the grid.
        const key=Math.imul(tile.q??0,73856093)^Math.imul(tile.r??0,19349663);
        topology=(topology+Math.imul(key^(key>>>16),73244475))|0;
        if (!Number.isFinite(tile.x)||!Number.isFinite(tile.y)) continue;
        minX=Math.min(minX,tile.x);minY=Math.min(minY,tile.y);
        maxX=Math.max(maxX,tile.x);maxY=Math.max(maxY,tile.y);
    }
    // In framed maps keep the centre near actual play once zoomed in, while
    // retaining the entire original home view and clipping outside the tray.
    const focusBounds=layout===BOARD_LAYOUT.HEX && Number.isFinite(minX+minY+maxX+maxY)
        ? {left:clamp(minX-HEX*2,0,W),right:clamp(maxX+HEX*2,0,W),
            top:clamp(minY-HEX*2,0,H),bottom:clamp(maxY+HEX*2,0,H)}
        : undefined;
    return {key:[tiles.length,topology,minX,minY,maxX,maxY].join(':'),focusBounds};
}

function createMapCamera(tiles,layout,focusBounds,trimRows,authoredHome) {
    if (layout !== BOARD_LAYOUT.BORDERLESS) return createBoardCamera({focusBounds});
    const bounds = getBorderlessPaintBounds(tiles,BOARD_RULES,trimRows);
    const minZoom = Math.max(W/(bounds.right-bounds.left), H/(bounds.bottom-bounds.top));
    const home = authoredHome ? {...authoredHome,zoom:minZoom}
        : {x:(bounds.left+bounds.right)/2,y:(bounds.top+bounds.bottom)/2,zoom:minZoom};
    return createBoardCamera({bounds,home,minZoom});
}

/** Content-authored cameras take priority; ordinary cameras are client-only. */
export function getBoardCamera(state) {
    if (!state) return null;
    if (state._campaignCamera) return state._campaignCamera;
    const {tiles,tileMap}=state;
    if (!tiles?.length) {
        boardCameras.delete(state);
        return null;
    }
    const layout=normalizeBoardLayout(state.boardLayout),trimRows=getBorderlessTrimRows(state);
    const homeCell=getAuthoredBoard(state)?.cameraHome;
    const homeKey=Number.isInteger(homeCell?.q)&&Number.isInteger(homeCell.r)
        ? `${homeCell.q},${homeCell.r}` : '';
    const previous=boardCameras.get(state);
    if (previous?.tiles===tiles && previous.tileMap===tileMap && previous.layout===layout && previous.trimRows===trimRows && previous.homeKey===homeKey) return previous.camera;
    const {key,focusBounds}=describeBoard(tiles,layout);
    const mode=[state.gameMode,state.campaignId,state.scenarioId,state.standardMapId,!!state._replayMode].join(':');
    const camera=previous?.key===key && previous.layout===layout && previous.mode===mode && previous.trimRows===trimRows && previous.homeKey===homeKey
        ? previous.camera : createMapCamera(tiles,layout,focusBounds,trimRows,homeKey ? axialToBoardPixel(homeCell.q,homeCell.r) : null);
    boardCameras.set(state,{tiles,tileMap,layout,key,mode,trimRows,homeKey,camera});
    return camera;
}

/** Clear the generic camera at a real match reset; snapshots must keep it. */
export function resetBoardCamera(state) {
    if (state) boardCameras.delete(state);
}
