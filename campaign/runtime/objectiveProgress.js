import { normalizeCampKey } from '../../rules/diplomacy.js';

// 判定与面板共用同一套人数统计，特定角色、编队和兵种的限制也要一致。
export function countUnitsInArea(config, state, condition) {
    const area = config.areas?.find(item => item.id === condition.area);
    if (!area) return null;
    const target = condition.target;
    const unitId = typeof target === 'string' ? target : target?.unit;
    const ids = target?.group && config.unitGroups?.find(group => group.id === target.group)?.unitIds;
    let count = 0;
    const seen = new Set();
    for (const tile of area.tiles || []) {
        const key = tile.q + ',' + tile.r;
        if (seen.has(key)) continue;
        seen.add(key);
        const unit = state.tileMap.get(key)?.unit;
        if (!unit || (target && (unitId ? unit.id !== unitId : !ids?.includes(unit.id)))) continue;
        if (condition.camp && normalizeCampKey(unit.camp, state) !== condition.camp) continue;
        if (condition.type && unit.type !== condition.type) continue;
        if (condition.specializationKey && unit.specializationKey !== condition.specializationKey) continue;
        count++;
    }
    return count;
}

function conditionsFor(trigger, triggers) {
    // 幕末对白用最后一次点击结算。实际达成条件在启动对白的触发器上。
    const next = trigger.when?.find(c => c.kind === 'eventNextIs')?.value;
    const from = next && triggers.find(t => t.do.some(action => action.kind === 'showStep' && action.next === next));
    return (from || trigger).when || [];
}

function progress(label, current, total) {
    const value = Math.min(total, Math.max(0, current));
    return { label, value: value + '/' + total, ratio: value / total };
}

function metricSources(config, id) {
    const triggers = config.triggers || [];
    const sources = triggers.filter(t => t.do.some(action =>
        action.kind === 'setObjectiveStatus' && action.objective === id && action.status === 'completed'));
    const paths = sources.map(t => conditionsFor(t, triggers));
    // 分支之间不能把不同路线上的完成条件相加。任选一个交互点时按一次计算。
    const requirements = paths.length === 1 ? paths[0] : [];
    const visits = paths.map(path => path.find(c => c.kind === 'eventInteractionIs')?.interactable);
    const alternative = visits.every(Boolean) ? visits : [];
    const expiry = triggers.find(t => t.do.some(action => action.kind === 'setObjectiveStatus' &&
        action.objective === id && ['failed', 'hidden'].includes(action.status)) && t.when?.[0]?.kind === 'turnStarted');
    const times = [];
    // 仅在尚未解救时才触发的截止事件，不再约束已解救后的护送阶段。
    if (expiry && !expiry.when.some(c => c.kind === 'objectiveStatusIs' && c.objective === id && c.status === 'hidden')) {
        times.push({ condition: expiry.when[0], label: '剩余' });
    }
    // 有的守城任务先由计时器设置旗标，再等待护送或驻军到位。
    for (const condition of requirements) {
        if (condition.kind !== 'variableCompare' || condition.value !== true) continue;
        const clock = triggers.find(t => t.when?.length === 1 && t.when[0].kind === 'turnStarted' &&
            t.do.some(a => a.kind === 'setVariable' && a.variable === condition.variable && a.value === true));
        if (clock) times.push({ condition: clock.when[0], label: '还需坚守' });
    }
    return { requirements, alternative, times };
}

function areaLabel(condition, areas, config) {
    if (condition.target?.unit) return '到位';
    if (areas.filter(c => !c.target?.unit).length === 1) return '集结';
    const points = config.areas?.find(area => area.id === condition.area)?.tiles || [];
    const north = points.reduce((sum, p) => sum + p.r, 0) < 0;
    return north ? '北侧' : '南侧';
}

export function createObjectiveProgress(config, state, remainingTurns) {
    const plans = new Map();
    const locate = id => state.tiles.find(tile => tile.unit?.id === id)?.unit;
    const occupied = condition => {
        const tile = state.tileMap.get(condition.q + ',' + condition.r);
        return !!tile?.isCity && normalizeCampKey(tile.camp, state) === condition.camp;
    };
    const count = c => countUnitsInArea(config, state, c) ?? 0;
    return id => {
        if (!plans.has(id)) plans.set(id, metricSources(config, id));
        const { requirements, alternative, times } = plans.get(id);
        const metrics = [];
        const guide = config.objectives[id].guide;
        const visits = guide?.visits || alternative;
        if (visits.length) {
            const done = visits.filter(key => state.interactionStates?.[key] === 'completed').length;
            metrics.push(progress('进度', done, guide?.required || 1));
        }
        const cities = requirements.filter(c => c.kind === 'cityOwnedBy' || c.kind === 'cityCaptured');
        if (cities.length) metrics.push(progress('占领', cities.filter(occupied).length, cities.length));

        const areas = requirements.filter(c => c.kind === 'unitsInArea' && c.value > 0 && ['>=','=='].includes(c.op || '>='));
        if (areas.length > 1 && areas.every(c => c.value === 1)) {
            metrics.push(progress('驻守', areas.filter(c => count(c) >= 1).length, areas.length));
        } else {
            for (const area of areas) metrics.push(progress(areaLabel(area, areas, config), count(area), area.value));
        }

        const defeated = requirements.filter(c => c.kind === 'not' && c.condition?.kind === 'unitExists' && c.condition.alive !== false);
        if (defeated.length) metrics.push(progress('击败', defeated.filter(c => !locate(c.condition.unit)).length, defeated.length));
        for (const c of requirements) {
            if (c.kind === 'groupState' && c.state === 'allDead') {
                const ids = config.unitGroups?.find(group => group.id === c.group)?.unitIds;
                if (ids?.length) metrics.push(progress('清除', ids.filter(unit => !locate(unit)).length, ids.length));
            }
            if (c.kind === 'any' && c.conditions?.length && c.conditions.every(sub => sub.kind === 'unitsInArea')) {
                metrics.push(progress('据点', Number(c.conditions.some(sub => count(sub) >= sub.value)), 1));
            }
            if (c.kind === 'any' && c.conditions?.length && c.conditions.every(sub =>
                sub.kind === 'interactionStateIs' && sub.state === 'completed')) {
                const done = c.conditions.some(sub => state.interactionStates?.[sub.interactable] === 'completed');
                metrics.push(progress('进度', Number(done), 1));
            }
            if (c.kind === 'unitMovesToTile' && c.target?.unit && c.tiles?.length) {
                const arrived = c.tiles.some(tile => state.tileMap.get(tile.q + ',' + tile.r)?.unit?.id === c.target.unit);
                metrics.push(progress('到位', Number(arrived), 1));
            }
            if (c.kind === 'variableCompare' && c.scope !== 'campaign' && typeof c.value === 'number'
                && c.value > 0 && ['>=', '=='].includes(c.op) && !visits.length) {
                const value = state.levelVariables?.[c.variable];
                if (Number.isFinite(value)) metrics.push(progress('进度', value, c.value));
            }
            if (c.kind === 'unitHpCompare' && c.mode === 'percent' && c.op === '<=' && c.value < 100) {
                const unit = locate(c.unit);
                if (!unit?.maxHp) continue;
                const percent = Math.ceil(unit.hp / unit.maxHp * 100);
                metrics.push({ label: '目标生命', value: percent + '% → ' + c.value + '%',
                    ratio: Math.min(1, Math.max(0, (100 - percent) / (100 - c.value))) });
            }
        }
        for (const { condition, label } of times) {
            const left = remainingTurns?.(condition);
            if (left > 0) metrics.push({ label, value: left + ' 轮', time: true });
        }
        return metrics;
    };
}
