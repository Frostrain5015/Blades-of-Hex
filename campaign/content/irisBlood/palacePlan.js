// Pure stage data. The atlas must not load the battle runtime, rules or Pixi.
const locations = [
    [-8,0,'青铜正门破口'],[-5,4,'王室圣堂'],[-1,-4,'王室御库'],[-2,0,'外廷正殿'],
    [8,-3,'北内廷卫营'],[8,3,'南内廷卫营'],[6,0,'王座厅'],
    [3,-2,'北翼拱门堡'],[3,2,'南翼拱门堡'],[2,0,'御道长阶']
];
const unit = (id,type,camp,q,r,rank,specializationKey,storyCommander) =>
    ({id,type,camp,q,r,rank,specializationKey,storyCommander});
const watch = (id,q,r) => unit(id,'infantry','guard',q,r,2,'garrisonInfantry');
const regular = (id,type,q,r,specializationKey) => unit(id,type,'crown',q,r,2,specializationKey);
export const objectives = {
    throne:{title:'击败塞维鲁',detail:'塞维鲁仍然在负隅顽抗，率领王国军彻底击败他。',main:true,active:true},
    treasury:{title:'攻占王室御库',detail:'夺回被塞维鲁窃取的王室国库以获取额外战斗资金。',main:false,active:true},
    petra:{title:'保护佩特拉盟军',detail:'卡托正在努力防守王室圣堂，记得对盟友伸出援手。',main:false,active:false}
};

export const palaceBoard = {
    layout:'hex',axialBounds:{q:9,r:6},
    cities:locations.slice(0,7).map(([q,r],i)=>({q,r,districtId:i+1,camp:i===0?'crown':i===1?'petra':'guard',
        radius:i===3?1:0,...(i===3?{hp:260}:{})})),
    placeNames:[locations[6],locations[1],locations[2]].map(([q,r,text])=>({q,r,text})),
    fortifications:[-1,0,1].map(r=>({q:2,r,type:'trench'}))
};

export const palaceUnits = [
    unit('adrian','infantry','crown',-8,0,0,null,'adrian'),
    unit('marcus','cavalry','crown',-7,0,4,'heavyCavalry','marcus'),
    unit('agrius','cavalry','crown',-7,-1,4,'lightCavalry','agrius'),
    unit('cato','archer','petra',-5,4,3,'fieldGun','cato'),
    // North column: infantry screen, artillery and cavalry towards the treasury.
    regular('crown-north-assault','infantry',-7,-3,'assaultInfantry'),
    regular('crown-north-screen','infantry',-8,-2,'garrisonInfantry'),
    regular('crown-north-gun','archer',-8,-4,'fieldGun'),
    regular('crown-north-horse','cavalry',-7,-5,'lightCavalry'),
    // Central artillery and a southern rider are under player control, not Petra's.
    regular('crown-main-assault','infantry',-6,0,'assaultInfantry'),
    regular('crown-main-screen','infantry',-6,1,'garrisonInfantry'),
    regular('crown-main-gun','archer',-8,1,'fieldGun'),
    regular('crown-south-horse','cavalry',-7,3,'lightCavalry'),
    // Petra's yellow-banner garrison holds its positions around the chapel.
    unit('petra-chapel-screen','infantry','petra',-6,4,2,'garrisonInfantry'),
    unit('petra-chapel-gun','archer','petra',-6,5,2,'fieldGun'),
    unit('petra-chapel-horse','cavalry','petra',-7,5,2,'heavyCavalry'),
    unit('severus','archer','guard',0,0,4,'fieldGun','severus'),
    watch('outer-watch',-2,0), watch('treasury-watch',-1,-4),
    // The treasury watch is the only opening mobile-body blocker along the northern gallery.
    watch('reserve-line-south',0,2),
    unit('reserve-south-horse','cavalry','guard',5,2,2,'lightCavalry'),
    unit('reserve-south-assault','infantry','guard',4,3,2,'assaultInfantry'),
    unit('north-arch','mgNest','guard',3,-2,0),
    unit('south-arch','mgNest','guard',3,2,0),
    unit('north-gun','archer','guard',4,-2,2,'fieldGun'),
    unit('south-gun','archer','guard',4,2,2,'fieldGun')
];

// Axial edges and gates are shared by the miniature and the live movement graph.
export function visitPalaceEdges(edge) {
    const cross = (q,first,last,gates) => {
        for (let r=first;r<=last;r++) {
            edge(q,r,1,0,gates.includes(r));
            edge(q,r,1,-1,gates.includes(r));
        }
    };
    const wing = (r,first,last) => {
        for(let q=first;q<=last;q++) {
            edge(q,r,0,1);
            edge(q,r,-1,1);
        }
    };
    // Three staggered sets of doorways preserve the carpeted axis and split
    // both galleries into rooms; the perimeter stays a longer open route.
    cross(-4,-5,5,[-4,-3,0,4]);
    cross(1,-5,5,[-4,-3,-1,0,1,3]);
    cross(4,-4,4,[-4,-3,0,4]);
    wing(-2,-8,-6); wing(-2,-1,-1); wing(-2,3,4);
    wing(1,-7,-5); wing(1,-1,0); wing(1,3,4);
}
