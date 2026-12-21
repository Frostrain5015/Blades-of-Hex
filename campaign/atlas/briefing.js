import '../../js/boardBeta.js';
import { houses, people } from './kingdom.js';
import { icon, media } from './map.js';
import { portrait } from './orders.js';

function enemyDetails({enemy, preview}, theme) {
    if (!enemy && !preview) return '';
    return `<section class="brief-enemy">
        <h3>敌人详情</h3>
        ${enemy ? `<div class="brief-commander">
            ${portrait(enemy.commander)}
            <div><strong>${people[enemy.commander][0]}</strong><small>${enemy.title}</small></div>
            <img class="brief-banner" src="${media.flags[enemy.faction]}" alt="${houses[enemy.faction][0]}旗帜">
        </div>` : ''}
        ${preview ? `<figure class="brief-chart">
            <figcaption>${theme} · 棋盘预览</figcaption>
            ${preview.draw(preview)}
            <div class="brief-key">${preview.legend.map(([name,color]) =>
                `<span style="--camp:${color}">${name}</span>`).join('')}</div>
        </figure>` : ''}
    </section>`;
}

export function briefing(q, replay) {
    const data = q.briefing || {};
    const objective = q.objective || { title:q.goal };
    return `<article class="briefing">
        <header>
            ${data.art ? `<img class="brief-art" alt="" src="${data.art}">` : ''}
            <div class="brief-place">${q.meta.theme}　·　战前简报</div>
            <h2 id="dialogTitle"><span>${q.code}</span>${q.title}</h2>
            ${data.story ? `<p>${data.story}</p>` : ''}
        </header>
        <section class="brief-goal">
            <h3>${icon('swords')}任务目标</h3>
            <strong>${objective.title}</strong>
            ${objective.detail ? `<p>${objective.detail}</p>` : ''}
        </section>
        <div class="brief-columns">
            <section class="brief-kit"></section>
            ${enemyDetails(data, q.meta.theme)}
        </div>
        <footer>
            <p class="brief-notice" aria-live="polite"></p>
            <board-beta></board-beta>
            <button class="cta" data-launch="${q.meta.id}">${replay ? '重新出战' : '出战'}</button>
        </footer>
    </article>`;
}
