import { newTestPage } from './helpers.mjs';

export async function run(browser) {
    const page = await newTestPage(browser);
    const R = await page.evaluate(async () => {
        const engineer = await import('/commander/engineer.js');
        const { CAMP } = await import('/js/config.js');
        const {activateFortificationsFor,isDefenseBuildingOperational,normalizeLegacyFortifications} = await import('/rules/fortificationReadiness.js');
        const results = { passed: 0, failed: 0, logs: [] };
        const assert = (condition, message) => {
            if (condition) results.passed++;
            else results.failed++;
            results.logs.push((condition ? '✓' : '✗') + ' ' + message);
        };

        const makeEngineer = (tile, camp = CAMP.player1) => ({
            id: 'engineer-' + Math.random().toString(36).slice(2),
            commander: 'engineer',
            camp,
            hp: 200,
            tile,
            canAct: true,
            isNewRecruit: false,
            remainingMP: 5
        });
        const makeGameState = (tiles, gold = 20) => ({
            currentCamp: CAMP.player1, turnCounter:0, turnOrder:['player1','player2'],
            playerGold: { player1: gold, player2: gold, player3: gold, neutral: gold },
            tiles,
            tileMap: new Map(tiles.map(tile => [`${tile.q},${tile.r}`, tile]))
        });
        const logMessage = () => {};
        let _stubId = 1000;
        class StubUnit {
            constructor(type, camp, tile) {
                this.id = ++_stubId;
                this.type = type;
                this.camp = camp;
                this.tile = tile;
                this.hp = 200;
                this.maxHp = 200;
                this.displayHp = 200;
                this.canAct = true;
                this.remainingMP = 0;
                this._isImmobile = false;
                this._engineerScaffold = null;
                tile.unit = this;
            }
        }

        try {
            const source = { q: 0, r: 0, terrain: 'mountain', isCity: true, isVillage: false, fortification: null, unit: null };
            const unit = makeEngineer(source);
            source.unit = unit;
            const gameState = makeGameState([source]);
            const result = engineer.digEngineerTrench(unit, { gameState, logMessage });
            assert(result.ok, '城市与山地上的战壕可建造');
            assert(source.fortification === 'trench', '战壕写入独立工事层');
            assert(gameState.playerGold.player1 === 20 - engineer.ENGINEER_TRENCH_GOLD_COST, '扣除战壕造价');
            assert(unit.remainingMP === 0 && unit.canAct === false, '战壕清空行动力');
        } catch (error) {
            assert(false, '战壕异常: ' + error.message);
        }

        try {
            const source = { q: 0, r: 0, isCity: false, isVillage: false, unit: null };
            const target = { q: 1, r: 0, terrain: 'mountain', camp: CAMP.player2, isCity: false, isVillage: false, unit: null };
            const unit = makeEngineer(source);
            source.unit = unit;
            const gameState = makeGameState([source, target]);
            const start = engineer.beginEngineerBunkerConstruction(unit, target, { gameState, logMessage, Unit: StubUnit });
            assert(start.ok, '身旁1格敌方山地空格可建造');
            assert(gameState.playerGold.player1 === 20 - engineer.ENGINEER_BUNKER_GOLD_COST, '扣除碉堡造价');
            const bunker = target.unit;
            assert(start.bunker === bunker && !bunker._engineerScaffold, '目标格立即出现完整碉堡');
            assert(bunker.type === 'mgNest' && bunker._isImmobile && !bunker.canAct, '刚建成碉堡不可行动');
            assert(bunker.hp === engineer.ENGINEER_BUNKER_HP, '碉堡拥有满血HP');
            assert(!unit._engineerConstruction && !unit.canAct, '只消耗本回合行动，不锁定工程师');
            assert(!engineer.beginEngineerBunkerConstruction(unit,target,{gameState,logMessage,Unit:StubUnit}).ok, '不能在同次行动中重复建造');
            bunker.hp = 150;
            gameState.turnCounter=1; gameState.currentCamp=CAMP.player2;
            assert(activateFortificationsFor(gameState,CAMP.player2).length===0, '敌方回合不可启用碉堡');
            assert(!isDefenseBuildingOperational(bunker), '仍不可反击');
            gameState.turnCounter=2; gameState.currentCamp=CAMP.player1;
            assert(activateFortificationsFor(gameState,CAMP.player1)[0]===bunker, '下个己方回合启用同一个碉堡');
            assert(bunker.hp === 150, '启用不回复或替换碉堡');
        } catch (error) {
            assert(false, '碉堡异常: ' + error.message);
        }

        // 高射机枪工事：架设 + 与战壕互斥
        try {
            const source = { q: 0, r: 0, isCity: false, isVillage: false, fortification: null, unit: null };
            const unit = makeEngineer(source);
            source.unit = unit;
            const gameState = makeGameState([source]);
            const flak = engineer.digEngineerFlak(unit, { gameState, logMessage });
            assert(flak.ok && source.fortification === 'flak', '架设高射机枪写入flak工事');
            assert(gameState.playerGold.player1 === 20 - engineer.ENGINEER_FLAK_GOLD_COST, '扣除高射机枪造价');
            assert(unit.remainingMP === 0 && unit.canAct === false, '高射机枪清空行动力');
            unit.canAct = true;
            const trenchBlocked = engineer.digEngineerTrench(unit, { gameState, logMessage });
            assert(!trenchBlocked.ok, '已有工事时战壕与高射机枪互斥');
        } catch (error) {
            assert(false, '高射机枪异常: ' + error.message);
        }

        // 旧状态兼容：原脚手架以完整碉堡显示，保持血量及启用时间。
        try {
            const source = { q:0,r:0,unit:null }, target = { q:1,r:0,unit:null };
            const engineerUnit=makeEngineer(source); source.unit=engineerUnit;
            const legacy=new StubUnit('mgNest',CAMP.player1,target);
            legacy.hp=152; legacy._engineerScaffold={builderId:engineerUnit.id,turnsRemaining:1};
            engineerUnit._engineerConstruction={scaffoldId:legacy.id};
            const gameState=makeGameState([source,target]);
            normalizeLegacyFortifications(gameState);
            assert(!legacy._engineerScaffold && legacy.hp===152, '读取旧存档时保留碉堡血量');
            assert(!engineerUnit._engineerConstruction && !isDefenseBuildingOperational(legacy), '解除旧工程师锁，仍等待下回合启用');
        } catch(error) {
            assert(false,'旧碉堡迁移异常: '+error.message);
        }

        try {
            const source = { q: 0, r: 0, isCity: false, isVillage: false, unit: null };
            const target = { q: 1, r: 0, isCity: false, isVillage: true, unit: null };
            const unit = makeEngineer(source);
            source.unit = unit;
            const gameState = makeGameState([source, target]);
            const result = engineer.beginEngineerBunkerConstruction(unit, target, { gameState, logMessage, Unit: StubUnit });
            assert(!result.ok, '村庄不可建造工程师碉堡');
        } catch (error) {
            assert(false, '建造限制异常: ' + error.message);
        }

        try {
            const source = { q: 0, r: 0, isCity: false, isVillage: false, unit: null };
            const near = { q: 1, r: 0, isCity: false, isVillage: false, unit: null };
            const far = { q: 2, r: 0, isCity: false, isVillage: false, unit: null };
            const unit = makeEngineer(source);
            source.unit = unit;
            const gameState = makeGameState([source, near, far]);
            assert(engineer.isEngineerBunkerTargetTile(near, unit), '身旁1格空地为合法目标');
            assert(!engineer.isEngineerBunkerTargetTile(far, unit), '2格外空地不是合法目标');
            const farResult = engineer.beginEngineerBunkerConstruction(unit, far, { gameState, logMessage, Unit: StubUnit });
            assert(!farResult.ok, '不能在身旁1格之外建造');
            assert(gameState.playerGold.player1 === 20, '非法目标不扣金币');
        } catch (error) {
            assert(false, '相邻门禁异常: ' + error.message);
        }

        return results;
    });
    R.logs.forEach(line => console.log('  ' + line));
    console.log(`  —— cmd/engineer: ${R.passed} 通过 / ${R.failed} 失败`);
    await page.context().close();
    return { passed: R.passed, failed: R.failed };
}
