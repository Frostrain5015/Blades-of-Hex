import { newTestPage } from './helpers.mjs';
import { Reporter } from '../lib/helpers.mjs';

export async function run(browser) {
    const page = await newTestPage(browser);
    try {
        const results = await page.evaluate(async () => {
            const cmdr = (await import('/commander/berserker.js')).default;
            const checks = [];
            const unit = { hp: 200, maxHp: 200, config: { attack: 50 } };
            // 200 点最大生命每损失 4 点叠一层。覆盖旧上限和临界点两侧。
            for (const [hp, expected] of [[200, 0], [100, 25], [40, 40], [37, 40], [36, 41], [10, 47], [1, 49]]) {
                unit.hp = hp;
                const actual = cmdr._getStacks(unit);
                checks.push([actual === expected, `生命 ${hp}/200，血怒应为 ${expected} 层，实际 ${actual} 层`]);
            }
            unit.hp = 100;
            checks.push([cmdr.getAttackBonus(unit) === 13, '半血时基础攻击 50 的加成四舍五入为 13']);
            checks.push([cmdr.getDefenseBonus(unit) === .25, '半血时防御加成 25%']);
            unit.hp = 10;
            checks.push([cmdr.getAttackBonus(unit) === 24, '损失 95% 生命时攻击加成 24']);
            checks.push([Math.abs(cmdr.getDefenseBonus(unit) - .47) < 1e-8, '损失 95% 生命时防御加成 47%']);
            return checks;
        });
        const report = new Reporter('cmd/berserker');
        for (const [ok, label] of results) report.assert(ok, label);
        report.summary();
        return { passed: report.passed, failed: report.failed };
    } finally {
        await page.context().close();
    }
}
