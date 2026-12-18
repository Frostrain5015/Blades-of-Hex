import { drawGateTower } from './griffinGateArt.js';
import { campaignBossHudStyles, createCampaignBossHud } from './regentHud.js';

const towerStyles=new URL('./griffinGateHud.css',import.meta.url).href;
const clampHp=(value,max)=>Math.max(0,Math.min(max,Math.ceil(Number(value)||0)));

function styleSheet(href) {
    const link=document.createElement('link');
    link.rel='stylesheet';link.href=href;
    return link;
}

export function mountGriffinGateHud(state,towers,boss) {
    if(typeof document==='undefined')return null;
    const slot=document.getElementById('campaignInfoBar');
    if(!slot||document.getElementById('griffinShieldHud')||document.getElementById('griffinBossHud'))return null;

    const sheets=[styleSheet(campaignBossHudStyles),styleSheet(towerStyles)];
    const cards=document.createElement('section');
    cards.id='griffinShieldHud';
    cards.setAttribute('aria-label','供能塔耐久');
    const shared=document.createElement('span');
    shared.className='griffin-shared-ward';
    shared.setAttribute('role','meter');
    shared.setAttribute('aria-label','瓦罗个人护盾');
    shared.setAttribute('aria-valuemin','0');
    let shownWard='';
    function syncWard() {
        const ward=state._griffinGate?.personalWard;
        shared.hidden=!ward?.active;
        if(!ward?.active)return;
        const key=ward.hp+' / '+ward.maxHp;
        if(key===shownWard)return;
        shownWard=key;
        shared.textContent='个人护盾 '+key;
        shared.setAttribute('aria-valuenow',String(ward.hp));
        shared.setAttribute('aria-valuemax',String(ward.maxHp));
        shared.dataset.empty=String(ward.hp===0);
    }
    const meters=towers.map((tower,index)=>{
        const card=document.createElement('div');
        card.className='griffin-tower';
        card.innerHTML=`<canvas class="griffin-tower-glyph" width="72" height="76" aria-hidden="true"></canvas>
            <div class="griffin-tower-track" role="meter" aria-valuemin="0">
                <span class="griffin-tower-fill"></span>
                <span class="griffin-tower-value iris-hp-numerals"></span>
            </div>`;
        const meter=card.querySelector('.griffin-tower-track');
        meter.setAttribute('aria-label','供能塔 '+(index+1)+' 耐久');
        cards.append(card);
        const art=card.querySelector('canvas').getContext('2d');
        const value=card.querySelector('.griffin-tower-value');
        let lastValue='',lastArt='';
        return {
            sync() {
                const max=tower.maxHp, hp=clampHp(tower.hp,max), live=hp>0;
                const artKey=live+'|'+tower.tile?.surface;
                if(art && lastArt!==artKey) {
                    lastArt=artKey;
                    art.setTransform(1,0,0,1,0,0);art.clearRect(0,0,72,76);
                    art.setTransform(1.14,0,0,1.14,36,53);
                    const tile={x:0,y:0,surface:tower.tile?.surface};
                    drawGateTower(art,{...tower,tile},index,{closed:true,now:0,quiet:true,hit:0,repair:0,spawn:0});
                }
                const text=hp+' / '+max;
                if(text===lastValue)return;
                lastValue=text;
                card.dataset.full=String(live);
                meter.style.setProperty('--remaining',String(max>0?hp/max:0));
                value.textContent=text;
                meter.setAttribute('aria-valuemax',String(max));
                meter.setAttribute('aria-valuenow',String(hp));
                meter.setAttribute('aria-valuetext',text);
            }
        };
    });
    const bossView=boss?createCampaignBossHud(state,boss,{
        id:'griffinBossHud',name:'瓦罗',title:'奥雷利亚王国近卫军统领',includeStyle:false,
        extraLives:1,
        remainingLives:(_unit,gs)=>gs._griffinGate?.varoRetreated?0:1,
    }):null;
    let active=cards,bossHp,bossMax,bossShield,bossCamp,lastDetailAt=-Infinity;
    cards.append(shared);
    slot.append(...sheets,active);
    syncWard();
    for(const meter of meters)meter.sync();
    function syncBoss(now) {
        bossHp=boss._campaignRefilling?Math.round(boss.displayHp):boss.hp;
        bossMax=boss.maxHp;bossShield=boss._shield;bossCamp=boss.camp;
        lastDetailAt=now;bossView.sync();
    }
    return {
        get root(){return active;},
        tick(now) {
            syncWard();
            // Tower health/layout is event-driven. Varo's gauge still reacts
            // on the exact paint a hit or refill changes a value, with a
            // low-rate fallback for status-only changes.
            if(active!==bossView?.root)return;
            const visibleHp=boss._campaignRefilling?Math.round(boss.displayHp):boss.hp;
            if(visibleHp!==bossHp||boss.maxHp!==bossMax||boss._shield!==bossShield
                ||boss.camp!==bossCamp||now-lastDetailAt>=100)syncBoss(now);
        },
        sync(view) {
            if(!view)return;
            syncWard();
            // Tower HP alone selects the card: shields and phase-transfer
            // animation can remain active after both tower gauges reach zero.
            const showBoss = bossView && towers.length===2 && towers.every(tower=>tower.hp<=0);
            const next=showBoss?bossView.root:cards;
            if(next===cards)meters.forEach(meter=>meter.sync());
            else syncBoss(performance.now());
            if(next!==active){next.append(shared);active.replaceWith(next);active=next;}
        },
        dispose() {
            cards.remove();bossView?.dispose();
            for(const link of sheets)link.remove();
        }
    };
}
