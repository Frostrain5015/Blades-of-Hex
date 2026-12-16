import { AURELIA_REGENT_NAME } from '../aureliaRegency.js';
// Lightweight chapter data: battle, editor tests and atlas preview share
// this geometry. No renderer, DOM or runtime imports belong in this module.
const cell=(q,r)=>({q,r});
const city=(q,r,radius,districtId,camp,hp)=>({q,r,radius,districtId,camp,hp});
const unit=(id,type,camp,q,r,rank=0,specializationKey=null,storyCommander=null)=>({
    id,type,camp,q,r,rank,...specializationKey&&{specializationKey},
    ...storyCommander&&{storyCommander},morale:2,canAct:true
});
const label=(q,r,text)=>({q,r,text});
const towerSite=(sector,slot,name,q,r,phase='outer',surface='land')=>Object.freeze({
    id:'griffin-'+sector+'-'+slot,name,q,r,sector,phase,surface,maxHp:220
});
export const GRIFFIN_CITY_HP = 600;

// Before the gate falls, one tower draws from the western approach and
// one from the banks. The fallback line uses the two eastern districts.
export const GRIFFIN_TOWER_SITES = Object.freeze([
    towerSite('west',2,'下游塔',-5,1),
    towerSite('north',1,'北岭塔',-6,-5),
    towerSite('north',2,'北坡塔',-4,-4),
    towerSite('river',1,'河口塔',7,0,'both'),
    towerSite('river',2,'汇流塔',0,2),
    towerSite('north',3,'北哨塔',2,-5,'inner'),
    towerSite('north',4,'营外塔',5,-4,'inner'),
    towerSite('east',1,'东街塔',5,-1,'inner'),
    towerSite('east',2,'林间塔',7,-3,'inner'),
    towerSite('east',3,'高林塔',8,-2,'inner'),
    towerSite('river',3,'电车塔',3,1,'inner')
]);
export const GRIFFIN_SITES = Object.freeze({
    camp:Object.freeze(cell(-7,-2)),market:Object.freeze(cell(2,5)),mill:Object.freeze(cell(-1,5)),
    outwork:Object.freeze(cell(-2,0)),barracks:Object.freeze(cell(3,-3)),
    bayTown:Object.freeze(cell(-9,1)),bayPort:Object.freeze(cell(-9,2)),
    coastWatch:Object.freeze(cell(6,1)),reliefBattery:Object.freeze(cell(3,2))
});
export const GRIFFIN_FERRY_CELLS = Object.freeze([cell(-1,4),cell(-1,3),cell(0,4),cell(0,3),cell(3,4),cell(4,3)].map(Object.freeze));
export const GRIFFIN_BRIDGE_CELLS = Object.freeze([cell(0,0),cell(1,0),cell(2,0),cell(3,0)].map(Object.freeze));
export const GRIFFIN_MINES=Object.freeze([cell(2,-1),cell(2,2)].map(Object.freeze));
export const GRIFFIN_SALVO_BATTERIES = Object.freeze([
    Object.freeze({id:'petra-salvo-west',...cell(-5,5)}),
    Object.freeze({id:'petra-salvo-east',...cell(-3,5)})
]);
export const GRIFFIN_SALVO_BATTERY_HP=800;
export const GRIFFIN_SALVO_SHOTS=GRIFFIN_SALVO_BATTERIES.length+1;
export const GRIFFIN_ROADS = Object.freeze([
    {kind:'avenue',cells:[[-8,0],[-7,0],[-6,0],[-5,0],[-4,0],[-3,0],[-2,0],[-1,0],[0,0],[1,0],[2,0],[3,0]]},
    {kind:'barracks',cells:[[3,0],[3,-1],[3,-2],[3,-3]]},
    {kind:'notch',cells:[[-6,-2],[-5,-2],[-4,-2],[-3,-2],[-3,-1],[-2,-1],[-2,0]]}
]);
// The playable rows start at -6. Leave three rows above transport drops.
export const GRIFFIN_AIRDROP_MIN_ROW = -3;
export const GRIFFIN_RAIDS = Object.freeze([
    {id:'griffin-north-raid',round:7,spawn:cell(-3,-3),fallback:cell(-3,-4),alternate:cell(-2,-5),target:'outwork',rank:1},
    {id:'griffin-north-raid-center',round:7,spawn:cell(-4,-3),fallback:cell(-6,-3),alternate:cell(-7,-4),target:'outwork',rank:1},
    {id:'griffin-south-raid',round:9,spawn:cell(8,0),fallback:cell(9,0),target:'market'}
]);

// The northwestern tributary curves into the Yser. Both water rows
// continue below the two-span tram bridge, and the shoals remain water.
const row=(r,...columns)=>columns.map(q=>[q,r]);
const branchColumns=[
    [-1,0],[-1,0],[-1,0,1],[0,1],[0,1],[0,1,2],[1,2],[1,2],[1,2]
];
const branch=branchColumns.flatMap((qs,i)=>row(i-6,...qs));
const riverBed=[
    ...branch,
    ...row(1,7,8,9),
    ...row(2,-10,-8,-4,6,7,8),
    ...row(3,-10,-9,-8,-7,-6,-5,-4,-3,-2,-1,1,2,3,5,6,7,8),
    ...row(4,-11,-10,-9,-8,-7,-6,-5,-4,-3,-2,-1,1,2,4,5,6,7),
    ...row(5,-11,-10,-9,-8,-7,-6,3,4,5,6,7),
    ...row(6,-12,-11,-10,-9,3,4,5,6)
];
const columns=19,rows=13;
const waterPoints=Array.from(new Map([
    ...riverBed.map(([q,r])=>cell(q,r)),GRIFFIN_SITES.bayPort,...GRIFFIN_FERRY_CELLS
].map(p=>[p.q+','+p.r,p])).values());
const waterCells=new Set(waterPoints.map(({q,r})=>q+','+r));
const adjacent=[[1,0],[0,1],[-1,1],[-1,0],[0,-1],[1,-1]];
function isDryShore(q,r) {
    const col=q+Math.floor(r/2);
    return Math.abs(r)<=Math.floor(rows/2)&&Math.abs(col)<=Math.floor(columns/2)&&!waterCells.has(q+','+r);
}
// The first playable water ring along each bank is shallow. Keep the
// isolated pocket between the two Petra ford approaches shallow as well.
const extraShoals=new Set(['1,3']);
const surface=waterPoints.map(({q,r})=>({
    q,r,kind:(extraShoals.has(q+','+r)||adjacent.some(([dq,dr])=>isDryShore(q+dq,r+dr)))?'shallowWater':'deepWater'
}));
const {camp,market,mill,outwork,barracks,bayTown,bayPort,coastWatch,reliefBattery}=GRIFFIN_SITES;
const key=({q,r})=>q+','+r;
const outworkFootprint=[
    ...row(-4,-2), ...row(-3,-2,-1), ...row(-2,-3,-2,-1), ...row(-1,-4,-3,-2,-1),
    ...row(0,-4,-3,-2,-1,0), ...row(1,-4,-3,-2,-1), ...row(2,-3,-2)
].map(([q,r])=>cell(q,r));
const outworkKeys=new Set(outworkFootprint.map(key));

// Assign the banks and actual capture districts explicitly instead of
// letting nearest cities extend across the river into isolated enclaves.
function districtFor(p) {
    if(p.r>=5)return 2;
    if(outworkKeys.has(key(p)))return 3;
    const branchBank=branchColumns[p.r+6];
    if(branchBank && p.q>branchBank.at(-1))return p.r<=-2 || p.q<=3?4:6;
    return 2*p.q+p.r<=-9?(p.r<0?1:5):3;
}
const districtCells=[];
for(let r=-6;r<=6;r++)for(let col=-9;col<=9;col++){
    const q=col-Math.floor(r/2);
    if(!waterCells.has(q+','+r))districtCells.push({q,r,districtId:districtFor({q,r})});
}
export function isGriffinSalvoCenter(tile) {
    if(!tile || tile.renderOnly || tile.playable===false || !Number.isInteger(tile.q) || !Number.isInteger(tile.r))return false;
    const {q,r}=tile,col=q+Math.floor(r/2);
    return Math.abs(r)<=6&&Math.abs(col)<=9&&(r<5||waterCells.has(q+','+r));
}
// Wooded approaches break up the two ridges. The northern bridge road,
// the gate approach and the eastern road into the port stay open.
const mountains=[
    ...row(-6,-6,-5,-4,-3,7,8,9,10,11,12),
    ...row(-5,-6,-5,-4,7,8,10,11),
    ...row(-4,-6,9,10), ...row(-3,9,10), ...row(-2,10),
    ...row(6,-8,-7)
];
const woods=[
    ...row(-6,5,6),
    ...row(-5,-3,4,5,6,9,12),
    ...row(-4,-7,-5,-4,-3,5,6,8,11),
    ...row(-3,-6,-5,6,7,8,11),
    ...row(-2,-7,5,8,9),
    ...row(-1,-8,6,7,9),
    ...row(0,3,6),
    ...row(1,-9,-6),
    ...row(2,-6,-5),
    ...row(5,-5,-4), ...row(6,-6,-5,-3)
];
export const griffinBoard = {
    layout:'borderless',dimensions:{columns,rows},trimVerticalFillerRows:1,cameraHome:cell(-1,0),
    cities:[city(camp.q,camp.r,0,1,'crown',200),city(market.q,market.r,0,2,'petra',200),
        {...city(outwork.q,outwork.r,2,3,'guard',GRIFFIN_CITY_HP),footprint:outworkFootprint},
        city(barracks.q,barracks.r,1,4,'guard',GRIFFIN_CITY_HP),
        city(bayTown.q,bayTown.r,0,5,'crown',200),city(coastWatch.q,coastWatch.r,0,6,'guard',200)],
    installations:[outwork,barracks].map(site=>({...site,type:'airfield'})),
    ports:[{...bayPort,landQ:bayTown.q,landR:bayTown.r,districtId:5}],
    surface,districts:districtCells,roads:GRIFFIN_ROADS,bridge:GRIFFIN_BRIDGE_CELLS,
    terrain:[
        ...woods.map(([q,r])=>({q,r,type:'forest'})),
        ...mountains.map(([q,r])=>({q,r,type:'mountain'}))
    ],
    fortifications:[[-3,-2],[-2,-2],[-4,1],[-3,2],[2,-3],[4,-3],[market.q,market.r]]
        .map(([q,r])=>({q,r,type:'trench'})),
    rivers:[],crossings:[],
    // Canonical names/river junction from the world and Akros atlases.
    riverLabels:[
        {id:'yser',name:'伊瑟河',cells:[[-10,3],[-9,4],[-8,4],[-7,4]]},
        {id:'lotin',name:'洛汀河',cells:[[0,-5],[0,-4],[1,-3],[1,-2]]}
    ],
    placeNames:[label(outwork.q,outwork.r,'狮鹫门'),label(barracks.q,barracks.r,'近卫军营')]
};

export const griffinFactions = [
    {id:'crown',name:'奥雷利亚王国',color:'red',controller:'human',flagUrl:'img/flags/aurelia-kingdom.svg',
        active:true,participatesInTurns:true,canRecruit:true},
    {id:'petra',name:'佩特拉自治领',color:'yellow',controller:'scripted',flagUrl:'img/flags/petra-autonomy.svg',
        active:true,participatesInTurns:true,canRecruit:false},
    {id:'guard',name:AURELIA_REGENT_NAME,color:'purple',controller:'scripted',flagUrl:'img/flags/aurelia-regency.svg',
        active:true,participatesInTurns:true,canRecruit:true}
];
export const griffinStoryCommanders = [
    {id:'adrian',name:'阿德里安·塞雷利亚',portrait:'adrian'},
    {id:'marcus',name:'马库斯',archetype:'centurion'},
    {id:'agrius',name:'阿格利乌斯',archetype:'berserker'},
    {id:'cato',name:'卡托',archetype:'minister'},
    {id:'varo',name:'瓦罗',archetype:'ironGuard'}
];

export const griffinFleetGroups=[
    {id:'marcus-west-bay-fleet',unitIds:['crown-river-cruiser','crown-river-destroyer']},
    {id:'agrius-yser-fleet',unitIds:['crown-estuary-cover','crown-yser-escort']}
];

export const griffinUnits = [
    unit('marcus','cavalry','crown',-7,-1,3,'lightCavalry','marcus'),
    unit('agrius','cavalry','crown',0,5,3,'lightCavalry','agrius'),
    unit('adrian','infantry','crown',-6,-2,0,null,'adrian'),
    unit('crown-north-gun-a','archer','crown',-8,-2,2,'fieldGun'),
    unit('crown-north-screen','infantry','crown',-7,-3,2,'garrisonInfantry'),
    unit('crown-north-gun-b','archer','crown',-9,0,2,'fieldGun'),
    unit('crown-center-screen','infantry','crown',-8,0,2,'assaultInfantry'),
    unit('crown-center-rider','cavalry','crown',-7,2,2,'heavyCavalry'),
    unit('crown-center-gun','archer','crown',-8,1,2,'fieldGun'),
    unit('crown-south-gun','archer','crown',-2,5,2,'fieldGun'),
    unit('crown-south-rider','cavalry','crown',1,5,2,'lightCavalry'),
    // Marcus: short line off West Bay. Agrius: same-bank cover for Cato.
    // The east pair stays in the northern row; neither ford is occupied.
    unit('crown-river-cruiser','warship','crown',-9,4),
    unit('crown-river-destroyer','destroyer','crown',-8,3),
    unit('crown-estuary-cover','destroyer','crown',2,3),
    unit('crown-yser-escort','destroyer','crown',3,3),
    unit('cato','archer','petra',2,5,4,'antiAirArtillery','cato'),
    ...GRIFFIN_SALVO_BATTERIES.map(({id,q,r})=>unit(id,'archer','petra',q,r,2,'fieldGun')),
    unit('petra-mill-screen','infantry','petra',-1,5,2,'garrisonInfantry'),
    unit('petra-market-lancers','cavalry','petra',0,6,2,'lightCavalry'),
    unit('varo','infantry','guard',outwork.q,outwork.r,4,'garrisonInfantry','varo'),
    unit('guard-north-screen','infantry','guard',-3,-2,2,'garrisonInfantry'),
    unit('guard-north-wall','infantry','guard',-2,-2,2,'garrisonInfantry'),
    unit('guard-gate-screen','infantry','guard',-4,0,2,'garrisonInfantry'),
    unit('guard-gate-south','infantry','guard',-3,2,2,'assaultInfantry'),
    unit('guard-barracks-screen','infantry','guard',3,-4,2,'garrisonInfantry'),
    unit('guard-south-rider','cavalry','guard',-2,1,2,'lightCavalry'),
    unit('guard-east-rider','cavalry','guard',4,1,2,'heavyCavalry'),
    unit('guard-gate-gun','archer','guard',-3,0,2,'fieldGun'),
    unit('guard-barracks-gun','archer','guard',4,-3,2,'fieldGun'),
    unit('guard-pass-rider','cavalry','guard',-3,-5,2,'lightCavalry'),
    unit('guard-bridge-screen','infantry','guard',1,-6,2,'assaultInfantry'),
    unit('guard-east-screen','infantry','guard',4,-1,2,'garrisonInfantry'),
    unit('guard-mill-screen','infantry','guard',-5,2,2,'assaultInfantry'),
    unit('guard-bank-rider','cavalry','guard',5,1,2,'heavyCavalry'),
    unit('guard-upstream-battery','shoreBattery','guard',2,-4),
    unit('guard-north-battery','shoreBattery','guard',3,-1),
    unit('guard-bridge-battery','shoreBattery','guard',reliefBattery.q,reliefBattery.r),
    unit('guard-river-destroyer','destroyer','guard',5,4),
    unit('guard-estuary-destroyer','destroyer','guard',6,2),
    unit('guard-river-cruiser','warship','guard',4,5)
];

export const griffinObjectives = {
    gateway:{title:'占领狮鹫门',detail:'同一回合摧毁两座供能塔，击退瓦罗并占领狮鹫门外郭。',
        active:true,main:true,highlight:{tiles:[GRIFFIN_SITES.outwork]}},
    vanguard:{title:'击败瓦罗的近卫军',detail:'击败瓦罗。',
        active:false,main:true,highlight:{unit:'varo'}},
    relief:{title:'解围佩特拉炮阵',detail:'摧毁东边海岸的近卫军岸防设施，以使卡托能够利用佩特拉的炮兵部队为您提供支援。',
        active:true,main:false,highlight:{tiles:[GRIFFIN_SITES.reliefBattery]}}
};
