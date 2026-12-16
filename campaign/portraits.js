// 战役对白可用的非将领立绘。键名是 JSON 剧本的稳定公开接口，
// 资源路径集中在此，避免剧情模块和 UI 各自硬编码中文文件名。
export const NPC_DIALOGUE_PORTRAITS = Object.freeze({
    titus: Object.freeze({
        label: '提图斯',
        source: 'img/commander/提图斯.webp',
        transparentSource: 'img/commander_tr/提图斯.webp'
    }),
    adrian: Object.freeze({
        label: '阿德里安',
        source: 'img/commander/阿德里安.webp',
        transparentSource: 'img/commander_tr/阿德里安.webp'
    }),
    nia: Object.freeze({
        label: '妮娅',
        source: 'img/commander/妮娅.webp',
        transparentSource: 'img/commander_tr/妮娅.webp'
    }),
    npcMale: Object.freeze({
        label: 'NPC 男性（兜底立绘）',
        source: 'img/commander/NPC男.webp',
        transparentSource: 'img/commander_tr/NPC男.webp'
    }),
    npcFemale: Object.freeze({
        label: 'NPC 女性（兜底立绘）',
        source: 'img/commander/NPC女.webp',
        transparentSource: 'img/commander_tr/NPC女.webp'
    })
});

export const NPC_DIALOGUE_PORTRAIT_IDS = Object.freeze(Object.keys(NPC_DIALOGUE_PORTRAITS));
export const NPC_DIALOGUE_PORTRAIT_LABELS = Object.freeze(
    Object.fromEntries(Object.entries(NPC_DIALOGUE_PORTRAITS).map(([id, portrait]) => [id, portrait.label]))
);
