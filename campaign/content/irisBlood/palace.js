import { HEX_SIZE as H, LOGICAL_H as HEIGHT, LOGICAL_W as WIDTH } from '../../../js/config.js';
import { polygon, flower } from './royalFx.js';

const midX=WIDTH/2, midY=HEIGHT/2;
const home={x:midX,y:midY,zoom:(WIDTH-22)/(25*Math.sqrt(3)*H)};
const ease = p=>p*p*(3-2*p);
const lerp = (a,b,t)=>a+(b-a)*t;

export function createPalaceCamera(state) {
    const view = {...home,dx:0,dy:0};
    // All placement, combat and hit tests continue using logical board pixels.
    // Only the presentation map is fitted; a q/r rectangle is NOT a hex disk.
    return {
        view, home,
        transform(c) {
            c.translate(midX+view.dx,midY+view.dy);c.scale(view.zoom,view.zoom);c.translate(-view.x,-view.y);
        },
        unproject(x,y) {
            return {x:(x-midX-view.dx)/view.zoom+view.x,y:(y-midY-view.dy)/view.zoom+view.y};
        },
        pan(from,to,p) {
            for (const prop of ['x','y','zoom']) view[prop] = lerp(from[prop],to[prop],ease(p));
        },
        reset(){Object.assign(view,home,{dx:0,dy:0});},
        backdrop(c) {
            c.save();
            c.fillStyle='#141520'; c.fillRect(-1200,-900,3400,2700);
            c.translate(midX,midY);
            const g=c.createRadialGradient(0,0,180,0,0,815);
            g.addColorStop(0,'#705a56');g.addColorStop(.58,'#443846');g.addColorStop(1,'#111424');
            c.fillStyle=g;c.fillRect(-950,-650,1900,1300);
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
