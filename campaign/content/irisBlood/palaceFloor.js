// The palace is one architectural drawing in board space. Only ownership and
// fortifications are mutable; all apertures, hover and flags remain engine-owned.
import { BOARD_RULES } from '../../../rules/constants.js';
import { settings } from '../../../js/settingsRuntime.js';
import { buildHexRegionContours } from '../../../js/rendering/hexRegionContours.js';
import { drawAureliaEmblem } from '../../../js/unitBadgeRenderer.js';
import { createPalaceTerritory } from './palaceTerritory.js';

const H=BOARD_RULES.hexSize, W=H*Math.sqrt(3), TAU=Math.PI*2;
const bay=2*W;

export function palaceRegion(tiles) {
    const cells=tiles.map(t=>({q:t.q,r:t.r,center:t}));
    const path=new Path2D();
    for (const loop of buildHexRegionContours(cells,H)) {
        path.moveTo(loop[0].x,loop[0].y);
        for (let i=1;i<loop.length;i++) path.lineTo(loop[i].x,loop[i].y);
        path.closePath();
    }
    return path;
}
function stroke(c,path,color,width) {
    c.strokeStyle=color; c.lineWidth=width; c.stroke(path);
}
function surface(width,height) {
    const canvas=document.createElement('canvas');
    canvas.width=Math.ceil(width); canvas.height=Math.ceil(height);
    return canvas;
}

// One veined slab spanning the map, never a swatch restarted at every hex.
// Local seeded value noise cannot advance the match RNG or shimmer on zoom.
function marble(width,height) {
    const stone=surface(width*.74,height*.74);
    const c=stone.getContext('2d');
    const ink=c.createImageData(stone.width,stone.height);
    let seed=0x16b10;
    const field=Float32Array.from({length:128*128},()=>{
        seed=(Math.imul(seed,1664525)+1013904223)>>>0;
        return seed/4294967296-.5;
    });
    function noise(x,y) {
        const col=Math.floor(x),row=Math.floor(y);
        const a=(row&127)*128,b=((row+1)&127)*128;
        const l=col&127,r=(col+1)&127;
        let u=x-col,v=y-row;
        u=u*u*(3-2*u); v=v*v*(3-2*v);
        return (field[a+l]*(1-u)+field[a+r]*u)*(1-v)
             + (field[b+l]*(1-u)+field[b+r]*u)*v;
    }
    for (let y=0,k=0;y<stone.height;y++) {
        for (let x=0;x<stone.width;x++,k+=4) {
            const u=(x+y*.52)/64,v=(y-x*.18)/110;
            const grain=noise(x*.73,y*.73);
            const warp=noise(u*2,v*2)+noise(u*6,v*6)*.32+noise(u*17,v*17)*.09;
            const value=noise(u+warp*.45,v+warp*.26)+warp*.28+grain*.022;
            const vein=Math.max(0,1-Math.abs(value-.1)*42);
            const shade=value*29+grain*8+vein*19;
            ink.data[k]=shade>0?255:24;
            ink.data[k+1]=shade>0?229:17;
            ink.data[k+2]=shade>0?196:25;
            ink.data[k+3]=Math.abs(shade);
        }
    }
    c.putImageData(ink,0,0);
    return stone;
}

// One continuous strip of nine vaulted bays. Their mullions line up with
// every other hex in the adjacent row. Draw the opposite gallery by reflection.
function gallery(isDawn=false) {
    const tone = (night, morning) => isDawn ? morning : night;
    const width=bay*9+W, height=181;
    const canvas=surface(width*2,height*2), c=canvas.getContext('2d');
    c.scale(canvas.width/width,canvas.height/height);
    c.translate(width/2,0);
    const arch=new Path2D('M-34 144 V76 Q-34 44 0 25 Q34 44 34 76 V144 Z');
    const lead=new Path2D('M0 26 V143 M-16 143 V82 Q-16 65 0 56 Q16 65 16 82 V143 M-33 86 H33 M-33 120 H33 M-33 87 L0 120 L33 87 M-33 121 L-11 143 M33 121 L11 143');
    const pane=new Path2D('M0 57 L15 85 L0 113 L-15 85 Z');
    const glass=c.createLinearGradient(0,25,0,144);
    glass.addColorStop(0,tone('#2d2943','#c99f77')); glass.addColorStop(.58,tone('#535675','#efcc9b')); glass.addColorStop(1,tone('#20253a','#676084'));
    c.fillStyle=tone('#171825','#444553'); c.fillRect(-width/2,0,width,height);
    for (let i=-4;i<=4;i++) {
        c.save(); c.translate(i*bay,0);
        stroke(c,arch,tone('#080e1a','#191c29'),17);
        stroke(c,arch,tone('#584838','#846649'),12);
        stroke(c,arch,tone('#937658','#bf9960'),8);
        stroke(c,arch,tone('#332d37','#564d58'),6);
        c.fillStyle=glass; c.fill(arch);
        c.fillStyle=i%2?tone('#694356','#cc9278'):tone('#585281','#ab8894'); c.fill(pane);
        stroke(c,lead,tone('#1d2131','#3a3446'),3);
        stroke(c,pane,tone('#95826e','#e6bf81'),1.8);
        c.translate(0,85);
        for (let petal=0;petal<8;petal++) {
            c.rotate(TAU/8);
            c.beginPath(); c.ellipse(0,10,3.8,9,0,0,TAU);
            c.fillStyle=petal%2?tone('#585a8d','#c58883'):tone('#975963','#dca977');
            c.fill(); c.strokeStyle=tone('#282639','#645566'); c.lineWidth=1.5; c.stroke();
        }
        c.beginPath(); c.arc(0,0,5,0,TAU);
        c.fillStyle=tone('#e5b46d','#fff0b5'); c.fill();
        c.restore();
    }
    for (let i=0;i<10;i++) {
        const x=(i-4.5)*bay;
        const column=c.createLinearGradient(x-9,0,x+9,0);
        column.addColorStop(0,tone('#242333','#3e4151')); column.addColorStop(.28,tone('#73625b','#ad9075'));
        column.addColorStop(.52,tone('#53484b','#7a7073')); column.addColorStop(1,tone('#211e2c','#353643'));
        c.fillStyle=column; c.fillRect(x-9,15,18,129);
        for (const y of [15,134]) {
            c.fillStyle=tone('#75604d','#a28266'); c.fillRect(x-12,y,24,9);
            c.fillStyle=tone('#b19064','#e0b981'); c.fillRect(x-12,y+1,24,1.75);
        }
    }
    // The two stone endpiers are flush with the outermost playable hexes.
    // The dark plinth below the sill overlaps the full zigzag of the floor.
    for (const x of [-width/2,width/2-W/2+9]) {
        c.fillStyle=tone('#322d36','#4b4b58'); c.fillRect(x,10,W/2-9,137);
        for (let y=21;y<144;y+=22) {
            c.fillStyle=tone('#493f40','#75696b'); c.fillRect(x+1,y,W/2-11,19);
            c.fillStyle=tone('#715d4b','#a88a6e'); c.fillRect(x+1,y,W/2-11,1.3);
        }
    }
    for (const y of [4,146]) {
        c.fillStyle=tone('#46383a','#655554'); c.fillRect(-width/2,y,width,12);
        c.fillStyle=tone('#ab8d62','#d3ae77'); c.fillRect(-width/2,y+2,width,1.7);
        c.fillStyle=tone('#211c28','#393745'); c.fillRect(-width/2,y+6,width,4);
    }
    const shade=c.createLinearGradient(0,0,0,height);
    shade.addColorStop(0,tone('#1013228a','#171d2a68')); shade.addColorStop(.6,tone('#0e122127','#fff0b318')); shade.addColorStop(1,tone('#090e1ac2','#25293596'));
    c.fillStyle=shade; c.fillRect(-width/2,0,width,height);
    return {canvas,width,height};
}

// A low-contrast radial inlay under the throne, not a second targeting ring.
function throneInlay(tile) {
    const path=new Path2D();
    for (let i=0;i<12;i++) {
        const a=i*TAU/12,cos=Math.cos(a),sin=Math.sin(a);
        const vertex=(x,y)=>[tile.x+cos*x-sin*y,tile.y+sin*x+cos*y];
        const radius=i%2?H*1.86:H*2.35;
        path.moveTo(...vertex(23,0));
        path.bezierCurveTo(...vertex(36,-13),...vertex(radius-11,-9),...vertex(radius,0));
        path.bezierCurveTo(...vertex(radius-11,9),...vertex(36,13),...vertex(23,0));
        path.closePath();
        path.moveTo(...vertex(33,0)); path.lineTo(...vertex(radius-5,0));
    }
    return path;
}

function wovenBand(left,right) {
    // At a shared vertical edge the available height is H, not 2*H.
    // Keep both selvedges inside it, even at the joins and at the end caps.
    const inset=H*.46, stitch=W/4;
    const cloth=new Path2D(), trim=new Path2D(), weave=new Path2D();
    const start=left.x+W/2,end=right.x-W/2;
    cloth.rect(start,left.y-inset,end-start,inset*2);
    for (const side of [-1,1]) {
        for (const offset of [1.25,4]) {
            const y=left.y+side*(inset-offset);
            trim.moveTo(start,y); trim.lineTo(end,y);
        }
        weave.moveTo(start,left.y);
        for (let i=0;i<(right.q-left.q-1)*4;i++) {
            const x=start+i*stitch;
            weave.lineTo(x+stitch*.5,left.y+side*4);
            weave.lineTo(x+stitch,left.y);
        }
    }
    for (const x of [start,end]) {
        trim.moveTo(x,left.y-inset); trim.lineTo(x,left.y+inset);
    }
    return {cloth,trim,weave};
}

// The three trenches occupy one axial column. Rotating into its local basis
// makes their shared edges exactly horizontal (±W/2). Each contiguous run
// gets one flight of stairs; removal of a trench breaks just that run.
function drawStairs(c,tiles) {
    for (let first=0;first<tiles.length;) {
        const tile=tiles[first++];
        let count=1;
        while (tiles[first]?.q===tile.q && tiles[first].r===tile.r+count) {first++;count++;}
        const length=W*count;
        c.save();
        c.translate(tile.x,tile.y);
        c.rotate(-Math.PI/6); c.translate(0,-W/2);
        c.fillStyle='#322933'; c.fillRect(-14.8,0,29.6,length);
        for (let i=-2;i<=2;i++) {
            const x=i*5.45-2.6;
            c.fillStyle=i%2?'#b4a18c':'#d0bc9d'; c.fillRect(x,1,5.25,length-2);
            c.fillStyle='#fff0c994'; c.fillRect(x,1,1.1,length-2);
            c.fillStyle='#594637'; c.fillRect(x+3.9,1,1.35,length-2);
        }
        for (let i=0;i<=count;i++) {
            const y=Math.max(0,Math.min(length-3,i*W-1.5));
            c.fillStyle='#6b5039'; c.fillRect(-14.8,y,29.6,3);
            c.fillStyle='#e1bb74'; c.fillRect(-14.8,y,29.6,1);
        }
        c.restore();
    }
}

export function createPalaceFloor(state) {
    const {tiles,tileMap}=state;
    const north=tileMap.get('0,-6'), south=tileMap.get('0,6');
    const left=tileMap.get('-9,-6').x-W/2, top=north.y-H;
    const width=tileMap.get('9,6').x+W/2-left, height=south.y+H-top;
    const footprint=palaceRegion(tiles);
    const {cloth,trim,weave}=wovenBand(tileMap.get('-8,0'),tileMap.get('6,0'));
    const rosette=throneInlay(tileMap.get('6,0'));
    const slab=marble(width,height), arcade=gallery();
    let dawnArcade;
    // Three softly outlined shafts begin at the eastern high windows. Their
    // angles are fixed in board space and do not follow screen zoom or units.
    const sunWindows=[1,2,3].map(i=>{
        const x=north.x+i*bay, y=north.y-H/2-95;
        const dx=-(2.1+i*.17)*W, dy=(5.5+i*.24)*H;
        const path=(pad)=>new Path2D('M'+(x-9-pad)+' '+y+'L'+(x+9+pad)+' '+y+
            'L'+(x+dx+24+pad)+' '+(y+dy)+'L'+(x+dx-31-pad)+' '+(y+dy)+'Z');
        return {x,y,dx,dy,core:path(0),soft:path(9)};
    });
    function windowLight(c,amount) {
        if (!amount) return;
        amount*=amount; // Late, amber glints rather than a board-wide wash.
        c.save();
        for (const {x,y,dx,dy,core,soft} of sunWindows) {
            const glow=c.createRadialGradient(x,y,5,x,y,85);
            glow.addColorStop(0,'#fff0c270'); glow.addColorStop(.36,'#ffcf8536'); glow.addColorStop(1,'#efa45d00');
            c.globalAlpha=amount*.82; c.fillStyle=glow; c.fillRect(x-85,y-85,170,170);
            const streak=c.createLinearGradient(x,y,x+dx,y+dy);
            streak.addColorStop(0,'#fff1be79'); streak.addColorStop(.3,'#fbd49843');
            streak.addColorStop(.7,'#f9b87620'); streak.addColorStop(1,'#ffab6600');
            c.fillStyle=streak;
            c.globalAlpha=amount*.28; c.fill(soft);
            c.globalAlpha=amount*.71; c.fill(core);
        }
        c.restore();
    }
    const bright=new Path2D(), dark=new Path2D(), bevel=new Path2D();
    const emblems=[];
    for (const {x,y,q,r} of tiles) {
        const tone=((q-r)%3+3)%3;
        if (tone) {
            const path=tone===1 ? bright : dark;
            path.moveTo(x,y-H); path.lineTo(x+W/2,y-H/2);
            path.lineTo(x+W/2,y+H/2); path.lineTo(x,y+H);
            path.lineTo(x-W/2,y+H/2); path.lineTo(x-W/2,y-H/2);
            path.closePath();
        }
        // Only the lit face of each joint. Its dark centreline is drawn
        // once by the normal grid pass, never again from the opposite cell.
        bevel.moveTo(x-W/2+.7,y+H/2-.4);
        bevel.lineTo(x-W/2+.7,y-H/2+.4); bevel.lineTo(x,y-H+.8);
        bevel.lineTo(x+W/2-.7,y-H/2+.4);
        if (Math.abs(r)===6 && q%2===0) emblems.push({x,y});
    }
    const territory=createPalaceTerritory(state,palaceRegion);
    let forts=[],stairs;
    function refresh(now) {
        territory.refresh(now);
        if (!stairs || tiles.some((tile,i)=>forts[i]!==tile.fortification)) {
            forts=tiles.map(tile=>tile.fortification);
            stairs=tiles.filter(tile=>tile.fortification==='trench').sort((a,b)=>a.q-b.q||a.r-b.r);
        }
    }
    return {
        galleries(c,dawn=0) {
            for (const anchor of [north,south]) {
                const side=Math.sign(anchor.r);
                c.save();
                c.translate(anchor.x,anchor.y+side*(H/2-1));
                c.scale(1,-side);
                c.drawImage(arcade.canvas,-arcade.width/2,-arcade.height,arcade.width,arcade.height);
                if (dawn > 0) {
                    dawnArcade ||= gallery(true);
                    c.globalAlpha*=dawn;
                    c.drawImage(dawnArcade.canvas,-arcade.width/2,-arcade.height,arcade.width,arcade.height);
                }
                c.restore();
            }
        },
        territoryBorders:territory.borders,
        drawMovingBorders:territory.drawMovingBorders,
        floor(c,now=performance.now(),dawn=0) {
            refresh(now);
            c.save();
            c.lineJoin='round';
            // Opaque foundation under the *whole* palace. No tile can reveal
            // the backdrop through a fractional, antialiased shared edge.
            stroke(c,footprint,'#100e19cf',14);
            stroke(c,footprint,'#81634a',8.5);
            stroke(c,footprint,'#211b28',6);
            c.fillStyle='#50455f'; c.fill(footprint);
            c.save(); c.clip(footprint);
            territory.draw(c,'stone');
            c.fillStyle='#ffe6c40e'; c.fill(bright);
            c.fillStyle='#17132915'; c.fill(dark);
            c.drawImage(slab,left,top,width,height);
            const wash=c.createLinearGradient(0,top,0,top+height);
            wash.addColorStop(0,'#1c142956'); wash.addColorStop(.21,'#c7caff1f');
            wash.addColorStop(.55,'#f1bc8a0a'); wash.addColorStop(.88,'#998dc11e'); wash.addColorStop(1,'#130f2452');
            c.fillStyle=wash; c.fillRect(left,top,width,height);
            if (settings.showGrid!==false) stroke(c,bevel,'#f3d9ae3a',.85);
            c.fillStyle='#d9b46913'; c.fill(rosette);
            stroke(c,rosette,'#edc58961',1.25);
            c.fillStyle='#50204a'; c.fill(cloth);
            c.save(); c.clip(cloth); territory.draw(c,'runner'); c.restore();
            stroke(c,weave,'#f3c49045',1.3);
            stroke(c,trim,'#ddb16cce',1.2);
            drawStairs(c,stairs);
            c.globalAlpha=.31;
            for (const point of emblems) drawAureliaEmblem(c,point.x,point.y,14);
            c.restore();
            stroke(c,footprint,'#ccac76',2.2);
            stroke(c,footprint,'#f8daad',.65);
            c.restore();
            windowLight(c,dawn);
        }
    };
}
