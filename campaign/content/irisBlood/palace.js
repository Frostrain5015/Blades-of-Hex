import { HEX_SIZE as H, LOGICAL_H as HEIGHT, LOGICAL_W as WIDTH } from '../../../js/config.js';
import { createPalaceWallArt } from './palaceWallsArt.js';
import { createPalaceFloor } from './palaceFloor.js';

const midX=WIDTH/2, midY=HEIGHT/2;
const qLimit=9, rLimit=6, hexWidth=Math.sqrt(3)*H;
const boardWidth=(2*qLimit+1+rLimit)*hexWidth;
const home={x:midX,y:midY,zoom:(WIDTH-22)/boardWidth};
const ease = p=>p*p*(3-2*p);
const lerp = (a,b,t)=>a+(b-a)*t;

const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
const minZoom=home.zoom*.8, maxZoom=home.zoom*3;

export function createPalaceCamera(state) {
    const view = {...home,dx:0,dy:0};
    const art = createPalaceFloor(state);
    let dawn = 0;
    const partitions = state._palacePartitions;
    let walls, wallRevision=-1;
    const drawWalls=partitions ? c=>{
        if(wallRevision!==partitions.revision) {
            walls=createPalaceWallArt(partitions);
            wallRevision=partitions.revision;
        }
        walls(c);
    } : null;
    // The palace is an axial rectangle, not a screen-aligned rectangle.
    // Keep the centre on the board, including its slanted left and right edges.
    // Scripted pans are intentionally not constrained by manual controls.
    function centerOn(x,y) {
        view.y=clamp(y,midY-rLimit*1.5*H,midY+rLimit*1.5*H);
        const rowCenter=midX+(view.y-midY)/Math.sqrt(3);
        view.x=clamp(x,rowCenter-qLimit*hexWidth,rowCenter+qLimit*hexWidth);
    }
    function unproject(x,y) {
        return {x:(x-midX-view.dx)/view.zoom+view.x,y:(y-midY-view.dy)/view.zoom+view.y};
    }
    return {
        view, home, unproject,
        get dawn() {return dawn;},
        setDawn(progress) {dawn=clamp(progress,0,1);},
        horizontalBleed:Math.ceil((boardWidth-WIDTH)/2),
        transform(c) {
            c.translate(midX+view.dx,midY+view.dy);c.scale(view.zoom,view.zoom);c.translate(-view.x,-view.y);
        },
        project(x,y) {
            return {x:midX+view.dx+(x-view.x)*view.zoom,y:midY+view.dy+(y-view.y)*view.zoom};
        },
        zoomAt(x,y,factor) {
            const next=clamp(view.zoom*factor,minZoom,maxZoom);
            if(next===view.zoom)return;
            const anchor=unproject(x,y);
            view.zoom=next;
            centerOn(anchor.x-(x-midX-view.dx)/next,anchor.y-(y-midY-view.dy)/next);
        },
        dragBy(dx,dy) {
            centerOn(view.x-dx/view.zoom,view.y-dy/view.zoom);
        },
        pan(from,to,p) {
            for (const prop of ['x','y','zoom']) view[prop] = lerp(from[prop],to[prop],ease(p));
        },
        reset(){Object.assign(view,home,{dx:0,dy:0});},
        backdrop(c) {
            c.save();
            c.translate(midX,midY);
            const g=c.createRadialGradient(0,0,180,0,0,785);
            g.addColorStop(0,'#413544');g.addColorStop(.64,'#201e2e');g.addColorStop(1,'#0e111e');
            // Cover the complete viewport at every legal pan/zoom, not just the home frame.
            c.fillStyle=g;
            c.fillRect(view.x-midX-(midX+20)/view.zoom,view.y-midY-(midY+20)/view.zoom,
                (WIDTH+40)/view.zoom,(HEIGHT+40)/view.zoom);
            c.restore();
            art.galleries(c,dawn);
        },
        walls:drawWalls,
        floor(c,now) {art.floor(c,now,dawn);},
        territoryBorders:art.territoryBorders,
        drawMovingBorders:art.drawMovingBorders
    };
}
