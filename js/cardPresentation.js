// 对策卡使用 90 × 130 的局部坐标，手牌、飞牌和中央亮牌共用同一张底稿。
const tau = Math.PI * 2;
const clamp = t => Math.max(0, Math.min(1, t));
function smooth(t) {
    const u = clamp(t);
    return u * u * (3 - 2 * u);
}
const mix = (a, b, t) => a + (b - a) * t;

function gradient(g, stops) {
    for (const [at, color] of stops) g.addColorStop(at, color);
    return g;
}

function diamond(c, x, y, w, h = w) {
    c.beginPath();
    c.moveTo(x, y - h);
    c.lineTo(x + w, y);
    c.lineTo(x, y + h);
    c.lineTo(x - w, y);
    c.closePath();
    c.fill();
}

function frame(c, inset) {
    c.beginPath();
    c.roundRect(-45 + inset, -65 + inset, 90 - 2 * inset, 130 - 2 * inset, 10 - inset);
}

function aura(c, x, y, radius, color) {
    const light = c.createRadialGradient(x, y, 0, x, y, radius);
    light.addColorStop(0, color);
    light.addColorStop(1, 'transparent');
    c.fillStyle = light;
    c.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

// 细线、纹理、金属渐变只在生成缓存时绘制。保留选牌红边和将领金框。
export function paintCardFrame(c, { isDeploy, isHovered, isTargeting, disabled, back, showcase }) {
    c.save();
    const bright = isDeploy || isHovered || showcase;
    const foil = gradient(c.createLinearGradient(-38,-65,36,65), [
        [0,'#9d6a29'], [.13,'#fff2b6'], [.31,'#cf9c50'], [.49,'#895726'],
        [.67,'#f8ce79'], [.78,'#fff3c4'], [1,'#a0692c']
    ]);
    const metal = isTargeting ? '#ff6550' : disabled ? '#80684a' : foil;
    const ink = isTargeting ? '#fc7c59' : bright ? '#f5cb75' : '#c79a54';
    const center = back ? 0 : -12;
    c.shadowColor = 'rgba(0,0,0,.64)';
    c.shadowOffsetY = 3;
    c.shadowBlur = 6;
    frame(c,0);
    c.fillStyle = gradient(c.createRadialGradient(-6,center-10,1,0,center,82), [
        [0, isDeploy ? '#54351c' : back ? '#362614' : '#352414'],
        [.53, '#1c160e'], [1, '#0b0908']
    ]);
    c.fill();
    c.shadowColor = 'transparent';
    c.strokeStyle = metal;
    c.lineWidth = isTargeting ? 2.8 : bright ? 2.3 : 1.8;
    c.stroke();
    frame(c, 4.5);
    c.lineWidth = .85;
    c.strokeStyle = ink;
    c.stroke();
    c.clip();
    c.save();
    c.globalAlpha = disabled ? .03 : back ? .17 : .065;
    c.beginPath();
    for (let x = -160; x <= 160; x += back ? 6 : 4) {
        c.moveTo(x - 60,-65); c.lineTo(x+60,65);
        c.moveTo(x + 60,-65); c.lineTo(x-60,65);
    }
    c.stroke();
    c.restore();
    c.fillStyle = metal;
    c.strokeStyle = metal;
    for (const dx of [-1,1]) for (const dy of [-1,1]) {
        c.save();
        c.scale(dx,dy);
        c.beginPath();
        c.moveTo(21,61); c.lineTo(29,58); c.lineTo(38,58);
        c.lineTo(38,49); c.lineTo(41,41); c.stroke();
        diamond(c,34,54,2.3);
        c.restore();
    }
    c.save();
    c.translate(0,center);
    const radius = back ? 32 : 27;
    if (back) {
        c.strokeStyle = '#c79648';
        c.globalAlpha = .62;
        for (let i=0; i<16; i++) {
            c.rotate(tau/16);
            c.beginPath(); c.ellipse(0,0,12,37,0,0,tau); c.stroke();
        }
        c.globalAlpha = 1;
        c.fillStyle = '#161009';
        c.beginPath(); c.arc(0,0,25,0,tau); c.fill();
        c.strokeStyle = metal; c.stroke();
        c.fillStyle = metal;
        for (const y of [-1,1]) diamond(c,0,y*44,2.6,6);
    }
    c.globalAlpha = back ? .8 : .49;
    c.beginPath(); c.arc(0,0,radius,0,tau); c.stroke();
    c.beginPath();
    for (let i=0; i<48; i++) {
        c.rotate(tau/48);
        c.moveTo(radius+1,0); c.lineTo(radius + (i%6 ? 2.5 : 5),0);
    }
    c.lineWidth = .75;
    c.stroke();
    c.restore();
    if (!back) {
        diamond(c,0,-51,2.6,4);
        diamond(c,0,46,2.6);
        for (const dx of [-1,1]) {
            c.beginPath();
            c.moveTo(dx*5,46); c.lineTo(dx*24,46); c.stroke();
        }
    }
    c.restore();
}

export function sheen(c, progress, strength = 1) {
    if (progress <= 0 || progress >= 1) return;
    c.save();
    frame(c, -1);
    c.clip();
    c.globalAlpha *= strength;
    const x = mix(-111,111,progress);
    c.fillStyle = gradient(c.createLinearGradient(x-23,-10,x+23,10), [
        [0,'#ffedb000'], [.38,'#ffe7a528'], [.51,'#fff7d96b'], [.55,'#fff7d928'], [1,'#fff0c000']
    ]);
    c.fillRect(-46,-66,92,132);
    c.restore();
}

export function drawFlight(c, flight, x, y, now, quiet, paint) {
    const t = clamp((now-flight.start)/flight.duration);
    const u = smooth(t);
    const lift = Math.sin(u*Math.PI);
    const turn = Math.cos(Math.PI*smooth((t-.08)/.61));
    c.save();
    if (quiet) {
        c.translate(x,y);
        c.globalAlpha = smooth(t);
        paint(false);
    } else {
        // 先抽离牌堆，翻至侧面时仍能看清镀金的纸边。
        c.translate(mix(flight.x,x,u)-22*lift, mix(flight.y,y,u)-30*lift);
        c.rotate(-.15*lift);
        c.transform(Math.max(.035,Math.abs(turn))*(1+.09*lift),-.08*lift,0,1+.07*lift,0,0);
        paint(turn>0);
        sheen(c, (t-.36)/.51);
    }
    c.restore();
}

function glint(c,x,y,a) {
    if (a <= 0) return;
    c.save();
    c.globalAlpha *= a;
    c.translate(x,y);
    c.rotate(.22);
    aura(c,0,0,15,'#ffbb53bb');
    c.fillStyle = '#fff7ce';
    diamond(c,0,0,1.4,11);
    diamond(c,0,0,8,1);
    c.restore();
}

// 热浪前沿从底部两处引燃。固定纸纤维与慢变轮廓分开，避免每帧重掷噪声。
function edge(x,t) {
    return 79 - 172*t + 6*Math.sin(x*.104+3*t) + 4*Math.cos(x*.23-4*t)
        + 2.1*Math.sin(x*.55+6*t) + 1.3*Math.sin(x*1.93) + .9*Math.cos(x*3.7);
}

// 只计算火线附近的窄带。两层向上流动的噪声决定火舌形状，缓存像素缓冲供后续帧复用。
let flameStrip;
function createFlameStrip() {
    const canvas = document.createElement('canvas');
    canvas.width = 208;
    canvas.height = 144;
    const ctx = canvas.getContext('2d');
    const pixels = ctx.createImageData(canvas.width,canvas.height);
    const field = new Float32Array(128*128);
    for (let i=0;i<field.length;i++) field[i] = Math.sin(i*347.73 + Math.sin(i*36.1)*174.1);
    function noise(x,y) {
        const a = Math.floor(x), b = Math.floor(y);
        const left = a & 127, right = (a+1) & 127;
        const top = (b & 127)*128, bottom = ((b+1) & 127)*128;
        const u = smooth(x-a);
        return mix(mix(field[top+left],field[top+right],u),
            mix(field[bottom+left],field[bottom+right],u),smooth(y-b));
    }
    return {canvas,ctx,pixels,noise};
}

function burn(c,t,density) {
    const heat = smooth(t/.14) * smooth((.95-t)/.21);
    const {canvas,ctx,pixels,noise} = flameStrip ??= createFlameStrip();
    const {data,width,height} = pixels;
    const base = 79-172*t;
    data.fill(0);
    for (let i=0;i<width;i++) {
        const x = i/2-52;
        const line = edge(x,t);
        const intensity = heat*smooth((69-Math.abs(line))/7)*smooth((50-Math.abs(x))/7);
        if (!intensity) continue;
        for (let j=0;j<height;j++) {
            const y = base+j/2-52;
            const rise = line-y;
            if (rise < -5 || rise > 43) continue;
            const drift = noise(x*.088, y*.053 + t*16);
            const curls = noise(x*.22 + drift*.91, y*.097 + t*30);
            const flicker = noise(x*.51,y*.28+t*65);
            const fuel = .58 + .37*drift + .3*curls + .12*flicker;
            const flame = clamp(fuel-rise*.031);
            const seam = clamp(1-Math.abs(rise)*.27);
            const light = Math.max(seam,flame*smooth((rise+3)/5));
            const k = (j*width+i)*4;
            data[k] = 255;
            data[k+1] = 36+204*light;
            data[k+2] = 9+155*light**3;
            data[k+3] = 255*intensity*smooth(light*2.2)*(.42+.58*light);
        }
    }
    ctx.putImageData(pixels,0,0);
    c.save();
    c.globalAlpha *= heat;
    aura(c,0,base,68,'#ff60157b');
    c.restore();
    c.drawImage(canvas,-52,base-52,104,72);
    // 余烬沿各自的起燃点升起，与帧率无关。
    for (let i=0; i<Math.round(72*density); i++) {
        const start = .08+.66*((i*37)%79)/79;
        const u = (t-start)/.26;
        if (u<0 || u>=1) continue;
        const x = 43*Math.sin(i*137.5);
        const y = Math.min(65,edge(x,start));
        c.save();
        c.translate(x+u*29*Math.sin(i*7+u*3),y-u*(54+32*Math.cos(i*3.3)));
        c.rotate(i+u*5);
        c.globalAlpha *= Math.sin(Math.PI*u);
        if (i%4) aura(c,0,0,4,'#ff5400ef');
        c.fillStyle = i%4 ? (u<.45 ? '#fff6ac' : '#ff952b') : '#43231a';
        diamond(c,0,0,i%4 ? .95 : 1.7,2.6);
        c.restore();
    }
}

function charredFace(c,t,paint) {
    if (t>.94) return;
    const remaining = new Path2D();
    remaining.moveTo(-47,-68);
    for (let x=-47;x<=47;x++) remaining.lineTo(x,edge(x,t));
    remaining.lineTo(47,-68);
    remaining.closePath();
    c.save();
    c.clip(remaining);
    paint(false);
    frame(c,-1);
    c.clip();
    c.lineJoin='round';
    // 只描火线，避免把整圈金框染成焦炭。
    c.beginPath();
    for (let x=-47;x<=47;x++) c.lineTo(x,edge(x,t));
    for (const [size,color] of [[22,'#210b0590'],[13,'#220d08'],[8,'#982508'],[5,'#ff6a10'],[2.4,'#fff3a3']]) {
        c.lineWidth=size;
        c.strokeStyle=color;
        c.stroke();
    }
    c.restore();
}

export function usePose(fx,elapsed,quiet,handScale) {
    const t = clamp(elapsed/fx.phaseDuration);
    const travel = smooth(t/.85);
    const tilt = Math.sin(Math.PI*travel);
    const settle = Math.sin(Math.PI*smooth((t-.57)/.43));
    const burnAt = fx.phaseDuration + fx.pauseDuration;
    const fire = clamp((elapsed-burnAt)/(fx.duration-burnAt));
    const rest = { x:fx.x, y:fx.y, scale:1.3, angle:0, turn:1, alpha:1, fire };
    if (quiet) return { ...rest, alpha:smooth(t*4)*(1-smooth(fire)) };
    if (t===1) return rest;
    if (fx.isLocal) {
        return {
            ...rest,
            x:mix(fx.fromX,fx.x,travel), y:mix(fx.fromY,fx.y,travel)-76*tilt,
            angle:-.17*tilt, scale:mix(handScale,1.3,travel)+.053*settle
        };
    }
    // 对手只在棋盘中央翻开公共牌面，不显示来源或私有手牌。
    return {
        ...rest, alpha:smooth(t*4.5), scale:.77+.53*travel+.055*settle,
        angle:-.12*(1-travel), turn:-Math.cos(Math.PI*smooth((t-.08)/.58))
    };
}

export function showCard(c, fx, pose, elapsed, quiet, density, paint) {
    const {scale,angle,alpha,turn,fire} = pose;
    const entrance = clamp(elapsed/fx.phaseDuration);
    const light = smooth((entrance-.34)/.47)*(1-smooth(fire));
    c.save();
    c.globalAlpha *= alpha;
    c.rotate(angle);
    c.scale(scale,scale);
    if (light>0) {
        c.save();
        c.globalAlpha *= light;
        aura(c,0,5,112,'#160c02cd');
        if (!quiet) {
            const ring = smooth((entrance-.42)/.58);
            c.globalAlpha *= Math.sin(ring*Math.PI);
            c.strokeStyle = '#ffdf8e';
            c.lineWidth=1;
            for(let i=0;i<24;i++) {
                c.rotate(tau/24);
                c.beginPath();
                c.moveTo(59+ring*19,0);
                c.lineTo(61+ring*20+(i%3 ? 2 : 9),0);
                c.stroke();
            }
        }
        c.restore();
    }
    if (fire>0 && !quiet) {
        charredFace(c,fire,paint);
        burn(c,fire,density);
    } else {
        c.scale(Math.max(.035,Math.abs(turn)),1);
        paint(turn<0);
        if (!quiet) {
            sheen(c,(elapsed-295)/445,.84);
            glint(c,-32,-65,Math.sin(Math.PI*clamp((elapsed-345)/340)));
            glint(c,38,63,Math.sin(Math.PI*clamp((elapsed-581)/325))*.74);
        }
    }
    c.restore();
}
