// 本地独立抽样。丢弃不能均分的尾段，避免取模偏差。
export function randomIndex(count) {
    const sample = new Uint32Array(1);
    const limit = 0x100000000 - (0x100000000 % count);
    do {
        globalThis.crypto.getRandomValues(sample);
    } while (sample[0] >= limit);
    return sample[0] % count;
}

// Fisher–Yates。联机和指定种子的模拟传入共享随机源，单机开局直接用系统随机数。
export function shuffled(cards, drawIndex = randomIndex) {
    const pile = [...cards];
    for (let i = pile.length - 1; i > 0; i--) {
        const j = drawIndex(i + 1);
        [pile[i], pile[j]] = [pile[j], pile[i]];
    }
    return pile;
}
