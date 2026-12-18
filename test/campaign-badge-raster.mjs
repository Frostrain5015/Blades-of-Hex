/** Byte-level check for shipping badge geometry: snapshots must not replace
 * interpolating/transparent, special-texture or high-zoom unit rendering. */
import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {chromium} from 'playwright';
const server=await createServer({server:{host:'127.0.0.1',port:0,hmr:false},logLevel:'error'});
await server.listen();
let browser;
try{
    browser=await chromium.launch({headless:true});
    const page=await browser.newPage();
    // Exercise ordinary browser Canvas without running a concurrent game loop.
    await page.route('**/badge-test-host',route=>route.fulfill({status:200,contentType:'text/html',body:'<!doctype html><title>badge test</title>'}));
    await page.goto(server.resolvedUrls.local[0]+'badge-test-host');
    const rows=await page.evaluate(async()=>{
        const {drawUnitBadge}=await import('/js/unitBadgeRenderer.js');
        const {drawStableCampaignBadge}=await import('/js/rendering/campaignBadgeCache.js');
        const options={radius:15,centerY:1,flagColors:{main:'#c8102e',light:'#ff687c',dark:'#650c11'},
            relationColor:'#62aa48',glyph:'♞',hpRatio:1,shieldRatio:0};
        const make=d=>{const c=document.createElement('canvas');c.width=c.height=64*d;const ctx=c.getContext('2d',{willReadFrequently:true});
            ctx.setTransform(d,0,0,d,32*d,32*d);return ctx;};
        let frame=0;
        const out=[];
        for(const d of [1,2,3]) for(const patch of [{},{hpRatio:.58},{hpRatio:.1,shieldRatio:.5,waterColor:'#305360'}, {royalBadge:'king'}]){
            const o={...options,...patch}, a=make(d),b=make(d);
            drawUnitBadge(a,o);
            if(!drawStableCampaignBadge(b,o,++frame))throw Error('must use settled sprite');
            const get=c=>c.getImageData(0,0,c.canvas.width,c.canvas.height).data;
            const old=get(a),now=get(b);
            let total=0,edges=0,pixels=0;
            for(let i=0;i<old.length;i+=4){
                if(!old[i+3]&&!now[i+3])continue;
                const delta=Math.max(...[0,1,2].map(ch=>Math.abs(old[i+ch]*old[i+3]-now[i+ch]*now[i+3])/255),Math.abs(old[i+3]-now[i+3]));
                total+=delta; pixels++;if(delta>24)edges++;
            }
            out.push({d,mean:total/pixels,large:edges/pixels});
        }
        const c=make(1);
        for(const extra of [{flagUrl:'art'}, {flagImage:{}}, {emblemOnly:true}, {radius:20}]){
            if(drawStableCampaignBadge(c,{...options,...extra},++frame))throw Error('custom art did not fall back');
        }
        c.globalAlpha=.5;
        if(drawStableCampaignBadge(c,options,++frame))throw Error('transparent art did not fall back');
        c.globalAlpha=1;c.scale(8,8);
        if(drawStableCampaignBadge(c,options,++frame))throw Error('high zoom did not fall back');
        return out;
    });
    for(const row of rows){assert(row.mean<3 && row.large<.02, JSON.stringify(row));}
    console.log('12 native/cached badge rasters matched, highest mean channel/alpha delta:',Math.max(...rows.map(o=>o.mean)).toFixed(3));
}finally{await browser?.close();await server.close();}
