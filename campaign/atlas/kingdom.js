import { AURELIA_REGENT_NAME } from '../content/aureliaRegency.js';
import chronicle, { IRIS_BLOOD_ACTS as acts } from '../content/irisBlood/chronicle.js';
import { objectives, palaceBoard, palaceUnits } from '../content/irisBlood/palacePlan.js';
import { palacePreview } from './palacePreview.js';
import { griffinBoard, griffinUnits, griffinObjectives, GRIFFIN_TOWER_SITES } from '../content/irisBlood/griffinGateMap.js';
import { drillBoard, drillUnits, drillObjectives } from '../content/irisBlood/drillMap.js';
import { griffinPreview } from './griffinPreview.js';
import { fordBoard, fordObjectives, fordUnits, FORD_OCCUPIED_NORTH, FORD_OCCUPIED_DISTRICT } from '../content/irisBlood/fordMap.js';
import { fordBrief } from '../content/irisBlood/fordScript.js';

// 统一坐标。王国图从西北角起，城内地标和各关部署采用所在分图坐标。
const houses={
 crown:['奥雷利亚王国军','#ad2722'], regent:[AURELIA_REGENT_NAME,'#654479'],petra:['佩特拉自治领','#ad7313']
};
// 原画中的人脸中心和取景宽度。

const people={
 T:['提图斯','提图斯',57,37,70],N:['妮娅','妮娅',50,33,73],
 A:['阿德里安','阿德里安',50,21,42],
 R:['鲁弗斯','停滞者',50,29,38],D:['德西穆斯','吸血鬼',53,24,42],
 M:['马库斯','百夫长',50,24,44],V:['瓦罗','铁卫',49,19,36],C:['卡托','尚书',50,27,51],
 S:['塞维鲁','谋士',50,25,48],G:['阿格利乌斯','狂战士',47,26,44]
};
const towns={
 stella:{name:'圣埃拉港',xy:[455,659],type:'port',note:'王都以南的深水港，扼守通往伊瑟河口的航路。'},
 beacon:{name:'贝林港',xy:[281,504],type:'port',note:'王都以西的引航港。入河船只由本地引水员领航。'},
 abbey:{name:'维拉修院',xy:[621,331],type:'abbey',note:'修院位于王都至伊瑟渡的公路沿线。'},
 pine:{name:'萨恩哨所',xy:[881,145],type:'fort',note:'北境公路的常设边防哨，冬季由萨恩站转运给养。'},
 sail:{name:'里瓦港',xy:[1091,539],type:'port',note:'筏工在河口拆散木排。锯木厂背后的草地是航空队的练习场。'},

 briar:{name:'卡森堡',xy:[822,608],type:'fort',note:'南部公路经过的旧要塞，附近设有兵站。'},
 rosa:{name:'罗萨酒庄',xy:[602,603],type:'town',note:'王都以南的葡萄园。采收时节，运酒的车队从庄门一直排到山脚。'},
 ak:{name:'阿克罗斯',xy:[438,481],type:'capital',note:'王国首都。鸢尾花广场位于王宫正南，电车大道向西通往狮鹫门。南港承担王都大部分粮食转运。'},
 ford:{name:'伊瑟渡',xy:[678,445],type:'bridge',note:'公路桥通车以前，渡船在伊瑟河两岸往返了几百年。佩特拉来的大船在此卸货，换上吃水浅的驳船，沿伊瑟河驶向王都。'},
 eagle:{name:'维克关',xy:[811,318],type:'fort',note:'维克山脉中段的公路关口，西通伊瑟渡，东通佩特拉。'},
 pe:{name:'佩特拉',xy:[985,418],type:'capital',note:'东境自治领首府。城内两条干渠分别向磨坊和仓储区供水。'},
 fog:{name:'蒙特林区',xy:[501,240],type:'fort',note:'王都以北的国有林区。通往行宫的公路在林场附近分岔。'},
 hunt:{name:'蒙特行宫',xy:[635,149],type:'capital',note:'王室夏季驻地。冬季仅留警卫和水库管理人员。'},
 quay:{name:'洛汀渡',xy:[300,312],type:'bridge',note:'洛汀河在此折向南流。北岸设有邮政所，南岸是修船厂和船只停泊场。'}
};
const minor=[["圣保罗岛",139,492,"dot"],["贝罗镇",706,657,"town"],["下河平原",977,601,"dot"],["萨恩站",993,273,"town"]];
// 同一地点的不同关卡只更换部署。坐标位于城市或野外分图内。
const districts={
 stella:{label:'圣埃拉港',sites:{port:['圣埃拉港',455,659,'port']}},
 beacon:{label:'贝林港',sites:{port:['贝林港',281,504,'port']}},
 abbey:{label:'维拉修院',sites:{abbey:['维拉修院',621,331,'abbey']}},
 pine:{label:'萨恩哨所',sites:{fort:['萨恩哨所',881,145,'fort']}},
 sail:{label:'里瓦港',sites:{port:['里瓦港',1091,539,'port']}},

 ak:{label:'阿克罗斯城',sites:{
  palace:['阿克罗斯宫',640,179,'capital'],gate:['狮鹫门',235,417,'fort'],square:['鸢尾花广场',612,413,'abbey'],
  market:['粮食市场',500,594,'town'],wharf:['海关码头',870,574,'port'],mill:['米拉磨坊',371,567,'town'],
  silk:['染坊街',808,407,'town'],camp:['陆军操场',586,694,'fort'],court:['王国法院',874,235,'abbey'],
  arm:['近卫兵营',386,271,'fort'],bridge:['加冕桥',722,539,'bridge']
 }},
 pe:{label:'佩特拉城',sites:{
  gate:['麦契门',286,434,'fort'],castle:['埃铎堡',864,334,'fort'],hall:['总督府',582,310,'capital'],
  mart:['果菜市场',606,510,'town'],port:['内河码头',792,667,'port'],well:['市政水厂',431,354,'dot'],
  ash:['砖厂街',425,556,'town'],tower:['信号塔',680,184,'abbey'],exit:['旧采石场',1020,480,'dot']
 }},
 ford:{label:'伊瑟渡河谷',sites:{bridge:['伊瑟渡',610,470,'bridge'],yard:['辎重场',565,280,'fort'],watch:['邮局',275,241,'town'],grain:['面粉厂',335,635,'town'],port:['货运码头',960,381,'port'],field:['河滩地',843,640,'dot']}},
 briar:{label:'卡森丘陵',sites:{keep:['卡森堡']}},
 rosa:{label:'赤陶丘陵',sites:{press:['罗萨酒庄']}},
 eagle:{label:'维克山口',sites:{pass:['维克关'],watch:['观察所'],camp:['山地兵营'],ridge:['旧隘口'],spur:['换马站']}},
 fog:{label:'蒙特林区御道',sites:{hut:['护林站'],turn:['公路岔口'],camp:['警卫营房'],mail:['山地邮站'],ford:['林场渡口']}},
 hunt:{label:'蒙特行宫',sites:{hall:['接见厅'],sluice:['引水闸'],pool:['水库闸门'],wood:['西侧回廊'],yard:['马场']}},
 quay:{label:'洛汀河谷',sites:{bridge:['洛汀渡'],inn:['邮政所'],slip:['修船厂'],town:['奥尔镇'],hall:['航运公会']}}
};
export { medals } from '../irisMedalData.js';
// 上层每位将领给出相对城址的方位；分图部署由起点指向固定地标。
// 以稳定 ID 对接目录；原型的已通关初值、临时剧情分支和模拟结算不进入玩家存档。
const locations = {
    'iris-01': {"key":"ak","site":"camp","units":[["A","crown",0,-139,397,628,"camp","present"],["M","crown",168,-50,395,706,"camp","present"],["S","crown",83,-148,477,628,"camp","present"],["V","crown",87,-50,476,706,"camp","present"],["T","crown",162,52,503,785,"camp","present"]],"stars":["通关","西营军旗未失守","7 回合内赢得比武"],"goal":"夺取校场中央训练旗，连续守住 2 轮。",
        briefing:{
            story:'东征点名，提图斯应了两声。第二声，替的是一个已经阵亡的人……',
            art:'./img/campaign/iris-blood/drill-dawn.webp',
            objectives:drillObjectives,
            enemy:{ commander:'V', faction:'regent', title:'近卫军统领' },
            preview:{
                board:drillBoard, units:drillUnits, draw:griffinPreview,
                label:'陆军操场布阵：排水沟横过校场，两端有桥。',
                legend:[['王国军','#f06658'],[AURELIA_REGENT_NAME,'#c19aee'],['据点','#e0bd88']]
            }
        }
    },
    'iris-02': {"key":"ford","site":"bridge","units":[["M","crown",-162,6,121,298,"bridge","move"],["V","crown",62,82,425,603,"grain","defend","farBank"],["P","petra",258,81,816,599,"grain","attack"],["N","crown",-153,33,166,371,"bridge","present"]],"stars":["同时控制南北两岸渡场","瓦罗所部无阵亡","9 回合内结束战斗"],"goal":"同时控制南北两岸渡场。"},
    'iris-03': {"key":"eagle","site":"pass","units":[["M","crown",-94,62,null,null,null,"move",null],["T","crown",-104,69,null,null,null,"present",null],["R","crown",-106,-33,null,null,null,"present",null]],"stars":["攻占维克关的关楼","山地兵营全程未失守","10 回合内先于河谷队夺关"],"goal":"攻占维克关的关楼。"},
    'iris-04': {"key":"pe","site":"gate","units":[["C","petra",44,-80,357,331,"gate","screen"],["M","crown",-145,-8,58,472,"gate","attack"]],"stars":["守住麦契门至第 9 轮停战","果菜市场未失守","击退至少 6 队王国军进攻部队"],"goal":"守住麦契门至第 9 轮停战。"},
    'iris-05': {"key":"pe","site":"castle","units":[["M","crown",-122,-4,353,415,"castle","attack"],["C","petra",99,-33,896,264,"castle","localDefend"],["N","crown",-75,42,367,505,"mart","localMove"]],"stars":["攻占埃铎堡主城","12 回合内完成破城","己方阵亡不超过 1 支部队"],"goal":"攻占埃铎堡主城。"},
    'iris-06': {"key":"fog","site":"turn","units":[["M","crown",-44,153,null,null,null,"move",null],["T","crown",-50,158,null,null,null,"present",null]],"stars":["攻占山地邮站截获通电","11 回合内取得胜利","解救林中受困的近卫分队"],"goal":"攻占山地邮站截获通电。"},
    'iris-07': {"key":"hunt","site":"hall","units":[["M","crown",-166,-12,null,null,null,"move",null],["G","crown",-28,-88,null,null,null,"screen",null]],"stars":["击退摄政府追缉主力并保住接见厅","12 回合内结束战斗","结束时马库斯与阿格利乌斯生命均 ≥ 40%"],"goal":"击退摄政府追缉主力并保住接见厅。"},
    'iris-08': {"key":"quay","site":"bridge","units":[["A","crown",48,-102,null,null,null,"present"],["N","crown",88,137,null,null,null,"move","flotilla"],["T","crown",-23,-71,null,null,null,"present"],["M","crown",-26,-126,null,null,null,"move"]],"stars":["攻占洛汀渡东岸主城","无部队在水上运输状态阵亡","12 回合内打通东岸"],"goal":"攻占洛汀渡东岸主城。"},
    'iris-09': {"key":"ford","site":"yard","units":[["M","crown",73,-23,653,214,"yard","defend"],["T","crown",87,35,639,294,"yard","present"],["D","regent",-288,-113,120,169,"yard","attack"]],"stars":["坚守辎重场满 10 回合","野战医院侧城未失守","击毁敌方至少 8 支进攻部队"],"goal":"坚守辎重场满 10 回合。"},
    'iris-10': {
        key:'ford',site:'port',
        units:[
            ['M','crown',-101,-23,650,350,'port','retreat'],
            ['T','crown',-34,-182,638,215,'yard','defend'],
            ['A','crown',49,-161,729,289,'port','present'],
            ['N','crown',207,-92,974,231,'port','present','fleet'],
            ['W','regent',-287,-137,304,283,'yard','attack'],
            ['R','regent',-168,152,451,630,'bridge','bombard','farBank']
        ],
        stars:['阿德里安、马库斯和提图斯抵达货运码头','隐藏条件','撤离前击退鲁弗斯的前锋'],
        goal:'护送阿德里安、马库斯和提图斯抵达货运码头。',
        briefing:{story:fordBrief,art:'./img/campaign/iris-blood/iris-ford-dawn.webp',
            objectives:fordObjectives,enemy:{commander:'R',faction:'regent',title:'河谷军主将'},
            preview:{board:{...fordBoard,cities:fordBoard.cities.map(c=>c.camp==='fleet'?{...c,camp:'crown'}:c),
                    districts:[...fordBoard.districts,...FORD_OCCUPIED_NORTH.map(p=>({...p,districtId:FORD_OCCUPIED_DISTRICT}))]},
                territoryOwners:{[FORD_OCCUPIED_DISTRICT]:'guard'},
                units:fordUnits.map(u=>u.camp==='fleet'?{...u,camp:'crown'}:u),
                draw:griffinPreview,label:'摄政府西翼压向辎重场，南岸炮阵封住伊瑟渡；王国军沿北岸向东北的货运码头撤离。',
                legend:[['王国军','#f06658'],[AURELIA_REGENT_NAME,'#c19aee'],['货运码头','#e0bd88']]}
        }
    },
    'iris-11': {"key":"briar","site":"keep","units":[["C","petra",181,-80,null,null,null,"attack",null],["M","crown",128,6,null,null,null,"attack",null],["P","regent",-90,-11,null,null,null,"defend",null]],"stars":["攻克卡森堡主城","13 回合内取得胜利","保住南道两座前线村镇"],"goal":"攻克卡森堡主城。"},
    'iris-12': {"key":"rosa","site":"press","units":[["M","crown",188,-77,null,null,null,"attack",null],["C","petra",132,67,null,null,null,"attack",null],["R","regent",-50,-68,null,null,null,"screen",null]],"stars":["攻克罗萨酒庄并击败鲁弗斯","夺取并保住中央野战机场","14 回合内结束战斗"],"goal":"攻克罗萨酒庄并击败鲁弗斯。"},
    'iris-13': {"key":"stella","site":"port","units":[["M","crown",92,-108,null,null,null,"attack"],["C","petra",132,38,null,null,null,"attack"],["N","crown",-212,72,null,null,null,"attack","fleet"],["D","regent",-30,-71,null,null,null,"defend"]],"stars":["攻克圣埃拉港并击溃德西穆斯","全歼敌方海上主力舰队","15 回合内取得胜利"],"goal":"攻克圣埃拉港并击溃德西穆斯。"},
    'iris-14': {"key":"ak","site":"gate","units":[["M","crown",-61,121,75,199,"gate","attack"],["V","regent",84,-43,381,421,"gate","defend"],["C","petra",98,75,345,708,"palace","attack"],["G","crown",15,83,218,645,"gate","present"],["W","crown",-122,-263,302,70,"palace","attack"],["E","crown",298,-72,1150,302,"palace","attack"]],"stars":["攻占狮鹫门外郭与近卫兵营","15 回合内完成破门","我方西营大本营与粮食市场未失守"],"goal":"攻占狮鹫门外郭与近卫兵营。",
        briefing:{
            story:'天还没亮，狮鹫门开了一道缝。瓦罗独自骑马出城，鞍前横着一件马库斯认得的旧战袍……',
            art:'./img/campaign/iris-blood/griffin-gate.webp',
            objectives:griffinObjectives,
            enemy:{ commander:'V', faction:'regent', title:'皇家近卫铁卫' },
            preview:{
                board:griffinBoard, units:griffinUnits, sites:GRIFFIN_TOWER_SITES, draw:griffinPreview,
                legend:[['王国军','#f06658'],['佩特拉','#f3c577'],[AURELIA_REGENT_NAME,'#c19aee'],['塔基','#9ebfce']]
            }
        }
    },
    'iris-15': {"key":"ak","site":"silk","units":[["A","crown",-169,-64,301,281,"square","present"],["N","crown",254,-96,1100,477,"wharf","attack"],["P","regent",20,-57,638,179,"palace","defend"],["M","crown",-90,-60,392,409,"square","attack"],["C","petra",100,75,450,700,"palace","attack"],["W","crown",-106,-239,205,175,"palace","attack"]],"stars":["攻占广场钟楼且阿德里安登楼","夺取并守住海关码头","12 回合内鸣钟"],"goal":"攻占广场钟楼且阿德里安登楼。"},
    'iris-16': {"key":"ak","site":"palace","units":[["A","crown",-169,-65,642,340,"palace","present"],["S","regent",72,-70,552,172,"palace","defend"],["M","crown",-89,-63,555,333,"palace","attack"],["G","crown",-83,21,727,340,"palace","present"],["C","petra",92,76,450,421,"palace","attack"],["W","crown",-117,-182,228,203,"palace","attack"],["E","crown",262,-122,1030,170,"palace","attack"]],
        briefing: {
            story:'狮鹫门已破，染坊街的余烬未熄。空荡的王座厅里，塞维鲁仍立在紫绒椅旁，仿佛在等一场寻常的早朝……',
            art:'./img/campaign/iris-blood/palace.webp',
            objectives,
            enemy:{ commander:'S', faction:'regent', title:'奥雷利亚王国摄政' },
            preview:{
                board:palaceBoard, units:palaceUnits, draw:palacePreview,
                legend:[['王国军','#fa5857'],['佩特拉','#ffcf47'],[AURELIA_REGENT_NAME,'#bf86ff']]
            }
        }
    },
    'iris-e1': {"key":"beacon","site":"port","units":[]},
    'iris-e2': {"key":"abbey","site":"abbey","units":[]},
    'iris-e3': {"key":"pine","site":"fort","units":[]},
    'iris-e4': {"key":"sail","site":"port","units":[]}
};

/**
 * 开放新关时，在 locations[id].briefing 提供轻量元数据，禁止引入战斗引擎：
 * story / art 是开场短引和插画；objectives 与实战共用，取首个可用主目标；
 * enemy.commander / faction 对应 people 头像及 media.flags 旗帜，title 为职衔；
 * preview.draw({board, units}) 用同一份棋盘、部队坐标（轴向 q,r 等）绘制 SVG，
 * legend 为 [阵营名, 色值] 列表。勋章配置由公共面板依 meta.id 自动接入，
 * 只有在线预览关同时标记 previewUnlocked、trialMedals 时可试戴未获授的勋章。
 */
const missions = chronicle.scenarios.map(meta => {
    const location = locations[meta.id];
    const objective = Object.values(location.briefing?.objectives || {}).find(o => o.main && o.active !== false);
    return {
        ...location, meta, id: meta.order, code: meta.label, title: meta.title,
        objective, goal: objective?.detail || objective?.title || location.goal,
        act: meta.chapter - 1, time: meta.minutes, drill: meta.drill,
        unlock: meta.prerequisiteId ? Number(meta.prerequisiteId.slice(-2)) : null
    };
});
const stages=[
 [0,"授章日","王都正在举行春季授章礼。国王、摄政和受阅队伍都已抵达校场。"],
 [3,"围城","王国军进驻维克关，围困佩特拉。自治领仍控制城内与上游。"],
 [5,"东征结束","王国军从佩特拉凯旋，阿克罗斯的市民正在等队伍入城。"],
 [7,"两旗分立","国王在蒙特行宫现身，近卫沿御道护送。摄政府握有王都与粮道。"],
 [8,"渡口集结","王党在洛汀河谷集结。摄政府仍控制阿克罗斯。"],
 [9,"伊瑟渡失守","援军换上摄政府的旗帜，辎重场与渡桥之间的道路被截断。"],
 [10,"败军东去","幸存者乘船溯河而上。提图斯没有回来。"],
 [11,"东境解围","卡森堡恢复通行。两军向罗萨酒庄进发。"],
 [12,"酒庄易手","联军转向圣埃拉港。"],
 [13,"王都南郊","圣埃拉港恢复通航。瓦罗关上了狮鹫门。"],
 [14,"外城易手","王国军进入狮鹫门，摄政府退守王宫和内廷。"],
 [15,"钟声响起","王国军接管广场与码头。王宫仍悬着紫旗。"],
 [16,"王冠归位","塞维鲁已败，阿德里安独自登阶落座。"]
];

export { acts, houses, people, towns, minor, districts, missions, stages };
