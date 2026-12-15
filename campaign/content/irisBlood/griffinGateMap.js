// Lightweight chapter data: battle, editor tests and atlas preview share
// this geometry. No renderer, DOM or runtime imports belong in this module.
const cell=(q,r)=>({q,r});
const city=(q,r,radius,districtId,camp,hp)=>({q,r,radius,districtId,camp,hp});
const unit=(id,type,camp,q,r,rank=0,specializationKey=null,storyCommander=null)=>({
    id,type,camp,q,r,rank,...specializationKey&&{specializationKey},
    ...storyCommander&&{storyCommander},morale:2,canAct:true
});
const label=(q,r,text)=>({q,r,text});
const towerSite=(sector,slot,name,q,r)=>Object.freeze({
    id:'griffin-'+sector+'-'+slot,name,q,r,sector,maxHp:sector==='river'?120:150
});
export const GRIFFIN_CITY_HP = 600;

// Two dormant foundations per sector, all outside the shielded city pools.
// Either river site can be reached from the same navigation basin or, if
// the fleet is lost, contested by artillery from a different part of the bank.
export const GRIFFIN_TOWER_SITES = Object.freeze([
    towerSite('west',1,'门外塔',-5,-1),
    towerSite('west',2,'下游塔',-4,3),
    towerSite('north',1,'北岭塔',-6,-5),
    towerSite('north',2,'兵营北塔',1,-4),
    towerSite('east',1,'东道塔',4,0),
    towerSite('east',2,'林口塔',8,-2),
    towerSite('river',1,'横河塔',5,4),
    towerSite('river',2,'河湾塔',8,1)
]);
export const GRIFFIN_SITES = Object.freeze({
    camp:Object.freeze(cell(-7,-2)),market:Object.freeze(cell(2,5)),mill:Object.freeze(cell(-1,5)),
    outwork:Object.freeze(cell(-2,0)),barracks:Object.freeze(cell(3,-3)),
    bayTown:Object.freeze(cell(-9,1)),bayPort:Object.freeze(cell(-9,2)),
    coastWatch:Object.freeze(cell(6,1))
});
export const GRIFFIN_FERRY_CELLS = Object.freeze([Object.freeze(cell(0,4)),Object.freeze(cell(3,4))]);
export const GRIFFIN_SALVO_BATTERIES = Object.freeze([
    Object.freeze(cell(-5,5)),Object.freeze(cell(-3,5)),Object.freeze(cell(2,6))
]);
export const GRIFFIN_WALLS = Object.freeze([
    [[-4,-1],[-3,-1]],[[-3,-2],[-2,-2]],[[-5,1],[-4,1]],[[-5,2],[-4,2]]
]);
export const GRIFFIN_RAIDS = Object.freeze([
    {id:'griffin-north-raid',round:5,spawn:cell(-2,-5),fallback:cell(-2,-6),target:'camp'},
    {id:'griffin-south-raid',round:9,spawn:cell(8,0),fallback:cell(9,0),target:'market'}
]);

const westFork=[
    [-2,-6,4],[-2,-6,5],[-2,-6,0],[-1,-6,1],[-2,-5,0],[-1,-5,1],
    [-2,-4,0],[-1,-4,1],[-1,-4,0],[0,-4,1],[-1,-3,0],[0,-3,1],
    [0,-3,0],[1,-3,1],[0,-2,0],[1,-2,1],[0,-1,0],[1,-1,1],
    [0,0,0],[1,0,1],[0,1,0],[1,1,1],[0,2,0],[1,2,1],[0,3,0],[1,3,1]
];
// Axial rows. The two shallow crossings stay navigable: a single land
// plug at either would cut the western home port off from the estuary.
const row=(r,...columns)=>columns.map(q=>[q,r]);
const deepWater=[
    ...row(1,7,8,9),
    ...row(2,-10,-8,6,7,8),
    ...row(3,-10,-9,-8,-7,-6,-5,2,6,7,8),
    ...row(4,-11,-10,-9,-8,-7,-6,-5,-4,-3,-2,-1,1,2,4,5,6,7),
    ...row(5,-11,-10,-9,-8,-7,-6,3,4,5,6,7),
    ...row(6,-12,-11,-10,-9,3,4,5,6)
];
const surface=[
    ...deepWater.map(([q,r])=>({q,r,kind:'deepWater'})),
    ...[GRIFFIN_SITES.bayPort,...GRIFFIN_FERRY_CELLS].map(p=>({...p,kind:'shallowWater'}))
];
const waterCells=new Set(surface.map(({q,r})=>q+','+r));
const columns=19,rows=13;
const axialDistance=(a,b)=>Math.max(Math.abs(a.q-b.q),Math.abs(a.r-b.r),Math.abs(a.q+a.r-b.q-b.r));
const {camp,market,mill,outwork,barracks,bayTown,bayPort,coastWatch}=GRIFFIN_SITES;

// Assign the banks and actual capture districts explicitly instead of
// letting nearest cities extend across the river into isolated enclaves.
function districtFor(p) {
    if(p.r>=5)return 2;
    if(axialDistance(p,outwork)<=2)return 3;
    if(axialDistance(p,barracks)<=1)return 4;
    const east=2*p.q+p.r;
    if(east<=-9)return p.r<0?1:5;
    if(p.r<=-2&&east>=-2)return 4;
    if(east>=4)return 6;
    return 3;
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
    ...row(-6,-1,0,5,6),
    ...row(-5,-3,-1,4,5,6,9,12),
    ...row(-4,-7,-5,-4,-3,5,6,8,11),
    ...row(-3,-6,-5,6,7,8,11),
    ...row(-2,-7,5,8,9),
    ...row(-1,-8,2,6,7,9),
    ...row(0,3,6),
    ...row(1,-9,-6,1,2),
    ...row(2,-6,-5,1),
    ...row(3,-4,-2),
    ...row(5,-5,-4), ...row(6,-6,-5,-3)
];
export const griffinBoard = {
    layout:'borderless',dimensions:{columns,rows},trimVerticalFillerRows:1,cameraHome:cell(-1,0),
    cities:[city(camp.q,camp.r,0,1,'crown',200),city(market.q,market.r,0,2,'petra',200),
        city(outwork.q,outwork.r,2,3,'guard',GRIFFIN_CITY_HP),city(barracks.q,barracks.r,1,4,'guard',GRIFFIN_CITY_HP),
        city(bayTown.q,bayTown.r,0,5,'crown',200),city(coastWatch.q,coastWatch.r,0,6,'guard',200)],
    installations:[outwork,barracks].map(site=>({...site,type:'airfield'})),
    ports:[{...bayPort,landQ:bayTown.q,landR:bayTown.r,districtId:5}],
    surface,districts:districtCells,
    terrain:[
        ...woods.map(([q,r])=>({q,r,type:'forest'})),
        ...mountains.map(([q,r])=>({q,r,type:'mountain'}))
    ],
    fortifications:[[-3,-1],[-2,-2],[-4,1],[-4,2],[2,-3],[4,-3]]
        .map(([q,r])=>({q,r,type:'trench'})),
    rivers:[{id:'griffin-west-fork',width:'river',points:westFork.map(([q,r,vertex])=>({q,r,vertex}))}],
    crossings:[5,10,17].map(segmentIndex=>({riverId:'griffin-west-fork',segmentIndex,kind:'bridge'})),
    placeNames:[
        label(camp.q,camp.r,'西营大本营'),label(market.q,market.r,'粮食市场'),label(mill.q,mill.r,'米拉磨坊'),
        label(outwork.q,outwork.r,'狮鹫门外郭'),label(barracks.q,barracks.r,'近卫兵营'),
        label(0,0,'电车大道'),label(bayTown.q,bayTown.r,'西湾镇'),
        label(bayPort.q,bayPort.r,'西湾港'),label(coastWatch.q,coastWatch.r,'东岸哨城')
    ]
};

export const griffinFactions = [
    {id:'crown',name:'奥雷利亚王国',color:'red',controller:'human',flagUrl:'img/flags/aurelia-kingdom.svg',
        active:true,participatesInTurns:true,canRecruit:true},
    {id:'petra',name:'佩特拉自治领',color:'yellow',controller:'scripted',flagUrl:'img/flags/petra-autonomy.svg',
        active:true,participatesInTurns:true,canRecruit:false},
    {id:'guard',name:'狮鹫门守军',color:'purple',controller:'scripted',flagUrl:'img/flags/aurelia-regency.svg',
        active:true,participatesInTurns:true,canRecruit:true}
];
export const griffinStoryCommanders = [
    {id:'adrian',name:'阿德里安·塞雷利亚',portrait:'adrian'},
    {id:'marcus',name:'马库斯',archetype:'centurion'},
    {id:'agrius',name:'阿格利乌斯',archetype:'berserker'},
    {id:'cato',name:'卡托',archetype:'minister'},
    {id:'varo',name:'瓦罗',archetype:'ironGuard'}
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
    unit('crown-river-cruiser','warship','crown',-3,4),
    unit('crown-river-destroyer','destroyer','crown',-4,4),
    unit('crown-estuary-cover','destroyer','crown',-6,3),
    unit('cato','archer','petra',2,5,3,'fieldGun','cato'),
    unit('petra-mill-screen','infantry','petra',-1,5,2,'garrisonInfantry'),
    unit('petra-market-lancers','cavalry','petra',0,6,2,'lightCavalry'),
    unit('varo','infantry','guard',3,-3,4,'garrisonInfantry','varo'),
    unit('guard-north-screen','infantry','guard',-5,-4,2,'garrisonInfantry'),
    unit('guard-north-wall','infantry','guard',-2,-2,2,'garrisonInfantry'),
    unit('guard-gate-screen','infantry','guard',-4,0,2,'garrisonInfantry'),
    unit('guard-gate-south','infantry','guard',-3,2,2,'assaultInfantry'),
    unit('guard-barracks-screen','infantry','guard',3,-4,2,'garrisonInfantry'),
    unit('guard-south-rider','cavalry','guard',-3,3,2,'lightCavalry'),
    unit('guard-east-rider','cavalry','guard',2,2,2,'heavyCavalry'),
    unit('guard-gate-gun','archer','guard',-3,0,2,'fieldGun'),
    unit('guard-barracks-gun','archer','guard',4,-3,2,'fieldGun'),
    unit('guard-pass-rider','cavalry','guard',-3,-5,2,'lightCavalry'),
    unit('guard-bridge-screen','infantry','guard',1,-6,2,'assaultInfantry'),
    unit('guard-east-screen','infantry','guard',4,-1,2,'garrisonInfantry'),
    unit('guard-mill-screen','infantry','guard',-5,2,2,'assaultInfantry'),
    unit('guard-bank-rider','cavalry','guard',5,1,2,'heavyCavalry'),
    unit('guard-north-battery','shoreBattery','guard',5,2),
    unit('guard-bridge-battery','shoreBattery','guard',3,2),
    unit('guard-river-destroyer','destroyer','guard',4,4),
    unit('guard-estuary-destroyer','destroyer','guard',6,2),
    unit('guard-river-cruiser','warship','guard',4,5)
];

export const griffinObjectives = {
    gateway:{title:'攻占狮鹫门外郭与近卫兵营',detail:'同一回合摧毁三座供能塔。攻占外郭后，兵营护盾才会解除。',
        active:true,main:true,highlight:{tiles:[GRIFFIN_SITES.outwork,GRIFFIN_SITES.barracks]}},
    supply:{title:'守住西营与粮食市场',detail:'不让敌军占领这两处据点。',active:true,main:false}
};
