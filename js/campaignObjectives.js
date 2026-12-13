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
    const toast = byId('objectiveToast');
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
    toast.style.setProperty('--notice-time', NOTICE_MS + 'ms');
    const history = new Map();
    const rewards = new Map();
    const changes = new Map();
    let scenario, metricsFor, timer, motion, pending, finished;

    function resetNotice() {
        clearTimeout(timer);
        toast.classList.remove('show');
        toast.setAttribute('aria-hidden', 'true');
        changes.clear();
    }

    function showChanges() {
        if (panel.open || !changes.size) return;
        // 一次行动常会同时完成旧任务和开启下一阶段，按类型合并，不用互相覆盖的计时器。
        const batches = new Map();
        for (const [id, status] of changes) {
            const task = scenario.objectives[id];
            const message = status === 'active' ? (task.main === false ? '新的次要任务目标' : '新的主要任务目标')
                : '任务目标' + statusText[status];
            if (!batches.has(message)) batches.set(message, { status, titles: [] });
            batches.get(message).titles.push(task.title || task.detail || id);
        }
        changes.clear();
        const rows = [];
        for (const [message, { status, titles }] of batches) {
            const line = element('span', 'mission-change');
            line.dataset.status = status;
            line.append(glyph(status), element('strong', '', message), element('span', '', titles.join('、')));
            rows.push(line);
        }
        rows.sort((a, b) => Number(a.dataset.status === 'active') - Number(b.dataset.status === 'active'));
        toast.classList.toggle('is-single', rows.length === 1);
        toast.replaceChildren(...rows, element('i', 'mission-lifetime'));
        toast.setAttribute('aria-hidden', 'false');
        toast.classList.add('show');
        clearTimeout(timer);
        timer = setTimeout(() => {
            resetNotice();
            if (finished) pill.hidden = true;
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
        const { objectives } = scenario;
        const id = currentMainObjective(scenario, state.objectiveStates) ||
            Object.keys(objectives).find(key => state.objectiveStates[key] === 'active');
        pill.hidden = !id && !history.size;
        pill.classList.toggle('show', !pill.hidden);
        const task = objectives[id];
        const title = task?.title || task?.detail || '查看任务记录';
        if (summary.textContent !== title) summary.textContent = title;
        if (panel.open) renderPanel();
        showChanges();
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
        if (status === 'hidden') changes.delete(id);
        else if (!panel.open && statusText[status]) changes.set(id, status);
        refresh();
    }

    function animatePanel(opening, start = pill.getBoundingClientRect()) {
        motion?.cancel();
        if (reduced.matches) return null;
        const end = panel.getBoundingClientRect();
        // 从实际胶囊边缘展开遮罩。只裁切背景，正文始终按棋盘宽度排版。
        const inset = [start.top - end.top, end.right - start.right, end.bottom - start.bottom, start.left - end.left]
            .map(value => Math.max(0, value) + 'px').join(' ');
        const frames = [
            { clipPath: 'inset(' + inset + ' round 28px 0 0 28px)' },
            { clipPath: 'inset(0px 0px 0px 0px round 0px)' }
        ];
        motion = panel.animate(opening ? frames : frames.reverse(), {
            duration: opening ? 410 : 270,
            easing: opening ? 'cubic-bezier(.18,.8,.23,1)' : 'cubic-bezier(.6,0,.8,.42)'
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
        motion?.cancel();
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
        };
        if (immediate) return done();
        panel.classList.add('is-closing');
        const effect = animatePanel(false);
        if (effect) effect.onfinish = done;
        else done();
    }

    function openPanel() {
        if (!scenario || finished || panel.open) return;
        const start = pill.getBoundingClientRect();
        if (!begin) resetNotice();
        showBrief(!!begin && !toggle.hidden);
        renderPanel();
        pill.setAttribute('aria-expanded', 'true');
        panel.show();
        groups.scrollTop = brief.scrollTop = 0;
        if (begin) next.focus();
        else animatePanel(true, start);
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
        resetNotice();
        history.clear();
        rewards.clear();
        pill.hidden = true;
        pill.classList.remove('show', 'is-result');
        toast.replaceChildren();
        groups.replaceChildren();
        scenario = metricsFor = null;
    }

    function start(nextScenario, flow, onContinue) {
        stop();
        scenario = nextScenario;
        finished = false;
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
        close(true);
        pending = null;
        finished = true;
        pill.classList.add('is-result');
        if (changes.size) render();
        else { resetNotice(); pill.hidden = true; }
    }

    return { start, stop, finish, change, refresh };
}
