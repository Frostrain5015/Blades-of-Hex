import { canvas } from '../../../js/canvasRuntime.js';
import { boardPointToClient } from '../../../js/boardOverlay.js';
import { getBoardCamera } from '../../../js/boardCamera.js';
import { registerFxLayer } from '../../../js/fxRegistry.js';
import { IRIS_BLOOD_STORAGE_KEY } from './chronicle.js';

const tips = {
    select:'点选一支红旗部队，查看它的行动范围。点紫旗部队可查看敌情。',
    move:'点亮起的空格移动。隔沟直穿会耗尽剩余行动力。',
    attack:'点选标出的敌军发动攻击。近身交战时，对方也会反击。',
    capture:'把一支部队移上中旗，换下紫旗。',
    turn:'其他部队也能行动。部署妥当后，点「结束回合」。'
};

// 1 seen, 2 performed, 3 performed again unaided. Same-sortie repetition
// does not count as mastery, and skipping never affects stars or unlocks.
export function guideRecruits(state, field, api) {
    const storageKey = IRIS_BLOOD_STORAGE_KEY + '.lessons.01';
    let data = {};
    try {
        const saved = JSON.parse(localStorage.getItem(storageKey));
        if (saved && typeof saved === 'object') data = saved;
    } catch { /* Private windows may disable storage. */ }
    const prior = { ...data };
    const helped = new Set(), performed = new Set();
    const save = () => {
        try { localStorage.setItem(storageKey,JSON.stringify(data)); } catch {}
    };
    const lesson = document.createElement('div');
    lesson.className='drill-tip';
    lesson.hidden=true;
    lesson.innerHTML='<span role="status"></span><button type="button" aria-label="关闭操作提示">×</button>';
    const button = document.createElement('button');
    button.className='cmd-btn btn drill-help';
    button.type='button';
    button.textContent='操作提示';
    button.hidden=true;
    document.querySelector('#endTurnBtn').before(button);
    document.body.append(lesson);
    let anchor, last, disposed=false;
    const camera=getBoardCamera(state);
    function hide() {
        lesson.hidden=true;
        anchor=last=null;
    }
    function point() {
        if (!anchor || lesson.hidden) return;
        const { x,y,zoom=1,dx,dy } = camera?.view || {};
        if (last && last.x===x && last.y===y && last.zoom===zoom && last.dx===dx && last.dy===dy) return;
        last={x,y,zoom,dx,dy};
        const rect = canvas.getBoundingClientRect();
        const p = boardPointToClient(anchor,rect);
        const margin = Math.max(28,rect.width * zoom * .042);
        lesson.style.maxWidth = Math.max(0,rect.width - 12) + 'px';
        const width = lesson.offsetWidth, height = lesson.offsetHeight;
        const left = Math.min(rect.right-width-6, Math.max(rect.left+6,p.x-width/2));
        const top = p.y+height+margin < rect.bottom ? p.y+margin : p.y-margin-height;
        lesson.style.left = left + 'px';
        lesson.style.top = Math.min(rect.bottom-height-6,Math.max(rect.top+6,top)) + 'px';
    }
    const unbind = registerFxLayer('top', point);
    const resize = new ResizeObserver(() => { last=null;point(); });
    resize.observe(canvas);

    function show(key,tile) {
        if (!tile || disposed) return;
        helped.add(key);
        if (!data[key]) { data[key]=1;save(); }
        lesson.dataset.topic=key;
        lesson.querySelector('span').textContent = tips[key];
        lesson.hidden=false;
        anchor=tile;
        last=null;
        point();
    }
    function done(key) {
        if (field.cheated) return;
        performed.add(key);
        const independent = prior[key]>=2 && !helped.has(key);
        data[key]=Math.max(data[key] || 0, independent ? 3 : 2);
        if (lesson.dataset.topic===key) hide();
        save();
    }
    function suggest() {
        if (disposed || field.cheated) return;
        button.hidden=false;
        hide();
        if (data.hidden || state.currentCamp !== state.factions.crown) return;
        const unit = state.selectedUnit?.camp===state.factions.crown ? state.selectedUnit : null;
        const marcus = api.findUnit('marcus')?.tile;
        if (!unit && !(data.select>=2)) return show('select',marcus);
        if (unit?.canAct) {
            if (state.attackableTiles.length && !(data.attack>=2)) return show('attack',unit.tile);
            if (state.movableTiles.includes(field.flags.center) && field.center!=='crown' && !(data.capture>=2))
                return show('capture',field.flags.center);
            if (state.movableTiles.length && !(data.move>=2)) return show('move',unit.tile);
        }
        if (!(data.turn>=2) && (performed.has('attack') || !state.tiles.some(t => t.unit?.camp===state.factions.crown && t.unit.canAct)))
            show('turn',unit?.tile || marcus);
    }
    lesson.querySelector('button').onclick = () => { hide();data.hidden=true;save(); };
    button.onclick = () => {
        if (state.currentCamp !== state.factions.crown || state._campaignInputLock) return;
        data.hidden=false;
        save();
        const keys = Object.keys(tips);
        const previous = lesson.hidden ? -1 : keys.indexOf(lesson.dataset.topic);
        const key = keys[(previous+1)%keys.length];
        show(key,key==='capture' ? field.flags.center : state.selectedUnit?.tile || api.findUnit('marcus')?.tile);
    };
    return {
        done, suggest,
        hide() { hide();button.hidden=true; },
        dispose() {
            if (disposed) return;
            disposed=true;
            resize.disconnect();
            unbind();
            lesson.remove();
            button.remove();
        }
    };
}
