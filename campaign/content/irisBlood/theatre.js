import { playLocalMandarinLine } from './localVoice.js';
import { stageArt } from './stageArt.js';
import { settings } from '../../../js/settingsRuntime.js';

const portraits = {
    阿德里安: '阿德里安', 马库斯: '百夫长', 阿格利乌斯: '狂战士',
    卡托: '尚书', 塞维鲁: '谋士', 近卫校官: 'NPC男', 塞维鲁的近卫骑兵长: 'NPC男'
};

// Block the speaking cast once per scene. No per-line insertion, movement,
// resizing or reordering: only the light on the speaker changes.
function placePeople(container, scene, beats) {
    const cast = new Map();
    for (const { name, portrait } of beats) {
        const file = portrait || portraits[name];
        if (name && file && !cast.has(name)) cast.set(name, file);
    }
    const enemy = ['塞维鲁', '塞维鲁的近卫骑兵长'].find(name => cast.has(name));
    const actors = [];
    for (const [name, file] of cast) {
        const actor = document.createElement('img');
        actor.dataset.name = name;
        actor.src = './img/commander_tr/' + encodeURIComponent(file) + '.webp';
        actor.alt = name;
        actor.draggable = false;
        if (scene === 'battle') {
            const right = enemy ? name === enemy : actors.length > 0;
            actor.dataset.slot = right ? 'right' : 'left';
        } else if (cast.size === 1) {
            actor.dataset.slot = 'solo';
        } else if (name === '阿德里安') {
            actor.dataset.slot = 'lead';
        } else if (name === '塞维鲁' || name === '近卫校官' || (scene === 'investiture' && name === '阿格利乌斯')) {
            actor.dataset.slot = 'right';
        } else {
            actor.dataset.slot = 'ally';
        }
        actors.push(actor);
        container.append(actor);
    }
    return name => {
        container.classList.toggle('speaking', cast.has(name));
        for (const actor of actors) actor.classList.toggle('active', actor.dataset.name === name);
    };
}

// The regent's measured challenge and Marcus's quiet question at the ceremony
// are rhetorical. Punctuation in narration or stage directions never shakes.
function accentLine(frame, beat) {
    if (!beat.name || !/[！？!?]/u.test(beat.text) || [106, 308].includes(beat.cut)) return;
    if (!settings.screenShake || settings.reducedMotion || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const amplitude = /[！!]/u.test(beat.text) ? 4 : 2;
    return frame.animate?.([
        { transform: 'none' },
        { transform: 'translate(' + -amplitude + 'px, 1px)' },
        { transform: 'translate(' + amplitude + 'px, -2px)' },
        { transform: 'translate(' + -amplitude / 2 + 'px, 1px)' },
        { transform: 'none' }
    ], { duration: 210, easing: 'ease-out' });
}

/** A visual novel frame, or a low dialogue strip over the live battlefield. */
export function playTheatre({ title = '', subtitle = '', scene = 'neutral', beats = [], signal, onBeat, allowSkip = true } = {}) {
    if (signal?.aborted || !beats.length || typeof document === 'undefined') return Promise.resolve();
    return new Promise(resolve => {
        const host = document.createElement('div');
        const root = host.attachShadow({ mode: 'open' });
        const battle = scene === 'battle', credits = scene === 'credits';
        const skippable = allowSkip && !battle && !credits;
        host.className = 'iris-theatre';
        host.dataset.scene = scene;
        host.setAttribute('role', 'dialog');
        host.setAttribute('aria-modal', 'true');
        host.setAttribute('aria-label', title || '战场对白');
        root.innerHTML = `<link rel="stylesheet" href="${new URL('./theatre.css',import.meta.url).href}">
          <main>
            ${battle || credits ? '' : '<header><h1><small></small><span></span></h1>' +
                (skippable ? '<button class="skip">跳过</button>' : '') + '</header>'}
            ${credits
                ? '<section><h1>染血的鸢尾花</h1><p>王冠之重</p><p>Blades of Hex<br>游戏制作　Frostrain5015</p><p>—— 全剧终 ——</p></section>'
                : '<div class="people"></div>'}
            <div class="dialogue">
              ${credits ? '' : '<article aria-live="polite" aria-atomic="true"><div class="speaker"><b></b><i></i></div><p></p></article>'}
              <footer>
                ${credits || beats.length < 2 ? '' : '<progress aria-label="本幕进度"></progress>'}
                <button class="next">${credits ? '查看战报' : '继续'}</button>
              </footer>
            </div>
          </main>`;
        const $ = selector => root.querySelector(selector);
        const main = $('main'), article = $('article'), skip = $('.skip'), next = $('.next'), progress = $('progress');
        main.className = scene;
        const plate = stageArt(scene);
        if (plate) main.prepend(plate);
        if ($('header')) {
            $('h1 span').textContent = title;
            $('small').textContent = subtitle;
        }
        const light = credits ? null : placePeople($('.people'), scene, beats);
        const previous = document.activeElement;
        let index = 0, closed = false, shake, stopVoice;
        function stopLine() {
            shake?.cancel();
            stopVoice?.();
        }
        function finish() {
            if (closed) return;
            closed = true;
            stopLine();
            signal?.removeEventListener('abort', finish);
            window.removeEventListener('keydown', keys, true);
            host.remove();
            previous?.focus?.({ preventScroll: true });
            resolve();
        }
        function show() {
            stopLine();
            const beat = beats[index];
            host.dataset.cut = String(beat.cut ?? index);
            onBeat?.(beat, index);
            if (closed || credits) return;
            light(beat.name);
            $('article b').textContent = beat.name || '';
            $('article i').textContent = beat.direction || '';
            $('.speaker').hidden = !beat.name && !beat.direction;
            $('article p').textContent = beat.text;
            article.scrollTop = 0;
            if (progress) {
                progress.max = beats.length;
                progress.value = index + 1;
            }
            shake = accentLine(main, beat);
            stopVoice = beat.voiced && settings.soundEnabled ? playLocalMandarinLine(beat.text, settings.effectsVolume) : null;
        }
        function advance() {
            if (closed) return;
            if (++index >= beats.length) finish();
            else show();
        }
        function keys(e) {
            e.stopImmediatePropagation();
            if (e.key === 'Tab') {
                e.preventDefault();
                (skip && root.activeElement === next ? skip : next).focus({ preventScroll: true });
                return;
            }
            if (!['Enter', ' ', 'ArrowRight'].includes(e.key)) return;
            e.preventDefault();
            if (e.repeat) return;
            if (skip && root.activeElement === skip && e.key !== 'ArrowRight') finish();
            else advance();
        }
        if (skip) skip.onclick = finish;
        next.onclick = advance;
        main.addEventListener('click', e => {
            if (!e.target.closest('button') && !window.getSelection()?.toString()) advance();
        });
        signal?.addEventListener('abort', finish, { once: true });
        window.addEventListener('keydown', keys, true);
        document.body.append(host);
        show();
        next.focus({ preventScroll: true });
    });
}
