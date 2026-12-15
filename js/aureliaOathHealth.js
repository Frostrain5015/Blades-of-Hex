// Presentation only: combat and the rescue's floating values are already settled.
const byUnit = new WeakMap();
const byEvent = new WeakMap();

export function holdAureliaOathHealth(state, event) {
    if (byEvent.has(event)) return;
    const rows = [];
    for (const role of ['rescuer','rescued']) {
        const id = event[role+'UnitId'];
        const from = event[role+'HpBefore'], to = event[role+'HpAfter'];
        if (id == null || !Number.isFinite(from) || !Number.isFinite(to)) continue;
        const unit = state.tiles.find(tile => tile.unit?.id === id)?.unit;
        if (!unit) continue;
        const row = {unit,from,to,start:Infinity,end:Infinity};
        const pending=byUnit.get(unit) || [];
        pending.push(row);
        byUnit.set(unit,pending);
        rows.push(row);
    }
    if (rows.length) byEvent.set(event,rows);
}

export function timeAureliaOathHealth(event, start, end) {
    for (const row of byEvent.get(event) || []) Object.assign(row,{start,end});
}

export function getAureliaOathPresentedHealth(unit, now) {
    const row = byUnit.get(unit)?.[0];
    if (!row) return null;
    if (now <= row.start) return row.from;
    if (now >= row.end) return row.to;
    const progress = (now-row.start)/(row.end-row.start);
    return row.from+(row.to-row.from)*progress;
}

export function releaseAureliaOathHealth(event) {
    const rows = byEvent.get(event);
    if (!rows) return;
    for (const row of rows) {
        const pending = byUnit.get(row.unit);
        const index = pending.indexOf(row);
        pending.splice(index,1);
        if (!pending.length) byUnit.delete(row.unit);
        if (index===0) row.unit.displayHp=row.to;
    }
    byEvent.delete(event);
}
