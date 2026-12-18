import { waitForPlayerProfileWrites, playerProfileReadFailed } from '../../js/playerProfile.js';
import { irisBattleUrl, mainLobbyUrl } from '../irisRoute.js';
import { briefing } from './briefing.js';
import { bindMedalRack, insignia } from './medalRack.js';
import { getUnlockedIrisMedals, irisMedalQaEnabled, readIrisCabinetMedals, setIrisCabinetMedals } from '../content/irisBlood/medals.js';
import { acts, districts, medals, missions } from './kingdom.js';
import { $, pad, icon, cart, code, media, paper, m, here, selection, local, setView,
    stars, cleared, closed, status, currentMission, kingdom, localMap } from './map.js';
import { changeOrders, formation } from './orders.js';
import { bindChronicle, places } from './chronicle.js';
import { mountIrisMedalArt } from '../irisMedalArt.js';

mountIrisMedalArt();
const unlocked = getUnlockedIrisMedals();
let worn = readIrisCabinetMedals(m().meta.id);
const cabinetMedals = irisMedalQaEnabled ? medals.map(a=>a.id) : unlocked;
let scale = 1, tx = 0, ty = 0;
const panel = $('drawer');
const hasDetail = key => missions.filter(q => !q.drill && q.key === key).length > 1;
$('painting').style.backgroundImage = 'url(' + media.poster + ')';

function updateCount() {
    $('case').title = '皇家勋章匣 · ' + (irisMedalQaEnabled ? '可试戴 ' + medals.length + ' 枚' : '已获 ' + unlocked.length + ' / ' + medals.length);
    const displayed = worn[0] || unlocked[0] || medals[0].id;
    $('miniMedalIcon').querySelector('use').setAttribute('href', '#award-' + displayed);
}

function rating(id) {
    if (closed(id)) return '<span class="locked-label">' + icon('lock') + status(id) + '</span>';
    return '★'.repeat(stars(id)) + '☆'.repeat(3 - stars(id));
}

function render(){
 const animate=changeOrders(selection,local);
 const q=m(),locked=closed(selection),[place]=districts[q.key].sites[q.site];
 scale=1;tx=ty=0;
 $('siteMenu').hidden=true;
 const detail=hasDetail(q.key),ready=local||!detail;
 $('backLabel').textContent=local?'返回全图':'返回大厅';
 $('backBtn').title=local?'返回王国全图':'返回全游戏大厅';
 updateCount();
 const base=local?q.key:'chart',geo=$('geo');
 if(geo.dataset.base!==base){
  geo.dataset.base=base;
  geo.style.backgroundImage='url("'+media[base]+'")';
 }
 $('geo').innerHTML=local?localMap():kingdom();
 $('titlePlate').innerHTML=local?cart(districts[q.key].label,'A V R E L I A   ·   '+code(selection)):cart('奥雷利亚王国','R E G N V M   ·   A V R E L I A E');
 $('ribbon').innerHTML='<small>'+(cleared(selection)?'重演':'关卡')+'</small>'+code(selection);

 const navIds=local?missions.filter(x=>x.key===q.key).map(x=>x.id):missions.map(x=>x.id);
 const idx=navIds.indexOf(selection);
 const prevId=idx>0?navIds[idx-1]:0, nextId=idx>=0&&idx<navIds.length-1?navIds[idx+1]:0;

 $('details').innerHTML='<div class="eyebrow">'+(q.drill?'皇家演武 · 选修':'第'+'一二三四五'[q.act]+'幕　'+acts[q.act])+'</div>'+
 '<div class="titles"><button id="prev" aria-label="上一关" '+(!prevId?'disabled':'')+'>‹</button><h2>'+q.title+'</h2><button id="next" aria-label="下一关" '+(!nextId?'disabled':'')+'>›</button></div>'+
 '<div class="stars">'+rating(selection)+'</div>'+
 '<div class="info"><span>'+icon('pin')+(local?place:here().name)+'</span><span>'+(q.drill?'主线 '+pad(q.unlock)+' 后开放':icon('time')+q.time+' 分钟')+'</span></div>';
 $('actions').innerHTML='<button class="cta" id="enter">'+icon(locked?'pin':ready?'swords':'chart')+(locked?'返回当前关卡':q.drill?'开始演习':ready?'开始战役':'展开战场')+'</button>';
 $('prev').onclick=()=>{if(prevId)choose(prevId,local)};
 $('next').onclick=()=>{if(nextId)choose(nextId,local)};
 $('enter').onclick=()=>locked?choose(currentMission,false):ready?start():choose(selection,true);
 if(paper.offsetWidth>$('surface').clientWidth+1){
  const center=local?(q.key==='ford'?625:districts[q.key].sites[q.site][1]):here().xy[0];
  tx=paper.offsetWidth*(.5-center/1200);
 }
 transform(); formation(animate); declutter();
}

function declutter(){
 const bounds=e=>(e.matches('.general')?[...e.querySelectorAll('.banner,.bust')]:[e,...e.querySelectorAll('em,span,strong')]).filter(n=>n.offsetWidth).map(n=>n.getBoundingClientRect());
 const nodes=sel=>[...paper.querySelectorAll(sel)];
 const hudObstacles=[$('hudBar'),$('titlePlate').firstElementChild].filter(Boolean);
 const pins=[...nodes('.general,.banner,.loc:not(.small)'),...hudObstacles].flatMap(bounds);
 const routes=nodes('#orders [data-source]').map(e=>e.getBoundingClientRect());
 for(const e of nodes('.loc.small').concat(nodes('.label'))){
  e.style.visibility='';
  const boxes=bounds(e);
  const obstacles=e.matches('.label')?pins.concat(routes):pins;
  const blocked=boxes.some(a=>obstacles.some(b=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>-2&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>-2));
  if(blocked)e.style.visibility='hidden';else pins.push(...boxes);
 }
}

function choose(i,zoom=false){
 if(i<1||i>missions.length)return;
 setView(i, zoom && hasDetail(missions[i-1].key));
 render();
}

function transform(){
 const wrap=$('surface'),mx=paper.clientWidth*scale-wrap.clientWidth,my=paper.clientHeight*scale-wrap.clientHeight;
 tx=Math.max(-mx-paper.offsetLeft,Math.min(-paper.offsetLeft,tx));ty=Math.max(-my,Math.min(0,ty));
 paper.classList.toggle('enlarged',scale>=1.29);
 paper.style.transform='translate('+tx+'px,'+ty+'px) scale('+scale+')';
}

function zoom(factor,x,y){
 $('siteMenu').hidden=true;
 const b=$('surface').getBoundingClientRect(),u=(x??b.width/2)-paper.offsetLeft,v=y??b.height/2,z=Math.max(1,Math.min(2.6,scale*factor));
 tx=u-(u-tx)*z/scale;ty=v-(v-ty)*z/scale;scale=z; transform(); declutter();
}

$('surface').ondblclick=e=>{if(!e.target.closest('button'))render()};
$('surface').onwheel=e=>{e.preventDefault();const b=$('surface').getBoundingClientRect();zoom(e.deltaY<0?1.13:1/1.13,e.clientX-b.left,e.clientY-b.top)};
let drag=null,swipe=false;
$('surface').onpointerdown=e=>{if(!e.isPrimary)return;swipe=false;drag=[e.clientX,e.clientY,tx,ty];$('siteMenu').hidden=true};
$('surface').onpointermove=e=>{if(!drag||!e.isPrimary)return;const dx=e.clientX-drag[0],dy=e.clientY-drag[1];if(Math.hypot(dx,dy)>6){swipe=true;$('surface').setPointerCapture(e.pointerId);tx=drag[2]+dx;ty=drag[3]+dy;transform()}};
window.onpointerup=window.onpointercancel=()=>{if(drag&&swipe)declutter();drag=null};

$('surface').onclick=e=>{
 if(swipe&&e.detail)return;
 const officer=e.target.closest('.general');if(officer){officer.focus({preventScroll:true});return}
 const btn=e.target.closest('[data-place]');if(!btn)return;
 if(e.target.closest('.selected .battle')){$('enter').click();return}
 const k=btn.dataset.place;
 const ids=missions.filter(q=>local?q.key===m().key&&q.site===k:q.key===k);

 // 一级《王国全图》点击含详图的主战区：首次点击选中战区，再次点击进入二级《战场详图》
 if(!local&&hasDetail(k)){
  const rep=(ids.find(q=>q.id===selection)||ids.find(q=>q.id===currentMission)||ids.find(q=>!closed(q.id))||ids[0]).id;
  if(m().key===k){choose(selection,true);return}
  choose(rep,false);return;
 }
 if(ids.length===1){
  if(selection===ids[0].id&&!closed(selection)&&local){$('enter').click();return}
  choose(ids[0].id,local);return;
 }
 const name=btn.querySelector('span').textContent;
 const note=local?districts[m().key].label:name;
 const menu=$('siteMenu');
 menu.innerHTML='<button aria-label="关闭" class="close">×</button><strong>'+name+'</strong>'+(ids.length?ids.map(q=>'<button data-id="'+q.id+'"><span>'+status(q.id)+'</span>'+q.code+'　'+q.title+'</button>').join(''):'<p>'+(places[name]||note)+'</p>');
 menu.hidden=false;const b=btn.getBoundingClientRect(),box=$('map').getBoundingClientRect();
 const a=menu.offsetWidth/2+10,h=menu.offsetHeight/2+10;
 menu.style.left=Math.max(a,Math.min(box.width-a,b.left-box.left+(b.left>box.left+box.width/2?-a:b.width+a)))+'px';
 menu.style.top=Math.max(h,Math.min(box.height-h,b.top-box.top))+'px';
 menu.onclick=ev=>{menu.hidden=true;const t=ev.target.closest('[data-id]');if(t)choose(+t.dataset.id,local)};
};

function modal(html) {
    $('page').innerHTML = html;
    if (!panel.open) panel.showModal();
    panel.scrollTop = 0;
}

function medalButton(a) {
    const on = worn.includes(a.id);
    return '<button class="medal-slot unlocked' + (on ? ' on' : '') + '" data-wear="' + a.id + '" aria-pressed="' + on + '">' +
        insignia(a) + '<span><b>' + a.name + '</b><small>' + a.effect + '</small></span></button>';
}

function medalSummary(count = worn.length) {
    return '<p class="medal-count" role="status">已佩戴 ' + count + ' / 2</p>';
}

function cabinet() {
    worn=readIrisCabinetMedals(m().meta.id);
    updateCount();
    const note=irisMedalQaEnabled ? '<p>测试试戴，不计入正式进度。</p>' : '';
    modal('<h2 id="dialogTitle">皇家勋章匣</h2>' + note + medalSummary() + '<div class="medals">' + medals.map(a =>
        cabinetMedals.includes(a.id) ? medalButton(a) :
            '<div class="medal-slot empty" aria-hidden="true"></div>'
    ).join('') + '</div>');
}

function start() {
    if (closed(selection)) return;
    modal(briefing(m(), cleared(selection)));
    bindMedalRack(panel, m().meta.id, unlocked, ids => {
        worn = ids;
        updateCount();
    }, { reviewOnly: m().meta.reviewOnly });
}

let leaving = false;
async function leave(url) {
    if (leaving) return;
    leaving = true;
    document.querySelector('main').inert = true;
    panel.inert = true;
    await waitForPlayerProfileWrites();
    location.assign(url);
}

$('case').onclick = cabinet;
$('backBtn').onclick = () => local ? choose(selection, false) : leave(mainLobbyUrl);

panel.onclick = e => {
    const button = e.target.closest('button');
    if (!button) return;
    if (button.dataset.launch && button.dataset.launch === m().meta.id && !closed(selection)) {
        button.textContent = '载入战场…';
        leave(irisBattleUrl(m().meta.id));
        return;
    }
    const id = Number(button.dataset.wear);
    if (!button.classList.contains('medal-slot') || !cabinetMedals.includes(id)) return;
    const count = panel.querySelector('.medal-count');
    if (!worn.includes(id) && worn.length === 2) {
        count.textContent = '最多佩戴 2 枚，请先卸下一枚。';
        return;
    }
    const next=setIrisCabinetMedals(worn.includes(id) ? worn.filter(n => n !== id) : [...worn, id]);
    if (!next) {
        count.textContent = '未保存，请允许浏览器使用会话存储。';
        return;
    }
    worn=next;
    updateCount();
    button.classList.toggle('on', worn.includes(id));
    button.setAttribute('aria-pressed', String(worn.includes(id)));
    count.textContent = '已佩戴 ' + worn.length + ' / 2';
};

const chronicle = bindChronicle(id => choose(id, hasDetail(missions[id - 1].key)));

document.addEventListener('keydown', e => {
    if (panel.open || chronicle.open || e.ctrlKey || e.metaKey || e.altKey || leaving) return;
    if (e.key === 'Escape') {
        if (document.activeElement?.matches('.general')) document.activeElement.blur();
        else if (!$('siteMenu').hidden) $('siteMenu').hidden = true;
        else if (local) choose(selection, false);
    }
    if (e.key === '+' || e.key === '=') zoom(1.32);
    if (e.key === '-') zoom(1 / 1.32);
    if (e.key === '0') render();
    if (e.key === 'ArrowLeft') $('prev')?.click();
    if (e.key === 'ArrowRight') $('next')?.click();
});

// A stale bfcache page must not show pre-battle stars or overwrite earned medals.
window.addEventListener('pageshow', event => { if (event.persisted) location.reload(); });
if (playerProfileReadFailed()) {
    // Do not display a blank profile as a real zero-star run or drop the saved loadout.
    $('geo').style.backgroundImage = 'url(' + media.chart + ')';
    $('actions').textContent = '';
    panel.querySelector('form').hidden = true;
    modal('<h2 id="dialogTitle">Frost ID 档案读取失败</h2><p>未载入战役进度和勋章。请重新读取档案，或返回主大厅检查登录状态。</p>' +
        '<button id="retryProfile" class="cta">重新读取</button><button id="leaveProfile" class="cta">返回主大厅</button>');
    $('retryProfile').onclick = () => location.reload();
    $('leaveProfile').onclick = () => location.replace(mainLobbyUrl);
    panel.addEventListener('cancel', e => { e.preventDefault(); location.replace(mainLobbyUrl); });
} else {
    window.addEventListener('resize', () => render());
    const entry = Number(location.hash.slice(1));
    if (Number.isInteger(entry) && entry >= 1 && entry <= missions.length) choose(entry, true);
    else render();
}
const arrival = document.documentElement;
if (arrival.classList.contains('iris-return-still')) arrival.classList.remove('iris-return', 'iris-return-still');
else if (arrival.classList.contains('iris-return')) {
    // Give the actual atlas art a chance to paint under the black frame.
    const sheet = new Image();
    sheet.src = media.chart;
    const ready = sheet.decode?.().catch(() => {});
    const timeout = new Promise(resolve => setTimeout(resolve, 850));
    void Promise.race([ready, timeout]).then(() => {
        requestAnimationFrame(() => requestAnimationFrame(() => {
            arrival.classList.add('iris-reveal');
            setTimeout(() => arrival.classList.remove('iris-return', 'iris-reveal'), 950);
        }));
    });
}
