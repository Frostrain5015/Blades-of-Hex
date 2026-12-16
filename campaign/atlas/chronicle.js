import { AURELIA_REGENT_NAME } from '../content/aureliaRegency.js';
import { $, pad, stage, media, cleared, closed, status, currentMission, main, drills } from './map.js';
import { acts, towns, districts, people, missions } from './kingdom.js';

const chronicle = $('chronicleDialog');
export const places={
 '贝林港':'王都以西的引航港。入河船只由本地引水员领航。',
 '圣保罗岛':'岛上设有灯塔和海关巡查站。',
 '维拉修院':'修院位于王都至伊瑟渡的公路沿线。',
 '圣埃拉港':'南岸商船的冬泊地，扼守通往伊瑟河口的航路。',
 '罗萨酒庄':'赤陶丘陵最早的一处酒窖，采收时运酒车队排至山脚。',
 '贝罗镇':'沿河有数家亚麻纺织厂，主要供应军用帆布。',
 '卡森堡':'南部公路经过的旧要塞，附近设有兵站。',
 '下河平原':'佩特拉南部的灌溉农田。',
 '萨恩站':'北部公路上的换马站，冬季兼办邮运。',
 '萨恩哨所':'北境公路的常设边防哨，冬季由萨恩站转运给养。',
 '里瓦港':'木排顺流到此拆散交予锯木厂，背后草地为航空队练习场。',
 '粮食市场':'市立公秤和粮商的仓库设在市场内。',
 '海关码头':'王都南港的货运码头。进口粮食在此报关、卸船。',
 '米拉磨坊':'米拉经营的水力磨坊，沿河设有卸粮栈桥。',
 '王国法院':'位于鸢尾花广场东北，审判厅和书记官处共用一座大楼。',
 '近卫兵营':'近卫军驻地，位于狮鹫门与王宫之间。',
 '加冕桥':'连接南港和内城的公路桥，桥面可通马车。',
 '总督府':'佩特拉行政机关所在地，附设电报室。',
 '果菜市场':'附近各村的农产品由此转销城内。',
 '内河码头':'主要装卸粮食和建筑用料。',
 '市政水厂':'山麓的泉水汇入蓄水池，供城区居民取水。',
 '砖厂街':'沿街多为旧砖窑、仓库和工人住宅。',
 '信号塔':'从塔上可以望见通往山口的公路。',
 '旧采石场':'埃铎堡用石的产地，现已停采。',
 '辎重场':'桥头的车马停放场，设有修车棚。',
 '邮局':'办理两岸邮运和电报业务。',
 '面粉厂':'厂内两台磨机由河水驱动，枯水期轮班开工。',
 '货运码头':'伊瑟渡的石灰和面粉在此装船。',
 '观察所':'设在山口上方，可俯瞰盘山公路。',
 '山地兵营':'由旧林场宿舍改建，供驻军越冬。',
 '旧隘口':'旧运盐道最窄的一段，仅通驮马。',
 '换马站':'站内设有马厩和铁工房。',
 '护林站':'林务局派驻巡山人员的常驻点。',
 '警卫营房':'行宫警卫队驻地，附设马厩。',
 '山地邮站':'负责行宫与山下各村的邮件转运。',
 '林场渡口':'木材采运季节有渡船往返两岸。',
 '引水闸':'调节行宫供水渠的进水量。',
 '水库闸门':'位于行宫东侧，冬季有人看守。',
 '西侧回廊':'连接行宫主楼和西侧附楼。',
 '马场':'王室马厩附属的训练场。',
 '邮政所':'洛汀河两岸的邮件在此交接。',
 '修船厂':'沿缓坡铺有拖船上岸的滑道。',
 '奥尔镇':'洛汀河沿岸的集镇，居民多在船厂做工。',
 '航运公会':'渡口各船行在此登记货运合同、议定运价。'
};

/* ==================== 实体书《奥雷利亚王国志》 ==================== */
const BOOK_SECTIONS=[
 {title:'王国总览',start:0},
 {title:'战史编年',start:1},
 {title:'地理风物',start:4},
 {title:'人物列传',start:8},
 {title:'王国军制',start:9}
];
const PERSON_BIOS={
 A:['阿德里安','奥雷利亚国王','年少嗣位，东征凯旋之际遭逢宫廷变局，遂自蒙特行宫脱身，亲赴前线重竖王旗。'],
 M:['马库斯','王国军百夫长','自授章日率新兵东征维克关与佩特拉，变乱后转战洛汀渡、伊瑟渡直至光复王都。'],
 V:['瓦罗','皇家近卫铁卫','以军纪严明著称的近卫重将，曾与马库斯并肩守御伊瑟渡，亦在狮鹫门履行最后守责。'],
 G:['阿格利乌斯','行宫近卫统领','悍勇无畏的近卫宿将，蒙特行宫夜火中率部死守接见厅，护卫国王安然突围。'],
 C:['卡托','佩特拉总督','老成持重，围城战后与王国军停火议和；王室蒙难之际慨然接纳残军，合兵西进。'],
 S:['塞维鲁','王廷谋士 · 摄政','久掌枢机的宫廷重臣，两旗分立期间主持摄政府军政大计，坐镇阿克罗斯宫。'],
 R:['鲁弗斯','河谷骑兵统领','东征时曾与马库斯竞夺维克关，乱局中受摄政府节制，驻兵伊瑟南岸与罗萨酒庄。'],
 D:['德西穆斯','摄政府军团统帅','作风冷峻凌厉，统领主力追击伊瑟渡冬营，并督率舰队死守南疆门户圣埃拉港。']
};

function missionEntry(q){
 const st=closed(q.id)?'locked':cleared(q.id)?'done':'';
 const tag=status(q.id);
 const locName=districts[q.key].sites[q.site][0];
 const title=q.title;
 const summary=q.drill?'主线 '+pad(q.unlock)+' 通关后解锁':q.goal;
 return '<button class="book-mission '+st+'" data-book-go="'+q.id+'"><span class="book-mission-top"><span><b>'+q.code+'　'+title+'</b>　<span style="color:#7c5630;font-size:12px">· '+locName+'</span></span><small>'+tag+'</small></span><span class="book-mission-desc">'+summary+'</span></button>';
}

function placeItems(names){
 return '<div class="book-places">'+names.filter(n=>places[n]).map(n=>'<div class="book-place"><b>'+n+'</b>　'+places[n]+'</div>').join('')+'</div>';
}

function buildBookSpreads(){
 const finished=main.filter(q=>cleared(q.id));
 const curStage=stage(cleared(currentMission)?currentMission:currentMission-1);
 const byAct=a=>missions.filter(q=>!q.drill&&q.act===a).map(missionEntry).join('');
 const personCard=id=>{
  const [name,role,bio]=PERSON_BIOS[id],imgKey=people[id][1];
  return '<div class="book-person"><div class="book-avatar"><img src="'+media[imgKey]+'" alt="'+name+'"></div><div><b>'+name+'</b><span>'+role+'</span><p>'+bio+'</p></div></div>';
 };

 return [
  // Spread 0 (Section 0: 王国总览)
  {
   section:0,
   left:'<div class="book-emblem"><svg><use href="#iris"/></svg></div><h2 style="text-align:center">奥雷利亚王国志</h2><p style="text-align:center;color:#7a522c;font-size:12.8px">染血的鸢尾花 · 军务舆地总纂</p><p>奥雷利亚西临蔚蓝海，南控珍珠湾与琥珀海航道，伊瑟河横贯腹地，东越维克山脉与佩特拉自治领相接。</p><h3>境内三方旗号</h3><div class="book-factions">'+
    '<div class="book-faction"><img src="'+media.flags.crown+'" alt=""><div><b>奥雷利亚王国军</b>　奉王室金鸢尾旗，统辖近卫与效忠诸军团。</div></div>'+
    '<div class="book-faction"><img src="'+media.flags.regent+'" alt=""><div><b>'+AURELIA_REGENT_NAME+'</b>　悬紫底鸢尾旗，控制内廷枢机与部分驻防军。</div></div>'+
    '<div class="book-faction"><img src="'+media.flags.petra+'" alt=""><div><b>佩特拉自治领</b>　东境山河重镇，凭维克天险与干渠粮仓自立。</div></div></div>',
   right:'<h2>当世战局纪要</h2><div class="book-quote"><b>【'+curStage[1]+'】</b> '+curStage[2]+'</div><p>主线战事已完成 <b>'+pad(finished.length)+' / 16</b> 役，皇家演武已习得 <b>'+drills.filter(q=>cleared(q.id)).length+' / 4</b> 课。</p><h3>五幕战局纲目</h3><div class="book-places">'+
    acts.map((a,i)=>{
     const status=finished.some(q=>q.act===i)?'已载入卷':'待考';
     return '<div class="book-place"><b>第'+'一二三四五'[i]+'幕 · '+a+'</b>　<span style="float:right;color:#7a522c">'+status+'</span></div>';
    }).join('')+'</div>'
  },
  // Spread 1 (Section 1: 战史编年 I)
  {
   section:1,
   left:'<h2>第一幕 · 花旗向东</h2><p class="book-region-head">春季授章礼毕，新编分队自王都东出伊瑟渡，与河谷骑兵竞夺维克山口。</p><div class="book-missions">'+byAct(0)+'</div>',
   right:'<h2>第二幕 · 灰烬作证</h2><p class="book-region-head">王国军合围佩特拉城，停战议和之际王都突起变故，东征军星夜折返北郊。</p><div class="book-missions">'+byAct(1)+'</div>'
  },
  // Spread 2 (Section 1: 战史编年 II)
  {
   section:1,
   left:'<h2>第三幕 · 我心如火</h2><p class="book-region-head">蒙特行宫火起，王党护驾西渡洛汀河，复于伊瑟渡冬营苦战突围。</p><div class="book-missions">'+byAct(2)+'</div>',
   right:'<h2>第四幕 · 同一个誓言</h2><p class="book-region-head">残军于佩特拉整补越冬，开春与卡托合兵西进，连克卡森堡、酒庄与南港。</p><div class="book-missions">'+byAct(3)+'</div>'
  },
  // Spread 3 (Section 1: 战史编年 III)
  {
   section:1,
   left:'<h2>第五幕 · 鸢尾落处</h2><p class="book-region-head">诸路勤王军会师阿克罗斯城下，破狮鹫门、鸣广场钟声，直抵王宫长阶。</p><div class="book-missions">'+byAct(4)+'</div>',
   right:'<h2>皇家演武 · 诸兵种教范</h2><p class="book-region-head">王廷于四处海陆要冲开设战术演训，用以砥砺海陆空协同与参谋应变之法。</p><div class="book-missions">'+drills.map(missionEntry).join('')+'</div>'
  },
  // Spread 4 (Section 2: 地理风物 I — 王畿与西海诸港)
  {
   section:2,
   left:'<h2>地理风物 · 王都阿克罗斯</h2><p class="book-region-head">'+towns.ak.note+'</p>'+placeItems(['加冕桥','王国法院','近卫兵营','粮食市场','海关码头','米拉磨坊']),
   right:'<h2>西海与南岸港湾</h2><p class="book-region-head">蔚蓝海与珍珠湾沿岸良港星罗，维系王都海运、引航、海关与舰队冬泊。</p>'+placeItems(['贝林港','圣保罗岛','圣埃拉港'])+'<div class="book-quote" style="margin-top:auto">注：沿海航路多雾礁，入伊瑟河口须赖贝林港引水员领航。</div>'
  },
  // Spread 5 (Section 2: 地理风物 II — 北境御道与洛汀河谷)
  {
   section:2,
   left:'<h2>蒙特林区与蒙特行宫</h2><p class="book-region-head">'+towns.fog.note+towns.hunt.note+'</p>'+placeItems(['护林站','山地邮站','警卫营房','林场渡口','引水闸','水库闸门','西侧回廊','马场']),
   right:'<h2>洛汀河谷与北境边防</h2><p class="book-region-head">'+towns.quay.note+'</p>'+placeItems(['邮政所','修船厂','奥尔镇','航运公会','萨恩哨所','萨恩站'])
  },
  // Spread 6 (Section 2: 地理风物 III — 伊瑟河谷与中部丘陵)
  {
   section:2,
   left:'<h2>伊瑟渡与东大道</h2><p class="book-region-head">'+towns.ford.note+'</p>'+placeItems(['维拉修院','辎重场','邮局','面粉厂','货运码头']),
   right:'<h2>赤陶丘陵与南部要道</h2><p class="book-region-head">'+towns.rosa.note+'</p>'+placeItems(['罗萨酒庄','贝罗镇','卡森堡'])+'<div class="book-quote" style="margin-top:auto">赤陶丘陵盛产葡萄酒与军用亚麻帆布，南部公路由卡森堡扼守咽喉。</div>'
  },
  // Spread 7 (Section 2: 地理风物 IV — 维克山脉与东境佩特拉)
  {
   section:2,
   left:'<h2>维克山脉关隘</h2><p class="book-region-head">'+towns.eagle.note+'</p>'+placeItems(['观察所','山地兵营','旧隘口','换马站'])+'<div class="book-quote" style="margin-top:auto">维克关为东西交通唯一车马孔道，冬春积雪深厚，兵站皆赖山麓转运。</div>',
   right:'<h2>佩特拉与东海河口</h2><p class="book-region-head">'+towns.pe.note+'</p>'+placeItems(['总督府','果菜市场','内河码头','市政水厂','砖厂街','信号塔','旧采石场','下河平原','里瓦港'])
  },
  // Spread 8 (Section 3: 人物列传)
  {
   section:3,
   left:'<h2>人物列传 · 王旗诸将</h2><div class="book-people">'+['A','M','V','G'].map(personCard).join('')+'</div>',
   right:'<h2>人物列传 · 东境与内廷</h2><div class="book-people">'+['C','S','R','D'].map(personCard).join('')+'</div>'
  },
  // Spread 9 (Section 4: 王国军制)
  {
   section:4,
   left:'<h2>军制与战术兵种</h2><div class="book-places">'+
    '<div class="book-place"><b>步骑野战军</b>　王国常备步兵结阵稳固，配合河谷骑兵迂回穿插，为陆战中坚。</div>'+
    '<div class="book-place"><b>攻城与野战炮兵</b>　擅毁城防工事与要塞，于佩特拉、萨恩诸役发挥破城奇效。</div>'+
    '<div class="book-place"><b>皇家海军舰队</b>　驻泊贝林港与圣埃拉港，含驱逐舰、巡洋舰、潜艇及航空母舰。</div>'+
    '<div class="book-place"><b>陆军航空队</b>　依托里瓦港与战地机场起降，可执行侦察、轰炸与伞兵空降。</div>'+
    '<div class="book-place"><b>参谋对策卡</b>　战时由统帅部签发强行军、护盾等战术指令，灵活用兵以奇制胜。</div></div>',
   right:'<h2>王国阵法与战地要略</h2><p class="book-region-head">奥雷利亚诸军以地形控扼、补给调度与多兵种协同为用兵根本。</p><div class="book-places">'+
    '<div class="book-place"><b>据险守渡</b>　伊瑟河与洛汀河两岸渡口皆设重兵筑垒，控制桥梁即掌握东西转运命脉。</div>'+
    '<div class="book-place"><b>补给与兵站</b>　山地隘口与冬营尤重后勤，须保住换马站、邮站与沿河码头不被截断。</div>'+
    '<div class="book-place"><b>海陆夹击</b>　沿河港湾可借水路运输与舰炮支援，避开正面坚城，迂回敌后要地。</div>'+
    '<div class="book-place"><b>演武修习</b>　全军将校平时轮驻贝林港、维拉修院、萨恩哨所及里瓦港，按课演练协同战法。</div></div>'
  }
 ];
}

let bookPage=0,bookFlipping=false,bookAnimating=false;

function pageHTML(content,num,side){
 return content+'<span class="book-num">第 '+num+' 页</span>';
}

function updateBookChrome(spreads,idx){
 const activeSec=spreads[idx].section;
 $('bookMarks').innerHTML=BOOK_SECTIONS.map((s,i)=>
  '<button class="book-mark '+(i===activeSec?'on':'')+'" data-book-sec="'+s.start+'" title="跳转至「'+s.title+'」">'+s.title+'</button>'
 ).join('');
 $('bookPrev').disabled=idx===0;
 $('bookNext').disabled=idx===spreads.length-1;
 $('bookPager').textContent='第 '+(idx*2+1)+'–'+(idx*2+2)+' 页 / 共 '+(spreads.length*2)+' 页';
}

function renderBookSpread(spreads,idx=bookPage){
 const sp=spreads[idx];
 $('bookSpread').scrollTop=0;
 $('bookSpread').innerHTML=
  '<div class="book-page left">'+pageHTML(sp.left,idx*2+1,'left')+'</div>'+
  '<div class="book-page right">'+pageHTML(sp.right,idx*2+2,'right')+'</div>';
 updateBookChrome(spreads,idx);
}

function flipBookTo(target){
 const spreads=buildBookSpreads();
 if(target<0||target>=spreads.length||target===bookPage||bookFlipping||bookAnimating)return;
 if(matchMedia('(prefers-reduced-motion:reduce)').matches){bookPage=target;renderBookSpread(spreads,target);return}
 bookFlipping=true;
 const cur=bookPage, forward=target>cur;
 const curSp=spreads[cur], dstSp=spreads[target];

 // 底层静态双页预先铺好未翻动的一侧与即将露出的目标侧，每页自带各自中缝阴影
 $('bookSpread').innerHTML=forward
  ?'<div class="book-page left">'+pageHTML(curSp.left,cur*2+1,'left')+'</div><div class="book-page right">'+pageHTML(dstSp.right,target*2+2,'right')+'</div>'
  :'<div class="book-page left">'+pageHTML(dstSp.left,target*2+1,'left')+'</div><div class="book-page right">'+pageHTML(curSp.right,cur*2+2,'right')+'</div>';

 const shade=document.createElement('div');
 shade.className='book-under-shade '+(forward?'right':'left');
 shade.style.opacity='1';

 const flip=document.createElement('div');
 flip.className='book-flip '+(forward?'next':'prev');
 flip.innerHTML=forward
  ?'<div class="book-flip-face front is-right">'+pageHTML(curSp.right,cur*2+2,'right')+'</div><div class="book-flip-face back is-left">'+pageHTML(dstSp.left,target*2+1,'left')+'</div>'
  :'<div class="book-flip-face front is-left">'+pageHTML(curSp.left,cur*2+1,'left')+'</div><div class="book-flip-face back is-right">'+pageHTML(dstSp.right,target*2+2,'right')+'</div>';

 $('bookStage').append(shade,flip);
 updateBookChrome(spreads,target);

 requestAnimationFrame(()=>{
  requestAnimationFrame(()=>{
   flip.classList.add('go');
   shade.style.opacity='0';
  });
 });

 setTimeout(()=>{
  bookPage=target;
  renderBookSpread(spreads,target);
  flip.remove();
  shade.remove();
  bookFlipping=false;
 },520);
}

function coverFlyOrigin(cover){
 const b=$('booklet').getBoundingClientRect(), c=cover.getBoundingClientRect();
 if(!b.width||!c.width)return {dx:-420,dy:-220,sx:0.12,sy:0.12};
 return {
  dx:(b.left+b.width/2)-(c.left+c.width/2),
  dy:(b.top+b.height/2)-(c.top+c.height/2),
  sx:Math.max(0.08,b.width/c.width),
  sy:Math.max(0.08,b.height/c.height)
 };
}

function syncCoverBack(){
 const spreads=buildBookSpreads(), sp=spreads[bookPage];
 $('bookCoverBack').innerHTML='<div class="book-page left">'+pageHTML(sp.left,bookPage*2+1,'left')+'</div>';
}

async function openBook(){
 if(chronicle.open||bookAnimating)return;
 const spreads=buildBookSpreads();
 renderBookSpread(spreads,bookPage);
 syncCoverBack();
 $('booklet').classList.add('opened');
 chronicle.showModal();
 if(matchMedia('(prefers-reduced-motion:reduce)').matches)return;

 bookAnimating=true;
 const wrap=$('bookWrap'), cover=$('bookCover3d');
 wrap.classList.add('phase-fly');
 const {dx,dy,sx,sy}=coverFlyOrigin(cover);

 // 第一段：合上的实体书从左上角飞入并放大至屏幕右侧（中缝对齐屏幕中线）
 await cover.animate([
  {transform:'translate('+dx+'px,'+dy+'px) scale('+sx+','+sy+') rotate(-5deg)'},
  {transform:'translate(0px,0px) scale(1,1) rotate(0deg)'}
 ],{duration:310,easing:'cubic-bezier(.22,.9,.28,1)'}).finished;

 // 第二段：露出右半册底页，沿中缝书脊向左翻开硬壳封面并铺平左页
 wrap.classList.remove('phase-fly');
 wrap.classList.add('phase-open');
 await cover.animate([
  {transform:'rotateY(0deg)'},
  {transform:'rotateY(-180deg)'}
 ],{duration:440,easing:'cubic-bezier(.38,.08,.24,1)'}).finished;

 wrap.classList.remove('phase-open');
 bookAnimating=false;
}

async function closeBook(after){
 if(!chronicle.open||bookAnimating)return;
 if(matchMedia('(prefers-reduced-motion:reduce)').matches){
  chronicle.close();
  $('booklet').classList.remove('opened');
  if(after)after();
  return;
 }
 bookAnimating=true;
 syncCoverBack();
 const wrap=$('bookWrap'), cover=$('bookCover3d');

 // 逆向第一段：沿中缝书脊合上封面至屏幕右侧
 wrap.classList.add('phase-open');
 await cover.animate([
  {transform:'rotateY(-180deg)'},
  {transform:'rotateY(0deg)'}
 ],{duration:320,easing:'cubic-bezier(.42,.08,.35,1)'}).finished;

 // 逆向第二段：合上的实体书从右侧缩回并飞回左上角原位
 wrap.classList.remove('phase-open');
 wrap.classList.add('phase-fly');
 const {dx,dy,sx,sy}=coverFlyOrigin(cover);
 await cover.animate([
  {transform:'translate(0px,0px) scale(1,1) rotate(0deg)',opacity:1},
  {transform:'translate('+dx+'px,'+dy+'px) scale('+sx+','+sy+') rotate(-5deg)',opacity:.85}
 ],{duration:260,easing:'cubic-bezier(.4,0,.78,.6)'}).finished;

 wrap.classList.remove('phase-fly');
 chronicle.close();
 $('booklet').classList.remove('opened');
 bookAnimating=false;
 if(after)after();
}

chronicle.addEventListener('close',()=>{
 $('bookWrap').classList.remove('phase-fly','phase-open');
 $('booklet').classList.remove('opened');
 bookAnimating=false;
});

export function bindChronicle(choose) {
    $('booklet').onclick = openBook;
    $('bookClose').onclick = () => closeBook();
    $('bookPrev').onclick = () => flipBookTo(bookPage - 1);
    $('bookNext').onclick = () => flipBookTo(bookPage + 1);
    chronicle.onclick = e => {
        if (e.target === chronicle) { closeBook(); return; }
        const sec = e.target.closest('[data-book-sec]');
        if (sec) { flipBookTo(+sec.dataset.bookSec); return; }
        const go = e.target.closest('[data-book-go]');
        if (go) closeBook(() => choose(+go.dataset.bookGo));
    };
    chronicle.addEventListener('keydown', e => {
        if (e.key === 'Escape') { e.preventDefault(); closeBook(); }
        if (e.key === 'ArrowRight') { e.preventDefault(); flipBookTo(bookPage + 1); }
        if (e.key === 'ArrowLeft') { e.preventDefault(); flipBookTo(bookPage - 1); }
    });
    return chronicle;
}
