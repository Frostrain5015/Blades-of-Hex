// 在真实浏览器内构建战场和触发器，逐关注入事件以验证脚本分支。
// 这里不模拟寻路和战斗耗时。用 dispatch 追踪每个阶段的实际状态，避免快照自证。
export async function exerciseIris() {
    const { gameState: gs, resetGameState } = await import('/js/state.js');
    const { default: chronicle } = await import('/campaign/content/bloodIris/chronicle.js');
    const { scenarioFromConfig } = await import('/campaign/runtime/scenarioFromConfig.js');
    const { resolveInteractableMove } = await import('/campaign/runtime/interactions.js');
    const { campFromKey } = await import('/rules/diplomacy.js');
    const { deeds: DEEDS, quorum } = chronicle.hearing;
    const passed = [],
        failures = [];
    const runs = new Map();
    for (const order of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 2, 5, 7, 8, 10, 13, 15, 15, 1, 6]) {
        const repeat = runs.get(order) || 0;
        runs.set(order, repeat + 1);
        const { config } = await chronicle.scenarios[order - 1].load();
        resetGameState();
        gs.gameMode = 'pve';
        gs.campaignMode = true;
        gs.scenarioId = config.id;
        gs.commanderPhase = 'done';
        const level = scenarioFromConfig(config);
        const log = [];
        let flow, result, line, step;
        function check(ok, reason) {
            if (!ok) throw Error(reason);
        }
        try {
            const api = {
                isActive: () => true,
                isResultShown: () => !!result,
                setObjectiveStatus(id, status) {
                    gs.objectiveStates[id] = status;
                    flow.onObjectiveChanged({ objectiveId: id, status });
                },
                showInlineStep(a) {
                    line = a.text;
                    step = a;
                },
                win(text) {
                    result = { text, ...level.calculateResult(true, api) };
                },
                fail(text) {
                    result = { error: text };
                }
            };
            flow = level.createFlow(api);
            const built = level.buildBattlefield();
            check(built.unitIds.length === config.units.length, 'missing units');
            const camp = campFromKey(config.localPlayerCamp, gs);
            gs.currentCamp = camp;
            const unit = id => gs.tiles.find(t => t.unit?.id === id)?.unit;
            const at = (q, r) => gs.tileMap.get(q + ',' + r);
            if (order === 15) {
                Object.keys(DEEDS).forEach((key, i) => {
                    gs.campaignVariables[key] = repeat === 2 || i < quorum - repeat;
                });
                gs.campaignVariables.crown_weight = 999;
            }
            if ([4, 10, 11, 13, 15].includes(order) && !repeat)
                gs.campaignCollectibleIds = new Set(chronicle.collectibles.filter(c => c.order < order).map(c => c.id));
            flow.onLevelStarted();
            function turn(n) {
                log.push('t' + n);
                gs.turnCounter = (n - 1) * config.turnOrder.length;
                flow.onTurnStarted({ camp, campKey: config.localPlayerCamp });
            }
            turn(1);
            check(!result, 'early result');
            const initial = { ...gs.objectiveStates };
            for (const [key, task] of Object.entries(config.objectives)) {
                if (!task.main) gs.objectiveStates[key] = 'completed';
            }
            check(level.calculateResult(true, api).stars === 3, 'all secondary tasks must award three stars');
            Object.assign(gs.objectiveStates, initial);
            const move = (id, q, r) => {
                log.push([id, q, r]);
                const u = unit(id),
                    tile = at(q, r);
                check(u && tile, 'missing ' + id);
                check(!tile.unit || tile.unit === u, 'occupied by ' + tile.unit?.id);
                u.tile.unit = null;
                u.tile = tile;
                tile.unit = u;
                flow.onUnitMoved({ unit: u, targetTile: tile });
                const match = resolveInteractableMove(config, gs.interactionStates, id, tile);
                if (match?.allowed) {
                    const item = match.item;
                    gs.interactionStates[item.id] = 'completed';
                    if (item.collectibleId) gs.campaignCollectibleIds.add(item.collectibleId);
                    flow.onInteractionCompleted({ interactableId: item.id, unitId: id });
                }
            };
            const visit = (id, actor) => {
                check(gs.interactionStates[id] === 'available', 'point not active ' + id);
                const p = config.interactables.find(v => v.id === id);
                move(actor || p.unitIds[0], p.q, p.r);
                check(gs.interactionStates[id] !== 'available', 'no interaction ' + id);
            };
            const kill = (...ids) => {
                for (const id of ids) {
                    log.push('dead ' + id);
                    const u = unit(id);
                    check(u && !u.godMode && !u._campaignMinHp, 'protected ' + id);
                    u.tile.unit = null;
                    flow.onUnitKilled({ unitId: id, camp: u.camp });
                }
            };
            const capture = (q, r) => {
                const tile = at(q, r);
                check(tile.isCity, 'not city');
                tile.camp = camp;
                flow.onCityCaptured({ cityTile: tile, campKey: config.localPlayerCamp });
            };
            const damage = id => {
                const u = unit(id);
                check(u && !u.godMode && u._campaignTargetable !== false, 'boss unavailable');
                for (const pct of [52, 31, 0]) {
                    u.applyDamage(Math.ceil((u.maxHp * (100 - pct)) / 100), { source: 'true' });
                    flow.onUnitHpChanged({ unitId: id });
                    if (u.godMode) break;
                }
                check(u.hp > 0 && u.godMode, 'boss HP floor or surrender');
            };
            switch (order) {
                case 1:
                    flow.onTileSelected({ tile: unit('titus').tile, unit: unit('titus') });
                    move('titus', -1, 2);
                    kill('straw', 'west', 'east', 'north', 'rear');
                    move('nia', 6, -5);
                    move('elian', 6, -6);
                    move('first', -7, 5);
                    move('third', -6, 5);
                    visit('pay', 'titus');
                    turn(repeat ? 15 : 14);
                    move('titus', 0, -2);
                    move('nia', 1, -2);
                    move('elian', -1, -2);
                    move('first', 0, -1);
                    move('second', 1, -1);
                    move('third', -1, -1);
                    break;
                case 2:
                    if (!repeat) {
                        visit('receipt', 'elian');
                        visit('talk');
                    } else kill('aulus', 'flag', 'picket');
                    visit('ferry');
                    kill('post');
                    capture(6, 0);
                    move('marcus', 6, 0);
                    move('titus', 6, -1);
                    move('nia', 5, 0);
                    visit('deliver');
                    check(gs.campaignVariables.road_mercy === !repeat, 'mercy');
                    break;
                case 3:
                    kill('horse', 'foot', 'gun');
                    visit('slate');
                    move('north', 2, -4);
                    move('west', 1, -4);
                    move('south', 1, 4);
                    move('elian', 1, 3);
                    turn(2);
                    visit('relay');
                    capture(7, 0);
                    turn(3);
                    break;
                case 4:
                    visit('north_beacon', 'north');
                    visit('south_beacon', 'south');
                    visit('refuge');
                    visit('tax_register');
                    visit('family_letters');
                    visit('garrison_roll');
                    visit('tunnel');
                    move('cato_defender', -1, 0);
                    turn(11);
                    break;
                case 5:
                    kill('tower_n', 'tower_s');
                    capture(0, 0);
                    capture(6, 0);
                    move('cato_boss', 1, 2);
                    damage('cato_boss');
                    turn(2);
                    if (repeat) turn(5);
                    else visit('archive_ashes');
                    check(gs.campaignVariables.evidence_taken === !repeat, 'ashes');
                    break;
                case 6:
                    visit('wine', 'mounted');
                    visit('stage', 'elian');
                    move('titus', -7, 0);
                    move('detail', -3, 6);
                    move('nia', 7, -1);
                    turn(2);
                    visit('stable');
                    visit('postern');
                    visit('mud');
                    visit('market');
                    turn(repeat ? 20 : 13);
                    check(!result, 'a missed star must not end the mission');
                    visit('desk');
                    break;
                case 7:
                    visit('west', 'titus');
                    visit('south', 'nia');
                    visit('east', 'marcus');
                    visit('arrow', 'elian');
                    move('titus', 1, 0);
                    move('nia', 0, 1);
                    move('west', -1, 0);
                    move('south', 0, -1);
                    visit('voice', 'marcus');
                    visit(repeat ? 'pass' : 'hut');
                    move('lost', 1, -1);
                    break;
                case 8:
                    visit('seal', 'elian');
                    visit('strap', 'nia');
                    if (!repeat) visit('roster');
                    capture(3, -6);
                    move('marcus', 3, -5);
                    move('foot', 2, -6);
                    move('elian', 3, -7);
                    move('nia', 1, -5);
                    visit(repeat ? 'copy' : 'doubt');
                    break;
                case 9:
                    visit('well');
                    visit('pool');
                    visit('copied_codex');
                    capture(2, -5);
                    move('agrius_boss', 1, -4);
                    damage('agrius_boss');
                    turn(2);
                    visit('door');
                    break;
                case 10:
                    flow.onSkillUsed({ unit: unit('agrius') });
                    flow.onCombatStarted({ attackerId: 'agrius', defenderId: 'bar' });
                    kill('bar', 'door', 'sentry');
                    visit('watch', 'runner');
                    visit(repeat ? 'south' : 'north');
                    capture(2, 0);
                    visit('transfer');
                    visit('box');
                    visit('king');
                    visit('rear');
                    break;
                case 11:
                    check(unit('messenger'), 'dossier reinforcements');
                    visit('south');
                    visit('north');
                    kill('guard_n', 'guard_s');
                    check(gs.levelVariables.allies === 2 && unit('north').camp === camp, 'allies');
                    visit('bridge');
                    capture(-7, 0);
                    move('marcus', -6, 0);
                    move('adrian', -6, 1);
                    move('agrius', -8, 0);
                    move('nia', -7, 1);
                    move('elian', -7, -1);
                    visit('end');
                    break;
                case 12:
                    kill('north', 'orchard');
                    move('rider', 1, -4);
                    move('second', -1, 4);
                    capture(-1, 0);
                    move('gunner', 2, 1);
                    kill('bar');
                    capture(6, 0);
                    turn(2);
                    break;
                case 13:
                    kill('south_tower', 'north_tower');
                    visit('north_powder_magazine');
                    visit('south_axle_depot');
                    turn(9);
                    capture(-2, 0);
                    capture(6, 0);
                    move('varo_iron_guard', 6, 0);
                    damage('varo_iron_guard');
                    turn(10);
                    visit('recover_oath_badge');
                    visit(repeat ? 'order_pursue_varo' : 'order_spare_varo');
                    check(gs.campaignVariables.varo_spared === !repeat, 'varo');
                    break;
                case 14:
                    capture(0, -4);
                    capture(-3, 4);
                    visit('truce');
                    visit('loom');
                    visit('mill');
                    capture(5, 0);
                    visit('bell');
                    break;
                case 15:
                    check(gs.campaignVariables.crown_weight === (repeat === 2 ? 10 : quorum - repeat), 'weight');
                    capture(-2, 0);
                    move('adrian', -1, 0);
                    visit(repeat === 2 ? 'vault' : 'publish');
                    unit('marcus').hp = 1;
                    visit('box', 'irene');
                    check(unit('marcus').hp > 1 === !repeat, 'dossier healing');
                    kill('bastion', 'stair');
                    capture(4, 0);
                    damage('severus');
                    visit('throne');
                    check(gs.campaignVariables.ending === (repeat ? 'threshold' : 'council'), 'ending');
                    break;
            }
            check(!result, 'premature resolution');
            let remaining = 32;
            while (step?.next && !step.next.startsWith('__') && --remaining) step = gs._inlineStepMap[step.next];
            check(step?.next?.startsWith('__read_'), 'no closing narrative');
            flow.onAdvance(step.next);
            check(result?.stars && !result.error, 'missing victory');
            if (order === 1 || order === 6) check(result.stars === (repeat ? 2 : 3), 'timed star boundary');
            passed.push({ order, stars: result.stars, ending: result.text });
        } catch (e) {
            failures.push({ order, error: e.message, line, steps: log.slice(-3), states: gs.objectiveStates, result });
        } finally {
            flow?.dispose();
        }
    }
    resetGameState();
    return { passed, failures };
}
