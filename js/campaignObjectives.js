import { currentMainObjective } from '../campaign/runtime/objectiveHighlights.js';
import { createObjectiveProgress } from '../campaign/runtime/objectiveProgress.js';

const NOTICE_MS = 5000;
const statusText = { active: '进行中', completed: '已完成', failed: '已失败' };
const glyphs = {
    active: ['M12 3 21 12 12 21 3 12Z', 'M12 9v6M9 12h6'],
    completed: ['M4 12.5 10 18 20 6'],
    failed: ['M5 5 19 19', 'M19 5 5 19']
};

function element(tag, className, text) {
    const node = document.createElement(tag);
    node.className = className;
    if (text != null) node.textContent = text;
    return node;
}

function glyph(status) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    for (const line of glyphs[status]) {
        const path = document.createElementNS(ns, 'path');
        path.setAttribute('d', line);
        path.setAttribute('pathLength', '1');
        svg.append(path);
    }
    return svg;
}

function renderMetrics(metrics) {
    const list = element('div', 'mission-metrics');
    for (const { label, value, ratio, time } of metrics) {
        const metric = element('span', 'mission-metric');
        metric.append(element('span', '', label), element('b', '', value));
        if (!time) {
            const bar = element('i', 'mission-meter');
            bar.style.setProperty('--fill', ratio * 100 + '%');
            metric.append(bar);
        }
        list.append(metric);
    }
    return list;
}

function taskRow({ id, task, status, metrics, reward }) {
    const row = element('li', 'mission-entry');
    row.dataset.objective = id;
    row.dataset.status = status;
    const symbol = element('span', 'mission-symbol');
    symbol.append(glyph(status));
    const copy = element('div', 'mission-entry-copy');
    const line = element('div', 'mission-entry-line');
    const name = element('h4', '', task.title || task.detail || id);
    line.append(name, element('span', 'mission-state', statusText[status]));
    copy.append(line);
    if (reward) copy.append(element('span', 'mission-reward', reward));
    if (task.detail && task.detail !== name.textContent) copy.append(element('p', '', task.detail));
    if (metrics.length) copy.append(renderMetrics(metrics));
    row.append(symbol, copy);
    return row;
}

function taskGroup(tasks, main) {
    const group = element('section', 'mission-group');
    group.dataset.kind = main ? 'main' : 'secondary';
    const header = element('div', 'mission-group-head');
    const done = tasks.filter(entry => entry.status === 'completed').length;
    header.append(element('h3', '', main ? '主要任务目标' : '次要任务目标'),
        element('span', 'mission-group-rule'), element('span', 'mission-count', done + ' / ' + tasks.length));
    const list = element('ul', 'mission-list');
    list.append(...tasks.map(taskRow));
    group.append(header, list);
    return group;
}

export function createCampaignObjectives(state) {
    const byId = id => document.getElementById(id);
    const pill = byId('campaignObjectiveHud');
    const overline = pill.querySelector('.mission-overline');
    const seal = pill.querySelector('.mission-seal');
    const flag = seal.querySelector('.mission-flag');
    const panel = byId('campaignObjectivePanel');
    const groups = byId('missionGroups');
    const tasksTab = byId('missionTasksTab');
    const brief = byId('campaignMissionBrief');
    const toggle = byId('missionBriefToggle');
    const opening = byId('missionOpening');
    const next = byId('missionContinue');
    const closeButton = byId('missionClose');
    const locked = [];
    let begin = null;
    const summary = byId('campaignObjectiveTitle');
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const history = new Map();
    const rewards = new Map();
    const changes = new Map();
    const notices = [];
    let scenario, metricsFor, timer, motion, pending, finished;

    function updateText(node, text) {
        if (node.textContent === text) return;
        node.textContent = text;
        if (!reduced.matches && !panel.open) node.animate([
            { opacity: 0, transform: 'translateY(3px)' },
            { opacity: 1, transform: 'none' }
        ], { duration: 240, easing: 'ease-out' });
    }

    function renderPill() {
        if (timer != null) return;
        const notice = !panel.open && notices.shift();
        const id = notice ? notice[0] : currentMainObjective(scenario, state.objectiveStates) ||
            Object.keys(scenario.objectives).find(key => state.objectiveStates[key] === 'active');
        pill.hidden = !notice && (finished || (!id && !history.size));
        pill.classList.toggle('show', !pill.hidden);
        if (pill.hidden) return;
        const task = scenario.objectives[id];
        updateText(summary, task?.title || task?.detail || id || '查看任务记录');
        seal.querySelector('.mission-mark')?.remove();
        if (!notice) {
            delete pill.dataset.notice;
            updateText(overline, '任务目标');
            return;
        }
        const status = notice[1];
        if (status === 'active') {
            const secondary = task.main === false;
            pill.dataset.notice = secondary ? 'secondary' : 'primary';
            updateText(overline, secondary ? '新的次要任务目标' : '新的主要任务目标');
            if (!reduced.matches) flag.animate([
                { transform: 'rotate(0)' }, { transform: 'rotate(-12deg)' }, { transform: 'rotate(0)' }
            ], { duration: 480, easing: 'ease-in-out' });
        } else {
            pill.dataset.notice = status;
            updateText(overline, '任务目标' + statusText[status]);
            const mark = glyph(status);
            mark.classList.add('mission-mark');
            seal.append(mark);
        }
        timer = setTimeout(() => {
            timer = null;
            renderPill();
        }, NOTICE_MS);
    }

    function showBrief(visible) {
        groups.hidden = visible;
        brief.hidden = !visible;
        if (begin) byId('missionStep').textContent = toggle.hidden ? '' : visible ? '1 / 2' : '2 / 2';
        for (const tab of [tasksTab, toggle]) {
            const selected = (tab === toggle) === visible;
            tab.setAttribute('aria-selected', String(selected));
            tab.tabIndex = selected ? 0 : -1;
        }
    }

    function renderPanel() {
        const entries = [];
        for (const [id, task] of Object.entries(scenario.objectives)) {
            const status = state.objectiveStates[id];
            if (status === 'active') entries.push({ id, task, status, metrics: metricsFor(id) });
            else if (history.has(id)) entries.push(history.get(id));
        }
        const main = entries.filter(entry => entry.task.main !== false);
        const secondary = entries.filter(entry => entry.task.main === false);
        for (const entry of secondary) entry.reward = rewards.get(entry.id);
        const sections = [];
        if (main.length) sections.push(taskGroup(main, true));
        if (secondary.length) sections.push(taskGroup(secondary, false));
        groups.replaceChildren(...sections);
    }

    function render() {
        if (panel.open) renderPanel();
        // 同一步先报完成或失败，再报新目标。后续操作只追加，不打断正在显示的通知。
        if (changes.size) {
            notices.push(...[...changes].sort((a, b) => Number(a[1] === 'active') - Number(b[1] === 'active')));
            changes.clear();
        }
        renderPill();
    }

    function refresh() {
        if (!scenario || pending || finished) return;
        const token = pending = {};
        queueMicrotask(() => {
            if (pending !== token) return;
            pending = null;
            render();
        });
    }

    function change(id, status, previous) {
        const task = scenario?.objectives[id];
        if (!task || status === previous || finished) return;
        if (status === 'active') history.delete(id);
        if (status === 'completed' || status === 'failed') {
            // 结算时固定数值。之后部队离开或据点易手不会改写已完成的记录。
            const metrics = metricsFor(id).filter(metric => !metric.time);
            history.set(id, { id, task, status, metrics });
        }
        if (status === 'hidden') {
            changes.delete(id);
            for (let i = notices.length - 1; i >= 0; i--) {
                if (notices[i][0] === id) notices.splice(i, 1);
            }
        } else if (statusText[status] && task.silentNotice !== true) changes.set(id, status);
        refresh();
    }

    function animatePanel(opening) {
        // 展开途中按 Esc，沿当前圆弧直接收回。
        if (!opening && !reduced.matches && motion?.playState === 'running') {
            motion.reverse();
            return motion;
        }
        motion?.cancel();
        if (reduced.matches) return null;
        // 面板打开后通知层仅隐藏可见性，徽章仍保留实际位置和当前状态色。
        const start = seal.getBoundingClientRect();
        if (!start.width) return null;
        const board = panel.getBoundingClientRect();
        const x = start.left + start.width / 2 - board.left;
        const y = start.top + start.height / 2 - board.top;
        const origin = `${x}px ${y}px`;
        const radius = Math.hypot(Math.max(x, board.width - x), Math.max(y, board.height - y));
        panel.style.setProperty('--mission-origin', origin);
        panel.style.setProperty('--mission-rim', getComputedStyle(seal).borderTopColor);
        // 同一个动画驱动裁切和描边，最后让整道圆环越过最远的棋盘角。
        const circle = r => ({ clipPath: `circle(${r}px at ${origin})`, '--mission-radius': r + 'px' });
        const frames = [
            { ...circle(start.width / 2), backdropFilter: 'none' },
            { offset: opening ? .85 : .15, backdropFilter: 'none' },
            { ...circle(Math.ceil(radius) + 10), backdropFilter: getComputedStyle(panel).backdropFilter }
        ];
        motion = panel.animate(opening ? frames : frames.reverse(), {
            duration: opening ? 500 : 320,
            easing: opening ? 'cubic-bezier(.32,.12,.24,1)' : 'cubic-bezier(.65,0,.68,.88)'
        });
        return motion;
    }

    function endOpening() {
        begin = null;
        opening.hidden = true;
        closeButton.hidden = false;
        toggle.textContent = '关卡简报';
        for (const node of locked) node.inert = false;
        locked.length = 0;
    }

    function close(immediate = false) {
        if (!panel.open) return;
        if (!immediate && panel.classList.contains('is-closing')) return;
        const done = () => {
            panel.close();
            panel.classList.remove('is-closing');
            pill.setAttribute('aria-expanded', 'false');
            if (begin) {
                const ready = begin;
                endOpening();
                ready();
                refresh();
            }
            renderPill();
        };
        if (immediate) {
            motion?.cancel();
            return done();
        }
        panel.classList.add('is-closing');
        const effect = animatePanel(false);
        if (effect) effect.onfinish = done;
        else done();
    }

    function openPanel() {
        if (!scenario || finished || panel.open) return;
        clearTimeout(timer);
        timer = null;
        showBrief(!!begin && !toggle.hidden);
        renderPanel();
        pill.setAttribute('aria-expanded', 'true');
        panel.show();
        groups.scrollTop = brief.scrollTop = 0;
        if (begin) next.focus();
        else animatePanel(true);
    }
    pill.addEventListener('click', openPanel);
    next.addEventListener('click', () => {
        if (!begin || panel.classList.contains('is-closing')) return;
        if (!brief.hidden) {
            showBrief(false);
            if (!reduced.matches) groups.animate([
                { opacity: 0, transform: 'translateX(24px)' },
                { opacity: 1, transform: 'none' }
            ], { duration: 240, easing: 'ease-out' });
        } else close();
    });
    closeButton.addEventListener('click', () => close());
    tasksTab.addEventListener('click', () => showBrief(false));
    toggle.addEventListener('click', () => showBrief(true));
    panel.querySelector('.mission-tabs').addEventListener('keydown', event => {
        if (toggle.hidden || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        const openBrief = event.key === 'End' || (event.key !== 'Home' && brief.hidden);
        showBrief(openBrief);
        (openBrief ? toggle : tasksTab).focus();
    });
    document.addEventListener('pointerdown', event => {
        if (!begin && panel.open && !panel.contains(event.target)) close(true);
    });
    document.addEventListener('keydown', event => {
        if (begin && !panel.contains(event.target)) event.stopPropagation();
    }, true);
    // 面板内的回车和 Esc 不得传给战场快捷键。
    panel.addEventListener('keydown', event => {
        event.stopPropagation();
        if (event.key === 'Escape') {
            event.preventDefault();
            if (!begin) close();
        }
    });
    pill.addEventListener('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ') event.stopPropagation();
    });

    function stop() {
        pending = null;
        finished = true;
        endOpening();
        close(true);
        clearTimeout(timer);
        timer = null;
        delete pill.dataset.notice;
        seal.querySelector('.mission-mark')?.remove();
        changes.clear();
        notices.length = 0;
        history.clear();
        rewards.clear();
        pill.hidden = true;
        pill.classList.remove('show', 'is-result');
        groups.replaceChildren();
        scenario = metricsFor = null;
    }

    function start(nextScenario, flow, onContinue) {
        stop();
        scenario = nextScenario;
        finished = false;
        // 开局确定整关的文字区宽度，切换目标时不挤动徽章和箭头。
        const lengths = Object.values(scenario.objectives).map(task => (task.title || task.detail || '').length);
        pill.style.setProperty('--mission-chars', Math.min(15, Math.max(10, ...lengths)));
        metricsFor = createObjectiveProgress(scenario._config || scenario, state, flow?.remainingTurns);
        for (const rule of (scenario._config || scenario).result?.starRules || []) {
            const conditions = rule.when || [];
            if (!conditions.every(c => c.kind === 'objectiveStatusIs' && c.status === 'completed')) continue;
            for (const c of conditions) {
                rewards.set(c.objective, conditions.length === 1 ? '★ +1' : '★ ' + conditions.length + ' 项全部完成 +1');
            }
        }
        const briefing = scenario.intro?.briefing;
        brief.replaceChildren();
        if (briefing) {
            for (const line of [...(briefing.story || '').split(/\r?\n\s*\r?\n/), briefing.mission, briefing.caution]) {
                if (line) brief.append(element('p', '', line));
            }
        }
        toggle.hidden = !brief.childElementCount;
        byId('missionScenario').textContent = [scenario.displayId, scenario.title].filter(Boolean).join('　');
        for (const id of Object.keys(scenario.objectives)) {
            const status = state.objectiveStates[id];
            if (status && status !== 'hidden') change(id, status, 'hidden');
        }
        // The independent atlas already presents the briefing and loadout.
        // Keep the mission HUD and its tabs, but do not interrupt the theatre.
        if (state.campaignId === 'iris-blood') {
            refresh();
            onContinue?.();
            return;
        }
        if (onContinue) {
            begin = onContinue;
            opening.hidden = false;
            closeButton.hidden = true;
            toggle.textContent = '战前简报';
            // 开场期间仅面板可操作，关卡计时、对白和 AI 在收起后启动。
            for (let node = panel; node && node.id !== 'gameWrapper'; node = node.parentElement) {
                for (const sibling of node.parentElement.children) {
                    if (sibling === node || sibling.inert) continue;
                    sibling.inert = true;
                    locked.push(sibling);
                }
            }
            openPanel();
        }
        refresh();
    }

    function finish() {
        endOpening();
        pending = null;
        finished = true;
        clearTimeout(timer);
        timer = null;
        changes.clear();
        notices.length = 0;
        close(true);
        delete pill.dataset.notice;
        seal.querySelector('.mission-mark')?.remove();
        pill.hidden = true;
        pill.classList.remove('show');
        pill.classList.add('is-result');
    }

    // The victory shot takes precedence over the normal five-second notice
    // queue. Recreate the native glyph so its stroke actually draws now.
    function showFinalCompletion() {
        if (!scenario) return;
        const last = [...history.values()].reverse().find(({ task, status }) =>
            task.main !== false && status === 'completed');
        finish();
        if (!last) return;
        notices.push([last.id, 'completed']);
        renderPill();
    }

    return { start, stop, finish, showFinalCompletion, change, refresh };
}
