// 通过游戏的合法移动、攻击列表及真实轮次推进完成第一关，不直接修改状态。
export async function playDrill() {
    const { gameState: gs } = await import('/js/state.js');
    const { getMovableTiles, moveUnit, attackUnit, getAttackableTiles, endTurn } = await import('/js/gameLogic.js');
    const unit = id => gs.tiles.find(t => t.unit?.id === id)?.unit;
    const dist = (a, b) => Math.max(Math.abs(a.q - b.q), Math.abs(a.r - b.r), Math.abs(a.q + a.r - b.q - b.r));
    const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
    const active = id => gs.objectiveStates[id] === 'active';
    const ids = ['titus', 'nia', 'elian', 'first', 'second', 'third'];
    let moves = 0,
        shots = 0;
    if (active('lesson')) throw Error('尚未点选提图斯');
    for (let n = 0; n < 32; n++) {
        if (gs.gameOver || gs._inlineStepData?.text?.includes('A-411')) break;
        const targets = active('practice') ? ['straw'] : active('wings') ? ['west', 'east'] : ['rear', 'north'];
        for (const [i, id] of ids.entries()) {
            const u = unit(id);
            if (!u?.canAct) continue;
            const enemy = targets
                .map(unit)
                .filter(Boolean)
                .sort((a, b) => dist(u.tile, a.tile) - dist(u.tile, b.tile))[0];
            const desired = active('practice')
                ? { q: -1, r: 2 }
                : active('oath')
                  ? gs.tileMap.get(['-1,-1', '1,-2', '2,-3', '-2,-1', '1,-1', '0,-1'][i])
                  : active('relay')
                    ? i % 2
                        ? { q: 6, r: -5 }
                        : { q: -7, r: 5 }
                    : enemy?.tile;
            if (!desired || (active('practice') && id !== 'titus')) continue;
            if (!active('practice') && enemy && getAttackableTiles(u).includes(enemy.tile)) {
                attackUnit(u, enemy);
                shots++;
                continue;
            }
            const moveset = getMovableTiles(u)
                .filter(t => !t.unit)
                .sort((a, b) => dist(a, desired) - dist(b, desired));
            const tile = moveset[0];
            if (tile && dist(tile, desired) < dist(u.tile, desired)) {
                moveUnit(u, tile);
                moves++;
            }
            if (enemy && u.canAct && enemy.tile?.unit === enemy && getAttackableTiles(u).includes(enemy.tile)) {
                attackUnit(u, enemy);
                shots++;
            }
        }
        await delay(250);
        for (let j = 0; j < 16 && gs._inlineStepData && !gs.gameOver; j++) {
            const line = gs._inlineStepData;
            if (line.text.includes('A-411')) break;
            document.getElementById('tutorialCoach').click();
            if (gs._inlineStepData === line) break;
        }
        if (gs.gameOver || gs._inlineStepData?.text?.includes('A-411')) break;
        await endTurn({ skipConfirmation: true });
    }
    return { moves, shots, step: gs._inlineStepData?.text, round: gs.turnCounter };
}
