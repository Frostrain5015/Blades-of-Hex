import { playLocalMandarinLine } from './localVoice.js';
import { stageArt } from './stageArt.js';
import { settings } from '../../../js/settingsRuntime.js';
import { animate, delay } from './sequence.js';

const FADE_MS = 220;
const canFade = () => !settings.reducedMotion && !globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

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
    const ensemble = scene === 'battle' && !enemy && cast.size > 2;
    if (ensemble) container.classList.add('battle-ensemble');
    const battleSlots = cast.size === 3 ? ['left','inner-left','right'] : ['left','inner-left','inner-right','right'];
    const actors = [];
    for (const [name, file] of cast) {
        const actor = document.createElement('img');
        actor.dataset.name = name;
        actor.src = './img/commander_tr/' + encodeURIComponent(file) + '.webp';
        actor.alt = name;
        actor.draggable = false;
        if (scene === 'battle') {
            const right = enemy ? name === enemy : actors.length > 0;
            actor.dataset.slot = ensemble ? battleSlots[actors.length] : right ? 'right' : 'left';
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
export function playTheatre({ title = '', subtitle = '', scene = 'neutral', beats = [], signal, onBeat, allowSkip = true, autoAdvanceMs = 0 } = {}) {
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
                <button class="next"${autoAdvanceMs>0 ? ' hidden' : ''}>${credits ? '查看战报' : '继续'}</button>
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
        let index = 0, closed = false, busy = false, shake, stopVoice, curtain;
        function cover() {
            curtain = document.createElement('div');
            curtain.className = 'iris-theatre-curtain';
            curtain.setAttribute('aria-hidden','true');
            // Inline so the first darkening frame never waits on the scene stylesheet.
            curtain.style.cssText = 'position:fixed;inset:0;z-index:2147483646;background:#000;opacity:0;touch-action:none';
            document.body.append(curtain);
        }
        function uncover() {
            curtain?.remove();
            curtain = null;
        }
        async function fade(to) {
            const mask = curtain;
            const from = Number(mask.style.opacity);
            await animate(FADE_MS, elapsed => {
                const p = elapsed / FADE_MS;
                mask.style.opacity = String(from+(to-from)*p*p*(3-2*p));
            }, signal);
        }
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
            uncover();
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
        async function closeScene() {
            if (closed || busy) return;
            if (battle || !canFade()) { finish(); return; }
            busy = true;
            stopLine();
            cover();
            await fade(1);
            if (closed) return;
            host.remove();
            await fade(0);
            if (!closed) finish();
        }
        function advance() {
            if (closed || busy || autoAdvanceMs>0) return;
            if (++index >= beats.length) void closeScene();
            else show();
        }
        function keys(e) {
            e.stopImmediatePropagation();
            if (busy) { e.preventDefault(); return; }
            if (e.key === 'Tab') {
                e.preventDefault();
                (skip && root.activeElement === next ? skip : next).focus({ preventScroll: true });
                return;
            }
            if (!['Enter', ' ', 'ArrowRight'].includes(e.key)) return;
            e.preventDefault();
            if (e.repeat) return;
            if (skip && root.activeElement === skip && e.key !== 'ArrowRight') void closeScene();
            else advance();
        }
        if (skip) skip.onclick = closeScene;
        next.onclick = advance;
        main.addEventListener('click', e => {
            if (!e.target.closest('button') && !window.getSelection()?.toString()) advance();
        });
        signal?.addEventListener('abort', finish, { once: true });
        window.addEventListener('keydown', keys, true);
        function reveal() {
            show();
            if (!closed) next.focus({ preventScroll: true });
        }
        if (battle || !canFade()) {
            document.body.append(host);
            reveal();
            if (autoAdvanceMs>0) void delay(autoAdvanceMs,signal).then(finish);
        } else {
            busy = true;
            cover();
            void (async () => {
                await fade(1);
                if (closed) return;
                const link = $('link[rel="stylesheet"]');
                const cssReady = new Promise(done => {
                    link.addEventListener('load',done,{once:true});
                    link.addEventListener('error',done,{once:true});
                });
                document.body.append(host);
                await Promise.race([cssReady,delay(450,signal)]);
                if (closed) return;
                // Fill the text before the first visible frame; focus/inputs
                // become active only after the black mask has cleared.
                show();
                if (closed) return;
                await fade(0);
                if (closed) return;
                uncover();
                busy = false;
                next.focus({ preventScroll: true });
            })();
        }
    });
}
