import {mark,poly,area,wash,slope,TAU} from './ink.js';
import {line,local,box,path,oval} from './brush.js';
export const edge='#261e2c',bronze='#855238',gilt='#e7ac59',high='#fff0b2',blue='#263346';
export function jewel(c,x,y,r,tone='#5beaea'){
    poly(c,[x,y-r*1.3,x+r,y,x,y+r*1.3,x-r,y],tone,edge,r*.25);
    poly(c,[x,y-r,x,y,x-r*.8,y],high);
    poly(c,[x,y,x+r,y,x,y+r*1.2],'#1c102655');
}
export function iris(c,x,y,s,fill=gilt,outline=edge) {
    local(c,x,y,s,()=>{
        path(c,'M0 -29 Q12 -15 6 -7 L3 6 C9 -23 30 -15 19 1 Q17 -9 10 -2 L6 7 L11 14 Q5 16 3 12 L0 20 L-3 12 Q-5 16 -11 14 L-6 7 L-10 -2 Q-17 -9 -19 1 C-30 -15 -9 -23 -3 6 L-6 -7 Q-12 -15 0 -29Z',fill,outline,1.9);
        path(c,'M0 -26 L0 3 L-5 -10 Q-9 -15 0 -26Z','#fff3bb94');
        box(c,-10,4,20,5,fill,outline,1.5);
        line(c,[-8,5,7,5],high,1.2);
    });
}
export function trim(c,x,y,w,h=9) {
    box(c,x,y,w,h,slope(c,x,y,0,h,high,gilt,'#9b6239',bronze),edge,1.6);
    line(c,[x+1,y+1.4,x+w-1,y+1.4],'#fff2c6',1.1);
}
export function column(c,x,y,w,h,light=false) {
    local(c,x,y,w/40,()=>{
        const H=h*40/w;
        box(c,-16,-H,32,H,slope(c,-16,0,32,0,...(light?
            ['#836358','#ffdda3','#cfaa81','#8c6a62','#4a3844']:['#413042','#988181','#716276','#443849','#2c273c'])),edge,2.8);
        for(let i=-11;i<=11;i+=6){
            line(c,[i,-H+9,i,-8],'#281f355c',2.8);
            line(c,[i+1.6,-H+9,i+1.6,-8],'#ffdfa15b',1.4);
        }
        for(const y of [-H,-7]) {
            trim(c,-19,y,38,7);trim(c,-22,y+(y===-H?-6:6),44,6);
        }
    });
}
// Cut stone with a sunlit bevel, shaded bed & a right-facing foot.
export function slab(c,x,y,w,h,depth=9,fill='#cfb694',cut=12){
    const a=Math.min(cut,w/3,h/3),u=x-w/2,v=y-h/2;
    const face=[u,v+a,u+a,v,u+w-a,v,u+w,v+a,u+w,v+h-a,u+w-a,v+h,u+a,v+h,u,v+h-a];
    poly(c,[u,v+h-a,u+w,v+h-a,u+w,v+h-a+depth,u+w-a,v+h+depth,u+a,v+h+depth,u,v+h-a+depth],
        slope(c,u,0,w,0,'#9a7260','#af8965','#6b5160','#4a3842'),edge,2.2);
    poly(c,face,fill,edge,2.3);
    line(c,[u+2,v+h-a,u+2,v+a,u+a,v+1.7,u+w-a,v+1.7],'#ffefbeab',2.4);
    line(c,[u+a,v+h+1,u+w-a,v+h+1],'#f0c38f8a',1.6);
}
export function star(c,x,y,n,r,k,fill,stroke,width=1){
    const pts=[];
    for(let i=0;i<n*2;i++){
        const a=i*Math.PI/n,R=i%2?r*k:r;
        pts.push(x+R*Math.cos(a),y+R*Math.sin(a));
    }
    poly(c,pts,fill,stroke,width);
}
export function mosaic(c,x,y,r,n=12,lit=false) {
    local(c,x,y,r/100,()=>{
        oval(c,0,0,100,100,'#34304983',edge,2);
        for(const [a,w,col] of [[98,2,gilt],[91,5,'#362c40'],[86,1.5,gilt],[68,1,high],[31,4,gilt]])oval(c,0,0,a,a,null,col,w);
        for(let i=0;i<n;i++){
            c.rotate(TAU/n);
            const j=i%2,tip=j?71:86;
            const fill=j?'#543950':lit?'#624475':'#395674';
            poly(c,[0,-tip,13,-43,0,-22,-13,-43],fill,gilt,1.3);
            poly(c,[0,-tip+3,0,-26,-10,-44],j?'#e5b47480':'#abdbdb55');
            path(c,'M0 -59 Q12 -43 0 -33 Q-12 -43 0 -59Z',j?'#f0b462':'#8bb6b0');
            jewel(c,0,-93,2.8,high);
        }
        oval(c,0,0,26,26,'#453554','#ad8763',1);
        iris(c,0,4,.85,high);
    });
}
export function fireCup(c,x,y,s=1) {
    local(c,x,y,s,()=>{
        wash(c,0,-5,67,69,'#ff863895');
        oval(c,0,6,16,6,'#42303b',edge,2);
        trim(c,-10,3,20,5);
        poly(c,[-17,-10,17,-10,9,3,-9,3],'#694045',edge,2.2);
        trim(c,-18,-13,36,5);
        oval(c,0,-13,16,4,'#ffad36',bronze,2);
        path(c,'M-10 -12 Q-16 -20 -6 -34 L-5 -24 Q1 -29 -2 -46 Q13 -35 9 -27 L13 -30 Q16 -14 6 -11Z','#ff8425');
        path(c,'M-6 -13 Q-8 -23 -2 -24 L0 -19 L4 -33 Q12 -16 4 -12Z','#fffbb8');
        wash(c,0,-21,30,31,'#ffdb657a');
    });
}
