// Run from the project root: node tools/renderRegentFlames.mjs
// Bake a seamless violet-black flame loop once. No per-pixel work or extra
// warm-up frames on the boss's first landing, even with many tiles on fire.
import sharp from 'sharp';
const FRAME_COUNT=32, COLS=8, W=76, H=112;
const noise=Float32Array.from({length:32*8},(_,i)=>{
    const v=Math.sin((i+1)*78.233)*43758.5453;
    return v-Math.floor(v)-.5;
});
function sample(x,y) {
    const ix=Math.floor(x),iy=Math.floor(y);
    const a=(iy&7)*32,b=((iy+1)&7)*32,l=ix&31,r=(ix+1)&31;
    let u=x-ix,v=y-iy;
    u=u*u*(3-2*u); v=v*v*(3-2*v);
    return (noise[a+l]*(1-u)+noise[a+r]*u)*(1-v)
        +(noise[b+l]*(1-u)+noise[b+r]*u)*v;
}

const stops=[
    [0,90,0,228,0],[44,114,5,255,64],[57,183,52,255,203],[62,233,174,255,255],
    [69,143,33,255,255],[89,58,2,121,255],[119,16,1,37,255],[148,31,0,57,255],
    [184,111,9,205,255],[215,201,81,255,255],[245,252,226,255,255],[255,255,244,255,255]
];
const palette=new Uint8ClampedArray(256*4);
for(let n=1;n<stops.length;n++) {
    const a=stops[n-1],b=stops[n];
    for(let k=a[0];k<=b[0];k++)for(let ch=0;ch<4;ch++)
        palette[k*4+ch]=a[ch+1]+(b[ch+1]-a[ch+1])*(k-a[0])/(b[0]-a[0]);
}

const pixels=new Uint8ClampedArray(W*H*4*FRAME_COUNT);
for(let index=0;index<FRAME_COUNT;index++) {
    const phase=index*8/FRAME_COUNT;
    for(let j=0;j<H;j++){
        let k=((Math.floor(index/COLS)*H+j)*COLS+index%COLS)*W*4;
        const y=1.14-1.24*j/(H-1);
        for(let i=0;i<W;i++,k+=4) {
            const x=2*i/(W-1)-1;
            const flow=sample(13+2.1*x,4.1*y-phase);
            const bend=x+flow*(.11+.29*y);
            const body=sample(2+7.2*bend,3.5*y-phase);
            const curl=sample(11.8*bend+1.4*body,6.3*y-2*phase);
            const spark=sample(19*bend+1.9*curl,11*y-3*phase);
            const warp=bend+.10*body+.04*curl;
            const heat=1.1-1.62*y-1.84*warp*warp+
                (.58+1.1*y)*(flow*.32+body+.54*curl+.22*spark);
            const edge=Math.min(1,(1-Math.abs(x))*5,(1.14-y)*7,(y+.1-x*x*.17)*9);
            if(heat<-.35 || edge<=0)continue;
            const p=Math.max(0,Math.min(255,Math.floor(60+heat*170)))*4;
            pixels[k]=palette[p];pixels[k+1]=palette[p+1];pixels[k+2]=palette[p+2];
            pixels[k+3]=palette[p+3]*edge;
        }
    }
}
await sharp(pixels,{raw:{width:COLS*W,height:H*FRAME_COUNT/COLS,channels:4}})
    .webp({lossless:true}).toFile('img/campaign/iris-blood/regent-flames.webp');
