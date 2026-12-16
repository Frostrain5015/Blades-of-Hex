/**
 * A small Canvas2D cloth sprite atlas for the dense Griffin Gate map.
 * The WebGL flag surface is expensive to synchronously copy back into the
 * board canvas. Cache the same flag artwork in world space instead so input
 * and camera animation do not wait for a second rendering context.
 */
const WIDTH=120, HEIGHT=80, PAD=16, FRAMES=32, STRIPS=10, TAU=Math.PI*2;
const MAX_STYLES=16;
const styles=new Map();

function makeCanvas(width=WIDTH,height=HEIGHT) {
    if(typeof OffscreenCanvas==='function')return new OffscreenCanvas(width,height);
    const canvas=document.createElement('canvas');
    canvas.width=width;canvas.height=height;
    return canvas;
}

function clearFrames(style) {
    for(const sprite of style.frames.values())sprite.close?.();
    style.frames.clear();
}

function paintArt(style) {
    const {art,image,main,dark,commander}=style,c=art.getContext('2d');
    c.clearRect(0,0,WIDTH,HEIGHT);
    if (image?.complete && image.naturalWidth) c.drawImage(image,0,0,WIDTH,HEIGHT);
    else {
        const cloth=c.createLinearGradient(0,0,WIDTH,0);
        cloth.addColorStop(0,main);cloth.addColorStop(1,dark);
        c.fillStyle=cloth;c.fillRect(0,0,WIDTH,HEIGHT);
    }
    if (commander) {
        c.beginPath();
        c.moveTo(WIDTH*.64,0);c.lineTo(WIDTH,HEIGHT*.428);c.lineTo(WIDTH,HEIGHT*.646);
        c.lineTo(WIDTH*.64,HEIGHT*.218);c.closePath();
        c.fillStyle='#9f7232';c.fill();c.lineWidth=2.5;c.strokeStyle='#35230a';c.stroke();
        c.beginPath();
        c.moveTo(WIDTH*.65,0);c.lineTo(WIDTH,HEIGHT*.452);c.lineTo(WIDTH,HEIGHT*.592);
        c.lineTo(WIDTH*.65,HEIGHT*.14);c.closePath();
        const sash=c.createLinearGradient(WIDTH*.65,0,WIDTH,0);
        sash.addColorStop(0,'#ffe295');sash.addColorStop(1,'#a87825');
        c.fillStyle=sash;c.fill();
    }
    clearFrames(style);
}

function getStyle(flag) {
    const main=flag.colors?.main||'#737373',dark=flag.colors?.dark||'#4a4a4a';
    const key=[flag.flagUrl||'',main,dark,flag.commander?1:0].join('|');
    let style=styles.get(key);
    if(style)return style;
    if(styles.size>=MAX_STYLES) {
        const oldest=styles.keys().next().value;
        clearFrames(styles.get(oldest));styles.delete(oldest);
    }
    style={art:makeCanvas(),main,dark,commander:flag.commander,frames:new Map()};
    styles.set(key,style);
    if(flag.flagUrl) {
        const image=new Image();
        style.image=image;image.onload=()=>paintArt(style);image.src=flag.flagUrl;
    }
    paintArt(style);
    return style;
}

function displacement(position,phase,wind) {
    const travel=Math.pow(position,.82), primary=phase-position*7.2;
    const ripple=2*phase-position*14.5;
    return {
        x:position+.013*wind*travel*Math.sin(primary),
        y:travel*(.10*(1-.22*wind/2.5)+wind*(.072*Math.sin(primary)+.02*Math.sin(ripple))),
        light: .78*Math.cos(primary)+.22*Math.cos(ripple)
    };
}

function frameFor(style,frame,wind) {
    const key=frame+(wind>1?FRAMES:0);
    const prior=style.frames.get(key);
    if(prior)return prior;
    const phase=frame*TAU/FRAMES;
    const sprite=makeCanvas(WIDTH+PAD*2,HEIGHT+PAD*2),c=sprite.getContext('2d');
    c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';
    let left=displacement(0,phase,wind);
    for(let i=0;i<STRIPS;i++) {
        const right=displacement((i+1)/STRIPS,phase,wind);
        const x0=PAD+left.x*WIDTH,x1=PAD+right.x*WIDTH;
        const y0=PAD+left.y*HEIGHT,y1=PAD+right.y*HEIGHT;
        const dx=x1-x0,dy=y1-y0,sw=WIDTH/STRIPS;
        c.save();
        c.transform(dx/sw,dy/sw,0,1,x0,y0);
        // A tiny overlapping raster sample keeps a moving diagonal seam solid.
        const overlap=i===STRIPS-1?0:1.1;
        c.drawImage(style.art,i*sw,0,sw+overlap,HEIGHT,0,0,sw+overlap,HEIGHT);
        const shade=.10-.10*Math.min(1.4,wind)*(left.light+right.light)*.5;
        c.fillStyle=shade>=0?'rgba(0,0,0,'+shade+')':'rgba(255,255,255,'+(-shade)+')';
        c.fillRect(0,0,sw+overlap,HEIGHT);
        c.restore();
        left=right;
    }
    const image=sprite.transferToImageBitmap?.()||sprite;
    style.frames.set(key,image);
    return image;
}

export function drawCachedBattlefieldCloth(context,flags,now,wind) {
    const {a,d,e,f}=context.getTransform();
    const {width,height}=context.canvas;
    const time=now/1000*(1.75+wind*.34)*1.75;
    for(const flag of flags) {
        const sx=flag.width/WIDTH,sy=flag.height/HEIGHT;
        const x=flag.x-PAD*sx,y=flag.y-PAD*sy,w=(WIDTH+2*PAD)*sx,h=(HEIGHT+2*PAD)*sy;
        if ((x+w)*a+e<=0 || (y+h)*d+f<=0 || x*a+e>=width || y*d+f>=height)continue;
        const phase=((time+flag.phase)%TAU+TAU)%TAU;
        const index=Math.round(phase*FRAMES/TAU)%FRAMES;
        context.drawImage(frameFor(getStyle(flag),index,wind),x,y,w,h);
    }
}
