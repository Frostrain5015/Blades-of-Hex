import { newTestPage } from './helpers.mjs';

export async function run(browser) {
    const page = await newTestPage(browser);
    const R = await page.evaluate(async () => {
        const state = await import('/js/state.js');
        const input = await import('/js/input.js');
        const targeting = await import('/rules/targeting.js');
        const { CAMP, TERRAIN_CONFIG, FORTIFICATION_CONFIG } = await import('/js/config.js');
        const { HexTile } = await import('/js/HexTile.js');
        const { Unit } = await import('/js/Unit.js');
        const results = { passed: 0, failed: 0, logs: [] };
        const assert = (condition, message) => {
            if (condition) results.passed++;
            else results.failed++;
            results.logs.push((condition ? '✓' : '✗') + ' ' + message);
        };

        state.resetGameState();
        const gameState = state.gameState;
        const city = new HexTile(0, 0);
        city.isCity = true;
        city.camp = CAMP.player1;
        const constructionTarget = new HexTile(1, 0);
        constructionTarget.camp = CAMP.player2;
        gameState.tiles = [city, constructionTarget];
        gameState.tileMap = new Map(gameState.tiles.map(tile => [`${tile.q},${tile.r}`, tile]));
        gameState.currentCamp = CAMP.player1;
        gameState.playerGold.player1 = 20;
        gameState.skirmishFog = false;

        const engineer = new Unit('infantry', CAMP.player1, city, false, null, 'engineer');
        engineer.hp = engineer.maxHp - 40;
        engineer.displayHp = engineer.hp;
        engineer.canAct = true;
        gameState.selectedUnit = engineer;
        gameState.selectedTile = city;

        input.initInput();
        input.syncBoardActionBar();
        const actionBar = document.getElementById('canvasActionButtons');
        // 退场按钮会留在 DOM 中播放淡出，期间已从操作队列移除。
        const actionButtons = () => [...actionBar.querySelectorAll('button:not([aria-hidden="true"])')];
        const airfield = document.getElementById('boardBuild-airfield');
        const construction = document.getElementById('boardConstructionMenu');
        const repair = document.getElementById('boardFieldRepair');
        const reinforce = document.getElementById('boardReinforce');
        const bottomButtonIds = () => actionButtons().slice(-2).map(button => button.id).join('|');
        const airViewAndConstruction = 'boardAirViewToggle|boardConstructionMenu';
        assert(actionButtons().length === 5, '工程师驻城显示机场建设、抢修、补员、空军视图与建造工事');
        assert(bottomButtonIds() === airViewAndConstruction, '选中单位时空军视图和建造工事仍占据底部两个位置');
        assert(actionBar?.classList.contains('visible'), '选中单位时画布内动作条淡入');
        assert(!!airfield && !!construction && !!repair && !!reinforce, '队列使用新版统一建设动作标识');
        assert(construction?.getAttribute('aria-disabled') === 'false' && repair?.getAttribute('aria-disabled') === 'true', '建设可用；没有相邻受损建筑时抢修明确禁用');
        assert(construction?.style.getPropertyValue('--board-action-background').includes('#8c6a2e'), '统一建设入口使用工程主题色');
        construction?.click();
        const constructionCardCount = document.querySelectorAll('#choiceModalGrid .specialization-card').length;
        const constructionOverlayOpen = document.getElementById('weatherChoiceOverlay')?.classList.contains('show');
        assert(constructionOverlayOpen && constructionCardCount === 4,
        `单击常驻建设按钮打开包含四种工事的二级弹窗（open=${constructionOverlayOpen}, cards=${constructionCardCount}）`);
        const constructionCards = [...document.querySelectorAll('#choiceModalGrid .specialization-card')];
        assert(constructionCards[0]?.disabled === false && constructionCards[1]?.disabled === false,
        `可行动地面单位的战壕与高射机枪选项正常启用（disabled=${constructionCards.slice(0, 2).map(card => card.disabled).join(',')}）`);
        const constructionCosts = [...document.querySelectorAll('#choiceModalGrid .specialization-stat')].map(node => node.textContent).join('|');
        assert(constructionCosts === '费用 $1|费用 $1|费用 $7|费用 $10', `工程师折扣在二级弹窗中统一展示（${constructionCosts}）`);
        constructionCards[2]?.click();
        const bunkerPreview = targeting.resolveTargetingPreview(gameState, gameState.cardTargeting, { myCamp: CAMP.player1 });
        assert(gameState.cardTargeting?.cardId === 'build_bunker'
            && bunkerPreview.candidateTileKeys.has('1,0'), '碉堡按钮仍可进入选址并标出支援范围内的空地');
        gameState.cardTargeting = null;

        city.fortification = 'trench';
        input.syncBoardActionBar();
        assert(!document.getElementById('boardConstructionMenu')?.classList.contains('is-disabled'), '已有本格工事时仍可从建设菜单选择相邻碉堡');

        gameState.playerGold.player1 = 0;
        input.syncBoardActionBar();
        assert(!document.getElementById('boardConstructionMenu')?.classList.contains('is-disabled'), '金币不足仍允许打开建设菜单查看规则与禁用原因');
        assert(document.getElementById('boardReinforce')?.classList.contains('is-disabled'), '金币不足时补员按钮变灰');

        state.clearselection();
        input.syncBoardActionBar();
        const airViewBtn = document.getElementById('boardAirViewToggle');
        assert(actionBar?.classList.contains('visible')
            && actionButtons().length === 2
            && bottomButtonIds() === airViewAndConstruction, '取消选中后并排展示空军视图与常驻建设入口');
        airViewBtn?.click();
        assert(gameState.airViewActive === true
            && document.getElementById('boardAirViewToggle')?.classList.contains('is-active')
            && document.getElementById('boardAirViewToggle')?.getAttribute('aria-pressed') === 'true', '点击空军视图按钮可切换激活状态');
        document.getElementById('boardAirViewToggle')?.click();
        assert(gameState.airViewActive === false
            && !document.getElementById('boardAirViewToggle')?.classList.contains('is-active')
            && document.getElementById('boardAirViewToggle')?.getAttribute('aria-pressed') === 'false', '再次点击空军视图按钮可关闭');

        input.showSelectionHudForTile(constructionTarget);
        assert(bottomButtonIds() === airViewAndConstruction, '选中空地时两个常驻入口保持原位');
        city.installation = { type: 'airfield', status: 'ready' };
        input.showSelectionHudForTile(city);
        assert(bottomButtonIds() === 'boardOpenAirCommands|boardConstructionMenu'
            && !document.getElementById('boardAirViewToggle')
            && document.getElementById('boardOpenAirCommands')?.style.getPropertyValue('--board-action-background').includes('#7258a8'),
        '选中己方机场城市时同一位置换成紫色空军指令');
        input.showSelectionHudForTile(constructionTarget);
        assert(bottomButtonIds() === airViewAndConstruction && !document.getElementById('boardOpenAirCommands'),
        '离开机场城市后同一位置恢复空军视图');
        assert([...actionBar.querySelectorAll('button[aria-hidden="true"]')].every(button =>
            !button.id && getComputedStyle(button).pointerEvents === 'none'), '淡出中的旧按钮不占用标识也不拦截点击');

        const glyphCalls = [];
        const fakeContext = {
            save() {}, restore() {}, beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, fill() {},
            measureText() { return { width: 12 }; },
            fillText(icon) { glyphCalls.push(icon); }
        };
        const terrainTile = new HexTile(2, 0);
        terrainTile.isVillage = true;
        terrainTile.terrain = 'forest';
        terrainTile.fortification = 'trench';
        terrainTile.drawBase(fakeContext);
        const glyphs = glyphCalls.slice(-3);
        assert(glyphs.join('|') === `🏡|${TERRAIN_CONFIG.forest.icon}|${FORTIFICATION_CONFIG.trench.icon}`, '地物图标按村庄、地形、战壕顺序横向绘制');

        return results;
    });
    const cleaned = await page.waitForFunction(() =>
        [...document.querySelectorAll('#canvasActionButtons button')].map(button => button.id).join('|')
            === 'boardAirViewToggle|boardConstructionMenu', null, { timeout: 2000 })
        .then(() => true, error => {
            if (error.name !== 'TimeoutError') throw error;
            return false;
        });
    if (cleaned) R.passed++;
    else R.failed++;
    R.logs.push((cleaned ? '✓' : '✗') + ' 快速切换机场后，淡出结束只保留两个常驻按钮');
    R.logs.forEach(line => console.log('  ' + line));
    console.log(`  —— cmd/actionQueue: ${R.passed} 通过 / ${R.failed} 失败`);
    await page.context().close();
    return { passed: R.passed, failed: R.failed };
}
