import { AURELIA_REGENT_NAME } from '../aureliaRegency.js';
// 保留既有 ID，旧档中的星级、誓章及调查记录仍然有效。
import { BLOOD_IRIS_COLLECTIBLES, DOSSIERS } from './collectibles.js';

export const CAMPAIGN_STORAGE_KEY = 'bladesOfHex.campaign.bloodIris';
export const CHAPTERS = ['花旗向东', '我心如火', '同一个誓言', '鸢尾落处'];

// 终关和案卷页共用同一份清单，按最近一次通关的选择计数。
export const DEEDS = {
    road_mercy: '02　让巡道队撤退',
    evacuated: '04　护送船户离城',
    claims_paid: '05　兑付佩特拉饷票',
    square_safe: '06　让庆典上的父女团聚',
    honest_report: '08　据实发回军报',
    witness_public: '11　公开遗诏抄本',
    levy: '11　签收渡口联署',
    varo_spared: '13　留下医官救治瓦罗',
    civilians_safe: '14　撤出两户人家',
    surrender_taken: '14　接纳降兵'
};
export const QUORUM = 6;

const flags = {
    aureliaKingdom: ['aurelia-kingdom', '奥雷利亚王国', 'red'],
    regency: ['aurelia-regency', AURELIA_REGENT_NAME, 'purple'],
    petraAutonomy: ['petra-autonomy', '佩特拉自治领', 'yellow'],
    trainingTargets: ['training-targets', '演习队', 'gray']
};
export const BLOOD_IRIS_FLAG_ASSETS = Object.freeze(
    Object.fromEntries(
        Object.entries(flags).map(([key, [file, name]]) => [key, { url: 'img/flags/' + file + '.svg', alt: name + '旗' }])
    )
);
export const BLOOD_IRIS_FACTION_PRESETS = Object.freeze(
    Object.fromEntries(
        Object.entries(flags).map(([key, [, name, color]]) => {
            const { url, alt } = BLOOD_IRIS_FLAG_ASSETS[key];
            return [key, { name, color, flagUrl: url, flagAlt: alt }];
        })
    )
);

// 时间为首轮设计预算。关卡名、章节、难度及顺序在此维护。
const entries = [
    ['bi-t1-sheath', '花与剑', 'teaching', '15–20', '分队演练', () => import('./bi-t1-sheath.js')],
    ['bi-02-flag', '泥中鸢尾', 'normal', '17–23', '驿道护送', () => import('./bi-02-flag.js')],
    ['bi-t3-mountain', '山有回声', 'teaching', '15–21', '换防演习', () => import('./bi-t3-mountain.js')],
    ['bi-04-gate', '不归城', 'elite', '24–32', '双线撤离', () => import('./bi-04-gate.js')],
    ['bi-05-petra', '灰烬作证', 'boss', '30–40', '围城', () => import('./bi-05-petra.js')],
    ['bi-06-triumph', '凯旋者不归', 'normal', '16–22', '宵禁搜查', () => import('./bi-06-triumph.js')],
    ['bi-t7-fog', '雾中听令', 'teaching', '16–22', '雾中接应', () => import('./bi-t7-fog.js')],
    ['bi-08-trail', '雪埋旧路', 'elite', '23–30', '雪地追踪', () => import('./bi-08-trail.js')],
    ['bi-09-halt', '我心如火', 'boss', '30–40', '猎宫限伤战', () => import('./bi-09-halt.js')],
    ['bi-10-nightgate', '宫门之外', 'normal', '19–26', '旧夜突围', () => import('./bi-10-nightgate.js')],
    ['bi-11-defect', '无主之旗', 'elite', '25–35', '渡口收编', () => import('./bi-11-defect.js')],
    ['bi-t12-conquer', '攻城的人', 'teaching', '18–25', '工事演习', () => import('./bi-t12-conquer.js')],
    ['bi-13-oppose', '铁花不开', 'boss', '35–48', '王都外门', () => import('./bi-13-oppose.js')],
    ['bi-14-flower', '窗前鸢尾', 'elite', '25–35', '街垒疏散', () => import('./bi-14-flower.js')],
    ['bi-15-throne', '王冠之重', 'boss', '38–50', '王座厅', () => import('./bi-15-throne.js')]
];

export const SCENARIOS = entries.map(([id, title, type, minutes, theme, load], index) => {
    const order = index + 1;
    const chapter = order <= 5 ? 1 : order <= 9 ? 2 : order <= 13 ? 3 : 4;
    return {
        id,
        title,
        type,
        minutes,
        theme,
        load,
        order,
        chapter,
        elementKey: id,
        chapterTitle: CHAPTERS[chapter - 1],
        label: id.split('-')[1].toUpperCase()
    };
});

export default {
    id: 'blood-iris',
    title: '染血的鸢尾花',
    index: '将星列传',
    description: '以血印此花。我守奥雷利亚，奥雷利亚不负于我。',
    posterUrl: 'img/campaign/染血的鸢尾花.webp',
    storageKey: CAMPAIGN_STORAGE_KEY,
    collectibles: BLOOD_IRIS_COLLECTIBLES,
    dossiers: DOSSIERS,
    hearing: { deeds: DEEDS, quorum: QUORUM },
    cast: [
        { characterId: 'marcus', commanderId: 'centurion', role: 'viewpoint' },
        { characterId: 'varo', commanderId: 'ironGuard', role: 'opponent' },
        { characterId: 'agrius', commanderId: 'berserker', role: 'ally' },
        { characterId: 'cato', commanderId: 'minister', role: 'ally' },
        { characterId: 'severus', commanderId: 'advisor', role: 'villain' },
        { characterId: 'adrian', role: 'king' }
    ],
    scenarios: SCENARIOS
};
