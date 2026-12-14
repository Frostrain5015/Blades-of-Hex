import { readFile } from 'node:fs/promises';
import { exerciseIris } from './lib/bloodIrisFlow.mjs';
import { playDrill } from './lib/playDrill.mjs';
import { newGamePage, waitFor, sleep, Reporter } from './lib/helpers.mjs';

async function clickTile(page, q, r) {
    const point = await page.evaluate(async ({ q, r }) => {
        const { gameState } = await import('/js/state.js');
        const tile = gameState.tileMap.get(`${q},${r}`);
        const canvas = document.getElementById('gameCanvas');
        const rect = canvas.getBoundingClientRect();
        if (!tile) return null;
        return {
            x: rect.left + tile.x * (rect.width / 1000),
            y: rect.top + tile.y * (rect.height / 750)
        };
    }, { q, r });
    if (!point) throw new Error(`找不到关卡地块 ${q},${r}`);
    await page.mouse.click(point.x, point.y);
}

async function clickVisibleButton(page, text) {
    await waitFor(() => page.evaluate((label) => [...document.querySelectorAll('button')]
        .some(button => button.offsetParent && button.textContent.trim().includes(label)), text), 8000, `按钮 ${text}`);
    await page.evaluate((label) => {
        const button = [...document.querySelectorAll('button')]
            .find(item => item.offsetParent && item.textContent.trim().includes(label));
        button?.click();
    }, text);
}

async function advanceCampaignDialogue(page) {
    await page.click('#tutorialCoach');
    await sleep(260);
}

export async function run(browser) {
    const R = new Reporter('campaign');
    const page = await newGamePage(browser);

    // The retired chronicle is no longer a product entry point. Keep its old
    // scenario, editor, save and collection contracts under a test-only host.
    const fixture = name => readFile(new URL('./fixtures/legacyCampaign.' + name, import.meta.url), 'utf8');
    await page.addStyleTag({ content: await fixture('css') });
    await page.evaluate(async html => {
        const { renderCampaignLobby } = await import('/campaign/lobby.js');
        const { startScenario } = await import(document.querySelector('script[src*="js/main.js"]').src);
        const panel = document.getElementById('lobbyLeftPanel');
        panel.insertAdjacentHTML('beforeend', html);
        document.body.append(document.getElementById('campaignCollectiblesOverlay'));
        panel.querySelectorAll('.lobby-view').forEach(el => el.classList.remove('active'));
        document.getElementById('campaignLobbyContent').classList.add('active');
        panel.classList.add('campaign-active');
        document.body.classList.add('campaign-lobby-active');
        renderCampaignLobby({ onStartScenario: startScenario });
    }, await fixture('html'));
    R.assert(await page.locator('#campaignLobbyContent').isVisible(), '旧版传记测试宿主已挂载');
    R.assert((await page.textContent('#campaignChronicleTitle')).trim() === '染血的鸢尾花', '第一部传记名为《染血的鸢尾花》');
    R.assert((await page.textContent('.campaign-chronicle-index')).includes('将星列传'), '传记档案编号正确');
    R.assert((await page.textContent('#campaignCollectiblesBtn')).includes('0/15'), '关卡列表右上角显示收藏物入口与当前收集进度');
    await page.click('#campaignCollectiblesBtn');
    R.assert(await page.locator('#campaignCollectiblesOverlay').isVisible()
        && await page.locator('#campaignLobbyContent #campaignCollectiblesOverlay').count() === 0
        && await page.locator('.campaign-collectible-slot.is-locked').count() === 15
        && (await page.textContent('.campaign-collectible-name')).trim() === '花与剑',
    '收藏物以根层独立弹窗展示，未获得条目保持未知且不提前泄露剧情说明');
    await page.click('#campaignCollectiblesCloseBtn');
    const objectiveHighlightContract = await page.evaluate(async () => {
        const { resolveActiveObjectiveHighlightTiles } = await import('/campaign/runtime/objectiveHighlights.js');
        const unitTile = { q: 0, r: 0, unit: { id: 'escort' } };
        const pointTile = { q: 1, r: 0, unit: null };
        const areaTile = { q: 1, r: -1, unit: null };
        const hiddenTile = { q: -1, r: 0, unit: null };
        const tileMap = new Map([
            ['0,0', unitTile], ['1,0', pointTile], ['1,-1', areaTile], ['-1,0', hiddenTile]
        ]);
        const config = {
            units: [{ id: 'escort' }],
            areas: [{ id: 'exit', tiles: [{ q: 1, r: -1 }, { q: 1, r: 0 }] }],
            objectives: {
                active: { active: true, highlight: { unit: 'escort', tiles: [{ q: 1, r: 0 }], area: 'exit' } },
                hidden: { active: false, highlight: { tiles: [{ q: -1, r: 0 }] } }
            }
        };
        const active = resolveActiveObjectiveHighlightTiles(config, { active: 'active', hidden: 'hidden' }, tileMap);
        unitTile.unit = null;
        hiddenTile.unit = { id: 'escort' };
        const moved = resolveActiveObjectiveHighlightTiles(config, { active: 'active', hidden: 'completed' }, tileMap);
        const ended = resolveActiveObjectiveHighlightTiles(config, { active: 'completed', hidden: 'hidden' }, tileMap);
        return {
            active: active.map(tile => `${tile.q},${tile.r}`).sort(),
            moved: moved.map(tile => `${tile.q},${tile.r}`).sort(),
            ended: ended.length
        };
    });
    R.assert(objectiveHighlightContract.active.join('|') === '0,0|1,-1|1,0'
        && objectiveHighlightContract.moved.join('|') === '-1,0|1,-1|1,0'
        && objectiveHighlightContract.ended === 0,
    '目标提示光圈仅在进行中显示、自动去重并跟随单位移动');
    const storyCommanderContract = await page.evaluate(async () => {
        const { config } = await import('/campaign/content/bloodIris/bi-04-gate.js');
        const { resolveCommanderMount, applyCommanderMount } = await import('/campaign/runtime/storyCommanders.js');
        const { Unit } = await import('/js/Unit.js');
        const { CAMP } = await import('/rules/camps.js');
        const { getCommanderPennantCrop } = await import('/js/renderer.js');
        const createUnit = spec => {
            const mount = resolveCommanderMount(config, spec);
            const tile = { q: 0, r: 0, x: 400, y: 300, unit: null };
            return applyCommanderMount(new Unit('infantry', CAMP.player1, tile, false, spec.id, mount.commander), mount);
        };
        const cato = createUnit(config.units.find(unit => unit.id === 'cato_defender'));
        const captain = createUnit(config.units.find(unit => unit.id === 'petra_gate_guard'));
        const ireneSpec = config.units.find(unit => unit.id === 'irene_courier');
        const irene = createUnit(ireneSpec);
        const evacuationReady = config.triggers.find(trigger => trigger.id === 'east');
        const tunnel = config.interactables.find(it => it.id === 'tunnel');
        const reinforcementWaves = config.triggers.filter(trigger => trigger.id.startsWith('wave_'));
        const reinforcementIds = reinforcementWaves.flatMap(trigger => trigger.do
            .filter(action => action.kind === 'spawnUnits')
            .flatMap(action => action.units.map(unit => unit.id)));
        const inspectAlpha = async source => {
            const image = new Image();
            image.src = source;
            await image.decode();
            const canvas = document.createElement('canvas');
            canvas.width = image.naturalWidth;
            canvas.height = image.naturalHeight;
            const context = canvas.getContext('2d');
            context.drawImage(image, 0, 0);
            const corner = context.getImageData(0, 0, 1, 1).data[3];
            const center = context.getImageData(Math.floor(canvas.width / 2), Math.floor(canvas.height * 0.55), 1, 1).data[3];
            return { width: image.naturalWidth, height: image.naturalHeight, corner, center };
        };
        return {
            cato: { commander: cato.commander, name: cato.getCommanderDisplayName(), portrait: cato.getCommanderPortraitId() },
            captain: { commander: captain.commander, name: captain.getCommanderDisplayName(), portrait: captain.getCommanderPortraitId(), identity: captain.isCommanderUnit },
            irene: { commander: irene.commander, name: irene.getCommanderDisplayName(), portrait: irene.getCommanderPortraitId(), identity: irene.isCommanderUnit },
            ireneGuidance: {
                readyToInvestigate: ireneSpec.canAct === true,
                objectiveNamesUnit: config.objectives.escape.detail.includes('伊蕾妮'),
                singlePlainEntrance: tunnel.unitIds.join() === 'irene_courier' && tunnel.q === 8 && tunnel.r === 0
                    && !config.board.terrain.some(tile => tile.q === 8 && tile.r === 0),
                borderlessLargeCity: config.board.layout === 'borderless'
                    && config.board.cities.some(city => city.camp === 'petra' && city.radius === 2),
                escalatingReinforcements: reinforcementWaves.map(t => t.when[0].turn+1).join() === '3,5,7,9'
                    && reinforcementIds.length === 12 && new Set(reinforcementIds).size === 12,
                identifiesAndHighlights: config.objectives.escape.highlight.tiles.some(t => t.q===tunnel.q && t.r===tunnel.r),
                archivesHighlighted: config.objectives.papers.highlight?.tiles?.length === 3,
                archivesRequireSpecialMovement: config.interactables.filter(item =>
                    ['tax_register', 'garrison_roll', 'family_letters'].includes(item.id)
                    && item.unitIds?.join(',') === 'cato_defender,irene_courier').length === 3
                    && config.interactables.find(item=>item.id==='family_letters').collectibleId === 'bi04_family_letter',
                tunnelInitiallyOff: tunnel.enabled === false,
                unlocksAfterCitywidePreparation: evacuationReady.when.some(c=>c.objective==='papers')
                    && evacuationReady.when.some(c=>c.objective==='beacons')
                    && evacuationReady.do.some(a => a.interactable === 'tunnel' && a.state==='available')
            },
            male: await inspectAlpha('/img/commander_tr/NPC男.webp'),
            female: await inspectAlpha('/img/commander_tr/NPC女.webp'),
            npcPennantCrop: getCommanderPennantCrop(1024, 1536)
        };
    });
    R.assert(storyCommanderContract.cato.commander === 'minister'
        && storyCommanderContract.cato.name === '卡托'
        && storyCommanderContract.cato.portrait === 'minister',
    '剧情将领名字覆盖玩法原型名，同时保留原型技能与立绘');
    R.assert(storyCommanderContract.captain.commander === null
        && storyCommanderContract.captain.name === '守备队长'
        && storyCommanderContract.captain.portrait === 'npcMale'
        && storyCommanderContract.captain.identity,
    '无玩法原型的自创人物仍作为剧情将领挂载');
    R.assert(storyCommanderContract.irene.commander === null
        && storyCommanderContract.irene.name === '伊蕾妮'
        && storyCommanderContract.irene.portrait === 'npcFemale'
        && storyCommanderContract.irene.identity
        && Object.values(storyCommanderContract.ireneGuidance).every(Boolean),
    '《不归城》使用无边大型城市，完成全城准备后才开放伊蕾妮撤离，并由四批援军持续施压');
    R.assert(storyCommanderContract.male.corner === 0 && storyCommanderContract.male.center > 0
        && storyCommanderContract.female.corner === 0 && storyCommanderContract.female.center > 0
        && storyCommanderContract.npcPennantCrop.width === storyCommanderContract.npcPennantCrop.height,
    'NPC 男女战场兜底立绘使用真实透明背景，并以无拉伸的方形裁片绘制先锋旗');
    const collectibleContract = await page.evaluate(async () => {
        const { config } = await import('/campaign/content/bloodIris/bi-05-petra.js');
        const { BLOOD_IRIS_COLLECTIBLES } = await import('/campaign/content/bloodIris/collectibles.js');
        const { resolveInteractableMove } = await import('/campaign/runtime/interactions.js');
        const interaction = config.interactables.find(it=>it.id==='archive_ashes');
        const states = { [interaction.id]: 'available' };
        const exact = resolveInteractableMove(config, states, 'marcus_assault', interaction);
        const wrongUnit = resolveInteractableMove(config, states, 'spear', interaction);
        const adjacent = resolveInteractableMove(config, states, 'marcus_assault', { q: 1, r: 1 });
        return {
            catalogKeepsChapterEvidence: BLOOD_IRIS_COLLECTIBLES.length === 15
                && BLOOD_IRIS_COLLECTIBLES.some(item => item.id === 'bi13_blood_oath_badge')
                && config.collectibles.length === 1
                && config.collectibles[0].id === 'bi05_charred_silk',
            exactSpecialUnitWorks: exact?.allowed === true && exact.item.collectibleId === 'bi05_charred_silk',
            wrongUnitBlocked: wrongUnit?.allowed === false,
            adjacentBlocked: adjacent === null,
            objectiveHighlightsExactPoint: config.objectives.ashes.highlight?.tiles?.some(tile => tile.q === 1 && tile.r === 2)
        };
    });
    R.assert(Object.values(collectibleContract).every(Boolean),
    '第一章灰烬证据仍只能由指定单位精确取得，收藏总表另收录 BI-13 暗红誓章');
    const boardLayoutContract = await page.evaluate(async () => {
        const schema = await import('/campaign/runtime/schema.js');
        const layoutRules = await import('/rules/boardLayout.js');
        const { buildBoardFromConfig } = await import('/campaign/runtime/mapBuilder.js');
        const { getBorderlessVisualGrid, drawVisualFillerTiles } = await import('/js/militaryMap.js');
        const { drawAllBorders } = await import('/js/HexTile.js');

        const legacy = schema.createDefaultLevel();
        delete legacy.board.layout;
        const migrated = schema.normalizeLevel(legacy);
        const classicState = {};
        buildBoardFromConfig(migrated, classicState);

        const borderless = schema.createDefaultLevel();
        borderless.board.layout = 'borderless';
        const borderlessState = {};
        buildBoardFromConfig(borderless, borderlessState);
        const visualGrid = getBorderlessVisualGrid(borderlessState.tiles, borderlessState.tileMap);
        const strokes = [];
        let segmentStart = null;
        let segmentEnd = null;
        const borderContext = {
            beginPath() { segmentStart = null; segmentEnd = null; },
            moveTo(x, y) { segmentStart = [x, y]; },
            lineTo(x, y) { segmentEnd = [x, y]; },
            stroke() { strokes.push([...segmentStart, ...segmentEnd]); },
            strokeStyle: '',
            lineWidth: 0
        };
        drawAllBorders(borderContext, visualGrid.tiles, visualGrid.tileMap);
        const canonicalSegments = strokes.map(([x0, y0, x1, y1]) => [
            `${x0.toFixed(4)},${y0.toFixed(4)}`,
            `${x1.toFixed(4)},${y1.toFixed(4)}`
        ].sort().join('|'));
        const filler = visualGrid.fillers[0];
        const inheritedBefore = filler.currentColor;
        filler.sourceTile.currentColor = '#123456';
        const inheritsDynamicColor = filler.currentColor === '#123456';
        filler.sourceTile.currentColor = inheritedBefore;

        const plainTile = borderlessState.tiles.find(tile => !tile.isCity && !tile.isVillage && tile.terrain === 'plains');
        const makeFillCounter = () => {
            let fills = 0;
            return {
                context: {
                    save() {}, restore() {}, beginPath() {}, moveTo() {}, lineTo() {}, closePath() {},
                    fill() { fills++; },
                    fillStyle: ''
                },
                get fills() { return fills; }
            };
        };
        const flatBase = makeFillCounter();
        plainTile.drawBase(flatBase.context, { drawShadow: false });
        const classicBase = makeFillCounter();
        plainTile.drawBase(classicBase.context);

        const canvas = document.createElement('canvas');
        canvas.width = 1000;
        canvas.height = 750;
        const context = canvas.getContext('2d');
        drawVisualFillerTiles(context, visualGrid.fillers);
        for (const tile of borderlessState.tiles) tile.drawBase(context, { drawShadow: false });
        const covered = [[2, 2], [997, 2], [2, 747], [997, 747]].every(([x, y]) =>
            context.getImageData(x, y, 1, 1).data[3] > 0);

        const validBorderless = schema.createDefaultLevel();
        validBorderless.board.layout = 'borderless';
        validBorderless.units = [{ id: 'edge-unit', type: 'infantry', camp: 'player1', q: 9, r: 0 }];
        const clippedBorderless = structuredClone(validBorderless);
        clippedBorderless.units[0].q = 10;
        const invalidClassic = structuredClone(validBorderless);
        invalidClassic.board.layout = 'hex';

        return {
            legacyDefaultsClassic: migrated.board.layout === 'hex'
                && classicState.boardLayout === 'hex' && classicState.tiles.length === 61,
            realCoordinateCount: layoutRules.getViewportHexCoordinates().length,
            visualCoordinateCount: layoutRules.getViewportHexCoordinates({ includePartial: true }).length,
            realTileCount: borderlessState.tiles.length,
            fillerCount: visualGrid.fillers.length,
            fillersStayVisualOnly: visualGrid.tiles.length === 349
                && visualGrid.fillers.every(tile => !borderlessState.tileMap.has(`${tile.q},${tile.r}`)),
            gridEdgesDrawnOnce: strokes.length === 1122 && new Set(canonicalSegments).size === strokes.length,
            borderlessBasesStayFlat: flatBase.fills === 1 && classicBase.fills === 2,
            inheritsDynamicColor,
            covered,
            fullEdgeCellAccepted: schema.validateLevel(validBorderless).errors.every(message => !message.includes('棋盘之外')),
            clippedCellRejected: schema.validateLevel(clippedBorderless).errors.some(message => message.includes('棋盘之外')),
            classicStillUsesRadius: schema.validateLevel(invalidClassic).errors.some(message => message.includes('棋盘之外'))
        };
    });
    R.assert(boardLayoutContract.legacyDefaultsClassic
        && boardLayoutContract.realCoordinateCount === 277
        && boardLayoutContract.visualCoordinateCount === 349
        && boardLayoutContract.realTileCount === 277
        && boardLayoutContract.fillerCount === 72
        && boardLayoutContract.fillersStayVisualOnly
        && boardLayoutContract.gridEdgesDrawnOnce
        && boardLayoutContract.borderlessBasesStayFlat
        && boardLayoutContract.inheritsDynamicColor
        && boardLayoutContract.covered
        && boardLayoutContract.fullEdgeCellAccepted
        && boardLayoutContract.clippedCellRejected
        && boardLayoutContract.classicStillUsesRadius,
    `棋盘双模式兼容：经典半径不变，无边地图由 277 个真地块和 72 个不可交互假地块铺满画布（${JSON.stringify(boardLayoutContract)}）`);
    const objectiveEditorPage = await newGamePage(browser);
    await objectiveEditorPage.click('#soloGameBtn');
    await objectiveEditorPage.evaluate(() => document.getElementById('editorBtn')?.click());
    await objectiveEditorPage.locator('#editorOverlay').waitFor({ state: 'visible' });
    await objectiveEditorPage.click('.editor-tab[data-tab="board"]');
    R.assert(await objectiveEditorPage.getByText('地图布局', { exact: true }).count() === 1
        && await objectiveEditorPage.getByText('经典六边形', { exact: true }).count() === 1,
    '编辑器默认保留经典六边形布局');
    await objectiveEditorPage.locator('.ed-row').filter({ hasText: '地图布局' }).locator('select').selectOption('borderless');
    R.assert(await objectiveEditorPage.getByText('画布内完整六角格均为可玩地块', { exact: false }).count() === 1
        && await objectiveEditorPage.locator('.ed-row > label').filter({ hasText: /^半径$/ }).count() === 0,
    '编辑器可切换无边军事地图，并隐藏不再生效的半径选项');
    await objectiveEditorPage.getByRole('button', { name: '地名', exact: true }).click();
    const editorCanvas = objectiveEditorPage.locator('#editorCanvas');
    const nameField = objectiveEditorPage.locator('#editorPlaceName');
    await editorCanvas.click();
    await nameField.fill('北市');
    await nameField.press('Enter');
    await nameField.fill('南市');
    await nameField.press('Enter');
    await objectiveEditorPage.keyboard.press('Control+z');
    await editorCanvas.click();
    R.assert(await nameField.inputValue() === '北市', '地名笔刷可独立命名和撤销改名');
    await objectiveEditorPage.getByRole('button', { name: '删除地名' }).click();
    R.assert(await nameField.inputValue() === '', '清除地名后仍可原地重新命名');
    await objectiveEditorPage.click('.editor-tab[data-tab="triggers"]');
    await objectiveEditorPage.getByText('+ 新增目标', { exact: true }).click();
    R.assert(await objectiveEditorPage.getByText('任务提示光圈（仅“进行中”时常驻）', { exact: true }).count() === 1
        && await objectiveEditorPage.getByText('跟随单位', { exact: true }).count() === 1
        && await objectiveEditorPage.getByText('指定位置', { exact: true }).count() === 1
        && await objectiveEditorPage.getByText('命名区域', { exact: true }).count() === 1,
    '编辑器目标页提供单位、位置与区域三类图钉入口');
    await objectiveEditorPage.click('.editor-tab[data-tab="units"]');
    await objectiveEditorPage.getByText('+ 新建剧情将领', { exact: true }).click();
    R.assert(await objectiveEditorPage.getByText('剧情将领身份', { exact: true }).count() === 1
        && await objectiveEditorPage.getByText('剧情名字', { exact: true }).count() === 1
        && await objectiveEditorPage.getByText('玩法原型', { exact: true }).count() === 1
        && await objectiveEditorPage.getByText('人物立绘', { exact: true }).count() === 1,
    '编辑器可创建带可选玩法原型和兜底立绘的剧情将领');
    await objectiveEditorPage.click('.editor-tab[data-tab="meta"]');
    R.assert(await objectiveEditorPage.getByText(/收藏物库/).count() === 1
        && await objectiveEditorPage.getByText('+ 新增收藏物', { exact: true }).count() === 1
        && await objectiveEditorPage.getByText(/调查点不是点击按钮/).count() === 1
        && await objectiveEditorPage.getByText('+ 新增调查点', { exact: true }).count() === 1,
    '编辑器提供 Emoji 收藏物库，并明确调查点必须由指定单位移动到精确地块');
    R.assert(objectiveEditorPage._errors.length === 0,
        `目标提示光圈编辑器无页面异常${objectiveEditorPage._errors.length ? `：${objectiveEditorPage._errors.join(' | ')}` : ''}`);
    await objectiveEditorPage.context().close();
    const timerLifecycle = await page.evaluate(async () => {
        const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
        const { createDefaultLevel } = await import('/campaign/runtime/schema.js');
        const { createTriggerFlow } = await import('/campaign/runtime/triggers.js');
        const { gameState } = await import('/js/state.js');
        const { HexTile } = await import('/js/HexTile.js');
        const { CAMP } = await import('/rules/camps.js');
        const previousState = {
            campaignMode: gameState.campaignMode,
            tiles: gameState.tiles,
            tileMap: gameState.tileMap,
            levelVariables: gameState.levelVariables,
            localPlayerCampKey: gameState.localPlayerCampKey,
            objectiveStates: gameState.objectiveStates
        };
        const level = createDefaultLevel();
        level.variables = [
            { id: 'opening_done', scope: 'level', type: 'boolean', initial: false },
            { id: 'dynamic_done', scope: 'level', type: 'boolean', initial: false },
            { id: 'empty_activation_done', scope: 'level', type: 'boolean', initial: false },
            { id: 'repeat_count', scope: 'level', type: 'number', initial: 0 }
        ];
        level.triggers = [
            {
                id: 'empty_activation_target', enabled: false, once: true,
                when: [],
                do: [{ kind: 'setVariable', variable: 'empty_activation_done', operation: 'set', value: true }]
            },
            {
                id: 'arm_dynamic', enabled: true, once: true,
                when: [],
                do: [
                    { kind: 'setTriggerEnabled', trigger: 'dynamic_timer', enabled: true },
                    { kind: 'setTriggerEnabled', trigger: 'empty_activation_target', enabled: true }
                ]
            },
            {
                id: 'opening_timer', enabled: true, once: true,
                when: [{ kind: 'timer', value: 180 }],
                do: [{ kind: 'setVariable', variable: 'opening_done', operation: 'set', value: true }]
            },
            {
                id: 'dynamic_timer', enabled: false, once: true,
                when: [{ kind: 'timer', value: 180 }],
                do: [{ kind: 'setVariable', variable: 'dynamic_done', operation: 'set', value: true }]
            },
            {
                id: 'arm_repeat', enabled: true, once: false,
                when: [{ kind: 'eventNextIs', value: '__arm_repeat' }],
                do: [{ kind: 'setTriggerEnabled', trigger: 'repeat_timer', enabled: true }]
            },
            {
                id: 'repeat_timer', enabled: false, once: false,
                when: [{ kind: 'timer', value: 180 }],
                do: [{ kind: 'setVariable', variable: 'repeat_count', operation: 'add', value: 1 }]
            }
        ];
        gameState.campaignMode = true;
        gameState.levelVariables = { opening_done: false, dynamic_done: false, empty_activation_done: false, repeat_count: 0 };
        const guardTile = new HexTile(0, 0);
        guardTile.camp = CAMP.player1;
        guardTile.startColor = CAMP.player1.color;
        guardTile.targetColor = CAMP.player1.color;
        guardTile.currentColor = CAMP.player1.color;
        gameState.tiles = [guardTile];
        gameState.tileMap = new Map([['0,0', guardTile]]);
        gameState.localPlayerCampKey = 'player1';
        gameState.objectiveStates = {};
        const flow = createTriggerFlow(level, {
            isActive: () => true,
            isResultShown: () => false,
            showStep: () => {}, showInlineStep: () => {}, setObjectiveStatus: () => {},
            showHint: () => {}, fail: () => {}, win: () => {}
        });

        await sleep(240);
        const waitsForLevelStart = !gameState.levelVariables.opening_done;
        flow.onLevelStarted();
        const emptyActivationWorked = gameState.levelVariables.empty_activation_done;
        await sleep(320);
        const openingAndDynamicWorked = gameState.levelVariables.opening_done && gameState.levelVariables.dynamic_done;

        flow.onAdvance('__arm_repeat');
        await sleep(120);
        flow.onAdvance('__arm_repeat');
        await sleep(120);
        const explicitEnableRestarts = gameState.levelVariables.repeat_count === 0;
        await sleep(180);
        const firedOnce = gameState.levelVariables.repeat_count === 1;
        await sleep(240);
        const consumedUntilReenabled = gameState.levelVariables.repeat_count === 1;
        flow.onAdvance('__arm_repeat');
        await sleep(320);
        const canRearm = gameState.levelVariables.repeat_count === 2;
        flow.dispose();
        Object.assign(gameState, previousState);
        return { waitsForLevelStart, emptyActivationWorked, openingAndDynamicWorked, explicitEnableRestarts, firedOnce, consumedUntilReenabled, canRearm };
    });
    R.assert(Object.values(timerLifecycle).every(Boolean), '空条件触发器启用即执行；计时器支持开场计时、运行中启用、重启与再次装填');
    const factionColorContract = await page.evaluate(async () => {
        const schema = await import('/campaign/runtime/schema.js');
        const diplomacy = await import('/rules/diplomacy.js');
        const camps = await import('/rules/camps.js');
        const legacy = schema.createDefaultLevel();
        legacy.factions[0].color = '#ffaaaa';
        const migrated = schema.normalizeLevel(legacy);
        const invalid = schema.createDefaultLevel();
        invalid.factions[0].color = '#123456';
        const runtime = diplomacy.createDefaultFactions([{
            id: 'player1', name: '测试阵营', color: 'purple', controller: 'human', participatesInTurns: true, active: true
        }]).player1;
        const authoredReserved = diplomacy.createDefaultFactions([{
            id: 'storyGuard', name: '剧情卫队', color: 'white', controller: 'scripted', participatesInTurns: true, active: true
        }]).storyGuard;
        const standard = diplomacy.createStandardFactions({ playerCount: 2, colors: { player1: 'white', player2: 'gray' } });
        const playerColorState = { factions: diplomacy.createStandardFactions({ playerCount: 2 }) };
        const campaignFlagState = { campaignMode: true, factions: diplomacy.createStandardFactions({ playerCount: 2 }) };
        const defaultFlagUrl = playerColorState.factions.player1.flagUrl;
        const validEmojiApplied = diplomacy.setPlayerFactionFlagEmoji(playerColorState, 'player1', '🐉');
        const emojiUrl = playerColorState.factions.player1.flagUrl;
        const recoloredFlag = diplomacy.setPlayerFactionColor(playerColorState, 'player1', 'purple');
        return {
            defaultUsesId: schema.createDefaultLevel().factions[0].color === 'red',
            legacyMigrates: migrated.factions[0].color === 'red',
            arbitraryHexRejected: schema.validateLevel(invalid).errors.some(message => message.includes('颜色选项')),
            runtimeResolved: runtime.colorId === 'purple' && runtime.color === '#d8aaff',
            paletteResolved: camps.getTileColor('purple') === '#d8aaff' && camps.getFlagColors('purple').main === '#9050c8',
            globalPaletteHasSnow: camps.getTileColor('snow') === '#e5edf6',
            playerPaletteHasSeven: camps.PLAYER_FACTION_COLOR_KEYS.length === 7
                && !camps.PLAYER_FACTION_COLOR_KEYS.includes('gray')
                && !camps.PLAYER_FACTION_COLOR_KEYS.includes('white')
                && !camps.PLAYER_FACTION_COLOR_KEYS.includes('snow'),
            cityMarkersAvoidMainFlagColor: camps.FACTION_PALETTE.every(entry => {
                const marker = camps.getCityMarkerColors(entry.id);
                return marker.line !== camps.getFlagColors(entry.id).main;
            }),
            campaignCanUseReservedColors: authoredReserved.colorId === 'white',
            standardRejectsReservedColors: standard.player1.colorId === 'red' && standard.player2.colorId === 'blue',
            standardFlagsUseRuleGeneratedSvg: standard.player1.flagEmoji === '⚜️'
                && standard.player2.flagEmoji === '🛡️'
                && standard.player1.flagUrl?.startsWith('data:image/svg+xml'),
            flagEmojiSetterIsWhitelisted: validEmojiApplied
                && playerColorState.factions.player1.flagEmoji === '🐉'
                && !diplomacy.setPlayerFactionFlagEmoji(playerColorState, 'player1', 'not-an-emoji'),
            campaignRejectsStandardFlagEmoji: !diplomacy.setPlayerFactionFlagEmoji(campaignFlagState, 'player1', '🐉'),
            flagSvgRegeneratesWithColor: recoloredFlag
                && defaultFlagUrl !== emojiUrl
                && emojiUrl !== playerColorState.factions.player1.flagUrl,
            playerSetterRejectsReservedColors: diplomacy.setPlayerFactionColor(playerColorState, 'player1', 'gray') === false
                && diplomacy.setPlayerFactionColor(playerColorState, 'player1', 'white') === false
                && diplomacy.setPlayerFactionColor(playerColorState, 'player1', 'purple') === true
        };
    });
    R.assert(Object.values(factionColorContract).every(Boolean), '规则层统一解析全局调色板，普通旗帜色盘开放七种颜色');
    const flagWindContract = await page.evaluate(async () => {
        const flags = await import('/js/flagRenderer.js');
        const rendererSource = await fetch('/js/flagRenderer.js').then(response => response.text());
        return {
            clear: flags.getFlagWindStrength('clear'),
            rain: flags.getFlagWindStrength('rain'),
            fog: flags.getFlagWindStrength('fog'),
            wind: flags.getFlagWindStrength('wind'),
            gravitySag: flags.FLAG_CLOTH_PHYSICS.gravitySag,
            windFlattening: flags.FLAG_CLOTH_PHYSICS.windFlattening,
            usesCommandSash: rendererSource.includes('commandSashMask'),
            hasNoStarOverlay: !rendererSource.includes('starMask')
        };
    });
    R.assert(flagWindContract.clear === 0.7 && flagWindContract.rain === 0.7
        && flagWindContract.fog === 0.7 && flagWindContract.wind === 1.5
        && flagWindContract.gravitySag === 0.1 && flagWindContract.windFlattening === 0.22
        && flagWindContract.usesCommandSash && flagWindContract.hasNoStarOverlay,
    '旗帜保持风力与重力效果；将领旗使用右上斜向绶带且不再叠加五角星');
    const flagArtworkContract = await page.evaluate(async () => {
        const readTextMetrics = async url => {
            const source = await fetch(url).then(response => response.text());
            const text = new DOMParser().parseFromString(source, 'image/svg+xml').querySelector('text');
            return { size: Number(text?.getAttribute('font-size')), y: Number(text?.getAttribute('y')) };
        };
        return {
            kingdom: await readTextMetrics('/img/flags/aurelia-kingdom.svg'),
            regency: await readTextMetrics('/img/flags/aurelia-regency.svg'),
            petra: await readTextMetrics('/img/flags/petra-autonomy.svg'),
            targets: await readTextMetrics('/img/flags/training-targets.svg')
        };
    });
    R.assert(['kingdom', 'regency', 'targets'].every(key => flagArtworkContract[key].size === 380
        && flagArtworkContract[key].y === 420)
        && flagArtworkContract.petra.size === 230 && flagArtworkContract.petra.y === 237,
    '现有旗帜徽章统一放大并下移基线，保持视觉居中');
    const flagLayoutContract = await page.evaluate(async () => {
        const { UNIT_FLAG_LAYOUT, CITY_FLAG_LAYOUT } = await import('/js/flagLayout.js');
        return { unit: UNIT_FLAG_LAYOUT, city: CITY_FLAG_LAYOUT };
    });
    R.assert(
        flagLayoutContract.unit.width === 15 && flagLayoutContract.unit.height === 10
            && flagLayoutContract.unit.poleX === -15
            && flagLayoutContract.city.width === 24 && flagLayoutContract.city.height === 16
            && flagLayoutContract.city.poleTopOffset === -18
            && flagLayoutContract.city.clothOffsetY === 1
            && flagLayoutContract.city.width > flagLayoutContract.unit.width,
        '城市旗与部队旗均保持 3:2；城市旗更大，部队旗杆贴近血条左缘'
    );
    const flagBatchContract = await page.evaluate(async () => {
        const { gameState } = await import('/js/state.js');
        const { ctx } = await import('/js/config.js');
        const { getCanvasPixelRatio, resizeBoardCanvas } = await import('/js/canvasRuntime.js');
        const flags = await import('/js/flagRenderer.js');
        const faction = gameState.factions.player1;
        const tiles = Array.from({ length: 50 }, (_, index) => {
            const tile = {
                id: `stress-tile-${index}`,
                x: 80 + (index % 10) * 82,
                y: 120 + Math.floor(index / 10) * 105,
                isCity: false,
                isVillage: false,
                unit: null
            };
            tile.unit = { id: `stress-unit-${index}`, camp: faction, tile, commander: null };
            return tile;
        });
        const state = { tiles, factions: gameState.factions, weather: 'wind' };
        const prototype = WebGL2RenderingContext.prototype;
        const original = prototype.drawElementsInstanced;
        let drawCalls = 0;
        let instances = 0;
        let drawnContext;
        prototype.drawElementsInstanced = function (...args) {
            drawCalls++;
            instances += Number(args[4]) || 0;
            drawnContext = this;
            return original.apply(this, args);
        };
        const ratio = getCanvasPixelRatio();
        try {
            flags.drawBattlefieldFlags(ctx, state, performance.now());
            const initial = { drawCalls, instances, gl: drawnContext };
            resizeBoardCanvas(ratio * 1.5);
            flags.drawBattlefieldFlags(ctx, state, performance.now());
            const [x, y, width, height] = drawnContext?.getParameter(drawnContext.VIEWPORT) ?? [];
            return {
                drawCalls: initial.drawCalls,
                instances: initial.instances,
                collected: flags.collectBattlefieldFlags(state, performance.now()).length,
                resizedInPlace: drawCalls === initial.drawCalls + 1 && initial.gl === drawnContext
                    && x === 0 && y === 0 && width === ctx.canvas.width && height === ctx.canvas.height
                    && drawnContext.drawingBufferWidth === width && drawnContext.drawingBufferHeight === height
            };
        } finally {
            prototype.drawElementsInstanced = original;
            resizeBoardCanvas(ratio);
        }
    });
    R.assert(flagBatchContract.collected === 50 && flagBatchContract.instances === 50 && flagBatchContract.drawCalls === 1,
        `50 面部队旗保持单次 WebGL 实例化绘制（draw=${flagBatchContract.drawCalls}, instances=${flagBatchContract.instances}）`);
    R.assert(flagBatchContract.resizedInPlace, '棋盘分辨率变化后，旗帜在同一个 WebGL 上下文中按新像素尺寸重绘');
    if (await page.locator('.campaign-level-card').count() === 0) {
        R.ok('正式关卡尚未录入，按当前开发阶段改测战役编辑器基础设施');
        await page.click('#campaignBackBtn');
        await page.evaluate(() => document.getElementById('editorBtn')?.click());
        await page.locator('#editorOverlay').waitFor({ state: 'visible' });
        await page.click('.editor-tab[data-tab="meta"]');
        R.assert(await page.getByText('本关开放机制', { exact: true }).count() === 1, '编辑器提供关卡机制开关');
        await page.click('.editor-tab[data-tab="factions"]');
        R.assert(await page.getByText('初始外交关系（双向）', { exact: true }).count() === 1, '编辑器提供双向外交配置');
        await page.click('.editor-tab[data-tab="meta"]');
        R.assert(await page.getByText(/联盟共享视野/).count() >= 1, '联盟共享视野为独立开关');
        await page.click('.editor-tab[data-tab="triggers"]');
        await page.getByText('+ 新增触发器', { exact: true }).click();
        R.assert(await page.getByText('指定单位/单位组移动到指定地块', { exact: true }).count() >= 1, '触发器编辑器提供单位进入指定地块条件');
        const infrastructure = await page.evaluate(async () => {
            const schema = await import('/campaign/runtime/schema.js');
            const diplomacy = await import('/rules/diplomacy.js');
            const mechanics = await import('/rules/mechanics.js');
            const level = schema.createDefaultLevel();
            const validation = schema.validateLevel(level);
            const state = { diplomacy: diplomacy.createDefaultDiplomacy(), mechanics: mechanics.createDefaultMechanics() };
            const change = diplomacy.setRelation(state, 'player1', 'neutral', 'enemy');
            const triggers = await import('/campaign/runtime/triggers.js');
            const { gameState } = await import('/js/state.js');
            const flowLevel = schema.createDefaultLevel();
            flowLevel.units = [{ id: 'centurion', type: 'infantry', camp: 'player1', q: -1, r: 0 }];
            flowLevel.steps = { centurionAtGate: { mode: 'character', text: '终于到了。', speaker: { name: '百夫长', portrait: 'centurion' }, next: null } };
            flowLevel.objectives = {
                takeCity: { title: '攻占主城', detail: '', active: true, main: true },
                holdCity: { title: '防守主城', detail: '', active: false, main: true }
            };
            flowLevel.triggers = [{
                id: 'centurion-enters-city', once: true,
                when: [{ kind: 'unitMovesToTile', target: { unit: 'centurion' }, q: 0, r: 0 }],
                do: [
                    { kind: 'showStep', step: 'centurionAtGate' },
                    { kind: 'setObjectiveStatus', objective: 'takeCity', status: 'completed' },
                    { kind: 'setObjectiveStatus', objective: 'holdCity', status: 'active' }
                ]
            }];
            const shownSteps = [];
            const changedObjectives = [];
            let wins = 0;
            gameState.tiles = [{ unit: { id: 'centurion', camp: diplomacy.campFromKey('player1'), hp: 1 }, camp: diplomacy.campFromKey('player1') }];
            gameState.localPlayerCampKey = 'player1';
            gameState.objectiveStates = { takeCity: 'active', holdCity: 'hidden' };
            const flow = triggers.createTriggerFlow(flowLevel, {
                isActive: () => true,
                isResultShown: () => false,
                showStep: id => shownSteps.push(id),
                setObjectiveStatus: (id, status) => { gameState.objectiveStates[id] = status; changedObjectives.push(`${id}:${status}`); },
                hideGuidance: () => {}, showHint: () => {}, fail: () => {}, win: () => { wins++; }, getStepId: () => ''
            });
            flow.dispatch('tileSelected', { unitId: 'centurion', q: 0, r: 0 });
            const ignoredNonMove = shownSteps.length === 0;
            flow.dispatch('unitMoved', { unitId: 'centurion', q: 0, r: 0 });
            return {
                schemaOk: validation.errors.length === 0,
                symmetric: change?.previous === 'neutral' && diplomacy.getRelation(state, 'neutral', 'player1') === 'enemy',
                alliedVisionDefault: mechanics.isMechanicEnabled(state, 'alliedVision'),
                cardDefault: mechanics.isMechanicEnabled(state, 'tacticalCards'),
                flowSchemaOk: schema.validateLevel(flowLevel).errors.length === 0,
                ignoredNonMove,
                movementTriggerWorked: shownSteps[0] === 'centurionAtGate'
                    && changedObjectives.join(',') === 'takeCity:completed,holdCity:active'
                    && gameState.objectiveStates.holdCity === 'active'
                    && wins === 0
            };
        });
        R.assert(infrastructure.schemaOk, '新版默认 Schema 可直接编译');
        R.assert(infrastructure.symmetric, '外交修改保持双向对称');
        R.assert(!infrastructure.alliedVisionDefault && infrastructure.cardDefault, '机制默认值正确（共享视野关、对策卡开）');
        R.assert(infrastructure.flowSchemaOk, 'AoE 式“单位移动到地块→对白→切换主要目标”配置可通过校验');
        R.assert(infrastructure.ignoredNonMove && infrastructure.movementTriggerWorked, '移动事件条件只响应实际移动，并按动作顺序显示对白、完成旧目标、启用新目标');
        R.assert(page._errors.length === 0, `编辑器基础设施无页面异常${page._errors.length ? `：${page._errors.join(' | ')}` : ''}`);
        await page.context().close();
        return R.summary();
    }
    if (await page.locator('#rainCityLevelBtn').count() === 0) {
        R.assert((await page.textContent('.campaign-level-card')).includes('花与剑'), '战役大厅展示当前正式教学关《花与剑》');
        R.assert(await page.locator('.campaign-start-btn').count() === 0, '关卡卡片直接进入战役，不再渲染重复的进入按钮');
        const { passed, failures } = await page.evaluate(exerciseIris);
        R.assert(!failures.length && passed.length === 25, '四章主线、分支、限时加星和两种结局均可到达 ' + JSON.stringify(failures));
        const sequentialLock = await page.evaluate(async () => {
            const storageKey = 'bladesOfHex.campaign.bloodIris';
            const { refreshCampaignLobbyProgress } = await import('/campaign/lobby.js');
            const { writeCampaignProfile } = await import('/js/playerProfile.js');
            writeCampaignProfile(storageKey, {});
            refreshCampaignLobbyProgress();
            const first = document.getElementById('bi-t1-sheathLevelBtn');
            const second = document.getElementById('bi-02-flagLevelBtn');
            const initiallyLocked = !first.disabled && second.disabled
                && document.getElementById('bi-02-flagRating')?.textContent === '🔒';

            writeCampaignProfile(storageKey, {
                completedScenarioIds: ['bi-t1-sheath'],
                scenarioStars: { 'bi-t1-sheath': 1 },
                bestStars: 1
            });
            refreshCampaignLobbyProgress();
            return {
                initiallyLocked,
                secondUnlockedAtOneStar: !second.disabled,
                thirdStillLocked: document.getElementById('bi-t3-mountainLevelBtn')?.disabled === true
            };
        });
        R.assert(sequentialLock.initiallyLocked
            && sequentialLock.secondUnlockedAtOneStar
            && sequentialLock.thirdStillLocked,
        '关卡按目录顺序逐关解锁：首关开放，前一关至少一星后仅开放下一关');
        await page.evaluate(async () => {
            const { writeCampaignProfile } = await import('/js/playerProfile.js');
            const { refreshCampaignLobbyProgress } = await import('/campaign/lobby.js');
            writeCampaignProfile('bladesOfHex.campaign.bloodIris', {
                completedScenarioIds: ['bi-t1-sheath'],
                scenarioStars: { 'bi-t1-sheath': 1 },
                bestStars: 1,
                collectibleIds: ['bi05_charred_silk']
            });
            refreshCampaignLobbyProgress();
        });
        await page.click('#campaignCollectiblesBtn');
        await page.locator('.campaign-collectible-slot.is-unlocked').hover();
        R.assert((await page.textContent('#campaignCollectibleDetailName')).trim().includes('焦黑帛书残片')
            && (await page.textContent('#campaignCollectibleDetailDescription')).includes('君侧之人'),
        '已获得收藏物以 Emoji 陈列，悬停可查看剧情说明');
        await page.click('#campaignCollectiblesCloseBtn');
        const perScenarioProgress = await page.evaluate(async () => {
            const { readProgress, saveVictory } = await import('/campaign/progress.js');
            const { writeCampaignProfile } = await import('/js/playerProfile.js');
            const key = '__campaign_progress_contract__';
            writeCampaignProfile(key, {});
            saveVictory(key, 'first', 3);
            saveVictory(key, 'second', 1);
            const progress = readProgress(key);
            writeCampaignProfile(key, {});
            return progress.scenarioStars;
        });
        R.assert(perScenarioProgress.first === 3 && perScenarioProgress.second === 1,
            '每个关卡分别保存最佳星级，解锁判断不会误用整部传记的最高分');
        await page.evaluate(async () => {
            const { writeStandardFlagPreference } = await import('/js/playerProfile.js');
            writeStandardFlagPreference('player1', { colorId: 'purple', emoji: '🐉' });
        });
        await page.click('.campaign-level-card');
        await waitFor(() => page.evaluate(async () => {
            const { gameState } = await import('/js/state.js');
            return gameState.campaignMode && gameState.scenarioId === 'bi-t1-sheath' && gameState.tiles.length > 0;
        }), 10000, '《花与剑》加载');
        const campaignFlagLock = await page.evaluate(async () => {
            const { gameState } = await import('/js/state.js');
            const faction = gameState.factions.player1;
            return faction?.flagUrl === 'img/flags/aurelia-kingdom.svg' && !faction.flagEmoji;
        });
        R.assert(campaignFlagLock, '战役模式忽略标准对局的本地旗帜偏好，强制使用关卡指定剧情旗帜');
        await page.waitForSelector('#campaignObjectivePanel[open] #campaignMissionBrief');
        R.assert(!await page.isVisible('#turnTransitionOverlay') && !await page.isVisible('#missionClose')
            && !await page.isVisible('#tutorialCoach') && await page.isVisible('#missionContinue'),
        '进入关卡直接打开棋盘战前简报，不另设遮罩和提前播放对白');
        await page.keyboard.press('Escape');
        await page.keyboard.press('e');
        await page.click('#missionContinue');
        R.assert(await page.isVisible('#missionGroups') && !await page.isVisible('#campaignMissionBrief')
            && !await page.isVisible('#tutorialCoach') && await page.locator('#missionGroups .mission-entry').count() === 3
            && await page.evaluate(async () => (await import('/js/state.js')).gameState.turnCounter === 0),
        '第一次继续显示本关初始任务，阅读期间不会误结束回合');
        R.assert(await page.locator('#missionGroups .mission-reward').count() === 2
            && (await page.innerText('[data-objective="star_bell"] .mission-metric')).includes('14 轮')
            && await page.locator('.mission-clock, #campaignObjectiveRound, #missionRemaining').count() === 0,
        '次要目标注明加星条件，面板和胶囊均无全局倒计时');
        await page.click('#missionContinue');
        await page.locator('#campaignObjectivePanel').waitFor({state:'hidden'});
        await waitFor(() => page.evaluate(() => document.getElementById('campaignSpeakerCard')?.classList.contains('show')), 5000, '开场计时对白');
        R.assert((await page.textContent('#campaignSpeakerName')).trim() === '马库斯', '《花与剑》开场正确显示马库斯对白');
        // 以棋盘外框为准，避免画布和胶囊一起滚动时漏检。
        const pillBounds = () => page.locator('#campaignObjectiveHud').evaluate(el => {
            const board = document.getElementById('canvasStage').getBoundingClientRect();
            const pill = el.getBoundingClientRect();
            return { right: board.right - pill.right, top: pill.top - board.top, width: pill.width, height: pill.height };
        });
        const initialBox = await pillBounds();
        async function checkNotice(kind, message, title) {
            const current = page.locator('#campaignObjectiveHud' + (kind ? `[data-notice="${kind}"]` : ':not([data-notice])'));
            await current.getByText(title, { exact: true }).waitFor({ timeout: 7000 });
            const box = await pillBounds();
            R.assert(await current.locator('.mission-overline').innerText() === message
                && await current.locator('#campaignObjectiveTitle').innerText() === title
                && await current.locator('.mission-lifetime').count() === 0
                && await current.locator('.mission-mark').count() === (kind === 'completed' || kind === 'failed' ? 1 : 0)
                && Math.abs(box.right) <= 1 && box.top >= 9 && box.top <= 12
                && Object.keys(initialBox).every(key => Math.abs(initialBox[key] - box[key]) < 1),
            `「${message} · ${title}」独立显示，胶囊位置和尺寸保持不变`);
        }
        await checkNotice('primary', '新的主要任务目标', '选中提图斯');
        const openingCharacterPresentation = await page.evaluate(async () => {
            const { gameState } = await import('/js/state.js');
            const severus = gameState.tileMap.get('0,-4')?.unit;
            const marcus = gameState.tileMap.get('0,-3')?.unit;
            const portrait = document.getElementById('campaignSpeakerPortrait');
            await portrait.decode();
            return {
                marcusPortraitLoaded: portrait.naturalWidth > 0 && decodeURI(portrait.src).endsWith('/img/commander/百夫长.webp'),
                severusOnAwardPlatform: severus?.id === 'severus_regent'
                    && severus.commander === 'advisor' && severus.getCommanderDisplayName() === '塞维鲁' && severus.canAct === false,
                storyNamesApplied: marcus?.commander === 'centurion' && marcus.getCommanderDisplayName() === '马库斯'
            };
        });
        R.assert(openingCharacterPresentation.marcusPortraitLoaded
            && openingCharacterPresentation.severusOnAwardPlatform
            && openingCharacterPresentation.storyNamesApplied,
        '人物立绘按玩法原型加载，马库斯与塞维鲁使用剧情名字覆盖原型名');
        const card = await page.evaluate(async () => {
            const avatar = document.getElementById('emblemP1');
            await avatar.decode();
            const flag = document.getElementById('campFlagPreview1');
            const gl = flag.getContext('webgl2');
            return {
                avatar: avatar.alt === '马库斯' && decodeURI(avatar.src).endsWith('/commander_tr/百夫长.webp')
                    && getComputedStyle(avatar).display !== 'none'
                    && getComputedStyle(document.querySelector('#campCard1 .camp-emblem-text')).display === 'none',
                resolution: flag.width >= flag.clientWidth * Math.max(2, devicePixelRatio)
                    && flag.height >= flag.clientHeight * Math.max(2, devicePixelRatio)
                    && (!gl || (gl.drawingBufferWidth === flag.width && gl.drawingBufferHeight === flag.height))
            };
        });
        R.assert(card.avatar, '战役阵营卡显示马库斯的透明头像，隐藏默认阵营简称');
        R.assert(card.resolution, '信息卡旗帜按独立像素倍率绘制，WebGL 缓冲区与画布分辨率一致');
        const campaignInfo = await page.evaluate(() => ({
            chronicle: document.getElementById('campaignInfoChronicle')?.textContent.trim(),
            chapter: document.getElementById('campaignInfoChapter')?.textContent.trim(),
            level: document.getElementById('campaignInfoLevel')?.textContent.trim()
        }));
        R.assert(campaignInfo.chronicle === '染血的鸢尾花'
            && campaignInfo.chapter === '花旗向东'
            && campaignInfo.level === 'BI-T1 花与剑', '局内信息卡按“传记 · 章节 / 编号 关名”显示且不重复编号');

        await page.click('#factionListBtn');
        const factionListPresentation = await page.evaluate(() => {
            const rows = [...document.querySelectorAll('.faction-list-row')];
            const images = [...document.querySelectorAll('.faction-list-flag-image')];
            return {
                visible: document.getElementById('factionListOverlay')?.classList.contains('show'),
                noUnusedFooter: !document.querySelector('.faction-list-note'),
                noEmptyNotes: document.querySelectorAll('.faction-list-meta').length === 0,
                relationLabels: [...document.querySelectorAll('.faction-list-relation')].map(item => item.textContent.trim()),
                flagSizes: images.map(image => {
                    const style = getComputedStyle(image.parentElement);
                    const rect = image.parentElement.getBoundingClientRect();
                    return {
                        width: Math.round(rect.width), height: Math.round(rect.height),
                        naturalRatio: image.naturalWidth / image.naturalHeight,
                        borderRadius: style.borderRadius
                    };
                }),
                rowCount: rows.length
            };
        });
        R.assert(factionListPresentation.visible
            && factionListPresentation.noUnusedFooter
            && factionListPresentation.noEmptyNotes
            && factionListPresentation.rowCount === 2
            && factionListPresentation.relationLabels.includes('👤 自身')
            && factionListPresentation.relationLabels.includes('👊 敌对')
            && factionListPresentation.flagSizes.every(flag => flag.width === 42 && flag.height === 28
                && flag.naturalRatio === 1.5 && flag.borderRadius === '0px'),
        '阵营列表隐藏空备注并显示外交 emoji；SVG 旗帜以无圆角 3:2 大尺寸呈现');
        await page.click('#factionListClose');

        await checkNotice('secondary', '新的次要任务目标', '替家人领一张存根');
        await checkNotice('secondary', '新的次要任务目标', '十四轮内列队');
        await checkNotice(null, '任务目标', '选中提图斯');

        const stacked = await page.evaluate(async () => {
            const { showTargetingBanner, notify } = await import('/js/state.js');
            showTargetingBanner('请选择目标');
            notify('自己操作的提示', 'warn');
            await new Promise(resolve => setTimeout(resolve, 400));
            const rect = id => document.getElementById(id).getBoundingClientRect();
            const board = rect('gameCanvas'), pill = rect('campaignObjectiveHud');
            const target = rect('cardTargetingBanner'), message = rect('notificationBanner');
            return Math.abs(pill.right - board.right) <= 2 && pill.top > board.top && pill.top - board.top <= 12
                && target.top >= pill.bottom && message.top >= target.bottom;
        });
        R.assert(stacked, '任务胶囊常驻棋盘右上角，选取目标和普通通知在下方依次排列');
        await page.evaluate(async () => {
            const { hideTargetingBanner, dismissToast } = await import('/js/state.js');
            hideTargetingBanner();
            dismissToast();
        });
        await page.click('#campaignObjectiveHud');
        const panel = page.locator('#campaignObjectivePanel');
        R.assert(await panel.evaluate(el => {
            const seal = document.querySelector('#campaignObjectiveHud .mission-seal');
            const badge = seal.getBoundingClientRect();
            const board = el.getBoundingClientRect();
            const frames = el.getAnimations()[0]?.effect.getKeyframes();
            if (!frames?.[0].clipPath?.startsWith('circle(')) return false;
            const [r, x, y] = frames[0].clipPath.match(/[\d.]+(?=px)/g).map(Number);
            const end = parseFloat(frames.at(-1).clipPath.slice(7));
            return Math.abs(x + board.left - badge.left - badge.width / 2) < 1
                && Math.abs(y + board.top - badge.top - badge.height / 2) < 1
                && Math.abs(r - badge.width / 2) < 1
                && el.style.getPropertyValue('--mission-rim') === getComputedStyle(seal).borderTopColor
                && [0, board.width].every(u => [0, board.height].every(v => Math.hypot(x - u, y - v) <= end));
        }), '任务遮罩从徽章边框原位展开，沿用徽章颜色并覆盖棋盘四角');
        R.assert(!await page.isVisible('#missionContinue') && await page.isVisible('#missionClose')
            && await page.isVisible('#missionGroups') && !await page.isVisible('#campaignMissionBrief'),
        '手动重开直接显示目标，恢复普通关闭和页签浏览');
        R.assert(await panel.evaluate(el => {
            const board = document.getElementById('gameCanvas').getBoundingClientRect();
            const sheet = el.getBoundingClientRect();
            return el.open && ['top','right','bottom','left'].every(key => Math.abs(sheet[key] - board[key]) <= 2)
                && [...el.querySelectorAll('.mission-group')].map(g => g.dataset.kind).join(',') === 'main,secondary'
                && !el.querySelector('[data-objective="practice"]')
                && getComputedStyle(document.getElementById('tutorialOverlay')).visibility === 'hidden';
        }), '任务遮罩贴合棋盘，临时收起对白，按主次排列已揭晓目标');
        await page.click('#missionBriefToggle');
        R.assert(await page.isVisible('#campaignMissionBrief') && !await page.isVisible('#missionGroups')
            && (await page.innerText('#campaignMissionBrief')).includes('提图斯'), '关卡简报可独立查阅');
        await page.keyboard.press('ArrowLeft');
        R.assert(await page.isVisible('#missionGroups') && !await page.isVisible('#campaignMissionBrief'), '键盘可切回目标页签');
        await page.keyboard.press('Escape');
        await panel.waitFor({ state: 'hidden', timeout: 2000 });

        // 开场三页，真实点击提图斯，随后用游戏合法移动和攻击列表完成合练。
        await advanceCampaignDialogue(page);
        await advanceCampaignDialogue(page);
        await advanceCampaignDialogue(page);
        await clickTile(page, -3, 3);
        await sleep(260);
        const selectionFlagPresentation = await page.evaluate(() => {
            const image = document.querySelector('.selection-hud-flag:not(.selection-hud-flag-color)');
            if (!image) return null;
            const style = getComputedStyle(image);
            const rect = image.getBoundingClientRect();
            return {
                width: Math.round(rect.width), height: Math.round(rect.height),
                naturalRatio: image.naturalWidth / image.naturalHeight,
                borderRadius: style.borderRadius,
                objectFit: style.objectFit
            };
        });
        R.assert(selectionFlagPresentation?.width === 27 && selectionFlagPresentation?.height === 18
            && selectionFlagPresentation?.naturalRatio === 1.5
            && selectionFlagPresentation?.borderRadius === '0px'
            && selectionFlagPresentation?.objectFit === 'contain',
        '左上角属性栏直接使用原始 900×600 SVG，保持无圆角 3:2 矢量显示');
        await checkNotice('completed', '任务目标已完成', '选中提图斯');
        await checkNotice('primary', '新的主要任务目标', '让提图斯走到木桩旁');
        await checkNotice(null, '任务目标', '让提图斯走到木桩旁');
        await page.click('#campaignObjectiveHud');
        R.assert(await panel.evaluate(el => {
            const entry = el.querySelector('[data-objective="lesson"][data-status="completed"] h4');
            return entry && getComputedStyle(entry).textDecorationLine.includes('line-through')
                && el.querySelector('[data-objective="practice"][data-status="active"]')
                && !el.querySelector('.mission-list button');
        }), '完成目标保留并划掉，新的目标可读，列表无常驻高亮开关');
        await page.click('#missionClose');
        await panel.waitFor({ state: 'hidden', timeout: 2000 });
        const drill = await page.evaluate(playDrill);
        R.assert(drill.moves > 30 && drill.shots >= 5 && drill.step.includes('A-411'),
            '三阶段校场演习通过实际寻路、攻击和换轮进入授章仪式');
        await sleep(300);
        R.assert((await page.textContent('#campaignSpeakerName')).trim()==='塞维鲁'
            && await page.locator('#campaignSpeakerPortrait').evaluate(img=>img.naturalWidth>0),
            '授章仪式显示塞维鲁及其立绘');
        for(let i=0;i<6;i++) await advanceCampaignDialogue(page);
        await waitFor(() => page.evaluate(() => document.getElementById('campaignResultOverlay')?.classList.contains('show')), 5000, '《花与剑》完成结算');
        R.assert((await page.textContent('#campaignResultTitle')).includes('花与剑'), '《花与剑》可按教学路径完整通关');
        R.assert(!/导出|AI 复盘/.test(await page.innerText('#campaignResultOverlay'))
            && await page.locator('#victoryOverlay #exportMatchLogBtn').count() === 1,
        '战役结算移除日志导出，标准对局保留入口');
        await page.click('#campaignMatchStatsBtn');
        await page.locator('#matchStatsOverlay.show #matchStatsSummary').waitFor({ state: 'visible', timeout: 3000 });
        R.assert((await page.innerText('#matchStatsSummary')).length > 0,
            '战役结算可打开本局复盘统计');
        await page.click('#matchStatsCloseBtn');
        await page.click('#campaignRetryBtn');
        await page.waitForSelector('#campaignObjectivePanel[open] #campaignMissionBrief', { timeout: 8000 });
        R.assert(await page.isVisible('#missionContinue') && !await page.isVisible('#missionGroups')
            && await page.innerText('#missionStep') === '1 / 2' && !await page.isVisible('#tutorialCoach'),
        '重新挑战从战前简报开始，不沿用上局任务记录');
        await page.click('#missionContinue');
        R.assert(await page.locator('#missionGroups [data-status="completed"]').count() === 0,
            '新一局只展示本局的任务进度');
        await page.click('#missionContinue');
        await panel.waitFor({ state: 'hidden', timeout: 2000 });
        await page.waitForSelector('#campaignSpeakerCard.show');
        const standardTopbarAfterCampaign = await page.evaluate(async () => {
            (await import('/js/campaignController.js')).stopCampaignRuntime();
            const state = await import('/js/state.js');
            const { updateUI } = state;
            state.resetGameState();
            state.configureSkirmishState({
                playerCount: 2,
                controllers: { player1: 'human', player2: 'ai' }
            });
            updateUI();
            const display = id => getComputedStyle(document.getElementById(id)).display;
            const twoPlayer = {
                campaign: display('campaignInfoBar'),
                p1: display('campCard1'), p2: display('campCard2'), p3: display('campCard3'),
                campaignFieldsCleared: ['campaignInfoChronicle', 'campaignInfoChapter', 'campaignInfoLevel']
                    .every(id => document.getElementById(id).textContent === '')
            };
            state.configureSkirmishState({
                playerCount: 3,
                controllers: { player1: 'human', player2: 'ai', player3: 'ai' }
            });
            state.gameState.isThreePlayer = true;
            updateUI();
            const threePlayer = {
                campaign: display('campaignInfoBar'),
                p1: display('campCard1'), p2: display('campCard2'), p3: display('campCard3')
            };
            return { twoPlayer, threePlayer };
        });
        R.assert(standardTopbarAfterCampaign.twoPlayer.campaign === 'none'
            && standardTopbarAfterCampaign.twoPlayer.campaignFieldsCleared
            && standardTopbarAfterCampaign.twoPlayer.p1 !== 'none'
            && standardTopbarAfterCampaign.twoPlayer.p2 !== 'none'
            && standardTopbarAfterCampaign.twoPlayer.p3 === 'none'
            && standardTopbarAfterCampaign.threePlayer.campaign === 'none'
            && standardTopbarAfterCampaign.threePlayer.p1 !== 'none'
            && standardTopbarAfterCampaign.threePlayer.p2 !== 'none'
            && standardTopbarAfterCampaign.threePlayer.p3 !== 'none',
        '退出战役后清除标题栏，标准双人/三人对局恢复对应阵营信息卡');
        R.assert(page._errors.length === 0, `当前正式教学关启动无页面异常${page._errors.length ? `：${page._errors.join(' | ')}` : ''}`);
        await page.context().close();
        return R.summary();
    }

    R.assert((await page.textContent('#rainCityLevelBtn')).includes('雨幕下的孤城'), '二级菜单展示具体关卡');

    await page.click('#rainCityLevelBtn');
    await waitFor(() => page.evaluate(async () => {
        const { gameState } = await import('/js/state.js');
        return gameState.campaignMode && gameState.scenarioId === 'rain-city' && gameState.tiles.length > 0;
    }), 10000, '雨幕下的孤城加载');
    R.assert(await page.locator('#campaignObjectiveHud').evaluate(el => el.classList.contains('show')), '局内任务 HUD 已显示');
    R.assert((await page.textContent('#campaignObjectiveTitle')).trim() === '突破城门', '初始主目标正确');

    await clickVisibleButton(page, '进入雨幕');
    await clickVisibleButton(page, '查看主将');
    await sleep(260);
    await clickTile(page, -2, 0);
    await clickVisibleButton(page, '使用疗愈');
    await sleep(260);

    const cardPoint = await page.evaluate(() => {
        const canvas = document.getElementById('cardCanvas');
        const rect = canvas.getBoundingClientRect();
        return { x: rect.left + 30, y: rect.top + rect.height - 65 };
    });
    await page.mouse.click(cardPoint.x, cardPoint.y);
    await clickTile(page, -2, 0);
    await waitFor(() => page.evaluate(async () => (await import('/js/state.js')).gameState.campaignPhase === 'approach'), 4000, '疗愈结算');

    await clickTile(page, -2, 0);
    await clickTile(page, -1, 0);
    await waitFor(() => page.evaluate(async () => (await import('/js/state.js')).gameState.campaignPhase === 'skill'), 4000, '进入森林');

    const skillButton = page.locator('#canvasActionButtons button');
    await skillButton.dblclick();
    await waitFor(() => page.evaluate(async () => (await import('/js/state.js')).gameState.campaignPhase === 'duelCenturion'), 4000, '百夫长战前对白');
    await waitFor(() => page.evaluate(() => document.getElementById('campaignSpeakerCard')?.classList.contains('show')), 2000, '人物立绘卡入场');
    R.assert(await page.locator('#campaignSpeakerCard').evaluate(el => el.classList.contains('show')), '人物对白显示左侧将领立绘卡');
    R.assert((await page.textContent('#campaignSpeakerName')).trim() === '百夫长', '人物立绘卡显示说话者姓名');
    await clickVisibleButton(page, '回应');
    await clickVisibleButton(page, '攻城');
    await waitFor(() => page.evaluate(async () => (await import('/js/state.js')).gameState.campaignPhase === 'attack'), 4000, '进入攻击指引');
    await sleep(260);

    await clickTile(page, 0, 0);
    await sleep(500);
    R.assert(!await page.locator('#tutorialOverlay').evaluate(el => el.classList.contains('show')), '击杀后先留出棋盘演出时间');
    await waitFor(() => page.evaluate(() => document.getElementById('tutorialText')?.textContent.includes('信号火')), 6000, '击杀演出后的剧情对白');
    R.assert(await page.evaluate(async () => (await import('/js/state.js')).gameState.gameOver === false), '夺城不会触发普通对战提前胜利');

    await clickVisibleButton(page, '迎击反扑');
    const counterattack = await page.evaluate(async () => {
        const { gameState } = await import('/js/state.js');
        return {
            phase: gameState.campaignPhase,
            cavalry: !!gameState.tiles.find(tile => tile.unit?.id === 'rain_city_counter_cavalry'),
            guided: gameState.tutorialMode
        };
    });
    R.assert(counterattack.phase === 'counterattack' && counterattack.cavalry && !counterattack.guided, '夺城后生成反扑并解除严格教学锁');

    await page.click('#endTurnBtn');
    await sleep(100);
    await page.evaluate(() => document.getElementById('confirmYes')?.click());
    await waitFor(() => page.evaluate(async () => (await import('/js/state.js')).gameState.campaignPhase === 'lastStand'), 30000, '敌军反扑完成');
    await clickVisibleButton(page, '守到天明');
    R.assert((await page.textContent('#campaignObjectiveTitle')).trim() === '守到天明', '反扑后切换守城目标');

    await page.click('#endTurnBtn');
    await sleep(100);
    await page.evaluate(() => document.getElementById('confirmYes')?.click());
    await waitFor(() => page.evaluate(() => document.getElementById('campaignResultOverlay')?.classList.contains('show')), 8000, '战役专用结算');
    R.assert((await page.textContent('#campaignResultKicker')).trim() === '战役完成', '特殊守城胜利正确结算');
    R.assert((await page.textContent('#campaignResultStars')).includes('★'), '战役结算包含星级评价');

    await page.click('#campaignReturnBtn');
    await waitFor(() => page.evaluate(() => {
        const view = document.getElementById('campaignLobbyContent');
        return view?.classList.contains('active') && getComputedStyle(view).display === 'flex';
    }), 5000, '返回战役菜单');
    R.assert((await page.textContent('#rainCityRating')).includes('★'), '通关进度持久化并回显');
    R.assert((await page.textContent('#campaignProgressMark')).includes('100%'), '关卡完成比例显示正确');
    R.assert(page._errors.length === 0, `流程无页面异常${page._errors.length ? `：${page._errors.join(' | ')}` : ''}`);

    await page.context().close();
    return R.summary();
}
