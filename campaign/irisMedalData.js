// Ultralight atlas/battle contract. Do not import game rules here.
export const IRIS_MEDAL_UNLOCKS = Object.freeze({
    1: 'iris-01', 5: 'iris-05', 10: 'iris-10', 14: 'iris-14',
    17: 'iris-e1', 18: 'iris-e2', 19: 'iris-e3', 20: 'iris-e4'
});

export function sanitizeIrisMedals(ids, unlocked = Object.keys(IRIS_MEDAL_UNLOCKS).map(Number)) {
    if (!Array.isArray(ids)) return [];
    return [...new Set(ids.map(Number))].filter(id => Object.hasOwn(IRIS_MEDAL_UNLOCKS, id) && unlocked.includes(id)).slice(0, 2);
}

// 图章、获取条件和效果文案对应第五稿，实际解锁和佩戴由档案层处理。
export const medals = [
 {"id":1,"name":"鸢尾花誓章","condition":"通关主线 01 花与剑","effect":"己方所有将领最大生命 +25%","inscription":"奥雷利亚亦不负于我。"},
 {"id":5,"name":"佩特拉银穗勋章","condition":"通关主线 05 灰烬作证","effect":"每局开战额外获得 $10 军费","inscription":"佩特拉垫付军粮，凭此兑付。"},
 {"id":10,"name":"近卫军紫心勋章","condition":"通关主线 10 伊瑟无渡","effect":"开局手牌必定抽到 1 张【强行军】与 1 张【护盾】对策卡","inscription":"伊瑟渡，纪念未能归队的近卫军将士。"},
 {"id":14,"name":"王国十字勋章","condition":"通关主线 14 铁花不开","effect":"己方任意部队每回合获得第2次行动机会时获得【鸢尾花的加护】，持续1回合","inscription":"献给并肩进入狮鹫门的各军将士。"},
 {"id":17,"name":"蔚蓝海锚章","condition":"首通演习 E1 雾海猎群","effect":"海军舰艇与水上运输部队攻击 +15%、防御 +15%","inscription":"贝林港海军演习纪念。"},
 {"id":18,"name":"修院秘策章","condition":"首通演习 E2 奇策合纵","effect":"抽卡费用 -$1（变为 $3）","inscription":"维拉修院参谋演习纪念。"},
 {"id":19,"name":"北境铁壁章","condition":"首通演习 E3 寒关铁壁","effect":"炮兵对城防与要塞伤害 +30%","inscription":"萨恩守备队冬季演习纪念。"},
 {"id":20,"name":"苍穹落羽章","condition":"首通演习 E4 苍穹落羽","effect":"己方机场造价 -$3（变为 $7），扫射与轰炸伤害提高 +15%","inscription":"里瓦港陆军航空队飞行纪念。"}
];
