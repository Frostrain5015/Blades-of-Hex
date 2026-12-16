import { AURELIA_REGENT_NAME } from '../aureliaRegency.js';
// Keep this atlas map independent of the battle rules chunk.
const HEX_NEIGHBORS = [[1,0],[1,-1],[0,-1],[-1,0],[-1,1],[0,1]];

const cell=(q,r)=>({q,r});
const key=({q,r})=>q+','+r;
const point=(col,r)=>cell(col-Math.floor(r/2),r);
const columns=19,rows=13;
// Keep the four guns and their trenches in one evenly spaced shoreline row.
export const FORD_MORTARS=[-7,-2,3,8].map((c,i)=>({id:'ford-mortar-'+(i+1),...point(c,4)}));

export const FORD_SITES={
    yard:cell(-6,-1),hospital:cell(-2,-4),mill:cell(-6,5),dock:cell(8,-1),
    harbor:cell(8,0),ford:cell(-6,2),slope:cell(1,-3),cutoff:cell(5,-2),southernCommand:cell(-1,5)
};
const {yard,hospital,mill,dock,harbor}=FORD_SITES;
export const FORD_RUNES=[[-1,-3],[3,-2]].map(p=>cell(...p));
export const FORD_DOCK=[[7,-3],[7,-2],[8,-2],[9,-2],[7,-1],[8,-1],[9,-1]].map(p=>cell(...p));
const portDistrictKeys=new Set(['7,-1','8,-1','9,-1']);
const trace=[[-7,-1],[-6,-1],[-5,-1],[-4,-1],[-3,-2],[-2,-3],[-1,-3],[0,-3],
    [1,-3],[2,-3],[3,-3],[3,-2],[4,-2],[5,-2],[6,-2],[7,-2],[8,-2],[8,-1]];
const road=new Set(trace.map(p=>p.join()));
const grid=[];
for(let r=-6;r<=6;r++) for(let c=-9;c<=9;c++) grid.push(point(c,r));

// A broken west span and a broad middle channel. Both shores have a
// shallow first ring. No artificial blocks or special movement tax.
const wets=new Set(grid.filter(({q,r})=>r>=1&&r<=3 || r===0&&q>=7).map(key));
const dry=new Set(grid.map(key).filter(k=>!wets.has(k)));
const surface=grid.filter(p=>wets.has(key(p))).map(({q,r})=>({
    q,r,kind:HEX_NEIGHBORS.some(([dq,dr])=>dry.has(key({q:q+dq,r:r+dr})))?'shallowWater':'deepWater'
}));
const city=(site,camp,districtId,hp,extra={})=>({...site,camp,districtId,hp,maxHp:hp,income:false,radius:0,...extra});
const cliffs=new Set([
    [-5,-6],[-4,-6],[-3,-6],[-2,-6],[-1,-6],[0,-6],[1,-6],[2,-6],[3,-6],[4,-6],[5,-6],[6,-6],
    [-2,-5],[-1,-5],[0,-5],[1,-5],[2,-5],[3,-5],[5,-5],[6,-5],[7,-5],
    [-2,-4],[-1,-4],[0,-4],[1,-4],[2,-4],[5,-4],[6,-4],[7,-4],[8,-4],
    [-3,-3],[4,-3],[5,-3],[6,-3],[-2,-2],[-1,-2],[0,-2],[1,-2],
    [-3,-1],[-2,-1],[0,-1],[1,-1],[2,-1],[4,-1],[5,-1],[-1,0],[1,0],[3,0],[5,0]
].map(c=>c.join()));
const flats=new Set([
    ...[yard,hospital,mill,dock,...FORD_DOCK,FORD_SITES.southernCommand,...FORD_MORTARS].map(key),
    '-3,-3','4,-4','-7,-1','-7,-2','-7,0','-6,-2','-6,0','-5,-2','-5,-1','-5,0',
    '-4,-2','-4,0','1,-3','2,-3','3,-2','5,-2','6,-2','7,-2','7,-1'
]);
const woods=new Set([
    [-9,-5],[-8,-5],[-7,-5],[-6,-5],[-8,-4],[-7,-4],[-6,-4],[-5,-4],
    [-8,-3],[-6,-3],[-5,-3],[-4,-3],[-3,-4],[-2,-3],[3,-4],[4,-4],[8,-3],[9,-3],
    [-8,-2],[-8,-1],[-7,-3],[-6,-3],[-4,-1],[-4,0],[-3,0],[-2,0],[0,0],[2,0],[4,0],
    [-9,4],[-8,4],[-7,4],[-5,4],[-3,4],[-1,4],[1,4],[3,4],[5,4],[6,4],
    [-10,5],[-8,5],[-4,5],[-2,5],[0,5],[2,5],[4,5],[6,5]
].map(c=>c.join()));
const terrain=grid.flatMap(tile=>{
    const k=key(tile);
    if(!dry.has(k)||road.has(k)||flats.has(k))return [];
    const type=cliffs.has(k)?'mountain':woods.has(k)?'forest':null;
    return type?[{...tile,type}]:[];
});
const column=t=>t.q+Math.floor(t.r/2);
const portDistrict=t=>portDistrictKeys.has(key(t));
// This is occupied ground, not a city to capture during the evacuation.
// Give it its own border id so neither a western town nor the port can
// repaint the mountain pass by entering a single city hex.
export const FORD_OCCUPIED_DISTRICT=6;
export const FORD_OCCUPIED_NORTH=grid.filter(t=>dry.has(key(t))&&t.r<=0&&!portDistrict(t)
    && (column(t)>=1||t.r<=-3&&column(t)>=-1));
const occupiedKeys=new Set(FORD_OCCUPIED_NORTH.map(key));
const districts=grid.filter(t=>dry.has(key(t))&&!occupiedKeys.has(key(t))).map(t=>{
    const c=column(t);
    let districtId=t.r>=4?5:portDistrict(t)?4:c<=-7?1:c<=-4?2:3;
    if(key(t)===key(yard))districtId=1;
    if(key(t)===key(hospital))districtId=3;
    return {...t,districtId};
});
export const fordBoard={
    layout:'borderless',autoDistricts:false,dimensions:{columns,rows},trimVerticalFillerRows:1,
    cameraHome:cell(0,0),surface,terrain,districts,
    cities:[city(yard,'guard',1,0),city(cell(-5,-1),'crown',2,0),
        city(hospital,'crown',3,0),city(dock,'fleet',4,0),city(mill,'guard',5,220)],
    ports:[{...harbor,landQ:dock.q,landR:dock.r,districtId:4}],
    roads:[{kind:'notch',cells:trace}],
    fortifications:[
        ...[[-3,-2],[-2,-3],[2,-3],[4,-2],[6,-2]].map(([q,r])=>({q,r,type:'trench'})),
        ...FORD_MORTARS.map(({q,r})=>({q,r,type:'trench'}))
    ],
    placeNames:[{...yard,text:'辎重场'},{...dock,text:'货运码头'}],
    riverLabels:[{id:'yser',name:'伊瑟河',cells:[[-5,2],[-4,2],[-3,2],[-2,2],[-1,2],[0,2],[1,2]]}]
};
export const FORD_WIN_ROUND=10;
const royalFlag='img/flags/aurelia-kingdom.svg';
export const fordFactions=[
    {id:'crown',name:'奥雷利亚王国',color:'red',flagUrl:royalFlag,controller:'human'},
    {id:'guard',name:AURELIA_REGENT_NAME,color:'purple',flagUrl:'img/flags/aurelia-regency.svg',controller:'scripted'},
    {id:'fleet',name:'王国撤离船队',color:'red',flagUrl:royalFlag,controller:'scripted',participatesInTurns:false},
    {id:'veterans',name:'东征老兵',color:'red',flagUrl:'img/flags/aurelia-unrallied.svg',controller:'scripted',participatesInTurns:false,active:false}
].map(f=>({active:true,participatesInTurns:true,canRecruit:false,...f}));
export const fordStoryCommanders=[
    {id:'adrian',name:'阿德里安',portrait:'adrian'},
    {id:'marcus',name:'马库斯',archetype:'centurion'},
    {id:'titus',name:'提图斯',portrait:'titus'},
    {id:'nia',name:'妮娅',portrait:'nia'},
    {id:'rufus',name:'鲁弗斯',archetype:'staller'}
];
const soldier=(id,type,camp,q,r,extras={})=>({id,type,camp,q,r,canAct:true,morale:2,...extras});
const crown=(id,type,q,r,extras)=>soldier(id,type,'crown',q,r,extras);
const guard=(id,type,q,r,extras)=>soldier(id,type,'guard',q,r,extras);
const fleet=(id,type,q,r,extras)=>soldier(id,type,'fleet',q,r,extras);
const ranked=(rank,specializationKey,extras)=>({rank,specializationKey,...extras});
export const FORD_VETERANS=['ford-veteran-west','ford-veteran-east'];
export const FORD_VANGUARD=['ford-cutoff-rider','ford-cutoff-gun'];
export const FORD_LEADERS=['adrian','marcus','titus'];
export const FORD_REQUIRED=['adrian','marcus'];
export const fordUnits=[
    crown('adrian','infantry',-5,-1,{storyCommander:'adrian',hpPct:85}),
    crown('marcus','cavalry',-5,-2,ranked(3,'heavyCavalry',{storyCommander:'marcus',hpPct:85})),
    crown('titus','infantry',-4,0,ranked(1,'assaultInfantry',{storyCommander:'titus'})),
    crown('ford-shield','infantry',-4,-1,ranked(2,'garrisonInfantry',{hpPct:86})),
    crown('ford-road-gun','archer',-5,0,ranked(2,'fieldGun')),
    crown('ford-rear-horse','cavalry',-6,-2,ranked(1,'lightCavalry')),
    crown('ford-guard','infantry',-4,-2,ranked(1,'assaultInfantry')),
    soldier(FORD_VETERANS[0],'infantry','veterans',-3,-3,ranked(2,'garrisonInfantry',{hpPct:63,canAct:false})),
    soldier(FORD_VETERANS[1],'infantry','veterans',4,-4,ranked(2,'assaultInfantry',{hpPct:69,canAct:false})),
    fleet('nia','warship',8,0,{storyCommander:'nia',rank:2,specializationKey:'fleetCruiser'}),
    fleet('ford-ship','destroyer',7,0),
    fleet('ford-harbor-watch','infantry',9,-2,ranked(1,'garrisonInfantry')),
    guard('ford-bank-screen','destroyer',7,1,{canAct:false}),
    guard('ford-west-front-a','infantry',-8,-1,ranked(3,'garrisonInfantry')),
    guard('ford-west-front-b','infantry',-7,0,ranked(2,'assaultInfantry')),
    guard('ford-west-front-c','infantry',-7,-3,ranked(2,'garrisonInfantry')),
    guard('ford-west-gun-a','archer',-8,0,ranked(2,'fieldGun')),
    guard('ford-west-gun-b','archer',-8,-2,ranked(2,'fieldGun')),
    guard('ford-west-horse-a','cavalry',-9,0,ranked(2,'lightCavalry')),
    guard('ford-west-horse-b','cavalry',-6,-4,ranked(2,'heavyCavalry')),
    guard('ford-west-front-d','infantry',-7,-4,ranked(2,'garrisonInfantry')),
    guard('ford-pass-watch','infantry',0,-3,ranked(1,'garrisonInfantry')),
    guard('ford-pass-flank','infantry',1,-2,{hpPct:83}),
    guard(FORD_VANGUARD[0],'cavalry',4,-2,ranked(1,'heavyCavalry')),
    guard(FORD_VANGUARD[1],'archer',5,-2,ranked(1,'fieldGun')),
    guard('rufus','infantry',FORD_SITES.southernCommand.q,FORD_SITES.southernCommand.r,
        ranked(4,'garrisonInfantry',{storyCommander:'rufus',canAct:false})),
    guard('ford-south-guard-a','infantry',-6,4,ranked(3,'garrisonInfantry')),
    guard('ford-south-guard-b','infantry',2,4,ranked(3,'garrisonInfantry')),
    ...FORD_MORTARS.map(p=>guard(p.id,'archer',p.q,p.r,ranked(2,'fieldGun',{canAct:false})))
];
export const FORD_WEST_WAVES=[
    {at:2,members:[['ford-west-2a','infantry',-7,-2],['ford-west-2b','cavalry',-9,0]]},
    {at:4,members:[['ford-west-4a','archer',-8,-1],['ford-west-4b','infantry',-7,-3]]},
    {at:6,members:[['ford-west-6a','cavalry',-8,0],['ford-west-6b','infantry',-8,-2]]}
];
export const FORD_INTERCEPT=[['ford-pass-reserve-a','infantry',2,-3],['ford-pass-reserve-b','infantry',3,-2]];
export const fordObjectives={
    escort:{title:'在'+FORD_WIN_ROUND+'回合内抵达货运码头',detail:'护送阿德里安与马库斯自货运码头撤离。',
        active:true,main:true,highlight:{tiles:[dock]}},
    veterans:{title:'接应东征老兵',detail:'与两支受困老兵会合，护送他们抵达货运码头。',
        active:true,main:false,silentNotice:true,highlight:{tiles:[cell(-3,-3),cell(4,-4)],alongsideMain:true}},
    cutoff:{title:'击退鲁弗斯的前锋',detail:'击溃在北岸阻拦撤离的两支部队。',
        active:true,main:false,silentNotice:true,highlight:{tiles:[cell(4,-2),cell(5,-2)]}}
};
