// WebSocket 联机对局套件：
//   建房 → 加入 → 双方准备 → 双方选将 → 部署 → 回合轮转同步 → 远端特效回放 → 断线重连(stateSync)
import {
    newGamePage, pickCommander, waitGameStart, gameSnapshot, deployCommander,
    clickEndTurn, installFxProbe, readFxProbe, FX_MANIFEST, fetchedFxModules, fxRegistryStats,
    waitFor, sleep, Reporter,
} from './lib/helpers.mjs';

async function getMyRole(page) {
    return page.evaluate(async () => (await import('/js/network.js')).getMyRole());
}

async function getCurrentTurnRole(page) {
    return page.evaluate(async () => {
        const { gameState } = await import('/js/state.js');
        return (await import('/js/network.js')).campToRole(gameState.currentCamp) || 'neutral';
    });
}

async function getMatchRevision(page) {
    return page.evaluate(async () => (await import('/js/network.js')).getMatchRevision());
}

async function readDrawPile(page) {
    return page.evaluate(async () => (await import('/js/state.js')).gameState.cardDrawPile);
}

async function ensureTurnFor(targetPage, otherPage) {
    const targetRole = await getMyRole(targetPage);
    const otherRole = await getMyRole(otherPage);
    for (let i = 0; i < 20; i++) {
        const turnRole = await getCurrentTurnRole(targetPage);
        if (turnRole === targetRole) return;
        if (turnRole === 'neutral') {
            await sleep(1500);
            continue;
        }
        const mover = turnRole === targetRole ? targetPage : turnRole === otherRole ? otherPage : null;
        if (mover) await clickEndTurn(mover);
        await sleep(1500);
    }
    throw new Error(`无法推进到重连玩家回合: target=${targetRole}, turn=${await getCurrentTurnRole(targetPage)}`);
}

async function probeReconnectActionButtons(page) {
    return page.evaluate(async () => {
        const { gameState } = await import('/js/state.js');
        const input = await import('/js/input.js');
        const { campToKey } = await import('/rules/camps.js');
        const net = await import('/js/network.js');
        const role = net.getMyRole();
        const camp = net.roleToCamp(role);
        if (!camp) return { ok: false, reason: 'no role' };

        const tile = gameState.tiles.find(t => t.unit
            && campToKey(t.unit.camp) === campToKey(camp)
            && (t.isCity || t.isVillage));
        if (!tile || !tile.unit) return { ok: false, reason: 'no city unit' };

        const unit = tile.unit;
        unit.commander = 'priest';
        unit.canAct = true;
        unit.isNewRecruit = false;
        unit.activeSkillCD = 0;
        unit.activeSkillDur = 0;
        unit._healingAura = 0;
        unit.hp = Math.max(1, unit.maxHp - 40);
        unit.displayHp = unit.hp;
        tile._reinforcedThisTurn = false;
        gameState.playerGold[campToKey(unit.camp)] = 99;

        // 新引擎允许相机平移/缩放，测试不再用旧的未变换画布坐标模拟点击。
        gameState.selectedTile = tile;
        gameState.selectedUnit = unit;
        gameState.movableTiles = [];
        gameState.attackableTiles = [];
        input.showSelectionHudForTile(tile);

        const skillBtn = document.getElementById('boardActiveSkill');
        const reinforceBtn = document.getElementById('boardReinforce');
        const isUnavailable = button => !button
            || button.classList.contains('is-disabled')
            || button.getAttribute('aria-disabled') === 'true';
        const before = {
            ok: true,
            selected: gameState.selectedUnit?.id === unit.id,
            skillVisible: !!skillBtn && skillBtn.offsetParent !== null,
            skillDisabled: isUnavailable(skillBtn),
            reinforceVisible: !!reinforceBtn && reinforceBtn.offsetParent !== null,
            reinforceDisabled: isUnavailable(reinforceBtn),
        };

        const activate = button => button?.click();
        activate(skillBtn);
        const activeSkillCD = unit.activeSkillCD;
        activate(document.getElementById('boardReinforce'));

        return {
            ...before,
            unitId: unit.id,
            activeSkillCD,
            reinforced: !!tile._reinforcedThisTurn,
            hp: unit.hp,
            maxHp: unit.maxHp,
        };
    });
}

async function probeSelectionRestore(page) {
    return page.evaluate(async () => {
        const { gameState, applyRemoteState, serializeState } = await import('/js/state.js');
        const input = await import('/js/input.js');
        const logic = await import('/js/gameLogic.js');
        const net = await import('/js/network.js');
        const { campToKey } = await import('/rules/camps.js');
        const { HexTile } = await import('/js/HexTile.js');
        const { Unit } = await import('/js/Unit.js');
        const camp = net.roleToCamp(net.getMyRole());
        const candidate = gameState.tiles.find(tile => {
            const unit = tile.unit;
            if (!unit || campToKey(unit.camp) !== campToKey(camp) || !unit.canAct || unit.isNewRecruit) return false;
            return logic.getMovableTiles(unit).length + logic.getAttackableTiles(unit).length > 0;
        });
        if (!candidate?.unit) return { ok: false, reason: 'no actionable unit' };

        const unitId = candidate.unit.id;
        gameState.selectedTile = candidate;
        gameState.selectedUnit = candidate.unit;
        gameState.movableTiles = logic.getMovableTiles(candidate.unit);
        gameState.attackableTiles = logic.getAttackableTiles(candidate.unit);
        logic.refreshChainAttackPlans(candidate.unit);
        input.showSelectionHudForTile(candidate);
        const beforeRange = gameState.movableTiles.length + gameState.attackableTiles.length;

        // 模拟一次晚到的权威快照。快照会重建全部实例，不能沿用旧范围引用。
        applyRemoteState(serializeState(), HexTile, Unit);
        const afterRange = gameState.movableTiles.length + gameState.attackableTiles.length;
        return {
            ok: true,
            unitId,
            beforeRange,
            afterRange,
            selected: gameState.selectedUnit?.id === unitId,
            usesCurrentInstances: [...gameState.movableTiles, ...gameState.attackableTiles]
                .every(tile => gameState.tiles.includes(tile))
        };
    });
}

async function readQueuedActionResult(page, unitId) {
    return page.evaluate(async (id) => {
        const { gameState } = await import('/js/state.js');
        const tile = gameState.tiles.find(candidate => candidate.unit?.id === id);
        return tile?.unit ? {
            found: true,
            activeSkillCD: tile.unit.activeSkillCD,
            reinforced: !!tile._reinforcedThisTurn,
            hp: tile.unit.hp,
            maxHp: tile.unit.maxHp
        } : { found: false };
    }, unitId);
}

export async function run(browser, { withAi = false } = {}) {
    const R = new Reporter('net');
    const A = await newGamePage(browser);
    const B = await newGamePage(browser);

    // ── 1. A 建房 ──
    await A.click('#multiplayerBtn');
    await sleep(1000);
    await A.click('#createRoomBtn');
    await A.waitForSelector('#prepConfirm', { timeout: 5000 });
    await A.click('#prepConfirm');
    await waitFor(async () => A.evaluate(() => document.getElementById('roomIdValue')?.textContent.trim().length > 0),
        10000, '房间号出现');
    const roomId = await A.evaluate(() => document.getElementById('roomIdValue').textContent.trim());
    R.assert(!!roomId, `创建房间成功（房间号 ${roomId}）`);

    // ── 2. B 加入 ──
    await B.click('#multiplayerBtn');
    await sleep(1000);
    await B.click('#refreshRoomsBtn');
    await sleep(800);
    const joinedViaUI = await B.evaluate((rid) => {
        const item = [...document.querySelectorAll('#roomList > *')].find(el => el.textContent.includes(rid));
        if (item) { item.click(); return true; }
        return false;
    }, roomId);
    if (!joinedViaUI) await B.evaluate(async (rid) => (await import('/js/network.js')).joinRoom(rid), roomId);
    await waitFor(async () => B.evaluate(() => {
        const btn = document.getElementById('readyBtn');
        return btn && btn.offsetParent && !btn.disabled;
    }), 10000, 'B 进房且准备键可用');
    R.ok(`B 加入房间（${joinedViaUI ? '房间列表' : '直连'}）`);

    // ── 3. 双方准备 → 选将 ──
    await Promise.all([
        waitFor(async () => A.evaluate(() => !document.getElementById('readyBtn').disabled), 10000, 'A 准备键可用'),
        waitFor(async () => B.evaluate(() => !document.getElementById('readyBtn').disabled), 10000, 'B 准备键可用'),
    ]);
    await A.click('#readyBtn');
    await B.click('#readyBtn');
    await Promise.all([
        A.waitForSelector('#commanderLogo:not([disabled])', { timeout: 15000 }),
        B.waitForSelector('#commanderLogo:not([disabled])', { timeout: 15000 })
    ]);
    await A.click('#commanderLogo');
    await A.click('#commanderColorPicker .commander-color-swatch[data-color-id="purple"]');
    await A.click('#commanderColorPicker .commander-emoji-option[data-emoji="🐉"]');
    await B.click('#commanderLogo');
    await B.click('#commanderColorPicker .commander-color-swatch[data-color-id="cyan"]');
    await B.click('#commanderColorPicker .commander-emoji-option[data-emoji="🦅"]');
    await B.click('#commanderColorPicker [data-preset="img/flags/svg/tw.svg"]');
    await B.locator('#commanderFactionNameInput').fill('东海守备');
    await B.locator('#commanderFactionNameInput').press('Enter');
    await waitFor(async () => A.evaluate(async () => {
        const { gameState } = await import('/js/state.js');
        const campA = gameState.roleAssignments?.player1 || 'player1';
        const campB = gameState.roleAssignments?.player2 || 'player2';
        return gameState.factions[campA]?.colorId === 'purple'
            && gameState.factions[campA]?.flagEmoji === '🐉'
            && gameState.factions[campB]?.colorId === 'blue'
            && gameState.factions[campB]?.flagUrl === 'img/flags/svg/tw.svg'
            && gameState.factions[campB]?.name === '东海守备';
    }), 10000, '联机旗帜外观同步');
    const syncedFlags = await B.evaluate(async () => {
        const { gameState } = await import('/js/state.js');
        return {
            p1: gameState.factions[gameState.roleAssignments?.player1 || 'player1'],
            p2: gameState.factions[gameState.roleAssignments?.player2 || 'player2']
        };
    });
    R.assert(syncedFlags.p1.colorId === 'purple' && syncedFlags.p1.flagEmoji === '🐉'
        && syncedFlags.p2.colorId === 'blue' && syncedFlags.p2.flagEmoji === '🦅'
        && syncedFlags.p1.flagUrl?.startsWith('data:image/svg+xml')
        && syncedFlags.p2.flagPreset === 'img/flags/svg/tw.svg'
        && syncedFlags.p2.name === '东海守备'
        && syncedFlags.p2.flagUrl === syncedFlags.p2.flagPreset,
    '联机房间同步阵营名称、颜色、旗面徽记和预设旗帜');
    await pickCommander(A);
    console.log('[test] A 选将完成');
    await sleep(500);
    await pickCommander(B);
    console.log('[test] B 选将完成');
    await sleep(800);
    await Promise.all([waitGameStart(A, 60000), waitGameStart(B, 60000)]);
    const [sa, sb] = [await gameSnapshot(A), await gameSnapshot(B)];
    R.assert(sa.tiles > 0 && sb.tiles > 0 && sa.commanderP1 === sb.commanderP1 && sa.commanderP2 === sb.commanderP2,
        `双端开局一致（P1=${sa.commanderP1}，P2=${sa.commanderP2}）`);
    const [deckA, deckB] = await Promise.all([readDrawPile(A), readDrawPile(B)]);
    R.assert(deckA.length > 0 && JSON.stringify(deckA) === JSON.stringify(deckB), '发完起手牌后双端抽牌堆顺序一致');

    // ── 确定双方稳定席位；阵营颜色和行动顺序与席位相互独立 ──
    const roleA = await getMyRole(A);
    const roleB = await getMyRole(B);
    const pageP1 = roleA === 'player1' ? A : B;
    const pageP2 = roleA === 'player2' ? A : B;
    R.assert(roleA !== roleB, `角色分配 A=${roleA} B=${roleB}`);

    // ── 4. 双端懒加载断言 ──
    const selectedCommanders = [sa.commanderP1, sa.commanderP2].filter(Boolean);
    const expected = selectedCommanders.filter(id => FX_MANIFEST.includes(id));
    for (const [name, pg] of [['A', A], ['B', B]]) {
        const fetched = await fetchedFxModules(pg);
        R.assert(expected.every(id => fetched.includes(id)) && fetched.every(id => selectedCommanders.includes(id)),
            `${name} 端按需加载 [${fetched.join(', ') || '无'}]`);
    }

    // ── 5. 双方部署 + 两轮回合轮转 ──
    await installFxProbe(A);
    await installFxProbe(B);
    const [da, db] = [await deployCommander(pageP1), await deployCommander(pageP2)];
    R.assert(da.ok && db.ok, `双方部署将领（P1→${da.unit}，P2→${db.unit}）`);
    await sleep(1500);

    const pageByRole = { [roleA]: A, [roleB]: B };
    const turnRole = await getCurrentTurnRole(A);
    const notices = await Promise.all([A, B].map(page => page.evaluate(async () => {
        const { gameState, notifyRule, dismissToast, notify } = await import('/js/state.js');
        const { moveUnit } = await import('/js/gameLogic.js');
        const bar = document.getElementById('notificationBanner');
        const unit = gameState.tiles.find(tile => tile.unit?.camp === gameState.currentCamp)?.unit;
        if (!unit) return null;
        dismissToast();
        // 用双方同一单位尝试移向原地，接收方执行校验时必须保持安静。
        moveUnit(unit, unit.tile);
        const rejected = bar.classList.contains('visible') && bar.textContent.includes('无法移动');
        dismissToast();
        notifyRule('行动限制', 'info');
        const info = bar.classList.contains('visible');
        dismissToast();
        notify('公共战报', 'info');
        const publicNotice = bar.classList.contains('visible');
        dismissToast();
        return { rejected, info, publicNotice };
    })));
    R.assert(notices.every((notice, index) => notice?.publicNotice &&
        notice.rejected === ([roleA, roleB][index] === turnRole) && notice.info === notice.rejected),
        '联机双端只向当前操作者显示规则拒绝，双方仍能收到公共战报');
    // 双人联机回合顺序由开局掷骰决定，随后经过中立 AI 回合形成完整一圈。
    for (let round = 1; round <= 2; round++) {
        const snap0 = await gameSnapshot(pageP1);
        const t0 = snap0.turnCounter;
        const startingRole = await getCurrentTurnRole(pageP1);
        let neutralSequenceBaseRevision = null;
        console.log(`[test] Round ${round}: turnCounter=${t0}, role=${startingRole}, camp=${snap0.currentCamp}`);

        for (let action = 0; action < 2; action++) {
            await waitFor(async () => pageByRole[await getCurrentTurnRole(pageP1)] != null,
                40000, `第 ${round} 轮第 ${action + 1} 个玩家回合出现`);
            const actingRole = await getCurrentTurnRole(pageP1);
            const mover = pageByRole[actingRole];
            const watcher = mover === A ? B : A;
            const before = (await gameSnapshot(mover)).turnCounter;
            if (withAi && action === 1) neutralSequenceBaseRevision = await getMatchRevision(pageP1);
            await clickEndTurn(mover);
            await waitFor(async () => (await gameSnapshot(watcher)).turnCounter > before,
                25000, `${actingRole} 结束回合后双端同步`);
        }

        // 中立 AI 自动结束后，应回到本轮起始玩家。
        await waitFor(async () => {
            const s = await gameSnapshot(pageP1);
            return await getCurrentTurnRole(pageP1) === startingRole && s.turnCounter > t0 + 1;
        }, 40000, `掷骰顺序完成第 ${round} 个完整轮转`);
        if (withAi) {
            const neutralSequenceRevisionDelta = (await getMatchRevision(pageP1)) - neutralSequenceBaseRevision;
            // 中立回合每次广播 revision +1：至少一个动作，加上结束回合。
            R.assert(neutralSequenceRevisionDelta >= 2,
                `第 ${round} 轮中立 AI 至少完成一个有效动作后再结束回合（revision +${neutralSequenceRevisionDelta}）`);
        }
        R.ok(`第 ${round} 轮回合轮转同步`);
    }
    const [ta, tb] = [(await gameSnapshot(pageP1)).turnCounter, (await gameSnapshot(pageP2)).turnCounter];
    R.assert(ta === tb, `双端回合计数一致（${ta}）`);
    const pb = await readFxProbe(pageP2);
    R.assert(pb.turnFlash > 0, 'P2 端回合闪光回放');
    R.assert(pb.coinParticles > 0 || pb.goldTexts > 0, `P2 端收入事件/金币特效回放（coins=${pb.coinParticles}, gold=${pb.goldTexts}）`);
    R.assertNoPageErrors(A, 'A 端对局');
    R.assertNoPageErrors(B, 'B 端对局');

    // ── 6. 断线重连（stateSync 恢复 + fx 重新装载） ──
    await B.reload({ waitUntil: 'networkidle' });
    B._errors.length = 0;
    // 重连 UI：点多人按钮 → 自动连接服务器 → 切换到大厅
    await B.click('#multiplayerBtn');
    // 等连接就绪（连接成功 → 大厅界面出现)
    await waitFor(async () => B.evaluate(() => {
        const lb = document.getElementById('lobbyOverlay');
        return lb && lb.style.display !== 'none' && document.getElementById('roomList')?.offsetParent;
    }), 15000, 'B 重连后 WebSocket + 大厅就绪');
    // 通过直连 joinRoom（不需要刷新列表再点）
    await B.evaluate(async (rid) => (await import('/js/network.js')).joinRoom(rid), roomId);
    await waitFor(async () => B.evaluate(() => {
        const gw = document.getElementById('gameWrapper');
        return gw && gw.style.display !== 'none';
    }), 50000, 'B 重连后恢复棋局（收到 stateSync）');
    await waitFor(async () => {
        const snap = await gameSnapshot(B);
        return snap.tiles > 0 && snap.turnCounter === ta;
    }, 50000, 'B 重连后完整恢复棋局（地图与回合同步）');
    const sb2 = await gameSnapshot(B);
    R.assert(JSON.stringify(await readDrawPile(B)) === JSON.stringify(await readDrawPile(A)), '断线重连沿用当前牌序');
    R.assert(sb2.tiles > 0 && sb2.turnCounter === ta, `stateSync 恢复（回合 ${sb2.turnCounter}，地图 ${sb2.tiles} 格）`);
    // 重连后 fx 模块验证：网络条目可能因浏览器缓存而不完整，用注册表钩子做真实验证
    const stats2 = await fxRegistryStats(B);
    if (expected.length > 0) {
        const totalHooks = Object.values(stats2.layers).reduce((a, b) => a + b, 0);
        R.softAssert(totalHooks > 0, `重连后 fx 注册表已挂钩（图层钩子 ${totalHooks} 个，updater ${stats2.updaters} 个）`);
    }
    const fetched2 = await fetchedFxModules(B);
    R.softAssert(expected.every(id => fetched2.includes(id)),
        `重连后 fx 模块已在网络日志中出现 [${fetched2.join(', ') || '无'}]，期望含 ${expected.join(', ')}（缓存可能跳过，以注册表为准）`);
    // 重连后同步存活：查当前轮到谁 → 该玩家结束回合，对家收到
    const bSnap = await gameSnapshot(B);
    // B 重连了自己的角色；看 B 端 gameState.currentCamp 与角色匹配来确定是谁的回合
    const bRole = await getMyRole(B);
    // B 端角色在等待对手操作，就是对家在轮。
    const [aCanMove, bCanMove] = await Promise.all([A, B].map(page => page.evaluate(async () => {
        const { gameState } = await import('/js/state.js');
        const network = await import('/js/network.js');
        return network.isMyTurn(gameState.currentCamp);
    })));
    const whoMoves = bCanMove ? B : A;
    const whoWatches = whoMoves === A ? B : A;
    const tk = bSnap.turnCounter;
    await clickEndTurn(whoMoves);
    await waitFor(async () => (await gameSnapshot(whoWatches)).turnCounter > tk, 20000, '重连后回合同步存活');
    R.ok('重连后回合同步存活');
    R.assertNoPageErrors(B, 'B 端重连');

    await ensureTurnFor(B, A);
    const selectionProbe = await probeSelectionRestore(B);
    R.assert(selectionProbe.ok && selectionProbe.selected
        && selectionProbe.beforeRange > 0 && selectionProbe.afterRange > 0
        && selectionProbe.usesCurrentInstances,
    `权威快照后保持己方选择并重算行动范围（before=${selectionProbe.beforeRange || 0}, after=${selectionProbe.afterRange || 0}）`);

    const buttonProbe = await probeReconnectActionButtons(B);
    R.assert(buttonProbe.ok && buttonProbe.selected, `重连后可重新选中己方单位（${buttonProbe.reason || 'ok'}）`);
    R.assert(buttonProbe.skillVisible && !buttonProbe.skillDisabled && buttonProbe.activeSkillCD > 0,
        `重连后主动技能按钮可点击（visible=${buttonProbe.skillVisible}, disabled=${buttonProbe.skillDisabled}, cd=${buttonProbe.activeSkillCD}）`);
    R.assert(buttonProbe.reinforceVisible && !buttonProbe.reinforceDisabled && buttonProbe.reinforced,
        `重连后补充兵员按钮可点击（visible=${buttonProbe.reinforceVisible}, disabled=${buttonProbe.reinforceDisabled}, reinforced=${buttonProbe.reinforced}）`);

    // 主动技能与补员会在同一个同步帧内连续广播；观察端必须最终收到两个动作，
    // 证明第二个快照是在首个 actionAccepted 后使用新 revision 发出的。
    await waitFor(async () => {
        const result = await readQueuedActionResult(A, buttonProbe.unitId);
        return result.found && result.activeSkillCD > 0 && result.reinforced;
    }, 12000, '连续本地动作按 revision 串行同步');
    const queuedResult = await readQueuedActionResult(A, buttonProbe.unitId);
    R.assert(queuedResult.activeSkillCD > 0 && queuedResult.reinforced,
        `连续主动技能与补员均到达观察端（cd=${queuedResult.activeSkillCD}, reinforced=${queuedResult.reinforced}）`);

    for (const type of ['jp_samurai', 'cpc_guerrilla']) {
        const fixture = await B.evaluate(async casterType => {
            const { gameState, serializeState } = await import('/js/state.js');
            const { Unit } = await import('/js/Unit.js');
            const { isLandTile } = await import('/rules/surfaces.js');
            const { HEX_NEIGHBORS } = await import('/rules/hex.js');
            const { planCultureStrike } = await import('/rules/cultureStrike.js');
            const { sendAction } = await import('/js/network.js');
            const own = gameState.currentCamp;
            const enemy = Object.values(gameState.factions).find(camp => camp !== own && ['player1', 'player2'].includes(camp.id));
            gameState.skirmishFog = false;
            for (const t of gameState.tiles) {
                if (!isLandTile(t) || t.unit || t.isCity) continue;
                const lane = HEX_NEIGHBORS.map(([dq, dr]) => [1, 2, 3].map(i =>
                    gameState.tileMap.get(`${t.q + dq * i},${t.r + dr * i}`)))
                    .find(line => line.every(cell => isLandTile(cell) && !cell.unit && !cell.isCity));
                if (!lane) continue;
                const unit = new Unit(casterType, own, t);
                const victims = lane.slice(0, 2).map(cell => new Unit('infantry', enemy, cell));
                const plan = planCultureStrike(unit, victims[0].tile, gameState, { commit: true });
                if (!plan || plan.hits.length < 2) {
                    t.unit = null;
                    for (const victim of victims) victim.tile.unit = null;
                    continue;
                }
                sendAction('move', serializeState());
                return { id: unit.id, target: { q: victims[0].tile.q, r: victims[0].tile.r } };
            }
            return null;
        }, type);
        R.assert(!!fixture, `${type} 联机测试布阵`);
        if (!fixture) continue;
        await waitFor(() => A.evaluate(async id => {
            const { gameState } = await import('/js/state.js');
            return gameState.tiles.some(tile => tile.unit?.id === id);
        }, fixture.id), 12000, '观察端装载技能前棋盘');
        await A.evaluate(async id => {
            const { gameState } = await import('/js/state.js');
            window.cultureStrikeObservation = null;
            const sample = () => {
                const scene = gameState.cultureStrikeEffects?.find(fx => fx.unitId === id);
                if (!scene) return requestAnimationFrame(sample);
                window.cultureStrikeObservation = {
                    hits: scene.results.length, delays: scene.results.map(hit => hit.delayMs),
                    hpHeld: scene.results.every(hit => {
                        const unit = gameState.tileMap.get(`${hit.q},${hit.r}`)?.unit;
                        return !unit || unit._hpBarDelayUntil === scene.startedAt + hit.delayMs;
                    }),
                    motion: scene.path.at(-1).unit?._cultureStrikeMotion === scene
                };
            };
            requestAnimationFrame(sample);
        }, fixture.id);
        const accepted = await B.evaluate(async ({ id, target }) => {
            const { gameState } = await import('/js/state.js');
            const { executeCultureStrike } = await import('/js/gameLogic.js');
            const unit = gameState.tiles.find(tile => tile.unit?.id === id)?.unit;
            return executeCultureStrike(unit, gameState.tileMap.get(`${target.q},${target.r}`));
        }, fixture);
        R.assert(accepted, `${type} 本地动作可提交`);
        await waitFor(() => A.evaluate(() => !!window.cultureStrikeObservation), 12000, '观察端收到技能表现');
        const watched = await A.evaluate(() => window.cultureStrikeObservation);
        R.assert(watched.hits >= 2 && watched.hpHeld && (type === 'jp_samurai'
            ? watched.motion && new Set(watched.delays).size === 1
            : new Set(watched.delays).size === watched.hits), `${type} 联机按技能时间线播放位移和延迟血条`);
    }
    R.assertNoPageErrors(A, '文化技能观察端');
    R.assertNoPageErrors(B, '文化技能施放端');
    await A.context().close();
    await B.context().close();
    return R.summary();
}
