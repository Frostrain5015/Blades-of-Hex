export const IRIS_FINALE_REQUIRED_LEADERS = Object.freeze({
    adrian: '阿德里安·塞雷利亚',
    marcus: '马库斯',
    agrius: '阿格利乌斯'
});

export const IRIS_FINALE_LEADERS = Object.freeze({ ...IRIS_FINALE_REQUIRED_LEADERS, cato: '卡托' });
export const IRIS_FINALE_DEFEAT_CONDITION = '阿德里安、马库斯、阿格利乌斯任一人阵亡立即失败。卡托阵亡不影响通关，胜利时扣一星，最低一星。';
export const CATO_FALLEN = 'petra:catoFallen';
export const CHAPEL_LOST = 'finale:chapelLost';
export const FINISHED_IN_TIME = 'finale:finishedInTime';

export function finaleStars(victory, flags) {
    return victory ? 1+Number(!flags?.has(CHAPEL_LOST))+Number(!!flags?.has(FINISHED_IN_TIME)) : 0;
}

// 扣的是本次通关评价，不篡改圣堂、时限或历史最佳成绩。
export function applyCatoPenalty(result, flags) {
    if (!result.stars || !flags?.has(CATO_FALLEN) || result.catoPenalty != null) return result;
    const stars = Math.max(1, result.stars - 1);
    return { ...result, stars, catoPenalty: result.stars - stars };
}
