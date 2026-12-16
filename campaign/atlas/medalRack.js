import { medals } from './kingdom.js';
import { canTrialMedals, readIrisSortie, setIrisSortie } from '../content/irisBlood/medals.js';

export function insignia(a) {
    return `<svg class="insignia" viewBox="-60 -82 120 138" aria-hidden="true">
        <use x="-60" y="-82" width="120" height="138" href="#award-${a.id}"/></svg>`;
}

// The two positions belong to this briefing. Only validated medal IDs are
// handed to the battle; empty positions never become phantom awards.
export function bindMedalRack(panel, stageId, unlocked, onPermanentChange, { reviewOnly = false } = {}) {
    const trial = canTrialMedals(stageId);
    const available = medals.filter(a => trial || unlocked.includes(a.id));
    const byId = new Map(available.map(a => [a.id,a]));
    const {ids} = readIrisSortie(stageId);
    let slots = [ids[0] ?? null, ids[1] ?? null];
    const kit = panel.querySelector('.brief-kit');
    kit.innerHTML = `<div class="brief-kit-heading"><h3>勋章配置</h3><p class="medal-count" role="status"></p></div>
        <div class="medal-sockets" role="group" aria-label="出战勋章槽">
            <button type="button" data-slot="0"></button><button type="button" data-slot="1"></button>
        </div>
        <div class="prebattle-medals" role="group" aria-label="勋章匣">${available.map(a =>
            `<button type="button" draggable="true" class="prebattle-medal" data-wear="${a.id}" aria-label="${a.name}：${a.effect}">
                ${insignia(a)}<span>${a.name}</span>
            </button>`).join('')}</div>
        <p class="medal-readout"></p>`;
    const count = kit.querySelector('.medal-count');
    const readout = kit.querySelector('.medal-readout');
    const notice = panel.querySelector('.brief-notice');
    const sockets = [...kit.querySelectorAll('[data-slot]')];
    const tray = kit.querySelector('.prebattle-medals');
    const medalsInTray = [...tray.querySelectorAll('[data-wear]')];

    function describe(a) {
        readout.textContent = a ? a.name + ' · ' + a.effect :
            (available.length ? '将勋章拖入槽位，或点选佩戴。点击已佩戴的勋章即可卸下。' : '暂未获授勋章');
    }

    function refresh() {
        count.textContent = '已佩戴 ' + slots.filter(Boolean).length + ' / 2';
        sockets.forEach((socket, i) => {
            const a = byId.get(slots[i]);
            socket.draggable = !!a;
            socket.setAttribute('aria-label', `槽位 ${i+1}，` + (a ? `卸下${a.name}：${a.effect}` : '空，选择勋章'));
            socket.innerHTML = a
                ? `${insignia(a)}<span><b>${a.name}</b><small>${a.effect}</small></span><i aria-hidden="true">×</i>`
                : `<span class="socket-empty" aria-hidden="true">${i ? 'Ⅱ' : 'Ⅰ'}</span>拖入勋章`;
        });
        for (const btn of medalsInTray) btn.setAttribute('aria-pressed', String(slots.includes(+btn.dataset.wear)));
        notice.textContent = reviewOnly ? (trial ? '本地审阅版 · 可试戴全部勋章，不写入正式进度。' : '本地审阅版 · 不写入正式进度。') : !trial ? '' : slots.some(id => id && !unlocked.includes(id))
            ? '本局试戴未获授的勋章，不计入战役进度。' : '本关可试戴全部勋章。';
    }

    // A medal dragged between slots swaps with its destination. A new medal
    // dropped on an occupied slot replaces it; dropping back in the case removes it.
    function put(id, index) {
        if (!byId.has(id)) return;
        const next = [...slots], from = slots.indexOf(id);
        if (from >= 0) next[from] = index < 0 ? null : slots[index];
        if (index >= 0) next[index] = id;
        const saved = setIrisSortie(stageId, next.filter(Boolean));
        if (!saved) {
            count.textContent = '未保存，请允许浏览器使用会话存储。';
            return;
        }
        slots = next;
        if (!trial) onPermanentChange(saved);
        refresh();
        describe(byId.get(id));
    }

    kit.onclick = e => {
        const source = e.target.closest('[data-slot],[data-wear]');
        if (!source) return;
        if (source.hasAttribute('data-slot')) {
            const id = slots[+source.dataset.slot];
            if (id) put(id, -1);
            else medalsInTray.find(b => !slots.includes(+b.dataset.wear))?.focus();
            return;
        }
        const id = +source.dataset.wear;
        if (slots.includes(id)) put(id, -1);
        else if (slots.includes(null)) put(id, slots.indexOf(null));
        else count.textContent = '请先卸下一枚，或拖入槽位替换。';
    };
    for (const button of medalsInTray) {
        button.onfocus = button.onmouseenter = () => describe(byId.get(+button.dataset.wear));
    }

    let drag = null;
    function highlight(target) {
        if (!drag) return;
        const socket = target?.closest('[data-slot]');
        const dest = socket || (drag.fromSocket ? target?.closest('.prebattle-medals') : null);
        if (drag.dest !== dest) {
            drag.dest?.classList.remove('drop-ready');
            dest?.classList.add('drop-ready');
            drag.dest = dest;
        }
        return dest;
    }
    function finish(drop) {
        if (!drag) return;
        const {id, dest, ghost} = drag;
        drag = null;
        ghost?.remove();
        dest?.classList.remove('drop-ready');
        kit.classList.remove('dragging');
        if (drop && dest) put(id, dest === tray ? -1 : +dest.dataset.slot);
    }

    function begin(source) {
        const id = +source.dataset.wear || slots[+source.dataset.slot];
        if (!byId.has(id)) return;
        drag = {id, fromSocket:source.hasAttribute('data-slot')};
        kit.classList.add('dragging');
        describe(byId.get(id));
        return id;
    }

    kit.ondragstart = e => {
        const source = e.target.closest('[draggable=true]');
        if (!source || drag) return e.preventDefault();
        const id = begin(source);
        if (!id) return e.preventDefault();
        e.dataTransfer.setData('text/plain', String(id));
        e.dataTransfer.effectAllowed = 'move';
    };
    kit.ondragover = e => {
        if (highlight(e.target)) {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'move';
        }
    };
    kit.ondragleave = e => { if (!kit.contains(e.relatedTarget)) highlight(null); };
    kit.ondrop = e => {
        if (!drag) return;
        e.preventDefault();
        highlight(e.target);
        finish(true);
    };
    kit.ondragend = () => finish(false);

    // Touch browsers do not consistently support native HTML drag-and-drop.
    // Only the medal artwork is a drag handle; the rest of the brief can scroll.
    let touch;
    kit.onpointerdown = e => {
        if (e.pointerType !== 'touch' || !e.isPrimary || !e.target.closest('.insignia')) return;
        const source = e.target.closest('[draggable=true]');
        if (source) touch = {source, x:e.clientX, y:e.clientY, pointer:e.pointerId};
    };
    // A fast touch drag must not start a fling and consume the next tap.
    kit.addEventListener('touchmove', e => {
        if (touch && e.cancelable) e.preventDefault();
    }, {passive:false});
    kit.onpointermove = e => {
        if (touch?.pointer !== e.pointerId) return;
        if (!drag) {
            if (Math.hypot(e.clientX-touch.x, e.clientY-touch.y) < 7 || !begin(touch.source)) return;
            kit.setPointerCapture(e.pointerId);
            drag.ghost = touch.source.querySelector('.insignia').cloneNode(true);
            drag.ghost.classList.add('medal-ghost');
            kit.append(drag.ghost);
        }
        drag.ghost.style.transform = `translate(${e.clientX-28}px,${e.clientY-32}px)`;
        highlight(document.elementFromPoint(e.clientX, e.clientY));
    };
    kit.onpointerup = kit.onpointercancel = e => {
        if (touch?.pointer !== e.pointerId) return;
        touch = null;
        if (drag?.ghost) finish(e.type === 'pointerup');
    };
    refresh();
    describe();
}
