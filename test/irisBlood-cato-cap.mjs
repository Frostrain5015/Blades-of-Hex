// Validate the real stage-16 hit resolver without modifying the player's saves.
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { launchBrowser } from './lib/helpers.mjs';

const vite = await createServer({ cacheDir: '.tmp-iris/vite-cato-cap',
    server: { port: 0, host: '127.0.0.1', hmr: false }, logLevel: 'error' });
await vite.listen();
let browser;
try {
    browser = await launchBrowser();
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(vite.resolvedUrls.local[0] + 'iris-blood?stage=iris-16', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.iris-theatre[data-scene="palace"]');
    const result = await page.evaluate(async () => {
        const { gameState: s } = await import('/js/state.js');
        const { attackUnit } = await import('/js/gameLogic.js');
        const { on } = await import('/js/eventBus.js');
        const { relocate } = await import('/campaign/content/irisBlood/palaceRules.js');
        const find = id => s.tiles.find(t => t.unit?.id === id)?.unit;
        const cato = find('cato'), ally = find('petra-chapel-gun'), enemy = find('north-gun');
        const cap = Math.floor(cato.maxHp / 4), max = cato.maxHp;
        const flagged = s.tiles.flatMap(t => t.unit?._campaignHpLossCapRatio ? [t.unit.id] : []);
        const hpEvents = [], attacks = [];
        on('match:unitHpChanged', e => { if (e.unit === cato) hpEvents.push(-e.delta); });
        on('match:combatResolved', e => attacks.push([e.damage, e.counterDamage]));
        const hit = (source, damage, options) => {
            const before = cato.hp;
            const killed = cato.applyDamage(damage, { source, attacker: enemy, ...options });
            if (killed) throw Error('early death on ' + source);
            return before - cato.hp;
        };
        const steps = [];
        for (let i = 0; i < Math.ceil(max / cap) - 1; ++i)
            steps.push(hit(['melee', 'ranged', 'true', 'poison'][i % 4], 2000, { isCrit: true }));
        const afterHuge = cato.hp;
        const plain = { shield: cato.activeShield, effects: cato._campaignEffects.map(e => e.id),
            shieldTexts: s.shieldTexts?.length || 0, hpEvents: hpEvents.slice(), log: s.logHistory.length };
        cato.hp = max;
        cato._shield = 19;
        const absorption = [hit('melee', 9), cato.activeShield, hit('ranged', 18), cato.activeShield];
        cato._shield = 25;
        absorption.push(hit('true', 2000), cato.activeShield, hit('melee', 2000), cato.activeShield);
        cato.hp = max;
        cato.godMode = true;
        const invulnerable = hit('true', 2000);
        cato.godMode = false;
        cato.hp = cap;
        const minimum = hit('true', 2000, { minHp: 1 });
        cato.maxHp = cato.hp = max + 8;
        const rescaled = hit('ranged', 2000);
        cato.maxHp = cato.hp = max;
        const small = hit('true', 6);
        const allyBefore = ally.hp;
        ally.applyDamage(cap + 5, { source: 'true' });
        const allyLoss = allyBefore - ally.hp;
        // Real attack and counter-attack calls. Only the damage roll is fixed;
        // shields, HP events, floating text, combat record and log are live.
        relocate(s, enemy, s.tileMap.get('-3,4'));
        cato.rollDodge = enemy.rollDodge = () => false;
        enemy._resolveDamage = () => ({ dmg: 999, isCrit: true });
        cato._resolveDamage = () => ({ dmg: 5, isCrit: false });
        const feedback = [];
        for (const [a,b] of [[enemy,cato], [cato,enemy]]) {
            a.canAct = true; b.counterAttackCount = 0;
            s.currentCamp = a.camp;
            s.damageTexts = []; s.shieldTexts = []; s.floatTextPending = []; s.logHistory = [];
            const before = cato.hp;
            attackUnit(a,b,{ forAiAction: true, holdPosition: true });
            const texts = [...s.damageTexts,...s.floatTextPending].filter(t =>
                t.x === cato.tile.x && t.y === cato.tile.y && (t.kind || 'damage') === 'damage');
            feedback.push({ hp: before - cato.hp, values: texts.map(t => t.value),
                log: s.logHistory.filter(t => t.includes('造成')), shield: cato.activeShield,
                noShieldFx: !s.shieldTexts.length && !s.floatTextPending.some(t => t.kind === 'shield') });
        }
        return { max, cap, flagged, steps, afterHuge, plain, absorption, minimum,
            invulnerable, rescaled, small, allyLoss, feedback, attacks, alive: !!find('cato'),
            fallen: s._campaignFlags.has('petra:catoFallen') };
    });
    const { cap, max } = result;
    assert.deepEqual(result.flagged, ['cato']);
    assert.ok(cap * 4 <= max && max < (cap + 1) * 4);
    assert.deepEqual(result.steps, Array(Math.ceil(max / cap) - 1).fill(cap));
    assert.deepEqual(result.plain.hpEvents, result.steps);
    assert.equal(result.afterHuge, max - result.steps.length * cap);
    assert.equal(result.plain.shield, 0);
    assert.equal(result.plain.shieldTexts, 0);
    assert.deepEqual(result.plain.effects, ['petra']);
    assert.deepEqual(result.absorption, [0, 10, 8, 0, cap, 25, cap, 0]);
    assert.deepEqual([result.minimum, result.invulnerable, result.rescaled, result.small, result.allyLoss],
        [cap - 1, 0, cap + 2, 6, cap + 5]);
    assert.ok(result.alive && !result.fallen);
    assert.equal(result.attacks.length, 2, JSON.stringify(result));
    assert.deepEqual([result.attacks[0][0], result.attacks[1][1]], [cap, cap], JSON.stringify(result));
    for (const hit of result.feedback) {
        assert.equal(hit.hp, cap);
        assert.deepEqual(hit.values, [cap], JSON.stringify(hit));
        assert.ok(hit.log.some(x => x.includes('造成' + cap + '伤害')), JSON.stringify(hit));
        assert.ok(!hit.log.some(x => x.includes('999')));
        assert.ok(!hit.shield && hit.noShieldFx);
    }
    assert.deepEqual(errors, []);
    console.log('✓ Cato alone: ' + max + ' HP, hit limit ' + cap + ', ' + result.afterHuge +
        ' HP after ' + result.steps.length + ' heavy hits; normal shields, counters, text and logs verified');
} finally {
    await browser?.close();
    await vite.close();
}
