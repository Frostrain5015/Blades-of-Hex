// 剧情将领把“人物身份”与“玩法原型”分离：名字/立绘服务叙事，
// archetype 仍复用标准将领的数值和技能；不填 archetype 即为纯剧情将领。

export function findStoryCommander(config, id) {
    if (!id) return null;
    return (config?.storyCommanders || []).find(commander => commander?.id === id) || null;
}

// All appearances use the same defensive body without changing the
// character's portrait, allegiance, authored HP percentage or abilities.
export function resolveCampaignUnitSpec(spec) {
    if (spec.storyCommander !== 'adrian') return spec;
    return {...spec,type:'infantry',rank:4,specializationKey:'garrisonInfantry',hpPct:spec.hpPct ?? 100};
}

export function resolveCommanderMount(config, spec = {}) {
    const story = findStoryCommander(config, spec.storyCommander);
    if (!story) {
        return {
            commander: spec.commander || null,
            storyCommanderId: null,
            commanderName: '',
            commanderPortrait: spec.commander || null
        };
    }
    const commander = story.archetype || null;
    return {
        commander,
        storyCommanderId: story.id,
        commanderName: story.name || story.id,
        commanderPortrait: story.portrait || commander || 'npcMale'
    };
}

// 阵营卡代表关卡指定的主将，与当前行动方、选中单位和部署顺序无关。
export function resolveCampaignLeader(config, campKey) {
    const primary = config?.commanders?.[campKey];
    let fallback = null;
    for (const unit of config?.units || []) {
        if (unit.camp !== campKey || (!unit.commander && !unit.storyCommander)) continue;
        const mount = resolveCommanderMount(config, unit);
        if (primary && mount.commander === primary && mount.storyCommanderId) return mount;
        if (mount.commanderPortrait && (!fallback || (!fallback.commander && mount.commander))) fallback = mount;
    }
    return primary ? resolveCommanderMount(config, { commander: primary }) : fallback;
}

export function applyCommanderMount(unit, mount) {
    if (!unit || !mount) return unit;
    unit.storyCommanderId = mount.storyCommanderId || null;
    unit.commanderName = mount.commanderName || '';
    unit.commanderPortrait = mount.commanderPortrait || mount.commander || null;
    if (unit.storyCommanderId === 'adrian') {
        unit._campaignCanAttack = false;
        unit._campaignNoCounter = true;
    }
    return unit;
}

