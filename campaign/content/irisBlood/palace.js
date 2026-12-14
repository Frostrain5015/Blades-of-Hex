import { HEX_SIZE as H, LOGICAL_H as HEIGHT, LOGICAL_W as WIDTH } from '../../../js/config.js';
import { polygon, flower } from './royalFx.js';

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
            const g=c.createRadialGradient(0,0,180,0,0,815);
            g.addColorStop(0,'#705a56');g.addColorStop(.58,'#443846');g.addColorStop(1,'#111424');
            // Cover the complete viewport at every legal pan/zoom, not just the home frame.
            c.fillStyle=g;
            c.fillRect(view.x-midX-(midX+20)/view.zoom,view.y-midY-(midY+20)/view.zoom,
                (WIDTH+40)/view.zoom,(HEIGHT+40)/view.zoom);
            for (const side of [-1,1]) {
                c.save();c.scale(side,side);c.translate(128,0);
                for (let k=-7;k<=7;k++) {
                    const x=k*93;
                    c.fillStyle='#1f2130'; c.fillRect(x-35,313,70,133);
                    c.beginPath();c.moveTo(x-31,439); c.lineTo(x-31,361);c.quadraticCurveTo(x-27,333,x,313);
                    c.quadraticCurveTo(x+27,333,x+31,361); c.lineTo(x+31,439); c.closePath();
                    c.fillStyle='#32324c'; c.fill();c.strokeStyle='#8c7564';c.lineWidth=3;c.stroke();
                    c.beginPath();c.moveTo(x,315);c.lineTo(x,446);c.moveTo(x-30,382);c.lineTo(x+30,382);
                    c.strokeStyle='#6b5b58';c.lineWidth=4;c.stroke();
                    polygon(c,x,382,14,4);c.fillStyle='#986056';c.fill();
                }
                c.strokeStyle='#b9996c';c.lineWidth=2;c.strokeRect(-710,451,1420,12);
                c.restore();
            }
            c.restore();
        },
        floor(c) {
            c.save();
            for (const tile of state.tiles) {
                const {x,y,q,r}=tile;
                polygon(c,x,y,H+.29);
                const alt=(q-r)%2===0;
                c.fillStyle = tile.camp===state.factions.guard ? (alt?'#62536e':'#564963') : (alt?'#925b5c':'#855355');
                if (r===0 && q>=-8 && q<=6) c.fillStyle=tile.camp===state.factions.guard?'#532956':'#78323a';
                c.fill(); c.strokeStyle='rgba(236,212,172,.26)';c.lineWidth=.9;c.stroke();
                if (q===-9 || q===9 || r===-6 || r===6) {
                    polygon(c,x,y,H-6);c.strokeStyle='#d7bd8348';c.stroke();
                    flower(c,x,y,17,'#e1c99244');
                }
                if (r===0 && q>=-8 && q<=6) {
                    for (const dy of [-18,18]) {
                        c.fillStyle='#cfae6e9a'; c.fillRect(x-26,y+dy,52,1.8);
                    }
                }
                if (tile.fortification==='trench') {
                    for (let i=-2;i<3;i++) {
                        c.fillStyle=i%2?'#bfa37a':'#d7c6a9'; c.fillRect(x-21,y+i*7,42,5);
                        c.fillStyle='#302332';c.fillRect(x-21,y+5+i*7,42,2);
                    }
                }
            }
            c.restore();
        }
    };
}
