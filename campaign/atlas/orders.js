import { districts, houses, people } from './kingdom.js';
import { $, at, svg, media, paper, selection, local, m, here, closed } from './map.js';

// 使用穿过全部控制点的曲线，岔路、支流和渡口共用坐标。
function traceRoute(coords){
 const pts=[],path=[];let total=0;
 for(let i=0;i<coords.length;i+=2)pts.push([coords[i],coords[i+1]]);
 const push=(p,phase=0)=>{
  const last=path.at(-1);
  if(last)total+=Math.hypot(p[0]-last.x,p[1]-last.y);
  path.push({x:p[0],y:p[1],s:total,phase})
 };
 for(let i=0;i<pts.length-1;i++){
  const a=pts[i-1]||pts[i],b=pts[i],c=pts[i+1],d=pts[i+2]||c;
  const steps=Math.ceil(Math.hypot(c[0]-b[0],c[1]-b[1])/3);
  for(let j=0;j<steps;j++){
   const t=j/steps,m=1-t;
   push(b.map((v,k)=>v*m*m*(1+2*t)+c[k]*t*t*(1+2*m)+.37*m*t*(m*(c[k]-a[k])-t*(d[k]-v))),t)
  }
 }
 push(pts.at(-1));
 return path.map((p,i)=>{
  const a=path[i-1]||p,b=path[i+1]||p,theta=Math.atan2(b.y-a.y,b.x-a.x);
  return {...p,t:p.s/total,theta,nx:-Math.sin(theta),ny:Math.cos(theta)}
 })
}

function contains(points,x,y){
 let active=false;
 for(let i=0,j=points.length-1;i<points.length;j=i++){
  const [a,b]=points[i],[c,d]=points[j];
  if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)active=!active
 }
 return active
}
// 只绘本关的部队。编队首位为统领，跨越断点或超出会合距离的队伍独立挂旗。
const worldExits={'10M':[855,407],'10N':[960,418]};
const isRoute=mark=>['move','attack','retreat','bombard'].includes(mark);
const openArrow=mark=>mark==='retreat'||mark==='bombard';
function deployment(){
 if(closed(selection))return [];
 const q=m(),[cx,cy]=here().xy,units=[],groups=[];
 for(const [id,side,dx,dy,u,v,dest,order,detachment='main'] of q.units){
  const [x,y]=local?[u,v]:[cx+dx,cy+dy];
  const key=selection+id;
  const destination=local?null:worldExits[key];
  const target=destination||(local?districts[q.key].sites[dest].slice(1,3):[cx,cy]);
  const mark=order==='localAttack'?(local?'attack':'present'):order==='localScreen'?(local?'screen':'present'):order==='localRetreat'?(local?'retreat':'present'):order==='localMove'?(local?'move':'present'):order==='localDefend'?(local?'defend':'present'):order;
  // 舰队与隔岸部队保留独立旗。
  const separate=mark==='attack'&&!people[id]||['farBank','fleet'].includes(detachment);
  const leader=!separate&&groups.find(g=>g.side===side&&!g.separate&&Math.hypot(x-g.x,y-g.y)<(local?325:255));
  const unit={id,side,x,y,target,mark,detachment,separate,command:leader?.id||id};
  if(!leader)groups.push(unit);
  units.push(unit)
 }
 return units
}
function banner({id,side}){
 return '<img class="banner" data-command="'+id+'" data-side="'+side+'" src="'+media.flags[side]+'" draggable="false" alt="'+houses[side][0]+'">'
}
export function portrait(id){
 const [,art,cx,cy,span]=people[id];
 return '<i class="bust"><img draggable="false" alt="" src="'+media[art]+'" style="width:'+10000/span+'%;left:'+(50-100*cx/span)+'%;top:'+(50-100*cy/span)+'%"></i>'
}
function officer(unit){
 const {id,side,x,y,command}=unit,chief=command===id;
 return '<button type="button" data-idol="'+id+'" data-command="'+command+'" class="general '+(chief?'chief':'companion')+'" '+
 'style="'+at(x,y)+'" aria-label="'+people[id][0]+'，'+houses[side][0]+'" data-name="'+people[id][0]+'">'+
 portrait(id)+'</button>'
}
// 防区按所守地点绘制，闭合线外侧有短齿。推进箭头只到防区外沿。
// 各阶段沿用同一套地图坐标。顺时针描出据守范围，短齿始终朝外。
const defenseShapes={
 world:{
  2:[[684,504],[729,471],[779,483],[803,520],[770,566],[699,555]],
  13:[[373,634],[401,537],[487,589],[538,652],[492,691],[416,686]],
  9:[[590,419],[646,383],[708,361],[766,381],[787,419],[758,451],[691,430],[621,449]],
  10:[[565,340],[637,344],[695,382],[677,432],[597,437],[548,398]],
  11:[[696,584],[783,557],[854,574],[842,607],[825,646],[725,641]],
  14:[[388,402],[438,374],[546,379],[571,448],[527,504],[413,493]],
  15:[[403,412],[448,383],[531,398],[523,459],[456,492],[418,475]],
  16:[[422,439],[481,391],[549,402],[542,472],[437,483]]
 },
 local:{
  2:[[263,576],[373,541],[484,547],[532,610],[478,697],[313,695]],
  5:[[773,282],[822,198],[932,229],[953,327],[901,392],[802,368]],
  9:[[363,180],[568,103],[753,174],[772,333],[631,394],[423,369]],
  10:[[510,205],[639,174],[704,212],[719,308],[672,378],[538,369],[493,296]],
  14:[[245,398],[262,249],[427,151],[672,116],[922,171],[987,375],[951,498],[742,481],[597,531],[395,484],[332,414]],
  15:[[393,237],[471,132],[672,110],[805,154],[780,276],[690,315],[529,305]],
  16:[[477,130],[644,105],[763,150],[718,246],[501,252]]
 }
};
// 每段按行进顺序的左法向绘齿。单向阻击只画接触面。
const fronts={
 world:{4:[[978,372,954,381,942,400,941,424,951,443,968,453]],7:[[627,106,604,116,591,136,591,158,603,177,619,185]],12:[[640,632,647,610,644,590,631,571,610,562]]},
 local:{4:[[292,335,269,392,276,466,301,493]],15:[[579,360,560,385,552,413,563,436,576,446],[650,464,675,440,681,410,675,384,655,361],[898,554,911,573,911,596]]}
};
function contactLine(unit){
 const lines=(local?fronts.local:fronts.world)[selection];
 if(!lines)return '';
 const shade=houses[unit.side][1];
 const teeth=!local&&[4,7].includes(selection)?7:10;
 return '<g data-sign="line" data-side="'+unit.side+'" fill="none" stroke="'+shade+'" stroke-width="4">'+lines.map(line=>{
  const path=traceRoute(line);
  let d='',next=7;
  for(const p of path){
   if(p.s<next)continue;
   next+=13;d+='M'+p.x+' '+p.y+'l'+p.nx*teeth+' '+p.ny*teeth
  }
  return '<path d="M'+path.map(p=>p.x+' '+p.y).join('L')+d+'"/>'
 }).join('')+'</g>'
}
function perimeter(unit){
 const points=(local?defenseShapes.local:defenseShapes.world)[selection],path=[];
 const x=points.reduce((a,p)=>a+p[0],0)/points.length,y=points.reduce((a,p)=>a+p[1],0)/points.length;
 // 每段以相邻点的中点为两端，等距取样用于刻线和方向终点。
 for(let i=0;i<points.length;i++){
  const prev=points[(i+points.length-1)%points.length],p=points[i],next=points[(i+1)%points.length];
  for(let j=0;j<12;j++){
   const t=j/12;
   path.push(p.map((c,k)=>c+((prev[k]-c)*(1-t)**2+(next[k]-c)*t*t)*.5))
  }
 }
 const coords=path.map(p=>p.map(c=>c.toFixed(1)).join(' '));
 let ticks='',distance=0;
 for(let i=0;i<path.length;i++){
  const [a,b]=path[i],[c,d]=path[(i+1)%path.length],dx=c-a,dy=d-b,len=Math.hypot(dx,dy);
  distance+=len;
  if(distance<15)continue;
  distance-=15;
  ticks+='M'+coords[i]+'l'+(11*dy/len).toFixed(1)+' '+(-11*dx/len).toFixed(1)
 }
 const shade=unit.side==='petra'?'#846016':unit.side==='regent'?'#562776':'#93251c';
 const key='defense-'+orderRevision+'-'+unit.id;
 const svg='<g data-side="'+unit.side+'" data-sign="defend" color="'+shade+'"><defs><pattern id="'+key+'" width="11" height="11" patternUnits="userSpaceOnUse" patternTransform="rotate(42)"><path d="M1 0V11" stroke="'+shade+'" stroke-width="3.5" opacity=".58"/></pattern></defs>'+
 '<path d="M'+coords.join('L')+'Z" fill="url(#'+key+')" stroke="'+shade+'" stroke-width="5"/><path d="'+ticks+'" fill="none" stroke="'+shade+'" stroke-width="4.3"/></g>';
 return {path,svg:svg+contactLine(unit),side:unit.side,x,y}
}
function endAtEdge(region,angle){
 const [x,y]=[region.x,region.y];
 const point=distance=>[x+Math.cos(angle)*distance,y+Math.sin(angle)*distance];
 let a=0,b=1300;
 for(let i=0;i<9;i++){
  const distance=(a+b)/2;
  if(contains(region.path,...point(distance)))a=distance;else b=distance
 }
 return point(b+15)
}
// 控制点只标地形转折和渡口，按道路走向拟合，不逐个路口折线连接。
function march(id){
 const key=selection+id;
 if(local){
  switch(key){
   case '5M':return [426,353,584,311,700,338];
   case '5N':return [434,544,523,521];
  }
 }else{
  switch(key){
   case '2M':return [554,431,602,423,630,435];
   case '6M':return [452,354,476,319,499,293];
   case '7M':return [546,229,667,242,721,176];
   case '7G':return [681,195,665,181];
   case '8M':return [261,229,266,267];
   case '8N':return [391,403,337,368,314,346];
   case '16M':return [553,480,540,458];
  }
 }
 return []
}
// 均匀三次 B 样条，两端重复以固定头像中心和目标边缘。
function rounded(coords){
 const p=[...coords.slice(0,2),...coords.slice(0,2),...coords,...coords.slice(-2),...coords.slice(-2)];
 const out=[];
 for(let i=0;i<p.length-6;i+=2)for(let j=0;j<12;j++){
  const t=j/12,v=1-t;
  for(let k=i;k<i+2;k++)out.push((p[k]*v**3+p[k+2]*(4-6*t*t+3*t**3)+p[k+4]*(4-6*v*v+3*v**3)+p[k+6]*t**3)/6)
 }
 return out.concat(coords.slice(-2))
}
// 箭颈按弧长截取。末段的两岸共用同一个法向，平滑过渡到箭头轴线。
function arrowJoint(path,length){
 const tip=path.at(-1),i=path.findLastIndex(p=>p.s<=tip.s-length);
 const a=path[i],b=path[i+1],f=(tip.s-length-a.s)/(b.s-a.s);
 const x=a.x+(b.x-a.x)*f,y=a.y+(b.y-a.y)*f;
 const angle=Math.atan2(tip.y-y,tip.x-x);
 const nx=-Math.sin(angle),ny=Math.cos(angle),s=tip.s-length;
 const shaft=path.slice(0,i+1);
 const start=Math.max(0,s-32);
 for(let j=i;j>=0&&shaft[j].s>start;j--){
  const p=shaft[j],t=(p.s-start)/(s-start),blend=t*t*(3-2*t);
  shaft[j]={...p,x:p.x+blend*(x+(s-p.s)*ny-p.x),y:p.y+blend*(y-(s-p.s)*nx-p.y)}
 }
 shaft.push({x,y,nx,ny,s,t:s/tip.s});
 for(let j=Math.max(1,shaft.length-36);j<shaft.length-1;j++){
  const a=shaft[j-1],b=shaft[j+1],angle=Math.atan2(b.y-a.y,b.x-a.x);
  shaft[j]={...shaft[j],nx:-Math.sin(angle),ny:Math.cos(angle)}
 }
 return {shaft,angle,tip}
}
const pair=(x,y)=>x.toFixed(2)+' '+y.toFixed(2);
function ribbon(path,attack,base=27){
 // 近程箭头的可见长度要扣除头像半径，头宽和箭身随图上距离一起收窄。
 const distance=path.at(-1).s;
 const size=Math.min(1,.48+distance/330);
 const length=Math.min(29*size,distance*.23);
 const {shaft,tip}=arrowJoint(path,length);
 const width=(attack?7:4.8)*size,head=Math.min(width*2.55,length*.64);
 const edge=(p,d)=>pair(p.x+d*p.nx,p.y+d*p.ny);
 const neck=shaft.at(-1);
 // 尾部藏入徽章，越过圆缘后逐渐收束到箭颈。短线也保留清晰的箭肩。
 const tail=Math.min(base*.91,neck.s*.48);
 const shoulder=Math.min(base*.66,neck.s*.4);
 const bank=sign=>shaft.map(p=>{
  const t=Math.max(0,(p.s-shoulder)/(neck.s-shoulder));
  const half=width*.67+(tail-width*.67)*Math.pow(Math.max(0,1-t),1.45);
  return edge(p,sign*half)
 });
 return 'M'+[...bank(1),edge(neck,head),pair(tip.x,tip.y),edge(neck,-head),...bank(-1).reverse()].join('L')+'Z'
}
function withdrawal(path){
 const {shaft,tip,angle}=arrowJoint(path,Math.min(21,path.at(-1).s*.7));
 const d=shaft.map(p=>pair(p.x,p.y)).join('L');
 return {shaft:'M'+d,head:'translate('+tip.x+' '+tip.y+') rotate('+angle*180/Math.PI+')'}
}
// 单独指定各支部队的抵达点，坐标为箭尖而非目标中心。
const approaches={
 world:{
  '2P':[802,515,890,550,844,536],
  '13M':[482,602,509,558,488,584],'13C':[524,659,567,687,542,675],'13N':[404,677,293,703,315,677,348,671,382,684],
  '3M':[783,316,735,340,745,319],
  '4M':[927,405,872,396,899,397],'5M':[951,416,891,394,921,395],
  '7M':[578,146,509,122,541,127],
  '9D':[575,414,446,399,519,431],'9R':[658,462,589,487,621,455],
  '10W':[531,374,448,340,485,354],'10R':[618,458,536,556,572,504],
  '10M':[833,399,677,426,767,438],
  '11C':[874,586,981,564,925,605],'11M':[848,640,913,654,875,652],
  '12M':[648,567,739,524,688,536],'12C':[661,621,702,661,682,644],
  '14W':[414,370,369,260,358,312],'14E':[578,416,677,384,618,405],'14C':[503,513,532,536,518,524],
  '15W':[427,387,391,276,371,339],'15N':[542,422,650,408,587,385],'15C':[506,486,527,531,505,510],
  '16W':[422,415,362,363,395,362],'16E':[561,420,651,393,601,382],'16C':[501,491,540,532,526,505],
  '14M':[406,500,356,543,378,508],
  '15M':[400,463,362,446,381,457],
  '16M':[427,451,382,407,400,434]
 },
 local:{
  '15M':[532,408,440,409,477,414],'15E':[840,388,952,339,903,375],
  '15N':[923,567,1053,525,1003,566],
  '2M':[588,429,228,203,286,225,400,248,492,366],
  '2P':[521,613,730,650,614,633],
  '4M':[246,414,144,474,185,422],
  '9D':[357,239,195,154,271,199],'9R':[608,420,599,576,611,476],
  '10W':[481,271,363,261,424,261],'10R':[577,408,497,578,582,506],
  '10M':[934,373,714,379,853,362],
  '14W':[387,161,319,105,365,120],'14E':[992,321,1083,283,1033,312],'14C':[525,510,407,637,537,604],
  '15W':[407,256,257,215,313,252],'15C':[564,478,519,607,521,524],
  '16M':[604,265,580,314,599,286],
  '16W':[467,166,320,154,389,186],'16E':[772,180,950,136,843,180],'16C':[515,268,431,343,471,307],
  '14M':[221,394,168,225,139,344]
 }
};
function route({x,y,side,target,mark,id,base},tracks){
 if(!isRoute(mark))return '';
 const [tx,ty]=target,attack=mark==='attack',key=selection+id;
 const plan=(local?approaches.local:approaches.world)[key];
 const via=plan?plan.slice(2):march(id);
 const lastX=via.at(-2)??x,lastY=via.at(-1)??y;
 const approach=Math.atan2(lastY-ty,lastX-tx),radius=local?25:31;
 const [ex,ey]=plan||[tx+Math.cos(approach)*radius,ty+Math.sin(approach)*radius];
 const dx=ex-x,dy=ey-y;
  const bend=.09;
  const mid=via.length?via:[x+dx*.5-dy*bend,y+dy*.5+dx*bend];
  const coords=[0,0,...mid.map((c,i)=>c-(i%2?y:x)),dx,dy];
  const path=traceRoute(rounded(coords));
  // 以完整路线的外露长度确定笔幅，延展动画沿用同一宽度。
  const exposed=Math.max(0,path.at(-1).s-base);
  base=Math.min(base,6+exposed*.105);
  tracks.push({path,mark,id,base});
  if(openArrow(mark)){
   const {shaft,head}=withdrawal(path),color=houses[side][1];
   // 虚线紫箭表示隔河炮击，不把南岸部队画成从断桥渡河。红虚线仍为撤退。
   const salvo=mark==='bombard';
   const tip=salvo?'M-22 -10L0 0L-22 10':'M0 0L-26 -11L-21 0L-26 11Z';
   return '<g data-source="'+id+'" data-sign="'+mark+'" transform="translate('+x+' '+y+')"><path d="'+shaft+'" stroke="'+color+'" fill="none" stroke-width="'+(salvo?5:5.5)+'" stroke-dasharray="'+(salvo?'3 10':'14 8')+'" stroke-linecap="round"/><path transform="'+head+'" d="'+tip+'" '+(salvo?'fill="none" stroke="'+color+'" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"':'fill="'+color+'"')+'/></g>'
  }
  const ink='ink-'+orderRevision+'-'+id,color=houses[side][1];
  const gradient='<linearGradient id="'+ink+'" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="'+dx+'" y2="'+dy+'"><stop stop-color="'+color+'" stop-opacity=".18"/><stop offset=".86" stop-color="'+color+'"/></linearGradient>';
  return '<g data-source="'+id+'" data-sign="'+mark+'" transform="translate('+x+' '+y+')" fill="url(#'+ink+')">'+gradient+'<path d="'+ribbon(path,attack,base)+'" stroke="'+color+'" stroke-width="1.2" stroke-linejoin="round"/></g>'
}
function formation(animate){
 orderRevision++;
 const units=deployment(),layer=$('orders');
 const portraits=units.filter(u=>people[u.id]);
 layer.innerHTML=portraits.map(officer).join('')+units.filter(u=>u.id===u.command).map(banner).join('');
 if(!units.length)return;
 // 以渲染后的头像圆心作锚点，绘线在头像下层，适应宽屏和触屏的不同横纵比。
 const bounds=layer.getBoundingClientRect();
 const heads=layer.querySelectorAll('.bust');
 portraits.forEach((unit,i)=>{
  const box=heads[i].getBoundingClientRect();
  unit.x=(box.left+box.width/2-bounds.left)/bounds.width*1200;
  unit.y=(box.top+box.height/2-bounds.top)/bounds.height*840
 });
 const flags=layer.querySelectorAll('.banner');
 for(const u of units){
  const face=layer.querySelector('[data-idol="'+u.id+'"] .bust');
  const b=(face||flags[0]).getBoundingClientRect();
  u.base=Math.min(b.width*600/bounds.width,b.height*420/bounds.height)
 }
 const areas=units.filter(u=>u.mark==='defend').map(u=>perimeter(u));
 const tracks=[];
 const defenses=areas.map(a=>a.svg).join('')+units.filter(u=>u.mark==='screen'||(u.mark==='defend'&&local&&fronts.local[selection])).map(contactLine).join('');
 const draw=()=>defenses+units.map(u=>route(u,tracks)).join('');
 const marks=draw();
 if(marks)layer.insertAdjacentHTML('afterbegin',svg(marks));
 positionStandards(layer,units,bounds,areas);
 // 旗帜避让完成后按实际旗面中心重算无头像部队的路径。
 if(marks&&units.some(u=>!people[u.id]&&isRoute(u.mark))){
  for(const u of units.filter(u=>!people[u.id])){
   const flag=layer.querySelector('.banner[data-command="'+u.command+'"]').getBoundingClientRect();
   u.x=(flag.left+flag.width/2-bounds.left)*1200/bounds.width;u.y=(flag.top+flag.height/2-bounds.top)*840/bounds.height
  }
  tracks.length=0;layer.querySelector('.sheet').innerHTML=draw()
 }
 if(animate&&marks)animateOrders(layer,tracks);
}

// 旗面和头像各自占位。优先找队伍与目标之间的空处，避开地名与箭头。
function positionStandards(layer,units,box,areas){
 const flags=[...layer.querySelectorAll('.banner')];
 if(!flags.length)return;
 const w=flags[0].getBoundingClientRect().width,h=w*2/3;
 const rect=(x,y)=>({left:x-w/2,right:x+w/2,top:y-h/2,bottom:y+h/2});
 const padding=Math.max(2,w*.13);
 const intersects=(a,b,gap=padding)=>a.left<b.right+gap&&a.right>b.left-gap&&a.top<b.bottom+gap&&a.bottom>b.top-gap;
 const obstacles=[...paper.querySelectorAll('.general,.loc:not(.small),.loc:not(.small) em,.loc:not(.small) span'),$('hudBar'),$('titlePlate').firstElementChild].filter(e=>e?.offsetWidth).map(e=>e.getBoundingClientRect());
 const minor=[...paper.querySelectorAll('.loc.small,.loc.small span')].filter(e=>e.offsetWidth).map(e=>e.getBoundingClientRect());
 const placed=[];
 const lines=[];
 for(const path of layer.querySelectorAll('[data-source] path')){
  const matrix=path.getScreenCTM(),length=path.getTotalLength(),r=w*.095;
  for(let i=0;i<32;i++){
   const p=path.getPointAtLength(i*length/32).matrixTransform(matrix);
   lines.push({left:p.x-r,right:p.x+r,top:p.y-r,bottom:p.y+r})
  }
 }
 const toScreen=([x,y])=>[box.left+box.width*x/1200,box.top+box.height*y/840];
 for(const flag of flags){
  const group=units.filter(u=>u.command===flag.dataset.command);
  const heads=group.map(u=>toScreen([u.x,u.y]));
  const [tx,ty]=toScreen(group[0].target);
  const [cx,cy]=heads.reduce(([sx,sy],[x,y])=>[sx+x/heads.length,sy+y/heads.length],[0,0]);
  const distance=Math.hypot(tx-cx,ty-cy)||1;
  let px=cx+(tx-cx)*Math.min(.5,w*.8/distance),py=cy+(ty-cy)*Math.min(.5,w*.8/distance);
  const guard=group.find(u=>u.mark==='defend');
  const origin=group.find(u=>!people[u.id]&&isRoute(u.mark));
  if(origin){
   [px,py]=toScreen([origin.x,origin.y])
  }
  if(guard){
   const zone=areas.find(a=>a.side===guard.side);
   const foe=units.find(u=>u.side!==guard.side&&u.mark==='attack')||units.find(u=>u.mark==='move'&&u!==guard);
   const angle=selection>=14&&selection<=16&&local?-.68:selection>=15&&selection<=16?-1.9:foe?Math.atan2(zone.y-foe.y,zone.x-foe.x):Math.atan2(guard.y-zone.y,guard.x-zone.x);
   const [ex,ey]=toScreen(endAtEdge(zone,angle));
   px=ex+w*.55*Math.cos(angle);py=ey+h*.55*Math.sin(angle)
  }
  if(group.length>=4&&group.every(u=>u.mark==='present')){
   const front=[...heads].sort((a,b)=>a[1]-b[1]).slice(0,2);
   px=(front[0][0]+front[1][0])/2;py=front[0][1]+h*.22
  }
  // 罗萨酒庄两翼共用东侧来路，统领旗置于各自队列后方。
  if(selection===12){
   px=cx+(group[0].side==='regent'?-1:1)*w*1.24;
   py=cy+(group[0].side==='regent'?h*.7:0)
  }
  if(local&&selection===15&&group.some(u=>u.id==='M')){
   px=cx-w*1.35;py=cy
  }
  let best;
  const consider=(x,y)=>{
   const bounds=rect(x,y);
   if(bounds.left<box.left+padding||bounds.right>box.right-padding||bounds.top<box.top+padding||bounds.bottom>box.bottom-padding)return;
   if(obstacles.some(o=>intersects(bounds,o)))return;
   if(placed.some(p=>p.side===flag.dataset.side&&Math.hypot(p.x-x,p.y-y)<2.25*w))return;
   const atOrigin=origin&&x===px&&y===py;
   const cost=Math.hypot(x-px,y-py)+Math.min(...heads.map(([hx,hy])=>Math.hypot(x-hx,y-hy)))*.32
    +(minor.some(o=>intersects(bounds,o,2))?w*.55:0)+(!atOrigin&&lines.some(o=>intersects(bounds,o,1))?w*4:0);
   if(!best||cost<best.cost)best={x,y,cost,bounds}
  };
  consider(px,py);
  if(heads.length>1)consider(cx,cy);
  for(const [x,y] of heads)for(let ring=1;ring<=3;ring++)for(let j=0;j<24;j++){
    const angle=Math.PI*j/12;
    consider(x+Math.cos(angle)*w*(.91+ring*.26),y+Math.sin(angle)*w*(.74+ring*.26))
  }
  if(!best)for(let y=box.top+h;y<box.bottom;y+=h/2)for(let x=box.left+w;x<box.right;x+=w/2)consider(x,y);
  if(!best)continue;
  flag.style.cssText=at((best.x-box.left)*1200/box.width,(best.y-box.top)*840/box.height);
  placed.push({side:flag.dataset.side,x:best.x,y:best.y});
  obstacles.push(best.bounds)
 }
}


// 只为切关或切换地图播放。缩放、复位和同一地点的换旗不重播。
let orderRevision=0,previousView='',orderFrame=0;
const reducedOrders=matchMedia('(prefers-reduced-motion: reduce)');
const fadeTime=175;
function changeOrders(id,detail){
 const viewKey=id+'/'+detail;
 const play=previousView!==''&&previousView!==viewKey&&!reducedOrders.matches;
 previousView=viewKey;
 cancelAnimationFrame(orderFrame);
 orderFrame=0;
 const surface=$('surface'),sheet=$('orders').querySelector('.sheet');
 surface.querySelector('.departing')?.remove();
 if(play&&sheet){
  // 留在切换前的屏幕位置，旧线不会跟着新地图的缩放与居中跳动。
  const a=sheet.getBoundingClientRect(),b=surface.getBoundingClientRect();
  // 快速切关时保留防区已经画出的部分，不让上一关在淡出时突然补全。
  for(const animation of sheet.getAnimations({subtree:true})){
   animation.commitStyles();
   animation.cancel()
  }
  sheet.classList.add('departing');
  sheet.setAttribute('aria-hidden','true');
  sheet.style.cssText='left:'+(a.left-b.left)+'px;top:'+(a.top-b.top)+'px;width:'+a.width+'px;height:'+a.height+'px';
  for(const g of sheet.querySelectorAll('[data-sign]')){
   g.removeAttribute('data-sign');g.removeAttribute('data-source')
  }
  surface.append(sheet);
  const fade=sheet.animate([{opacity:1},{opacity:0}],{duration:fadeTime,easing:'ease-out',fill:'forwards'});
  fade.onfinish=()=>sheet.remove()
 }
 return play
}
const progressAt=(ms,start,duration)=>Math.max(0,Math.min(1,(ms-start)/duration));
// 用实际弧长推进，避免控制点密集的弯段突然变慢。
function partialTrack(path,distance){
 let lo=0,hi=path.length-1;
 while(hi-lo>1){
  const mid=(lo+hi)>>1;
  if(path[mid].s<=distance)lo=mid;else hi=mid
 }
 const a=path[lo],b=path[hi],f=(distance-a.s)/(b.s-a.s||1);
 const tip={x:a.x+(b.x-a.x)*f,y:a.y+(b.y-a.y)*f,s:distance};
 return [...path.slice(0,hi),tip]
}
function drawTrack(track,time){
 const {node,path,mark,start,duration}=track;
 const t=progressAt(time,start,duration);
 if(!t||track.done)return;
 const total=path.at(-1).s;
 const distance=total*(t-.42*Math.sin(2*Math.PI*t)/(2*Math.PI));
 if(distance<23&&t<1)return;
 const section=t===1?path:partialTrack(path,distance);
 node.style.opacity=t===1?'':Math.min(1,(distance-23)/17);
 if(openArrow(mark)){
  const {shaft,head}=withdrawal(section);
  node.children[0].setAttribute('d',shaft);
  node.children[1].setAttribute('transform',head)
 }else{
  node.lastElementChild.setAttribute('d',ribbon(section,mark==='attack',track.base))
 }
 track.done=t===1
}
function animateOrders(layer,tracks){
 const nodes=layer.querySelectorAll('[data-source]');
 const zones=[...layer.querySelectorAll('[data-sign="defend"]')];
 const lines=[...layer.querySelectorAll('[data-sign="line"]>path')];
 const groups=new Map();
 let end=fadeTime;
 // 先勾边再压入斜纹。残余防线由一端依次加重，随即恢复常态。
 for(const zone of zones){
  const edge=zone.children[1],teeth=zone.lastElementChild;
  const length=edge.getTotalLength();
  edge.animate([
   {strokeDasharray:length,strokeDashoffset:length,fillOpacity:0,strokeWidth:5},
   {strokeDasharray:length,strokeDashoffset:0,fillOpacity:.12,strokeWidth:6.5,offset:.58},
   {strokeDasharray:length,strokeDashoffset:0,fillOpacity:1,strokeWidth:5}
  ],{duration:670,delay:125,fill:'backwards',easing:'ease-in-out'});
  teeth.animate([{opacity:0},{opacity:1}],{duration:250,delay:470,fill:'backwards'})
 }
 lines.forEach((line,i)=>line.animate([
  {opacity:0,strokeWidth:3},{opacity:1,strokeWidth:7,offset:.45},{opacity:1,strokeWidth:4}
 ],{duration:460,delay:(zones.length?440:125)+i*95,fill:'backwards'}));
 tracks.forEach((track,i)=>{
  if(!groups.has(track.id))groups.set(track.id,groups.size);
  track.start=fadeTime+(zones.length?280:lines.length?220:0)+groups.get(track.id)*180;
  track.duration=Math.min(1300,520+track.path.at(-1).s*1.35);
  end=Math.max(end,track.start+track.duration);
  track.node=nodes[i];
  track.node.style.opacity=0
 });
 if(!tracks.length)return;
 const start=performance.now();
 function frame(now){
  const time=reducedOrders.matches?end+1:now-start;
  for(const track of tracks)drawTrack(track,time);
  orderFrame=time<end?requestAnimationFrame(frame):0
 }
 orderFrame=requestAnimationFrame(frame)
}

export { changeOrders, formation };
