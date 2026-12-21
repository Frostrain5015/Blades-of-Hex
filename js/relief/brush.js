import {mark,poly,area,slope,wash} from './ink.js';
export const ink='#3b3129', night='#20262b', sun='#ffe6a1';
export function box(c,x,y,w,h,fill,stroke=null,weight=1){
    if(fill){c.fillStyle=fill;c.fillRect(x,y,w,h);}
    if(stroke){c.lineWidth=weight;c.strokeStyle=stroke;c.strokeRect(x,y,w,h);}
}
export function line(c,points,color,w=1){return poly(c,points,null,color,w);}
export function oval(c,x,y,w,h,fill,stroke=null,weight=1){
    const p=new Path2D();p.ellipse(x,y,w,h,0,0,Math.PI*2);
    area(c,p,fill,stroke,weight);
}
export function path(c,d,fill,stroke=null,weight=1){area(c,new Path2D(d),fill,stroke,weight);}
export function local(c,x,y,s,draw,angle=0) {
    c.save();c.translate(x,y);c.rotate(angle);c.scale(s,s);draw(c);c.restore();
}
export function shadow(c,x,y,w,h){
    wash(c,x+w*.15,y,w*1.4,h*1.65,'#261e19ac',.09);
    mark(c,x+w*.12,y,w,h,'#281d204d',.06);
}
export const banners={
    red:['#ab2830','#f65b43','#621e29'],purple:['#694083','#b579d3','#342440'],
    yellow:['#df9a24','#ffe083','#81451f'],blue:['#2d6092','#699fd2','#172b4c'],
    gray:['#655e55','#b6ae97','#423b35']
};
export function timber(c,x,y,w,h){
    box(c,x,y,w,h,slope(c,x,y,0,h,'#e9bf75','#be833f','#815030'),ink,1.7);
}
export function strut(c,a,b,w=5){
    const p=[...a,...b];
    line(c,p,ink,w+2.1);line(c,p,'#986139',w);
    line(c,[a[0]-1,a[1]-1,b[0]-1,b[1]-1],'#f4cb82',w*.32);
}
export function stones(c,x,y,w,h,count) {
    box(c,x,y,w,h,slope(c,x,y,w,0,'#e0c59a','#b39876','#837261'),ink,2);
    const bh=h/count;
    for(let i=0;i<count;i++){
        const v=y+i*bh;
        for(let u=x+i%2*bh;u<x+w-2;u+=bh*2.4)line(c,[u,v,u,v+bh],'#64524196',1);
        line(c,[x,v,x+w,v],'#42382e82',1);
        line(c,[x+1,v+1,x+w-1,v+1],'#fff2bd94',.85);
    }
}
