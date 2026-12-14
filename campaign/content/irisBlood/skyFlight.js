// The palace acts are two vertical passes, never a curve between actors.
// All y coordinates are in board space. Invert the current canvas transform
// for the top edge, including manual zoom, board translation and pixel density.
import { BOARD_RULES } from '../../../rules/constants.js';
import { settings } from '../../../js/settingsRuntime.js';

const motion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
export const quietSky = () => settings.reducedMotion || settings.performanceProfile==='low' || !!motion?.matches;

export function skyPass(c, at, progress, rising) {
    const m=c.getTransform();
    const height=Math.max(96,at.y+m.f/m.d+24);
    const offset=p=>height*(rising ? p**3 : (1-p)**4);
    const y=at.y-offset(progress);
    const behind=at.y-offset(Math.max(0,progress-.32));
    return {x:at.x,y,tail:y+Math.max(-172,Math.min(172,behind-y))};
}

// The tip and its feathered wake belong to just one column. A trailing
// vertical stroke stays readable even when the head has left the viewport.
export function drawSkyRay(c,{x,y,tail},golden=false,width=10) {
    const tint=golden?'#ffbf35':'#ad57ff', line=golden?'#ffe885':'#e3acff';
    c.save();
    if (Math.abs(tail-y)>.1) {
        const wake=c.createLinearGradient(x,y,x,tail);
        wake.addColorStop(0,tint+'df'); wake.addColorStop(1,tint+'00');
        c.beginPath(); c.moveTo(x,tail); c.lineTo(x,y);
        c.strokeStyle=wake; c.lineWidth=width; c.stroke();
        c.strokeStyle=line; c.lineWidth=2.9; c.stroke();
        c.strokeStyle='#fffbec'; c.lineWidth=1.1; c.stroke();
    }
    const r=width*1.9;
    const glow=c.createRadialGradient(x,y,0,x,y,r);
    glow.addColorStop(0,'#fffbe5'); glow.addColorStop(.24,line+'d8'); glow.addColorStop(1,tint+'00');
    c.fillStyle=glow; c.fillRect(x-r,y-r,2*r,2*r);
    c.restore();
}

// Show a pair together only if the current view would hide one of them.
// Deliberately exclude the airborne segment: it must exit the viewport.
export function skyFrame(source,target,view,paddingTop=130) {
    const {logicalWidth:w,logicalHeight:h}=BOARD_RULES;
    const left=Math.min(source.x,target.x)-68, right=Math.max(source.x,target.x)+68;
    const top=Math.min(source.y,target.y)-paddingTop, bottom=Math.max(source.y,target.y)+65;
    const halfW=w/2/view.zoom, halfH=h/2/view.zoom;
    if (left>=view.x-halfW && right<=view.x+halfW && top>=view.y-halfH && bottom<=view.y+halfH) return null;
    return {x:(left+right)/2,y:(top+bottom)/2,zoom:Math.min(view.zoom,w/(right-left),h/(bottom-top))};
}
