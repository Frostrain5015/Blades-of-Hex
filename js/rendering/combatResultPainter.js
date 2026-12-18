import { COMBAT_FLOAT_FONT } from '../../rules/symbols.js';

const isFiniteNumber=Number.isFinite;
const DEFAULT_OUTLINE='#22202a';
const PAD=3; // tight stroke, plus transparent sampling margin at fractional coordinates
const MAX_SPRITES=192;
const MAX_PIXELS=1_200_000; // at most 4.8 MiB of sprite pixels at RGBA8
const MAX_NEW_PER_FRAME=10;
const MAX_RASTER_DENSITY=4;
const rasterDensity=pixelScale=>Math.max(2,Math.ceil((pixelScale || 1)*1.2));
const makeKey=(density,size,baseline,fill,outline,label)=>`${density}:${size}:${baseline}:${fill}:${outline}:${label}`;

function setInk(ctx,font,baseline,fill,outline,size) {
    ctx.font=font;
    ctx.textAlign='center';
    ctx.textBaseline=baseline;
    ctx.shadowBlur=0;
    ctx.lineJoin='round';
    ctx.lineWidth=size>=19 ? 1.85 : 1.6;
    ctx.strokeStyle=outline;
    ctx.fillStyle=fill;
}

const fallbackCanvas=()=>document.createElement('canvas');

/**
 * Cache only glyph ink, never coordinates, opacity, fog or time. This changes
 * repeated per-frame stroke/fill shaping into one scaled bitmap draw per cue.
 * The caller owns composition/alpha, so active results still animate exactly
 * as before. Plain Canvas is used for consistent CJK fallback and testability.
 */
export function createCombatResultPainter({
    canvasFactory=fallbackCanvas,fonts=globalThis.document?.fonts,
    maxSprites=MAX_SPRITES,maxPixels=MAX_PIXELS,
    maxNewPerFrame=MAX_NEW_PER_FRAME
}={}) {
    const cache=new Map();
    const primedDensities=new Set();
    let scratch=null, pixels=0, density=2, newThisFrame=0;
    const clear=()=>{cache.clear();primedDensities.clear();pixels=0;};
    fonts?.addEventListener?.('loadingdone',clear);
    fonts?.addEventListener?.('loadingerror',clear);

    function beginFrame(pixelScale) {
        // Render at or above the board's backing density including critical
        // emphasis. At extreme zoom draw live instead of upscaling soft glyphs.
        density=rasterDensity(pixelScale);
        newThisFrame=0;
    }

    function drawDirect(ctx,label,x,y,fill,size,outline,scale,baseline,font) {
        ctx.save();
        ctx.translate(x,y);
        if (scale!==1) ctx.scale(scale,scale);
        setInk(ctx,font,baseline,fill,outline,size);
        ctx.strokeText(label,0,0);
        ctx.fillText(label,0,0);
        ctx.restore();
    }

    function makeSprite(label,fill,size,outline,baseline,font,quality=density) {
        if (!scratch) scratch=canvasFactory()?.getContext('2d');
        if (!scratch) return null;
        scratch.font=font;
        scratch.textAlign='center';
        scratch.textBaseline=baseline;
        const bounds=scratch.measureText(label);
        const half=bounds.width/2;
        const left=Math.floor(-Math.max(half,bounds.actualBoundingBoxLeft || 0)-PAD);
        const right=Math.ceil(Math.max(half,bounds.actualBoundingBoxRight || 0)+PAD);
        const top=Math.floor(-(isFiniteNumber(bounds.actualBoundingBoxAscent)?bounds.actualBoundingBoxAscent:size*1.4)-PAD);
        const bottom=Math.ceil((isFiniteNumber(bounds.actualBoundingBoxDescent)?bounds.actualBoundingBoxDescent:size*.55)+PAD);
        const w=right-left,h=bottom-top;
        const area=w*h*quality*quality;
        if (!(area>0 && area<=maxPixels)) return null;
        while (cache.size && (cache.size>=maxSprites || pixels+area>maxPixels)) {
            const oldest=cache.keys().next().value;
            pixels-=cache.get(oldest).area;
            cache.delete(oldest);
        }
        const canvas=canvasFactory();
        canvas.width=w*quality;canvas.height=h*quality;
        const paint=canvas.getContext('2d');
        if (!paint) return null;
        paint.setTransform(quality,0,0,quality,-left*quality,-top*quality);
        setInk(paint,font,baseline,fill,outline,size);
        paint.strokeText(label,0,0);
        paint.fillText(label,0,0);
        pixels+=area;
        return {canvas,left,top,w,h,area};
    }

    function prime(labels,pixelScale,baseline) {
        const quality=rasterDensity(pixelScale);
        const bucket=`${quality}:${baseline}`;
        if (quality>MAX_RASTER_DENSITY || maxSprites<=0 || primedDensities.has(bucket)
            || typeof globalThis.requestIdleCallback!=='function') return;
        primedDensities.add(bucket);
        globalThis.requestIdleCallback(()=>{
            // These are a few frequently reused labels, never per-unit work.
            for (const {label,fill,size} of labels) {
                const key=makeKey(quality,size,baseline,fill,DEFAULT_OUTLINE,label);
                if (cache.has(key)) continue;
                const sprite=makeSprite(label,fill,size,DEFAULT_OUTLINE,baseline,`bold ${size}px ${COMBAT_FLOAT_FONT}`,quality);
                if (sprite) cache.set(key,sprite);
            }
        });
    }

    function draw(ctx,label,x,y,fill,size,outline=DEFAULT_OUTLINE,scale=1) {
        const baseline=ctx.textBaseline;
        // Variable replay labels cannot allocate unbounded canvases. Misses over
        // quota visibly draw this frame and may cache on later frames.
        if (density>MAX_RASTER_DENSITY || label.length>32 || maxSprites<=0)
            return drawDirect(ctx,label,x,y,fill,size,outline,scale,baseline,`bold ${size}px ${COMBAT_FLOAT_FONT}`);
        const key=makeKey(density,size,baseline,fill,outline,label);
        let sprite=cache.get(key);
        if (sprite) {
            cache.delete(key);
            cache.set(key,sprite);
        } else if (newThisFrame<maxNewPerFrame) {
            newThisFrame++;
            sprite=makeSprite(label,fill,size,outline,baseline,`bold ${size}px ${COMBAT_FLOAT_FONT}`);
            if (sprite) cache.set(key,sprite);
        }
        if (!sprite) return drawDirect(ctx,label,x,y,fill,size,outline,scale,baseline,`bold ${size}px ${COMBAT_FLOAT_FONT}`);
        ctx.drawImage(sprite.canvas,x+sprite.left*scale,y+sprite.top*scale,sprite.w*scale,sprite.h*scale);
    }

    return {beginFrame,draw,prime,clear};
}
