import {mask,paper,wash} from './ink.js';

import {drawRange} from './peaks.js';
import {drawWoods} from './grove.js';
import {ground,fringes} from './margins.js';
import {drawWater} from './tide.js';
import {groundTerritory} from './territory.js';
import {drawPrairie,apron,roads} from './meadow.js';
import {wall,settlement} from './town.js';
import {trenches,installation,airstrip} from './works.js';
import {spans,channels,riverCrossings,harbors} from './crossings.js';

function relief(c,b,territory) {
    const layer=document.createElement('canvas');
    layer.width=b.width;layer.height=b.height;
    const brush=layer.getContext('2d');
    brush.lineJoin=brush.lineCap='round';
    const land=mask(b.tiles.filter(t=>t.surface==='land'));
    drawPrairie(brush,b);
    ground(brush,b);
    for(const t of b.tiles) {
        if(t.surface!=='land'||t.terrain==='plains')continue;
        const woods=t.terrain==='forest';
        wash(brush,t.x-13,t.y-18,104,94,woods?'#c2cd7297':'#fadaaeaa',-.34);
        wash(brush,t.x+21,t.y+13,105,68,woods?'#294931b0':'#684839a6',.32);
    }
    if(territory==='ground')groundTerritory(brush,b);
    const saplings=fringes(brush,b);
    const {mountain,forest}=b.terrainTopology;
    const cells=type=>b.tiles.filter(t=>t.surface==='land'&&t.terrain===type);
    drawRange(brush,cells('mountain'),mountain.links,b.byKey);
    drawWoods(brush,cells('forest'),forest.links,b.byKey,saplings);
    c.save();c.clip(land);c.drawImage(layer,0,0);c.restore();
    layer.width=layer.height=1;
}
function drawAprons(c,b,territory) {
    if(territory!=='ground') {
        for(const t of b.tiles)if(t.built)apron(c,t);
        return;
    }
    // Paving is added above the natural relief but is still ground, not masonry.
    // Reapply the same pigment only to these apron pixels; roofs, walls,
    // road markings, and bridges have not been drawn yet.
    const layer=document.createElement('canvas');
    layer.width=b.width;layer.height=b.height;
    const paving=layer.getContext('2d');
    for(const t of b.tiles)if(t.built)apron(paving,t);
    paving.globalCompositeOperation='source-atop';
    groundTerritory(paving,b);
    c.drawImage(layer,0,0);
    layer.width=layer.height=1;
}
export function snapshot(b,territory='ground') {
    const {tiles,width,height}=b;
    const canvas=document.createElement('canvas');
    canvas.width=width;canvas.height=height;
    const c=canvas.getContext('2d'),all=mask(tiles);
    c.lineJoin=c.lineCap='round';

    relief(c,b,territory);
    if(b.coasts.length||tiles.some(t=>t.surface!=='land'))drawWater(c,b);
    drawAprons(c,b,territory);
    c.save();c.clip(mask(tiles.filter(t=>t.surface==='land')));roads(c,b);c.restore();
    channels(c,b);
    wall(c,b,false);
    for(const t of tiles)if(t.isVillage||t.isUrban)settlement(c,t);
    wall(c,b,true);
    spans(c,b);riverCrossings(c,b);harbors(c,b);
    for(const t of tiles)if(t.installation&&!t.unit)airstrip(c,t);
    trenches(c,b);
    for(const t of tiles){
        if(t.fortification==='flak')installation(c,t,b);
    }
    paper(c,all,.119);
    return canvas;
}
