import { buildUnitEffectItems } from '../../../js/effectItems.js';
import { PHASES } from './palaceRules.js';

export const campaignBossHudStyles=new URL('./regentHud.css',import.meta.url).href;

// One shared view so bosses use the same flag, typography and status row.
// The caller chooses when the view belongs in the campaign slot and
// supplies only future refills, not the HP bar the player is fighting now.
export function createCampaignBossHud(state,boss,{
    id,name,title,includeStyle=true,decorateEffects=items=>items,
    extraLives=0,remainingLives=()=>extraLives, readShield=()=>null,
}) {
    const hud=document.createElement('section');
    hud.id=id;
    hud.setAttribute('aria-label',name);
    hud.innerHTML=`${includeStyle?'<link rel="stylesheet" href="'+campaignBossHudStyles+'">':''}
        <strong class="regent-name"><img class="regent-faction-flag" alt=""><span class="regent-name-label"></span></strong>
        <span class="regent-title"></span>
        <div class="regent-health">
            <div class="regent-health-line">
                <div class="regent-track" role="meter" aria-valuemin="0">
                    <div class="regent-fill"></div>
                    <span class="regent-value"></span>
                    <span class="regent-percent"></span>
                </div>
            </div>
            <div class="regent-shield-track" role="meter" aria-valuemin="0" hidden>
                <span class="regent-shield-fill" aria-hidden="true"></span>
            </div>
        </div>
        <div class="regent-effects" role="group" aria-label="当前效果"></div>`;
    hud.querySelector('.regent-name-label').textContent=name;
    hud.querySelector('.regent-title').textContent=title;
    const flag = hud.querySelector('.regent-faction-flag');
    const track = hud.querySelector('.regent-track');
    track.setAttribute('aria-label',name+'生命');
    const shieldTrack=hud.querySelector('.regent-shield-track');
    shieldTrack.setAttribute('aria-label',name+'护盾');
    const value = hud.querySelector('.regent-value');
    const percent = hud.querySelector('.regent-percent');
    const icons = hud.querySelector('.regent-effects');
    const lifeRail=extraLives>0?document.createElement('div'):null;
    const lifeDots=[];
    if(lifeRail) {
        lifeRail.className='regent-lives';
        lifeRail.setAttribute('role','img');
        for(let i=0;i<extraLives;i++) {
            const dot=document.createElement('span');
            dot.className='regent-life-dot';
            dot.setAttribute('aria-hidden','true');
            lifeDots.push(dot);
        }
        lifeRail.append(...lifeDots);
        // Reserve lives sit next to the HP line, not in either meter.
        track.parentElement.before(lifeRail);
    }
    let lastHp, lastMax, lastRatio, lastEffects, lastFlag, lastLives, lastShield, lastShieldMax;
    function sync() {
        const flagUrl = boss.camp?.flagUrl || '';
        if (flagUrl !== lastFlag) {
            lastFlag = flagUrl;
            flag.hidden = !flagUrl;
            if (flagUrl) flag.src = flagUrl;
            else flag.removeAttribute('src');
        }
        // Phase transfer keeps this unit alive at 1 HP for rules bookkeeping.
        // Show it empty until the theatre ends, then follow the board gauge.
        const betweenPhases = boss.hp === 1 && boss._campaignTargetable === false;
        const max = boss.maxHp;
        const shownHp = boss._campaignRefilling ? boss.displayHp : boss.hp;
        const visualHp = betweenPhases ? 0 : Math.max(0, Math.min(shownHp, max));
        const ratio = max>0 ? visualHp/max : 0;
        if (ratio!==lastRatio) {
            lastRatio=ratio;
            track.style.setProperty('--remaining', String(ratio));
        }
        const hp = Math.round(visualHp);
        if (hp !== lastHp || max !== lastMax) {
            lastHp = hp;
            lastMax = max;
            value.textContent = hp + ' / ' + max;
            percent.textContent = Math.round(hp * 1000 / max) / 10 + '%';
            track.setAttribute('aria-valuenow', String(hp));
            track.setAttribute('aria-valuemax', String(max));
            track.setAttribute('aria-valuetext', value.textContent + '，' + percent.textContent);
        }
        const shield=readShield(boss,state);
        const shieldHp=boss.hp>0 ? Math.max(0,shield?.hp ?? (boss.activeShield || 0)) : 0;
        const shieldMax=shieldHp>0 ? Math.max(shieldHp,shield?.maxHp ?? (boss._shieldMax || 0)) : 0;
        if(shieldHp!==lastShield || shieldMax!==lastShieldMax) {
            lastShield=shieldHp;
            lastShieldMax=shieldMax;
            shieldTrack.hidden=shieldHp===0;
            if(shieldHp>0) {
                shieldTrack.style.setProperty('--shield-remaining',String(shieldHp/shieldMax));
                shieldTrack.setAttribute('aria-valuenow',String(shieldHp));
                shieldTrack.setAttribute('aria-valuemax',String(shieldMax));
            }
        }
        if(lifeRail) {
            const remaining=Math.max(0,Math.min(extraLives,Math.trunc(remainingLives(boss,state))));
            if(remaining!==lastLives) {
                lastLives=remaining;
                lifeRail.setAttribute('aria-label','剩余额外命数：'+remaining+' / '+extraLives);
                lifeDots.forEach((dot,i)=>{dot.dataset.lit=String(i>=extraLives-remaining);});
            }
        }
        // Only unit effects, never terrain, weather, the rank or passive stats.
        // Statuses may change with no HP delta and without selecting the regent.
        const effects = boss.hp > 0 ? decorateEffects(buildUnitEffectItems(boss,state),boss) : [];
        const signature = effects.map(e => [e.key,e.icon,e.color,e.count,e.label].join(':')).join('|');
        if (signature === lastEffects) return;
        lastEffects = signature;
        icons.replaceChildren(...effects.map(effect => {
            const icon = document.createElement('span');
            icon.setAttribute('role', 'img');
            icon.setAttribute('aria-label', effect.label);
            icon.textContent = effect.icon;
            icon.style.color = effect.color;
            if (effect.iconFont) icon.style.fontFamily = effect.iconFont;
            if (effect.count) {
                const count = document.createElement('small');
                count.textContent = String(effect.count).replace(/^⏳/, '');
                icon.append(count);
            }
            return icon;
        }));
    }
    sync();
    return {root:hud,sync,dispose:()=>hud.remove()};
}

// The palace keeps its existing ID, placement, and transition behavior.
export function mountRegentHud(state,boss) {
    if(typeof document==='undefined'||state.campaignId!=='iris-blood'||state.scenarioId!=='iris-16'
        ||boss?.id!=='severus'||document.getElementById('regentHud'))return null;
    const slot=document.getElementById('campaignInfoBar');
    if(!slot)return null;
    const phaseCount=PHASES.length-1; // The authored phase table is 1-based.
    const view=createCampaignBossHud(state,boss,{
        id:'regentHud',name:'塞维鲁',title:'奥雷利亚王国摄政',
        extraLives:phaseCount-1,remainingLives:unit=>phaseCount-(unit._regentPhase??1),
    });
    slot.append(view.root);
    return view;
}
