import { ensurePlayerProfileReady } from '../../js/playerProfile.js';
import { isScenarioUnlocked, readProgress } from '../progress.js';
import chronicle from '../content/irisBlood/chronicle.js';
import { people, towns, districts, minor, missions, stages } from './kingdom.js';

// The pre-rendered sheets are loaded only when selected. Keep these URLs
// relative to the document so they also work in nested static itch exports.
const media = {
    poster: './img/campaign/染血的鸢尾花.webp',
    flags: {
        crown: './img/flags/aurelia-kingdom.svg',
        regent: './img/flags/aurelia-regency.svg',
        petra: './img/flags/petra-autonomy.svg'
    },
    ...Object.fromEntries(['chart', 'ak', 'pe', 'ford'].map(key => [key, './img/campaign/atlas/' + key + '.webp'])),
    ...Object.fromEntries(Object.values(people).map(([, art]) => [art, './img/commander/' + art + '.webp']))
};

const $=id=>document.getElementById(id),pad=n=>('0'+n).slice(-2);
const icon=id=>'<svg class="ico"><use href="#'+id+'"/></svg>';
const at=(x,y)=>'left:'+x/12+'%;top:'+y/8.4+'%;';
const svg=s=>'<svg class="sheet" preserveAspectRatio="none" viewBox="0 0 1200 840" aria-hidden="true">'+s+'</svg>';
const txt=(text,x,y,a=0,k='')=>'<span class="label '+k+'" style="'+at(x,y)+'transform:translate(-50%,-50%) rotate('+a+'deg)">'+text+'</span>';
const cart=(name,sub)=>'<div class="cartouche">'+name+'<small>'+sub+'</small></div>';
const stage=d=>stages.filter(s=>d>=s[0]).at(-1);

// Preserve non-contiguous progress: a preview clear of 16 never completes 01–15.
await ensurePlayerProfileReady();
const progress = readProgress(chronicle.storageKey);
const paper = $('paper');
const stars = id => Math.floor(progress.scenarioStars[missions[id - 1].meta.id] || 0);
const cleared = id => stars(id) > 0;
const closed = id => !isScenarioUnlocked(chronicle.scenarios, missions[id - 1].meta.id, progress);
const status = id => !missions[id - 1].meta.available ? '尚未开放' : closed(id) ? '尚未解锁' : cleared(id) ? '已完成' : '可出战';
const code = id => missions[id - 1].code;
const drills = missions.filter(q => q.drill);
const main = missions.filter(q => !q.drill);
const playable = main.filter(q => !closed(q.id));
const currentMission = (playable.find(q => !cleared(q.id)) || playable.at(-1) || main[0]).id;
let selection = currentMission, local = false;
function setView(id, detail) {
    selection = id;
    local = detail;
}
const m = () => missions[selection - 1];
const here = () => towns[m().key];

function landmark(t){
 const tower=(x,y,h,roof)=>'<g transform="translate('+x+' '+y+')" stroke-width="1.6" stroke="#392617" fill="#f1d59e"><path d="M0 0v-'+h+'h14v'+h+'Z"/><path d="M9 0v-'+h+'h5v'+h+'Z" fill="#907153"/><path d="M-2 -'+h+(roof?'l9 -17 9 17Z" fill="#80482f"':'v-5h4v3h3v-3h4v3h3v-3h4v5Z"')+'/><path d="M4 -'+(h-4)+'v5 M10 -'+(h-4)+'v5" stroke-width="2.3"/></g>';
 let s=tower(33,46,31,true)+tower(13,49,20,true)+tower(51,52,30,t!=='fort');
 if(t==='brokenBridge')s='<path d="M3 56Q36 45 76 56" stroke="#426c78" stroke-width="5"/><path d="M3 36L31 34L27 40L35 44L30 48H25Q18 38 10 52H3ZM50 35L77 34V50H70Q62 32 56 49H48L52 43L45 40Z" fill="#e8c997" stroke="#372313" stroke-width="2"/><path d="M35 38L41 32M38 51L43 47" fill="none" stroke="#654479" stroke-width="3" stroke-linecap="round"/>';
 else if(t==='bridge')s='<path d="M3 56Q36 45 76 56" stroke="#35606b" stroke-width="5"/><path d="M3 36L77 34V49H70Q62 31 56 51H51Q40 28 27 52H23Q15 35 9 54H3Z" fill="#f4dba2" stroke="#372313" stroke-width="2"/>'+tower(31,37,20,false)
 else if(t==='dot'||t==='town')s='<path d="M8 57V24L35 7L66 23V56Z" fill="#f9d59d" stroke="#3c2a15" stroke-width="4"/><path d="M0 29L35 -1L74 25L66 32L35 15L11 32Z" fill="#73361e"/><path d="M31 57V33H43V57" fill="#452611"/>'
 else if(t==='port'||t==='abbey')s+='<path d="M3 48L79 40L68 56H18Z" stroke="#351d11" stroke-width="2" fill="#b68755"/>'
 else s+='<path d="M5 32L39 40L75 33V53L39 59L5 52Z" stroke="#482e19" fill="#cfa774" stroke-width="2"/>'+tower(4,53,17)+tower(62,53,17)+tower(32,58,19)+'<path d="M35 58V52Q39 45 43 52V58Z" fill="#2d2116"/>';

 return '<svg viewBox="0 -16 80 80" aria-hidden="true"><ellipse cx="40" cy="55" rx="35" ry="6" fill="#52261148"/>'+s+'</svg>'
}
// 两笔朱墨分别落纸。笔锋和干刷纹路随地名固定，切换关卡时不重新随机。
function inkCross(k){
 const tilt=(k.charCodeAt(0)+k.length*7)%13-6;
 return '<em class="battle" aria-hidden="true"><svg viewBox="0 0 100 100"><g transform="rotate('+tilt+' 50 50)">'+
 '<path opacity=".89" d="M7 19L10 14 14 16 12 12 16 8 22 11 21 9Q34 19 45 34L58 49Q68 61 85 76L94 86 84 81 91 90 80 84 84 90Q69 81 54 65L42 54Q25 34 6 22L11 23Z"/>'+
 '<path opacity=".94" d="M10 93L14 81 9 87Q16 73 31 57L44 42Q61 23 82 7L86 9 90 5 89 10 94 9 91 16Q72 32 58 49L50 57Q36 71 28 83L21 91 23 85 13 95 17 86Z"/>'+
 '<path opacity=".54" d="M4 23L13 29 29 43 12 30ZM24 8Q38 20 45 32L33 18ZM68 78L94 96 87 89ZM58 26Q70 14 85 4L69 17ZM7 83L12 73 29 56 16 73ZM27 89L43 67 32 84ZM92 20L72 38 86 23Z"/>'+
 '<path fill="#66180c" opacity=".24" d="M40 48L50 39 61 52 50 62Z"/>'+
 '</g></svg></em>'
}
function locationButton(name,x,y,type,k,ids=[],selected=false){
 const id=ids.includes(selection)?selection:ids.find(i=>i===currentMission)||ids.filter(cleared).at(-1)||ids[0];
 const cross=id&&!closed(id)?inkCross(k):'';
 return '<button class="loc '+type+(id>16?' drill':'')+(ids.length||local&&selection===15&&['court','square','wharf'].includes(k)?'':' small')+(selected?' selected':'')+(id&&closed(id)?' locked':'')+'" style="'+at(x,y)+'" data-place="'+k+'" title="'+name+(ids.length?' · '+ids.map(code).join(' / '):'')+'" aria-label="'+name+(ids.length?'，关卡'+ids.map(code).join('、'):'')+'">'+cross+landmark(type)+'<span>'+name+'</span></button>'
}
function rose(x,y,r){
 let s='<g transform="translate('+x+' '+y+') scale('+r/80+')" stroke="#423020" fill="none">';
 for(const R of [62,57,46,40,18])s+='<circle r="'+R+'" stroke-width="1.6"/>';
 for(let i=0;i<64;i++)s+='<path transform="rotate('+i*5.625+')" d="M0 -57V-'+(i%4?51:46)+'"/>';
 for(let i=0;i<8;i++){let d=i%2?53:80;s+='<g transform="rotate('+i*45+')"><path d="M0 0L-9 -17L0 -'+d+'L9 -17Z" fill="#f4e2b6"/><path d="M0 0L-9 -17L0 -'+d+'Z" fill="#423020"/></g>'}
 return s+'<circle r="7" fill="#a43921"/><use href="#iris" x="-10" y="-108" width="20" height="22" color="#642917"/></g>'
}
function ship(x,y,z){
 return '<g transform="translate('+x+' '+y+') scale('+z+')" stroke="#4c3b29" stroke-width="1.55" fill="#f3dfb1"><path d="M-46 2Q-20 10 45 0L31 13H-31Z" fill="#774d2b"/><path d="M-17 0V-51M14 2V-42M-41 -2L-17 -42L11 -1M-43 0L37 -2" fill="none"/><path d="M-33 -41Q-27 -27 -34 -15L-1 -13Q6 -23 0 -40ZM3 -32Q10 -25 4 -12L27 -10Q33 -20 26 -32Z"/><path d="M-17 -50L5 -53L-17 -44M14 -42L30 -41L14 -36" fill="#96251a"/><path d="M-50 16h55M18 17h28M-19 21h51M-50 12h12" /></g>'
}
function kingdom(){
 const s=rose(129,658,72)+ship(76,390,.92)+(selection===13?'':ship(307,747,.56)+ship(258,699,.4));
 let html=svg(s);
 for(const a of [['霜 冠 山 脉',416,52,-6],['黑 翼 山 脉',774,506,-68],['佩 特 拉 自 治 领',964,225,-4],['伊 瑟 河',563,499,-14,'water'],['洛汀河',379,374,22,'water'],['蔚 蓝 海',38,485,-78,'sea inlet'],['珍 珠 湾',208,759,9,'sea inlet'],['赤 陶 丘 陵',618,556,9],['琥 珀 海',753,782,-5,'sea']])html+=txt(...a);
 for(const [i,[name,x,y,t]] of minor.entries())html+=locationButton(name,x,y,t,'#'+i);
 for(const [key,t] of Object.entries(towns))html+=locationButton(t.name,...t.xy,t.type,key,missions.filter(q=>q.key===key).map(q=>q.id),m().key===key);
 return html
}

function localMap(){
 const {key,site}=m(),d=districts[key];
 let html='';
 for(const [k,[name,x,y,type]] of Object.entries(d.sites)){
 const iconType=selection===10&&key==='ford'&&k==='bridge'?'brokenBridge':type;
 html+=locationButton(name,x,y,iconType,k,missions.filter(q=>q.key===key&&q.site===k).map(q=>q.id),site===k)
 }
 return html
}

export { $, icon, pad, at, svg, cart, code, stage, media, paper, m, here, selection, local, setView,
    stars, cleared, closed, status, currentMission, main, drills, kingdom, localMap };
