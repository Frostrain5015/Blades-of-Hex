// Local broken arc shared by the regent's paralysis and its medal echo.
export const noisy=(k,seed)=>Math.sin(k*24.321+seed*17.61)*Math.cos(k*7.03+seed*4.317);

export function plasma(c,width) {
    const main=width>2;
    c.lineJoin=main?'bevel':'round'; c.lineCap=main?'butt':'round';
    c.strokeStyle='#6413df4d'; c.lineWidth=width*(main?4.7:6); c.stroke();
    c.strokeStyle='#9d37ffc4'; c.lineWidth=width*3; c.stroke();
    if(main) { c.lineJoin='miter'; c.miterLimit=2.4; }
    c.strokeStyle='#d5a1ff'; c.lineWidth=width*1.7; c.stroke();
    c.strokeStyle='#fff5ff'; c.lineWidth=width*.65; c.stroke();
}

export function drawEdictBrokenRing(c,seed,radius=22,width=1.38) {
    c.beginPath();
    for (const side of [-1,1]) {
        for (let i=0;i<=11;i++) {
            const a=-1.28+i*.236, r=radius+noisy(i+side,seed)*radius/5.5;
            const px=side*Math.cos(a)*r,py=Math.sin(a)*r;
            if(!i)c.moveTo(px,py); else c.lineTo(px,py);
        }
    }
    plasma(c,width);
}
