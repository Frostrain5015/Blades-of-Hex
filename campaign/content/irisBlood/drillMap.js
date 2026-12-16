import { AURELIA_REGENT_NAME } from '../aureliaRegency.js';

// One source for the briefing, field, objectives and the scripted relief.
export const drillFlags = {
    center: { q: 0, r: -1, camp: 'guard', districtId: 1 },
    west: { q: -5, r: 2, camp: 'crown', districtId: 2 }
};

// The ditch follows shared hex edges, not impassable water tiles. The
// player can take either bridge, ford it or ride round its western end.
const edge = (q, vertex) => ({ q, r: 0, vertex });
const ditch = [edge(-4, 2)];
for (let q = -4; q <= 4; q++) ditch.push(edge(q, 1), edge(q, 0));

const muster = {q:4,r:2,camp:'crown',districtId:3};
const siteList = [...Object.values(drillFlags),muster];
const frame = { layout:'borderless', dimensions:{columns:13,rows:9} };
export const DRILL_GALLERY_EDGE = 4;

// The ditch separates the flag's north ground from the two south camps.
// Halfway between those camps is their own boundary. Claim every field
// hex exactly once; never paint the rows behind the spectator walls.
const midColumn = (drillFlags.west.q + drillFlags.west.r/2 + muster.q + muster.r/2)/2;
const districts = [];
const halfCols = Math.floor(frame.dimensions.columns/2);
for (let r=1-DRILL_GALLERY_EDGE; r<DRILL_GALLERY_EDGE; r++) {
    for (let col=-halfCols; col<=halfCols; col++) {
        const q=col-Math.floor(r/2);
        const site=r<=0 ? drillFlags.center : q+r/2<midColumn ? drillFlags.west : muster;
        districts.push({q,r,districtId:site.districtId});
    }
}
export const drillBoard = {
    ...frame, trimVerticalFillerRows: 2, neutralFiller:true,
    cities:siteList.map(({q,r,camp,districtId})=>({q,r,camp,districtId,radius:0,maxHp:0,hp:0,income:false})),
    autoDistricts:false,
    districts,
    cameraHome: { q: 0, r: 0 },
    rivers: [{ id: 'ditch', width:'stream', points: ditch }],
    crossings: [4, 13].map((segmentIndex, i) => ({
        id: 'bridge-' + i, riverId: 'ditch', segmentIndex, kind: 'bridge'
    })),
    terrain: [
        [-4,-4], [-3,-4], [-1,-4], [0,-4], [1,-4], [4,-4], [5,-4], [7,-4], [8,-4],
        [-1,-3], [4,-3], [6,-3], [7,-3], [6,-2], [6,-1], [5,0], [5,1],
        [-7,3], [-7,4], [-6,4], [-3,4], [2,4], [3,4], [4,3]
    ].map(([q, r]) => ({ q, r, type: 'forest' }))
};

export const drillUnits = [
    { id:'marcus',type:'cavalry',camp:'crown',q:-1,r:3,storyCommander:'marcus',rank:2 },
    { id:'titus',type:'infantry',camp:'crown',q:1,r:2,storyCommander:'titus',rank:1,specializationKey:'assaultInfantry' },
    { id:'west-recruits',type:'infantry',camp:'crown',q:-3,r:2 },
    { id:'east-recruits',type:'infantry',camp:'crown',q:2,r:3 },
    { id:'flag-guard',type:'infantry',camp:'guard',q:0,r:-1 },
    { id:'wing-guard',type:'infantry',camp:'guard',q:2,r:-2 }
].map(spec => ({ rank: 0, morale: 2, canAct: true, ...spec }));

// These are ordinary pieces in the inactive scripted neutral seat. The
// original six above remain the whole initial combat force/briefing preview.
export const drillSpectators = [
    {id:'varro',q:1,r:-DRILL_GALLERY_EDGE,storyCommander:'varro'},
    {id:'severus',q:3,r:-DRILL_GALLERY_EDGE,storyCommander:'severus'},
    ...[-3,-2,-1,5,6,7].map((q,i)=>({id:'north-watcher-'+i,q,r:-DRILL_GALLERY_EDGE})),
    ...[-7,-6,-5,1,2,3].map((q,i)=>({id:'south-watcher-'+i,q,r:DRILL_GALLERY_EDGE}))
].map(spec=>({...spec,type:'infantry',camp:'neutral',canAct:false}));

export const drillFactions = [
    { id:'crown',name:'奥雷利亚王国',color:'red',controller:'human',flagUrl:'img/flags/aurelia-kingdom.svg' },
    { id:'guard',name:AURELIA_REGENT_NAME,color:'purple',controller:'scripted',flagUrl:'img/flags/aurelia-regency.svg' },
    { id:'neutral',name:'观众',color:'gray',controller:'scripted',active:false,participatesInTurns:false }
].map(f => ({ active:true, participatesInTurns:true, ...f, canRecruit:false }));

export const drillObjectives = {
    center: { title:'夺取中旗',detail:'击退近卫第三纵队，派一支部队占领校场中央的军旗。',
        active:true,main:true,highlight:{tiles:[drillFlags.center]} },
    west: { title:'守住西营',detail:'挡住沿西沟绕来的骑兵，别让他们夺走营旗。',
        active:false,main:false,highlight:{tiles:[drillFlags.west], alongsideMain:true} }
};
