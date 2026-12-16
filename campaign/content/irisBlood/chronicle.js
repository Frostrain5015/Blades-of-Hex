// 第五稿为新版主线目录；不得以旧版同名或同序号关卡冒充新版剧本。
export const IRIS_BLOOD_ID = 'iris-blood';
export const IRIS_BLOOD_STORAGE_KEY = 'bladesOfHex.campaign.irisBlood';
export const IRIS_BLOOD_ACTS = Object.freeze(['花旗向东', '灰烬作证', '我心如火', '同一个誓言', '鸢尾落处']);

const main = [
    ['花与剑', 1, '陆军操场', '15–18', 2],
    ['泥中鸢尾', 1, '伊瑟渡', '18–22', 1],
    ['山有回声', 1, '维克关', '20–25', 2],
    ['不归城', 2, '麦契门', '22–28', 1],
    ['灰烬作证', 2, '埃铎堡', '25–32', 1],
    ['凯旋者不归', 2, '公路岔口', '22–28', 1],
    ['我心如火', 3, '接见厅', '25–32', 2],
    ['无主之旗', 3, '洛汀渡', '24–30', 2],
    ['长夜听号', 3, '辎重场', '28–35', 1],
    ['伊瑟无渡', 3, '货运码头', '25–30', 1],
    ['霜原举火', 4, '卡森堡', '28–35', 1],
    ['旧酒新血', 4, '罗萨酒庄', '30–36', 2],
    ['紫旌沉海', 4, '圣埃拉港', '32–40', 1],
    ['铁花不开', 5, '狮鹫门', '24–32', 2],
    ['窗前鸢尾', 5, '染坊街', '26–32', 2],
    ['王冠之重', 5, '阿克罗斯宫', '30–38', 3]
];

const exercises = [
    ['雾海猎群', '贝林港', 3],
    ['奇策合纵', '维拉修院', 5],
    ['寒关铁壁', '萨恩哨所', 8],
    ['苍穹落羽', '里瓦港', 11]
];

export const IRIS14_REVIEW = import.meta.env?.MODE === 'iris14-review';

const ready = {
    'iris-01': { available: true, reviewOnly: IRIS14_REVIEW, load: () => import('./iris-01.js') },
    'iris-10': { available: IRIS14_REVIEW, previewUnlocked: IRIS14_REVIEW,
        reviewOnly: IRIS14_REVIEW, load: () => import('./iris-10.js') },
    'iris-14': { available: true, previewUnlocked: true,
        trialMedals: IRIS14_REVIEW, reviewOnly: IRIS14_REVIEW, load: () => import('./iris-14.js') },
    'iris-16': { available: true, previewUnlocked: true, trialMedals: true, load: () => import('./iris-16.js') }
};

export const IRIS_BLOOD_SCENARIOS = Object.freeze([
    ...main.map(([title, chapter, theme, minutes, phases], index) => {
        const label = String(index + 1).padStart(2, '0');
        const id = 'iris-' + label;
        return Object.freeze({ id, label, title, chapter, theme, minutes, phases,
            order: index + 1, chapterTitle: IRIS_BLOOD_ACTS[chapter - 1],
            available: false, ...(ready[id] || {}) });
    }),
    ...exercises.map(([title, theme, prerequisite], index) => {
        const label = 'E' + (index + 1);
        return Object.freeze({ id: 'iris-' + label.toLowerCase(), label, title, theme,
            chapterTitle: '皇家演武', drill: true, order: 17 + index, available: false,
            prerequisiteId: 'iris-' + String(prerequisite).padStart(2, '0') });
    })
]);

export default Object.freeze({
    id: IRIS_BLOOD_ID,
    title: '染血的鸢尾花',
    storageKey: IRIS_BLOOD_STORAGE_KEY,
    scenarios: IRIS_BLOOD_SCENARIOS
});
