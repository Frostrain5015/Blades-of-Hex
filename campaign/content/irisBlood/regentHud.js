import { buildUnitEffectItems } from '../../../js/effectItems.js';

// The campaign slot stays in the layout: no new row above the board, and no
// overlap with selection HUD, camera, cutscenes, or the two tool buttons.
export function mountRegentHud(state, boss) {
    if (typeof document === 'undefined' || state.campaignId !== 'iris-blood' || state.scenarioId !== 'iris-16'
        || boss?.id !== 'severus' || document.getElementById('regentHud')) return null;
    const slot = document.getElementById('campaignInfoBar');
    if (!slot) return null;
    const hud = document.createElement('section');
    hud.id = 'regentHud';
    hud.setAttribute('aria-label', '塞维鲁');
    hud.innerHTML = `<link rel="stylesheet" href="${new URL('./regentHud.css', import.meta.url).href}">
        <strong class="regent-name"><img class="regent-faction-flag" alt=""><span class="regent-name-label">塞维鲁</span></strong>
        <span class="regent-title">塞雷利亚王国摄政</span>
        <div class="regent-track" role="meter" aria-label="塞维鲁生命" aria-valuemin="0">
            <div class="regent-fill"></div>
            <span class="regent-value"></span>
            <span class="regent-percent"></span>
        </div>
        <div class="regent-effects" role="group" aria-label="当前效果"></div>`;
    const flag = hud.querySelector('.regent-faction-flag');
    const track = hud.querySelector('.regent-track');
    const value = hud.querySelector('.regent-value');
    const percent = hud.querySelector('.regent-percent');
    const icons = hud.querySelector('.regent-effects');
    let lastHp, lastMax, lastEffects, lastFlag;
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
        const shownHp = boss._campaignRefilling ? Math.round(boss.displayHp) : boss.hp;
        const hp = betweenPhases ? 0 : Math.max(0, Math.min(shownHp, max));
        if (hp !== lastHp || max !== lastMax) {
            lastHp = hp;
            lastMax = max;
            track.style.setProperty('--remaining', String(hp / max));
            value.textContent = hp + ' / ' + max;
            percent.textContent = Math.round(hp * 1000 / max) / 10 + '%';
            track.setAttribute('aria-valuenow', String(hp));
            track.setAttribute('aria-valuemax', String(max));
            track.setAttribute('aria-valuetext', value.textContent + '，' + percent.textContent);
        }
        // Only unit effects, never terrain, weather, the rank or passive stats.
        // Statuses may change with no HP delta and without selecting the regent.
        const effects = boss.hp > 0 ? buildUnitEffectItems(boss, state) : [];
        const signature = effects.map(e => [e.key, e.icon, e.color, e.count].join(':')).join('|');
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
    slot.append(hud);
    return { sync, dispose: () => hud.remove() };
}
