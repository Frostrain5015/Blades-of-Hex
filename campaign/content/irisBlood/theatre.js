import { playLocalMandarinLine } from './localVoice.js';
import { stageArt } from './stageArt.js';
import { settings } from '../../../js/settingsRuntime.js';
import { playSound } from '../../../js/audio.js';

const portraits = {
    阿德里安: '阿德里安', 马库斯: '百夫长', 阿格利乌斯: '狂战士',
    卡托: '尚书', 塞维鲁: '谋士', 近卫校官: 'NPC男', 塞维鲁的近卫骑兵长: 'NPC男'
};
const principals = ['阿德里安','马库斯','阿格利乌斯','卡托'];
const sides = {
    palace: [...principals, '塞维鲁'], throne: [...principals, '塞维鲁'],
    dawn: [...principals,'近卫校官'], investiture: ['阿德里安','马库斯','阿格利乌斯','卡托'], tomb: ['马库斯']
};

// An original bell, muted fanfare and low wind bed, routed through the
// existing effects-volume preference. Never leave oscillators between scenes.
let score;
export function theatreCue(cue) {
    if (!settings.soundEnabled || !settings.effectsVolume || typeof window === 'undefined') return;
    if (['crash','banners','sparks'].includes(cue)) playSound('crit');
    if (!['fade','wind','cheers','horn','door','medals','sword','stairs'].includes(cue) || !window.AudioContext) return;
    const ac = score ||= new window.AudioContext();
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    const tone = (hz, delay, seconds, gain, wave = 'sine') => {
        const osc = ac.createOscillator(), env = ac.createGain(), start = ac.currentTime + delay;
        osc.type = wave; osc.frequency.value = hz;
        env.gain.setValueAtTime(0.0001, start);
        env.gain.exponentialRampToValueAtTime(gain * settings.effectsVolume, start + .027);
        env.gain.exponentialRampToValueAtTime(.0001, start + seconds);
        osc.connect(env); env.connect(ac.destination); osc.start(start); osc.stop(start + seconds);
    };
    if (cue === 'fade') [131,263,355,529,788].forEach((hz,i) => tone(hz,0,4,.28 / (i+1)));
    if (cue === 'cheers' || cue === 'horn') [196,294,392,493].forEach((hz,i) => tone(hz,.2*i,1.2,.15,'triangle'));
    if (cue === 'medals' || cue === 'sword') [1251,1892,2440].forEach((hz,i) => tone(hz,i*.055,.64,.055));
    if (cue === 'door' || cue === 'stairs') [0,.38,.8].forEach(t => tone(74,t,.4,.29,'triangle'));
    if (cue === 'wind') {
        const buffer = ac.createBuffer(1,ac.sampleRate*5,ac.sampleRate), data = buffer.getChannelData(0);
        const source = ac.createBufferSource(), gain = ac.createGain();
        for (let i=1;i<data.length;i++) data[i] = data[i-1]*.983 + (Math.random()-.5)*.021;
        gain.gain.value = settings.effectsVolume*.68;
        gain.gain.linearRampToValueAtTime(0,ac.currentTime + 5);
        source.buffer = buffer; source.connect(gain); gain.connect(ac.destination); source.start();
    }
}

function placePeople(root, scene, beat) {
    const people = root.querySelector('.people');
    const names = sides[scene] || (beat.name ? [beat.name] : []);
    if (!sides[scene]) people.replaceChildren();
    for (const [i,name] of names.entries()) {
        let img = [...people.children].find(person => person.dataset.name === name);
        const active = name === beat.name;
        const right = ['塞维鲁','近卫校官'].includes(name) || (scene === 'investiture' && i >= 2);
        if (!img) {
            const file = (active && beat.portrait) || portraits[name];
            if (!file) continue;
            img = document.createElement('img'); img.dataset.name = name;
            img.src = './img/commander_tr/' + encodeURIComponent(file) + '.webp';
            img.alt = name; img.draggable = false;
            people.append(img);
        }
        const offset = right ? 61 + i%2*9 : 9 - i*9;
        img.style.left = (active ? (right ? 58 : 6) : offset) + '%';
        img.style.opacity = active ? '1' : beat.name && !right ? '.26' : String(.9 - i*.085);
        img.style.zIndex = active ? '5' : String(4-i);
        img.style.height = (active ? 81 : (right ? 73 : 70 - i*5)) + '%';
        img.classList.toggle('active',active);
    }
    const actor = people.querySelector('.active') || people.querySelector('[data-name="阿德里安"]');
    if (actor && ['advance','bow','lean','kneel','hesitate','turn','salute','retreat','walk'].includes(beat.cue)) {
        const move = ['bow','lean','kneel','salute'].includes(beat.cue) ? 'translateY(8%) rotate(5deg)'
            : beat.cue === 'retreat' ? 'translate(9%, 5%) scale(.8)' : 'translateX(6%)';
        actor.animate([{transform:'none'},{transform:move}],{duration:900,fill:'forwards'}).finished.then(()=>{},()=>{});
    }
}

/** Full-scene theatre; battle mode leaves the board and focus rings visible. */
export function playTheatre({title='',subtitle='',scene='neutral',beats=[],signal,onBeat,allowSkip=true} = {}) {
    if (signal?.aborted || !beats.length || typeof document === 'undefined') return Promise.resolve();
    return new Promise(resolve => {
        const host = document.createElement('div'), root = host.attachShadow({ mode:'open' });
        host.className = 'iris-theatre'; host.dataset.scene = scene;
        host.setAttribute('role','dialog'); host.setAttribute('aria-modal','true');
        host.setAttribute('aria-label',title || '战场对白');
        const battle = scene === 'battle', credits = scene === 'credits';
        root.innerHTML = `<link rel="stylesheet" href="${new URL('./theatre.css',import.meta.url).href}">
          <main class="${scene}">${battle || credits ? '' : stageArt(scene)}
          ${battle || credits ? '' : '<header><h1><span></span><small></small></h1><button class="log">回顾</button><button class="skip">跳过本幕</button></header><div class="people"></div>'}
          ${credits ? '<section><b>染血的鸢尾花</b><p>王冠之重</p><p>Blades of Hex<br>游戏制作　Frostrain5015</p><p>—— 全剧终 ——</p></section>'
              : '<article aria-live="polite"><b></b><i></i><p></p></article>'}
          <footer><progress></progress><button class="next">继续　›</button></footer>
          <aside hidden><button>返回</button><div></div></aside></main>`;
        const $ = sel => root.querySelector(sel);
        const main = $('main'), log = $('aside'), next = $('.next');
        if ($('h1')) {
            $('h1 span').textContent = title; $('small').textContent = subtitle;
            $('.skip').hidden = !allowSkip; $('.skip').onclick = finish;
            $('.log').onclick = () => { log.hidden = false; log.scrollTop = log.scrollHeight; $('aside button').focus(); };
        }
        const previous = document.activeElement;
        document.body.append(host);
        let index = 0, closed = false, timer = null, stopVoice = null;
        function finish() {
            if (closed) return;
            closed = true; clearTimeout(timer); stopVoice?.();
            signal?.removeEventListener('abort',finish);
            window.removeEventListener('keydown',keys,true);
            host.remove(); previous?.focus?.({preventScroll:true}); resolve();
        }
        function show() {
            const beat = beats[index];
            stopVoice?.();
            stopVoice = beat.voiced && settings.soundEnabled ? playLocalMandarinLine(beat.text, settings.effectsVolume) : null;
            host.dataset.cut = String(beat.cut ?? index);
            main.dataset.cue = beat.cue || '';
            onBeat?.(beat,index);
            if (beat.cue) {
                main.classList.add(beat.cue);
                theatreCue(beat.cue);
            }
            if (!battle && !credits) placePeople(root,scene,beat);
            if (!credits) {
                $('article b').textContent = beat.name || '';
                $('article i').textContent = beat.direction || '';
                $('article p').textContent = beat.text;
                $('article p').classList.toggle('narrator',!beat.name);
                $('article').scrollTop = 0;
                const line = document.createElement('p');
                line.textContent = [beat.name,beat.direction,beat.text].filter(Boolean).join('　');
                $('aside div').append(line);
            }
            $('progress').max = beats.length; $('progress').value = index+1;
            next.textContent = credits ? '查看战报　›' : '继续　›';
            next.disabled = !!beat.hold;
            if (beat.hold) timer = setTimeout(() => {
                next.disabled = false;
                if (['empty','fade'].includes(beat.cue)) advance();
            },beat.hold);
        }
        function advance() {
            if (closed || next.disabled || !log.hidden) return;
            if (++index >= beats.length) finish(); else show();
        }
        function keys(e) {
            e.stopImmediatePropagation();
            if (e.key === 'Tab') return;
            if (e.key === 'Escape' && !log.hidden) { log.hidden = true; next.focus(); return; }
            if (!['Enter',' ','ArrowRight'].includes(e.key)) return;
            e.preventDefault();
            if (e.repeat) return;
            if (root.activeElement?.tagName === 'BUTTON' && e.key !== 'ArrowRight') root.activeElement.click();
            else advance();
        }
        $('aside button').onclick = () => { log.hidden = true; next.focus(); };
        next.onclick = advance;
        main.addEventListener('click', e => {
            if (!e.target.closest('button,aside') && !window.getSelection()?.toString()) advance();
        });
        signal?.addEventListener('abort',finish,{once:true});
        window.addEventListener('keydown',keys,true);
        show(); next.focus({preventScroll:true});
    });
}
