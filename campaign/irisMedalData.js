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
 {"id":10,"name":"近卫军紫心勋章","condition":"通关主线 10 伊瑟无渡","effect":"我方及友军单位攻击或反击命中时，额外造成相当于敌人最大生命值 7% 的魔法伤害","inscription":"伊瑟渡，纪念未能归队的近卫军将士。"},
 {"id":14,"name":"王国十字勋章","condition":"通关主线 14 铁花不开","effect":"己方任意部队每回合获得第2次行动机会时获得【鸢尾花的加护】，持续1回合","inscription":"献给并肩进入狮鹫门的各军将士。"},
 {"id":17,"name":"海军圣埃拉勋章","condition":"首通演习 E1 雾海猎群","effect":"陆军单位在水上运输时属性不再降低，海军单位防御力提高20%","inscription":"贝林港海军演习纪念。"},
 {"id":18,"name":"维拉修院奖章","condition":"首通演习 E2 奇策合纵","effect":"抽取对策卡的费用降低$1，且初始对策卡必定携带一张【强行军】","inscription":"维拉修院参谋演习纪念。"},
 {"id":19,"name":"萨恩卫戍勋章","condition":"首通演习 E3 寒关铁壁","effect":"炮兵单位防御力提高15%，暴击率提高25%","inscription":"萨恩守备队冬季演习纪念。"},
 {"id":20,"name":"空军里瓦勋章","condition":"首通演习 E4 苍穹落羽","effect":"修建机场的费用降低50%，且空军单位造成的伤害提高20%","inscription":"里瓦港陆军航空队飞行纪念。"}
];
