// Shelf-regression for tower art plus intentional lighter shield retune.
// The old mask still supplies the outer-boundary envelope; the new edge
// should be transparent outside, brightest inside, and leave the pawn clear.
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import {createServer} from 'node:http';import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const before=execFileSync('git',['show',(process.env.BOH_ART_BASELINE || '518e8db')+':campaign/content/irisBlood/griffinGateArt.js'],{encoding:'utf8'});
const server=createServer((req,res)=>{try{let path=new URL(req.url,'http://localhost').pathname;
 if(!/^\/(rules|js\/rendering|campaign\/content\/irisBlood)\/[a-zA-Z0-9_/.-]+\.js$/.test(path)||path.includes('..'))throw 0;
 res.writeHead(200,{'Content-Type':'text/javascript'});res.end(readFileSync('.'+path));}catch{res.writeHead(404);res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
try{
browser=await chromium.launch({headless:true});
const page=await browser.newPage();
await page.route('**/probe-here',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><body>probe'}));
await page.route('**/griffinOriginal.js',r=>r.fulfill({contentType:'text/javascript',body:before}));
await page.goto('http://127.0.0.1:'+server.address().port+'/probe-here');
const out=await page.evaluate(async()=>{
 const dir='/campaign/content/irisBlood/';
 const old=await import(dir+'griffinOriginal.js'),next=await import(dir+'griffinGateArt.js');
 const {BOARD_RULES}=await import('/rules/constants.js');const H=BOARD_RULES.hexSize;
 const cells=[[-1,0],[0,0],[1,0],[-1,1],[0,1],[0,-1],[1,-1]].map(([q,r])=>({q,r,x:135+H*Math.sqrt(3)*(q+r/2),y:128+1.5*H*r}));
 const surfaces=[old,next].map(api=>{const c=document.createElement('canvas');c.width=300;c.height=270;return {api,c:c.getContext('2d',{willReadFrequently:true}),region:api.buildGateEnvelope(cells)};});
 const results=[];
 for(const type of ['ward','tower'])for(const growth of [.05,.22,.41,.69,.88,1]){
   const output=surfaces.map(({api,c,region})=>{c.clearRect(0,0,300,270);
     if(type==='ward') api.drawShieldFootprint(c,region,1,growth,{quiet:false,now:250,start:900,closed:true,ripples:[]});
     else api.drawGateTower(c,{tile:{x:135,y:128},hp:100},0,{closed:true,quiet:false,now:208,spawn:1-growth,build:growth});
     return c.getImageData(0,0,300,270).data;
   });
   let total=0,count=0,large=0,outside=0,minY=270,minY2=270;
   for(let i=0;i<output[0].length;i+=4){
      const [a,b]=output,px=i/4,x=px%300,y=Math.floor(px/300);
      if(a[i+3]>30)minY=Math.min(minY,y);if(b[i+3]>30)minY2=Math.min(minY2,y);
      if(!a[i+3]&&!b[i+3])continue;
      const d=Math.max(Math.abs(a[i+3]-b[i+3]),...[0,1,2].map(ch=>Math.abs(a[i+ch]*a[i+3]-b[i+ch]*b[i+3])/255));
      total+=d;count++; if(d>42)large++;
      if(b[i+3]>40&&!a[i+3]){
       let near=false;
       for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)if(a[((y+dy)*300+x+dx)*4+3]>0)near=true;
       if(!near)outside++;
      }
   }
   results.push({type,growth,mean:total/Math.max(1,count),large:large/Math.max(1,count),outside,heightDelta:Math.abs(minY-minY2)});
 }
 const edgeAt=134.5+Math.sqrt(3)*H*1.5;
 const x0=Math.floor(edgeAt),y0=128;
 const profile=(api,region,c)=>{c.clearRect(0,0,300,270);
   api.drawShieldFootprint(c,region,1,1,{quiet:true,now:500,start:0,closed:true});
   const data=c.getImageData(0,0,300,270).data,alpha=(x,y)=>data[(y*300+x)*4+3];
   return {center:alpha(135,y0),profile:[-18,-15,-12,-9,-7,-6,-5,-4,-3,-2,-1,0,1,2,3,4,5].map(dx=>alpha(x0+dx,y0)),x0};
 };
 return {results,profiles:surfaces.map(({api,c,region})=>profile(api,region,c))};
});
for(const q of out.results) {
    assert.equal(q.outside,0,JSON.stringify(q));
    if(q.type==='tower')assert(q.heightDelta<=1&&q.mean<8&&q.large<.08,JSON.stringify(q));
}
const [shipping,newWard]=out.profiles;
const inner=newWard.profile.slice(0,12),peak=Math.max(...inner),peakAt=inner.indexOf(peak);
assert(newWard.center<=shipping.center*.6&&newWard.center>4,JSON.stringify(out.profiles));
assert(peak>=125&&peakAt>=4&&peakAt<=8&&inner.filter(a=>a>=peak*.73).length>=4,JSON.stringify(newWard));
assert(inner[0]<inner[2]&&inner[2]<inner[4]&&inner[10]<inner[8]&&inner[11]<peak*.32,JSON.stringify(newWard));
assert(newWard.profile.slice(12).every(a=>a===0),JSON.stringify(newWard));
console.log('Six unchanged tower frames; six clipped ward reveals. Lighter bed and soft internal halo:',JSON.stringify(out.profiles));
}finally{await browser?.close();server.close();}
