import { playLocalMandarinLine } from './localVoice.js';
import { stageArt } from './stageArt.js';
import { settings } from '../../../js/settingsRuntime.js';
import { animate, delay } from './sequence.js';
import { registerOpaqueTheatre } from './theatreCoverage.js';

const FADE_MS = 220;
const canFade = () => !settings.reducedMotion && !globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// A stalled stylesheet must not expose default HTML or strand the battle.
// Keep the dialogue readable and its Continue button usable even without art.
const BOARD_DIALOGUE_FALLBACK = `
    :host { position:fixed; inset:0; overflow:hidden; z-index:2147483645; color:#f8efdc }
    main { position:relative; height:100%; width:100% }
    .people,[hidden] { display:none !important }
    .dialogue { position:absolute; inset:auto 5% 4%; max-height:40%; overflow:auto;
        box-sizing:border-box; background:#11131eee; border:1px solid #bc9860;
        padding:1rem; font:1rem/1.5 serif }
    .dialogue p { margin:.35em 0 }
    footer { display:flex; gap:1rem; align-items:center; justify-content:flex-end }
`;

async function prepareBoardDialogue(host, root, signal) {
    const link = root.querySelector('link[rel="stylesheet"]');
    const portraits = [...root.querySelectorAll('.people img')];
    const decoded = new Set();
    let styled = false;
    const cssReady = new Promise(resolve => {
        link.addEventListener('load', () => { styled=true; resolve(); }, {once:true});
        link.addEventListener('error', resolve, {once:true});
    });
    const artReady = Promise.all(portraits.map(async actor => {
        try { await actor.decode(); decoded.add(actor); } catch {}
    }));
    // The board remains visible. Only the unstyled shadow tree is concealed,
    // out of document flow, until style and portraits can paint together.
    host.style.cssText = 'position:fixed;inset:0;overflow:hidden;visibility:hidden';
    host.inert = true;
    document.body.append(host);
    await Promise.race([Promise.all([cssReady,artReady]),delay(950,signal)]);
    if (signal?.aborted) return;
    if (!styled) {
        link.remove(); // A late response must not shift the layout mid-line.
        const style = document.createElement('style');
        style.textContent = BOARD_DIALOGUE_FALLBACK;
        root.prepend(style);
    }
    for (const actor of portraits) if (!decoded.has(actor)) actor.remove();
}

const portraits = {
    提图斯: '提图斯', 阿德里安: '阿德里安', 马库斯: '百夫长', 阿格利乌斯: '狂战士',
    卡托: '尚书', 瓦罗: '铁卫', 塞维鲁: '谋士', 近卫校官: 'NPC男', 塞维鲁的近卫骑兵长: 'NPC男'
};

// Board portraits occupy at most 31vh. Use dedicated 640px transparent
// derivatives when they cover the device pixels; illustrated scenes and
// large high-DPI strips still select the unchanged master image.
const boardPortraitFiles = new Set([
    '阿德里安','百夫长','狂战士','谋士','妮娅','尚书','铁卫','停滞者','提图斯','NPC男'
]);

function smallBoardPortraitFits(ensemble) {
    const width = Math.min(innerWidth * (ensemble ? .15 : .20), innerHeight * (ensemble ? .29 : .31));
    return width * (globalThis.devicePixelRatio || 1) <= 640;
}

// Block the speaking cast once per scene. No per-line insertion, movement,
// resizing or reordering: only the light on the speaker changes.
function placePeople(container, scene, beats) {
    const cast = new Map();
    for (const { name, portrait } of beats) {
        const file = portrait || portraits[name];
        if (name && file && !cast.has(name)) cast.set(name, file);
    }
    const enemy = ['塞维鲁', '塞维鲁的近卫骑兵长', '瓦罗'].find(name => cast.has(name));
    const ensemble = scene === 'battle' && cast.size > 2;
    if (ensemble && enemy) {
        const art = cast.get(enemy); cast.delete(enemy); cast.set(enemy, art);
    }
    if (ensemble) container.classList.add('battle-ensemble');
    const battleSlots = cast.size === 3 ? ['left','inner-left','right'] : ['left','inner-left','inner-right','right'];
    const actors = [];
    const late = new Set(beats.flatMap(beat => beat.enter || []));
    for (const [name, file] of cast) {
        const actor = document.createElement('img');
        actor.dataset.name = name;
        if (late.has(name)) actor.hidden = true;
        const path = './img/commander_tr/', filename = encodeURIComponent(file) + '.webp';
        // Deliberately choose a URL instead of letting srcset prefer a larger
        // cached master: decoding the full WebP again causes a visible hitch.
        const compact = scene === 'battle' && boardPortraitFiles.has(file) && smallBoardPortraitFits(ensemble);
        actor.src = path + (compact ? 'battle/' : '') + filename;
        actor.alt = name;
        actor.draggable = false;
        if (scene === 'battle') {
            const right = enemy ? name === enemy : actors.length > 0;
            actor.dataset.slot = ensemble ? battleSlots[actors.length] : right ? 'right' : 'left';
        } else if (cast.size === 1) {
            actor.dataset.slot = 'solo';
        } else if (name === '阿德里安') {
            actor.dataset.slot = 'lead';
        } else if (name === enemy || name === '近卫校官' || (scene === 'investiture' && name === '阿格利乌斯')) {
            actor.dataset.slot = 'right';
        } else {
            actor.dataset.slot = 'ally';
        }
        actors.push(actor);
        container.append(actor);
    }
    return ({name, departed = [], enter = []}) => {
        container.classList.toggle('speaking', cast.has(name));
        for (const actor of actors) {
            if (enter.includes(actor.dataset.name)) actor.hidden = false;
            if (departed.includes(actor.dataset.name)) {
                actor.classList.add('departed');
                actor.setAttribute('aria-hidden','true');
            }
            actor.classList.toggle('active', actor.dataset.name === name);
        }
    };
}

// The regent's measured challenge and Marcus's quiet question at the ceremony
// are rhetorical. Punctuation in narration or stage directions never shakes.
function accentLine(frame, beat) {
    if (beat.quiet || !beat.name || !/[！？!?]/u.test(beat.text || '') || [106, 308].includes(beat.cut)) return;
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

// A continuous sequence can keep the same curtain between full-screen scenes.
export function createTheatreCurtain(signal) {
    let mask;
    function cover() {
        if (mask) return;
        mask = document.createElement('div');
        mask.className = 'iris-theatre-curtain';
        mask.setAttribute('aria-hidden', 'true');
        // Inline so the first frame never waits on the scene stylesheet.
        mask.style.cssText = 'position:fixed;inset:0;z-index:2147483646;background:#000;opacity:0;touch-action:none';
        document.body.append(mask);
    }
    function uncover() {
        mask?.remove();
        mask = null;
    }
    async function fade(to) {
        const layer = mask;
        const from = Number(layer.style.opacity);
        if (from === to) return;
        if (!canFade()) { layer.style.opacity = String(to); return; }
        await animate(FADE_MS, elapsed => {
            const p = elapsed / FADE_MS;
            layer.style.opacity = String(from+(to-from)*p*p*(3-2*p));
        }, signal);
    }
    return { cover, uncover, fade };
}

/** A visual novel frame, or a low dialogue strip over the live battlefield. */
export function playTheatre({ title = '', subtitle = '', scene = 'neutral', beats = [], signal, onBeat, onSkip, allowSkip = true, autoAdvanceMs = 0, sharedCurtain, choices = [] } = {}) {
    if (signal?.aborted || !beats.length || typeof document === 'undefined') return Promise.resolve();
    return new Promise(resolve => {
        const host = document.createElement('div');
        const root = host.attachShadow({ mode: 'open' });
        const battle = scene === 'battle';
        const deciding = choices.length > 0;
        const skippable = allowSkip && !battle && !deciding;
        host.className = 'iris-theatre';
        host.dataset.scene = scene;
        if (sharedCurtain) host.style.cssText = 'position:fixed;inset:0;z-index:2147483645;background:#000';
        host.setAttribute('role', 'dialog');
        host.setAttribute('aria-modal', 'true');
        host.setAttribute('aria-label', title || '战场对白');
        root.innerHTML = `<link rel="stylesheet" href="${new URL('./theatre.css',import.meta.url).href}">
          <main>
            ${battle ? '' : '<header><h1><small></small><span></span></h1>' +
                (skippable ? '<button class="skip">跳过</button>' : '') + '</header>'}
            <div class="people"></div>
            <div class="dialogue">
              <article aria-live="polite" aria-atomic="true"><div class="speaker"><b></b><i></i></div><p></p></article>
              <footer>
                ${beats.length < 2 ? '' : '<progress aria-label="本幕进度"></progress>'}
                <button class="next"${autoAdvanceMs>0 ? ' hidden' : ''}>继续</button>
              </footer>
            </div>
          </main>`;
        const $ = selector => root.querySelector(selector);
        const main = $('main'), article = $('article'), skip = $('.skip'), next = $('.next'), progress = $('progress');
        const people = $('.people'), dialogue = $('.dialogue'), speaker = $('.speaker');
        const name = $('article b'), direction = $('article i'), line = $('article p');
        main.className = scene;
        if (!canFade()) main.dataset.quiet = '';
        const plate = stageArt(scene);
        if (plate) main.prepend(plate);
        if ($('header')) {
            $('h1 span').textContent = title;
            $('small').textContent = subtitle;
        }
        const light = placePeople(people, scene, beats);
        const previous = document.activeElement;
        let index = 0, closed = false, busy = false, holding = false, advanceOnRelease = false;
        let shake, stopVoice, choice, releaseCover;
        const {cover, uncover, fade} = sharedCurtain ?? createTheatreCurtain(signal);
        // A one-beat decision has no "next" or implicit default. Park focus
        // on the question so a player holding Enter cannot choose a route.
        const buttons = choices.map(({id, label, detail}) => {
            const button = document.createElement('button');
            button.dataset.route = id;
            const action = document.createElement('strong'), note = document.createElement('span');
            action.textContent = label;
            note.textContent = detail;
            button.append(action, note);
            button.onclick = () => {
                if (closed || busy || holding) return;
                choice = id;
                void closeScene();
            };
            return button;
        });
        if (deciding) {
            main.classList.add('decision');
            article.tabIndex = -1;
            $('footer').replaceChildren(...buttons);
        }
        const focusTarget = deciding ? article : next;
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
            releaseCover?.();
            host.remove();
            if (!sharedCurtain) uncover();
            previous?.focus?.({ preventScroll: true });
            resolve(signal?.aborted ? undefined : choice);
        }
        function show() {
            stopLine();
            const beat = beats[index];
            host.dataset.cut = String(beat.cut ?? index);
            main.classList.toggle('wide', !!beat.wide);
            people.setAttribute('aria-hidden',String(!!beat.wide));
            main.classList.toggle('silent-beat', !!beat.silent);
            dialogue.hidden = !!beat.silent;
            const staging = onBeat?.(beat, index);
            if (closed) return;
            // A directed board beat may briefly hold advance while its physical
            // cue resolves. Reading and focus remain in the same dialogue.
            if (staging?.then || beat.silent) {
                holding = true;
                next.setAttribute('aria-disabled','true');
                const release = () => {
                    if (closed) return;
                    const queued = advanceOnRelease;
                    advanceOnRelease = false;
                    holding = false;
                    next.removeAttribute('aria-disabled');
                    if (beat.silent || queued) {
                        advance();
                        if (!closed && !next.closest('[hidden]')) next.focus({preventScroll:true});
                    }
                };
                void Promise.resolve(staging).then(release, error => {
                    if (!closed) {
                        console.warn('[战役演出] 镜头提示未能完成', error);
                        release();
                    }
                });
            }
            light(beat);
            name.textContent = beat.name || '';
            direction.textContent = beat.direction || '';
            speaker.hidden = !beat.name && !beat.direction;
            line.textContent = beat.text || '';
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
            if (battle || (!sharedCurtain && !canFade())) { finish(); return; }
            busy = true;
            stopLine();
            cover();
            await fade(1);
            if (closed) return;
            // Leave the stage black until the next scene has mounted.
            if (sharedCurtain) { finish(); return; }
            host.remove();
            await fade(0);
            if (!closed) finish();
        }
        function skipScene() {
            if (closed || busy) return;
            onSkip?.();
            void closeScene();
        }
        function advance() {
            if (closed || busy || holding || deciding || autoAdvanceMs>0) return;
            if (++index >= beats.length) void closeScene();
            else show();
        }
        function requestAdvance() {
            if (closed || busy || deciding || autoAdvanceMs>0) return;
            if (holding) {
                // One input during a visible camera cue is enough. Never carry
                // clicks across silent action beats or through a route decision.
                if (!beats[index].silent) advanceOnRelease = true;
                return;
            }
            advance();
        }
        function keys(e) {
            e.stopImmediatePropagation();
            if (busy || main.classList.contains('silent-beat')) { e.preventDefault(); return; }
            if (deciding) {
                const position = buttons.indexOf(root.activeElement);
                if (['Tab','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)) {
                    e.preventDefault();
                    const backward = e.key === 'Tab' ? e.shiftKey : ['ArrowUp','ArrowLeft'].includes(e.key);
                    const from = position < 0 && backward ? 0 : position;
                    buttons[(from + (backward ? -1 : 1) + buttons.length) % buttons.length].focus();
                } else if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    if (!e.repeat) buttons[position]?.click();
                }
                return;
            }
            if (e.key === 'Tab') {
                e.preventDefault();
                (skip && root.activeElement === next ? skip : next).focus({ preventScroll: true });
                return;
            }
            if (!['Enter', ' ', 'ArrowRight'].includes(e.key)) return;
            e.preventDefault();
            if (e.repeat) return;
            if (skip && root.activeElement === skip && e.key !== 'ArrowRight') skipScene();
            else requestAdvance();
        }
        if (skip) skip.onclick = skipScene;
        next.onclick = requestAdvance;
        root.addEventListener('click', e => {
            const target = e.target;
            if (e.defaultPrevented || target.closest?.('button')) return;
            // Only selection of the current dialogue text should protect a
            // click. A selection on the board, in another overlay, or retained
            // while clicking blank scenery must not veto continuation.
            if (article.contains(target)) {
                const selection = root.getSelection?.() ?? document.getSelection();
                if (selection && !selection.isCollapsed
                    && article.contains(selection.anchorNode) && article.contains(selection.focusNode)) return;
            }
            requestAdvance();
        });
        signal?.addEventListener('abort', finish, { once: true });
        window.addEventListener('keydown', keys, true);
        function reveal() {
            show();
            if (!closed && !main.classList.contains('silent-beat')) focusTarget.focus({ preventScroll: true });
        }
        if (battle) {
            busy = true;
            void prepareBoardDialogue(host,root,signal).then(() => {
                if (closed) return;
                busy = false;
                host.removeAttribute('style');
                host.inert = false;
                reveal();
                if (!closed && autoAdvanceMs>0) void delay(autoAdvanceMs,signal).then(finish);
            });
        } else if (!plate && !sharedCurtain && !canFade()) {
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
                let styled = false;
                const cssReady = new Promise(done => {
                    link.addEventListener('load',()=>{styled=true;done();},{once:true});
                    link.addEventListener('error',done,{once:true});
                });
                document.body.append(host);
                const artReady = plate?.decode?.().catch(() => { plate.remove(); });
                await Promise.race([Promise.all([cssReady,artReady]),delay(sharedCurtain ? 750 : 450,signal)]);
                if (closed) return;
                // Fill the text before the first visible frame; focus/inputs
                // become active only after the black mask has cleared.
                show();
                if (closed) return;
                await fade(0);
                if (closed) return;
                uncover();
                if (plate && styled && !onBeat) releaseCover = registerOpaqueTheatre(host);
                busy = false;
                focusTarget.focus({ preventScroll: true });
            })();
        }
    });
}
